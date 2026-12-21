"""Gather candidate places from Wikidata (sights, nature) and Wikimedia Commons (beautiful spots)."""
import sys
from urllib.parse import unquote

from . import wiki
from .rules import browser_zone, continent_for, km, photo_ok, slugify, trim_fact

MIN_SITELINKS = 15

# group name -> (pool, [direct P31 classes], theme, scene type)
GROUPS = {
    "temple":   ("sights", ["Q842402", "Q5393308", "Q44539"], "temple", "city"),
    "castle":   ("sights", ["Q23413"], "castle", "city"),
    "palace":   ("sights", ["Q16560"], "palace", "city"),
    "ruins":    ("sights", ["Q109607", "Q839954"], "ruins", "desert"),
    "old town": ("sights", ["Q676050"], "old town", "city"),
    "monument": ("sights", ["Q4989906", "Q570116"], "monument", "city"),
    "bridge":   ("sights", ["Q12280"], "bridge", "city"),
    "unesco":   ("sights", None, "monument", "city"),          # anything with heritage designation World Heritage Site
    "waterfall": ("nature", ["Q34038"], "waterfall", "forest"),
    "lake":      ("nature", ["Q23397"], "lake", "mountain"),
    "mountain":  ("nature", ["Q8502"], "mountain", "mountain"),
    "beach":     ("nature", ["Q40080"], "beach", "beach"),
    "island":    ("nature", ["Q23442"], "island", "island"),
    "canyon":    ("nature", ["Q150784"], "canyon", "desert"),
    "glacier":   ("nature", ["Q35666"], "glacier", "ice"),
    "volcano":   ("nature", ["Q8072"], "volcano", "mountain"),
    "cave":      ("nature", ["Q35509"], "cave", "forest"),
    "forest":    ("nature", ["Q46169"], "forest", "forest"),
    "desert":    ("nature", ["Q8514"], "desert", "desert"),
    "coast":     ("nature", ["Q45776"], "coast", "ice"),
}
CLASS_GROUP = {c: g for g, (_, cs, _, _) in GROUPS.items() if cs for c in cs}
SPOT_CATEGORIES = ["Category:Featured pictures of landscapes", "Category:Quality images of landscapes",
                   "Category:Featured pictures of natural phenomena"]
# a beautiful-spot photo is not matched to these: settlements, buildings, infrastructure
SPOT_EXCLUDED = {"Q515", "Q486972", "Q3957", "Q532", "Q15284", "Q1549591", "Q1637706", "Q5119", "Q484170", "Q747074",
                 "Q262166", "Q2039348", "Q70208", "Q1093829", "Q3184121", "Q2074737", "Q123705", "Q41176", "Q55488",
                 "Q483110", "Q79007", "Q182060", "Q16831714", "Q13218630", "Q5084", "Q1115575"}
COUNTRY_NAMES = {"Q148": "China", "Q30": "United States", "Q29999": "Netherlands", "Q756617": "Denmark", "Q43": "Türkiye"}
CONTINENTS = {"Q46": "EU", "Q48": "AS", "Q15": "AF", "Q49": "NA", "Q18": "SA", "Q538": "OC", "Q55643": "OC",
              "Q3960": "OC", "Q51": "AN"}


def log(msg: str) -> None:
    print(msg, file=sys.stderr, flush=True)


def qid(uri: str) -> str:
    return uri.rsplit("/", 1)[-1]


def file_of(uri: str) -> str:
    return unquote(uri.rsplit("/", 1)[-1]).replace("_", " ")


def query_group(group: str, limit: int) -> list[dict]:
    pool, classes, theme, typ = GROUPS[group]
    match = (f"VALUES ?cls {{ {' '.join('wd:' + c for c in classes)} }} ?item wdt:P31 ?cls."
             if classes else "?item wdt:P1435 wd:Q9259.")
    top = wiki.sparql(f"""SELECT DISTINCT ?item ?links WHERE {{
          {match} ?item wikibase:sitelinks ?links. FILTER(?links >= {MIN_SITELINKS})
          ?item wdt:P625 []; wdt:P18 []; wdt:P17 [].
        }} ORDER BY DESC(?links) LIMIT {limit}""")
    fame = {qid(r["item"]): int(r["links"]) for r in top}
    items: dict[str, dict] = {}
    for batch in wiki.chunks(list(fame), 150):
        rows = wiki.sparql(f"""SELECT ?item ?itemLabel ?coord ?img ?country ?article ?cls WHERE {{
          hint:Query hint:optimizer "None".
          VALUES ?item {{ {' '.join('wd:' + q for q in batch)} }}
          ?item wdt:P625 ?coord; wdt:P18 ?img; wdt:P17 ?country.
          ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>.
          OPTIONAL {{ ?item wdt:P31 ?cls. }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}""")
        for r in rows:
            it = items.setdefault(qid(r["item"]), {
                "qid": qid(r["item"]), "name": r.get("itemLabel", ""), "fame": fame[qid(r["item"])], "coord": r["coord"],
                "file": file_of(r["img"]), "countries": set(), "classes": set(),
                "title": unquote(r["article"].rsplit("/wiki/", 1)[-1]).replace("_", " "),
                "pool": pool, "group": group, "theme": theme, "type": typ,
            })
            it["countries"].add(qid(r["country"]))
            if r.get("cls"):
                it["classes"].add(qid(r["cls"]))
    out = [it for it in items.values() if not it["name"].startswith("Q")]
    if group == "unesco":   # use a better theme when the site's own class says what it is
        for it in out:
            g = next((CLASS_GROUP[c] for c in it["classes"] if c in CLASS_GROUP), None)
            if g:
                it["theme"], it["type"] = GROUPS[g][2], GROUPS[g][3]
    log(f"  {group}: {len(out)} of {len(items)} items")
    return out


def parse_point(wkt: str) -> tuple[float, float]:
    lon, lat = wkt[wkt.index("(") + 1:wkt.index(")")].split()
    return float(lat), float(lon)


def spot_candidates(limit: int) -> list[dict]:
    files = []
    for cat in SPOT_CATEGORIES:
        got = wiki.category_files_with_coords(cat, limit)
        log(f"  {cat}: {len(got)} located photos")
        files += got
    files = list({f["file"]: f for f in files}.values())
    # what each photo shows, from its Commons structured data ("depicts"), in the order the photographer listed it
    shows = wiki.depicts([f["pageid"] for f in files])
    log(f"  {len(shows)} of {len(files)} photos say what they show")
    facts = item_facts(sorted({q for qs in shows.values() for q in qs}))
    out = []
    for f in files:
        if len(out) >= limit:
            break
        for q in shows.get(f["pageid"], []):
            info = facts.get(q)
            if not info or not info["title"] or len(info["countries"]) != 1 or info["classes"] & SPOT_EXCLUDED:
                continue
            if not info["coord"] or km(*info["coord"], f["lat"], f["lon"]) > 30:   # the photo must be taken near it
                continue
            g = next((CLASS_GROUP[c] for c in info["classes"] if c in CLASS_GROUP), None)
            theme, typ = (GROUPS[g][2], GROUPS[g][3]) if g else ("mountain", "mountain")
            out.append({"qid": q, "name": info["name"], "fame": min(info["fame"], MIN_SITELINKS),
                        "coord": f"Point({f['lon']} {f['lat']})", "file": f["file"], "countries": info["countries"],
                        "classes": info["classes"], "title": info["title"], "pool": "spots", "group": "spot",
                        "theme": theme, "type": typ})
            break
    log(f"  spots: {len(out)} photos matched to a named place")
    return out


def item_facts(qids: list[str]) -> dict[str, dict]:
    out = {}
    for batch in wiki.chunks(qids, 200):
        rows = wiki.sparql(f"""SELECT ?item ?itemLabel ?links ?country ?cls ?article ?coord WHERE {{
          VALUES ?item {{ {' '.join('wd:' + q for q in batch)} }}
          ?item wikibase:sitelinks ?links. OPTIONAL {{ ?item wdt:P17 ?country. }} OPTIONAL {{ ?item wdt:P31 ?cls. }}
          OPTIONAL {{ ?article schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>. }} OPTIONAL {{ ?item wdt:P625 ?coord. }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}""")
        for r in rows:
            it = out.setdefault(qid(r["item"]), {"name": r.get("itemLabel", ""), "fame": int(r["links"]),
                                                 "countries": set(), "classes": set(), "title": "", "coord": None})
            if r.get("coord") and not it["coord"]:
                it["coord"] = parse_point(r["coord"])
            if r.get("article"):
                it["title"] = unquote(r["article"].rsplit("/wiki/", 1)[-1]).replace("_", " ")
            if r.get("country"):
                it["countries"].add(qid(r["country"]))
            if r.get("cls"):
                it["classes"].add(qid(r["cls"]))
    return out


def country_info(qids: list[str]) -> dict[str, dict]:
    out = {}
    for batch in wiki.chunks(qids, 200):
        rows = wiki.sparql(f"""SELECT ?c ?cLabel ?cont ?iso WHERE {{
          VALUES ?c {{ {' '.join('wd:' + q for q in batch)} }} OPTIONAL {{ ?c wdt:P30 ?cont. }} OPTIONAL {{ ?c wdt:P297 ?iso. }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }} }}""")
        for r in rows:
            c = out.setdefault(qid(r["c"]), {"name": COUNTRY_NAMES.get(qid(r["c"]), r.get("cLabel", "")), "continents": set(), "iso": r.get("iso")})
            if r.get("cont") and qid(r["cont"]) in CONTINENTS:
                c["continents"].add(CONTINENTS[qid(r["cont"])])
    return out


def tz_countries() -> dict[str, str]:
    """IANA time zone -> ISO country code, from the tz database's zone.tab."""
    import importlib.resources
    text = (importlib.resources.files("tzdata") / "zoneinfo" / "zone.tab").read_text(encoding="utf-8")
    return {cols[2]: cols[0] for cols in (l.split("\t") for l in text.splitlines() if l and not l.startswith("#"))}


def pick_country(qids: set[str], countries: dict[str, dict], tz: str, tz_iso: dict[str, str]) -> dict | None:
    """One country for a place. A place listed in several countries (a border waterfall) gets the one its
    coordinates' time zone belongs to; if that doesn't settle it, the place is skipped."""
    if len(qids) == 1:
        return countries.get(next(iter(qids)))
    iso = tz_iso.get(tz)
    hits = [countries[q] for q in qids if q in countries and countries[q].get("iso") == iso]
    return hits[0] if len(hits) == 1 else None


def gather(count: int, shares: dict[str, int]) -> list[dict]:
    """Candidate places for every pool, filtered for photo, fact, country and time zone. Not yet deduped or capped."""
    from timezonefinder import TimezoneFinder

    groups = {pool: [g for g, v in GROUPS.items() if v[0] == pool] for pool in ("sights", "nature")}
    raw = []
    for pool, names in groups.items():
        per = max(20, 3 * shares[pool] // len(names))
        log(f"{pool}: asking Wikidata for up to {per} per group")
        for g in names:
            raw += query_group(g, per)
    log("spots: reading Commons featured and quality landscape photos")
    raw += spot_candidates(3 * shares["spots"])

    stats = {"raw": len(raw)}
    log(f"checking {len(raw)} photos")
    photos = wiki.image_info([r["file"] for r in raw])
    ok = []
    for r in raw:
        info = photos.get(r["file"])
        if info and info["url"] and info["artist"] and info["license"] and photo_ok(
                info["mime"], info["width"], info["height"], r["file"], info["categories"]):
            r["photo"] = {"file": r["file"].replace(" ", "_"), "url": info["url"], "artist": info["artist"], "license": info["license"]}
            ok.append(r)
    stats["photo ok"] = len(ok)

    log(f"reading Wikipedia intros for {len(ok)} places")
    intros = wiki.summaries([r["title"] for r in ok])
    log("reading countries")
    countries = country_info(sorted({c for r in ok for c in r["countries"]}))
    tf, taken, out, tz_iso = TimezoneFinder(), set(), [], tz_countries()
    for r in ok:
        fact = trim_fact(intros.get(r["title"], ""))
        lat, lon = parse_point(r["coord"])
        tz = tf.timezone_at(lng=lon, lat=lat)
        c = pick_country(r["countries"], countries, tz, tz_iso) if tz else None
        tz = browser_zone(tz) if tz else tz
        if not fact or not c or not c["continents"] or not tz:
            continue
        cont = continent_for(sorted(c["continents"]), lat, lon)
        name = r["name"]
        out.append({
            "id": slugify(name, taken), "qid": r["qid"], "name": name,
            "country": "Antarctica" if cont == "AN" else c["name"], "continent": cont,
            "lat": round(lat, 5), "lon": round(lon, 5), "tz": tz, "type": r["type"], "themes": [r["theme"]],
            "fame": r["fame"], "fact": fact, "photo": r["photo"], "classic": False, "source": r["pool"],
        })
        taken.add(out[-1]["id"])
    stats["complete"] = len(out)
    log(f"candidates: {stats}")
    return out
