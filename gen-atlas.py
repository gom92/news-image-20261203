#!/usr/bin/env python3
"""Render every text strip of the 3 December 2026 news poster into one packed
grayscale-alpha atlas (atlas.json) that main.ts stamps onto the poster.

All copy is real news from 3 December 2026, verified against AFP / Reuters /
BBC / Al Jazeera reporting the same day. Run: python3 gen-atlas.py
Writes atlas.json next to this script: {width, height, data, strips}.
`data` is base64(gzip(raw alpha bytes, row-major, 0=transparent, 255=opaque)).
`strips` maps an id to its rectangle inside the atlas.
"""
import base64
import gzip
import json
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
BOLD = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
REG = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def wrap(draw, text, fnt, max_w):
    """Greedy word wrap to max_w pixels; returns list of lines."""
    words = text.split()
    lines, cur = [], ""
    for w in words:
        trial = (cur + " " + w).strip()
        if draw.textlength(trial, font=fnt) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines


# (id, font, size, max_width_px, line_spacing_px, text)
STRIPS = [
    ("hdr-date", BOLD, 76, 980, 0, "3 DECEMBER 2026"),
    ("hdr-sub", BOLD, 27, 980, 0, "THURSDAY  ·  THE WORLD IN ONE DAY"),
    ("k1", BOLD, 20, 380, 0, "UKRAINE  ·  WAR"),
    ("k2", BOLD, 20, 380, 0, "NATO  ·  EUROPE"),
    ("k3", BOLD, 20, 380, 0, "CHINA  ·  NORTH KOREA"),
    ("k4", BOLD, 20, 380, 0, "SPACE  ·  UNITED STATES"),
    ("k5", BOLD, 20, 380, 0, "TECHNOLOGY  ·  UNITED STATES"),
    ("k6", BOLD, 20, 380, 0, "ISRAEL  ·  WEST BANK"),
    ("h1", BOLD, 30, 458, 8, "Russian strikes kill 24; Kyiv embassy hit"),
    ("h2", BOLD, 30, 458, 8, "Allies split over downing Russian missiles"),
    ("h3", BOLD, 30, 458, 8, "Xi meets Kim in Beijing; vow to deepen ties"),
    ("h4", BOLD, 30, 458, 8, "Pentagon: China tested a space weapon"),
    ("h5", BOLD, 30, 458, 8, "Nvidia chief grilled over AI chips in China"),
    ("h6", BOLD, 30, 458, 8, "Israel razes six settler outposts"),
    ("s1", REG, 21, 458, 6, "Missiles and drones hit Kyiv and Kharkiv; 10 dead near the capital. Berlin condemns the strike."),
    ("s2", REG, 21, 458, 6, "Poland urges NATO to intercept missiles threatening allied land. Rubio warns the war could spread."),
    ("s3", REG, 21, 458, 6, "China offers North Korea its \u201csteadfast support\u201d as the leaders agree closer cooperation."),
    ("s4", REG, 21, 458, 6, "US says China carried out a space-weapons test in late October; Trump says the US is \u201clooking at\u201d it."),
    ("s5", REG, 21, 458, 6, "CEO Jensen Huang faces Congress as lawmakers probe how the firm\u2019s AI chips reached China."),
    ("s6", REG, 21, 458, 6, "Troops demolish outposts linked to attacks on Palestinians, in a large-scale West Bank operation."),
    ("footer", REG, 18, 980, 0, "Sources: AFP  ·  Reuters  ·  BBC  ·  Al Jazeera"),
]

# First pass: measure every strip.
probe = Image.new("L", (10, 10))
pdraw = ImageDraw.Draw(probe)
measured = []
for sid, path, size, max_w, spacing, text in STRIPS:
    fnt = font(path, size)
    lines = wrap(pdraw, text, fnt, max_w)
    widths = [pdraw.textlength(line, font=fnt) for line in lines]
    w = max(1, int(max(widths)) + 2)
    ascent, descent = fnt.getmetrics()
    h = len(lines) * (ascent + descent + spacing) - spacing
    measured.append((sid, fnt, lines, w, h, ascent, descent, spacing))

ATLAS_W = max(m[3] for m in measured) + 4
ATLAS_H = sum(m[4] for m in measured) + 4 * len(measured)
atlas = Image.new("L", (ATLAS_W, ATLAS_H), 0)
adraw = ImageDraw.Draw(atlas)
strips = {}
y = 0
for sid, fnt, lines, w, h, ascent, descent, spacing in measured:
    line_h = ascent + descent + spacing
    for i, line in enumerate(lines):
        adraw.text((2, y + i * line_h), line, font=fnt, fill=255)
    strips[sid] = {"x": 0, "y": y, "w": w, "h": h}
    y += h + 4

raw = atlas.tobytes()
blob = base64.b64encode(gzip.compress(raw, compresslevel=9)).decode("ascii")
doc = {"width": ATLAS_W, "height": ATLAS_H, "data": blob, "strips": strips}
with open(os.path.join(HERE, "atlas.json"), "w") as f:
    json.dump(doc, f)
print(f"atlas {ATLAS_W}x{ATLAS_H}, raw {len(raw)} bytes, gz+b64 {len(blob)} chars")
for sid, r in strips.items():
    print(f"  {sid}: {r['w']}x{r['h']} @ ({r['x']},{r['y']})")
atlas.save(os.path.join(HERE, "atlas-preview.png"))
print("preview saved as atlas-preview.png")
