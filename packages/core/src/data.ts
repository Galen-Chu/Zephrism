// SPDX-License-Identifier: MIT
// 資料載入與驗證：data/ 是唯一資料來源（CLAUDE.md 規則，不得手改）。
// 以 JSON import attribute 直接引用 repo 根目錄的 data/*.json，由 bundler 內嵌。

import compoundsFile from '../../../data/compounds.json' with { type: 'json' }
import marksFile from '../../../data/marks.json' with { type: 'json' }
import relationsFile from '../../../data/relations.json' with { type: 'json' }
import rootsFile from '../../../data/roots.json' with { type: 'json' }
import type { CompoundsFile, GrammarItem, MarksFile, RelationsFile, Root, RootsFile } from './types.js'

export const ROOTS = rootsFile as unknown as RootsFile
export const MARKS = marksFile as unknown as MarksFile
export const RELATIONS = relationsFile as unknown as RelationsFile
export const COMPOUNDS = compoundsFile as unknown as CompoundsFile

export const ROOT: Record<string, Root> = Object.fromEntries(ROOTS.roots.map((r) => [r.code, r]))
export const ROOT_BY_ZH: Record<string, Root> = Object.fromEntries(ROOTS.roots.map((r) => [r.zh, r]))
export const COMPOUND = Object.fromEntries(COMPOUNDS.compounds.map((c) => [c.zh, c]))
export const TIME: Record<string, { id: string; zh: string; d: string; fill: string }> = Object.fromEntries(
  MARKS.time_marks.items.map((m) => [m.id, m]),
)
export const SPACE: Record<string, { id: string; zh: string; d: string; fill: string }> = Object.fromEntries(
  MARKS.space_marks.items.map((m) => [m.id, m]),
)
export const MUSIC: Record<
  string,
  { id: string; zh: string; d: string; fill: string; lane_d?: string; lane_fill?: string }
> = Object.fromEntries(MARKS.music_marks.items.map((m) => [m.id, m]))
export const REL: Record<string, { code: string; zh: string; d: string }> = Object.fromEntries(
  RELATIONS.groups.flatMap((g) => g.items).map((m) => [m.code, m]),
)

export const GRAMMAR_ITEMS: Record<string, GrammarItem> = Object.fromEntries(MARKS.grammar.items.map((m) => [m.id, m]))
export const GRAMMAR_FAMILY: Record<string, string> = Object.fromEntries(
  MARKS.grammar.items.map((m) => [m.id, m.family]),
)
export const GRAMMAR_ORDER: Record<string, number> = {
  subj: 0,
  obj: 0,
  poss: 0,
  p1: 1,
  p2: 1,
  p3: 1,
  pl: 2,
  more: 2,
  most: 2,
  neg: 3,
  q: 3,
  cmd: 3,
}

/** 驗證資料完整性（計數、唯一性、引用完整性）。載入失敗會丟出繁中錯誤。 */
export function validateData(): void {
  const errs: string[] = []
  if (ROOTS.count !== 180 || ROOTS.roots.length !== 180)
    errs.push(`字根數應為 180，實為 ${ROOTS.roots.length}（count 欄位 ${ROOTS.count}）`)
  const codes = new Set<string>()
  const zhs = new Set<string>()
  for (const r of ROOTS.roots) {
    if (codes.has(r.code)) errs.push(`字根代碼重複：${r.code}`)
    codes.add(r.code)
    if (zhs.has(r.zh)) errs.push(`字根中文名重複：${r.zh}`)
    zhs.add(r.zh)
    if (!r.skeleton) errs.push(`字根 ${r.code} 缺 skeleton`)
    if (!(r.group in ROOTS.groups)) errs.push(`字根 ${r.code} 群組 ${r.group} 未定義`)
  }
  const expect = (n: number, got: number, what: string) => {
    if (n !== got) errs.push(`${what}應為 ${n} 個，實為 ${got} 個`)
  }
  expect(5, MARKS.pos.items.length, '詞性')
  expect(12, MARKS.grammar.items.length, '文法形狀')
  expect(9, MARKS.time_marks.items.length, '時間記號')
  expect(9, MARKS.space_marks.items.length, '空間記號')
  expect(8, MARKS.music_marks.items.length, '樂譜記號')
  expect(12, Object.keys(MARKS.tense.samples).length, '時態柱組合')
  expect(48, RELATIONS.groups.flatMap((g) => g.items).length, '指示類')
  expect(10, COMPOUNDS.compounds.length, '複合詞')
  for (const c of COMPOUNDS.compounds) {
    for (const rc of c.roots) if (!ROOT[rc]) errs.push(`複合詞「${c.zh}」引用不存在的字根 ${rc}`)
  }
  for (const g of MARKS.grammar.items) {
    if (!(g.id in GRAMMAR_ORDER)) errs.push(`文法 ${g.id} 未列入家族順序表`)
  }
  if (errs.length) throw new Error(`資料驗證失敗：\n${errs.map((e) => `  - ${e}`).join('\n')}`)
}
