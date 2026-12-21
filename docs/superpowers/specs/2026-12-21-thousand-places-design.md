# The Wander Door: 1,000 places

## Intent

The door should feel like the whole world: rarely repeat, keep surprising, keep people knocking. Today it has 38 hand-picked places. This grows it to about 1,000 places, gathered automatically:
- famous tourist sights;
- natural beauty (waterfalls, lakes, mountains, beaches, canyons, glaciers);
- beautiful spots that few tourists know.

The site is hosted on the owner's own domain as plain static files (see README "Put it on your own domain"). The same tool should later be able to grow the list to 5,000 or 10,000 just by being run again with a bigger target.

## Goals

- Have about 1,000 places, each with:
  - name, country and continent
  - coordinates and time zone
  - a one-line fact
  - a good photo with its credit
- Make every door a "wow". A weak photo (map, logo, sign, diagram, grey snapshot) is a defect.
- Keep the 38 hand-picked places as the **Classics** set, unchanged: same photos, crops, facts and ids.
- Rework the game so it makes sense at 1,000 places: passport, sets, badges, ranks, quiz and picker.
- Keep existing players' progress: stamps already collected stay collected.
- Make the place list rebuildable with one command, so it can grow later.

## Non-goals

- 10,000 places now. 1,000 now; the tool takes a target count.
- Accounts, logins, global leaderboards or any server code. It stays static files.
- Storing the 1,000 photos on the owner's host.
- Changing the home city (stays Dhaka) or the look of the page beyond what the new passport and picker need.
- Thousands of places in the offline single file.

## Anti-goals (would be a failure even if it works)

- Doors opening on ugly or misleading photos: maps, flags, logos, floor plans, portraits, museum objects, blurry or tiny images.
- The same place twice under different names, or five doors in a row in one country.
- Mundane places: office buildings, train stations, ordinary streets, government buildings, sports stadiums.
- Breaking existing share links (`#kyoto`, `#guess-…`) or wiping anyone's stamps.
- Missing photo credits. Most licences require them.

## Constraints

- Static hosting only. All data is precomputed by a build tool.
- Photos load straight from Wikimedia's servers (upload.wikimedia.org thumbnails). This is free and permitted, and keeps the credit link. The 38 Classics keep their local `images/places/*.webp`.
- The offline single file (`tools/build_offline.py`) holds only the 38 Classics, with photos embedded. It must still work with no network.
- The build tool is Python (already used for `tools/`). Extra packages are fine for the tool only (for example `requests`, `timezonefinder`) and are listed in `tools/requirements.txt`. The site itself has no dependencies.
- Wikimedia APIs need a descriptive User-Agent (`WanderDoorPlaceBuilder/1.0`, no personal details) and polite rate use. The Wikidata query service is slow on subclass walks (`P31/P279*`). Use direct `P31` lists of classes, or several small queries.

## Approaches considered

1. **Hand-curate 1,000** the way the 38 were done. This gives the best quality, but it's weeks of work and can't grow. Rejected.
2. **Wikidata only, ranked by fame** (number of Wikipedia languages). This is easy and scales, but it favours cities and buildings and misses beautiful places that are not famous. It also gives no signal of photo quality.
3. **Chosen: several sources, then filtering.** The sources are:
   - Wikidata sights and natural features, ranked by fame;
   - Wikimedia Commons photos rated "featured" or "quality" that carry a location, for the beautiful little-known spots;
   - the 38 Classics.

   All of them go through photo and duplicate filters, with a per-country cap. This is more work in the tool, but it is the only option that covers "beautiful, not touristy" and keeps photo quality high.

Photos come from Wikimedia, linked rather than self-hosted. 1,000 photos is about 150 MB and 10,000 is about 1.5 GB, which is too much for typical hosting. Linking costs nothing and keeps the credits.

## The design

### Place data

`tools/build_places.py --count 1000` writes `data/places.js`. This is a script that sets `window.WANDER_PLACES`, not a JSON file, so `index.html` still works when opened straight from disk, where fetching a JSON file fails. (Builder's call.)

**Reruns only add (builder's call).** The tool reads the previous `data/places.js`:
- Every existing id keeps its slug and its data.
- New places fill only the extra slots up to `--count`.
- The only removals are entries named in `data/blocklist.txt`.
So a rerun at 5,000 never renames or drops a place a player has stamped. If an id does disappear (blocklisted), its stamp stays saved: it still counts toward XP and stamp milestones, but not toward any set, and it is not shown.

**Places are sights, not whole cities (builder's call).** A city appears through its landmark (the Eiffel Tower, not Paris), as the Classics already do; settlements are not queried. Each Classic is mapped to the Wikidata item of what its photo shows (Eiffel Tower, Sydney Opera House, Christ the Redeemer, Elizabeth Tower, Times Square…), and those items are excluded from the other sources, so the same view never appears twice.

**Country (builder's call):**
- A place's country is Wikidata's country (P17) when it has exactly one value.
- Places with several or disputed values are skipped, so no quiz answer depends on a contested border.
- The Classics are relabelled the same way for counting and the quiz (Bora Bora counts as France, Hong Kong as China), while their display names stay as they are.

- **Classics:** the 38 come first, copied from `js/data/places.js`, which is then retired.
- **Every place has:**
  - `id`: a stable slug, unique. Classics keep their current slugs (`kyoto`, `coxs-bazar`…).
  - `name`, `country`, `continent` (`AS EU AF NA SA OC AN`).
  - `lat`, `lon`, and `tz`, the IANA time zone, worked out from the coordinates at build time.
  - `type`: one of the 8 existing scene types (`city beach island mountain desert savanna ice forest`). It drives the sounds and the drawn fallback scene.
  - `themes`: 1–2 of a fixed list: waterfall, lake, mountain, beach, island, desert, glacier, canyon, forest, volcano, cave, coast, city, old town, temple, castle, ruins, palace, bridge, monument.
  - `fame`: the number of Wikipedia languages; Commons-only spots get a low default.
  - `fact`: the first one or two sentences of the English Wikipedia summary, up to about 220 characters, cut at a sentence end.
  - `photo`:
    - the Commons file name;
    - a thumbnail URL 1280 px wide (a standard Wikimedia thumbnail width, so it is served from cache);
    - the photographer as plain text and the licence;
    - for Classics, a local file and crop position instead of the URL.
  - `classic`: true for the 38.
- **Sources and rough mix:**
  - Classics: 38.
  - Famous sights, about 450: UNESCO World Heritage sites, tourist attractions, landmarks, temples, castles, ruins and old towns, ranked by fame.
  - Natural beauty, about 350: waterfalls, lakes, mountains, beaches, islands, canyons, glaciers, volcanoes, caves and national parks.
  - Beautiful spots, about 150: Commons featured/quality pictures of landscapes and nature that carry coordinates. Each is matched to the Wikidata item or Wikipedia article nearest the photo's location, for the name and fact. If no named place lies within a few km, the photo is skipped.
- **Filters:**
  - Every place needs coordinates, a photo and an English Wikipedia article.
  - Photos must be JPEG, at least 1,200 px on the long side and landscape or square. Drop any file whose name or categories suggest a map, flag, logo, plan, diagram, coat of arms, interior detail, portrait or aerial map.
  - Drop duplicates: the same Wikidata item, or two places within 2 km of each other with overlapping names. Keep the more famous one.
  - Cap any one country at about 6% of the list (60 of 1,000), so the list spreads around the world.
  - Exclude mundane classes: buildings in general, stations, stadiums, streets, offices, government buildings.
- **Shipping (owner's decision):** the 1,000 go live on the automatic filters alone; there is no human review before launch. Done means the tool runs end to end and the page works. Bad photos are fixed later: the owner adds them to the blocklist and reruns, and players can hide a place for themselves.
- **Reports:** the tool also writes `data/places-report.md`. It lists counts by source, country and theme, plus what each filter dropped, so a human can skim it and rerun. It also writes a contact sheet (`data/contact-sheet.html`: every photo as a small thumbnail with its name), so a human can spot bad photos fast. A `data/blocklist.txt` of ids or file names to exclude is applied on the next run.

### Loading in the page

- The site fetches `data/places.json` at start-up, about 0.5 MB, smaller compressed. The door is usable at once with the Classics while the full list loads.
- The offline build embeds only the Classics, and says in the intro that the online version has 1,000 places.
- Photos are still preloaded one door ahead, as today. If a remote photo fails, the drawn scene stays (existing behaviour), and the place is skipped in future knocks for that session.

### Game at 1,000 places

- **Stamps** are stored by place `id`, not list position. On first load, old index-based stamps are converted to Classic ids, using the old 38-place order. Score, streak, badges and the golden door are kept.
- **Knocking:**
  - A random unvisited, not-hidden place, weighted by fame.
  - At low ranks it leans to famous places; the weighting flattens as the player ranks up.
  - The next door is never in the same country as the last one, where possible.
- **Passport:**
  - A summary line: stamps, countries visited, continents.
  - Continent progress bars (`Asia 23 of 260`).
  - **Country sets**: every country with at least 5 places, sorted by progress (`Japan 4 of 31`). Show the top 12, with "show all".
  - **Theme sets** (`Waterfalls 3 of 48`).
  - **Recent stamps**: the last 30, clickable to revisit.
  - The **Classics** set (38) keeps its own row. Completing it unlocks the golden door, as before.
- **Badges** (the old ones are kept where they still make sense):
  - Stamp milestones at 1, 10, 50, 100, 250, 500 and 1,000.
  - Countries at 10, 25, 50 and 100.
  - All 7 continents.
  - Complete any country set.
  - Complete the Classics.
  - Theme collector: 10 places of one theme.
  - The existing ones: Night owl, Golden hour, Long haul, Home soil, Ends of the Earth, and the three quiz badges.
- **Ranks never go down (builder's call).** A player keeps the highest rank they have reached, saved as a floor, so a current Legend stays a Legend after the thresholds stretch.
- **Ranks** keep the names, with XP thresholds stretched so 1,000 places is a long road. Legend of the Door should take roughly 600 or more stamps.
- **Guess the place:**
  - Famous places (Classics, or fame above a threshold) keep "Where did the door open?" with 4 place names from the same continent.
  - Lesser-known places ask "Which country is this?", with 4 countries: the right one plus neighbours or same-continent countries.
  - Scoring and streaks as today.
- **"Don't show me this again"** button in the place panel. It hides the place for that player (saved in the browser), removes its stamp if any, and goes to the next door. It's the player's own fix for a bad photo.
- **Picker:** the 1,000-option dropdown becomes a search box. The player types part of a place or country name and picks from up to 10 matches.
- **Share links:**
  - Place links stay `#<id>`.
  - Challenge links become `#guess-<code>`, where the code is a short hash of the id, so it doesn't change when the list is rebuilt. Old `#guess-…` codes made from the 38-place index still open the right Classic.
  - Links to an id that no longer exists open a random door with a short note.

## Left to the builder

- The exact Wikidata classes and queries per source, the fame threshold, and the weighting formula.
- The photo-quality heuristics beyond those listed.
- How the per-theme and per-type mapping is derived from Wikidata classes.
- The passport layout details within the existing look, the badge XP values and the exact rank thresholds.
- Whether `places.json` is one file or split.
- Testing approach. At minimum:
  - the tool runs end to end;
  - the report and contact sheet are produced;
  - the page loads with no script errors, online and offline;
  - old stamps and old links still work.
