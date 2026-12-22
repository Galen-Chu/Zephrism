# @zephrism/core — 字形引擎使用說明（Phase 1）

把「字的參數」或 ZN 字串變成正確的 SVG。所有形狀與版面數值來自 `data/*.json` 與參考實作，幾何經 golden 測試驗證一致（誤差 ≤ 0.1）。

## CLI

```bash
pnpm --filter @zephrism/core build        # 先建置

node packages/core/bin/zephrism.js render "@before 人.n[subj,p1,pl] 人.n[obj,p2] =騙.v[neg]{:m} ||" -o out.svg
node packages/core/bin/zephrism.js render "火.v[q]{fut:l}<111-->" --scale 3 --title 將會一直狠狠地攻擊嗎
node packages/core/bin/zephrism.js sheet roots -o roots.svg
node packages/core/bin/zephrism.js text story.zn -o story.svg
```

| 指令             | 說明                                                         |
| ---------------- | ------------------------------------------------------------ |
| `render "<ZN>"`  | 單字或一行（含空白或 `@`/`#`/`~` 開頭 token 時自動視為一行） |
| `sheet roots`    | 180 個字根總表（18 欄，附代碼與中文名）                      |
| `text <file.zn>` | 多行文字；`.zn` 檔每行一條 ZN，空白行與 `//` 開頭註解忽略    |

選項：`-o` 輸出檔（省略則 stdout）、`--mode colour|mono`、`--scale N`、`--transparent`（透明背景）、`--title 譯文`（SVG 內嵌 `<title>`，無障礙用）。

## API

```ts
import { parseWord, parseLine, serializeLine, glyphSVG, lineSVG, textSVG, rootSVG } from '@zephrism/core'

const word = parseWord('火.v[q]{fut:l}<111-->') // Word 物件
glyphSVG(word, { mode: 'mono', scale: 2 }) // 單字 SVG（128×112 格）
lineSVG('@now 人.n ||') // 一行（左時軌／中欄／右空軌，由下往上）
textSVG(['@now 人.n ||', '#far 火.v ||']) // 多行（由左往右）
serializeLine(parseLine(zn)) // 正規化 ZN（中文→代碼、文法排序）
```

解析錯誤會丟出 `ZnError`（繁中訊息，含出錯 token 與原因）；`serialize(parse(s))` 對正規化輸入恆等（idempotent）。

## 測試

```bash
node reference/test.mjs                      # 產生 golden（reference/examples/）
pnpm --filter @zephrism/core test            # 66 項：幾何 golden、ZN 語法與錯誤、資料驗證、CLI
```

## 模組

| 檔案              | 內容                                                                          |
| ----------------- | ----------------------------------------------------------------------------- |
| `src/geometry.ts` | `reference/geometry.mjs` 忠實移植：brush、flatten、ink、POS、GR、tbar、effort |
| `src/zn.ts`       | ZN 解析與序列化（雙向）                                                       |
| `src/render.ts`   | 單字／一行／多行排版與 SVG 輸出、字根總表                                     |
| `src/data.ts`     | `data/*.json` 載入、查找表與完整性驗證                                        |
| `src/cli.ts`      | 命令列介面                                                                    |
