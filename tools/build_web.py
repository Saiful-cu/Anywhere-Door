"""Build the website version of The Wander Door, ready to upload to any web host.

    python tools/build_web.py --site https://yourdomain.com

Output: dist/web/  (upload everything inside it to your site's public folder)

--site is your site's address. It is used for the link-preview card that
WhatsApp, Facebook, X and others show when someone shares a link. Leave it
out and the site still works, just without the preview card.

Each stylesheet and script link gets ?v=<hash of the file>, so visitors get
your changes straight away instead of an old copy their browser cached.
"""
import argparse
import hashlib
import re
import shutil
from html import escape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dist" / "web"
COPY = ["favicon.svg", "CREDITS.md", "css", "js", "fonts", "images/places", "images/share.jpg", "data/places.js"]


def version(match: re.Match) -> str:
    attr, path = match.group(1), match.group(2)
    digest = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()[:8]
    return f'{attr}="{path}?v={digest}"'


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--site", default="", help="your site's address, e.g. https://wanderdoor.com")
    site = ap.parse_args().site.strip().rstrip("/")
    if site and not re.match(r"^https?://[^/\s]+(/\S*)?$", site):
        raise SystemExit(f"--site should look like https://yourdomain.com, not {site!r}")

    if not (ROOT / "data" / "places.js").exists():
        raise SystemExit("data/places.js is missing: run python tools/build_places.py first")
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    for item in COPY:
        src, dst = ROOT / item, OUT / item
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copytree(src, dst) if src.is_dir() else shutil.copy2(src, dst)

    html = (ROOT / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'(href|src)="((?:css|js|data)/[^"?]+)"', version, html)
    if site:
        desc = re.search(r'<meta name="description" content="([^"]*)">', html).group(1)
        url, img = escape(site + "/"), escape(site + "/images/share.jpg")
        tags = f'''<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="The Wander Door">
<meta property="og:title" content="The Wander Door">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{img}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Wander Door, over a photo of Oia, Santorini at sunset">
<meta name="twitter:card" content="summary_large_image">
'''
        html = html.replace('<link rel="icon"', tags + '<link rel="icon"', 1)
    (OUT / "index.html").write_text(html, encoding="utf-8", newline="\n")

    files = [p for p in OUT.rglob("*") if p.is_file()]
    size = sum(p.stat().st_size for p in files) / 1e6
    print(f"dist/web: {len(files)} files, {size:.1f} MB" + (f", link previews for {site}" if site else ", no --site so no link-preview card"))


if __name__ == "__main__":
    main()
