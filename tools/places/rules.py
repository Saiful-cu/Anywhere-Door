"""Pure rules for building the place list: no network, no files."""
import math
import re
import unicodedata

BAD_PHOTO_WORDS = ("map", "flag", "logo", "plan", "diagram", "coat of arms", "coat_of_arms", "coats of arms",
                   "interior", "portrait", "aerial map", "locator", "seal", "emblem", "chart", "drawing",
                   "painting", "engraving", "stamp", "banknote", "coin",
                   # pictures taken from space
                   "satellite", "landsat", "sentinel", "modis", "nasa", "esa", "iss", "from space", "astronaut")
STOP_WORDS = {"the", "of", "de", "la", "le", "lake", "mount", "national", "park", "falls", "island", "beach"}
ABBREVIATIONS = {"st", "mt", "ft", "dr", "mr", "mrs", "ms", "no", "vs", "etc", "approx", "jr", "sr", "e.g", "i.e", "ca", "c",
                 "lit", "transl", "trans", "romanized", "romanised", "pron", "est", "fl"}
FACT_MAX = 220
DUPLICATE_KM = 2.0
CONTINENT_ORDER = ["EU", "AS", "AF", "NA", "SA", "OC", "AN"]


def fold(text: str) -> str:
    """Lower case, accents removed: 'Tromsø' -> 'tromso'."""
    text = text.replace("ø", "o").replace("Ø", "O").replace("æ", "ae").replace("ß", "ss").replace("ł", "l").replace("đ", "d")
    return "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c)).lower()


def slugify(name: str, taken: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", fold(name)).strip("-") or "place"
    slug, n = base, 2
    while slug in taken:
        slug, n = f"{base}-{n}", n + 1
    return slug


def photo_ok(mime: str, width: int, height: int, filename: str, categories: str) -> bool:
    if mime != "image/jpeg" or max(width, height) < 1200 or width < height:
        return False
    words = re.sub(r"[_\-.,()]+", " ", f"{filename} | {categories}".lower())
    words = f" {words} "
    for bad in BAD_PHOTO_WORDS:
        b = bad.replace("_", " ")
        # whole words only, so "Mapleton" or "Planalto" are not rejected; plurals count
        if re.search(rf"(?<![a-z]){re.escape(b)}s?(?![a-z])", words):
            return False
    return True


def _sentences(text: str) -> list[str]:
    out, start = [], 0
    for m in re.finditer(r"[.!?](?=\s+[\"'(\[]?[A-Z0-9])", text):
        word = re.findall(r"[\w.]+$", text[start:m.start()])
        last = word[0].lower() if word else ""
        if last in ABBREVIATIONS or re.fullmatch(r"[a-z]", last) or re.fullmatch(r"(?:[a-z]\.)+[a-z]", last):
            continue
        out.append(text[start:m.end()].strip())
        start = m.end()
    tail = text[start:].strip()
    if tail:
        out.append(tail)
    return out


def _foreign(ch: str) -> bool:
    """IPA, combining marks and non-Latin scripts (Latin, its accents and ordinary punctuation are fine)."""
    o = ord(ch)
    return o > 0x24F and not (0x2000 <= o <= 0x206F or 0x20A0 <= o <= 0x20CF or 0x1E00 <= o <= 0x1EFF)


def _clutter(inner: str) -> bool:
    """A parenthesis that only helps you say or spell the name: (brə-ZIL-ee-ə; Portuguese: [..]), ( ), ( or )."""
    words = re.sub(r"[\W_]+", " ", inner).split()
    return (any(c in inner for c in ";:[") or any(_foreign(c) for c in inner)
            or all(w.lower() in ("or", "and") for w in words)
            or re.search(r"\b(pronounced|pronunciation|lit|transl|romani[sz]ed|IPA|listen)\b", inner) is not None
            or _respelling(inner))


def _respelling(inner: str) -> bool:
    """BAB-il-on, yoh-SEM-ih-tee: hyphenated syllables, one of them in capitals."""
    parts = inner.strip().split("-")
    return len(parts) > 1 and all(re.fullmatch(r"[A-Za-z]+", p) for p in parts) and any(len(p) > 1 and p.isupper() for p in parts)


def strip_clutter(text: str) -> str:
    out, k = [], 0
    while k < len(text):
        if text[k] == "(":
            depth, j = 0, k
            while j < len(text):
                depth += {"(": 1, ")": -1}.get(text[j], 0)
                if depth == 0:
                    break
                j += 1
            if depth == 0 and _clutter(text[k + 1:j]):
                k = j + 1
                continue
        out.append(text[k])
        k += 1
    text = re.sub(r"\s+", " ", "".join(out))
    return re.sub(r"\s+([,.;:)])", r"\1", text).strip()


def trim_fact(extract: str) -> str | None:
    text = strip_clutter(re.sub(r"\s+", " ", (extract or "")).strip())
    parts = _sentences(text)
    if not parts or len(parts[0]) > FACT_MAX:
        return None
    fact = parts[0]
    if len(parts) > 1 and len(fact) + 1 + len(parts[1]) <= FACT_MAX:
        fact += " " + parts[1]
    return fact


def km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = math.pi / 180
    a = math.sin((lat2 - lat1) * r / 2) ** 2 + math.cos(lat1 * r) * math.cos(lat2 * r) * math.sin((lon2 - lon1) * r / 2) ** 2
    return 12742 * math.asin(math.sqrt(a))


def _name_words(name: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", fold(name)) if len(w) >= 4 and w not in STOP_WORDS}


def same_place(a: dict, b: dict) -> bool:
    if a.get("qid") and a.get("qid") == b.get("qid"):
        return True
    if km(a["lat"], a["lon"], b["lat"], b["lon"]) > DUPLICATE_KM:
        return False
    return bool(_name_words(a["name"]) & _name_words(b["name"]))


def _rank(p: dict) -> tuple:
    return (not p.get("classic"), -p.get("fame", 0))


class _Grid:
    """Places bucketed by 0.1 degree, so nearby checks stay fast with thousands of places."""

    def __init__(self):
        self.cells: dict[tuple, list] = {}
        self.qids: dict[str, dict] = {}

    @staticmethod
    def _key(p):
        return round(p["lat"] * 10), round(p["lon"] * 10)

    def add(self, p):
        self.cells.setdefault(self._key(p), []).append(p)
        if p.get("qid"):
            self.qids[p["qid"]] = p

    def match(self, p):
        if p.get("qid") in self.qids:
            return self.qids[p["qid"]]
        y, x = self._key(p)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                for q in self.cells.get((y + dy, x + dx), ()):
                    if same_place(p, q):
                        return q
        return None


def dedupe(places: list[dict]) -> tuple[list[dict], list[tuple[dict, str]]]:
    grid, kept, dropped = _Grid(), [], []
    for p in sorted(places, key=_rank):
        twin = grid.match(p)
        if twin is not None:
            dropped.append((p, f"duplicate of {twin['id']}"))
        else:
            grid.add(p)
            kept.append(p)
    order = {id(p): n for n, p in enumerate(places)}
    kept.sort(key=lambda p: order[id(p)])
    return kept, dropped


def cap_countries(places: list[dict], cap: int) -> tuple[list[dict], list[dict]]:
    counts: dict[str, int] = {}
    keep_ids = set()
    for p in sorted(places, key=_rank):
        n = counts.get(p["country"], 0)
        if p.get("classic") or n < cap:
            counts[p["country"]] = n + 1
            keep_ids.add(id(p))
    return [p for p in places if id(p) in keep_ids], [p for p in places if id(p) not in keep_ids]


def continent_for(country_continents: list[str], lat: float, lon: float) -> str:
    cs = [c for c in CONTINENT_ORDER if c in set(country_continents)]
    if not cs:
        raise ValueError("country has no continent")
    if len(cs) == 1:
        return cs[0]
    s = set(cs)
    if s >= {"EU", "AS"}:
        if lon >= 60:
            return "AS"
        if 26 <= lon < 45 and lat < 41.2 and lon >= 29.0:   # Anatolia, Cyprus
            return "AS"
        return "EU"
    if s >= {"AS", "AF"}:
        return "AS" if lon >= 32.5 else "AF"
    if s >= {"NA", "SA"}:
        return "SA" if lat < 7.5 and lon > -77.5 else "NA"
    return cs[0]


def merge_append_only(previous: list[dict], candidates: list[dict], blocklist: set[str], count: int, cap: int) -> list[dict]:
    """Keep every previous place (minus the blocklist) exactly as it was, then add new candidates up to count."""
    # a blocked id also blocks that place's Wikidata id and photo, so it can't come back under another id
    blocklist = set(blocklist)
    for p in previous:
        if p["id"] in blocklist:
            blocklist |= {x for x in (p.get("qid"), p["photo"].get("file")) if x}
    blocked = lambda p: p["id"] in blocklist or p.get("qid") in blocklist or p["photo"].get("file") in blocklist
    kept = [p for p in previous if not blocked(p)]
    if len(kept) >= count:
        return kept
    grid, taken, counts = _Grid(), {p["id"] for p in kept}, {}
    for p in kept:
        grid.add(p)
        counts[p["country"]] = counts.get(p["country"], 0) + 1
    for p in sorted(candidates, key=_rank):
        if len(kept) >= count:
            break
        if blocked(p) or grid.match(p) is not None or counts.get(p["country"], 0) >= cap:
            continue
        if p["id"] in taken:
            p = dict(p, id=slugify(p["name"], taken))
        kept.append(p)
        grid.add(p)
        taken.add(p["id"])
        counts[p["country"]] = counts.get(p["country"], 0) + 1
    return kept


# Newer time-zone names that older phones and browsers don't know yet. Every browser accepts the old name.
OLD_ZONE_NAMES = {"Europe/Kyiv": "Europe/Kiev", "America/Nuuk": "America/Godthab", "Asia/Yangon": "Asia/Rangoon"}


def browser_zone(tz: str) -> str:
    return OLD_ZONE_NAMES.get(tz, tz)
