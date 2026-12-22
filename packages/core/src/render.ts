// SPDX-License-Identifier: MIT
// Zephrism v1.0 渲染：字形／一行／多行 → 獨立 SVG。
// reference/render.mjs 的忠實移植；版面數值見 SPEC §3.1（Phase 1 不可改相對位置）。

import { COMPOUND, MUSIC, REL, ROOT, ROOTS, SPACE, TIME } from './data.js'
import { dia, effort, GR, ink, POS, tbar } from './geometry.js'
import type { Line, RenderOptions, RootRef, Word } from './types.js'
import { normalizeGrammar, parseLine, parseWord } from './zn.js'

export const PALETTE = {
  colour: { bg: '#0F1420', root: '#E8B54A', pos: '#7FB2E5', mark: '#F2855E', rel: '#C3A6F0', text: '#ECE8DF' },
  mono: { bg: '#FFFFFF', root: '#111111', pos: '#111111', mark: '#111111', rel: '#111111', text: '#111111' },
} as const

type Pal = (typeof PALETTE)[keyof typeof PALETTE]

const J = (parts: Array<string | false | null | undefined>): string => parts.filter(Boolean).join(' ')
const g = (tf: string, body: string) => `<g transform="${tf}">${body}</g>`
const p = (d: string, attrs: string) => (d ? `<path d="${d}" ${attrs}/>` : '')

function rootPaths(root: RootRef): { one: string; a: string; b: string; facet: string } {
  if (root && typeof root === 'object' && !Array.isArray(root)) {
    const c = COMPOUND[root.compound]!
    if (c.roots.length === 1)
      return {
        one: J([ink(ROOT[c.roots[0]!]!.skeleton), c.indicator ? dia(c.indicator.x, c.indicator.y, c.indicator.r) : '']),
        a: '',
        b: '',
        facet: '',
      }
    return {
      one: '',
      a: ink(ROOT[c.roots[0]!]!.skeleton, 7.6, 1.8),
      b: ink(ROOT[c.roots[1]!]!.skeleton, 7.6, 1.8),
      facet: '',
    }
  }
  if (Array.isArray(root))
    return { one: '', a: ink(ROOT[root[0]]!.skeleton, 7.6, 1.8), b: ink(ROOT[root[1]]!.skeleton, 7.6, 1.8), facet: '' }
  const r = ROOT[root as string]
  if (!r) throw new Error(`找不到字根 ${root}`)
  return { one: ink(r.skeleton), a: '', b: '', facet: r.facet || '' }
}

/** 單字格 128 × 112：字根 64 格、上方詞性、下方文法列、左時態柱、右質地 */
export const GLYPH_W = 128,
  GLYPH_H = 112

/**
 * 單字格內各元素的擺放（SPEC §3.1）。字型產生器（packages/font）重用同一組數字，
 * 確保字型與 SVG 的相對位置一致；座標皆為格內絕對值（會意雙根為字根盒內相對值）。
 */
export const WORD_LAYOUT = {
  root: { x: 24, y: 20 },
  rootPair: { dxA: -2, dyA: 13, dxB: 28, dyB: 13, scale: 0.6, w0: 7.6, w1: 1.8 },
  pos: { x: 29, y: 0, scale: 1.125 },
  grammar: { cx: 56, y: 88, size: 22, gap: 2, grid: 24 },
  tense: { x: 2, y: 22, scale: 0.75 },
  effort: { x: 90, y: 34, scale: 0.5625 },
} as const

export function glyphBody(w: Word, pal: Pal): string {
  const fillR = `fill="${pal.root}"`
  const mk = `fill="none" stroke="${pal.mark}" stroke-linecap="butt" stroke-linejoin="miter"`
  const L = WORD_LAYOUT
  const rp = rootPaths(w.root)
  let s = ''
  s += g(
    `translate(${L.root.x} ${L.root.y})`,
    p(rp.one, fillR) +
      g(`translate(${L.rootPair.dxA} ${L.rootPair.dyA}) scale(${L.rootPair.scale})`, p(rp.a, fillR)) +
      g(`translate(${L.rootPair.dxB} ${L.rootPair.dyB}) scale(${L.rootPair.scale})`, p(rp.b, fillR)) +
      p(rp.facet, `fill="none" stroke="${pal.root}" stroke-width="1.8"`),
  )
  if (w.pos) s += g(`translate(${L.pos.x} ${L.pos.y}) scale(${L.pos.scale})`, p(POS[w.pos]!, `fill="${pal.pos}"`))
  if (w.grammar?.length) {
    const list = normalizeGrammar([...w.grammar])
    const { size, gap, grid, cx, y } = L.grammar
    const total = list.length * size + (list.length - 1) * gap
    list.forEach((k, i) => {
      const sh = GR[k]!
      s += g(
        `translate(${cx - total / 2 + i * (size + gap)} ${y}) scale(${size / grid})`,
        p(sh.fl, `fill="${pal.mark}"`) + p(sh.d, `${mk} stroke-width="2.4"`),
      )
    })
  }
  if (w.tense) {
    const t = tbar(w.tense.time || '', w.tense.aspect || 'm')
    s += g(
      `translate(${L.tense.x} ${L.tense.y}) scale(${L.tense.scale})`,
      p(t.fl, `fill="${pal.mark}"`) + p(t.o, `${mk} stroke-width="2.4"`) + p(t.h, `${mk} stroke-width="1.4"`),
    )
  }
  if (w.effort) {
    const e = w.effort
    s += g(
      `translate(${L.effort.x} ${L.effort.y}) scale(${L.effort.scale})`,
      p(effort(e.weight, e.time, e.space, e.flow, e.conscious), `${mk} stroke-width="3"`),
    )
  }
  return s
}

const laneMark = (m: { d: string; fill: string; lane_d?: string; lane_fill?: string } | undefined, pal: Pal): string =>
  m
    ? p(m.lane_fill !== undefined ? m.lane_fill : m.fill, `fill="${pal.mark}"`) +
      p(
        m.lane_d || m.d,
        `fill="none" stroke="${pal.mark}" stroke-width="2.6" stroke-linecap="butt" stroke-linejoin="miter"`,
      )
    : ''

function svgWrap(
  w: number,
  h: number,
  width: number,
  height: number,
  bg: string,
  body: string,
  opts: RenderOptions,
): string {
  const title = opts.title ? `<title>${escapeXml(opts.title)}</title>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${width}" height="${height}" role="img">${title}${bg}${body}</svg>`
}

const escapeXml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function glyphSVG(word: string | Word, opts: RenderOptions = {}): string {
  const w = typeof word === 'string' ? parseWord(word) : word
  const pal = PALETTE[opts.mode || 'colour']
  const scale = opts.scale || 1
  const bg = opts.transparent ? '' : `<rect width="${GLYPH_W}" height="${GLYPH_H}" fill="${pal.bg}"/>`
  return svgWrap(GLYPH_W, GLYPH_H, GLYPH_W * scale, GLYPH_H * scale, bg, glyphBody(w, pal), opts)
}

// 行：由下往上。左軌（時間＋樂譜）、中欄（字）、右軌（空間）。
const LANE = 48
const ROW = { word: 120, head: 64, bar: 16, relation: 64 }

export function lineLayout(line: string | Line): { rows: Line['rows']; hs: number[]; width: number; height: number } {
  const rows = (typeof line === 'string' ? parseLine(line) : line).rows
  const hs = rows.map((r) => ('word' in r ? ROW.word : 'head' in r ? ROW.head : 'bar' in r ? ROW.bar : ROW.relation))
  return { rows, hs, width: LANE * 2 + GLYPH_W, height: hs.reduce((a, b) => a + b, 0) }
}

export function lineBody(
  line: string | Line,
  pal: Pal,
  x0 = 0,
  y0 = 0,
): { svg: string; width: number; height: number } {
  const { rows, hs, width, height } = lineLayout(line)
  let y = y0 + height,
    s = ''
  rows.forEach((r, i) => {
    const h = hs[i]!
    y -= h
    const lane = (m: { d: string; fill: string; lane_d?: string; lane_fill?: string } | undefined, x: number) =>
      g(`translate(${x + 8} ${y + (h - 32) / 2}) scale(0.5)`, laneMark(m, pal))
    if ('head' in r) {
      s +=
        lane(r.head.time ? TIME[r.head.time] : undefined, x0) +
        lane(r.head.space ? SPACE[r.head.space] : undefined, x0 + LANE + GLYPH_W)
    }
    if ('word' in r) {
      s += g(`translate(${x0 + LANE} ${y + 4})`, glyphBody(r.word, pal))
      if (r.word.music) s += lane(MUSIC[r.word.music], x0)
    }
    if ('bar' in r && r.bar === 'single')
      s += `<path d="M${x0 + 8} ${y + 8} H${x0 + width - 8}" stroke="${pal.text}" stroke-width="2"/>`
    if ('bar' in r && r.bar === 'end')
      s += `<path d="M${x0 + 8} ${y + 5} H${x0 + width - 8}" stroke="${pal.text}" stroke-width="1.5"/><path d="M${x0 + 8} ${y + 11} H${x0 + width - 8}" stroke="${pal.text}" stroke-width="4"/>`
    if ('relation' in r)
      s += g(
        `translate(${x0 + LANE + GLYPH_W / 2 - 24} ${y + 8}) scale(0.75)`,
        p(
          REL[r.relation]!.d,
          `fill="none" stroke="${pal.rel}" stroke-width="2.6" stroke-linecap="butt" stroke-linejoin="miter"`,
        ),
      )
  })
  return { svg: s, width, height }
}

export function lineSVG(line: string | Line, opts: RenderOptions = {}): string {
  const pal = PALETTE[opts.mode || 'colour']
  const { svg, width, height } = lineBody(line, pal, 0, 0)
  const bg = opts.transparent ? '' : `<rect width="${width}" height="${height}" fill="${pal.bg}"/>`
  return svgWrap(width, height, width * (opts.scale || 1), height * (opts.scale || 1), bg, svg, opts)
}

/** 多行：由左往右，行距 24（一條軌道寬的一半） */
export function textSVG(lines: Array<string | Line>, opts: RenderOptions = {}): string {
  const pal = PALETTE[opts.mode || 'colour']
  const parts = lines.map((l) => lineLayout(l))
  const gap = 24
  const H = Math.max(...parts.map((q) => q.height))
  let x = 0,
    s = ''
  lines.forEach((l, i) => {
    const b = lineBody(l, pal, x, H - parts[i]!.height)
    s += b.svg
    x += b.width + gap
  })
  const W = x - gap
  const bg = opts.transparent ? '' : `<rect width="${W}" height="${H}" fill="${pal.bg}"/>`
  return svgWrap(W, H, W * (opts.scale || 1), H * (opts.scale || 1), bg, s, opts)
}

export function rootSVG(code: string, opts: RenderOptions = {}): string {
  const pal = PALETTE[opts.mode || 'colour']
  const rp = rootPaths(code)
  const bg = opts.transparent ? '' : `<rect width="64" height="64" fill="${pal.bg}"/>`
  return svgWrap(
    64,
    64,
    64 * (opts.scale || 1),
    64 * (opts.scale || 1),
    bg,
    p(rp.one, `fill="${pal.root}"`) + p(rp.facet, `fill="none" stroke="${pal.root}" stroke-width="1.8"`),
    opts,
  )
}

/** 字根總表（18 欄，含代碼與中文名標籤），與 reference/test.mjs 的輸出一致 */
export function rootsSheetSVG(opts: RenderOptions = {}): string {
  const pal = PALETTE[opts.mode || 'colour']
  const cols = 18,
    cell = 72,
    rows = Math.ceil(ROOTS.roots.length / cols)
  let sheet = ''
  ROOTS.roots.forEach((r, i) => {
    const x = (i % cols) * cell,
      y = Math.floor(i / cols) * (cell + 18)
    const inner = rootSVG(r.code, { transparent: true, mode: opts.mode }).replace(/^<svg[^>]*>|<\/svg>$/g, '')
    sheet += `<g transform="translate(${x + 4} ${y + 4})">${inner}</g><text x="${x + 36}" y="${y + 84}" fill="#8E98AC" font-size="11" text-anchor="middle" font-family="sans-serif">${r.code} ${escapeXml(r.zh)}</text>`
  })
  const W = cols * cell,
    H = rows * (cell + 18)
  const bg = `<rect width="100%" height="100%" fill="${pal.bg}"/>`
  return svgWrap(W, H, W, H, bg, sheet, opts)
}
