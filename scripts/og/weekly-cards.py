#!/usr/bin/env python3
"""
Our Call cards, one set per issue plus a default.

    python3 scripts/og/weekly-cards.py            # only issues missing cards
    python3 scripts/og/weekly-cards.py --force    # redo all

Reads src/content/weekly/*.md (frontmatter only), writes to public/images/weekly/:
  <slug>.png          1200x630, the share and Discover card (og:image)
  <slug>-social.png   1080x1350, 4:5 for Instagram and Threads: the issue's calls
  default.png         1200x630, the hub and /weekly/calls card

Committed on purpose: the type needs real font files, which the Vercel build
does not have. Pages fall back to default.png until an issue has its card, so
the weekly draft task runs this before it opens the PR.

Identity is the Long Press social look: ink #131218, lime #CDE063, the lime-tile
ring-and-dot mark, a three-band stripe along the top in lime, teal and yellow,
and @longpressnews with a lime block cursor. Type is Archivo from the shipped
TTFs, like the other cards.
"""
import re
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "src/content/weekly"
OUT = ROOT / "public/images/weekly"
FONTS = Path(__file__).resolve().parent / "fonts"

INK, LIME, TEAL, YELLOW = (19, 18, 24), (205, 224, 99), (25, 195, 174), (245, 192, 74)
CREAM, MUTED, RULE = (245, 240, 225), (176, 172, 160), (60, 58, 68)
LABEL = {"buy": "BUY", "wait": "WAIT", "skip": "SKIP", "do": "DO IT"}

# Our Call pillar sentence, verbatim from src/lib/weekly.ts.
LINE = "One issue a week: what happened in tech, and what to do about it. Every story ends in a call: buy, wait, skip or do it."


def font(name, size):
    return ImageFont.truetype(str(FONTS / f"Archivo-{name}.ttf"), size)


def unq(s):
    return s.replace('\\"', '"').strip()


def field(text, name):
    m = re.search(rf'^{name}:\s*(?:"((?:[^"\\]|\\.)*)"|(.+?))\s*$', text, re.M)
    if not m:
        return ""
    return unq(m.group(1) if m.group(1) is not None else m.group(2))


def parse(text):
    fm = text.split("---")[1]
    body = fm.split("\nignore:")[0].split("\nitems:")[-1]
    items = []
    for block in re.split(r"^  - region:", body, flags=re.M)[1:]:
        call = re.search(r"^    call:\s*(\w+)", block, re.M)
        head = re.search(r'^    heading:\s*"((?:[^"\\]|\\.)*)"', block, re.M)
        fig = re.search(r'^    figure:\s*\{\s*big:\s*"((?:[^"\\]|\\.)*)"', block, re.M)
        if call and head:
            items.append({"call": call.group(1), "heading": unq(head.group(1)), "big": unq(fig.group(1)) if fig else ""})
    return {
        "slug": field(fm, "slug"),
        "issue": int(field(fm, "issue") or 0),
        "title": field(fm, "title"),
        "week": field(fm, "weekLabel"),
        "items": items,
    }


def wrap(draw, text, fnt, width):
    lines, cur = [], ""
    for word in text.split():
        trial = f"{cur} {word}".strip()
        if draw.textlength(trial, font=fnt) <= width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def tracked(draw, xy, text, fnt, fill, tracking=3):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=fnt, fill=fill)
        x += draw.textlength(ch, font=fnt) + tracking
    return x


def stripe(d, w):
    third = w // 3
    d.rectangle([0, 0, third, 12], fill=LIME)
    d.rectangle([third, 0, 2 * third, 12], fill=TEAL)
    d.rectangle([2 * third, 0, w, 12], fill=YELLOW)


def mark(d, x, y, s):
    """Lime tile with an ink ring and dot."""
    d.rounded_rectangle([x, y, x + s, y + s], radius=int(s * 0.24), fill=LIME)
    cx, cy, r = x + s / 2, y + s / 2, s * 0.27
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=INK, width=max(3, int(s * 0.09)))
    q = s * 0.09
    d.ellipse([cx - q, cy - q, cx + q, cy + q], fill=INK)


def handle(d, right, y, size=28):
    f = font("Medium", size)
    text = "@longpressnews"
    block = int(size * 0.55)
    w = d.textlength(text, font=f)
    x = right - w - block - 8
    d.text((x, y), text, font=f, fill=CREAM)
    d.rectangle([x + w + 8, y + 4, x + w + 8 + block, y + size + 2], fill=LIME)


def dashed_box(d, box, fill, width=3, dash=10):
    x0, y0, x1, y1 = box
    x = x0
    while x < x1:
        d.line([(x, y0), (min(x + dash, x1), y0)], fill=fill, width=width)
        d.line([(x, y1), (min(x + dash, x1), y1)], fill=fill, width=width)
        x += dash * 2
    y = y0
    while y < y1:
        d.line([(x0, y), (x0, min(y + dash, y1))], fill=fill, width=width)
        d.line([(x1, y), (x1, min(y + dash, y1))], fill=fill, width=width)
        y += dash * 2


def pill(d, x, y, call, size=26):
    f = font("ExtraBold", size)
    label = LABEL[call]
    tw = sum(d.textlength(c, font=f) + 2 for c in label)
    pad = int(size * 0.7)
    w, h = int(tw + pad * 2), int(size * 1.9)
    box = [x, y, x + w, y + h]
    if call == "do":
        d.rounded_rectangle(box, radius=h // 2, fill=LIME)
        ink = INK
    elif call == "buy":
        d.rounded_rectangle(box, radius=h // 2, fill=CREAM)
        ink = INK
    elif call == "wait":
        dashed_box(d, box, CREAM)
        ink = CREAM
    else:
        d.rounded_rectangle(box, radius=h // 2, outline=CREAM, width=3)
        ink = CREAM
    tracked(d, (x + pad, y + int(size * 0.38)), label, f, ink, 2)
    return w


def header(d, w, issue, week, size=30):
    stripe(d, w)
    mark(d, 64, 52, 56)
    tracked(d, (136, 64), "OUR CALL", font("ExtraBold", size), LIME, 5)
    if issue:
        f = font("Medium", 24)
        t = f"ISSUE {issue:02d}  ·  {week.upper()}"
        d.text((w - 64 - d.textlength(t, font=f), 68), t, font=f, fill=MUTED)


def share_card(data, out):
    W, H, M = 1200, 630, 64
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)
    header(d, W, data["issue"], data["week"])
    top, bottom = 150, H - 190
    maxw = W - 2 * M
    for size in range(84, 43, -4):
        hf = font("ExtraBold", size)
        lines = wrap(d, data["title"], hf, maxw)
        lh = int(size * 1.1)
        if len(lines) <= 3 and len(lines) * lh <= bottom - top:
            break
    y = top
    for line in lines:
        d.text((M, y), line, font=hf, fill=CREAM)
        y += lh
    px = M
    for it in data["items"][:5]:
        px += pill(d, px, H - 150, it["call"]) + 14
    d.rectangle([M, H - 78, W - M, H - 75], fill=RULE)
    d.text((M, H - 60), "longpress.news/weekly", font=font("Medium", 26), fill=MUTED)
    handle(d, W - M, H - 62, 26)
    img.save(out)


def social_card(data, out):
    W, H, M = 1080, 1350, 72
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)
    header(d, W, data["issue"], data["week"])
    d.text((M, 170), "This week's calls", font=font("ExtraBold", 64), fill=CREAM)
    items = data["items"][:5]
    top, bottom = 290, H - 150
    row = (bottom - top) // max(1, len(items))
    for i, it in enumerate(items):
        y = top + i * row
        d.rectangle([M, y, W - M, y + 2], fill=RULE)
        pill(d, M, y + 28, it["call"], 28)
        if it["big"]:
            f = font("ExtraBold", 56)
            d.text((W - M - d.textlength(it["big"], font=f), y + 16), it["big"], font=f, fill=LIME)
        hf = font("Medium", 36)
        ty = y + 112
        for line in wrap(d, it["heading"], hf, W - 2 * M)[:2]:
            d.text((M, ty), line, font=hf, fill=CREAM)
            ty += 46
    d.text((M, H - 100), "Full issue: longpress.news/weekly", font=font("Medium", 30), fill=MUTED)
    handle(d, W - M, H - 100, 30)
    img.save(out)


def default_card(out):
    W, H, M = 1200, 630, 64
    img = Image.new("RGB", (W, H), INK)
    d = ImageDraw.Draw(img)
    header(d, W, 0, "")
    d.text((M, 190), "Our Call", font=font("ExtraBold", 96), fill=CREAM)
    sf = font("Medium", 38)
    y = 320
    for line in wrap(d, LINE, sf, W - 2 * M)[:4]:
        d.text((M, y), line, font=sf, fill=MUTED)
        y += 52
    px = M
    for c in ("buy", "wait", "skip", "do"):
        px += pill(d, px, H - 150, c) + 14
    d.rectangle([M, H - 78, W - M, H - 75], fill=RULE)
    d.text((M, H - 60), "longpress.news/weekly", font=font("Medium", 26), fill=MUTED)
    handle(d, W - M, H - 62, 26)
    img.save(out)


def main():
    force = "--force" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    made = 0
    default = OUT / "default.png"
    if force or not default.exists():
        default_card(default)
        made += 1
        print("  card", default.relative_to(ROOT))
    for md in sorted(SRC.glob("*.md")):
        data = parse(md.read_text(encoding="utf-8"))
        if not data["slug"] or not data["items"]:
            continue
        share, social = OUT / f"{data['slug']}.png", OUT / f"{data['slug']}-social.png"
        if force or not share.exists():
            share_card(data, share)
            made += 1
            print("  card", share.relative_to(ROOT))
        if force or not social.exists():
            social_card(data, social)
            made += 1
            print("  card", social.relative_to(ROOT))
    print(f"weekly cards: {made} made")


if __name__ == "__main__":
    main()
