# 資料檔說明

所有路徑都是 SVG path 字串。`d` 是描邊路徑，`fill`（或 `fl`）是填色路徑。座標網格寫在每個檔案或分組的 `grid` 欄位。

## roots.json

```jsonc
{
  "count": 180,
  "groups": { "sky": { "class": "nature", "prefix": "S", "zh": "天象", "desc": "…" }, … },
  "roots": [
    {
      "code": "S01",               // 唯一代碼：分類字首＋兩位數
      "zh": "日",                  // 中文名，也可用於 ZN
      "meanings": ["時間", "光", "真實"],
      "class": "nature",           // nature | body | spirit
      "group": "sky",              // sky earth grow life body spirit
      "skeleton": "M14 32 a18 …",  // 64×64 中心線；外框 = ink(skeleton)
      "facet": null                // 可選的切面細線（stroke 1.8）
    }
  ]
}
```

意義是暫定的，解碼遊戲以第一個意義為主要譯法。

## marks.json

| 鍵 | 內容 |
| --- | --- |
| `pos` | 5 種詞性線條（48×16，已是筆觸外框） |
| `grammar` | 12 個文法形狀（24×24），含 `family` 與書寫順序 `order` |
| `tense` | 時態的 time 與 aspect 定義，以及 12 種組合的 `samples`（24×80；`o` 外框、`fl` 填色、`h` 斜線） |
| `effort` | 五向度的位置、值與線段；八種基本動作、State、Drive 名稱 |
| `time_marks` | 9 個時間記號（64×64）與角度 |
| `space_marks` | 9 個空間記號（64×64） |
| `music_marks` | 8 個樂譜記號；`lane_d`／`lane_fill` 是寫在直行左軌時的直向造型 |

## relations.json

48 個指示類，分 6 組；每筆 `code`（R01–R48）、`zh`、`source`（來源符號）、`use`、`d`。另含用法規則 `rules` 與「已由其他層表達、不另新增的語意」`not_added`。

> 注意：R 代碼依目前順序自動編號。新增或刪除符號時代碼會移動；題庫應優先以 `zh` 引用，或在資料版本更新時重新對照。

## compounds.json

10 個複合詞：`roots`（代碼陣列，左主右輔）、`kind`（會意／指事）、`indicator`（指事記號）。

## examples.json

以 ZN 撰寫的例字、例句、試題、指示類例句與 09 範例故事，附譯文與讀法說明。Phase 1 的測試應全部涵蓋。
