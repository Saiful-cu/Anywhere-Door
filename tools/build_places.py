"""Build the list of places behind the door.

    python tools/build_places.py               # about 1,000 places
    python tools/build_places.py --count 5000  # grow the list later

Running it again only ever adds places: every place already in data/places.js keeps its id and data,
so nobody loses a stamp. The only places removed are ones named in data/blocklist.txt (by id, Wikidata
id or photo file name).

Writes:
    data/places.js           the full list, loaded by the website
    js/classics.js           the 38 hand-picked Classics only (offline file, and fallback)
    data/places-report.md    counts by source, continent, theme and country
    data/contact-sheet.html  every photo as a thumbnail, to spot bad ones
    CREDITS.md               photographer and licence of every photo

Needs: pip install -r tools/requirements.txt
"""
import argparse
import math
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from tools.places.classics import classic_places, classic_qids  # noqa: E402
from tools.places.output import (read_places_js, write_classics_js, write_contact_sheet, write_credits,  # noqa: E402
                                 write_places_js, write_report)
from tools.places import wiki  # noqa: E402
from tools.places.rules import dedupe, merge_append_only  # noqa: E402

DATA = ROOT / "data"
SHARES = {"sights": 0.47, "nature": 0.37, "spots": 0.16}   # of the places after the 38 Classics


def read_blocklist(path: Path) -> set[str]:
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("# One entry per line: a place id (as shown on the contact sheet), a Wikidata id (Q...),\n"
                        "# or a Commons photo file name. Blocked places are removed on the next run.\n", encoding="utf-8")
    return {s.strip() for s in path.read_text(encoding="utf-8").splitlines() if s.strip() and not s.startswith("#")}


def main() -> None:
    ap = argparse.ArgumentParser(description="Build the Wander Door place list.")
    ap.add_argument("--count", type=int, default=1000, help="how many places in total (default 1000)")
    ap.add_argument("--dry-run", action="store_true", help="gather and report, but write nothing")
    ap.add_argument("--fresh", action="store_true", help="forget saved answers in .cache/places/ and ask everything again")
    args = ap.parse_args()
    if args.fresh and wiki.CACHE_DIR and wiki.CACHE_DIR.exists():
        import shutil
        shutil.rmtree(wiki.CACHE_DIR)

    blocklist = read_blocklist(DATA / "blocklist.txt")
    previous = read_places_js(DATA / "places.js") or classic_places()
    cap = math.floor(args.count * 0.06)
    kept = [p for p in previous if p["id"] not in blocklist and p.get("qid") not in blocklist
            and p["photo"].get("file") not in blocklist]
    removed = len(previous) - len(kept)

    current = kept
    if len(kept) < args.count:
        from tools.places.sources import gather
        rest = args.count - sum(1 for p in kept if p.get("classic"))
        targets = {pool: round(rest * share) for pool, share in SHARES.items()}
        candidates = gather(args.count, targets)
        known = classic_qids()
        candidates = [c for c in candidates if c["qid"] not in known]
        candidates, dupes = dedupe(candidates)
        for pool, target in targets.items():
            have = sum(1 for p in current if p.get("source") == pool)
            pool_cands = [c for c in candidates if c["source"] == pool]
            current = merge_append_only(current, pool_cands, blocklist, len(current) + max(0, target - have), cap)
            got = sum(1 for p in current if p.get("source") == pool)
            if got < target:
                print(f"note: {pool} is {target - got} short of {target}", file=sys.stderr)
        current = merge_append_only(current, candidates, blocklist, args.count, cap)   # fill any shortfall
        stats = {"candidates": len(candidates) + len(dupes), "duplicates dropped": len(dupes)}
    else:
        stats = {"candidates": 0}

    added = len(current) - len(kept)
    stats.update({"places": len(current), "new": added, "blocklisted": removed, "country cap": cap})
    if args.dry_run:
        print(f"dry run: would write {len(current)} places ({added} new, {removed} blocklisted)")
        return
    write_places_js(current, DATA / "places.js")
    write_classics_js(current, ROOT / "js" / "classics.js")
    write_report(stats, current, DATA / "places-report.md")
    write_contact_sheet(current, DATA / "contact-sheet.html")
    write_credits(current, ROOT / "CREDITS.md")
    print(f"{len(current)} places ({added} new, {removed} blocklisted)")


if __name__ == "__main__":
    main()
