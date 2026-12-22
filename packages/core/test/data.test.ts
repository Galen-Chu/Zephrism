// SPDX-License-Identifier: MIT
// 資料驗證測試

import { describe, expect, it } from 'vitest'
import { COMPOUNDS, MARKS, RELATIONS, ROOT, ROOTS, validateData } from '../src/data.js'

describe('資料檔', () => {
  it('驗證通過（計數、唯一性、引用完整性）', () => {
    expect(() => validateData()).not.toThrow()
  })

  it('字根分類計數：天18 地18 生18 物36 身54 心36', () => {
    const byGroup: Record<string, number> = {}
    ROOTS.roots.forEach((r) => {
      byGroup[r.group] = (byGroup[r.group] ?? 0) + 1
    })
    expect(byGroup).toEqual({ sky: 18, earth: 18, grow: 18, life: 36, body: 54, spirit: 36 })
  })

  it('關鍵字根存在（人、水、火）', () => {
    expect(ROOT.B01?.zh).toBe('人')
    expect(ROOT.E02?.zh).toBe('水')
    expect(ROOT.E03?.zh).toBe('火')
  })

  it('時態 12 種組合樣本齊全', () => {
    expect(Object.keys(MARKS.tense.samples)).toHaveLength(12)
    for (const time of ['past', 'now', 'fut']) {
      for (const aspect of ['s', 'm', 'l']) {
        expect(MARKS.tense.samples[`${time}:${aspect}`], `${time}:${aspect}`).toBeTruthy()
      }
    }
  })

  it('樂譜記號 8 個且 id 如 SPEC §10.4', () => {
    expect(MARKS.music_marks.items.map((m) => m.id)).toEqual([
      'repeat',
      'fermata',
      'crescendo',
      'decrescendo',
      'tie',
      'rest',
      'barline',
      'clef',
    ])
  })

  it('複合詞 10 個；會意有兩個字根、指事標注 indicator', () => {
    expect(COMPOUNDS.compounds).toHaveLength(10)
    for (const c of COMPOUNDS.compounds) {
      if (c.kind === '會意') expect(c.roots).toHaveLength(2)
      if (c.kind === '指事') expect(c.roots.length).toBeGreaterThanOrEqual(1)
    }
  })

  it('指示類代碼 R01–R48 連續', () => {
    const codes = RELATIONS.groups.flatMap((g) => g.items).map((m) => m.code)
    expect(codes).toEqual(Array.from({ length: 48 }, (_, i) => `R${String(i + 1).padStart(2, '0')}`))
  })
})
