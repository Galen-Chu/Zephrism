# @zephrism/leveleditor — Zephrism 關卡編輯器

給設計者的表單工具：不寫 JSON 也能建解碼遊戲關卡。ZN 即時預覽、載入即驗證、判定預檢，一鍵匯出 `levels/*.json`——放進 `packages/game/levels/` 遊戲自動載入（不用改程式）。

## 啟動

```bash
pnpm --filter @zephrism/leveleditor dev      # 開發伺服器
pnpm --filter @zephrism/leveleditor build    # 產出 dist/
pnpm --filter @zephrism/leveleditor test     # 8 個單元測試
```

線上版：<https://galen-chu.github.io/Zephrism/leveleditor/>

## 操作

1. **關卡資訊**：id（檔名與遊戲內辨識）、標題、簡介、階段、預設單色。
2. **開局對照句**（至少 2 組，SPEC §14）：每組 ZN＋中文；ZN 打錯會即時顯示繁中錯誤。
3. **題目**：
   - `read`（ZN→中文）：標準答案、「也接受的說法」（**一行一條**——語句可能內含逗號，故不用逗號分隔）、提示（一行一條，遊戲中依序揭示）。
   - `order`（重排語序）：中文句子＋ZN。
   - **判定預檢**：輸入玩家可能寫的答案，立即顯示遊戲會判對還是判錯（同義詞表 `packages/game/synonyms.json` 生效）。
4. **驗證橫幅**：底部即時顯示與遊戲載入時同一套規則的檢查結果（ZN 可解析、read 有答案、order 有中文、對照句≥2）。
5. **匯入／匯出**：匯入既有 `levels/*.json` 續編；匯出前會再驗一次，檔名＝關卡 id。

## 架構

- `src/state.ts` — 純函式：草稿↔題庫 JSON 轉換、驗證（重用 `@zephrism/game` 的 `loadLevel`）、判定預檢（重用 `judgeRead`）。8 個測試。
- `src/main.ts` — DOM 表單接線；ZN 預覽用 `@zephrism/core` 的 `lineSVG`（單色）。
- 設計者註記欄位（如 `hintsNote`）匯入後不編輯、匯出不保留——需要註記請在 JSON 檔手動補。
