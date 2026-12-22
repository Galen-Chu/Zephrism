# CLAUDE.md — Zephrism 開發指引

你要實作 Zephrism：一套自創象形文字的工具鏈（字形引擎 → 組字器 → 字型 → 解碼遊戲）。設計已經定案（v1.0），你的工作是**忠實實作**，不是重新設計。

## 先讀這些（依序）

1. `docs/SPEC.md` — 規則與意義的權威描述。
2. `docs/ROADMAP.md` — 四個階段、任務與驗收標準。從 Phase 1 開始，一次只做一個階段。
3. `data/*.json` — 所有形狀與資料（說明見 `docs/DATA.md`）。
4. `reference/` — 可執行的參考實作（`geometry.mjs`、`render.mjs`、`test.mjs`）與設計稿截圖 `reference/boards/*.png`。

## 事實來源的優先順序

`data/*.json` ＞ `reference/geometry.mjs` ＞ `docs/SPEC.md` ＞ `reference/boards/*.png`

三者有衝突時以前者為準，並把衝突記錄在 `docs/DECISIONS.md`。

## 規則

- **不要改形狀**。字根骨架、記號路徑、筆觸寬度、網格與相對位置都照資料。要調整視覺請先問設計者。
- **不要自行解決未定事項**（SPEC §13）。遇到時停下來，列出選項請設計者決定。
- 中文是主要語言：介面文字、錯誤訊息與文件用繁體中文；程式識別字用英文。
- `data/` 只能由設計流程更新。若程式需要新欄位，從既有欄位衍生，不要手改 JSON。
- 預設值（SPEC §12）不標；介面與輸出都不能把預設值畫出來。
- 每個階段完成都要有測試：幾何以參考實作為 golden，ZN 解析要涵蓋錯誤情形。

## 快速驗證參考實作

```bash
node reference/test.mjs        # 需要 Node 18+，無外部套件
```

會把 180 個字根、例句、指示類例句與範例故事輸出到 `reference/examples/*.svg`。

## 完成的定義（每個階段）

1. ROADMAP 該階段的驗收項目全部達成。
2. 測試全部通過，有 CI 設定。
3. 一頁使用說明（繁體中文）。
4. `docs/DECISIONS.md` 記錄了所有自行做的決定與待確認事項。
5. 附上成果截圖或輸出檔，交給設計者確認後才進入下一階段。
