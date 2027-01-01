"""Makes templates/src/styles/poppins-digits/: Poppins' ten digits, each as wide
as its 0, for .tabular-nums (templates/src/styles/_crew-digits.scss). Poppins
has no equal-width digits of its own. The shapes don't change, only the space
on each side of them.

    pip install fonttools brotli
    python scripts/poppins-digits.py <folder with Poppins-Regular.ttf,
        Poppins-SemiBold.ttf, Poppins-Bold.ttf and OFL.txt>

The fonts: https://github.com/google/fonts/tree/main/ofl/poppins (SIL Open Font
License, which allows a changed copy under the same licence; no reserved name).
"""

import shutil
import sys
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

WEIGHTS = {400: "Poppins-Regular", 600: "Poppins-SemiBold", 700: "Poppins-Bold"}
FAMILY = "Poppins Digits"

source = Path(sys.argv[1])
out = Path(__file__).parent.parent / "templates/src/styles/poppins-digits"
out.mkdir(parents=True, exist_ok=True)

for weight, file in WEIGHTS.items():
    font = TTFont(source / f"{file}.ttf", recalcTimestamp=False)

    # The family's height and baseline stay, so a line's height doesn't change.
    options = Options(layout_features=[], name_IDs=[0, 1, 2, 3, 4, 5, 6, 13, 14])
    options.drop_tables += ["DSIG", "GDEF", "GPOS", "GSUB"]
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=range(ord("0"), ord("9") + 1))
    subsetter.subset(font)

    glyphs, widths, names = font["glyf"], font["hmtx"], font.getBestCmap()
    width = widths[names[ord("0")]][0]
    for name in names.values():
        old, left = widths[name]
        shift = round((width - old) / 2)
        glyph = glyphs[name]
        glyph.coordinates.translate((shift, 0))
        glyph.recalcBounds(glyphs)
        widths[name] = (width, left + shift)

    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6):
            text = record.toUnicode().replace("Poppins", FAMILY)
            record.string = text.replace(" ", "") if record.nameID == 6 else text

    font.flavor = "woff2"
    font.save(out / f"{weight}.woff2")
    print(f"{weight}: every digit {width} wide")

shutil.copyfile(source / "OFL.txt", out / "OFL.txt")
