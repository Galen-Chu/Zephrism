// SPDX-License-Identifier: MIT
// CLI 進入點：產生 build/glyphs.json（字型組裝的輸入）。
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGlyphSet } from './gen.js';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..', 'build', 'glyphs.json');
const set = buildGlyphSet();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(set));
const byKind = new Map<string, number>();
for (const m of set.meta) byKind.set(m.kind, (byKind.get(m.kind) ?? 0) + 1);
console.log(`字形集：${set.glyphs.length} 個字形 → ${out}`);
console.log([...byKind.entries()].map(([k, n]) => `${k}=${n}`).join('、'));
