// SPDX-License-Identifier: MIT
// 組字器狀態邏輯（純函式，無 DOM——測試直接覆蓋）

import type { GrammarKey, Line, LineRow, Word } from '@zephrism/core'
import { parseText, serializeText, ZnError } from '@zephrism/core'

export interface EditorState {
  lines: Line[]
  mode: 'colour' | 'mono'
  currentLine: number // 編輯中的行（0 起，由左往右）
  selection: { line: number; row: number } | null // 選取的字（row 為 rows 索引）
}

export const initialState = (): EditorState => ({
  lines: [emptyLine()],
  mode: 'colour',
  currentLine: 0,
  selection: null,
})

export const emptyLine = (): Line => ({ rows: [] })

// ---- 行編輯操作（由下往上：row 0 是最先寫的＝最下方） ----

export function addWord(state: EditorState, word: Word): EditorState {
  const lines = state.lines.map((l, i) => (i === state.currentLine ? { rows: [...l.rows, { word }] } : l))
  return { ...state, lines }
}

export function replaceWord(state: EditorState, line: number, row: number, word: Word): EditorState {
  const lines = state.lines.map((l, i) => (i === line ? { rows: l.rows.map((r, j) => (j === row ? { word } : r)) } : l))
  return { ...state, lines, selection: { line, row } }
}

export function removeRow(state: EditorState, line: number, row: number): EditorState {
  const lines = state.lines.map((l, i) => (i === line ? { rows: l.rows.filter((_, j) => j !== row) } : l))
  return { ...state, lines, selection: null }
}

export function moveRow(state: EditorState, line: number, row: number, dir: -1 | 1): EditorState {
  const target = row + dir
  const rows = state.lines[line]!.rows
  if (target < 0 || target >= rows.length) return state
  const swapped = [...rows]
  ;[swapped[row], swapped[target]] = [swapped[target]!, swapped[row]!]
  const lines = state.lines.map((l, i) => (i === line ? { rows: swapped as LineRow[] } : l))
  return { ...state, lines }
}

export function addRow(state: EditorState, row: LineRow): EditorState {
  const lines = state.lines.map((l, i) => (i === state.currentLine ? { rows: [...l.rows, row] } : l))
  return { ...state, lines }
}

export function setHead(state: EditorState, kind: 'time' | 'space', id: string | null): EditorState {
  const rows = [...state.lines[state.currentLine]!.rows]
  const idx = rows.findIndex((r) => 'head' in r)
  if (id === null) {
    if (idx < 0) return state
    const head = { ...(rows[idx] as { head: Record<string, string | undefined> }).head }
    delete head[kind]
    if (Object.keys(head).length) rows[idx] = { head }
    else rows.splice(idx, 1) // head 列清空就移除
  } else if (idx >= 0) {
    const head = { ...(rows[idx] as { head: Record<string, string | undefined> }).head, [kind]: id }
    rows[idx] = { head }
  } else {
    rows.unshift({ head: { [kind]: id } })
  }
  const lines = state.lines.map((l, i) => (i === state.currentLine ? { rows } : l))
  return { ...state, lines }
}

export function addLine(state: EditorState): EditorState {
  return { ...state, lines: [...state.lines, emptyLine()], currentLine: state.lines.length }
}

export function removeLine(state: EditorState, index: number): EditorState {
  const lines = state.lines.filter((_, i) => i !== index)
  const safe = lines.length ? lines : [emptyLine()]
  return { ...state, lines: safe, currentLine: Math.min(state.currentLine, safe.length - 1) }
}

// ---- ZN 同步 ----

export function toZn(state: EditorState): string {
  return serializeText(state.lines)
}

export function fromZn(state: EditorState, zn: string): { state: EditorState; error: string | null } {
  try {
    const lines = parseText(zn)
    if (!lines.length) return { state: { ...state, lines: [emptyLine()] }, error: null }
    return {
      state: { ...state, lines, currentLine: Math.min(state.currentLine, lines.length - 1), selection: null },
      error: null,
    }
  } catch (e) {
    const msg = e instanceof ZnError ? e.message : `ZN 解析失敗：${e instanceof Error ? e.message : String(e)}`
    return { state, error: msg }
  }
}

// ---- 網址分享 ----

export function encodeUrl(zn: string): string {
  return `${location.origin}${location.pathname}#zn=${encodeURIComponent(zn)}`
}

export function decodeUrlHash(hash: string): string | null {
  const m = hash.match(/^#zn=(.*)$/)
  if (!m) return null
  try {
    return decodeURIComponent(m[1]!)
  } catch {
    return null
  }
}

// ---- 預設值（SPEC §12）----
export const defaultWord = (): Word => ({ root: 'B01', pos: 'noun' })

// ---- 規則提示（ROADMAP Phase 2 任務 7）----

export interface Hint {
  level: 'info' | 'warn'
  text: string
}

export function computeHints(state: EditorState): Hint[] {
  const hints: Hint[] = []
  for (let li = 0; li < state.lines.length; li++) {
    const line = state.lines[li]!
    const rows = line.rows
    const head = rows.find((r) => 'head' in r) as { head: { time?: string; space?: string } } | undefined
    const words = rows.map((r, i) => ({ r: r as { word: Word }, i })).filter((x) => x.r.word)
    // 1. 有時間記號時，時態柱建議不上色
    if (head?.head.time) {
      for (const w of words) {
        if (w.r.word.tense?.time) {
          hints.push({
            level: 'warn',
            text: `第 ${li + 1} 行有時間記號（${head.head.time}），「${wordLabel(w.r.word)}」的時態柱建議不上色（{:${w.r.word.tense.aspect}}）——動詞跳出時間記號框架時才上色`,
          })
        }
      }
    }
    // 2. 動詞未在句末（主→受→動，最後一個字應是動詞）
    const lastWord = words.at(-1)
    const verbs = words.filter((w) => w.r.word.pos === 'verb')
    if (lastWord && verbs.length && lastWord.r.word.pos !== 'verb') {
      hints.push({
        level: 'warn',
        text: `第 ${li + 1} 行：語序為主→受→動（動詞在句末、寫得最高），但最上方的字不是動詞——若非刻意打亂語序，請調整`,
      })
    }
    // 3. 時態／質地只用於動詞
    for (const w of words) {
      if (w.r.word.pos && w.r.word.pos !== 'verb' && w.r.word.pos !== 'comp') {
        if (w.r.word.tense) hints.push({ level: 'warn', text: `「${wordLabel(w.r.word)}」：時態柱只用於動詞` })
        if (w.r.word.effort)
          hints.push({
            level: 'warn',
            text: `「${wordLabel(w.r.word)}」：質地（Effort）只用於動詞（單獨成字時作副詞）`,
          })
      }
    }
    // 4. 行首未標時空（僅提示，可省略＝現在、此處）
    if (!head && words.length >= 3) {
      hints.push({
        level: 'info',
        text: `第 ${li + 1} 行未標時間／空間記號（＝現在、此處）。描述特定時空的事件建議先標時空`,
      })
    }
    // 5. 終止線
    if (rows.length && !('bar' in rows.at(-1)! && (rows.at(-1) as { bar: string }).bar === 'end')) {
      hints.push({ level: 'info', text: `第 ${li + 1} 行句末建議加終止線（||）` })
    }
  }
  return hints
}

export function wordLabel(w: Word): string {
  if (typeof w.root === 'string') return w.root
  if (Array.isArray(w.root)) return w.root.join('+')
  return `=${w.root.compound}`
}

// ---- 字根搜尋 ----

export interface SearchableRoot {
  code: string
  zh: string
  meanings: string[]
  group: string
}

export function filterRoots(roots: SearchableRoot[], query: string, group: string | 'all'): SearchableRoot[] {
  const q = query.trim().toLowerCase()
  return roots.filter((r) => {
    if (group !== 'all' && r.group !== group) return false
    if (!q) return true
    return r.zh.includes(q) || r.code.toLowerCase().includes(q) || r.meanings.some((m) => m.toLowerCase().includes(q))
  })
}

// ---- 文法家族（同家族互斥的選項群） ----

export const GRAMMAR_FAMILIES: Array<{ family: string; zh: string; options: Array<{ key: GrammarKey; zh: string }> }> =
  [
    {
      family: 'case',
      zh: '格（三角）',
      options: [
        { key: 'subj', zh: '主格 ▲' },
        { key: 'obj', zh: '受格 ▽' },
        { key: 'poss', zh: '所有格 ◁' },
      ],
    },
    {
      family: 'person',
      zh: '人稱（菱點）',
      options: [
        { key: 'p1', zh: '第一人稱' },
        { key: 'p2', zh: '第二人稱' },
        { key: 'p3', zh: '第三人稱' },
      ],
    },
    {
      family: 'quantity',
      zh: '量（圓）',
      options: [
        { key: 'pl', zh: '複數（們）' },
        { key: 'more', zh: '比較（更）' },
        { key: 'most', zh: '最高（最）' },
      ],
    },
    {
      family: 'mood',
      zh: '語氣（方）',
      options: [
        { key: 'neg', zh: '否定' },
        { key: 'q', zh: '疑問' },
        { key: 'cmd', zh: '命令' },
      ],
    },
  ]
