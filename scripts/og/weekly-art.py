#!/usr/bin/env python3
"""Story pictures for Our Call, one square picture per story (Gemini image model).

    python3 scripts/og/weekly-art.py <slug> [--force]

Reads scripts/og/weekly-subjects.json:
    { "<slug>": [ {"treatment": "cutout|misprint|flash", "subject": "...", "colours": "..."}, ... ] }
one entry per story, in story order. Writes public/images/weekly/<slug>-art-N.webp
(1024 wide) and -art-N-640w.webp. Then add image and imageAlt to each story's
frontmatter. Skips files that exist.

House style is the Daily Five's (hand-worked print look from real objects, no
lettering, no logos, no faces, lime on exactly one element). The text below is
copied from scripts/social/make_card.py in the builtbyswami repo; if that changes,
change it here.

Costs money: one image call per picture, key from ~/Builtbyswami-website/.env or
GEMINI_API_KEY. Counts against the same daily cap as the Daily Five
(~/.lp_gemini_budget, LP_GEMINI_DAILY_CALLS, default 8). Stops on the first 429.
"""
import base64, datetime, json, os, sys, urllib.request
from io import BytesIO
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public/images/weekly"
SUBJECTS = Path(__file__).resolve().parent / "weekly-subjects.json"
MODEL = os.environ.get("LP_GEMINI_MODEL", "gemini-nano-banana-2.1")
BUDGET = int(os.environ.get("LP_GEMINI_DAILY_CALLS", "8"))

HOUSE = """You are making editorial art for a technology publication. It must look
like the work of a magazine art director who photographed real objects and then
worked on the print by hand. It must not look like digital vector art or a 3D render.

Photographic truth: real materials with real flaws (dust, scuffs, creases,
fingerprints, uneven paper edges), one consistent light source with believable
shadows, natural skin texture on any hands.
Print finish: visible film grain, coarse halftone dots in the shadows, ink that
sits slightly off register, matte paper. No glossy sheen, no glow, no smooth
digital gradient.
Composition: asymmetric and confident. One large subject, cropped by at least one
side of the frame, with one area of calm empty colour. Keep the point of the
picture inside the middle three quarters of the frame height, because the top and
bottom strips are sometimes trimmed. Labels cover the lower left of the picture
on screen, so keep the point of the picture, and any small prop that carries it,
out of the bottom third on the left side. Move it higher or further right even if
the SUBJECT below places it there. The lime element must be unmistakably lime,
never cream or white, and at least a fifth of the frame wide so it still reads in
a small thumbnail.

Never include: any lettering, numbers or symbols that read as writing; any logo,
brand mark or app icon; any identifiable person or face; a recognisable branded
device (a phone, if one appears, is a plain unbranded handset); fake app screens;
currency notes; government emblems; padlocks, keyholes, balance scales or
hourglasses; checkerboard corner blocks; scattered plus signs, sparkles or
confetti; robots; circuit-brain imagery."""

TREATMENTS = {
    "cutout": """TREATMENT: hand-cut photo collage. Photographic elements cut out with
slightly wobbly scissor edges and a thin off-white paper border, each casting a
short soft shadow. Photos are toned to one colour (duotone). Behind them, two or
three large torn or cut fields of flat painted paper. One hand-made mark only: a
loose grease-pencil circle or a strip of masking tape.""",
    "misprint": """TREATMENT: three-ink screen print made from a real photograph. The
photo is broken into coarse halftone, printed in three spot inks that are visibly
offset from each other by a few millimetres, with overprinted darker colour where
they cross. Flat saturated ground. Uneven ink coverage.""",
    "flash": """TREATMENT: real studio still life, shot on film with a direct hard
flash on a seamless painted paper sweep. Crisp hard-edged shadow thrown to one
side. Deadpan and witty. Slightly imperfect styling, as if built by hand on a table.""",
}


def api_key():
    key = os.environ.get("GEMINI_API_KEY")
    if key:
        return key
    for env in (Path.home() / "Builtbyswami-website/.env", ROOT / ".env"):
        if env.exists():
            for line in env.read_text().splitlines():
                if line.startswith("GEMINI_API_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("No GEMINI_API_KEY in the environment or ~/Builtbyswami-website/.env")


def budget_take():
    d = Path.home() / ".lp_gemini_budget"
    d.mkdir(exist_ok=True)
    p = d / (datetime.date.today().isoformat() + ".txt")
    n = int(p.read_text().strip() or 0) if p.exists() else 0
    if n >= BUDGET:
        return False
    p.write_text(str(n + 1))
    return True


def make(spec, key, dest):
    prompt = (f"{HOUSE}\n\n{TREATMENTS[spec['treatment']]}\n\nSUBJECT: {spec['subject']}\n"
              f"Colours: {spec['colours']}.\n\nFrame: square 1:1, full-bleed to every edge. No border.")
    body = json.dumps({"contents": [{"parts": [{"text": prompt}]}],
                       "generationConfig": {"responseModalities": ["IMAGE"],
                                            "imageConfig": {"aspectRatio": "1:1", "imageSize": "1K"}}}).encode()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}"
    for attempt in (1, 2):
        if not budget_take():
            sys.exit("daily Gemini budget spent; stopping")
        try:
            req = urllib.request.Request(url, data=body, headers={"Content-Type": "application/json"}, method="POST")
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.load(r)
        except Exception as e:
            print(f"  attempt {attempt} failed: {e}")
            if "429" in str(e):
                sys.exit("429: stopping so a spend cap is not hammered")
            continue
        for cand in data.get("candidates", []):
            for part in cand.get("content", {}).get("parts", []):
                inline = part.get("inlineData")
                if inline and inline.get("data"):
                    im = Image.open(BytesIO(base64.b64decode(inline["data"]))).convert("RGB")
                    for w, suffix in ((1024, ""), (640, "-640w")):
                        out = im.resize((w, w), Image.LANCZOS)
                        out.save(dest.with_name(dest.stem + suffix + ".webp"), "WEBP", quality=82, method=6)
                    return True
        print(f"  attempt {attempt}: no image data")
    return False


def main():
    force = "--force" in sys.argv
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit(__doc__)
    slug = args[0]
    specs = json.loads(SUBJECTS.read_text())[slug]
    OUT.mkdir(parents=True, exist_ok=True)
    key = api_key()
    for i, spec in enumerate(specs, 1):
        dest = OUT / f"{slug}-art-{i}.webp"
        if dest.exists() and not force:
            print(f"  skip {dest.name} (exists)")
            continue
        ok = make(spec, key, dest)
        print(f"  {'made' if ok else 'FAILED'} {dest.name}")


if __name__ == "__main__":
    main()
