# @zephrism/game — Zephrism 解碼遊戲

從少量對照句推理出字義的網頁解謎遊戲（靈感來自《魔鬼的計謀》的「流配地」解碼關卡）。

## 啟動

```bash
pnpm --filter @zephrism/game dev      # 開發伺服器
pnpm --filter @zephrism/game build    # 產出 dist/
pnpm --filter @zephrism/game preview  # 本機預覽
pnpm --filter @zephrism/game test     # 17 個單元測試（狀態機）
```

## 玩法

1. 首頁選關卡。開局給 2 組完整對照句（ZN 字形＋中文）。
2. **read 題**：看 ZN 句輸入中文翻譯 → 送出。逐字比對＋語意等價（同義詞表＋每題 accept 清單）；答錯會顯示正規化後的差異。
3. **order 題**（打亂語序）：把洗亂的字卡點回正確順序（行由左至右、行內由下到上）。
4. **提示**：每題可逐步揭示（設計者在題庫寫好，含誤導說明，例：「騙＝水＋口，不是『喝』」）。
5. **筆記本**：側邊抽屜，為每個出現過的字根／複合／記號寫猜測，存在瀏覽器 localStorage。
6. **主持人模式**：投影大字、上一題／下一題、逐步揭示提示、顯示答案、計時器（預設 3 分鐘，±30s，開始／暫停）。
7. 預設**單色**（正式出題建議），頂欄可切彩色。

## 關卡（題庫檔）

| 檔案                       | 階段           | 內容                                                                 |
| -------------------------- | -------------- | -------------------------------------------------------------------- |
| `levels/l1-roots.json`     | 字根           | 14 題看圖猜字根                                                      |
| `levels/l2-compounds.json` | 組字＋文法     | 複合詞、人稱／數／否定，含「騙≠喝」誤導、1 題語序                    |
| `levels/l3-story09.json`   | 文法＋打亂語序 | 以 09 範例故事《守護森林的人》為底，9 題（總字數 30，符合 SPEC §14） |

## 設計者新增關卡

在 `packages/game/levels/` 放一個新 JSON（檔名任意，`synonyms.json` 以外都會被當關卡載入），格式：

```json
{
  "id": "my-level",
  "title": "第四關：…",
  "summary": "一句話簡介",
  "stage": "字根",
  "mono": true,
  "pairs": [{ "zn": "人.n ||", "zh": "人。" }, { "zn": "水.n ||", "zh": "水。" }],
  "questions": [
    { "id": "q1", "kind": "read", "zn": "火.n", "answer": "火", "accept": ["火焰"], "hints": ["提示一", "提示二"] },
    { "id": "q2", "kind": "order", "zn": "人.n 水.n ||", "zh": "人與水。", "hints": ["先人後水"] }
  ]
}
```

規則：ZN 必須能被 `@zephrism/core` 解析（載入時驗證，錯誤訊息繁中）；`pairs` 至少 2 組（SPEC §14 開局原則）；read 題要有 `answer`，order 題要有 `zh`。語意等價的詞加進 `synonyms.json` 的 `map` 或該題 `accept`。不改任何程式。

## 架構

- `src/state.ts` — 純狀態機：題庫驗證、read/order 判定（同義詞正規化）、單字清單、種子洗牌（重載不變）、筆記、進度。17 個測試。
- `src/main.ts` — DOM 綁線；渲染直接用 `@zephrism/core` 的 `lineSVG`／`glyphSVG`（單色預設）。
- `levels/*.json` ＋ `synonyms.json` — 設計者維護的題庫。
