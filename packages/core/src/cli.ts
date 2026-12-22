// SPDX-License-Identifier: MIT
// Zephrism CLI：render / sheet / text（ROADMAP Phase 1 任務 6）
// 用法見 README：zephrism render "<ZN>" -o out.svg …；無 -o 時輸出到 stdout。

import { readFileSync, writeFileSync } from 'node:fs';
import { glyphSVG, lineSVG, rootsSheetSVG, textSVG } from './render.js';
import { parseText } from './zn.js';

interface Args {
  cmd: string;
  rest: string[];
  opts: Record<string, string | boolean>;
}

function parseArgs(argv: string[]): Args {
  const [cmd, ...rest] = argv;
  const opts: Record<string, string | boolean> = {};
  const positional: string[] = [];
  const valueOpts = new Set(['-o', '--mode', '--scale', '--title']);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (valueOpts.has(a)) {
      const v = rest[++i];
      if (v === undefined) fail(`選項 ${a} 需要一個值`);
      opts[a] = v;
    } else if (a.startsWith('--')) {
      opts[a] = true;
    } else positional.push(a);
  }
  return { cmd: cmd || '', rest: positional, opts };
}

function fail(msg: string): never {
  console.error('錯誤：' + msg);
  process.exit(1);
}

function usage(): never {
  console.log(`Zephrism v1.0 字形引擎 CLI

用法：
  zephrism render "<ZN>" [-o out.svg] [--mode colour|mono] [--scale N] [--transparent] [--title 譯文]
      單個字或一行 ZN（含空白、@/#/~/| 時視為一行），輸出 SVG
  zephrism sheet roots [-o out.svg] [--mode colour|mono]
      180 個字根總表
  zephrism text <file.zn> [-o out.svg] [--mode colour|mono] [--scale N]
      多行文字（.zn 檔：每行一條 ZN，空白行與 // 開頭註解忽略），由左往右排版

選項：
  -o <檔案>        輸出檔案；省略時寫到 stdout
  --mode <模式>    colour（預設，教學彩色）或 mono（單色，正式書寫）
  --scale <倍數>   輸出尺寸倍數（預設 1）
  --transparent    透明背景（不畫底色矩形）
  --title <譯文>   於 SVG 內嵌 <title>，供無障礙閱讀`);
  process.exit(0);
}

const cmd = parseArgs(process.argv.slice(2));

function renderOpts(o: Record<string, string | boolean>) {
  const mode = o['--mode'];
  if (mode !== undefined && mode !== 'colour' && mode !== 'mono') fail(`--mode 只接受 colour 或 mono（收到 ${mode}）`);
  const scale = o['--scale'];
  if (scale !== undefined && !(Number(scale) > 0)) fail(`--scale 需為正數（收到 ${scale}）`);
  return {
    mode: (mode as 'colour' | 'mono') || 'colour',
    scale: scale ? Number(scale) : 1,
    transparent: o['--transparent'] === true,
    title: typeof o['--title'] === 'string' ? o['--title'] : undefined,
  };
}

function out(svg: string, target: string | boolean | undefined) {
  if (target === undefined) process.stdout.write(svg);
  else {
    if (typeof target !== 'string') fail('-o 需要一個檔名');
    writeFileSync(target, svg, 'utf8');
    console.log(`已輸出：${target}`);
  }
}

try {
  main();
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
}

function main(): void {
  switch (cmd.cmd) {
  case 'render': {
    const zn = cmd.rest[0];
    if (!zn) usage();
    const isLine = /\s/.test(zn) || /^[@#~]/.test(zn) || /^\|+\$/.test(zn);
    out((isLine ? lineSVG : glyphSVG)(zn, renderOpts(cmd.opts)), cmd.opts['-o'] ?? cmd.opts['--output']);
    break;
  }
  case 'sheet': {
    if (cmd.rest[0] !== 'roots') fail(`sheet 目前只支援 roots（收到 ${cmd.rest[0] ?? '無'}）`);
    out(rootsSheetSVG(renderOpts(cmd.opts)), cmd.opts['-o'] ?? cmd.opts['--output']);
    break;
  }
  case 'text': {
    const file = cmd.rest[0];
    if (!file) usage();
    let src: string;
    try {
      src = readFileSync(file, 'utf8');
    } catch {
      fail(`讀不到檔案：${file}`);
    }
    const lines = parseText(src);
    if (!lines.length) fail('檔案內沒有可渲染的行');
    out(textSVG(lines, renderOpts(cmd.opts)), cmd.opts['-o'] ?? cmd.opts['--output']);
    break;
  }
  case undefined:
  case 'help':
  case '--help':
    usage();
    break;
  default:
    fail(`未知命令：${cmd.cmd}（用 zephrism --help 查看用法）`);
  }
}
