// SPDX-License-Identifier: MIT
import { describe, expect, it } from 'vitest';
import { ASC, UPM, buildGlyphSet } from '../src/gen.js';

const set = buildGlyphSet();
const byName = new Map(set.glyphs.map((g) => [g.name, g]));

const bbox = (name: string) => {
  const g = byName.get(name)!;
  const pts = g.contours.flat();
  return {
    minx: Math.min(...pts.map((p) => p[0])),
    maxx: Math.max(...pts.map((p) => p[0])),
    miny: Math.min(...pts.map((p) => p[1])),
    maxy: Math.max(...pts.map((p) => p[1])),
  };
};

describe('字形集計數與碼位', () => {
  it('共 705 個字形：字根 180、複合 10、詞性 5、文法 12＋243、時態 12、質地 243', () => {
    const kinds = new Map<string, number>();
    for (const m of set.meta) kinds.set(m.kind, (kinds.get(m.kind) ?? 0) + 1);
    expect(kinds.get('root')).toBe(180);
    expect(kinds.get('compound')).toBe(10);
    expect(kinds.get('pos')).toBe(5);
    expect(kinds.get('grammar')).toBe(12);
    expect(kinds.get('grammar_combo')).toBe(243);
    expect(kinds.get('tense')).toBe(12);
    expect(kinds.get('effort')).toBe(243);
    expect(set.glyphs).toHaveLength(705);
  });

  it('碼位連續落在私用區 U+E000–U+E2C0，無重複', () => {
    const cps = set.glyphs.map((g) => g.cp);
    expect(new Set(cps).size).toBe(705);
    expect(Math.min(...cps)).toBe(0xE000);
    expect(Math.max(...cps)).toBe(0xE000 + 704);
  });

  it('字根依代碼排序；第一個是 A01', () => {
    expect(set.glyphs[0]!.name).toBe('zr.A01');
  });
});

describe('幾何忠實度（對 WORD_LAYOUT）', () => {
  it('度量：UPM 1000、ascender 875＝112 格高', () => {
    expect(UPM).toBe(1000);
    expect(ASC).toBe(875);
    expect(set.ascender).toBe(875);
    expect(set.descender).toBe(-125);
  });

  it('所有輪廓都在字身框內（0–1000 × 0–875），每個字形至少 3 點', () => {
    const bad: string[] = [];
    for (const g of set.glyphs) {
      if (g.contours.length === 0) bad.push(g.name + '：無輪廓');
      for (const c of g.contours) {
        if (c.length < 3) bad.push(g.name + '：輪廓點數 ' + c.length);
        for (const [x, y] of c) {
          if (x < 0 || x > 1000 || y < 0 || y > 875) bad.push(`${g.name}：(${x},${y}) 越界`);
        }
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 30000);

  it('時態柱貼左側：none:m 的左緣 ≈ 格 x≈4.6（柱本體 local x5−描邊，≈36 font units）', () => {
    expect(bbox('zt.none_m').minx).toBeGreaterThan(28);
    expect(bbox('zt.none_m').minx).toBeLessThan(45);
  });

  it('質地貼右側：僅斜線的右緣 ≈ 格 x≈116.8', () => {
    const b = bbox('ze.-----');
    expect(b.maxx).toBeGreaterThan(900);
    expect(b.maxx).toBeLessThan(920);
  });

  it('文法在下方：pl 外接框頂 ≈ 格 y≈90（font y ≈ 170）', () => {
    expect(bbox('zg.pl').maxy).toBeLessThan(175);
    expect(bbox('zg.pl').maxy).toBeGreaterThan(155);
  });

  it('詞性在頂部：noun 頂緣貼近 ascender', () => {
    expect(bbox('zp.noun').maxy).toBeGreaterThan(780);
  });

  it('文法預組合涵蓋雙形：subj_pl 比 subj 寬約一個欄位', () => {
    const w1 = bbox('zg.subj').maxx - bbox('zg.subj').minx;
    const w2 = bbox('zg.subj_pl').maxx - bbox('zg.subj_pl').minx;
    expect(w2).toBeGreaterThan(w1 + 100);
  });
});

describe('度量與錨點約定', () => {
  it('基底 advance 1000、記號 advance 0', () => {
    for (const g of set.glyphs) {
      expect(g.advance, g.name).toBe(g.cls === 'base' ? 1000 : 0);
    }
  });

  it('記號類別齊備：5 top／255 bottom（12+243）／12 left／243 right', () => {
    const mc = new Map<string, number>();
    for (const g of set.glyphs) if (g.mclass) mc.set(g.mclass, (mc.get(g.mclass) ?? 0) + 1);
    expect(mc.get('top')).toBe(5);
    expect(mc.get('bottom')).toBe(255);
    expect(mc.get('left')).toBe(12);
    expect(mc.get('right')).toBe(243);
  });

  it('基底共 190（180 字根＋10 複合）', () => {
    expect(set.glyphs.filter((g) => g.cls === 'base')).toHaveLength(190);
  });
});

describe('ccmp 組合規則', () => {
  it('243 條；序列與目標都是已存在的字形，且按家族順序', () => {
    expect(set.ccmp).toHaveLength(243);
    for (const r of set.ccmp) {
      for (const n of [...r.seq, r.by]) expect(byName.has(n), n).toBe(true);
    }
  });

  it('涵蓋四家族全組（每家族一個，如 subj_p1_pl_neg）與雙組', () => {
    expect(set.ccmp.some((r) => r.by === 'zg.subj_p1_pl_neg')).toBe(true);
    expect(set.ccmp.some((r) => r.by === 'zg.subj_pl')).toBe(true);
    expect(set.ccmp.every((r) => r.seq.length >= 2 && r.seq.length <= 4)).toBe(true);
  });
});

describe('meta 對照表', () => {
  it('每列都對得上字形，說明為繁中', () => {
    expect(set.meta).toHaveLength(705);
    for (const m of set.meta) {
      const g = byName.get(m.name)!;
      expect(g.cp).toBe(m.cp);
      expect(m.zh.length).toBeGreaterThan(0);
    }
    expect(set.meta[0]!.zh).toContain('（');
  });
});
