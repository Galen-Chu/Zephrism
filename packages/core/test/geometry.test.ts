// SPDX-License-Identifier: MIT
// 幾何單元測試：筆觸、攤平、小菱形替代、時態柱、質地

import { describe, expect, it } from 'vitest';
import { brush, C, dia, effort, flatten, GR, ink, line, POS, poly, tbar } from '../src/geometry.js';

describe('基礎形狀', () => {
  it('C：圓由兩段半圓弧構成', () => {
    expect(C(12, 12, 7)).toBe('M5 12 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0');
  });
  it('dia：菱形四點閉合', () => {
    expect(dia(12, 12, 4.5)).toBe('M12 7.5 L16.5 12 L12 16.5 L7.5 12 Z');
  });
});

describe('brush：筆觸外框', () => {
  it('水平線的外框上下對稱、寬度正確', () => {
    const d = brush(line([0, 10], [40, 10]), 4, 4);
    const pts = flatten(d).flatMap((s) => s.pts);
    const ys = pts.map((p) => p[1]);
    expect(Math.min(...ys)).toBeCloseTo(8, 5);
    expect(Math.max(...ys)).toBeCloseTo(12, 5);
  });
  it('漸細：起端（含圓起頭）半寬 ≈ w0/2、末端半寬 ≈ w1/2', () => {
    const pts = flatten(brush(line([0, 0], [100, 0]), 5.2, 1.2)).flatMap((s) => s.pts);
    const absY = pts.map((p) => Math.abs(p[1]));
    expect(Math.max(...absY)).toBeCloseTo(2.6, 3);                 // 起端與圓起頭
    const nearEnd = absY.filter((_, i) => pts[i]![0] > 90);
    expect(Math.max(...nearEnd)).toBeGreaterThan(0.5);             // 末端仍有厚度
    expect(Math.max(...nearEnd)).toBeLessThan(0.9);                // 遠比起端的 2.6 細（趨近 1.2/2）
  });
});

describe('flatten：SVG path 攤平', () => {
  it('直線段取樣 6 段', () => {
    expect(flatten('M0 0 L10 0')[0]!.pts).toHaveLength(7);
  });
  it('Z 標記 closed；相對座標 m/l 正確', () => {
    const subs = flatten('M0 0 l10 0 l0 10 Z');
    expect(subs[0]!.closed).toBe(true);
    expect(subs[0]!.pts.at(-1)).toEqual([10, 10]);
  });
  it('圓弧（時間記號的 a 指令）攤平成多點曲線', () => {
    const subs = flatten('M15 32 a17 17 0 1 0 34 0 a17 17 0 1 0 -34 0');
    expect(subs[0]!.pts.length).toBeGreaterThan(20);
  });
});

describe('ink：字根骨架 → 筆觸', () => {
  it('13 以下閉合小形狀改畫成菱形', () => {
    expect(ink('M10 10 h8 v8 h-8 Z')).toBe('M14 9.5 L18.5 14 L14 18.5 L9.5 14 Z');
  });
  it('預設筆寬 5.2→1.2；粗筆版可指定且確實較粗（會意用 7.6→1.8）', () => {
    const distToDiagonal = (d: string) => {
      const q = flatten(d).flatMap((s) => s.pts)[1]!;
      return Math.abs(q[0] - q[1]) / Math.SQRT2;
    };
    const thin = distToDiagonal(ink('M5 5 L50 50'));
    const fat = distToDiagonal(ink('M5 5 L50 50', 7.6, 1.8));
    expect(fat).toBeGreaterThan(thin + 0.5);
  });
});

describe('POS：五種詞性線條', () => {
  it('五種皆產生非空路徑', () => {
    for (const id of ['noun', 'verb', 'adj', 'adv', 'comp']) expect(POS[id]).toBeTruthy();
  });
});

describe('GR：文法形狀 12 個', () => {
  it('人稱為填色菱點、其他為描邊', () => {
    expect(GR.p1!.fl).toContain('M12 7.5');
    expect(GR.p2!.fl.split('M').length - 1).toBe(2);
    expect(GR.p3!.fl.split('M').length - 1).toBe(3);
    expect(GR.subj!.d).toBe('M12 5 L19 18 H5 Z');
    expect(GR.neg!.d).toContain('M6 18 L18 6');
  });
});

describe('tbar：時態柱', () => {
  it('長度 s/m/l＝24/44/72、垂直置中', () => {
    const s = tbar('', 's'), m = tbar('', 'm'), l = tbar('', 'l');
    expect(s.o).toBe('M5 28 H19 V52 H5 Z');
    expect(m.o).toBe('M5 18 H19 V62 H5 Z');
    expect(l.o).toBe('M5 4 H19 V76 H5 Z');
  });
  it('過去＝實心（fl＝外框）、現在＝中心一點、未來＝斜線、不上色＝皆空', () => {
    const outline = tbar('', 'm').o;
    expect(tbar('past', 'm').fl).toBe(outline);
    expect(tbar('now', 'm').fl).toContain('a2.5 2.5');
    expect(tbar('fut', 'm').h.split('M').length - 1).toBeGreaterThan(3);
    expect(tbar('', 'm').fl).toBe('');
    expect(tbar('', 'm').h).toBe('');
  });
});

describe('effort：質地五向度', () => {
  it('基準斜線一定畫', () => {
    expect(effort(null, null, null, null, null)).toBe('M32 32 L45 19');
  });
  it('五向度各值對應正確線段（SPEC §8）', () => {
    expect(effort(1, null, null, null, null)).toContain('M32 32 V52');
    expect(effort(0, null, null, null, null)).toContain('M32 32 V12');
    expect(effort(null, null, null, 1, null)).toContain('M32 32 H52');
    expect(effort(null, null, null, 0, null)).toContain('M32 32 H12');
    expect(effort(null, null, 1, null, null)).toContain('M45 19 H52');
    expect(effort(null, null, 0, null, null)).toContain('M45 19 V12');
    expect(effort(null, 1, null, null, null)).toContain('M41 45 H52');
    expect(effort(null, 0, null, null, null)).toContain('M12 45 H23');
    expect(effort(null, null, null, null, 1)).toContain('M45 19 L52 12');
    expect(effort(null, null, null, null, 0)).toContain('M32 32 L20 44');
  });
});

describe('poly', () => {
  it('折線（形容詞的 ˇ 形）三點取樣相接', () => {
    const pts = poly([[8, 4], [24, 12], [40, 4]]);
    expect(pts[0]).toEqual([8, 4]);
    expect(pts.at(-1)).toEqual([40, 4]);
    expect(pts).toHaveLength(17); // 2 段 × 8 分割 ＝ 8+1 + 8
  });
});
