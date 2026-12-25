"""Make the public version of the CV: no phone number, no references section.

Usage: python scripts/web-cv.py <original.pdf>      (needs: pip install pymupdf, Carlito font)

The original has contact details of Yiğit and of his references. Keep it out of this public repo.
"""
import re
import sys
from pathlib import Path

import pymupdf

OUT = Path(__file__).parent.parent / "public/cv/Yigit-Ozdemir-CV-TR.pdf"
CARLITO = "/usr/share/fonts/truetype/crosextra/Carlito-Regular.ttf"
PHONE = re.compile(r"\+?\s?90[\s\d()-]{9,}|\b0?5\d{2}[\s-]?\d{3}[\s-]?\d{2}[\s-]?\d{2}\b")

doc = pymupdf.open(sys.argv[1])

# 1. Contact line in the header: redact it whole, write it back without the phone number.
page = doc[0]
line = next(
    l
    for b in page.get_text("dict")["blocks"]
    for l in b.get("lines", [])
    if PHONE.search("".join(s["text"] for s in l["spans"]))
)
text = "".join(s["text"] for s in line["spans"])
public = " | ".join(p.strip() for p in text.split("|") if not PHONE.search(p))
span = line["spans"][0]
page.add_redact_annot(pymupdf.Rect(line["bbox"]) + (0, 1, 0, -1))
page.apply_redactions()
page.insert_text(span["origin"], public, fontsize=span["size"], fontfile=CARLITO, fontname="Carlito", color=pymupdf.sRGB_to_pdf(span["color"]))

# 2. References: remove from the heading to the end of the page.
for page in doc:
    for hit in page.search_for("REFERANSLAR"):
        page.add_redact_annot(pymupdf.Rect(0, hit.y0 - 2, page.rect.width, page.rect.height))
        page.apply_redactions(graphics=pymupdf.PDF_REDACT_LINE_ART_REMOVE_IF_TOUCHED)

doc.set_metadata({"title": doc.metadata["title"], "author": doc.metadata["author"]})
OUT.parent.mkdir(parents=True, exist_ok=True)
doc.subset_fonts()
doc.save(OUT, garbage=4, deflate=True)

left = "".join(p.get_text() for p in pymupdf.open(OUT))
if PHONE.search(left) or "REFERANS" in left or left.count("@") != 1:
    OUT.unlink()
    sys.exit("Personal contact details are still in the output; file removed.")
print(OUT)
