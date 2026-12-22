// Smoke test + sample output for the reference renderer. Run: node reference/test.mjs
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DATA, parseLine, glyphSVG, lineSVG, textSVG, rootSVG } from './render.mjs';
const out = fileURLToPath(new URL('./examples/', import.meta.url));
mkdirSync(out, { recursive: true });
const ex = JSON.parse(readFileSync(fileURLToPath(new URL('../data/examples.json', import.meta.url)), 'utf8'));
let fails = 0;
const check = (name, svg) => { if (/NaN|undefined|Infinity/.test(svg)) { fails++; console.error('FAIL', name); } return svg; };

// 1. every root renders
DATA.roots.roots.forEach((r) => check('root ' + r.code, rootSVG(r.code)));
const cols = 18, cell = 72, rows = Math.ceil(DATA.roots.roots.length / cols);
let sheet = '';
DATA.roots.roots.forEach((r, i) => { const x = (i % cols) * cell, y = Math.floor(i / cols) * (cell + 18);
  sheet += `<g transform="translate(${x + 4} ${y + 4})">${rootSVG(r.code, { transparent: true }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g><text x="${x + 36}" y="${y + 84}" fill="#8E98AC" font-size="11" text-anchor="middle" font-family="sans-serif">${r.code} ${r.zh}</text>`; });
writeFileSync(out + 'roots-sheet.svg', check('sheet', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${cols * cell} ${rows * (cell + 18)}"><rect width="100%" height="100%" fill="#0F1420"/>${sheet}</svg>`));

// 2. glyphs, sentences, relations, story
ex.glyphs.forEach((gl, i) => writeFileSync(out + `glyph-${i + 1}.svg`, check(gl.zn, glyphSVG(gl.zn, { scale: 3 }))));
ex.sentences.forEach((s) => { writeFileSync(out + `sentence-${s.id}.svg`, check(s.zn, lineSVG(s.zn))); writeFileSync(out + `sentence-${s.id}-mono.svg`, lineSVG(s.zn, { mode: 'mono' })); });
ex.relations.forEach((s, i) => writeFileSync(out + `relation-${i + 1}.svg`, check(s.zn, lineSVG(s.zn))));
writeFileSync(out + 'story.svg', check('story', textSVG(ex.story.lines.map((l) => l.zn))));

// 3. parser round-trip expectations
const l = parseLine('@before 人.n[subj,p1,pl] =騙.v[neg]{:m} ||');
const expect = (c, msg) => { if (!c) { fails++; console.error('FAIL', msg); } };
expect(l.rows.length === 4, 'row count (head, 2 words, bar)');
expect(l.rows[0].head.time === 'before', 'head time');
expect(l.rows[2].word.tense.time === null && l.rows[2].word.tense.aspect === 'm', 'uncoloured tense');
let threw = false; try { parseLine('Q99.n'); } catch { threw = true; } expect(threw, 'unknown root must throw');

console.log(fails ? `${fails} failure(s)` : `ok — ${DATA.roots.count} roots, ${ex.sentences.length} sentences, ${ex.story.lines.length} story lines rendered to reference/examples/`);
process.exit(fails ? 1 : 0);
