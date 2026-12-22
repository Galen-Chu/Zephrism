// SPDX-License-Identifier: MIT
// Zephrism v1.0 資料與字形型別（docs/DATA.md）

// ---- data/*.json ----
export interface RootGroup {
  class: string;
  prefix: string;
  zh: string;
  desc: string;
}

export interface Root {
  code: string;            // 唯一代碼：分類字首＋兩位數
  zh: string;              // 中文名，也可用於 ZN
  meanings: string[];
  class: 'nature' | 'body' | 'spirit';
  group: 'sky' | 'earth' | 'grow' | 'life' | 'body' | 'spirit';
  skeleton: string;        // 64×64 中心線；外框 = ink(skeleton)
  facet: string | null;    // 可選切面細線（stroke 1.8）
}

export interface RootsFile {
  count: number;
  grid?: string;
  groups: Record<string, RootGroup>;
  roots: Root[];
}

export interface PosItem { id: string; zh: string; tone: string; path: string; }
export interface GrammarItem { id: string; family: string; zh: string; shape: string; d: string; fl: string; }
export interface TenseSample { time: string; aspect: string; zh: string; o: string; fl: string; h: string; }
export interface TimeSpaceItem { id: string; zh: string; degrees?: string; meaning?: string; d: string; fill: string; }
export interface MusicItem { id: string; source: string; scope: string; zh: string; use: string; d: string; fill: string; lane_d?: string; lane_fill?: string; }
export interface EffortDimension { id: string; zh: string; en: string; one: string; zero: string; one_seg?: string; zero_seg?: string; }

export interface MarksFile {
  version: string;
  pos: { grid: string; note: string; items: PosItem[] };
  grammar: { grid: string; note: string; order: string[]; items: GrammarItem[] };
  tense: { grid: string; position: string; note: string; time: Record<string, string>; aspect: Record<string, string>; samples: Record<string, TenseSample> };
  effort: {
    grid: string; position: string; note: string;
    dimensions: EffortDimension[];
    basic_actions: Record<string, string>;
    basic_actions_key: Record<string, string>;
    states: Record<string, string>;
    drives: Record<string, string>;
  };
  time_marks: { grid: string; lane: string; note: string; items: TimeSpaceItem[] };
  space_marks: { grid: string; lane: string; note: string; items: TimeSpaceItem[] };
  music_marks: { grid: string; lane: string; note: string; items: MusicItem[] };
}

export interface RelationItem { code: string; zh: string; source: string; use: string; d: string; }
export interface RelationsFile {
  version: string;
  count: number;
  grid?: string;
  color: string;
  note?: string;
  rules?: string[];
  not_added?: Array<{ zh: string; by: string }>;
  groups: Array<{ group?: string; zh?: string; items: RelationItem[] }>;
}

export interface Compound { zh: string; kind: string; roots: string[]; note: string; indicator?: { x: number; y: number; r: number }; }
export interface CompoundsFile { count: number; compounds: Compound[]; }

// ---- 字形（Glyph / Word）----
export type PosId = 'noun' | 'verb' | 'adj' | 'adv' | 'comp';
export type GrammarKey = 'subj' | 'obj' | 'poss' | 'p1' | 'p2' | 'p3' | 'pl' | 'more' | 'most' | 'neg' | 'q' | 'cmd';
export type TenseTime = 'past' | 'now' | 'fut';
export type TenseAspect = 's' | 'm' | 'l';

export type RootRef = string | string[] | { compound: string };

export interface EffortSpec {
  weight: 0 | 1 | null;
  time: 0 | 1 | null;
  space: 0 | 1 | null;
  flow: 0 | 1 | null;
  conscious: 0 | 1 | null;
}

export interface Word {
  root: RootRef;
  pos?: PosId;
  grammar?: GrammarKey[];
  tense?: { time: TenseTime | null; aspect: TenseAspect };
  effort?: EffortSpec;
  music?: string;
}

export type LineRow =
  | { head: { time?: string; space?: string } }
  | { bar: 'single' | 'end' }
  | { relation: string }
  | { word: Word };

export interface Line {
  rows: LineRow[];
}

export type Text = Line[];

// ---- 輸出選項 ----
export interface RenderOptions {
  mode?: 'colour' | 'mono';
  transparent?: boolean;
  scale?: number;
  title?: string;
}
