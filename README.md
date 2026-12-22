# Zephrism

Zephrism 是一套為推理解碼遊戲設計的自創象形文字：**字根居中，上方詞性、下方文法、左方時態、右方質地（Laban Effort）；由下往上成行，行首先標時空**。這個 repo 是它的完整工具鏈（v1.0）：字形引擎 → 組字器 → 字型 → 解碼遊戲（＋關卡編輯器）。

線上 demo：<https://galen-chu.github.io/Zephrism/>

```
pnpm install
pnpm -r run build && pnpm -r run test     # 126 個單元測試（幾何以參考實作為 golden）；pnpm run e2e 另有 12 條 E2E
```

## 套件

| 套件                                           | 內容                                                                                                            | 快速開始                                          |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| [`packages/core`](packages/core)               | 字形引擎：ZN 解析、幾何（參考實作的忠實移植）、SVG／PNG 輸出、CLI                                               | `node packages/core/bin/zephrism.js text 檔.zn`   |
| [`packages/editor`](packages/editor)           | 網頁組字器：字根／單字／行編輯、ZN 雙向同步、.zn 檔載入（拖放）、匯出 SVG/PNG/ZN/JSON、複製 SVG、列印、網址分享 | `pnpm --filter @zephrism/editor dev`              |
| [`packages/font`](packages/font)               | OpenType 字型：705 字形（PUA U+E000–E2C0）、GPOS mark-to-base、ccmp 預組；OTF＋WOFF2＋對照表＋測試頁            | 安裝 `packages/font/release/Zephrism-Regular.otf` |
| [`packages/game`](packages/game)               | 解碼遊戲：三關（字根→組字文法→09 故事）、筆記本、語序重排、主持人模式                                           | `pnpm --filter @zephrism/game dev`                |
| [`packages/leveleditor`](packages/leveleditor) | 關卡編輯器：表單建題庫、ZN 即時預覽、判定預檢、匯出 `levels/*.json`（遊戲自動載入）                             | `pnpm --filter @zephrism/leveleditor dev`         |

## 文件與資料

- `docs/SPEC.md` — 完整規格（字形、記號、行文、ZN 編碼、未定事項 §13、出題原則 §14）
- `docs/ROADMAP.md` — 四階段任務與驗收標準（全部完成）
- `docs/DATA.md` — 資料檔欄位說明；`docs/DECISIONS.md` — 開發中的決策與待確認事項
- `docs/ACCEPTANCE.md` — v1.0 驗收報告（對照 ROADMAP 逐項證據，截圖在 `docs/acceptance/`）
- `data/*.json` — 唯一資料來源（180 字根、記號、48 指示類、10 複合詞、例句與故事）
- `reference/` — 設計稿的參考實作（`geometry.mjs`/`render.mjs`）與 9 張設計稿截圖

## 忠實度保證

- 幾何以 `reference/` 為 golden：所有輸出與參考實作逐點比對（容差 ≤0.1）。
- 字型與 SVG 共用同一組版面常數（`WORD_LAYOUT`）：記號貼合位置一致，並以 HarfBuzz 塑形驗證。
- 形狀、寬度、網格與相對位置一律照 `data/`；自行決定的事項都記在 `docs/DECISIONS.md`。

## 已知限制

- OpenType 沒有由下往上的直排：字型只負責「單字」組合，行排版請用編輯器或 CLI 的 SVG 輸出（詳 `packages/font/README.md`）。
- SPEC §13 未定事項交由設計者決定，工具鏈不自行填答。
