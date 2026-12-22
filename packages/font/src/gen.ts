// SPDX-License-Identifier: MIT
// Zephrism v1.0 字形集產生器：把 core 的幾何轉成字型輪廓（font units、y 向上）。
//
// 原則（CLAUDE.md：不改形狀）：
// - 所有字形（字根／記號／預組合）都畫在同一個 128×112 單字格座標系，
//   擺放數字重用 core 的 WORD_LAYOUT —— 與 SVG 渲染完全一致。
// - 錨點全部在「格原點」(0, ascender)：mark-to-base 貼合後，記號即落在原位。
// - 描邊記號（文法／時態／質地／字根刻面）以 butt 端點＋miter 轉角攤平成填色外框，
//   寬度單位與 SVG 相同（格座標），換算到各記號自身的網格時除以 scale。

import {
  COMPOUNDS,
  dia,
  type EffortVal,
  effort,
  flatten,
  GR,
  GRAMMAR_FAMILY,
  ink,
  MARKS,
  POS,
  type Pt,
  ROOT,
  ROOTS,
  type SubPath,
  tbar,
  WORD_LAYOUT,
} from '@zephrism/core'

export interface FontContour {
  pts: Array<[number, number]>
}
export interface FontGlyph {
  name: string
  cp: number
  advance: number
  cls: 'base' | 'mark'
  mclass?: 'top' | 'bottom' | 'left' | 'right'
  contours: Array<Array<[number, number]>>
}
export interface GlyphMeta {
  name: string
  cp: number
  kind: string
  id: string
  zh: string
}
export interface CcmpRule {
  seq: string[]
  by: string
}
export interface GlyphSet {
  upm: number
  ascender: number
  descender: number
  glyphs: FontGlyph[]
  meta: GlyphMeta[]
  ccmp: CcmpRule[]
}

// ===== 字型度量：128×112 格 → 1000 em，上緣對齊 ascender =====
export const UPM = 1000
export const SCALE = UPM / 128 // 7.8125
export const ASC = Math.round(112 * SCALE) // 875
export const DESC = -125
export const ANCHOR: [number, number] = [0, ASC]

/** 格座標 → font units（y 翻轉、四捨五入） */
const toFont = (x: number, y: number): [number, number] => [Math.round(x * SCALE), Math.round(ASC - y * SCALE)]

interface Part {
  d: string
  w?: number
  tf: { tx: number; ty: number; s: number }
}

/** 描邊：把點列攤成等寬外框（butt 端點、miter 轉角；法線取前後鄰點平均切線，同 brush） */
function strokeOutline(pts: Pt[], w: number, closed: boolean): Pt[][] {
  const n = pts.length
  if (n < 2) return []
  const w2 = w / 2
  const L: Pt[] = [],
    R: Pt[] = []
  for (let i = 0; i < n; i++) {
    const prev = closed ? pts[(i - 1 + n) % n]! : pts[Math.max(0, i - 1)]!
    const next = closed ? pts[(i + 1) % n]! : pts[Math.min(n - 1, i + 1)]!
    let tx = next[0] - prev[0],
      ty = next[1] - prev[1]
    const len = Math.hypot(tx, ty) || 1
    tx /= len
    ty /= len
    L.push([pts[i]![0] - ty * w2, pts[i]![1] + tx * w2])
    R.push([pts[i]![0] + ty * w2, pts[i]![1] - tx * w2])
  }
  const area = (p: Pt[]) =>
    p.reduce((a, q, i) => a + (p[(i + 1) % p.length]![0] * q[1] - q[0] * p[(i + 1) % p.length]![1]), 0) / 2
  if (!closed) return [L.concat(R.slice().reverse())]
  let r = R
  if (Math.sign(area(L)) === Math.sign(area(r))) r = r.slice().reverse() // 環形：外圈與內圈纏繞方向相反
  return [L, r]
}

const dedupe = (pts: Pt[]): Pt[] =>
  pts.filter((q, j) => j === 0 || Math.hypot(q[0] - pts[j - 1]![0], q[1] - pts[j - 1]![1]) > 0.05)

/** 把一組部件（填色／描邊）畫進 font units 輪廓 */
function drawParts(parts: Part[]): Array<Array<[number, number]>> {
  const out: Array<Array<[number, number]>> = []
  for (const part of parts) {
    if (!part.d) continue
    const subs: SubPath[] = flatten(part.d)
    for (const sub of subs) {
      const local = dedupe(sub.pts)
      if (local.length < 2) continue
      const { tx, ty, s } = part.tf
      if (part.w === undefined) {
        out.push(local.map(([x, y]) => toFont(tx + x * s, ty + y * s)))
      } else {
        // SVG 的 stroke-width 是「套 transform 之後」的單位：換回記號自身網格要除以 scale
        for (const c of strokeOutline(local, part.w / s, sub.closed)) {
          out.push(c.map(([x, y]) => toFont(tx + x * s, ty + y * s)))
        }
      }
    }
  }
  return out.filter((c) => c.length >= 3)
}

// ===== 字形組裝 =====

const grammarByFamily = (): Array<Array<string>> =>
  MARKS.grammar.order.map((fam) => MARKS.grammar.items.filter((g) => g.family === fam).map((g) => g.id))

function grammarParts(codes: string[]): Part[] {
  const { size, gap, grid, cx, y } = WORD_LAYOUT.grammar
  const total = codes.length * size + (codes.length - 1) * gap
  return codes.flatMap((k, i) => {
    const sh = GR[k]!
    const tf = { tx: cx - total / 2 + i * (size + gap), ty: y, s: size / grid }
    return [
      { d: sh.fl, tf },
      { d: sh.d, w: 2.4, tf },
    ] as Part[]
  })
}

const rootParts = (code: string): Part[] => {
  const r = ROOT[code]!
  const tf = { tx: WORD_LAYOUT.root.x, ty: WORD_LAYOUT.root.y, s: 1 }
  return [{ d: ink(r.skeleton), tf }, ...(r.facet ? [{ d: r.facet, w: 1.8, tf }] : [])]
}

const compoundParts = (zh: string): Part[] => {
  const c = COMPOUNDS.compounds.find((q) => q.zh === zh)!
  const P = WORD_LAYOUT.rootPair
  if (c.roots.length === 1) {
    const tf = { tx: WORD_LAYOUT.root.x, ty: WORD_LAYOUT.root.y, s: 1 }
    return [
      { d: ink(ROOT[c.roots[0]!]!.skeleton), tf },
      ...(c.indicator
        ? [
            {
              d: dia(WORD_LAYOUT.root.x + c.indicator.x, WORD_LAYOUT.root.y + c.indicator.y, c.indicator.r),
              tf: { tx: 0, ty: 0, s: 1 },
            },
          ]
        : []),
    ]
  }
  return [
    {
      d: ink(ROOT[c.roots[0]]!.skeleton, P.w0, P.w1),
      tf: { tx: WORD_LAYOUT.root.x + P.dxA, ty: WORD_LAYOUT.root.y + P.dyA, s: P.scale },
    },
    {
      d: ink(ROOT[c.roots[1]]!.skeleton, P.w0, P.w1),
      tf: { tx: WORD_LAYOUT.root.x + P.dxB, ty: WORD_LAYOUT.root.y + P.dyB, s: P.scale },
    },
  ]
}

const posParts = (id: string): Part[] => [
  { d: POS[id]!, tf: { tx: WORD_LAYOUT.pos.x, ty: WORD_LAYOUT.pos.y, s: WORD_LAYOUT.pos.scale } },
]

function tenseParts(time: string | null, aspect: string): Part[] {
  const t = tbar((time || '') as '' | 'past' | 'now' | 'fut', aspect as 's' | 'm' | 'l')
  const tf = { tx: WORD_LAYOUT.tense.x, ty: WORD_LAYOUT.tense.y, s: WORD_LAYOUT.tense.scale }
  return [
    { d: t.fl, tf },
    { d: t.o, w: 2.4, tf },
    { d: t.h, w: 1.4, tf },
  ]
}

const effortParts = (dims: Record<'w' | 't' | 's' | 'f' | 'c', EffortVal>): Part[] => [
  {
    d: effort(dims.w, dims.t, dims.s, dims.f, dims.c),
    w: 3,
    tf: { tx: WORD_LAYOUT.effort.x, ty: WORD_LAYOUT.effort.y, s: WORD_LAYOUT.effort.scale },
  },
]

// ===== 產生整個字形集 =====

export function buildGlyphSet(): GlyphSet {
  const glyphs: FontGlyph[] = []
  const meta: GlyphMeta[] = []
  const ccmp: CcmpRule[] = []
  let cp = 0xe000
  const add = (
    name: string,
    kind: string,
    id: string,
    zh: string,
    advance: number,
    cls: 'base' | 'mark',
    mclass: FontGlyph['mclass'],
    contours: Array<Array<[number, number]>>,
  ) => {
    glyphs.push({ name, cp, advance, cls, ...(mclass ? { mclass } : {}), contours })
    meta.push({ name, cp, kind, id, zh })
    cp += 1
  }

  // 1) 字根（依代碼排序）
  for (const r of [...ROOTS.roots].sort((a, b) => (a.code < b.code ? -1 : 1))) {
    add(`zr.${r.code}`, 'root', r.code, `${r.zh}（${r.group}）`, 1000, 'base', undefined, drawParts(rootParts(r.code)))
  }

  // 2) 複合詞（資料順序）
  COMPOUNDS.compounds.forEach((c, i) => {
    add(
      `zc.${String(i + 1).padStart(2, '0')}`,
      'compound',
      c.zh,
      `${c.zh}＝${c.roots.join('＋')}${c.note ? `（${c.note}）` : ''}`,
      1000,
      'base',
      undefined,
      drawParts(compoundParts(c.zh)),
    )
  })

  // 3) 詞性（上）
  for (const p of MARKS.pos.items) {
    add(
      `zp.${p.id}`,
      'pos',
      p.id,
      `${p.zh}（${p.tone}）${p.status ? `〔${p.status}〕` : ''}`,
      0,
      'mark',
      'top',
      drawParts(posParts(p.id)),
    )
  }

  // 4) 文法單形（下）
  const fams = grammarByFamily()
  for (const ids of fams) {
    for (const id of ids) {
      const g = MARKS.grammar.items.find((q) => q.id === id)!
      add(
        `zg.${id}`,
        'grammar',
        id,
        `${g.zh}（${GRAMMAR_FAMILY[id]}）`,
        0,
        'mark',
        'bottom',
        drawParts(grammarParts([id])),
      )
    }
  }

  // 5) 文法預組合（家族順序、每家族至多一個、取 2–4 個）＋ ccmp
  const combos: string[][] = []
  const pick = (start: number, chosen: string[]) => {
    if (chosen.length >= 2) combos.push([...chosen])
    for (let f = start; f < fams.length; f++) {
      for (const id of fams[f]!) {
        pick(f + 1, [...chosen, id])
      }
    }
  }
  pick(0, [])
  for (const combo of combos) {
    const name = `zg.${combo.join('_')}`
    add(
      name,
      'grammar_combo',
      combo.join('+'),
      combo.map((id) => MARKS.grammar.items.find((q) => q.id === id)!.zh).join('＋'),
      0,
      'mark',
      'bottom',
      drawParts(grammarParts(combo)),
    )
    ccmp.push({ seq: combo.map((id) => `zg.${id}`), by: name })
  }

  // 6) 時態柱 12（時間 × 體；不上色含在內）
  for (const t of MARKS.tense.time) {
    for (const a of MARKS.tense.aspect) {
      add(
        `zt.${t.id ?? 'none'}_${a.id}`,
        'tense',
        `${t.id ?? 'none'}:${a.id}`,
        `${t.zh}・${a.zh}`,
        0,
        'mark',
        'left',
        drawParts(tenseParts(t.id, a.id)),
      )
    }
  }

  // 7) 質地全組合（每向度 1／0／不標）
  const dims = ['weight', 'time', 'space', 'flow', 'conscious'] as const
  const args = ['w', 't', 's', 'f', 'c'] as const
  const vals: EffortVal[] = [1, 0, null]
  const enumerate = (i: number, acc: Record<'w' | 't' | 's' | 'f' | 'c', EffortVal>) => {
    if (i === dims.length) {
      const tag = args.map((a) => (acc[a] === 1 ? '1' : acc[a] === 0 ? '0' : '-')).join('')
      const zh =
        dims
          .map((d, j) =>
            acc[args[j]] === null
              ? null
              : MARKS.effort.dimensions.find((q) => q.id === d)!.values[String(acc[args[j]])]![1],
          )
          .filter(Boolean)
          .join('・') || '僅基準斜線'
      add(`ze.${tag}`, 'effort', tag, zh || '質地', 0, 'mark', 'right', drawParts(effortParts(acc)))
      return
    }
    for (const v of vals) {
      const next = { ...acc, [args[i]!]: v }
      enumerate(i + 1, next)
    }
  }
  enumerate(0, { w: null, t: null, s: null, f: null, c: null })

  return { upm: UPM, ascender: ASC, descender: DESC, glyphs, meta, ccmp }
}
