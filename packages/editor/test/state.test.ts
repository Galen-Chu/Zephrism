// SPDX-License-Identifier: MIT
// 組字器狀態邏輯測試（純函式；SPEC §12 預設值與 ROADMAP Phase 2 任務 7 提示）

import { parseLine, ROOT_BY_ZH } from '@zephrism/core'
import { describe, expect, it } from 'vitest'
import {
  addLine,
  addRow,
  addWord,
  computeHints,
  decodeUrlHash,
  defaultWord,
  filterRoots,
  fromZn,
  initialState,
  removeLine,
  removeRow,
  replaceWord,
  setHead,
  toZn,
} from '../src/state.js'

const word = (zn: string) => parseLine(zn).rows.find((r) => 'word' in r)!.word!

describe('行編輯操作', () => {
  it('addWord：加到目前行（row 0 是最先寫＝最下方）', () => {
    let s = initialState()
    s = addWord(s, word('人.n'))
    s = addWord(s, word('火.v'))
    expect(s.lines[0]!.rows.map((r) => ('word' in r ? r.word.pos : ''))).toEqual(['noun', 'verb'])
  })

  it('removeRow／replaceWord／addRow（指示類與欄線）', () => {
    let s = initialState()
    s = addWord(s, word('人.n'))
    s = addWord(s, word('火.v'))
    s = removeRow(s, 0, 0)
    expect(s.lines[0]!.rows).toHaveLength(1)
    s = replaceWord(s, 0, 0, word('林.n'))
    expect(toZn(s)).toBe(`${ROOT_BY_ZH.林!.code}.n`)
    s = addRow(s, { relation: 'R20' })
    s = addRow(s, { bar: 'end' })
    expect(toZn(s)).toBe(`${ROOT_BY_ZH.林!.code}.n ~R20 ||`)
  })

  it('setHead：行首時間／空間；兩者都有；清除', () => {
    let s = initialState()
    s = addWord(s, word('人.n'))
    s = setHead(s, 'time', 'now')
    expect(toZn(s)).toBe('@now B01.n')
    s = setHead(s, 'space', 'far')
    expect(toZn(s)).toBe('@now #far B01.n')
    s = setHead(s, 'time', null)
    expect(toZn(s)).toBe('#far B01.n')
    s = setHead(s, 'space', null)
    expect(toZn(s)).toBe('B01.n')
  })

  it('多行：addLine／removeLine（至少保留一行）', () => {
    let s = initialState()
    s = addWord(s, word('人.n'))
    s = addLine(s)
    expect(s.currentLine).toBe(1)
    s = addWord(s, word('火.v'))
    expect(toZn(s).split('\n')).toHaveLength(2)
    s = removeLine(s, 0)
    expect(toZn(s)).toBe('E03.v')
    s = removeLine(s, 0)
    expect(s.lines).toHaveLength(1)
  })
})

describe('ZN 雙向同步', () => {
  it('toZn ↔ fromZn 往返不變（含多行）', () => {
    const zn = '@long_ago #far B01.n[subj] S08.n[obj] =守護.v{:l}!repeat ||\nE03.v{:s}<111--> ||'
    const s1 = fromZn(initialState(), zn).state
    expect(toZn(s1)).toBe(zn)
    const s2 = fromZn(s1, toZn(s1)).state
    expect(toZn(s2)).toBe(zn)
  })

  it('錯誤 ZN：保留原狀態並回繁中錯誤', () => {
    const s = initialState()
    const { state: s2, error } = fromZn(s, 'Q99.n')
    expect(error).toMatch(/找不到字根/)
    expect(s2).toBe(s)
  })

  it('空白 ZN → 一行空行', () => {
    const { state: s, error } = fromZn(initialState(), '')
    expect(error).toBeNull()
    expect(s.lines).toHaveLength(1)
    expect(s.lines[0]!.rows).toHaveLength(0)
  })
})

describe('SPEC §12 預設值', () => {
  it('defaultWord：名詞、無文法／時態／質地', () => {
    expect(defaultWord()).toEqual({ root: 'B01', pos: 'noun' })
  })
})

describe('規則提示', () => {
  it('有時間記號且動詞上色 → 建議不上色', () => {
    let s = initialState()
    s = addWord(s, word('人.n[subj,p1]'))
    s = addWord(s, word('=騙.v[neg]{past:m}'))
    s = setHead(s, 'time', 'before')
    const hints = computeHints(s)
    expect(hints.some((h) => h.text.includes('建議不上色'))).toBe(true)
  })
  it('時間記號下不上色（{:m}）→ 無此提示', () => {
    let s = initialState()
    s = addWord(s, word('=騙.v[neg]{:m}'))
    s = setHead(s, 'time', 'before')
    expect(computeHints(s).some((h) => h.text.includes('建議不上色'))).toBe(false)
  })
  it('動詞不在句末 → 語序提示', () => {
    let s = initialState()
    s = addWord(s, word('火.v'))
    s = addWord(s, word('人.n')) // 名詞在最後（最高）
    s = addRow(s, { bar: 'end' })
    expect(computeHints(s).some((h) => h.text.includes('主→受→動'))).toBe(true)
  })
  it('時態／質地掛在名詞上 → 提示只用於動詞', () => {
    let s = initialState()
    s = addWord(s, word('人.n{past:l}<111-->'))
    const hints = computeHints(s)
    expect(hints.some((h) => h.text.includes('時態柱只用於動詞'))).toBe(true)
    expect(hints.some((h) => h.text.includes('只用於動詞（單獨成字時作副詞）'))).toBe(true)
  })
  it('句末缺終止線 → 提示（info）', () => {
    let s = initialState()
    s = addWord(s, word('人.n'))
    expect(computeHints(s).some((h) => h.level === 'info' && h.text.includes('終止線'))).toBe(true)
  })
})

describe('字根搜尋', () => {
  const roots = [
    { code: 'S01', zh: '日', meanings: ['時間', '光', '真實'], group: 'sky' },
    { code: 'B01', zh: '人', meanings: ['人類'], group: 'body' },
  ]
  it('中文／意義／代碼／分類過濾', () => {
    expect(filterRoots(roots, '人', 'all')).toHaveLength(1)
    expect(filterRoots(roots, '光', 'all')).toHaveLength(1)
    expect(filterRoots(roots, 's01', 'all')).toHaveLength(1)
    expect(filterRoots(roots, '', 'sky')).toHaveLength(1)
    expect(filterRoots(roots, 'zzz', 'all')).toHaveLength(0)
  })
})

describe('網址分享', () => {
  it('decodeUrlHash 解回 ZN；壞 hash 回 null', () => {
    expect(decodeUrlHash('#zn=%40now%20%E4%BA%BA.n%20%7C%7C')).toBe('@now 人.n ||')
    expect(decodeUrlHash('#other=1')).toBeNull()
  })
})

describe('.zn 檔載入', () => {
  it('註解與空行忽略、多行還原；正規化後可再存回', () => {
    const file = '// 第一行是註解\n@now 人.n ||\n\n#far 火.v{:m} ||\n'
    const r = fromZn(initialState(), file)
    expect(r.error).toBeNull()
    expect(r.state.lines).toHaveLength(2)
    expect(toZn(r.state)).toBe('@now B01.n ||\n#far E03.v{:m} ||')
  })
  it('壞檔內容回報繁中錯誤且狀態不變', () => {
    const s = initialState()
    const r = fromZn(s, 'Q99.n ||')
    expect(r.error).toMatch(/找不到/)
    expect(r.state).toBe(s)
  })
})
