# The Wander Door: 1,000 Places Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Grow The Wander Door from 38 hand-picked places to about 1,000 gathered automatically from Wikidata, Wikipedia and Wikimedia Commons, and rework the game for that size.

**Architecture:**
- A Python tool (`tools/build_places.py` plus the `tools/places/` package) queries the Wikimedia APIs, filters and merges the results append-only, and writes `data/places.js`. That file sets `window.WANDER_PLACES` to an array of place objects, along with a report, a contact sheet and `CREDITS.md`.
- The page drops `js/data/places.js` and works on place objects. All game logic that doesn't touch the page lives in one pure file, `js/rules.js`, which is unit-tested in Node.
- Remote photos are hotlinked from Wikimedia. The 38 Classics keep their local WebP photos.

**Tech Stack:**
- Python 3.14 with `requests` and `timezonefinder`, tested with pytest 9.
- Plain browser JavaScript as classic scripts, with no build step.
- `node --test` (Node 25) for `js/rules.js`.
- Headless Edge `--dump-dom` for page smoke tests.

**Spec:** `docs/superpowers/specs/2026-12-21-thousand-places-design.md`

## Global Constraints

- No git in this folder: skip commit steps. Back up any file you replace wholesale into the scratchpad first.
- The site stays static files. It must work opened straight from disk (`file://`) and from a web server.
- Wikimedia requests:
  - User-Agent `WanderDoorPlaceBuilder/1.0`, no personal details.
  - At most 1 request in flight.
  - Retry 429/5xx with backoff, honouring `Retry-After`.
- `--count` defaults to 1000. The rough mix is Classics 38, sights about 450, nature about 350, beautiful spots about 150.
- Classic ids stay exactly as today: `kyoto, reykjavik, merzouga, machu-picchu, santorini, new-york, sundarbans, coxs-bazar, paris, giza, moraine-lake, mcmurdo, rio, male, sydney, whitehaven, grand-canyon, everest, manaus, serengeti, istanbul, bora-bora, zermatt, tromso, marrakech, ha-long-bay, petra, cape-town, ubud, venice, torres-del-paine, dubai, waikiki, atacama, hong-kong, lake-baikal, london, galapagos`. This order is also `OLD_ORDER`, used to migrate index-based stamps and old challenge codes.
- Photo filter:
  - `image/jpeg` only;
  - long side at least 1200 px;
  - width at least height;
  - reject when the file name or categories contain (case-insensitive) `map, flag, logo, plan, diagram, coat of arms, coat_of_arms, interior, portrait, aerial map, locator, seal, emblem, chart, drawing, painting, engraving, stamp, banknote, coin`.
- Country cap: `floor(count * 0.06)` per country (60 at 1,000). Classics count toward it but are never removed.
- Dedupe:
  - the same Wikidata QID;
  - or within 2 km with overlapping names, meaning a shared word of 4 or more letters after removing accents, case and these stop words: `the, of, de, la, le, lake, mount, national, park, falls, island, beach`;
  - the higher `fame` wins.
- Facts: the Wikipedia REST summary `extract`, cut to the first 1 or 2 sentences of at most 220 characters, at a sentence end. If the first sentence alone is longer than 220, the place is dropped.
- Photo URL: the Commons thumbnail 1280 px wide (`iiurlwidth=1280`). If the original is under 1280 px wide, use the original URL.
- Rank names (kept) with new thresholds:
  - Day-tripper 0
  - Backpacker 100
  - Explorer 400
  - Globetrotter 1200
  - Voyager 3000
  - Legend of the Door 7000

  Ranks never go down: `G.rankFloor` stores the highest rank index reached.
- XP = stamps×10 + right guesses×5 + badges×20. Stamps here means every stamped id, including ids no longer in the list.
- Quiz: a place is "famous" when it is `classic || fame >= 40`.
- localStorage keys:
  - unchanged: `wander-stamps` (now an array of id strings), `wander-score`, `wander-game`, `wander-muted`;
  - new: `wander-hidden` (an array of ids).

  Every read and write stays wrapped in try/catch.

## Review Focus

1. **An old player with index-based stamps** (`[7,0,23]`) loads the new version. They should see Cox's Bazar, Kyoto and Tromsø stamped, with XP, badges and rank kept, and no errors. Pinned in Task 3 (`migrateStamps`) and Task 4 (smoke scenario `migrate`).
2. **The page is opened from disk with `data/places.js` missing**, or a remote photo fails. The door still works on whatever it has: the Classics, or the drawn scene. Pinned in Task 4 (smoke scenario `no-data`) and Task 3 (`pickNext` skips failed ids).
3. **A share link** to an old challenge (`#guess-63z`), a new challenge, a Classic (`#kyoto`) or a removed or unknown id (`#nowhere`). Each opens the right place, or a random door with a note. Pinned in Task 3 (`decodeChallenge`) and Task 4 (smoke scenarios).
4. **The player hides places until a country set or the whole pool is empty.** Knocking still works: it falls back to visited places, and never loops or throws. Pinned in Task 3 (`pickNext` with everything hidden or visited).
5. **A rerun of the tool** after adding a blocklist entry. Every other existing id and its data stay byte-identical. Only the blocklisted place goes, and new ones fill up to `--count`. Pinned in Task 1 (`merge_append_only`).

---

### Task 1: Place-tool rules (pure Python)

**Files:**
- Create: `tools/places/__init__.py` (empty), `tools/places/rules.py`, `tools/requirements.txt` (`requests`, `timezonefinder`, `pytest`)
- Test: `tests/tools/test_rules.py`

**Interfaces:**
- Produces, in `tools/places/rules.py`:
  - `Place` is a `dict` with these keys:
    - `id`, `qid`, `name`, `country`;
    - `area` (an optional display country, Classics only);
    - `continent`, `lat`, `lon`, `tz`, `type`;
    - `themes` (a list), `fame` (an int), `fact`;
    - `photo` (a dict: `file`, `url` or `local`, `pos`, `artist`, `license`);
    - `classic` (a bool).
  - `slugify(name: str, taken: set[str]) -> str`: ASCII, lower case, hyphens; adds `-2`, `-3`… when the slug is taken.
  - `photo_ok(mime: str, width: int, height: int, filename: str, categories: str) -> bool`
  - `trim_fact(extract: str) -> str | None`
  - `same_place(a: Place, b: Place) -> bool`: the dedupe rule.
  - `dedupe(places: list[Place]) -> tuple[list[Place], list[tuple[Place, str]]]`: returns kept places and dropped places with a reason.
  - `cap_countries(places: list[Place], cap: int) -> tuple[list[Place], list[Place]]`: keeps the highest fame first; never drops a Classic.
  - `continent_for(country_continents: list[str], lat: float, lon: float) -> str`
  - `merge_append_only(previous: list[Place], candidates: list[Place], blocklist: set[str], count: int, cap: int) -> list[Place]`

- [ ] **Step 1: Write the failing tests** in `tests/tools/test_rules.py`:
  - `test_slugify_unique`: `slugify("Machu Picchu", {"machu-picchu"}) == "machu-picchu-2"` and `slugify("Tromsø", set()) == "tromso"`.
  - `test_photo_ok`:
    - `photo_ok("image/jpeg", 2000, 1300, "Lake_Bled.jpg", "")` is True;
    - False for `image/png`;
    - False for 1100×800;
    - False for 1000×1500;
    - False for file `"Bled_location_map.jpg"`;
    - False when categories contain `"Coats of arms of Slovenia"`.
  - `test_trim_fact`: two short sentences are both kept. A 150-character sentence followed by a 100-character one keeps only the first. A first sentence of 230 characters gives `None`. `"St. Peter's Basilica is huge. It is old."` does not cut at `"St."`.
  - `test_dedupe_same_qid_and_nearby_names`:
    - two places with the same `qid` → one is kept, the higher fame;
    - "Lake Bled" and "Bled Island" 800 m apart → one kept, via the shared word "bled";
    - "Lake Louise" and "Moraine Lake" 11 km apart → both kept.
  - `test_cap_countries_keeps_classics`: cap 2. Japan has 3 non-classics (fame 90, 50, 10) and 1 Classic (fame 5) → kept are the Classic and fame 90.
  - `test_continent_for`:
    - `(["EU","AS"], 53.5, 108.0) == "AS"`
    - `(["EU","AS"], 55.75, 37.6) == "EU"`
    - `(["AF"], 0, 0) == "AF"`
    - `(["AS","AF"], 28.5, 34.0) == "AS"` (Sinai east of 32.5°E)
  - `test_merge_append_only`:
    - Previous has a, b, c. Candidates have b′ (b with a changed fact), d, e, f.
    - With blocklist {c}, count 4 → the result is `[a, b, d, e]`: b is unchanged (not b′) and the order is previous first.
    - With an empty blocklist and count 2 → `[a, b, c]`: nothing is ever dropped to meet a smaller count.
  - `test_merge_blocklist_by_photo_file`: a blocklist line that equals a candidate's `photo.file` excludes that candidate.

- [ ] **Step 2: Run** `python -m pytest tests/tools/test_rules.py -q`. Expected: fails with `ModuleNotFoundError: tools.places.rules`. Add `tests/conftest.py`, which inserts the project root into `sys.path`.

- [ ] **Step 3: Implement** `tools/places/rules.py`:
  - Distances use haversine.
  - The multi-continent rule in `continent_for`:
    - Russia and Kazakhstan style (EU and AS): longitude at least 60 → AS.
    - AS and AF: longitude at least 32.5 → AS.
    - EU and AS for Türkiye or Cyprus: longitude at least 29.0 and latitude under 41.2 → AS.
    - NA and SA: latitude under 7.5 and longitude above -77.5 → SA.
    - Otherwise use the first in the order `EU AS AF NA SA OC AN`.

- [ ] **Step 4: Run** `python -m pytest tests/tools -q`. Expected: all pass.

### Task 2: Place sources, Classics and output (network)

**Files:**
- Create:
  - `tools/places/wiki.py`: HTTP, SPARQL, Commons, Wikipedia.
  - `tools/places/classics.py`
  - `tools/places/sources.py`
  - `tools/places/output.py`
  - `tools/build_places.py`: the command line.
- Create (generated):
  - `data/places.js`
  - `data/places-report.md`
  - `data/contact-sheet.html`
  - `data/blocklist.txt` (an empty file with a comment header)
  - `CREDITS.md` (regenerated from the data)
- Test: `tests/tools/test_output.py`

**Interfaces:**
- Consumes everything from Task 1.
- Produces:
  - `data/places.js`, with the format exactly `window.WANDER_PLACES=` + a JSON array + `;\n`:
    - Classics first, in `OLD_ORDER`, then all others.
    - The JSON is UTF-8 with `ensure_ascii=False` and no indentation, one place per line, so diffs stay readable.
  - In `wiki.py`:
    - `get(url, params) -> dict`
    - `sparql(query) -> list[dict]`
    - `image_info(files: list[str]) -> dict[str, dict]`: batched 50 at a time, `iiprop=url|size|mime|extmetadata`, `iiurlwidth=1280`.
    - `summaries(titles) -> dict[str, str]`
    - `geosearch(lat, lon, radius_m) -> list[dict]`
    - `category_files_with_coords(category, limit) -> list[dict]`
  - In `classics.py`: `classic_places() -> list[Place]`. The Classics are built from the current `js/data/places.js` values, copied into this module as data, because that JS file is deleted in Task 4.
    - Each Classic has `local: "images/places/<id>.webp"` and its `pos`, artist and licence.
    - `CLASSIC_QIDS` maps each id to the QID of what its photo shows, for example `paris → Q243` (the Eiffel Tower), `sydney → Q45178`, `rio → Q79961`, `london → Q41225`. Look each one up and check it.
    - `country` is the counting name. `area` holds the old label where it differs: `bora-bora` gets country "France" and area "French Polynesia". `mcmurdo` gets country "Antarctica".
  - In `sources.py`: `gather(count: int) -> list[Place]`, the candidates.
    - Each group has a list of direct `P31` classes, a `theme` and a scene `type`. Every query requires `P625`, `P18`, a single `P17` (places with more than one are skipped), an English Wikipedia article and at least 15 sitelinks. Results are ordered by sitelinks, with a per-group `LIMIT` of 3× the group's share.
    - Sights groups:
      - temple: Q842402, Q5393308, Q44539 → type city
      - castle: Q23413 → city
      - palace: Q16560 → city
      - ruins: Q109607, Q839954 → desert
      - old town: Q676050 → city
      - monument: Q4989906, Q570116 → city
      - bridge: Q12280 → city
      - UNESCO: `P1435 wd:Q9259` → theme from its class, else monument
    - Nature groups:
      - waterfall Q34038 → forest
      - lake Q23397 → mountain
      - mountain Q8502 → mountain
      - beach Q40080 → beach
      - island Q23442 → island
      - canyon Q150784 → desert
      - glacier Q35666 → ice
      - volcano Q8072 → mountain
      - cave Q35509 → forest
      - forest (national park) Q46169 → forest
      - desert Q8514 → desert
      - coast (fjord) Q45776 → ice
    - Beautiful spots:
      - Files come from `Category:Featured pictures of landscapes`, `Category:Quality images of landscapes` and `Category:Featured pictures of natural phenomena`, where they have coordinates.
      - Each is matched to the nearest English Wikipedia article within 5 km whose item has a single `P17` and is not an instance of: city Q515, a human settlement subclass list, building Q41176, station Q55488, stadium Q483110, street Q79007, office Q182060 or government building Q16831714.
      - The photo is the featured file itself. Fame is that item's sitelinks, capped at 15.
      - Theme and type come from the item's class if it matches a group, else `mountain/mountain`.
    - Country names use the English label of `P17`, except `Q148 → "China"`, `Q30 → "United States"`, `Q29999 → "Netherlands"`, `Q756617 → "Denmark"` and `Q43 → "Türkiye"`. Places on continent AN get country "Antarctica".
    - `tz` comes from `TimezoneFinder().timezone_at(lng=lon, lat=lat)`. A place with `None` is dropped.
    - Artist is the `extmetadata.Artist` value stripped of HTML. Licence is `LicenseShortName`. A place with neither is dropped.
  - In `output.py`:
    - `write_places_js(places, path)`
    - `read_places_js(path) -> list[Place]` (returns `[]` if the file is missing)
    - `write_report(stats, path)`
    - `write_contact_sheet(places, path)`: thumbnails 240 px wide, using the `url` with `1280px` swapped for `240px`, and the local file for Classics. Each tile shows the name and id, with a lazy-loading `img`.
    - `write_credits(places, path)`
  - `tools/build_places.py`:
    - `--count N` (default 1000) and `--dry-run` (prints stats, writes nothing).
    - Steps: read the previous list, gather, `merge_append_only`, write all outputs, then print `N places (X new, Y blocklisted, Z dropped by filters)`.

- [ ] **Step 1: Write the failing tests** in `tests/tools/test_output.py`:
  - `test_places_js_round_trip`: write 3 places, including a non-ASCII name "Tromsø", read them back, and check they are equal. Check the file starts with `window.WANDER_PLACES=[` and ends with `];\n`.
  - `test_read_missing_file_is_empty`.
  - `test_credits_lists_every_place`: write credits for 2 places, and check both names and the Commons file links appear.

- [ ] **Step 2: Run** `python -m pytest tests/tools -q`. Expected: the new tests fail with an import error.

- [ ] **Step 3: Implement** `output.py`, `classics.py`, `wiki.py`, `sources.py` and `build_places.py`, as in the Interfaces above.

- [ ] **Step 4: Run** `python -m pytest tests/tools -q`. Expected: all pass.

- [ ] **Step 5: Real run.** Run `pip install -r tools/requirements.txt`, then `python tools/build_places.py --count 1000`. Expected:
  - The output ends with `1000 places`, or at least 950 with a printed shortfall per group, which you then fix by raising the group limits and rerunning.
  - `data/places-report.md` shows no country above 60.
  - Run a second time: the output says `0 new` and `data/places.js` is byte-identical (check with `fc /b`, or compare file hashes with Python).

- [ ] **Step 6: Spot check.** Open `data/contact-sheet.html` in headless Edge and take a screenshot of the first 100 tiles. Look at it. If more than about 5 in 100 are clearly not "wow" (maps, signs, interiors), tighten `photo_ok`'s word list or a group's class list and rerun. Record what changed in the report.

### Task 3: Game rules module (pure JS)

**Files:**
- Create: `js/rules.js`, `tests/js/rules.test.js`

**Interfaces:**
- Produces, as globals in the browser and through `module.exports` when `typeof module!=='undefined'`:
  - `OLD_ORDER`: the 38 ids above.
  - `CN`: the continent names, as today.
  - `HOME = [23.8103, 90.4125]`
  - `RANKS`: as in Global Constraints.
  - `migrateStamps(raw: any[]) -> string[]`: numbers 0–37 map through `OLD_ORDER`; strings are kept; anything else is dropped; duplicates are removed.
  - `challengeCode(id: string) -> string`: FNV-1a 32-bit of the id, in base36, left-padded with `0` to 7 characters.
  - `decodeChallenge(code: string, places: Place[]) -> number`: the index into `places`, or -1.
    - A 7-character code is matched by `challengeCode`.
    - A shorter code is an old one: `n = parseInt(code,36)/7919 - 1`; an integer from 0 to 37 maps to `OLD_ORDER[n]`.
  - `pickNext(places, {stamps: Set<string>, hidden: Set<string>, failed: Set<string>, lastCountry: string|null, rankIndex: number, quiz: boolean, rand: () => number}) -> number`: returns -1 only when every place is hidden or failed.
    - The pool is the places not hidden, not failed and (unless `quiz`) not stamped. If that pool is empty, fall back to all places that are not hidden or failed.
    - Prefer places whose country differs from `lastCountry` when any exist.
    - Weight each place by `(fame + 5) ** alpha`, where `alpha = max(0.15, 1.1 - 0.2 * rankIndex)`.
  - `quizFor(places, i, rand) -> {kind: 'place'|'country', answer: string, options: string[]}`
    - For a famous place (`classic || fame >= 40`): 4 place labels, the right one plus 3 others from the same continent with different countries where possible.
    - Otherwise: 4 country names, the right one plus 3 others from the same continent found among the places. If fewer than 3 exist there, fill from other continents.
    - Options are shuffled with `rand`.
  - `searchPlaces(places, query, limit = 10) -> number[]`
    - Matching ignores accents and case, and checks the name, country and area.
    - Places whose name starts with the query rank before other matches; within each group, higher fame comes first.
    - An empty query returns `[]`.
  - `progress(places, stamps: Set<string>) -> {total, got, countriesVisited, continentsVisited, continents: [{code, got, total}], countries: [{name, got, total}], themes: [{name, got, total}], classics: {got, total}}`
    - `countries` includes only countries with `total >= 5` and is sorted by `got/total` descending, then by name.
    - `got` counts only ids that are in `places`.
  - `rankIndex(xp: number, floor: number) -> number`: the larger of `floor` and the highest rank whose threshold is at most `xp`.
  - `BADGES`: a list of `[id, name, rule text, test(ctx)]`, where `ctx = {stampCount, progress, score, G, stamps: Set}`. The rules:
    - Kept ids: `first, half, all, home, poles, far, night, glow, eye, roll, geo, set-AS … set-AN`.
      - `set-XX` becomes "Classic Asia set" and similar, about the Classics in that continent.
      - `half` becomes 19 Classics.
      - `all` becomes all 38 Classics and unlocks the golden door.
      - `home` is `["sundarbans","coxs-bazar"]`; `poles` is `["tromso","mcmurdo"]`.
    - New ids: `m10, m50, m100, m250, m500, m1000` (stamp counts); `c10, c25, c50, c100` (countries visited); `con7` (all 7 continents); `cset` (any country set complete); `theme10` (10 places of one theme).

- [ ] **Step 1: Write the failing tests** in `tests/js/rules.test.js`, using `node:test` and `assert`, loading `../../js/rules.js` with `require`:
  - `migrateStamps([7,0,23,"zermatt",7,99,null])` deep-equals `["coxs-bazar","kyoto","tromso","zermatt"]`.
  - `challengeCode("kyoto")` has length 7 and is stable across calls.
  - `decodeChallenge(challengeCode("petra"), places)` gives the index of `petra`.
  - `decodeChallenge(((26+1)*7919).toString(36), places)` gives the index of `petra` (the old format).
  - `decodeChallenge("zzzzzzz", places) === -1`.
  - `pickNext`:
    - never returns a hidden place (1,000 trials);
    - avoids `lastCountry` when it can;
    - returns a visited place when everything is stamped;
    - returns -1 when everything is hidden.
    - With `rankIndex: 0`, a place of fame 135 is picked more than 5× as often as a place of fame 15 (20,000 trials, seeded `rand`).
  - `quizFor`:
    - For a Classic: kind `place`, 4 unique options including the answer.
    - For a fame-10 place: kind `country`, 4 unique countries including its country.
  - `searchPlaces(places, "tromso")` returns Tromsø first; `searchPlaces(places, "")` returns `[]`.
  - `progress`: counts ids that exist only; the `countries` list excludes countries with fewer than 5 places.
  - `rankIndex(50, 3) === 3` and `rankIndex(7000, 0) === 5`.

  Use a fixture built from a small generated list of 40 places: the 38 Classics' ids, plus Japanese places to make a country with at least 5.

- [ ] **Step 2: Run** `node --test tests/js/`. Expected: FAIL, because `rules.js` doesn't exist.

- [ ] **Step 3: Implement** `js/rules.js`.

- [ ] **Step 4: Run** `node --test tests/js/`. Expected: all pass.

### Task 4: Page runs on place objects (data loading, ids, migration, hiding, links)

**Files:**
- Delete: `js/data/places.js`, after backing it up to the scratchpad.
- Modify:
  - `index.html`: script order becomes config, `data/places.js`, rules, util, sun, state, effects, sound, scene, panel, quiz, game, share, app.
  - `js/state.js`, `js/scene.js`, `js/panel.js`, `js/quiz.js`, `js/game.js`, `js/share.js`, `js/app.js`, `js/util.js`, `js/sun.js`, `js/sound.js`, `css/panel.css`.
- Create: `tools/smoke.py`
- Test: `tools/smoke.py` scenarios.

**Interfaces:**
- Consumes `window.WANDER_PLACES` from Task 2 and everything in `js/rules.js` from Task 3.
- Produces:
  - The global `PL`, an array of place objects. It is `window.WANDER_PLACES` if that is present; otherwise a built-in fallback of the Classics, kept in `js/rules.js` as `CLASSICS_FALLBACK`, generated by `tools/build_places.py` into a marked block.
  - `cur`: an index into `PL`.
  - `label(i)`: `name + ', ' + (area || country)`, without repeating the country.
  - `src(i)`: `photo.local` for Classics (or `WANDER_IMG[id]` in the offline file), else `photo.url`.
  - The state sets `stamps: Set<string>`, `hidden: Set<string>` and `failed: Set<string>`.
- Behaviour:
  - Every `P[i][k]` and `PH[i][k]` read becomes a place-object field.
  - `arrive(i)` stores the id.
  - Loading runs `migrateStamps`, then writes the result back.
  - A "Don't show me this again" button in the place panel (`data-hide`):
    - adds the id to `hidden` and saves it;
    - removes the id from `stamps`;
    - shows a toast "Hidden. You won't see it again." with an Undo button that lasts until the toast goes;
    - knocks the next door.
  - A preload error adds the id to `failed` and opens the door on the drawn scene.
  - Share and hash handling: place links are `#<id>`; challenges use `challengeCode`/`decodeChallenge`. An unknown id opens a random door and shows the toast "That place isn't behind the door any more. Here's another."
  - The intro text uses `PL.length`. When `PL` holds only Classics, it adds "The online version has 1,000 places." (the number comes from `CFG.onlineCount`, default 1000).

- [ ] **Step 1: Write `tools/smoke.py`.**
  - It copies `index.html` to `_smoke.html` with an error probe injected first in `<body>`. The probe collects `window.onerror` messages and resource load failures into `<pre id="probe">`.
  - It adds a scenario script that, after the given delay, appends `RESULT:` lines into the probe.
  - It runs `msedge --headless=new --disable-gpu --user-data-dir=<temp> --virtual-time-budget=8000 --dump-dom file:///…/_smoke.html#<hash>`.
  - It prints the probe text and exits 1 on any `ERR` or a missing expected `RESULT`.
  - It deletes `_smoke.html` afterwards.
  - Scenarios: `python tools/smoke.py [all|fresh|migrate|links|hide|no-data]`.
    - `fresh`: no errors; `PL.length >= 950`; the select or search exists.
    - `migrate`: a pre-script sets `localStorage['wander-stamps']='[7,0,23]'`; then `RESULT stamps=coxs-bazar,kyoto,tromso`.
    - `links`:
      - `#kyoto` gives `cur` as the index of kyoto;
      - `#guess-` plus the old Petra code gives a quiz on petra;
      - `#guess-` plus `challengeCode('venice')` gives a quiz on venice;
      - `#nowhere` gives `cur >= 0` and the toast text present.
    - `hide`: clicking `[data-hide]` puts the id in `localStorage['wander-hidden']` and moves `cur` on.
    - `no-data`: removes the `data/places.js` script tag in the copy; no errors; `PL.length === 38`.

- [ ] **Step 2: Run** `python tools/smoke.py all`. Expected: FAIL, because the page still uses `P`/`PH` and there is no `data-hide`.

- [ ] **Step 3: Refactor** the page files as described in the Interfaces.

- [ ] **Step 4: Run** `python tools/smoke.py all` and `node --test tests/js/`. Expected: all pass.

### Task 5: Passport, badges and ranks at 1,000 places

**Files:**
- Modify: `index.html` (passport markup), `js/game.js`, `css/panel.css`
- Test: `tools/smoke.py` scenario `passport`

**Interfaces:**
- Consumes `progress`, `BADGES`, `rankIndex` and `RANKS` from Task 3.
- Produces the passport, in this order:
  1. The summary line: `S stamps · C countries · K of 7 continents`.
  2. Continent bars: one row per continent, with the name, a bar and `got of total`.
  3. **Classics**: the existing 38-slot grid, grouped by continent, as today.
  4. **Countries**: the top 12 rows, `Japan 4 of 31` with a bar, then a `Show all N countries` toggle button.
  5. **Themes**: rows sorted by `got`, highest first.
  6. **Recent stamps**: the last 30 ids, newest first, as stamp buttons that revisit.
  7. **Badges**: the grid as today.

  `hudDraw` uses `rankIndex(xp(), G.rankFloor)`, updates `G.rankFloor` and saves it. The rank-up toast fires only when the index rises above the previous floor.

- [ ] **Step 1: Add smoke scenario `passport`.**
  - Pre-script sets 120 stamps: the first 120 ids from `WANDER_PLACES`, and the game state `{"badges":["all"],"rankFloor":5}`.
  - Expected:
    - `RESULT rank=Legend of the Door` (the floor holds);
    - the summary contains `120 stamps`;
    - the countries list shows 12 rows before the toggle;
    - the `m100` badge has class `got`.

- [ ] **Step 2: Run** `python tools/smoke.py passport`. Expected: FAIL.

- [ ] **Step 3: Implement** the passport, badges and ranks.

- [ ] **Step 4: Run** `python tools/smoke.py all`. Expected: PASS. Then take a desktop and a phone-width (390 px, iframe wrapper) screenshot of the passport and look at both. Check that no row overflows and that the phone layout stays one column.

### Task 6: Quiz kinds and the search picker

**Files:**
- Modify: `index.html` (replace `<select id="pick">` with `<div class="find"><input type="search" id="find" placeholder="Search 1,000 places…" aria-label="Find a place" autocomplete="off"><ul id="findList" role="listbox"></ul></div>`), `js/quiz.js`, `js/app.js`, `css/door.css`
- Test: `tools/smoke.py` scenarios `quiz`, `search`

**Interfaces:**
- Consumes `quizFor` and `searchPlaces`.
- The quiz:
  - The heading is "Where did the door open?" for kind `place`, and "Which country is this?" for kind `country`.
  - The answer check compares the option text with `quiz.answer`.
  - After answering, the reveal is as today.
- The search:
  - Typing shows up to 10 matches as `<li role="option">` items with the label, plus the country in a muted style.
  - Up and Down move the selection, Enter opens it, Escape clears.
  - Clicking an item opens it and clears the box.

- [ ] **Step 1: Add smoke scenarios.**
  - `quiz`: open a challenge for a fame-under-40 place, found by the pre-script from `WANDER_PLACES`. Expected: `RESULT heading=Which country is this?` and 4 buttons.
  - `search`: type `kyo` and dispatch `input`. Expected: the first `li` contains `Kyoto`. Dispatching Enter then gives `cur` as the index of kyoto.

- [ ] **Step 2: Run** these scenarios. Expected: FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `python tools/smoke.py all`. Expected: PASS.

### Task 7: Builds and docs

**Files:**
- Modify: `tools/build_offline.py`, `tools/build_web.py`, `README.md`
- Test: build commands, plus a smoke test of both outputs.

**Interfaces:**
- `build_offline.py`:
  - Inlines `data/places.js` with only the entries where `classic` is true (read through `tools.places.output.read_places_js`), and embeds their WebP photos as today.
  - Sets `window.WANDER.onlineCount` to the full count.
- `build_web.py`:
  - Adds `data/places.js` to `COPY`, versioned with `?v=` like the scripts.
  - Does not copy the report, contact sheet or blocklist.
- `README.md`:
  - Replace the "Add a place" section with "Grow the list": run `python tools/build_places.py --count 5000`; block a bad photo by adding its id or file name to `data/blocklist.txt` and rerunning.
  - Add the new files to the folder map.
  - Mention the test commands: `python -m pytest tests/tools`, `node --test tests/js/`, `python tools/smoke.py all`.

- [ ] **Step 1: Add a `--page` option to `tools/smoke.py`**, so it can run its scenarios against `dist/The Wander Door (offline).html` (only `fresh` and `links`, expecting `PL.length === 38`) and against `dist/web/index.html`.

- [ ] **Step 2: Run** `python tools/build_offline.py` and `python tools/build_web.py`, then the smoke tests on both outputs. Expected:
  - The offline file is about 7.5 MB and passes.
  - `dist/web` is about 6.5 MB and passes.
  - `python -m pytest tests/tools -q`, `node --test tests/js/` and `python tools/smoke.py all` pass.
