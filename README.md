# Zephrism v1.0 Dev Kit

Zephrism 是一套為推理解碼遊戲設計的自創象形文字：字根居中，上方詞性、下方文法、左方時態、右方質地（Laban Effort），由下往上成行，行首先標時空。

這份 dev kit 讓開發 Agent（或工程師）接手，依序做出四樣東西：

1. **字形引擎＋SVG 輸出**
2. **線上組字器**
3. **字型檔**
4. **解碼遊戲**

## 內容

| 路徑 | 說明 |
| --- | --- |
| `CLAUDE.md` | 給開發 Agent 的工作指引（從這裡開始） |
| `docs/SPEC.md` | 完整規格：字形、字根、詞性、文法、時態、質地、時空與樂譜記號、指示類、行文、ZN 編碼、未定事項 |
| `docs/ROADMAP.md` | 四個階段的任務與驗收標準 |
| `docs/DATA.md` | 資料檔欄位說明 |
| `data/roots.json` | 180 個字根（骨架路徑、意義、分類） |
| `data/marks.json` | 詞性、文法、時態、Effort、時間記號、空間記號、樂譜記號 |
| `data/relations.json` | 48 個指示類 |
| `data/compounds.json` | 10 個複合詞 |
| `data/examples.json` | 例句、試題與範例故事（ZN 編碼） |
| `reference/geometry.mjs` | 所有形狀的繪製函式（設計稿的同一份程式） |
| `reference/render.mjs` | 參考渲染器：ZN → SVG（單字、一行、多行） |
| `reference/test.mjs` | 冒煙測試，輸出範例 SVG |
| `reference/examples/` | 字根總表、例句、故事的 SVG 範例 |
| `reference/boards/` | 9 張設計稿截圖（v1.0） |

## 快速試跑

```bash
node reference/test.mjs
```

只需要 Node 18 以上，沒有外部套件。輸出在 `reference/examples/`。

## 一個例子

```
@before 人.n[subj,p1,pl] 人.n[obj,p2] =騙.v[neg]{:m} ||
```

＝「以前我們沒有騙你。」：行首時間記號「以前」；我們（名詞、主格、第一人稱、複數）；你（名詞、受格、第二人稱）；騙（動詞、否定、時態柱只畫中長度）；終止線。
