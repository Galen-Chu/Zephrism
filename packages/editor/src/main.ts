// SPDX-License-Identifier: MIT
// Zephrism 組字器主應用（DOM 接線；狀態邏輯在 state.ts）

import type { GrammarKey, LineRow, PosId, Word } from '@zephrism/core'
import { COMPOUNDS, glyphSVG, lineSVG, MARKS, RELATIONS, ROOTS, rootSVG, serializeWord, textSVG } from '@zephrism/core'
import type { EditorState, SearchableRoot } from './state.js'
import {
  addLine,
  addRow,
  addWord,
  computeHints,
  decodeUrlHash,
  defaultWord,
  encodeUrl,
  filterRoots,
  fromZn,
  GRAMMAR_FAMILIES,
  initialState,
  removeLine,
  removeRow,
  replaceWord,
  setHead,
  toZn,
} from './state.js'
import './style.css'

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T

const SEARCHABLE: SearchableRoot[] = ROOTS.roots.map((r) => ({
  code: r.code,
  zh: r.zh,
  meanings: r.meanings,
  group: r.group,
}))
const GROUP_META: Array<{ id: string | 'all'; zh: string }> = [
  { id: 'all', zh: '全部' },
  ...Object.entries(ROOTS.groups).map(([id, g]) => ({ id, zh: g.zh })),
]
const MUSIC_OPTIONS = ['repeat', 'fermata', 'crescendo', 'decrescendo', 'tie'] as const

// ---- 應用狀態 ----
let state: EditorState = initialState()
let currentWord: Word = defaultWord()
let auxPending = false // 下一次點選字根 → 設為輔根（組會意）
let group: string | 'all' = 'all'
let query = ''

// ---- 預覽 ----
function renderPreview(): void {
  const lines = state.lines
  const hasContent = lines.some((l) => l.rows.length)
  const svg = hasContent
    ? textSVG(lines, { mode: state.mode })
    : lineSVG('@now 人.n ||', { mode: state.mode, transparent: true, scale: 0.5 })
  $('#preview').innerHTML = hasContent
    ? svg
    : `<div class="preview-empty">${svg}<p>從右側「字根」開始組字；或直接在下方的 ZN 框貼上文字</p></div>`
  const hints = computeHints(state)
  $('#hints').innerHTML = hints.length
    ? hints.map((h) => `<div class="hint hint-${h.level}">${h.text}</div>`).join('')
    : ''
}

// ---- ZN 同步 ----
function syncZnOut(): void {
  const ta = $<HTMLTextAreaElement>('#zn-text')
  if (document.activeElement !== ta) ta.value = toZn(state)
}
function syncZnIn(): void {
  const { state: s, error } = fromZn(state, $<HTMLTextAreaElement>('#zn-text').value)
  $('#zn-error').textContent = error ?? ''
  if (!error) {
    state = s
    renderAll()
  }
}

// ---- 字根選擇器 ----
function renderGroupTabs(): void {
  $('#group-tabs').innerHTML = GROUP_META.map(
    (g) =>
      `<button class="group-tab${g.id === group ? ' is-active' : ''}" data-group="${g.id}" role="tab" aria-selected="${g.id === group}" type="button">${g.zh}</button>`,
  ).join('')
}
function renderRootGrid(): void {
  const roots = filterRoots(SEARCHABLE, query, group)
  $('#root-grid').innerHTML =
    roots
      .map((r) => {
        const svg = rootSVG(r.code, { transparent: true }).replace(/^<svg[^>]*>|<\/svg>$/g, '')
        return `<button class="root-card" data-code="${r.code}" role="option" aria-selected="false" title="${r.zh}：${r.meanings.join('、')}" type="button">
      <span class="root-glyph">${svg}</span><span class="root-code">${r.code}</span><span class="root-zh">${r.zh}</span></button>`
      })
      .join('') || '<p class="empty-note">沒有符合的字根</p>'
}

function rootClicked(code: string): void {
  if (auxPending) {
    const main =
      typeof currentWord.root === 'string'
        ? currentWord.root
        : Array.isArray(currentWord.root)
          ? currentWord.root[0]!
          : code
    currentWord = { ...currentWord, root: [main, code] }
    auxPending = false
  } else {
    currentWord = { ...currentWord, root: code }
  }
  renderWordPanel()
}

function renderCompoundOptions(): void {
  const sel = $<HTMLSelectElement>('#compound-select')
  sel.innerHTML =
    `<option value="">— 選複合詞 —</option>` +
    COMPOUNDS.compounds
      .map(
        (c) =>
          `<option value="${c.zh}">${c.zh}（${c.kind}：${c.roots.map((r) => ROOTS.roots.find((x) => x.code === r)?.zh ?? r).join('＋')}）</option>`,
      )
      .join('')
}

// ---- 單字面板 ----
function renderWordPanel(): void {
  const w = currentWord
  const posRow = (['noun', 'verb', 'adj', 'adv', 'comp'] as PosId[])
    .map((id) => {
      const zh = MARKS.pos.items.find((p) => p.id === id)!.zh
      return `<label class="choice"><input type="radio" name="pos" value="${id}" ${w.pos === id ? 'checked' : ''}/> <span>${zh}</span></label>`
    })
    .join('')

  const grammarRows = GRAMMAR_FAMILIES.map((f) => {
    const opts = [
      `<label class="choice"><input type="radio" name="gf-${f.family}" value="" ${!w.grammar?.some((k) => f.options.some((o) => o.key === k)) ? 'checked' : ''}/> <span>不標</span></label>`,
    ]
      .concat(
        f.options.map((o) => {
          const on = w.grammar?.includes(o.key)
          return `<label class="choice"><input type="radio" name="gf-${f.family}" value="${o.key}" ${on ? 'checked' : ''}/> <span>${o.zh}</span></label>`
        }),
      )
      .join('')
    return `<div class="form-row"><span class="label">${f.zh}</span><div class="choices">${opts}</div></div>`
  }).join('')

  const tenseRow = `
    <div class="form-row"><span class="label">時態（時間）</span><div class="choices">
      ${[
        ['', '不上色'],
        ['past', '過去'],
        ['now', '現在'],
        ['fut', '未來'],
      ]
        .map(
          ([v, zh]) =>
            `<label class="choice"><input type="radio" name="t-time" value="${v}" ${(w.tense?.time ?? '') === v || (!w.tense && v === '') ? 'checked' : ''}/> <span>${zh}</span></label>`,
        )
        .join('')}
    </div></div>
    <div class="form-row"><span class="label">時態（長度）</span><div class="choices">
      ${[
        ['', '不標'],
        ['s', '短（瞬間）'],
        ['m', '中（一般）'],
        ['l', '長（持續）'],
      ]
        .map(
          ([v, zh]) =>
            `<label class="choice"><input type="radio" name="t-aspect" value="${v}" ${(w.tense?.aspect ?? '') === v || (!w.tense && v === '') ? 'checked' : ''}/> <span>${zh}</span></label>`,
        )
        .join('')}
    </div></div>`

  const effortDims = (['weight', 'time', 'space', 'flow', 'conscious'] as const)
    .map((dim) => {
      const meta = MARKS.effort.dimensions.find((d) => d.id === dim)!
      const cur = w.effort?.[dim] ?? null
      return `<div class="form-row"><span class="label">${meta.zh}</span><div class="choices">
      ${[
        [null, '不標'],
        [1, meta.one],
        [0, meta.zero],
      ]
        .map(
          ([v, zh]) =>
            `<label class="choice"><input type="radio" name="ef-${dim}" value="${v === null ? '' : String(v)}" ${cur === v ? 'checked' : ''}/> <span>${zh}</span></label>`,
        )
        .join('')}
    </div></div>`
    })
    .join('')

  const musicRow = `<div class="form-row"><span class="label">樂譜記號</span><div class="choices">
    <select id="word-music" aria-label="樂譜記號">
      <option value="">不標</option>
      ${MUSIC_OPTIONS.map((m) => `<option value="${m}" ${w.music === m ? 'selected' : ''}>${MARKS.music_marks.items.find((x) => x.id === m)!.zh}（${m}）</option>`).join('')}
    </select></div></div>`

  const preview = glyphSVG(w, { mode: state.mode, scale: 1.1 })
  $('#word-panel').innerHTML = `
    <div class="word-preview">${preview}<div class="word-zn">${serializeWord(w)}</div></div>
    <div class="form-row"><span class="label">詞性</span><div class="choices">${posRow}</div></div>
    ${grammarRows}${tenseRow}${effortDims}${musicRow}`
}

function readWordFromPanel(): void {
  const val = (name: string) =>
    (document.querySelector(`input[name="${name}"]:checked`) as HTMLInputElement | null)?.value
  const w: Word = { ...currentWord }
  const pos = val('pos')
  w.pos = (pos || 'noun') as PosId
  const gr: GrammarKey[] = []
  for (const f of GRAMMAR_FAMILIES) {
    const v = val(`gf-${f.family}`)
    if (v) gr.push(v as GrammarKey)
  }
  w.grammar = gr.length ? gr : undefined
  const tt = val('t-time'),
    ta = val('t-aspect')
  w.tense = ta ? { time: (tt || null) as 'past' | 'now' | 'fut' | null, aspect: ta as 's' | 'm' | 'l' } : undefined
  const dims: Array<'weight' | 'time' | 'space' | 'flow' | 'conscious'> = [
    'weight',
    'time',
    'space',
    'flow',
    'conscious',
  ]
  const eff = dims.map((d) => {
    const v = val(`ef-${d}`)
    return v === '' || v === undefined ? null : (Number(v) as 0 | 1)
  })
  w.effort = eff.some((e) => e !== null)
    ? { weight: eff[0]!, time: eff[1]!, space: eff[2]!, flow: eff[3]!, conscious: eff[4]! }
    : undefined
  const music = $<HTMLSelectElement>('#word-music')?.value || ''
  w.music = music || undefined
  currentWord = w
}

function wireWordPanel(): void {
  // 容器本身存在於 index.html，innerHTML 重繪不影響監聽；只更新預覽以保持焦點（鍵盤操作）
  $('#word-panel').addEventListener('change', () => {
    readWordFromPanel()
    const preview = $('.word-preview')
    if (preview) {
      preview.innerHTML = `${glyphSVG(currentWord, { mode: state.mode, scale: 1.1 })}<div class="word-zn">${serializeWord(currentWord)}</div>`
    }
  })
}

// ---- 行面板 ----
function renderLinePanel(): void {
  const lines = state.lines
  const chips = lines
    .map(
      (_, i) =>
        `<button class="chip${i === state.currentLine ? ' is-active' : ''}" data-line="${i}" type="button">第 ${i + 1} 行</button>`,
    )
    .join('')
  const rows = [...lines[state.currentLine]!.rows]
    .reverse()
    .map((r, displayIdx) => {
      const rowIdx = lines[state.currentLine]!.rows.length - 1 - displayIdx
      let inner: string, label: string
      if ('word' in r) {
        label = serializeWord(r.word)
        inner = `<span class="row-glyph">${glyphSVG(r.word, { mode: state.mode, scale: 0.45 })}</span><code>${label}</code>`
      } else if ('relation' in r) {
        const rel = RELATIONS.groups.flatMap((g) => g.items).find((x) => x.code === r.relation)!
        label = `~${r.relation} ${rel.zh}`
        inner = `<code>${label}</code>`
      } else if ('bar' in r) {
        label = r.bar === 'end' ? '終止線 ||' : '小節線 |'
        inner = `<code>${label}</code>`
      } else {
        label = `行首：${r.head.time ? `@${r.head.time} ` : ''}${r.head.space ? `#${r.head.space}` : ''}`
        inner = `<code>${label}</code>`
      }
      return `<div class="line-row" data-row="${rowIdx}">${inner}
      <span class="row-actions">
        <button class="mini" data-act="up" data-row="${rowIdx}" title="往上移（寫得更晚）" type="button">↑</button>
        <button class="mini" data-act="down" data-row="${rowIdx}" title="往下移（寫得更早）" type="button">↓</button>
        <button class="mini" data-act="edit" data-row="${rowIdx}" title="載入到單字設定" type="button">編</button>
        <button class="mini" data-act="del" data-row="${rowIdx}" title="刪除" type="button">✕</button>
      </span></div>`
    })
    .join('')

  const relOptions = RELATIONS.groups
    .flatMap((g) => g.items)
    .map((r) => `<option value="${r.code}">${r.code} ${r.zh}</option>`)
    .join('')
  const timeOptions = MARKS.time_marks.items.map((m) => `<option value="${m.id}">${m.zh}（${m.id}）</option>`).join('')
  const spaceOptions = MARKS.space_marks.items
    .map((m) => `<option value="${m.id}">${m.zh}（${m.id}）</option>`)
    .join('')
  const head = lines[state.currentLine]!.rows.find((r) => 'head' in r) as
    | { head: { time?: string; space?: string } }
    | undefined

  $('#line-panel').innerHTML = `
    <div class="chips">${chips}<button class="chip chip-add" id="btn-add-line" type="button">＋新行</button>
      ${lines.length > 1 ? `<button class="chip chip-del" id="btn-del-line" type="button">刪除此行</button>` : ''}</div>
    <div class="form-row"><span class="label">行首時間</span><div class="choices">
      <select id="head-time" aria-label="行首時間記號"><option value="">不標（現在）</option>${timeOptions}</select></div></div>
    <div class="form-row"><span class="label">行首空間</span><div class="choices">
      <select id="head-space" aria-label="行首空間記號"><option value="">不標（此處）</option>${spaceOptions}</select></div></div>
    <div class="row-tools">
      <label for="rel-select" class="label">指示類</label>
      <select id="rel-select" aria-label="指示類">${relOptions}</select>
      <button class="btn" id="btn-add-rel" type="button">加入指示類</button>
    </div>
    <div class="row-tools">
      <button class="btn" id="btn-bar" type="button">小節線 |</button>
      <button class="btn" id="btn-endbar" type="button">終止線 ||</button>
    </div>
    <div class="line-rows">${rows || '<p class="empty-note">此行還沒有字。在「字根」與「單字設定」組好字後按「加入此行」。</p>'}</div>`

  $<HTMLSelectElement>('#head-time').value = head?.head.time ?? ''
  $<HTMLSelectElement>('#head-space').value = head?.head.space ?? ''
}

// ---- 匯出 ----
function download(name: string, content: string | Blob, type = 'text/plain'): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: `${type};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

/** 載入 .zn 檔：內容放進 ZN 框後走與手動輸入相同的解析與錯誤顯示路徑 */
async function loadZnFile(f: File): Promise<void> {
  const text = await f.text()
  $<HTMLTextAreaElement>('#zn-text').value = text
  syncZnIn()
}

async function exportPng(): Promise<void> {
  const svg = textSVG(state.lines, { mode: state.mode, scale: 2 })
  const img = new Image()
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await new Promise<void>((res, rej) => {
    img.onload = () => res()
    img.onerror = () => rej(new Error('PNG 轉換失敗'))
    img.src = url
  })
  const canvas = document.createElement('canvas')
  const m = svg.match(/width="(\d+)" height="(\d+)"/)!
  canvas.width = Number(m[1])
  canvas.height = Number(m[2])
  canvas.getContext('2d')!.drawImage(img, 0, 0)
  canvas.toBlob((b) => b && download('zephrism.png', b, 'image/png'), 'image/png')
}

// ---- 全域重繪 ----
function renderAll(): void {
  renderPreview()
  renderLinePanel()
  syncZnOut()
  const zn = toZn(state)
  const hash = state.lines.some((l) => l.rows.length) ? `#zn=${encodeURIComponent(zn)}` : ''
  history.replaceState(null, '', hash || location.pathname)
}

// ---- 事件接線 ----
function wire(): void {
  // 分頁
  document.querySelectorAll<HTMLButtonElement>('.tab').forEach((t) => {
    t.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((x) => {
        x.classList.remove('is-active')
        x.setAttribute('aria-selected', 'false')
      })
      t.classList.add('is-active')
      t.setAttribute('aria-selected', 'true')
      document.querySelectorAll('.tab-panel').forEach((p) => {
        p.classList.toggle('is-hidden', p.getAttribute('data-panel') !== t.dataset.tab)
      })
    })
  })

  // 模式
  $('#mode-toggle').addEventListener('change', (e) => {
    state = { ...state, mode: $<HTMLInputElement>(e.target).checked ? 'mono' : 'colour' }
    renderAll()
    renderWordPanel()
  })

  // 字根
  $('#root-search').addEventListener('input', (e) => {
    query = $<HTMLInputElement>(e.target).value
    renderRootGrid()
  })
  $('#root-search').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const first = document.querySelector<HTMLButtonElement>('.root-card')
      if (first) {
        rootClicked(first.dataset.code!)
        first.focus()
      }
    }
  })
  $('#group-tabs').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-group]')
    if (b) {
      group = (b as HTMLElement).dataset.group!
      renderGroupTabs()
      renderRootGrid()
    }
  })
  $('#root-grid').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('[data-code]')
    if (b) rootClicked((b as HTMLElement).dataset.code!)
  })
  $('#root-grid').addEventListener('keydown', (e) => {
    const cards = [...document.querySelectorAll<HTMLButtonElement>('.root-card')]
    const i = cards.indexOf(document.activeElement as HTMLButtonElement)
    if (i < 0 || !cards.length) return
    const cols = Math.max(1, Math.floor(($('#root-grid').clientWidth - 16) / 84))
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }
    if (e.key in moves) {
      e.preventDefault()
      cards[Math.min(cards.length - 1, Math.max(0, i + moves[e.key]!))]?.focus()
    }
  })
  $('#compound-select').addEventListener('change', (e) => {
    const zh = $<HTMLSelectElement>(e.target).value
    if (zh) {
      currentWord = { ...currentWord, root: { compound: zh } }
      renderWordPanel()
      $<HTMLSelectElement>(e.target).value = ''
    }
  })
  $('#btn-swap').addEventListener('click', () => {
    if (Array.isArray(currentWord.root)) {
      currentWord = { ...currentWord, root: [currentWord.root[1]!, currentWord.root[0]!] }
    }
    renderWordPanel()
  })

  // 單字
  $('#btn-add-word').addEventListener('click', () => {
    state = addWord(state, currentWord)
    renderAll()
  })
  $('#btn-replace-word').addEventListener('click', () => {
    if (state.selection) {
      state = replaceWord(state, state.selection.line, state.selection.row, currentWord)
      renderAll()
    }
  })
  $('#btn-clear-word').addEventListener('click', () => {
    currentWord = defaultWord()
    renderWordPanel()
  })

  // 行面板（事件代理）
  $('#line-panel').addEventListener('click', (e) => {
    const el = e.target as HTMLElement
    const chip = el.closest('[data-line]')
    if (chip) {
      state = { ...state, currentLine: Number((chip as HTMLElement).dataset.line), selection: null }
      renderLinePanel()
      return
    }
    if (el.closest('#btn-add-line')) {
      state = addLine(state)
      renderAll()
      return
    }
    if (el.closest('#btn-del-line')) {
      state = removeLine(state, state.currentLine)
      renderAll()
      return
    }
    if (el.closest('#btn-add-rel')) {
      const code = $<HTMLSelectElement>('#rel-select').value
      state = addRow(state, { relation: code })
      renderAll()
      return
    }
    if (el.closest('#btn-bar')) {
      state = addRow(state, { bar: 'single' })
      renderAll()
      return
    }
    if (el.closest('#btn-endbar')) {
      state = addRow(state, { bar: 'end' })
      renderAll()
      return
    }
    const act = el.closest('[data-act]') as HTMLElement | null
    if (act) {
      const row = Number(act.dataset.row)
      const actName = act.dataset.act
      if (actName === 'del') state = removeRow(state, state.currentLine, row)
      if (actName === 'up')
        state = {
          ...state,
          lines: state.lines.map((l, i) => (i === state.currentLine ? { rows: swapRows(l.rows, row, row + 1) } : l)),
        }
      if (actName === 'down')
        state = {
          ...state,
          lines: state.lines.map((l, i) => (i === state.currentLine ? { rows: swapRows(l.rows, row, row - 1) } : l)),
        }
      if (actName === 'edit') {
        const r = state.lines[state.currentLine]!.rows[row]
        if ('word' in r) {
          currentWord = structuredClone(r.word)
          replacing = true
          state = { ...state, selection: { line: state.currentLine, row } }
          document.querySelector<HTMLButtonElement>('.tab[data-tab="word"]')!.click()
          renderWordPanel()
        }
      }
      renderAll()
    }
  })
  $('#line-panel').addEventListener('change', (e) => {
    const el = e.target as HTMLElement
    if (el.id === 'head-time') state = setHead(state, 'time', el.value || null)
    if (el.id === 'head-space') state = setHead(state, 'space', el.value || null)
    if (el.id.startsWith('head-')) renderAll()
  })

  // ZN
  $('#zn-text').addEventListener('input', syncZnIn)

  // 開啟 .zn（按鈕＋拖放）：載入後走與手動輸入相同的同步路徑（註解與空行由 parseText 忽略）
  const fileZn = $<HTMLInputElement>('#file-zn')
  const znArea = $<HTMLTextAreaElement>('#zn-text')
  $('#btn-open-zn').addEventListener('click', () => fileZn.click())
  fileZn.addEventListener('change', () => {
    const f = fileZn.files?.[0]
    if (f) void loadZnFile(f)
    fileZn.value = ''
  })
  for (const t of ['dragenter', 'dragover'] as const) {
    znArea.addEventListener(t, (e) => {
      e.preventDefault()
      znArea.classList.add('drop')
    })
  }
  for (const t of ['dragleave', 'drop'] as const) {
    znArea.addEventListener(t, (e) => {
      e.preventDefault()
      znArea.classList.remove('drop')
    })
  }
  znArea.addEventListener('drop', (e) => {
    const f = e.dataTransfer?.files?.[0]
    if (f) void loadZnFile(f)
  })

  // 複製 SVG 原始碼
  $('#btn-copy-svg').addEventListener('click', async () => {
    const svg = textSVG(state.lines, { mode: state.mode })
    const btn = $('#btn-copy-svg')
    try {
      await navigator.clipboard.writeText(svg)
      btn.textContent = '已複製！'
    } catch {
      download('zephrism.svg', svg, 'image/svg+xml')
      btn.textContent = '已改為下載'
    }
    setTimeout(() => {
      btn.textContent = '複製 SVG'
    }, 2000)
  })

  // 列印（@media print 只留預覽區；建議先切單色）
  $('#btn-print').addEventListener('click', () => {
    window.print()
  })

  // 匯出與分享
  $('#btn-export-svg').addEventListener('click', () => {
    download('zephrism.svg', textSVG(state.lines, { mode: state.mode }), 'image/svg+xml')
  })
  $('#btn-export-png').addEventListener('click', () => {
    void exportPng()
  })
  $('#btn-export-zn').addEventListener('click', () => {
    download('zephrism.zn', `${toZn(state)}\n`)
  })
  $('#btn-export-json').addEventListener('click', () => {
    download(
      'zephrism.json',
      JSON.stringify({ version: '1.0', mode: state.mode, lines: state.lines }, null, 2),
      'application/json',
    )
  })
  $('#btn-share').addEventListener('click', async () => {
    const url = encodeUrl(toZn(state))
    try {
      await navigator.clipboard.writeText(url)
      $('#btn-share').textContent = '已複製！'
    } catch {
      location.hash = `zn=${encodeURIComponent(toZn(state))}`
      $('#btn-share').textContent = '網址已在網址列'
    }
    setTimeout(() => {
      $('#btn-share').textContent = '複分享網址'
    }, 2000)
  })
}

function swapRows(rows: LineRow[], a: number, b: number): LineRow[] {
  if (b < 0 || b >= rows.length) return rows
  const out = [...rows]
  ;[out[a], out[b]] = [out[b]!, out[a]!]
  return out
}

// ---- 初始化 ----
function init(): void {
  renderGroupTabs()
  renderRootGrid()
  renderCompoundOptions()
  renderWordPanel()
  renderLinePanel()
  wire()
  wireWordPanel()
  const hashZn = decodeUrlHash(location.hash)
  if (hashZn) {
    const { state: s, error } = fromZn(state, hashZn)
    if (!error) state = s
  }
  renderAll()
}

init()
