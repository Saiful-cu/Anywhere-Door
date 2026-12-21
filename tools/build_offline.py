"""Build the single-file offline version of The Wander Door.

Reads index.html and inlines every stylesheet, script, font and photo into one
HTML file that works with no internet and no other files. It holds the 38 Classics
only (js/classics.js): the full list's photos load from the web, so it stays online.

    python tools/build_offline.py

Output: dist/The Wander Door (offline).html
"""
import base64
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dist" / "The Wander Door (offline).html"
MIME = {".svg": "image/svg+xml", ".woff2": "font/woff2", ".webp": "image/webp", ".jpg": "image/jpeg", ".png": "image/png"}


def data_uri(path: Path) -> str:
    return f"data:{MIME[path.suffix]};base64," + base64.b64encode(path.read_bytes()).decode()


def inline_css(match: re.Match) -> str:
    css_path = ROOT / match.group(1)
    css = css_path.read_text(encoding="utf-8")
    # url(../fonts/x.woff2) -> embedded data
    css = re.sub(r"url\(([^)\s]+?\.woff2)\)", lambda m: f"url({data_uri((css_path.parent / m.group(1)).resolve())})", css)
    return f"<style>\n{css}</style>"


def inline_js(match: re.Match) -> str:
    js = (ROOT / match.group(1)).read_text(encoding="utf-8")
    assert "</script" not in js.lower(), match.group(1)
    return f"<script>\n{js}</script>"


def main() -> None:
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', inline_css, html)
    html, n = re.subn(r'<script src="data/places\.js"></script>\n?', "", html)   # the full list is for the website
    assert n == 1, "index.html should load data/places.js"
    html = re.sub(r'<script src="([^"]+)"></script>', inline_js, html)
    html = html.replace('href="favicon.svg"', 'href="data:image/svg+xml;base64,' + base64.b64encode((ROOT / "favicon.svg").read_bytes()).decode() + '"')

    online = len(json.loads((ROOT / "data" / "places.js").read_text(encoding="utf-8").strip()
                            .removeprefix("window.WANDER_PLACES=").rstrip(";"))) if (ROOT / "data" / "places.js").exists() else 1000
    assert html.count("window.WANDER = { ") == 1
    html = html.replace("window.WANDER = { ", f"window.WANDER = {{ onlineCount: {online}, ", 1)
    photos = {p.stem: data_uri(p) for p in sorted((ROOT / "images" / "places").glob("*.webp"))}
    embed = "<script>window.WANDER_IMG=" + json.dumps(photos, separators=(",", ":")) + "</script>\n"
    first = html.index("<script>")
    html = html[:first] + embed + html[first:]

    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8", newline="\n")
    print(f"{OUT.relative_to(ROOT)}  {OUT.stat().st_size / 1e6:.2f} MB, {len(photos)} photos")


if __name__ == "__main__":
    main()
