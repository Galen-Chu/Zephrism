# SPDX-License-Identifier: MIT
"""Zephrism v1.0 字型組裝：build/glyphs.json → release/ 的 OTF、WOFF2、PUA 對照表與測試頁。

座標約定見 packages/font/src/gen.ts：所有字形共用 128×112 單字格座標系，
錨點一律在 (0, ascender)，mark-to-base 貼合後記號即落在 SVG 的原位。
"""
import base64
import csv
import json
import sys
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
PKG = HERE.parent
BUILD = PKG / "build" / "glyphs.json"
RELEASE = PKG / "release"
FAMILY = "Zephrism"
STYLE = "Regular"
PS_NAME = "Zephrism-Regular"


def build_otf(gs: dict) -> TTFont:
    glyphs: list[dict] = gs["glyphs"]
    upm = gs["upm"]
    asc, desc = gs["ascender"], gs["descender"]
    order = [".notdef"] + [g["name"] for g in glyphs]
    cmap = {g["cp"]: g["name"] for g in glyphs}

    fb = FontBuilder(upm, isTTF=False)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap(cmap)

    charstrings = {}
    empty = T2CharStringPen(0, None).getCharString()
    charstrings[".notdef"] = empty
    metrics = {".notdef": (upm, 0)}
    for g in glyphs:
        pen = T2CharStringPen(g["advance"], None)
        for contour in g["contours"]:
            pen.moveTo(tuple(contour[0]))
            for pt in contour[1:]:
                pen.lineTo(tuple(pt))
            pen.closePath()
        charstrings[g["name"]] = pen.getCharString()
        lsb = min((pt[0] for c in g["contours"] for pt in c), default=0)
        metrics[g["name"]] = (g["advance"], lsb)

    fb.setupCFF(PS_NAME, {"FullName": f"{FAMILY} {STYLE}", "FamilyName": FAMILY, "Weight": STYLE}, charstrings, {})
    fb.setupHorizontalHeader(ascent=asc, descent=desc)
    fb.setupHorizontalMetrics(metrics)
    fb.setupNameTable({
        "familyName": FAMILY, "styleName": STYLE,
        "uniqueFontIdentifier": f"{FAMILY} {STYLE} 1.0",
        "fullName": f"{FAMILY} {STYLE}", "version": "Version 1.0",
        "psName": PS_NAME,
    })
    fb.setupOS2(sTypoAscender=asc, sTypoDescender=desc, usWinAscent=asc, usWinDescent=-desc)
    fb.setupPost()

    addOpenTypeFeaturesFromString(fb.font, build_features(gs))

    return fb.font


def build_features(gs: dict) -> str:
    glyphs = gs["glyphs"]
    asc = gs["ascender"]
    bases = [g["name"] for g in glyphs if g["cls"] == "base"]
    classes: dict[str, list[str]] = {"top": [], "bottom": [], "left": [], "right": []}
    for g in glyphs:
        if g["cls"] == "mark":
            classes[g["mclass"]].append(g["name"])

    lines = ["# 生成於 build_font.py — 請勿手改", "languagesystem DFLT dflt;", ""]
    anchor = f"<anchor 0 {asc}>"
    for cls, names in classes.items():
        lines.append(f"markClass [{' '.join(names)}] {anchor} @{cls.upper()};")
    lines.append("")
    lines.append("feature mark {")
    for b in bases:
        lines.append(f"  pos base {b} {anchor} mark @TOP {anchor} mark @BOTTOM {anchor} mark @LEFT {anchor} mark @RIGHT;")
    lines.append("} mark;")
    lines.append("")
    lines.append("feature ccmp {")
    lines.append("  lookup ZGR_COMBO {")
    for rule in gs["ccmp"]:
        lines.append("    sub " + " ".join(rule["seq"]) + " by " + rule["by"] + ";")
    lines.append("  } ZGR_COMBO;")
    lines.append("} ccmp;")
    return "\n".join(lines) + "\n"


def write_csv(gs: dict, path: Path) -> None:
    with path.open("w", newline="", encoding="utf-8-sig") as fp:
        w = csv.writer(fp)
        w.writerow(["碼位", "字元", "glyph 名稱", "類別", "識別字", "說明"])
        for m in gs["meta"]:
            w.writerow([f"U+{m['cp']:04X}", chr(m["cp"]), m["name"], m["kind"], m["id"], m["zh"]])


TESTPAGE = """<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Zephrism 字型測試頁</title>
<style>
:root { color-scheme: dark; }
body { margin: 0; padding: 24px; background: #0F1420; color: #ECE8DF;
       font-family: "Microsoft JhengHei", sans-serif; }
@font-face { font-family: "Zephrism"; src: url(data:font/woff2;base64,{b64}) format("woff2"); }
h1 { font-size: 20px; } h2 { font-size: 16px; color: #8E98AC; margin-top: 28px; }
.zep { font-family: "Zephrism"; font-size: 64px; line-height: 1.15; }
.grid { display: flex; flex-wrap: wrap; gap: 6px; }
.cell { width: 76px; text-align: center; background: #171E2E; border-radius: 6px; padding: 6px 2px;
        cursor: pointer; }
.cell .zep { font-size: 44px; }
.cell small { color: #8E98AC; font-size: 10px; display: block; }
textarea { width: 100%; min-height: 120px; background: #171E2E; color: #ECE8DF;
           border: 1px solid #2A3550; border-radius: 8px; padding: 12px; font-size: 16px; }
.out { background: #171E2E; border: 1px solid #2A3550; border-radius: 8px; padding: 16px; margin-top: 8px; }
.hint { color: #8E98AC; font-size: 12px; }
</style>
</head>
<body>
<h1>Zephrism 字型測試頁（PUA：U+E000–U+E2C0）</h1>
<p class="hint">點任何字形會把該碼位附加到下方輸入框；輸入框可自由編輯 PUA 序列（字根 → 詞性 → 文法 → 時態 → 質地）。單色呈現；顏色屬 SVG 版面，字型一律單色。</p>
<h2>組字輸入</h2>
<textarea id="zn" spellcheck="false"></textarea>
<div class="out"><div class="zep" id="out"></div></div>
<h2>字根（180）</h2><div class="grid" id="roots"></div>
<h2>複合詞（10）</h2><div class="grid" id="compounds"></div>
<h2>詞性（5）</h2><div class="grid" id="pos"></div>
<h2>文法單形（12）</h2><div class="grid" id="grammar"></div>
<h2>時態柱（12）</h2><div class="grid" id="tense"></div>
<h2>質地（243 全組合）</h2><div class="grid" id="effort"></div>
<p class="hint">限制：OpenType 直排只有由上往下，沒有由下往上。字型只負責「單字＝字根＋記號」的組合；行（由下往上）與左右軌道請用編輯器或 CLI 的 SVG 輸出。</p>
<script>
const DATA = {data};
const ta = document.getElementById('zn'), out = document.getElementById('out');
const sync = () => { out.textContent = ta.value; };
ta.addEventListener('input', sync);
function grid(id, items) {
  const el = document.getElementById(id);
  for (const it of items) {
    const d = document.createElement('div');
    d.className = 'cell';
    d.innerHTML = '<div class="zep">' + String.fromCodePoint(it.cp) + '</div><small>' + it.zh + '</small>';
    d.title = it.name + ' U+' + it.cp.toString(16).toUpperCase();
    d.onclick = () => { ta.value += String.fromCodePoint(it.cp); sync(); };
    el.appendChild(d);
  }
}
grid('roots', DATA.roots); grid('compounds', DATA.compounds); grid('pos', DATA.pos);
grid('grammar', DATA.grammar); grid('tense', DATA.tense); grid('effort', DATA.effort);
ta.value = DATA.sample; sync();
</script>
</body>
</html>
"""


def write_testpage(gs: dict, woff2: Path, path: Path) -> None:
    by_kind: dict[str, list[dict]] = {}
    for m in gs["meta"]:
        by_kind.setdefault(m["kind"], []).append({"cp": m["cp"], "zh": m["zh"], "name": m["name"]})
    sample = "".join(
        chr(m["cp"]) for m in gs["meta"]
        if m["name"] in ("zr.B01", "zp.verb", "zg.subj_pl", "zt.past_m", "ze.110--")
    )
    data = json.dumps({
        "roots": by_kind.get("root", []),
        "compounds": by_kind.get("compound", []),
        "pos": by_kind.get("pos", []),
        "grammar": by_kind.get("grammar", []),
        "tense": by_kind.get("tense", []),
        "effort": by_kind.get("effort", []),
        "sample": sample,
    }, ensure_ascii=False)
    b64 = base64.b64encode(woff2.read_bytes()).decode("ascii")
    path.write_text(TESTPAGE.replace("{b64}", b64).replace("{data}", data), encoding="utf-8")


def main() -> int:
    gs = json.loads(BUILD.read_text(encoding="utf-8"))
    RELEASE.mkdir(exist_ok=True)

    font = build_otf(gs)
    otf = RELEASE / f"{PS_NAME}.otf"
    font.save(str(otf))
    print(f"OTF  {otf}  {otf.stat().st_size:,} bytes  字形 {len(gs['glyphs']) + 1}")

    w2 = TTFont(str(otf))
    w2.flavor = "woff2"
    woff2 = RELEASE / f"{PS_NAME}.woff2"
    w2.save(str(woff2))
    print(f"WOFF2 {woff2}  {woff2.stat().st_size:,} bytes")

    csv_path = RELEASE / "zephrism-pua.csv"
    write_csv(gs, csv_path)
    print(f"CSV  {csv_path}  {len(gs['meta'])} 列")

    write_testpage(gs, woff2, RELEASE / "index.html")
    print(f"測試頁 {RELEASE / 'index.html'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
