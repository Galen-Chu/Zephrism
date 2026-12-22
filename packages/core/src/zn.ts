// SPDX-License-Identifier: MIT
// Zephrism Notation（ZN）解析與序列化（SPEC §11）。
// 解析錯誤訊息為繁體中文並指出無法解析的 token 與原因。

import { COMPOUND, GRAMMAR_FAMILY, GRAMMAR_ORDER, MUSIC, REL, ROOT, ROOT_BY_ZH, SPACE, TIME } from './data.js'
import type { GrammarKey, Line, LineRow, PosId, RootRef, TenseAspect, TenseTime, Word } from './types.js'

export const POS_ID: Record<string, PosId> = { n: 'noun', v: 'verb', a: 'adj', d: 'adv', c: 'comp' }
const POS_CHAR: Record<string, string> = { noun: 'n', verb: 'v', adj: 'a', adv: 'd', comp: 'c' }

export class ZnError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ZnError'
  }
}

function parseRef(ref: string): RootRef {
  if (ref.startsWith('=')) {
    const name = ref.slice(1)
    if (!COMPOUND[name]) throw new ZnError(`ZN：找不到複合詞「${name}」（${ref}）`)
    return { compound: name }
  }
  const parts = ref.split('+').map((p) => (ROOT[p] ? p : ROOT_BY_ZH[p] ? ROOT_BY_ZH[p]!.code : null))
  if (parts.some((p) => !p)) throw new ZnError(`ZN：找不到字根「${ref}」（可用字根代碼或中文名）`)
  return parts.length === 1 ? parts[0]! : (parts as string[])
}

const WORD_RE =
  /^([^.[{<!]+)(?:\.([nvadc]))?(?:\[([^\]]*)\])?(?:\{(past|now|fut)?:([sml])\})?(?:<([01-]{5})>)?(?:!(\w+))?$/

/** 文法清單正規化：依家族順序排序、去重、同家族互斥檢查 */
export function normalizeGrammar(list: string[]): GrammarKey[] {
  const seen = new Set<string>()
  const familySeen = new Map<string, string>()
  const out: GrammarKey[] = []
  for (const raw of list) {
    const k = raw.trim()
    if (!k) continue
    const family = GRAMMAR_FAMILY[k]
    if (!family) throw new ZnError(`ZN：未知的文法記號「${k}」（可用：subj obj poss p1 p2 p3 pl more most neg q cmd）`)
    const dup = familySeen.get(family)
    if (dup) throw new ZnError(`ZN：文法「${family}」家族只能標一個（${dup} 與 ${k} 衝突）`)
    familySeen.set(family, k)
    if (!seen.has(k)) {
      seen.add(k)
      out.push(k as GrammarKey)
    }
  }
  return out.sort((a, b) => GRAMMAR_ORDER[a]! - GRAMMAR_ORDER[b]!)
}

export function parseWord(tok: string): Word {
  const m = tok.match(WORD_RE)
  if (!m) {
    // 給出具體一點的原因
    const reasons: string[] = []
    if (!/^([^.[{<!]+)/.test(tok)) reasons.push('開頭必須是字根（代碼／中文／A+B／=複合詞）')
    else if (/\{[^}]*\}/.test(tok) && !/\{(past|now|fut)?:[sml]\}/.test(tok))
      reasons.push('時態格式應為 {過去/現在/未來:長度}，如 {past:l}、{:m}')
    else if (/<[^>]*>/.test(tok) && !/<[01-]{5}>/.test(tok))
      reasons.push('質地格式應為五個字元（1/0/-），順序 weight time space flow conscious')
    else if (
      /\[[^\]]*\]/.test(tok) &&
      tok
        .match(/\[([^\]]*)\]/)![1]
        .split(',')
        .every((s: string) => s.trim() in GRAMMAR_ORDER)
    )
      reasons.push('內含未知的文法記號')
    throw new ZnError(`ZN：無法解析字「${tok}」${reasons.length ? `：${reasons.join('；')}` : ''}`)
  }
  const [, ref, pos, gr, time, aspect, eff, music] = m
  const w: Word = { root: parseRef(ref!) }
  if (pos) w.pos = POS_ID[pos]!
  if (gr) w.grammar = normalizeGrammar(gr.split(','))
  if (aspect) w.tense = { time: (time || null) as TenseTime | null, aspect: aspect as TenseAspect }
  if (eff) {
    const v = [...eff].map((c) => (c === '-' ? null : (+c as 0 | 1)))
    w.effort = { weight: v[0]!, time: v[1]!, space: v[2]!, flow: v[3]!, conscious: v[4]! }
  }
  if (music) {
    if (!MUSIC[music]) throw new ZnError(`ZN：找不到樂譜記號「${music}」（可用：${Object.keys(MUSIC).join(' ')}）`)
    w.music = music
  }
  return w
}

export function parseLine(str: string): Line {
  const rows: LineRow[] = []
  let head: { head: { time?: string; space?: string } } | null = null
  for (const t of str.trim().split(/\s+/)) {
    if (!t) continue
    if (t.startsWith('@')) {
      head = head || { head: {} }
      const id = t.slice(1)
      if (!TIME[id]) throw new ZnError(`ZN：找不到時間記號「${id}」（可用：${Object.keys(TIME).join(' ')}）`)
      head.head.time = id
      continue
    }
    if (t.startsWith('#')) {
      head = head || { head: {} }
      const id = t.slice(1)
      if (!SPACE[id]) throw new ZnError(`ZN：找不到空間記號「${id}」（可用：${Object.keys(SPACE).join(' ')}）`)
      head.head.space = id
      continue
    }
    if (head) {
      rows.push(head)
      head = null
    }
    if (t === '|' || t === '||') {
      rows.push({ bar: t === '||' ? 'end' : 'single' })
      continue
    }
    if (t.startsWith('~')) {
      if (!REL[t.slice(1)]) throw new ZnError(`ZN：找不到指示類「${t.slice(1)}」（可用代碼 R01–R48）`)
      rows.push({ relation: t.slice(1) })
      continue
    }
    rows.push({ word: parseWord(t) })
  }
  if (head) rows.push(head)
  return { rows }
}

/** 多行文字（由左往右）。空白行與 // 註解行忽略。 */
export function parseText(text: string): Line[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('//'))
    .map((l) => parseLine(l))
}

// ---------- 序列化（正規化形式；serialize(parse(s)) 對正規化輸入為恆等） ----------

export function serializeWord(w: Word): string {
  let ref: string
  if (Array.isArray(w.root)) ref = w.root.join('+')
  else if (typeof w.root === 'string') ref = w.root
  else ref = `=${w.root.compound}`
  let s = ref
  if (w.pos) s += `.${POS_CHAR[w.pos]}`
  if (w.grammar?.length) s += `[${normalizeGrammar([...w.grammar]).join(',')}]`
  if (w.tense) s += `{${w.tense.time ?? ''}:${w.tense.aspect}}`
  if (w.effort)
    s +=
      '<' +
      [w.effort.weight, w.effort.time, w.effort.space, w.effort.flow, w.effort.conscious]
        .map((v) => (v == null ? '-' : String(v)))
        .join('') +
      '>'
  if (w.music) s += `!${w.music}`
  return s
}

export function serializeLine(line: Line): string {
  const toks: string[] = []
  for (const r of line.rows) {
    if ('head' in r) {
      if (r.head.time) toks.push(`@${r.head.time}`)
      if (r.head.space) toks.push(`#${r.head.space}`)
    } else if ('bar' in r) toks.push(r.bar === 'end' ? '||' : '|')
    else if ('relation' in r) toks.push(`~${r.relation}`)
    else toks.push(serializeWord(r.word))
  }
  return toks.join(' ')
}

export function serializeText(lines: Line[]): string {
  return lines.map((l) => serializeLine(l)).join('\n')
}
