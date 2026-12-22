// SPDX-License-Identifier: MIT
// 關卡編輯器狀態邏輯（純函式，無 DOM）。
// 草稿（Draft）＝表單好編輯的鬆散形態；toRawLevel() 收斂成 packages/game 的 levels/*.json 格式，
// 驗證與判定直接重用 @zephrism/game 的 loadLevel／judgeRead。

import { judgeRead, loadLevel, type RawLevel, type RawQuestion } from '@zephrism/game'

export interface DraftPair {
  zn: string
  zh: string
}
export interface DraftQuestion {
  id: string
  kind: 'read' | 'order'
  zn: string
  answer: string // read：標準答案；order：顯示用中文（存到 zh）
  accept: string // 逗號分隔
  hints: string // 每行一條
}
export interface Draft {
  id: string
  title: string
  summary: string
  stage: string
  mono: boolean
  pairs: DraftPair[]
  questions: DraftQuestion[]
}

export const emptyDraft = (): Draft => ({
  id: '',
  title: '',
  summary: '',
  stage: '',
  mono: true,
  pairs: [
    { zn: '', zh: '' },
    { zn: '', zh: '' },
  ],
  questions: [{ id: 'q1', kind: 'read', zn: '', answer: '', accept: '', hints: '' }],
})

const splitLines = (s: string): string[] =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean)
const splitCommas = (s: string): string[] => splitLines(s) // accept：一行一條（語句可能內含逗號，不能用逗號分隔）

/** 草稿 → 題庫 JSON 形態（丟空欄位，與 shipped levels 一致） */
export function toRawLevel(d: Draft): RawLevel {
  const raw: RawLevel = {
    id: d.id.trim(),
    title: d.title.trim(),
    summary: d.summary.trim() || undefined,
    stage: d.stage.trim() || undefined,
    mono: d.mono,
    pairs: d.pairs.filter((p) => p.zn.trim() || p.zh.trim()).map((p) => ({ zn: p.zn.trim(), zh: p.zh.trim() })),
    questions: d.questions
      .filter((q) => q.zn.trim() || q.answer.trim())
      .map<RawQuestion>((q) => {
        const base: RawQuestion = { id: q.id.trim(), kind: q.kind, zn: q.zn.trim() }
        if (q.kind === 'read') {
          return { ...base, answer: q.answer.trim(), accept: splitCommas(q.accept), hints: splitLines(q.hints) }
        }
        return { ...base, zh: q.answer.trim(), hints: splitLines(q.hints) }
      }),
  }
  // 空的選擇性欄位留 undefined：JSON.stringify 序列化時自動省略
  return raw
}

/** 題庫 JSON → 草稿（匯入既有關卡續編） */
export function fromRawLevel(raw: RawLevel): Draft {
  return {
    id: raw.id ?? '',
    title: raw.title ?? '',
    summary: raw.summary ?? '',
    stage: raw.stage ?? '',
    mono: raw.mono !== false,
    pairs: (raw.pairs?.length
      ? raw.pairs
      : [
          { zn: '', zh: '' },
          { zn: '', zh: '' },
        ]
    ).map((p) => ({
      zn: p.zn ?? '',
      zh: p.zh ?? '',
    })),
    questions: (raw.questions?.length ? raw.questions : [emptyDraft().questions[0]!]).map((q, i) => ({
      id: q.id ?? `q${i + 1}`,
      kind: q.kind ?? 'read',
      zn: q.zn ?? '',
      answer: (q.kind === 'order' ? q.zh : q.answer) ?? '',
      accept: (q.accept ?? []).join('\n'),
      hints: (q.hints ?? []).join('\n'),
    })),
  }
}

export interface Validation {
  ok: boolean
  errors: string[]
}

/** 用遊戲本身載入時的同一套規則驗證（ZN 可解析、read 有答案、order 有中文、pairs ≥ 2） */
export function validateDraft(d: Draft): Validation {
  try {
    loadLevel(toRawLevel(d))
    return { ok: true, errors: [] }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return {
      ok: false,
      errors: msg
        .split('\n')
        .filter((l) => l.trim().startsWith('-'))
        .map((l) => l.trim().replace(/^- /, '')),
    }
  }
}

/** 判定預檢：拿 read 題的草稿答案欄當題目、測試輸入當作答，回傳遊戲的判定結果 */
export function previewJudge(q: DraftQuestion, testAnswer: string, synonyms: Record<string, string>): boolean {
  const raw: RawQuestion = {
    id: q.id || 'q',
    kind: 'read',
    zn: q.zn,
    answer: q.answer,
    accept: splitCommas(q.accept),
  }
  return judgeRead(raw, testAnswer, synonyms).ok
}

/** 匯出的 JSON 字串（2 空格縮排） */
export const serializeLevel = (d: Draft): string => JSON.stringify(toRawLevel(d), null, 2)
