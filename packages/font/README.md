# @zephrism/font — Zephrism 字型（OpenType）

把 Zephrism 單字（字根＋記號）裝進可安裝的字型：字根放在 Unicode 私用區（PUA），記號是零寬組合字元，用 GPOS mark-to-base 錨點貼回 SVG 版面的原位。

## 成品（`release/`）

| 檔案                     | 用途                                                   |
| ------------------------ | ------------------------------------------------------ |
| `Zephrism-Regular.otf`   | 安裝用（CFF 外框，706 字形含 .notdef）                 |
| `Zephrism-Regular.woff2` | 網頁用（91 KB）                                        |
| `zephrism-pua.csv`       | PUA 對照表（705 列：碼位、glyph 名稱、類別、中文說明） |
| `index.html`             | 自含式測試頁（字型以 base64 內嵌，雙擊即用）           |

## 建置

```bash
pnpm --filter @zephrism/font build    # 產生 build/glyphs.json（Node：core 幾何 → 輪廓）
pnpm --filter @zephrism/font font     # ＋ fontTools 組裝 OTF/WOFF2/CSV/測試頁（需 pip install fonttools brotli uharfbuzz）
pnpm --filter @zephrism/font verify   # 結構驗證＋HarfBuzz 塑形驗證
pnpm --filter @zephrism/font test     # vitest：計數、幾何忠實度、度量與錨點
```

## 輸入方式

1. 安裝 `Zephrism-Regular.otf`（右鍵 → 安裝），或網頁以 `@font-face` 載入 WOFF2。
2. 依 `zephrism-pua.csv` 查碼位，依序輸入：**字根 → 詞性 → 文法 → 時態 → 質地**（家族順序：格 → 人稱 → 數 → 語氣）。
   - 例：`U+E000`（A01 鳥）＋`U+E0C1`（zp.verb）＋文法兩形 `U+E0C9 U+E0D0`（zg.subj、zg.pl，會自動換成預組字形）＋時態＋質地。
   - 測試頁可直接點格子輸入，不必查表。
3. 文法多形：直接連打多個文法記號（家族順序），`ccmp` 會換成正確的預組字形（位置與 SVG 的置中排版一致）；也可一次輸入預組字形的碼位。
4. 質地：243 全組合都有（五向度各 1／0／不標）。

## 設計對應（與 `@zephrism/core` 一致）

- 所有字形畫在同一個 **128×112 單字格**座標系（`WORD_LAYOUT`），錨點一律在格原點 `(0, 875)`：記號貼合後即落在 SVG 渲染的同一位置。
- 度量：UPM 1000；格寬 128 → advance 1000；ascender 875＝格高 112；記號零寬。
- 描邊記號（文法 2.4、時態柱 2.4／1.4、質地 3.0、字根刻面 1.8）以 **butt 端點＋miter 轉角** 攤平成填色外框；字根筆觸本就是外框。
- 字型一律**單色**（顏色屬於 SVG 版面的調色盤，不屬於字型）。

## 已知限制（OpenType 本質限制，非本字型缺陷）

- **沒有由下往上的直排**：OpenType 直排只有由上往下。字型只負責「單字＝字根＋記號」的組合；行（由下往上）、左右軌道（時間／空間／樂譜記號）與關係符請用組字器（`packages/editor`）或 CLI 的 SVG 輸出。
- 詞性、文法、時態、質地**同類互斥多形需按家族順序輸入**（與 ZN 正規化順序一致）；順序錯了 `ccmp` 不會組合，各記號仍會貼在原位但排版不會置中。
- 複合詞（`=說` 等 10 個）已預組成單一 PUA 字形；`A+B` 會意的「雙根並置縮放」排版同理無法在純文字流重現，請用預組字形或 SVG。
- 鍵盤直接打字需要輸入法或複製貼上；本套件提供測試頁與 CSV 供輸入。
