// SPDX-License-Identifier: MIT
// 關卡編輯器主應用（DOM 接線；狀態邏輯在 state.ts，驗證與判定重用 @zephrism/game）
import { lineSVG } from '@zephrism/core'
import { loadLevel } from '@zephrism/game'
import synonymsFile from '@zephrism/game/synonyms.json' with { type: 'json' }
import './style.css'
import {
  type Draft,
  type DraftPair,
  type DraftQuestion,
  emptyDraft,
  fromRawLevel,
  previewJudge,
  serializeLevel,
  toRawLevel,
  validateDraft,
} from './state.js'

const SYN: Record<string, string> = (synonymsFile as { map: Record<string, string> }).map

let draft: Draft = emptyDraft()
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T

const svgOf = (zn: string): string => {
  if (!zn.trim()) return '<span class="empty">（尚未輸入 ZN）</span>'
  try {
    return lineSVG(zn, { mode: 'mono', transparent: true })
  } catch (e) {
    return `<span class="zn-err">${e instanceof Error ? e.message : 'ZN 解析失敗'}</span>`
  }
}

// ---- 表單渲染 ----

function renderAll(): void {
  renderMeta()
  renderPairs()
  renderQuestions()
  renderValidate()
}

function renderMeta(): void {
  const f = (id: string) => $(`#${id}`) as HTMLInputElement
  f('f-id').value = draft.id
  f('f-title').value = draft.title
  f('f-summary').value = draft.summary
  f('f-stage').value = draft.stage
  f('f-mono').checked = draft.mono
}

function renderPairs(): void {
  const box = $('#pairs')
  box.innerHTML = ''
  draft.pairs.forEach((p, i) => {
    const row = document.createElement('div')
    row.className = 'pair-row'
    row.innerHTML = `
      <div class="row-head"><span>對照句 ${i + 1}</span><button type="button" class="del" data-i="${i}">移除</button></div>
      <label>ZN <textarea rows="2" data-k="zn" data-i="${i}" spellcheck="false">${escapeHtml(p.zn)}</textarea></label>
      <label>中文 <input data-k="zh" data-i="${i}" value="${escapeAttr(p.zh)}" /></label>
      <div class="preview">${svgOf(p.zn)}</div>`
    box.appendChild(row)
  })
}

function renderQuestions(): void {
  const box = $('#questions')
  box.innerHTML = ''
  draft.questions.forEach((q, i) => {
    const row = document.createElement('div')
    row.className = 'q-row'
    const isRead = q.kind === 'read'
    row.innerHTML = `
      <div class="row-head">
        <span>題目 ${i + 1}</span>
        <label class="kind"><input type="radio" name="kind-${i}" data-i="${i}" value="read" ${isRead ? 'checked' : ''} />read（ZN→中文）</label>
        <label class="kind"><input type="radio" name="kind-${i}" data-i="${i}" value="order" ${!isRead ? 'checked' : ''} />order（重排語序）</label>
        <button type="button" class="del" data-i="${i}">移除</button>
      </div>
      <label>id <input data-k="id" data-i="${i}" value="${escapeAttr(q.id)}" /></label>
      <label>ZN <textarea rows="2" data-k="zn" data-i="${i}" spellcheck="false">${escapeHtml(q.zn)}</textarea></label>
      <label>${isRead ? '標準答案' : '中文句子（order 題目文字）'} <input data-k="answer" data-i="${i}" value="${escapeAttr(q.answer)}" /></label>
      ${isRead ? `<label>也接受的說法（一行一條） <textarea rows="2" data-k="accept" data-i="${i}">${escapeHtml(q.accept)}</textarea></label>` : ''}
      <label>提示（每行一條，依序揭示） <textarea rows="2" data-k="hints" data-i="${i}">${escapeHtml(q.hints)}</textarea></label>
      <div class="preview">${svgOf(q.zn)}</div>
      ${isRead ? `<div class="judge"><label>判定預檢（輸入玩家可能寫的答案）<input class="test-input" data-i="${i}" placeholder="例如：我們沒騙你" /></label><span class="judge-out" data-i="${i}"></span></div>` : ''}`
    box.appendChild(row)
  })
}

function renderValidate(): void {
  const v = validateDraft(draft)
  const el = $('#validate')
  el.className = `validate ${v.ok ? 'ok' : 'bad'}`
  el.innerHTML = v.ok
    ? '✔ 驗證通過——可以匯出。放到 <code>packages/game/levels/</code> 即成新關卡（遊戲自動載入）。'
    : `<strong>尚有問題：</strong><ul>${v.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul>`
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeAttr = (s: string): string => escapeHtml(s).replace(/"/g, '&quot;')

// ---- 事件 ----

function bindMeta(): void {
  const map: Array<[string, keyof Draft]> = [
    ['f-id', 'id'],
    ['f-title', 'title'],
    ['f-summary', 'summary'],
    ['f-stage', 'stage'],
  ]
  for (const [id, key] of map) {
    $(`#${id}`).addEventListener('input', (e) => {
      ;(draft as Record<string, unknown>)[key] = ($(`#${id}`) as HTMLInputElement).value
      renderValidate()
    })
  }
  $('#f-mono').addEventListener('change', (e) => {
    draft.mono = (e.target as HTMLInputElement).checked
  })
}

function bindLists(): void {
  $('#pairs').addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement
    const i = Number(el.dataset.i)
    const k = el.dataset.k as keyof DraftPair
    draft.pairs[i]![k] = el.value
    const prev = el.closest('.pair-row')?.querySelector('.preview')
    if (prev) prev.innerHTML = svgOf(draft.pairs[i]!.zn)
    renderValidate()
  })
  $('#pairs').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button.del')
    if (!btn) return
    if (draft.pairs.length > 1) draft.pairs.splice(Number(btn.dataset.i), 1)
    renderPairs()
    renderValidate()
  })
  $('#btn-add-pair').addEventListener('click', () => {
    draft.pairs.push({ zn: '', zh: '' })
    renderPairs()
  })

  $('#questions').addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement | HTMLTextAreaElement
    if (el.classList.contains('test-input')) {
      runJudge(Number(el.dataset.i), el.value)
      return
    }
    const i = Number(el.dataset.i)
    const k = el.dataset.k as keyof DraftQuestion
    if (k === undefined) return
    draft.questions[i] = { ...draft.questions[i]!, [k]: el.value }
    const prev = el.closest('.q-row')?.querySelector('.preview')
    if (prev) prev.innerHTML = svgOf(draft.questions[i]!.zn)
    renderValidate()
  })
  $('#questions').addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement
    if (el.type === 'radio' && el.name.startsWith('kind-')) {
      draft.questions[Number(el.dataset.i)]!.kind = el.value as 'read' | 'order'
      renderQuestions()
      renderValidate()
    }
  })
  $('#questions').addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest('button.del')
    if (!btn) return
    if (draft.questions.length > 1) draft.questions.splice(Number(btn.dataset.i), 1)
    renderQuestions()
    renderValidate()
  })
  $('#btn-add-q').addEventListener('click', () => {
    draft.questions.push({
      id: `q${draft.questions.length + 1}`,
      kind: 'read',
      zn: '',
      answer: '',
      accept: '',
      hints: '',
    })
    renderQuestions()
  })
}

function runJudge(i: number, testAnswer: string): void {
  const out = document.querySelector(`.judge-out[data-i="${i}"]`)
  if (!out) return
  if (!testAnswer.trim()) {
    out.textContent = ''
    return
  }
  const q = draft.questions[i]!
  const ok = previewJudge(q, testAnswer, SYN)
  out.textContent = ok ? '✔ 這個說法會被判對' : '✘ 這個說法會被判錯（加進「也接受」或同義詞表）'
  out.className = `judge-out ${ok ? 'good' : 'bad'}`
}

// ---- 匯入匯出 ----

function download(name: string, content: string, type = 'text/plain'): void {
  const blob = new Blob([content], { type: `${type};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function bindIo(): void {
  const fileJson = $('#file-json') as HTMLInputElement
  $('#btn-import').addEventListener('click', () => fileJson.click())
  fileJson.addEventListener('change', () => {
    const f = fileJson.files?.[0]
    if (f)
      void f.text().then((text) => {
        try {
          const raw = JSON.parse(text)
          loadLevel(raw) // 匯入前先驗：壞關卡不進表單
          draft = fromRawLevel(raw)
          renderAll()
        } catch (e) {
          alert(`匯入失敗：${e instanceof Error ? e.message : String(e)}`)
        }
      })
    fileJson.value = ''
  })
  $('#btn-export').addEventListener('click', () => {
    const v = validateDraft(draft)
    if (!v.ok) {
      alert('還有問題未修正，無法匯出。')
      return
    }
    const id = toRawLevel(draft).id || 'level'
    download(`${id}.json`, `${serializeLevel(draft)}\n`, 'application/json')
  })
  $('#btn-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(serializeLevel(draft))
      $('#btn-copy').textContent = '已複製！'
    } catch {
      $('#btn-copy').textContent = '複製失敗'
    }
    setTimeout(() => {
      $('#btn-copy').textContent = '複製 JSON'
    }, 2000)
  })
}

bindMeta()
bindLists()
bindIo()
renderAll()
