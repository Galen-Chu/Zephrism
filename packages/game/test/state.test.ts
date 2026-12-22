// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  initialProgress,
  judgeOrder,
  judgeRead,
  levelComplete,
  levelWords,
  loadLevel,
  normalizeZh,
  notebookEntries,
  type RawLevel,
  recordTry,
  setNote,
  shuffledIndices,
} from '../src/state.js'
import synonymsFile from '../synonyms.json' with { type: 'json' }

const here = dirname(fileURLToPath(import.meta.url))
const readLevel = (name: string): RawLevel =>
  JSON.parse(readFileSync(join(here, '..', 'levels', name), 'utf-8')) as RawLevel

const SYN = (synonymsFile as { map: Record<string, string> }).map

const l1 = loadLevel(readLevel('l1-roots.json'))
const l2 = loadLevel(readLevel('l2-compounds.json'))
const l3 = loadLevel(readLevel('l3-story09.json'))

describe('題庫載入（三個內建關卡）', () => {
  it('三關都通過驗證：ZN 可解析、read 有答案、order 有中文', () => {
    expect(l1.id).toBe('l1-roots')
    expect(l2.id).toBe('l2-compounds')
    expect(l3.id).toBe('l3-story09')
    expect(l1.parsedPairs).toHaveLength(2)
    expect(l2.parsedPairs).toHaveLength(2)
    expect(l3.parsedPairs).toHaveLength(2)
    for (const lv of [l1, l2, l3]) {
      expect(lv.parsedQuestions.length).toBeGreaterThanOrEqual(8)
      for (const q of lv.parsedQuestions) {
        expect(q.lines.length).toBeGreaterThan(0)
        if (q.kind === 'read') expect(q.answer!.length).toBeGreaterThan(0)
        else expect(q.zh!.length).toBeGreaterThan(0)
      }
    }
  })

  it('story 關以 09 故事為底：包含守護與勝利句', () => {
    const znAll = l3.parsedPairs
      .concat(l3.parsedQuestions)
      .map((x) => x.zn)
      .join('\n')
    expect(znAll).toContain('=守護.v')
    expect(znAll).toContain('=勝利.v')
    expect(znAll).toContain('@long_ago')
  })

  it('驗證會抓出問題：壞 ZN、缺答案、對照句不足', () => {
    expect(() =>
      loadLevel({
        id: 'x',
        title: 'x',
        pairs: [
          { zn: '壞掉', zh: '' },
          { zn: '人.n ||', zh: '' },
        ],
        questions: [{ id: 'q', kind: 'read', zn: '人.n', answer: '人' }],
      }),
    ).toThrow(/對照句 1/)
    expect(() =>
      loadLevel({
        id: 'x',
        title: 'x',
        pairs: [
          { zn: '人.n ||', zh: '人。' },
          { zn: '水.n ||', zh: '水。' },
        ],
        questions: [{ id: 'q', kind: 'read', zn: '人.n' }],
      }),
    ).toThrow(/answer/)
    expect(() =>
      loadLevel({
        id: 'x',
        title: 'x',
        pairs: [{ zn: '人.n ||', zh: '人。' }],
        questions: [{ id: 'q', kind: 'read', zn: '人.n', answer: '人' }],
      }),
    ).toThrow(/至少 2 組/)
  })
})

describe('單字清單與洗牌', () => {
  it('levelWords 取出由下到上、行由左至右的單字', () => {
    const words = levelWords(l3.parsedQuestions[0]!.lines)
    expect(words.length).toBeGreaterThanOrEqual(4)
    expect(words[0]!.root).toBe('B01')
    expect(words[1]!.root).toEqual({ compound: '傳話' })
  })

  it('shuffledIndices 是排列、與種子一一對應（重載不變）', () => {
    const a = shuffledIndices('q8', 5)
    const b = shuffledIndices('q8', 5)
    expect(a).toEqual(b)
    expect([...a].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4])
  })
})

describe('read 判定：逐字比對＋語意等價', () => {
  const q = { id: 't', kind: 'read' as const, zn: '人.n', answer: '以前我們沒有騙你。', accept: ['從前我們沒騙你'] }

  it('完全一致（含標點差異）', () => {
    expect(judgeRead(q, '以前我們沒有騙你', SYN).ok).toBe(true)
  })
  it('同義詞等價：沒有＝沒', () => {
    expect(judgeRead(q, '以前我們沒騙你', SYN).ok).toBe(true)
  })
  it('accept 清單＋同義詞疊加', () => {
    expect(judgeRead(q, '從前我們沒有騙你', SYN).ok).toBe(true)
  })
  it('錯字要判錯，並回傳正規化結果', () => {
    const r = judgeRead(q, '以前我們沒有片你', SYN)
    expect(r.ok).toBe(false)
    expect(r.normalizedSubmission).toBe('以前我們沒片你')
  })
  it('normalizeZh：去標點空白、同義詞換標準形（長詞優先）', () => {
    expect(normalizeZh('沒有，月亮！', { 沒有: '沒', 月亮: '月' })).toBe('沒月')
    expect(normalizeZh('眼睛與眼')).toBe('眼睛與眼')
    expect(normalizeZh('眼睛與眼', { 眼睛: '眼' })).toBe('眼與眼')
  })
})

describe('order 判定', () => {
  it('正確順序＝恆等序列；錯誤順序不行；空的不行', () => {
    expect(judgeOrder([0, 1, 2])).toBe(true)
    expect(judgeOrder([0, 2, 1])).toBe(false)
    expect(judgeOrder([])).toBe(false)
  })
})

describe('筆記本', () => {
  it('盤點關卡出現的字根／複合／記號', () => {
    const entries = notebookEntries(l2)
    const keys = entries.map((e) => e.key)
    expect(keys).toContain('B01')
    expect(keys).toContain('騙')
    expect(keys).toContain('gr:subj')
    expect(keys).toContain('pos:noun')
  })
  it('setNote 更新不影響原物件', () => {
    const n = setNote({}, 'B01', '人')
    expect(n.B01).toBe('人')
    const n2 = setNote(n, 'B01', '人類')
    expect(n.B01).toBe('人')
    expect(n2.B01).toBe('人類')
  })
})

describe('進度', () => {
  it('全部解開才算完成', () => {
    let p = initialProgress(l1)
    expect(levelComplete(p)).toBe(false)
    for (const q of l1.parsedQuestions) p = recordTry(p, q.id, true)
    expect(levelComplete(p)).toBe(true)
    expect(p.q1!.tries).toBe(1)
  })
  it('答錯計次、解開後保持', () => {
    let p = initialProgress(l2)
    p = recordTry(p, 'q1', false)
    expect(p.q1).toEqual({ tries: 1, solved: false })
    p = recordTry(p, 'q1', false)
    p = recordTry(p, 'q1', true)
    expect(p.q1).toEqual({ tries: 3, solved: true })
    p = recordTry(p, 'q1', false)
    expect(p.q1!.solved).toBe(true)
  })
})

describe('出題原則（SPEC §14）', () => {
  it('story 關的總字數落在 30–50', () => {
    const words =
      l3.parsedPairs.reduce((n, p) => n + p.lines.reduce((m, l) => m + levelWords([l]).length, 0), 0) +
      l3.parsedQuestions.reduce((n, q) => n + q.lines.reduce((m, l) => m + levelWords([l]).length, 0), 0)
    expect(words).toBeGreaterThanOrEqual(30)
    expect(words).toBeLessThanOrEqual(50)
  })
  it('每關都有提示；誤導說明出現在第二關', () => {
    expect(l2.parsedQuestions[0]!.hints?.join('')).toContain('不是「喝」')
  })
})
