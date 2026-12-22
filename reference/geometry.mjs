// Zephrism v1.0 geometry — reference implementation (source of truth for every shape in the design boards).
// Pure functions, no dependencies. All paths are SVG path strings in the grid named beside each section.
// ===== Zephrism v1.0 繪製工具 =====
const f = (p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1);
const C = (cx, cy, r) => 'M' + (cx - r) + ' ' + cy + ' a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0 a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0';
const dia = (x, y, r) => 'M' + x + ' ' + (y - r) + ' L' + (x + r) + ' ' + y + ' L' + x + ' ' + (y + r) + ' L' + (x - r) + ' ' + y + ' Z';
const J = (a) => a.filter(Boolean).join(' ');
const line = (a, b, k) => { const o = []; k = k || 8; for (let i = 0; i <= k; i++) o.push([a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k]); return o; };
const poly = (ps) => { let o = []; for (let i = 0; i < ps.length - 1; i++) { const s = line(ps[i], ps[i + 1], 8); o = o.concat(i ? s.slice(1) : s); } return o; };
const arc = (cx, cy, r, d0, d1, k) => { const o = []; k = k || 32; for (let i = 0; i <= k; i++) { const a = (d0 + (d1 - d0) * i / k) * Math.PI / 180; o.push([cx + r * Math.sin(a), cy - r * Math.cos(a)]); } return o; };
const wave = (x0, x1, y, amp, cycles, k) => { const o = []; k = k || 32; for (let i = 0; i <= k; i++) { const x = x0 + (x1 - x0) * i / k; o.push([x, y + amp * Math.sin(i / k * Math.PI * 2 * cycles)]); } return o; };
const brush = (pts, w0, w1) => {
  const n = pts.length; if (n < 2) return '';
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
    const w = (w0 + (w1 - w0) * i / (n - 1)) / 2;
    L.push([pts[i][0] - ty * w, pts[i][1] + tx * w]);
    R.push([pts[i][0] + ty * w, pts[i][1] - tx * w]);
  }
  return 'M' + L.map(f).join(' L') + ' L' + R.slice().reverse().map(f).join(' L') + ' A' + (w0 / 2) + ' ' + (w0 / 2) + ' 0 0 0 ' + f(L[0]) + ' Z';
};
// 把字根骨架（SVG path）攤平成筆畫點列
const flatten = (d) => {
  const tk = d.match(/[a-zA-Z]|-?\d*\.?\d+/g) || [];
  let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cx2 = null, cy2 = null, qx = null, qy = null, cur = null;
  const subs = [];
  const n = () => parseFloat(tk[i++]);
  const add = (p) => { if (!cur) { cur = { pts: [[x, y]], closed: false }; subs.push(cur); } cur.pts.push(p); };
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) cmd = tk[i++];
    const rel = cmd !== cmd.toUpperCase(), c = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (c === 'Z') { if (cur) cur.closed = true; x = sx; y = sy; cur = null; continue; }
    if (c === 'M') { x = n() + ox; y = n() + oy; sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; subs.push(cur); cmd = rel ? 'l' : 'L'; cx2 = qx = null; continue; }
    if (c === 'L' || c === 'H' || c === 'V') {
      let nx = x, ny = y;
      if (c === 'L') { nx = n() + ox; ny = n() + oy; } else if (c === 'H') nx = n() + ox; else ny = n() + oy;
      line([x, y], [nx, ny], 6).slice(1).forEach(add); x = nx; y = ny; cx2 = qx = null; continue;
    }
    if (c === 'C' || c === 'S') {
      let x1, y1;
      if (c === 'C') { x1 = n() + ox; y1 = n() + oy; } else { x1 = cx2 === null ? x : 2 * x - cx2; y1 = cy2 === null ? y : 2 * y - cy2; }
      const xx2 = n() + ox, yy2 = n() + oy, ex = n() + ox, ey = n() + oy;
      for (let k = 1; k <= 16; k++) { const t = k / 16, u = 1 - t; add([u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * xx2 + t * t * t * ex, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * yy2 + t * t * t * ey]); }
      cx2 = xx2; cy2 = yy2; qx = null; x = ex; y = ey; continue;
    }
    if (c === 'Q' || c === 'T') {
      let x1, y1;
      if (c === 'Q') { x1 = n() + ox; y1 = n() + oy; } else { x1 = qx === null ? x : 2 * x - qx; y1 = qy === null ? y : 2 * y - qy; }
      const ex = n() + ox, ey = n() + oy;
      for (let k = 1; k <= 12; k++) { const t = k / 12, u = 1 - t; add([u * u * x + 2 * u * t * x1 + t * t * ex, u * u * y + 2 * u * t * y1 + t * t * ey]); }
      qx = x1; qy = y1; cx2 = null; x = ex; y = ey; continue;
    }
    if (c === 'A') {
      let rx = Math.abs(n()), ry = Math.abs(n()); n(); const fa = n(), fs = n(); const ex = n() + ox, ey = n() + oy;
      const dx = (x - ex) / 2, dy = (y - ey) / 2;
      const lam = dx * dx / (rx * rx) + dy * dy / (ry * ry); if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
      const num = rx * rx * ry * ry - rx * rx * dy * dy - ry * ry * dx * dx, den = rx * rx * dy * dy + ry * ry * dx * dx;
      const co = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, num / (den || 1)));
      const cxp = co * rx * dy / ry, cyp = -co * ry * dx / rx, ccx = cxp + (x + ex) / 2, ccy = cyp + (y + ey) / 2;
      const t1 = Math.atan2((dy - cyp) / ry, (dx - cxp) / rx);
      let dt = Math.atan2((-dy - cyp) / ry, (-dx - cxp) / rx) - t1;
      if (!fs && dt > 0) dt -= 2 * Math.PI; if (fs && dt < 0) dt += 2 * Math.PI;
      const K = Math.max(6, Math.ceil(Math.abs(dt) * 8));
      for (let k = 1; k <= K; k++) { const t = t1 + dt * k / K; add([ccx + rx * Math.cos(t), ccy + ry * Math.sin(t)]); }
      x = ex; y = ey; cx2 = qx = null; continue;
    }
    i++;
  }
  return subs;
};
// 字根：骨架 → 筆觸（小的閉合形狀改為菱形圖像）
const ink = (d, w0, w1) => {
  w0 = w0 || 5.2; w1 = w1 || 1.2;
  return J(flatten(d).map((s) => {
    let p = s.pts.filter((q, j) => j === 0 || Math.hypot(q[0] - s.pts[j - 1][0], q[1] - s.pts[j - 1][1]) > 0.05);
    if (p.length < 2) return '';
    const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
    const bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys);
    if (s.closed && Math.max(bw, bh) <= 13) return dia((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, Math.max(3, Math.max(bw, bh) / 2 + 0.5));
    if (s.closed) p = p.concat([p[0], p[1]]);
    let len = 0; for (let j = 1; j < p.length; j++) len += Math.hypot(p[j][0] - p[j - 1][0], p[j][1] - p[j - 1][1]);
    return len < 14 ? brush(p, w0 * 0.85, w1 * 1.8) : brush(p, w0, w1);
  }));
};
// ===== 詞性線條（48×16）=====
const POSW = [3.1, 0.5];
const POS = {
  noun: brush(line([8, 8], [40, 8]), POSW[0], POSW[1]),
  verb: brush(line([8, 12], [40, 4]), POSW[0], POSW[1]),
  adj: brush(poly([[8, 4], [24, 12], [40, 4]]), POSW[0], POSW[1]),
  adv: brush(line([8, 4], [40, 12]), POSW[0], POSW[1]),
  comp: brush(wave(8, 40, 8, 3, 1.5, 28), POSW[0], POSW[1])
};
// ===== 文法形狀（24×24）：d＝線、fl＝填色 =====
const SQ = 'M6 6 H18 V18 H6 Z';
const GR = {
  subj: { d: 'M12 5 L19 18 H5 Z', fl: '' }, obj: { d: 'M5 6 H19 L12 19 Z', fl: '' }, poss: { d: 'M18 5 V19 L6 12 Z', fl: '' },
  p1: { d: '', fl: dia(12, 12, 4.5) }, p2: { d: '', fl: dia(7, 12, 3.4) + ' ' + dia(17, 12, 3.4) }, p3: { d: '', fl: dia(4.5, 12, 2.8) + ' ' + dia(12, 12, 2.8) + ' ' + dia(19.5, 12, 2.8) },
  pl: { d: C(12, 12, 7), fl: '' }, more: { d: C(12, 12, 7) + ' M5 12 H19', fl: '' }, most: { d: C(12, 12, 7) + ' M5.5 9.5 H18.5 M5.5 14.5 H18.5', fl: '' },
  neg: { d: SQ + ' M6 18 L18 6', fl: '' }, q: { d: SQ + ' M10 10 H14 V14 H10 Z', fl: '' }, cmd: { d: SQ + ' M12 6 V18', fl: '' }
};
// ===== 時間柱（24×80）=====
const tbar = (kind, len) => {
  const H = len === 's' ? 24 : len === 'l' ? 72 : 44, Wd = 14, x0 = 5, y0 = (80 - H) / 2;
  const o = 'M' + x0 + ' ' + y0 + ' H' + (x0 + Wd) + ' V' + (y0 + H) + ' H' + x0 + ' Z';
  let fl = '', h = '';
  if (kind === 'past') fl = o;
  if (kind === 'now') fl = C(12, y0 + H / 2, 2.5);
  if (kind === 'fut') { const s = []; for (let c = 6; c < Wd + H; c += 6) { const a = Math.max(0, c - H), b = Math.min(Wd, c); if (b - a < 1) continue; s.push('M' + (x0 + a) + ' ' + (y0 + c - a) + ' L' + (x0 + b) + ' ' + (y0 + c - b)); } h = s.join(' '); }
  return { o: o, fl: fl, h: h };
};
// ===== 質地（Effort，64×64，方塊 12–52）=====
const effort = (w, t, s, fw, c) => {
  const p = ['M32 32 L45 19'];
  if (w === 1) p.push('M32 32 V52'); if (w === 0) p.push('M32 32 V12');
  if (fw === 1) p.push('M32 32 H52'); if (fw === 0) p.push('M32 32 H12');
  if (s === 1) p.push('M45 19 H52'); if (s === 0) p.push('M45 19 V12');
  if (t === 1) p.push('M41 45 H52'); if (t === 0) p.push('M12 45 H23');
  if (c === 1) p.push('M45 19 L52 12'); if (c === 0) p.push('M32 32 L20 44');
  return p.join(' ');
};

export { f, C, dia, J, line, poly, arc, wave, brush, flatten, ink, POS, GR, tbar, effort };
