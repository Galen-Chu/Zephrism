// SPDX-License-Identifier: MIT
// Zephrism 解碼遊戲 — DOM 綁線。狀態邏輯在 state.ts（純函式，有單元測試）。
import { glyphSVG, type Line, lineSVG } from '@zephrism/core'
import './style.css'
import synonymsFile from '../synonyms.json' with { type: 'json' }
import type { RawLevel, RawQuestion } from './state.js'
import {
  judgeOrder,
  judgeRead,
  type Level,
  levelComplete,
  levelWords,
  loadLevel,
  type Notes,
  notebookEntries,
  type ProgressMap,
  recordTry,
  serializeForDisplay,
  setNote,
  shuffledIndices,
} from './state.js'

const LEVEL_FILES = import.meta.glob('../levels/*.json', { eager: true }) as Record<string, { default: RawLevel }>
const SYNONYMS: Record<string, string> = (synonymsFile as { map: Record<string, string> }).map
const STORE_KEY = 'zephrism-game-v1'

type Saved = { notes: Notes; progress: Record<string, ProgressMap> }

interface UiState {
  level: Level | null
  mono: boolean
  notes: Notes
  progress: Record<string, ProgressMap>
  orderDraft: Record<string, number[]>
  host: { on: boolean; q: number; hints: number; answer: boolean; remaining: number; running: boolean }
}

const app = document.getElementById('app')!

function loadStore(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || '') as Saved
  } catch {
    return { notes: {}, progress: {} }
  }
}

function saveStore(s: UiState) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({ notes: s.notes, progress: s.progress }))
  } catch {
    /* 私密瀏覽或儲存被擋：遊戲仍可玩，只是不保存 */
  }
}

const ui: UiState = {
  level: null,
  mono: true,
  notes: loadStore().notes,
  progress: loadStore().progress,
  orderDraft: {},
  host: { on: false, q: 0, hints: 0, answer: false, remaining: 180, running: false },
}

let hostTicker: number | undefined

const svgOf = (zn: string, scale = 1) => lineSVG(zn, { mode: ui.mono ? 'mono' : 'colour', scale, transparent: true })

// ===== 關卡清單 =====

function renderHome() {
  const levels = Object.entries(LEVEL_FILES).map(([_path, mod]) => loadLevel(mod.default as RawLevel))
  app.innerHTML = `
    <section class="home">
      <h1>從對照句推理出字義</h1>
      <p class="hint">開局會給 2–3 組完整對照句；用「筆記本」記下猜測，比對已知句，逐題提交翻譯。預設單色（正式出題建議）。</p>
      <div class="level-cards">
        ${levels
          .map((lv) => {
            const prog = ui.progress[lv.id]
            const total = lv.parsedQuestions.length
            const solved = prog ? Object.values(prog).filter((p) => p.solved).length : 0
            return `<button type="button" class="level-card" data-level="${lv.id}">
            <strong>${lv.title}</strong>
            <span class="hint">${lv.summary ?? ''}</span>
            <span class="hint">${lv.stage ?? ''}｜${total} 題｜${solved ? `已完成 ${solved}/${total}` : '未開始'}</span>
          </button>`
          })
          .join('')}
      </div>
    </section>`
  app.querySelectorAll<HTMLButtonElement>('.level-card').forEach((b) => {
    b.addEventListener('click', () => {
      const lv = levels.find((l) => l.id === b.dataset.level)!
      ui.level = lv
      ui.orderDraft = {}
      if (!ui.progress[lv.id])
        ui.progress[lv.id] = Object.fromEntries(lv.parsedQuestions.map((q) => [q.id, { tries: 0, solved: false }]))
      renderPlay()
    })
  })
}

// ===== 遊玩畫面 =====

function renderPlay() {
  const lv = ui.level!
  const prog = ui.progress[lv.id]!
  const solved = Object.values(prog).filter((p) => p.solved).length
  app.innerHTML = `
    <section class="play">
      <div class="play-head">
        <button type="button" id="back">← 關卡</button>
        <h1>${lv.title}</h1>
        <span class="hint">${solved}/${lv.parsedQuestions.length} 題完成${levelComplete(prog) ? '｜🎉 全部解開' : ''}</span>
      </div>
      <div class="pairs">
        <h2>對照句（點字放大）</h2>
        ${lv.parsedPairs
          .map(
            (p) => `<figure class="pair">
          <div class="zn">${svgOf(p.zn)}</div>
          <figcaption>${p.zh}</figcaption>
        </figure>`,
          )
          .join('')}
      </div>
      <div class="questions">
        <h2>題目</h2>
        ${lv.parsedQuestions.map((q, i) => renderQuestion(q, i, prog[q.id])).join('')}
      </div>
    </section>`
  wirePlay()
}

function renderQuestion(
  q: RawQuestion & { lines: Line[] },
  i: number,
  p: { tries: number; solved: boolean } | undefined,
): string {
  const done = p?.solved ? ' data-done="1"' : ''
  const head = `<div class="q-head"><span>第 ${i + 1} 題</span>${p?.solved ? '<span class="ok">✔ 已解</span>' : `<span class="hint">試了 ${p?.tries ?? 0} 次</span>`}</div>`
  const zn = `<div class="zn">${svgOf(q.zn)}</div>`
  if (q.kind === 'read') {
    return `<article class="question" data-q="${q.id}"${done}>
      ${head}${zn}
      <div class="answer-row">
        <input type="text" placeholder="輸入中文翻譯…" aria-label="第 ${i + 1} 題的答案">
        <button type="button" class="submit">送出</button>
        <button type="button" class="hint-btn" ${!q.hints?.length ? 'disabled' : ''}>提示（${q.hints?.length ?? 0}）</button>
      </div>
      <div class="hints"></div>
      <p class="feedback" role="status"></p>
    </article>`
  }
  const words = levelWords(q.lines)
  const order = shuffledIndices(q.id, words.length)
  const draft = ui.orderDraft[q.id] ?? []
  return `<article class="question" data-q="${q.id}"${done}>
    ${head}
    <p class="hint">把字卡點回正確順序（行由左至右、行內由下到上）：<strong>${q.zh}</strong></p>
    <div class="zn order-target">${draft.map((wi) => cardSvg(words[wi]!)).join('')}</div>
    <div class="cards">${order.map((wi) => `<button type="button" class="card" data-wi="${wi}" ${draft.includes(wi) ? 'disabled' : ''} aria-label="字卡">${cardSvg(words[wi]!)}</button>`).join('')}</div>
    <div class="answer-row">
      <button type="button" class="submit" ${draft.length !== words.length ? 'disabled' : ''}>送出</button>
      <button type="button" class="reset">重排</button>
      <button type="button" class="hint-btn" ${!q.hints?.length ? 'disabled' : ''}>提示（${q.hints?.length ?? 0}）</button>
    </div>
    <div class="hints"></div>
    <p class="feedback" role="status"></p>
  </article>`
}

const cardSvg = (w: Parameters<typeof serializeForDisplay>[0]) =>
  glyphSVG(serializeForDisplay(w), { mode: ui.mono ? 'mono' : 'colour', transparent: true, scale: 0.9 })

function wirePlay() {
  const lv = ui.level!
  app.querySelector('#back')?.addEventListener('click', () => {
    ui.level = null
    renderHome()
  })

  app.querySelectorAll<HTMLElement>('.question').forEach((el) => {
    const qid = el.dataset.q!
    const q = lv.parsedQuestions.find((x) => x.id === qid)!
    const fb = el.querySelector<HTMLParagraphElement>('.feedback')!

    el.querySelector<HTMLButtonElement>('.hint-btn')?.addEventListener('click', () => {
      const box = el.querySelector('.hints')!
      const shown = box.dataset.n ? Number(box.dataset.n) : 0
      if (shown < (q.hints?.length ?? 0)) box.dataset.n = String(shown + 1)
      box.innerHTML = (q.hints ?? [])
        .slice(0, Number(box.dataset.n))
        .map((h, k) => `<p>提示 ${k + 1}：${h}</p>`)
        .join('')
    })

    if (q.kind === 'read') {
      const input = el.querySelector<HTMLInputElement>('input')!
      const submit = () => {
        const res = judgeRead(q, input.value, SYNONYMS)
        ui.progress[lv.id] = recordTry(ui.progress[lv.id]!, qid, res.ok)
        saveStore(ui)
        fb.textContent = res.ok ? '✔ 答對了！' : `✘ 還不對（正規化後：你答「${res.normalizedSubmission || '（空）'}」）`
        fb.className = `feedback ${res.ok ? 'good' : 'bad'}`
        if (res.ok) renderPlay()
      }
      el.querySelector('.submit')!.addEventListener('click', submit)
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit()
      })
    } else {
      const words = levelWords(q.lines)
      const rerender = () => {
        const target = el.querySelector('.order-target')!
        const draft = ui.orderDraft[qid] ?? []
        target.innerHTML = draft.map((wi) => cardSvg(words[wi]!)).join('')
        el.querySelectorAll<HTMLButtonElement>('.card').forEach((c) => {
          c.disabled = draft.includes(Number(c.dataset.wi))
        })
        ;(el.querySelector('.submit') as HTMLButtonElement).disabled = draft.length !== words.length
      }
      el.querySelectorAll<HTMLButtonElement>('.card').forEach((c) => {
        c.addEventListener('click', () => {
          const wi = Number(c.dataset.wi)
          ui.orderDraft[qid] = [...(ui.orderDraft[qid] ?? []), wi]
          rerender()
        })
      })
      el.querySelector('.reset')!.addEventListener('click', () => {
        ui.orderDraft[qid] = []
        rerender()
      })
      el.querySelector('.submit')!.addEventListener('click', () => {
        const ok = judgeOrder(ui.orderDraft[qid] ?? [])
        ui.progress[lv.id] = recordTry(ui.progress[lv.id]!, qid, ok)
        saveStore(ui)
        fb.textContent = ok ? '✔ 順序正確！' : '✘ 順序不對，按「重排」再試一次。'
        fb.className = `feedback ${ok ? 'good' : 'bad'}`
        if (ok) renderPlay()
      })
    }
  })
}

// ===== 筆記本 =====

function renderNotes() {
  const _drawer = document.getElementById('notes-drawer')!
  const list = document.getElementById('notes-list')!
  if (!ui.level) {
    list.innerHTML = '<p class="hint">先選一個關卡。</p>'
    return
  }
  const entries = notebookEntries(ui.level)
  list.innerHTML = entries
    .map(
      (e) => `<label class="note-row">
    <span class="note-key" data-entry="${e.key}">${e.kind === 'root' ? glyphOfCode(e.key) : `<code>${e.label}</code>`}</span>
    <input type="text" value="${(ui.notes[e.key] ?? '').replace(/"/g, '&quot;')}" placeholder="我的猜測…" data-note="${e.key}">
  </label>`,
    )
    .join('')
  list.querySelectorAll<HTMLInputElement>('input[data-note]').forEach((inp) => {
    inp.addEventListener('change', () => {
      ui.notes = setNote(ui.notes, inp.dataset.note!, inp.value)
      saveStore(ui)
    })
  })
}

const glyphOfCode = (code: string): string => {
  try {
    return glyphSVG(`${code}.n`, { mode: ui.mono ? 'mono' : 'colour', transparent: true, scale: 0.8 })
  } catch {
    return `<code>${code}</code>`
  }
}

// ===== 主持人模式 =====

function renderHost() {
  const ov = document.getElementById('host-overlay')!
  if (!ui.host.on || !ui.level) {
    ov.hidden = true
    stopTicker()
    return
  }
  ov.hidden = false
  const qs = ui.level.parsedQuestions
  ui.host.q = Math.min(ui.host.q, qs.length - 1)
  const q = qs[ui.host.q]!
  document.getElementById('host-count')!.textContent = `${ui.host.q + 1}/${qs.length}`
  document.getElementById('host-timer')!.textContent = fmt(ui.host.remaining)
  document.getElementById('host-timer-toggle')!.textContent = ui.host.running ? '暫停' : '開始'
  const stage = document.getElementById('host-stage')!
  stage.innerHTML = q.kind === 'read' ? svgOf(q.zn, 1.6) : `<p class="hint">${q.zh}</p>${svgOf(q.zn, 1.2)}`
  document.getElementById('host-hints')!.innerHTML =
    (q.hints ?? [])
      .slice(0, ui.host.hints)
      .map((h) => `<p>提示：${h}</p>`)
      .join('') + (ui.host.answer ? `<p class="host-answer">答案：${q.kind === 'read' ? q.answer : q.zh}</p>` : '')
}

const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`

function stopTicker() {
  if (hostTicker) {
    clearInterval(hostTicker)
    hostTicker = undefined
  }
}

function startTicker() {
  stopTicker()
  hostTicker = window.setInterval(() => {
    if (!ui.host.running) return
    ui.host.remaining = Math.max(0, ui.host.remaining - 1)
    const t = document.getElementById('host-timer')
    if (t) t.textContent = fmt(ui.host.remaining)
    if (ui.host.remaining === 0) ui.host.running = false
  }, 1000)
}

// ===== 全域按鈕 =====

document.getElementById('btn-home')!.addEventListener('click', () => {
  ui.level = null
  ui.host.on = false
  renderHost()
  renderHome()
})
document.getElementById('btn-mono')!.addEventListener('click', (e) => {
  ui.mono = !ui.mono
  const b = e.currentTarget as HTMLButtonElement
  b.textContent = ui.mono ? '單色' : '彩色'
  b.setAttribute('aria-pressed', String(ui.mono))
  if (ui.level) renderPlay()
  else renderHome()
})
document.getElementById('btn-notes')!.addEventListener('click', (e) => {
  const drawer = document.getElementById('notes-drawer')!
  drawer.hidden = !drawer.hidden
  ;(e.currentTarget as HTMLButtonElement).setAttribute('aria-pressed', String(!drawer.hidden))
  if (!drawer.hidden) renderNotes()
})
document.getElementById('btn-host')!.addEventListener('click', (e) => {
  if (!ui.level) {
    alert('先選一個關卡，再進主持人模式。')
    return
  }
  ui.host = { ...ui.host, on: !ui.host.on }
  ;(e.currentTarget as HTMLButtonElement).setAttribute('aria-pressed', String(ui.host.on))
  renderHost()
  if (ui.host.on) startTicker()
  else stopTicker()
})
document.getElementById('host-prev')!.addEventListener('click', () => {
  ui.host = { ...ui.host, q: Math.max(0, ui.host.q - 1), hints: 0, answer: false }
  renderHost()
})
document.getElementById('host-next')!.addEventListener('click', () => {
  ui.host = { ...ui.host, q: Math.min(ui.level!.parsedQuestions.length - 1, ui.host.q + 1), hints: 0, answer: false }
  renderHost()
})
document.getElementById('host-hint')!.addEventListener('click', () => {
  ui.host = { ...ui.host, hints: ui.host.hints + 1 }
  renderHost()
})
document.getElementById('host-answer')!.addEventListener('click', () => {
  ui.host = { ...ui.host, answer: true }
  renderHost()
})
document.getElementById('host-close')!.addEventListener('click', () => {
  ui.host = { ...ui.host, on: false }
  stopTicker()
  ;(document.getElementById('btn-host') as HTMLButtonElement).setAttribute('aria-pressed', 'false')
  renderHost()
})
document.getElementById('host-timer-toggle')!.addEventListener('click', () => {
  ui.host.running = !ui.host.running
  renderHost()
})
document.getElementById('host-timer-minus')!.addEventListener('click', () => {
  ui.host.remaining = Math.max(30, ui.host.remaining - 30)
  renderHost()
})
document.getElementById('host-timer-plus')!.addEventListener('click', () => {
  ui.host.remaining += 30
  renderHost()
})

renderHome()
