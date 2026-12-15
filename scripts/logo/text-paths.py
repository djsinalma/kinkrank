# Turns the logo words into SVG paths (no font needed at runtime). Output: JSON for scripts/logo.mjs.
#   pip install fonttools brotli && python3 scripts/logo/text-paths.py > scripts/logo/text-paths.json
# Font: Audiowide (SIL Open Font License), the shared display font of the Sin Alma games (public/fonts).
import json, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen
HERE = os.path.dirname(__file__)
FONT = os.path.join(HERE, "..", "..", "public", "fonts", "sa-audiowide.woff2")

def text_path(text, size, spacing=0):
    f = TTFont(FONT); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    s = size / upm; x = 0; d = []
    bp = BoundsPen(gs)
    for ch in text:
        g = cmap.get(ord(ch))
        if g is None: continue
        pen = SVGPathPen(gs); tp = TransformPen(pen, (s, 0, 0, -s, x, 0)); gs[g].draw(tp)
        gs[g].draw(TransformPen(bp, (s, 0, 0, -s, x, 0)))
        d.append(pen.getCommands()); x += gs[g].width * s + spacing
    return {"d": " ".join(d), "bounds": bp.bounds, "advance": x - spacing}

print(json.dumps({
    "kink": text_path("KINK", 150, 6),
    "rank": text_path("RANK", 92, 10),
    "pct": text_path("%", 92),
}))
