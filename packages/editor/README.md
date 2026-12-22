# @zephrism/editor — Zephrism 組字器

以 `@zephrism/core` 為引擎的網頁組字器：從字根拼出單字、排成短文，雙向同步 ZN 字串，並可匯出 SVG／PNG／ZN／JSON 或用網址分享。

## 啟動

```bash
pnpm --filter @zephrism/editor dev      # 開發伺服器（熱重載）
pnpm --filter @zephrism/editor build    # 產出 dist/
pnpm --filter @zephrism/editor preview  # 本機預覽 dist/
```

## 操作流程

1. **字根**分頁：上方搜尋（字碼或中文）與分類篩選（天象／地象／生長／生物／身體／心靈）；點字根卡加入目前單字。
2. **單字設定**分頁：換字根、詞性（疊在上）、文法記號（疊在下）、時態色（左直條，預設 `無色` 不標，符合 SPEC §12）、力度（右側）。預設值一律不標示。
3. **行編輯**分頁：多行文字由下往上；每行可加抬頭記號（`@時間` / `#空間`）、關係符，行尾以 `‖` 收尾；可上下移行、刪行。
4. **ZN 框**：與畫面雙向同步。直接輸入或貼上 ZN 會立即重排畫面；打錯會顯示中文錯誤訊息（游標留在框內方便修正）。
5. **頂欄**：單色模式、**開啟 .zn**（按鈕或把檔案拖進 ZN 框；註解與空行自動忽略）、匯出 SVG、匯出 PNG（2×）、匯出 ZN、匯出 JSON、**複製 SVG**（原始碼進剪貼簿，被擋時退回下載）、**列印**（只印預覽區，建議先切單色），以及「複製分享網址」（把整份文字狀態編進 `#zn=` URL hash）。

## 網址分享

分享網址格式：`…/#zn=<urlencode後的ZN>`。開啟時自動載入並還原畫面；例如把 CLI 產生的故事 ZN 貼進編輯器再複製網址，即可讓對方直接看到同一段文字。編輯器渲染與 CLI（`pnpm --filter @zephrism/core text`）走同一支 `textSVG`，輸出一致。

## 鍵盤與無障礙

- 所有按鈕為原生 `<button>`，可用 Tab 巡覽、Enter/Space 觸發，`:focus-visible` 有明顯外框。
- 字根卡與記號按鈕附 `title` 與 `aria-label`（中文說明）；SVG 圖形內含 `<title>`。
- 行動裝置優先版面：單欄卡片式；≥960px 切換為預覽＋控制兩欄。觸控目標 ≥44px。

## 架構

- `src/state.ts` — 純狀態機（單字/行/抬頭/重排/匯出字串/URL 編解碼/提示），不碰 DOM；15 個單元測試（`test/state.test.ts`）。
- `src/main.ts` — DOM 綁線：事件只在 `init()` 註冊一次，重繪不重複掛 listener；ZN 輸入錯誤時僅更新預覽區不搶焦點。
- `src/style.css` — 行動優先樣式、焦點外框、兩欄斷點。
