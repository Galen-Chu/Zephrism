# Zephrism v1.0 驗收報告

日期：2026-12-22。對照 `docs/ROADMAP.md` 各階段驗收項逐條列出證據，供設計者確認。
證據截圖在 `docs/acceptance/`；線上 demo 在 <https://galen-chu.github.io/Zephrism/>。

## Phase 1：字形引擎（@zephrism/core）

| 驗收項 | 證據 |
| --- | --- |
| 180 字根、例句、指示句、故事都能輸出 SVG | 單元測試 68 項全綠（`pnpm -r test`）；golden 測試把輸出與 `reference/` 參考實作逐點比對，容差 ≤0.1 |
| ZN 解析涵蓋錯誤情形 | `zn.test.ts`：未知字根／壞文法／同家族互斥／壞記號等，錯誤訊息繁中並列出錯 token |
| CLI | `node packages/core/bin/zephrism.js`（render／sheet／text；`.png` 副檔名直接輸出點陣圖，預設 2×） |
| 成果輸出檔 | `docs/acceptance/story.svg`（09 故事）、`docs/acceptance/roots-sheet.svg`（180 字根總表） |

## Phase 2：組字器（@zephrism/editor）

| 驗收項 | 證據 |
| --- | --- |
| 字根→單字→行→匯出全程可用 | 狀態機 15 測試＋E2E（root 卡拼字→加入行→ZN 同步）；線上 <https://galen-chu.github.io/Zephrism/editor/>（截圖 `pages-editor.png`，180 張字根卡） |
| ZN 雙向同步、非法輸入繁中錯誤 | E2E「非法 ZN」案例：錯誤顯示且輸入不被清空 |
| 匯出 SVG／PNG／ZN／JSON、網址分享 | 頂欄四鍵＋「複製分享網址」（`#zn=` hash） |
| 3 分鐘重現 09 故事 | 把 CLI 產生的故事 ZN 貼進 ZN 框即重排（與 CLI 同一支 `textSVG`）；實際計時留給設計者手動驗收 |

## Phase 3：字型（@zephrism/font）

| 驗收項 | 證據 |
| --- | --- |
| 瀏覽器輸入「字根＋記號」顯示正確組合 | uharfbuzz 塑形驗證（記號貼回基底原點、總推進 1000）＋線上測試頁 <https://galen-chu.github.io/Zephrism/font/>（截圖 `pages-font.png`，七百字形無豆腐格） |
| 180 字根、12 文法形狀、時態柱 12（含不上色）、Effort 組合 | 705 字形＝180＋10 複合＋5 詞性＋12＋243 文法預組＋12 時態＋243 質地；驗證腳本逐一檢查 cmap／GDEF／GPOS／GSUB／hmtx |
| PUA 對照表（CSV）與輸入說明 | `zephrism-pua.csv`（705 列）＋ `packages/font/README.md`（輸入方式與限制） |
| OpenType 無由下往上直排的限制已寫進說明 | `packages/font/README.md`「已知限制」 |

## Phase 4：解碼遊戲（@packages/game）

| 驗收項 | 證據 |
| --- | --- |
| 內建至少 3 關，其中一個以 09 故事為底 | 三關：`l1-roots`（14 題）、`l2-compounds`（9 題，含「騙≠喝」誤導）、`l3-story09`（9 題，故事 5 句為底＋關係句，總字數 30＝SPEC §14） |
| 設計者只編輯題庫檔即可新增關卡 | 關卡＝`packages/game/levels/*.json`（`import.meta.glob` 自動載入，載入時驗證）；格式與規則見 `packages/game/README.md` |
| 玩家工具（筆記本／比對／提交）＋判定 | read 題＝同義詞正規化＋逐字比對＋accept 清單；order 題＝字卡重排；狀態機 17 測試 |
| 主持人模式（投影／逐步提示／計時） | E2E「主持人模式」案例通過（截圖見 session 證據；線上可重現） |
| 預設單色 | 預設 mono，頂欄可切換 |

## 品質與部署

- 138 項測試：單元 126（core 68／editor 17／font 16／game 17／leveleditor 8）＋ Playwright E2E 12。
- CI 三工作（Node+lint／E2E／字型重建驗證）全綠；biome lint 全綠。
- 線上 demo（截圖 `pages-landing.png`／`pages-game.png`）：落地頁＋組字器＋遊戲＋字型測試頁，push main 自動部署。
- Release：[v1.0.0](https://github.com/Galen-Chu/Zephrism/releases/tag/v1.0.0)（OTF／WOFF2／CSV／story.svg／roots-sheet.svg）。

## 後續擴充（2026-12-22 第二輪：兩個編輯器方案）

| 項目 | 證據 |
| --- | --- |
| 組字器：開啟 .zn（按鈕＋拖放） | 單元 2 測試（註解忽略、壞檔錯誤）＋E2E（`setInputFiles` 載入後畫面重排、正規化含終止線）；與 CLI `text` 檔案互通 |
| 組字器：複製 SVG／列印 | 剪貼簿失敗退回下載；`@media print` 只留預覽區（建議先切單色） |
| 關卡編輯器 `packages/leveleditor` | 單元 8 測試（草稿↔JSON 往返含 l3-story09 全關、驗證、判定預檢）＋E2E 3 條（驗證轉綠流程、判定預檢 ✔/✘、壞 ZN 即時錯誤）；線上 <https://galen-chu.github.io/Zephrism/leveleditor/>（截圖 `leveleditor.png`，線上實測驗證通過、零頁面錯誤） |
| accept 欄位改「一行一條」 | 往返測試抓到全形逗號截斷語句（DECISIONS 有記）；單元測試覆蓋 |

## 待設計者處理

1. **SPEC §13 六項未定事項**（複合詞性使用時機、指示類精簡、前／後記號造型、「燒」「越來越多」是否補專用字、譜號語法、延伸主題）。
2. **人工驗收**（工具無法代勞）：實機觸控與鍵盤操作、字型安裝於 Windows／macOS 實測、遊戲實際遊玩計時與難度感受。
3. 自行決定的事項全列表：`docs/DECISIONS.md`（27 條）。
