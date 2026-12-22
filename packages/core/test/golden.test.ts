// SPDX-License-Identifier: MIT
// Golden 測試：與參考實作（reference/）幾何一致，路徑點座標誤差 ≤ 0.1（ROADMAP Phase 1 驗收 2）。
// 參考輸出由 `node reference/test.mjs` 產生於 reference/examples/；CI 在測試前重跑以確保新鮮。

import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import examples from '../../../data/examples.json' with { type: 'json' }
import type { Pt } from '../src/geometry.js'
import { flatten } from '../src/geometry.js'
import { glyphSVG, lineSVG, rootsSheetSVG, textSVG } from '../src/render.js'

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url))
const exDir = `${repoRoot}/reference/examples/`

beforeAll(() => {
  if (!existsSync(`${exDir}story.svg`)) {
    execFileSync(process.execPath, [`${repoRoot}/reference/test.mjs`], { stdio: 'inherit' })
  }
})

// ---- SVG 幾何抽取：文件順序的絕對座標點列 ----
type Mat = [number, number, number, number, number, number]
const IDENT: Mat = [1, 0, 0, 1, 0, 0]
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]
const ap = (m: Mat, p: Pt): Pt => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]]

function parseTransform(str: string): Mat {
  let m = IDENT
  const re = /(translate|scale|rotate|matrix)\s*\(([^)]*)\)/g
  for (const t of str.matchAll(re)) {
    const v = t[2]!
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    if (t[1] === 'translate') m = mul(m, [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0])
    else if (t[1] === 'scale') m = mul(m, [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0])
    else if (t[1] === 'matrix' && v.length === 6) m = mul(m, v as Mat)
    else if (t[1] === 'rotate') {
      const a = ((v[0] ?? 0) * Math.PI) / 180,
        c = Math.cos(a),
        s = Math.sin(a)
      m = mul(m, [c, s, -s, c, 0, 0])
    }
  }
  return m
}

interface Geom {
  kind: 'path' | 'rect' | 'text'
  pts: Pt[]
  text?: string
}

export function svgGeometry(svg: string): Geom[] {
  const out: Geom[] = []
  const stack: Mat[] = [IDENT]
  const tokens = svg.match(/<\/?g[^>]*>|<path\b[^>]*\/?>|<rect\b[^>]*\/?>|<text\b[^>]*>|[^<]*<\/text>/g) || []
  for (const t of tokens) {
    if (t.startsWith('<g')) {
      const m = t.match(/transform="([^"]*)"/)
      stack.push(m ? parseTransform(m[1]!) : IDENT)
    } else if (t.startsWith('</g')) {
      stack.pop()
    } else if (t.startsWith('<path')) {
      const d = t.match(/\bd="([^"]*)"/)?.[1] ?? ''
      const mat = stack[stack.length - 1]!
      out.push({ kind: 'path', pts: flatten(d).flatMap((s) => s.pts.map((q) => ap(mat, q))) })
    } else if (t.startsWith('<rect')) {
      const x = Number(t.match(/\bx="([^"]*)"/)?.[1] ?? 0)
      const y = Number(t.match(/\by="([^"]*)"/)?.[1] ?? 0)
      const w = Number(t.match(/\bwidth="([^"]*)"/)?.[1] ?? 0)
      const h = Number(t.match(/\bheight="([^"]*)"/)?.[1] ?? 0)
      const mat = stack[stack.length - 1]!
      out.push({
        kind: 'rect',
        pts: [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ].map((q) => ap(mat, q as Pt)),
      })
    } else if (t.startsWith('<text')) {
      const x = Number(t.match(/\bx="([^"]*)"/)?.[1] ?? 0)
      const y = Number(t.match(/\by="([^"]*)"/)?.[1] ?? 0)
      const content = t.replace(/<[^>]*>/g, '')
      out.push({ kind: 'text', pts: [[x, y]], text: content })
    }
  }
  return out
}

function expectGeometryClose(mine: string, golden: string, label: string, tol = 0.1): void {
  const a = svgGeometry(mine),
    b = svgGeometry(golden)
  expect(a.length, `${label}：元素數應相同`).toBe(b.length)
  for (let i = 0; i < a.length; i++) {
    const x = a[i]!,
      y = b[i]!
    expect(x.kind, `${label}[${i}] 種類`).toBe(y.kind)
    expect(x.pts.length, `${label}[${i}]（${x.kind}）點數`).toBe(y.pts.length)
    for (let j = 0; j < x.pts.length; j++) {
      const dx = Math.abs(x.pts[j]![0] - y.pts[j]![0]),
        dy = Math.abs(x.pts[j]![1] - y.pts[j]![1])
      if (dx > tol || dy > tol) {
        throw new Error(`${label}[${i}] 第 ${j} 點差距過大：(${x.pts[j]}) vs 金標 (${y.pts[j]})`)
      }
    }
    if (x.kind === 'text') expect(x.text, `${label}[${i}] 文字內容`).toBe(y.text)
  }
}

// ---- 比對 ----
describe('與參考實作幾何一致（誤差 ≤ 0.1）', () => {
  it('字根總表 roots-sheet.svg（涵蓋全部 180 個字根）', () => {
    expectGeometryClose(rootsSheetSVG(), readFileSync(`${exDir}roots-sheet.svg`, 'utf8'), '字根總表')
  })

  it('例字 glyph-1（詞性＋文法＋時態＋質地全部出現）', () => {
    examples.glyphs.forEach((gl: { zn: string }, i: number) => {
      expectGeometryClose(
        glyphSVG(gl.zn, { scale: 3 }),
        readFileSync(`${exDir}glyph-${i + 1}.svg`, 'utf8'),
        `例字 ${gl.zn}`,
      )
    })
  })

  it('例句（彩色與單色）', () => {
    examples.sentences.forEach((s: { id: string; zn: string }) => {
      expectGeometryClose(lineSVG(s.zn), readFileSync(`${exDir}sentence-${s.id}.svg`, 'utf8'), `例句 ${s.id}`)
      expectGeometryClose(
        lineSVG(s.zn, { mode: 'mono' }),
        readFileSync(`${exDir}sentence-${s.id}-mono.svg`, 'utf8'),
        `例句 ${s.id} 單色`,
      )
    })
  })

  it('指示類例句', () => {
    examples.relations.forEach((r: { zn: string }, i: number) => {
      expectGeometryClose(lineSVG(r.zn), readFileSync(`${exDir}relation-${i + 1}.svg`, 'utf8'), `指示類 ${i + 1}`)
    })
  })

  it('範例故事（多行）', () => {
    const lines = examples.story.lines.map((l: { zn: string }) => l.zn)
    expectGeometryClose(textSVG(lines), readFileSync(`${exDir}story.svg`, 'utf8'), '故事')
  })
})
