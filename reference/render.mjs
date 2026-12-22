// Zephrism v1.0 — reference renderer.
// Turns glyph / line objects (or Zephrism Notation strings) into standalone SVG.
// This is a readable reference, not the product: Phase 1 re-implements it as a typed, tested library.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ink, POS, GR, tbar, effort, dia, J } from './geometry.mjs';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const load = (name) => JSON.parse(readFileSync(here('../data/' + name), 'utf8'));
export const DATA = { roots: load('roots.json'), marks: load('marks.json'), relations: load('relations.json'), compounds: load('compounds.json') };

const ROOT = Object.fromEntries(DATA.roots.roots.map((r) => [r.code, r]));
const ROOT_BY_ZH = Object.fromEntries(DATA.roots.roots.map((r) => [r.zh, r]));
const COMPOUND = Object.fromEntries(DATA.compounds.compounds.map((c) => [c.zh, c]));
const TIME = Object.fromEntries(DATA.marks.time_marks.items.map((m) => [m.id, m]));
const SPACE = Object.fromEntries(DATA.marks.space_marks.items.map((m) => [m.id, m]));
const MUSIC = Object.fromEntries(DATA.marks.music_marks.items.map((m) => [m.id, m]));
const REL = Object.fromEntries(DATA.relations.groups.flatMap((g) => g.items).map((m) => [m.code, m]));
const POS_ID = { n: 'noun', v: 'verb', a: 'adj', d: 'adv', c: 'comp' };

export const PALETTE = {
  colour: { bg: '#0F1420', root: '#E8B54A', pos: '#7FB2E5', mark: '#F2855E', rel: '#C3A6F0', text: '#ECE8DF' },
  mono: { bg: '#FFFFFF', root: '#111111', pos: '#111111', mark: '#111111', rel: '#111111', text: '#111111' }
};

// ---------- Zephrism Notation (ZN) ----------
// word  := ref ['.' pos] ['[' g,g ']'] ['{' time? ':' aspect '}'] ['<' wtsfc '>'] ['!' music]
// ref   := ROOTCODE | ROOTCODE+ROOTCODE | =compoundName | ROOT_ZH
// line  := '@time' '#space' word '|' '||' '~RELCODE' ... (space separated, read bottom → top)
export function parseWord(tok) {
  const m = tok.match(/^([^.[{<!]+)(?:\.([nvadc]))?(?:\[([^\]]*)\])?(?:\{(past|now|fut)?:([sml])\})?(?:<([01-]{5})>)?(?:!(\w+))?$/);
  if (!m) throw new Error('ZN: cannot parse word "' + tok + '"');
  const [, ref, pos, gr, time, aspect, eff, music] = m;
  const w = { root: parseRef(ref) };
  if (pos) w.pos = POS_ID[pos];
  if (gr) w.grammar = gr.split(',').map((s) => s.trim()).filter(Boolean);
  if (aspect) w.tense = { time: time || null, aspect };
  if (eff) { const v = [...eff].map((c) => (c === '-' ? null : +c)); w.effort = { weight: v[0], time: v[1], space: v[2], flow: v[3], conscious: v[4] }; }
  if (music) w.music = music;
  return w;
}
function parseRef(ref) {
  if (ref.startsWith('=')) { const c = COMPOUND[ref.slice(1)]; if (!c) throw new Error('unknown compound ' + ref); return { compound: c.zh }; }
  const parts = ref.split('+').map((p) => (ROOT[p] ? p : ROOT_BY_ZH[p] ? ROOT_BY_ZH[p].code : null));
  if (parts.some((p) => !p)) throw new Error('unknown root in "' + ref + '"');
  return parts.length === 1 ? parts[0] : parts;
}
export function parseLine(str) {
  const rows = []; let head = null;
  for (const t of str.trim().split(/\s+/)) {
    if (t.startsWith('@')) { head = head || { head: {} }; head.head.time = t.slice(1); if (!TIME[head.head.time]) throw new Error('unknown time mark ' + t); continue; }
    if (t.startsWith('#')) { head = head || { head: {} }; head.head.space = t.slice(1); if (!SPACE[head.head.space]) throw new Error('unknown space mark ' + t); continue; }
    if (head) { rows.push(head); head = null; }
    if (t === '|' || t === '||') { rows.push({ bar: t === '||' ? 'end' : 'single' }); continue; }
    if (t.startsWith('~')) { if (!REL[t.slice(1)]) throw new Error('unknown relation ' + t); rows.push({ relation: t.slice(1) }); continue; }
    rows.push({ word: parseWord(t) });
  }
  if (head) rows.push(head);
  return { rows };
}

// ---------- shape builders ----------
function rootPaths(root) {
  if (root && root.compound) {
    const c = COMPOUND[root.compound];
    if (c.roots.length === 1) return { one: J([ink(ROOT[c.roots[0]].skeleton), c.indicator ? dia(c.indicator.x, c.indicator.y, c.indicator.r) : '']), a: '', b: '', facet: '' };
    return { one: '', a: ink(ROOT[c.roots[0]].skeleton, 7.6, 1.8), b: ink(ROOT[c.roots[1]].skeleton, 7.6, 1.8), facet: '' };
  }
  if (Array.isArray(root)) return { one: '', a: ink(ROOT[root[0]].skeleton, 7.6, 1.8), b: ink(ROOT[root[1]].skeleton, 7.6, 1.8), facet: '' };
  const r = ROOT[root]; if (!r) throw new Error('unknown root ' + root);
  return { one: ink(r.skeleton), a: '', b: '', facet: r.facet || '' };
}
const g = (tf, body) => `<g transform="${tf}">${body}</g>`;
const p = (d, attrs) => (d ? `<path d="${d}" ${attrs}/>` : '');

// Glyph cell: 128 × 112. Root box 64 at (24,20); POS above; grammar row below; tense column left; Effort right.
export const GLYPH_W = 128, GLYPH_H = 112;
export function glyphBody(w, pal) {
  const fillR = `fill="${pal.root}"`, mk = `fill="none" stroke="${pal.mark}" stroke-linecap="butt" stroke-linejoin="miter"`;
  const rp = rootPaths(w.root);
  let s = '';
  s += g('translate(24 20)', p(rp.one, fillR) + g('translate(-2 13) scale(0.6)', p(rp.a, fillR)) + g('translate(28 13) scale(0.6)', p(rp.b, fillR)) + p(rp.facet, `fill="none" stroke="${pal.root}" stroke-width="1.8"`));
  if (w.pos) s += g('translate(29 0) scale(1.125)', p(POS[w.pos], `fill="${pal.pos}"`));
  if (w.grammar && w.grammar.length) {
    const order = { subj: 0, obj: 0, poss: 0, p1: 1, p2: 1, p3: 1, pl: 2, more: 2, most: 2, neg: 3, q: 3, cmd: 3 };
    const list = [...w.grammar].sort((a, b) => order[a] - order[b]);
    const size = 22, gap = 2, total = list.length * size + (list.length - 1) * gap;
    list.forEach((k, i) => {
      const sh = GR[k]; if (!sh) throw new Error('unknown grammar key ' + k);
      s += g(`translate(${56 - total / 2 + i * (size + gap)} 88) scale(${size / 24})`, p(sh.fl, `fill="${pal.mark}"`) + p(sh.d, mk + ' stroke-width="2.4"'));
    });
  }
  if (w.tense) {
    const t = tbar(w.tense.time || '', w.tense.aspect || 'm');
    s += g('translate(2 22) scale(0.75)', p(t.fl, `fill="${pal.mark}"`) + p(t.o, mk + ' stroke-width="2.4"') + p(t.h, mk + ' stroke-width="1.4"'));
  }
  if (w.effort) {
    const e = w.effort;
    s += g(`translate(90 34) scale(${36 / 64})`, p(effort(e.weight, e.time, e.space, e.flow, e.conscious), mk + ' stroke-width="3"'));
  }
  return s;
}
const laneMark = (m, pal) => (m ? p(m.lane_fill !== undefined ? m.lane_fill : m.fill, `fill="${pal.mark}"`) + p(m.lane_d || m.d, `fill="none" stroke="${pal.mark}" stroke-width="2.6" stroke-linecap="butt" stroke-linejoin="miter"`) : '');

export function glyphSVG(word, opts = {}) {
  const w = typeof word === 'string' ? parseWord(word) : word;
  const pal = PALETTE[opts.mode || 'colour'];
  const bg = opts.transparent ? '' : `<rect width="${GLYPH_W}" height="${GLYPH_H}" fill="${pal.bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${GLYPH_W} ${GLYPH_H}" width="${GLYPH_W * (opts.scale || 1)}" height="${GLYPH_H * (opts.scale || 1)}">${bg}${glyphBody(w, pal)}</svg>`;
}

// Line: read bottom → top. Left lane (time + music), centre (glyph), right lane (space).
const LANE = 48, ROW = { word: 120, head: 64, bar: 16, relation: 64 };
export function lineLayout(line) {
  const rows = (typeof line === 'string' ? parseLine(line) : line).rows;
  const hs = rows.map((r) => (r.word ? ROW.word : r.head ? ROW.head : r.bar ? ROW.bar : ROW.relation));
  return { rows, hs, width: LANE * 2 + GLYPH_W, height: hs.reduce((a, b) => a + b, 0) };
}
export function lineBody(line, pal, x0 = 0, y0 = 0) {
  const { rows, hs, width, height } = lineLayout(line);
  let y = y0 + height, s = '';
  rows.forEach((r, i) => {
    const h = hs[i]; y -= h;
    const lane = (m, x) => g(`translate(${x + 8} ${y + (h - 32) / 2}) scale(0.5)`, laneMark(m, pal));
    if (r.head) { s += lane(TIME[r.head.time], x0) + lane(SPACE[r.head.space], x0 + LANE + GLYPH_W); }
    if (r.word) { s += g(`translate(${x0 + LANE} ${y + 4})`, glyphBody(r.word, pal)); if (r.word.music) s += lane(MUSIC[r.word.music], x0); }
    if (r.bar === 'single') s += `<path d="M${x0 + 8} ${y + 8} H${x0 + width - 8}" stroke="${pal.text}" stroke-width="2"/>`;
    if (r.bar === 'end') s += `<path d="M${x0 + 8} ${y + 5} H${x0 + width - 8}" stroke="${pal.text}" stroke-width="1.5"/><path d="M${x0 + 8} ${y + 11} H${x0 + width - 8}" stroke="${pal.text}" stroke-width="4"/>`;
    if (r.relation) s += g(`translate(${x0 + LANE + GLYPH_W / 2 - 24} ${y + 8}) scale(0.75)`, p(REL[r.relation].d, `fill="none" stroke="${pal.rel}" stroke-width="2.6" stroke-linecap="butt" stroke-linejoin="miter"`));
  });
  return { svg: s, width, height };
}
export function lineSVG(line, opts = {}) {
  const pal = PALETTE[opts.mode || 'colour'];
  const { svg, width, height } = lineBody(line, pal, 0, 0);
  const bg = opts.transparent ? '' : `<rect width="${width}" height="${height}" fill="${pal.bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${bg}${svg}</svg>`;
}
// Text: several lines, left → right, one track-width gap between lines.
export function textSVG(lines, opts = {}) {
  const pal = PALETTE[opts.mode || 'colour'];
  const parts = lines.map((l) => lineLayout(l));
  const gap = 24, H = Math.max(...parts.map((q) => q.height));
  let x = 0, s = '';
  lines.forEach((l, i) => { const b = lineBody(l, pal, x, H - parts[i].height); s += b.svg; x += b.width + gap; });
  const W = x - gap;
  const bg = opts.transparent ? '' : `<rect width="${W}" height="${H}" fill="${pal.bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${bg}${s}</svg>`;
}
export function rootSVG(code, opts = {}) {
  const pal = PALETTE[opts.mode || 'colour'];
  const rp = rootPaths(code);
  const bg = opts.transparent ? '' : `<rect width="64" height="64" fill="${pal.bg}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${64 * (opts.scale || 1)}" height="${64 * (opts.scale || 1)}">${bg}${p(rp.one, `fill="${pal.root}"`)}${p(rp.facet, `fill="none" stroke="${pal.root}" stroke-width="1.8"`)}</svg>`;
}
