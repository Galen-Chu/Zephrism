# SPDX-License-Identifier: MIT
"""驗收檢查：重開 release/ 的字型，驗證結構與 OpenType 特性。全部通過回傳 0。"""
import json
import sys
from pathlib import Path

from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
RELEASE = HERE.parent / "release"
GS = json.loads((HERE.parent / "build" / "glyphs.json").read_text(encoding="utf-8"))
N = len(GS["glyphs"])

problems: list[str] = []


def check(cond: bool, msg: str) -> None:
    if not cond:
        problems.append(msg)


def verify(path: Path) -> TTFont:
    font = TTFont(str(path))
    check(font["head"].unitsPerEm == 1000, f"{path.name}: unitsPerEm 應為 1000")
    check(len(font.getGlyphOrder()) == N + 1, f"{path.name}: 字形數應為 {N + 1}（含 .notdef），實為 {len(font.getGlyphOrder())}")
    cmap = font.getBestCmap()
    check(len(cmap) == N, f"{path.name}: cmap 應涵蓋 {N} 碼位，實為 {len(cmap)}")
    for cp, name in ((g["cp"], g["name"]) for g in GS["glyphs"]):
        check(cmap.get(cp) == name, f"{path.name}: U+{cp:04X} 應對應 {name}，實為 {cmap.get(cp)}")
    for cp in cmap:
        check(0xE000 <= cp <= 0xF8FF, f"{path.name}: 碼位 U+{cp:04X} 超出私用區")
    return font


font = verify(RELEASE / "Zephrism-Regular.otf")

# GDEF：記號應標為 mark（class 3）
gdef = font["GDEF"].table.GlyphClassDef.classDefs
for g in GS["glyphs"]:
    expect = 3 if g["cls"] == "mark" else 1
    check(gdef.get(g["name"]) == expect, f"GDEF：{g['name']} 應為 class {expect}，實為 {gdef.get(g['name'])}")

# GPOS mark-to-base：LookupType 4，錨點在 (0, 875)
gpos = font["GPOS"].table
lookups = gpos.LookupList.Lookup
m2b = [lk for lk in lookups if lk.LookupType == 4]
check(len(m2b) >= 1, "GPOS 缺少 mark-to-base（LookupType 4）")
asc = GS["ascender"]
marks_seen = {g["name"]: 0 for g in GS["glyphs"] if g["cls"] == "mark"}
bases_seen = 0
# 結構走訪（MarkBasePos）：基底錨點與記號錨點都應為 (0, asc)
for lk in m2b:
    for st in lk.SubTable:
        bases_seen += len(st.BaseArray.BaseRecord)
        for rec in st.BaseArray.BaseRecord:
            for a in rec.BaseAnchor:
                if a is not None:
                    check((a.XCoordinate, a.YCoordinate) == (0, asc), f"基底錨點應為 (0,{asc})，實為 ({a.XCoordinate},{a.YCoordinate})")
        for gi, gname in enumerate(st.MarkCoverage.glyphs):
            a = st.MarkArray.MarkRecord[gi].MarkAnchor
            check((a.XCoordinate, a.YCoordinate) == (0, asc), f"記號 {gname} 錨點應為 (0,{asc})，實為 ({a.XCoordinate},{a.YCoordinate})")
            marks_seen[gname] = marks_seen.get(gname, 0) + 1
check(bases_seen >= 190, f"mark-to-base 基底數應 ≥190（字根+複合），實為 {bases_seen}")
for name, cnt in marks_seen.items():
    check(cnt >= 1, f"記號 {name} 未出現在任何 mark-to-base 子表")

# GSUB ccmp：組合取代規則數
gsub = font["GSUB"].table
ligs = [lk for lk in gsub.LookupList.Lookup if lk.LookupType == 4]
total_rules = 0
for lk in ligs:
    for st in lk.SubTable:
        for ligset in st.ligatures.values():
            total_rules += len(ligset)
check(total_rules == len(GS["ccmp"]), f"ccmp 連字規則應為 {len(GS['ccmp'])}，實為 {total_rules}")

# hmtx：記號零寬、基底 1000
hmtx = font["hmtx"].metrics
for g in GS["glyphs"]:
    adv = hmtx[g["name"]][0]
    expect = 0 if g["cls"] == "mark" else 1000
    check(adv == expect, f"hmtx：{g['name']} advance 應為 {expect}，實為 {adv}")

# WOFF2 可解壓回相同 cmap
woff2 = TTFont(str(RELEASE / "Zephrism-Regular.woff2"))
check(woff2.flavor == "woff2", "WOFF2 flavor 標記錯誤")
check(woff2.getBestCmap() == font.getBestCmap(), "WOFF2 與 OTF 的 cmap 不一致")

# 選字塑形驗證（若有 uharfbuzz）
try:
    import uharfbuzz as hb
    blob = hb.Blob.from_file_path(str(RELEASE / "Zephrism-Regular.otf"))
    face = hb.Face(blob)
    hbfont = hb.Font(face)
    names = {g["name"]: g["cp"] for g in GS["glyphs"]}
    seq = ["zr.B01", "zp.verb", "zg.subj", "zg.pl", "zt.past_m", "ze.110--"]
    text = "".join(chr(names[n]) for n in seq)
    buf = hb.Buffer()
    buf.add_str(text)
    buf.guess_segment_properties()
    hb.shape(hbfont, buf, {"kern": False, "liga": False})
    glyph_names = [hbfont.glyph_to_string(gi.codepoint) for gi in buf.glyph_infos]
    check(glyph_names[0] == "zr.B01", f"塑形首字形應為 zr.B01，實為 {glyph_names[0]}")
    check("zg.subj_pl" in glyph_names, f"ccmp 應把 zg.subj+zg.pl 換成 zg.subj_pl，實為 {glyph_names}")
    pos = buf.glyph_positions
    # 零寬記號的渲染位置＝筆位置＋位移，應貼回基底原點（x=0, y 不變）
    cursor = 0
    for gi, gp in zip(buf.glyph_infos, pos):
        name = hbfont.glyph_to_string(gi.codepoint)
        if name.startswith(("zp.", "zg.", "zt.", "ze.")):
            check(cursor + gp.x_offset == 0 and gp.y_offset == 0,
                  f"{name} 貼合後應落在基底原點，實為 ({cursor + gp.x_offset},{gp.y_offset})")
        cursor += gp.x_advance
    check(cursor == 1000, f"整個組字序列總推進應為 1000，實為 {cursor}")
    print("uharfbuzz 塑形驗證：", " ".join(glyph_names))
except ImportError:
    print("（未安裝 uharfbuzz，略過塑形驗證）")

if problems:
    print(f"驗證失敗，共 {len(problems)} 項：")
    for p in problems[:20]:
        print("  -", p)
    sys.exit(1)
print(f"驗證通過：{N} 字形、{total_rules} 條 ccmp 規則、{bases_seen} 個 mark-to-base 基底、錨點全為 (0,{asc})。")
