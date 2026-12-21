"""Polite access to Wikidata, Wikipedia and Wikimedia Commons: one request at a time, retries with backoff.

Every answer is saved under .cache/places/, so a rerun (or a run that stopped halfway) asks nothing twice.
build_places.py --fresh empties it first.
"""
import hashlib
import json
import re
import sys
import time
from pathlib import Path

import requests

UA = {"User-Agent": "WanderDoorPlaceBuilder/1.0 (hobby geography game; static site)"}
WIKIDATA = "https://www.wikidata.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"
COMMONS = "https://commons.wikimedia.org/w/api.php"
ENWIKI = "https://en.wikipedia.org/w/api.php"
SUMMARY = "https://en.wikipedia.org/api/rest_v1/page/summary/"

_session = requests.Session()
_session.headers.update(UA)
_last = 0.0
CACHE_DIR: Path | None = Path(__file__).resolve().parents[2] / ".cache" / "places"


def _cache_file(url: str, params: dict | None) -> Path | None:
    if CACHE_DIR is None:
        return None
    key = json.dumps([url, sorted((params or {}).items())], ensure_ascii=False, default=str)
    return CACHE_DIR / (hashlib.sha256(key.encode("utf-8")).hexdigest() + ".json")


def get(url: str, params: dict | None = None, timeout: int = 120, gap: float = 0.25) -> dict:
    """GET JSON, from the cache when this exact question was asked before. Waits `gap` seconds between
    requests; retries 429/5xx/network errors up to 8 times."""
    global _last
    cached = _cache_file(url, params)
    if cached and cached.exists():
        return json.loads(cached.read_text(encoding="utf-8"))
    for attempt in range(8):
        wait = _last + gap - time.time()
        if wait > 0:
            time.sleep(wait)
        _last = time.time()
        try:
            r = _session.get(url, params=params, timeout=timeout)
        except requests.RequestException as e:
            delay = 5 * 2 ** attempt
            print(f"  network error ({e.__class__.__name__}), retrying in {delay}s", file=sys.stderr)
            time.sleep(delay)
            continue
        if r.status_code == 200:
            try:
                data = r.json()
            except ValueError:
                data = None   # an HTML error page with status 200: treat as busy
            if data is not None:
                if cached:
                    cached.parent.mkdir(parents=True, exist_ok=True)
                    cached.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                return data
        if r.status_code in (429, 500, 502, 503, 504) or r.status_code == 200:
            delay = int(r.headers.get("Retry-After", 0) or 0) or min(5 * 2 ** attempt, 120)
            print(f"  {r.status_code} from {url.split('/')[2]}, retrying in {delay}s", file=sys.stderr)
            time.sleep(min(delay, 120))
            continue
        r.raise_for_status()
    raise RuntimeError(f"gave up on {url}")


def sparql(query: str) -> list[dict]:
    rows = get(SPARQL, {"query": query, "format": "json"}, timeout=180, gap=1.0)["results"]["bindings"]
    return [{k: v["value"] for k, v in row.items()} for row in rows]


def chunks(items: list, n: int):
    for i in range(0, len(items), n):
        yield items[i:i + n]


def image_info(files: list[str]) -> dict[str, dict]:
    """Commons file name (without 'File:') -> {mime, width, height, url, thumb, artist, license, categories}."""
    out = {}
    for batch in chunks(sorted(set(files)), 50):
        data = get(COMMONS, {"action": "query", "format": "json", "formatversion": 2, "prop": "imageinfo",
                             "iiprop": "url|size|mime|extmetadata", "iiurlwidth": 1280,
                             "titles": "|".join("File:" + f for f in batch)})
        norm = {n["to"]: n["from"] for n in data["query"].get("normalized", [])}
        for page in data["query"]["pages"]:
            info = (page.get("imageinfo") or [None])[0]
            if not info:
                continue
            meta = info.get("extmetadata", {})
            val = lambda k: (meta.get(k) or {}).get("value", "")
            name = norm.get(page["title"], page["title"])[5:]
            out[name] = {
                "mime": info.get("mime", ""), "width": info.get("width", 0), "height": info.get("height", 0),
                "url": info.get("thumburl") if info.get("width", 0) > 1280 else info.get("url"),
                "artist": strip_html(val("Artist")), "license": strip_html(val("LicenseShortName")),
                "categories": val("Categories"),
            }
    return out


def strip_html(s: str) -> str:
    s = re.sub(r"<[^>]+>", "", s or "")
    s = re.sub(r"&nbsp;|&#160;", " ", s).replace("&amp;", "&").replace("&quot;", '"').replace("&#039;", "'")
    return re.sub(r"\s+", " ", s).strip()


def summaries(titles: list[str]) -> dict[str, str]:
    """English Wikipedia title -> plain-text intro (the same text the REST summary gives), 20 titles a request."""
    out = {}
    for batch in chunks(sorted(set(titles)), 20):
        data = get(ENWIKI, {"action": "query", "format": "json", "formatversion": 2, "prop": "extracts",
                            "exintro": 1, "explaintext": 1, "exsentences": 3, "redirects": 1, "titles": "|".join(batch)})
        back = {}
        for n in data["query"].get("normalized", []) + data["query"].get("redirects", []):
            back[n["to"]] = back.get(n["from"], n["from"])
        for page in data["query"]["pages"]:
            if page.get("extract"):
                out[back.get(page["title"], page["title"])] = page["extract"]
    return out


def geosearch(lat: float, lon: float, radius_m: int = 5000, limit: int = 10) -> list[dict]:
    data = get(ENWIKI, {"action": "query", "format": "json", "formatversion": 2, "list": "geosearch",
                        "gscoord": f"{lat}|{lon}", "gsradius": radius_m, "gslimit": limit,
                        "prop": "pageprops", "ppprop": "wikibase_item"})
    return data["query"]["geosearch"]


def page_items(titles: list[str]) -> dict[str, str]:
    """English Wikipedia title -> Wikidata QID."""
    out = {}
    for batch in chunks(sorted(set(titles)), 50):
        data = get(ENWIKI, {"action": "query", "format": "json", "formatversion": 2, "prop": "pageprops",
                            "ppprop": "wikibase_item", "redirects": 1, "titles": "|".join(batch)})
        for page in data["query"]["pages"]:
            q = page.get("pageprops", {}).get("wikibase_item")
            if q:
                out[page["title"]] = q
    return out


def category_files_with_coords(category: str, limit: int) -> list[dict]:
    """Files in a Commons category that carry a camera location: [{file, lat, lon}]."""
    out, cont = [], {}
    while len(out) < limit:
        data = get(COMMONS, {"action": "query", "format": "json", "formatversion": 2, "generator": "categorymembers",
                             "gcmtitle": category, "gcmtype": "file", "gcmlimit": 500, "prop": "coordinates",
                             "colimit": 500, **cont})
        for page in data.get("query", {}).get("pages", []):
            c = (page.get("coordinates") or [None])[0]
            if c:
                out.append({"file": page["title"][5:], "pageid": page["pageid"], "lat": c["lat"], "lon": c["lon"]})
        if "continue" not in data:
            break
        cont = data["continue"]
    return out[:limit]


def search_entity(name: str) -> dict | None:
    data = get(WIKIDATA, {"action": "wbsearchentities", "search": name, "language": "en", "limit": 1, "format": "json"})
    return (data.get("search") or [None])[0]


def depicts_from(data: dict) -> dict[int, list[str]]:
    """Commons wbgetentities answer -> {file page id: [Wikidata ids the photo depicts (P180)]}."""
    out = {}
    for mid, ent in (data.get("entities") or {}).items():
        st = ent.get("statements") or ent.get("claims") or {}
        if not isinstance(st, dict):
            continue
        qs = [c["mainsnak"]["datavalue"]["value"]["id"] for c in st.get("P180", [])
              if c.get("mainsnak", {}).get("datavalue", {}).get("value", {}).get("id")]
        if qs:
            out[int(mid[1:])] = qs
    return out


def depicts(pageids: list[int]) -> dict[int, list[str]]:
    """What each Commons file shows, from its structured data: 50 files a request."""
    out = {}
    for batch in chunks(sorted(set(pageids)), 50):
        out.update(depicts_from(get(COMMONS, {"action": "wbgetentities", "format": "json",
                                              "ids": "|".join(f"M{p}" for p in batch), "props": "claims"})))
    return out
