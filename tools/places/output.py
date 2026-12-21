"""Write and read the place list, and the human-readable report, contact sheet and credits."""
import html
import json
from pathlib import Path
from urllib.parse import quote

PREFIX = {"places": "window.WANDER_PLACES=", "classics": "window.WANDER_CLASSICS="}


def _dump(var: str, places: list[dict], path: Path) -> None:
    rows = ",\n".join(json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in places)
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(f"{PREFIX[var]}[\n{rows}\n];\n", encoding="utf-8", newline="\n")


def write_places_js(places: list[dict], path) -> None:
    _dump("places", places, path)


def write_classics_js(places: list[dict], path) -> None:
    _dump("classics", [p for p in places if p.get("classic")], path)


def read_places_js(path) -> list[dict]:
    path = Path(path)
    if not path.exists():
        return []
    text = path.read_text(encoding="utf-8").strip()
    for prefix in PREFIX.values():
        if text.startswith(prefix):
            return json.loads(text[len(prefix):].rstrip(";"))
    raise ValueError(f"{path} is not a place list")


def commons_page(file: str) -> str:
    return "https://commons.wikimedia.org/wiki/File:" + quote(file.replace(" ", "_"), safe="(),'_-.!~*")


def thumb(p: dict, width: int = 330) -> str:   # Wikimedia serves only standard widths: 250, 330, 500, 960, 1280…
    ph = p["photo"]
    if ph.get("local"):
        return ph["local"]
    return ph["url"].replace("/1280px-", f"/{width}px-")


def write_credits(places: list[dict], path) -> None:
    cell = lambda s: str(s).replace("|", "\\|").replace("\n", " ")
    lines = [
        "# Photo credits", "",
        "Every photo behind the door comes from Wikimedia Commons. Most of the licences below require this credit "
        "to travel with the photo, so keep this file, and the credit line shown under each photo, with any copy of the game.", "",
        "The 38 Classics use resized copies in images/places/ (originals in source/photos/); every other photo is "
        "loaded straight from Wikimedia. This file is written by tools/build_places.py.", "",
        "| Place | Photo | Photographer | Licence |", "|---|---|---|---|",
    ]
    for p in places:
        f = p["photo"]["file"]
        where = p["name"] + ", " + (p.get("area") or p["country"])
        lines.append(f"| {cell(where)} | [{cell(f.replace('_', ' '))}]({commons_page(f)}) | {cell(p['photo']['artist'])} | {cell(p['photo']['license'])} |")
    lines += ["", "The link-preview picture `images/share.jpg` is cropped from the Santorini photo (TomasEE, CC BY 3.0), with the credit printed on it.",
              "", "Fonts: Fraunces and Instrument Sans from Google Fonts, SIL Open Font License 1.1.", ""]
    Path(path).write_text("\n".join(lines), encoding="utf-8", newline="\n")


def write_contact_sheet(places: list[dict], path) -> None:
    tiles = "\n".join(
        f'<figure><img loading="lazy" src="{html.escape(("../" if p["photo"].get("local") else "") + thumb(p))}" alt="">'
        f'<figcaption>{n + 1}. {html.escape(p["name"])}<br><small>{html.escape(p["country"])} · {html.escape(p["id"])}</small></figcaption></figure>'
        for n, p in enumerate(places))
    Path(path).write_text(f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Wander Door photos ({len(places)})</title>
<style>body{{margin:16px;font:13px system-ui;background:#111;color:#eee}}main{{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px}}
figure{{margin:0}}img{{width:100%;aspect-ratio:3/2;object-fit:cover;background:#333;display:block}}small{{color:#999}}</style></head>
<body><h1>{len(places)} places</h1><p>To drop a bad photo, add its id (the grey text) to data/blocklist.txt and run tools/build_places.py again.</p><main>
{tiles}
</main></body></html>
""", encoding="utf-8", newline="\n")


def write_report(stats: dict, places: list[dict], path) -> None:
    def table(title, counter):
        rows = sorted(counter.items(), key=lambda kv: (-kv[1], kv[0]))
        return [f"## {title}", "", "| | count |", "|---|---|"] + [f"| {k} | {v} |" for k, v in rows] + [""]

    by = lambda key: {k: sum(1 for p in places if key(p) == k) for k in {key(p) for p in places}}
    themes: dict[str, int] = {}
    for p in places:
        for t in p["themes"]:
            themes[t] = themes.get(t, 0) + 1
    lines = ["# Place list report", "", f"{len(places)} places.", ""]
    lines += ["## Run", ""] + [f"- {k}: {v}" for k, v in stats.items()] + [""]
    lines += table("By source", by(lambda p: p.get("source", "classic" if p.get("classic") else "?")))
    lines += table("By continent", by(lambda p: p["continent"]))
    lines += table("By theme", themes)
    lines += table("By country", by(lambda p: p["country"]))
    Path(path).write_text("\n".join(lines), encoding="utf-8", newline="\n")
