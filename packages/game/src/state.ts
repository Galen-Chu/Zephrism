// SPDX-License-Identifier: MIT
// Zephrism 解碼遊戲 — 純狀態機（不碰 DOM）：題庫驗證、判定、筆記、進度、洗牌。
// 判定規則（ROADMAP Phase 4）：逐字比對＋語意等價（同義詞表），寬鬆比對留待日後。

import {
  parseLine, serializeWord,
  type Line, type Word,
} from '@zephrism/core';

export interface RawPair { zn: string; zh: string }
export interface RawQuestion {
  id: string;
  kind: 'read' | 'order';
  zn: string;
  zh?: string;
  answer?: string;
  accept?: string[];
  hints?: string[];
  hintsNote?: string;
}
export interface RawLevel {
  id: string; title: string; summary?: string; mono?: boolean; stage?: string;
  pairs: RawPair[]; questions: RawQuestion[];
}
export interface Level extends RawLevel {
  /** 每題的列（pairs 也解析，供比對工具用） */
  parsedPairs: Array<{ zn: string; zh: string; lines: Line[] }>;
  parsedQuestions: Array<RawQuestion & { lines: Line[] }>;
}

export type Notes = Record<string, string>;
export interface Progress { tries: number; solved: boolean }
export type ProgressMap = Record<string, Progress>;

// ===== 題庫驗證 =====

/** 載入並驗證關卡：ZN 全部要能解析、read 題要有答案、order 題要有中文。失敗丟繁中錯誤。 */
export function loadLevel(raw: RawLevel): Level {
  const errs: string[] = [];
  if (!raw.id || !raw.title) errs.push('關卡需要 id 與 title');
  if (!Array.isArray(raw.pairs) || raw.pairs.length < 2) errs.push('開局對照句至少 2 組（SPEC §14）');
  if (!Array.isArray(raw.questions) || raw.questions.length === 0) errs.push('至少要有 1 題');

  const parsedPairs = (raw.pairs ?? []).map((p, i) => {
    try {
      return { zn: p.zn, zh: p.zh, lines: parseTextToLines(p.zn, `對照句 ${i + 1}`) };
    } catch (e) {
      errs.push(e instanceof Error ? e.message : String(e));
      return { zn: p.zn, zh: p.zh, lines: [] as Line[] };
    }
  });
  const parsedQuestions = (raw.questions ?? []).map((q, i) => {
    const label = `題目 ${i + 1}（${q.id || '無 id'}）`;
    try {
      const lines = parseTextToLines(q.zn, label);
      if (q.kind === 'read' && !q.answer) errs.push(`${label}：read 題需要 answer`);
      if (q.kind === 'order' && !q.zh) errs.push(`${label}：order 題需要 zh`);
      return { ...q, lines };
    } catch (e) {
      errs.push(e instanceof Error ? e.message : String(e));
      return { ...q, lines: [] as Line[] };
    }
  });
  if (errs.length) throw new Error('題庫驗證失敗：\n' + errs.map((e) => '  - ' + e).join('\n'));
  return { ...raw, parsedPairs, parsedQuestions };
}

function parseTextToLines(zn: string, label: string): Line[] {
  const parts = zn.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) throw new Error(`${label}：ZN 是空的`);
  try {
    return parts.map((p) => parseLine(p));
  } catch (e) {
    throw new Error(`${label}：${e instanceof Error ? e.message : String(e)}`);
  }
}

// ===== 單字清單（order 題的字卡、比對工具）=====

/** 取一行裡的單字（由下到上＝ ZN 書寫順序） */
export function lineWords(line: Line): Word[] {
  return line.rows.filter((r): r is Extract<typeof r, { word: Word }> => 'word' in r).map((r) => r.word);
}

/** 取整份文字的單字序列（行由左至右、行內由下到上） */
export function levelWords(lines: Line[]): Word[] {
  return lines.flatMap(lineWords);
}

/** 穩定洗牌（用題號當種子，重載也不變） */
export function shuffledIndices(seed: string, n: number): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  const idx = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 13), 2654435761);
    const j = (h >>> 8) % (i + 1);
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  return idx;
}

// ===== 判定 =====

const PUNCT = /[。！？，、；：「」『』（）()\[\]!.?,;:"'\s]/g;

/** 標點與空白去除＋同義詞換成標準形（長詞優先） */
export function normalizeZh(s: string, synonyms: Record<string, string> = {}): string {
  let out = s.replace(PUNCT, '');
  const keys = Object.keys(synonyms).sort((a, b) => b.length - a.length);
  for (const k of keys) out = out.split(k).join(synonyms[k]!);
  return out;
}

export interface JudgeResult { ok: boolean; normalizedAnswer: string; normalizedSubmission: string }

/** read 題判定：逐字比對＋同義詞等價＋每題 accept 清單 */
export function judgeRead(q: RawQuestion, submission: string, synonyms: Record<string, string> = {}): JudgeResult {
  const cands = [q.answer ?? '', ...(q.accept ?? [])].filter(Boolean);
  const sub = normalizeZh(submission, synonyms);
  const ok = cands.some((c) => normalizeZh(c, synonyms) === sub);
  return { ok, normalizedAnswer: normalizeZh(q.answer ?? '', synonyms), normalizedSubmission: sub };
}

/** order 題判定：送出的原始索引序列要等於由下到上、行由左至右的順序 */
export function judgeOrder(submitted: number[]): boolean {
  return submitted.length > 0 && submitted.every((v, i) => v === i);
}

// ===== 筆記本 =====

export type NotebookEntry = { key: string; kind: 'root' | 'compound' | 'pair' | 'pos' | 'grammar'; label: string };

/** 盤點關卡出現過的字根／複合／記號，作為筆記本的欄位 */
export function notebookEntries(level: Level): NotebookEntry[] {
  const map = new Map<string, NotebookEntry>();
  const addWord = (w: Word) => {
    const r = w.root;
    if (typeof r === 'string') {
      if (r.includes('+')) {
        map.set(r, { key: r, kind: 'pair', label: r });
      } else {
        map.set(r, { key: r, kind: 'root', label: r });
      }
    } else if (Array.isArray(r)) {
      map.set(r.join('+'), { key: r.join('+'), kind: 'pair', label: r.join('+') });
    } else if (r) {
      map.set(r.compound, { key: r.compound, kind: 'compound', label: '=' + r.compound });
    }
    if (w.pos) map.set('pos:' + w.pos, { key: 'pos:' + w.pos, kind: 'pos', label: w.pos });
    for (const g of w.grammar ?? []) map.set('gr:' + g, { key: 'gr:' + g, kind: 'grammar', label: g });
  };
  for (const p of level.parsedPairs) for (const l of p.lines) for (const w of lineWords(l)) addWord(w);
  for (const q of level.parsedQuestions) for (const l of q.lines) for (const w of lineWords(l)) addWord(w);
  return [...map.values()];
}

export const setNote = (notes: Notes, key: string, text: string): Notes => ({ ...notes, [key]: text });

// ===== 進度 =====

export const initialProgress = (level: Level): ProgressMap =>
  Object.fromEntries(level.parsedQuestions.map((q) => [q.id, { tries: 0, solved: false }]));

export const recordTry = (prog: ProgressMap, qid: string, ok: boolean): ProgressMap => {
  const p = prog[qid] ?? { tries: 0, solved: false };
  return { ...prog, [qid]: { tries: p.tries + 1, solved: p.solved || ok } };
};

export const levelComplete = (prog: ProgressMap): boolean =>
  Object.values(prog).length > 0 && Object.values(prog).every((p) => p.solved);

/** 給字卡與比對工具用的單字顯示字串（正規化 ZN 單字） */
export const serializeForDisplay = (w: Word): string => serializeWord(w);
