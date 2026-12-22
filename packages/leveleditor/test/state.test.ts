// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import synonymsFile from '@zephrism/game/synonyms.json' with { type: 'json' }
import { describe, expect, it } from 'vitest'
import { emptyDraft, fromRawLevel, previewJudge, serializeLevel, toRawLevel, validateDraft } from '../src/state.js'

const SYN = (synonymsFile as { map: Record<string, string> }).map
const here = dirname(fileURLToPath(import.meta.url))
const storyLevel = JSON.parse(readFileSync(join(here, '../../game/levels/l3-story09.json'), 'utf8'))

const goodDraft = () => ({
  ...emptyDraft(),
  id: 'my-level',
  title: '第四關：測試',
  summary: '編輯器產生',
  stage: '字根',
  pairs: [
    { zn: '林.n ||', zh: '森林。' },
    { zn: '山.n 水.n ||', zh: '山與水。' },
  ],
  questions: [
    {
      id: 'q1',
      kind: 'read' as const,
      zn: '火.n',
      answer: '火',
      accept: '火焰\n烈焰',
      hints: '分類：地象。\n林燒起來會出現它。',
    },
    { id: 'q2', kind: 'order' as const, zn: '人.n 水.n ||', answer: '人與水。', accept: '', hints: '先人後水' },
  ],
})

describe('草稿 ↔ 題庫 JSON', () => {
  it('toRawLevel：丟空欄位、accept 逗號分隔、hints 逐行', () => {
    const raw = toRawLevel(goodDraft())
    expect(raw.id).toBe('my-level')
    expect(raw.summary).toBe('編輯器產生')
    expect(raw.pairs).toHaveLength(2)
    expect(raw.questions[0]).toMatchObject({
      kind: 'read',
      answer: '火',
      accept: ['火焰', '烈焰'],
      hints: ['分類：地象。', '林燒起來會出現它。'],
    })
    expect(raw.questions[1]).toMatchObject({ kind: 'order', zh: '人與水。' })
    expect(serializeLevel(goodDraft())).not.toContain('undefined')
  })

  it('空白的選擇性欄位不出現在 JSON', () => {
    const d = { ...goodDraft(), summary: '', stage: '' }
    expect(JSON.stringify(toRawLevel(d))).not.toContain('"summary"')
  })

  it('fromRawLevel → toRawLevel 對既有關卡往返一致（l3-story09；hintsNote 為設計者註記不編輯）', () => {
    const proj = (q: Record<string, unknown>) => {
      const { hintsNote: _drop, ...rest } = q
      return { ...rest, hints: (rest.hints as string[]) ?? [], accept: (rest.accept as string[]) ?? [] }
    }
    const round = toRawLevel(fromRawLevel(storyLevel))
    expect(round.id).toBe(storyLevel.id)
    expect(round.pairs).toEqual(storyLevel.pairs)
    expect(round.questions.map(proj)).toEqual(storyLevel.questions.map(proj))
  })

  it('空白列在收斂時丟棄', () => {
    const d = goodDraft()
    d.pairs.push({ zn: '', zh: '' })
    d.questions.push({ id: 'q3', kind: 'read', zn: '', answer: '', accept: '', hints: '' })
    expect(toRawLevel(d).pairs).toHaveLength(2)
    expect(toRawLevel(d).questions).toHaveLength(2)
  })
})

describe('驗證（重用遊戲載入規則）', () => {
  it('合格草稿通過', () => {
    expect(validateDraft(goodDraft())).toEqual({ ok: true, errors: [] })
  })
  it('少於 2 組對照句、壞 ZN、read 無答案都會列出', () => {
    const d = goodDraft()
    d.pairs = [d.pairs[0]!]
    const v = validateDraft(d)
    expect(v.ok).toBe(false)
    expect(v.errors.join('\n')).toMatch(/至少 2 組/)
    const bad = goodDraft()
    bad.questions[0]!.zn = 'Q99.n'
    expect(validateDraft(bad).errors.join('\n')).toMatch(/Q99|找不到/)
    const noAns = goodDraft()
    noAns.questions[0]!.answer = ''
    expect(validateDraft(noAns).errors.join('\n')).toMatch(/answer/)
  })
})

describe('判定預檢（重用遊戲 judgeRead）', () => {
  it('同義詞等價與 accept 都算對', () => {
    const q = goodDraft().questions[0]!
    expect(previewJudge(q, '火焰', SYN)).toBe(true)
    expect(previewJudge(q, '烈焰', SYN)).toBe(true)
    expect(previewJudge(q, '灰', SYN)).toBe(false)
  })
  it('「沒有＝沒」同義詞在預檢生效', () => {
    const q = { id: 't', kind: 'read' as const, zn: '人.n', answer: '以前我們沒有騙你。', accept: '', hints: '' }
    expect(previewJudge(q, '以前我們沒騙你', SYN)).toBe(true)
  })
})
