"""Cuts Zen Kaku Gothic New down to the Japanese that Nokori shows.

    python japanese.py ZenKakuGothicNew-Bold.ttf

Needs fontTools and brotli. Takes all hiragana and katakana, the characters in
kanji.txt and every Japanese character in messages/*.json. Writes
public/fonts/zen-kaku.woff2 and characters.json (read by the unit tests).
"""
import glob, json, os, sys
from fontTools import subset

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.dirname(os.path.dirname(HERE))
read = lambda path: open(path, encoding="utf8").read()

chars = set(range(0x3041, 0x3094)) | set(range(0x30A1, 0x30FD)) | set(range(0x30, 0x3A))
chars |= {ord(c) for c in "、。「」・！？：ー（）" if c.strip()}
for text in [read(os.path.join(HERE, "kanji.txt")), *map(read, glob.glob(os.path.join(WEB, "messages", "*.json")))]:
    chars |= {ord(c) for c in text if ord(c) >= 0x3000}

options = subset.Options()
options.flavor = "woff2"
options.layout_features = ["kern", "palt", "vert"]
font = subset.load_font(sys.argv[1], options)
missing = chars - set(font.getBestCmap())
if missing:
    sys.exit("Not in the font: " + "".join(map(chr, sorted(missing))))
cutter = subset.Subsetter(options)
cutter.populate(unicodes=chars)
cutter.subset(font)
out = os.path.join(WEB, "public", "fonts", "zen-kaku.woff2")
subset.save_font(font, out, options)
with open(os.path.join(HERE, "characters.json"), "w", encoding="utf8") as f:
    json.dump({"zen-kaku": "".join(map(chr, sorted(chars)))}, f, ensure_ascii=False)
    f.write("\n")
print(out, os.path.getsize(out) // 1024, "KB", len(chars), "characters")
