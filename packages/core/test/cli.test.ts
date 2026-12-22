// SPDX-License-Identifier: MIT
// CLI 端到端測試（需先 build：pnpm --filter @zephrism/core build）

import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it } from 'vitest'

const pkg = fileURLToPath(new URL('..', import.meta.url))
const bin = join(pkg, 'bin', 'zephrism.js')
const hasDist = existsSync(join(pkg, 'dist', 'cli.js'))

describe.skipIf(!hasDist)('CLI', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'zephrism-cli-'))
  afterAll(() => {
    rmSync(tmp, { recursive: true, force: true })
  })
  const run = (args: string[]) => execFileSync(process.execPath, [bin, ...args], { encoding: 'utf8' })

  it('render 單字（stdout，含 title）', () => {
    const svg = run(['render', '火.v[q]{fut:l}<111-->', '--title', '測試'])
    expect(svg).toContain('<svg')
    expect(svg).toContain('<title>測試</title>')
    expect(svg).not.toMatch(/NaN|undefined/)
  })

  it('render 一行（自動判定）', () => {
    const svg = run(['render', '@before 人.n[subj,p1,pl] 人.n[obj,p2] =騙.v[neg]{:m} ||'])
    expect(svg).toContain('viewBox="0 0 224 440"')
  })

  it('render -o 輸出檔案；--mode mono 單色', () => {
    const out = join(tmp, 'mono.svg')
    run(['render', '人.n', '-o', out, '--mode', 'mono'])
    const svg = readFileSync(out, 'utf8')
    expect(svg).toContain('#111111')
    expect(svg).not.toContain('#E8B54A')
  })

  it('sheet roots 輸出 180 個字根', () => {
    const out = join(tmp, 'sheet.svg')
    run(['sheet', 'roots', '-o', out])
    const svg = readFileSync(out, 'utf8')
    expect((svg.match(/<path/g) || []).length).toBeGreaterThanOrEqual(180)
  })

  it('text 多行 .zn 檔（含註解與空行）', () => {
    const zn = join(tmp, 'story.zn')
    writeFileSync(zn, '// 第一行\n@now 人.n ||\n\n#far 火.v ||\n', 'utf8')
    const out = join(tmp, 'story.svg')
    run(['text', zn, '-o', out])
    expect(readFileSync(out, 'utf8')).toContain('<svg')
  })

  it('render -o out.png 直接輸出點陣圖（預設 2×）', () => {
    const out = join(tmp, 'glyph.png')
    run(['render', '人.n', '-o', out])
    const buf = readFileSync(out)
    expect(buf.subarray(0, 4)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    const w = buf.readUInt32BE(16),
      h = buf.readUInt32BE(20)
    expect([w, h]).toEqual([256, 224]) // 128×112 × 2
  })

  it('render -o out.png --scale 3 尺寸 3×', () => {
    const out = join(tmp, 'line.png')
    run(['render', '@now 人.n ||', '-o', out, '--scale', '3'])
    const buf = readFileSync(out)
    const w = buf.readUInt32BE(16),
      h = buf.readUInt32BE(20)
    expect([w, h]).toEqual([672, 600]) // 224×200 × 3
  })

  it('錯誤情境：未知字根與壞選項（exit code 1、繁中訊息）', () => {
    for (const args of [
      ['render', 'Q99.n'],
      ['render', '人.n', '--mode', 'bad'],
      ['render', '人.n', '--scale', 'x'],
    ]) {
      let err: Error & { status?: number; stdout?: string }
      try {
        run(args)
        throw new Error('應以非零結束')
      } catch (e) {
        err = e as typeof err
      }
      expect(err.status).toBe(1)
      expect(err.stderr ?? '').toMatch(/錯誤/)
    }
  })
})
