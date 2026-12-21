# The Wander Door

Knock, and a magic door opens onto one of about 1,000 real places on Earth: famous sights, waterfalls, lakes, mountains, temples and spots that are simply beautiful. Each opens on a real photo, shaded for where the sun is there right now, with the local time, a fact and links to Street View and a map.

It is also a game, played in one room. The door stands in the middle. On the wall are a tear-off calendar (the daily door), a key rack (keys and today's quests), a framed map (the atlas), a medal case (badges) and your passport on a shelf; click one to open its page. The place you visit is pinned beside the door as a postcard.

- **Passport:** it opens like a real passport, two facing pages sewn into a burgundy cover. The first spread is the holder page, with a photo, your rank, a signature and two machine-readable lines, and the endorsements you have earned. Every new place is an immigration stamp, one of seven kinds (round, cogged, box, ticket, oval, octagon, hexagon), pressed in rubber-stamp ink with rough edges, uneven pressure and the odd double strike, and dated as a border stamp would be. Each continent has a spread; stamp all its Classics and the page gets a large seal.
- **The 38 Classics:** the door's first, hand-picked places, with a set for each continent.
- **Daily door:** one place a day, the same for everyone, played as a guess. The share text gives your result without the answer.
- **Quests and keys:** three small quests a day, one key each. Three keys open a themed door (Volcano, Night City, Lost Temple) that only leads to its own kind of place.
- **Guess the place:** four choices and up to two hints. A right answer is worth 15 XP with no hint, 10 with one, 5 with two.
- **Rare places:** a few places are rare. Their door is painted sea green and rings a bell instead of creaking, and their stamp is gold.
- **Day streak:** open a door each day. One missed day a week is forgiven.
- **XP and ranks:** you earn XP and rank up from Day-tripper to Legend of the Door. Ranks never go down.
- **Badges:** 37 to unlock, from your first knock to 1,000 stamps.
- **Golden door:** a reward for collecting all 38 Classics.
- **Search:** type a name to open any place.
- **Don't show me this again:** hides a place for that player.
- **Share links:** open a friend straight onto a place, or challenge them to guess it.

Streaks, quests and the daily door use the player's own date. The daily door comes from the famous places in the full list, or from the Classics in the offline file, so it is the same for everyone using the same version.

## Run it

Open `index.html` in a browser. Nothing needs installing. Progress is saved in the browser (localStorage). The Classics' photos are in this folder; every other photo loads from Wikimedia Commons, so the full list needs internet.

Running a local server instead also works, for example `python -m http.server` in this folder, then open http://localhost:8000.

## Folder structure

```
index.html                 the page: markup, then the styles and scripts below
css/
  fonts.css                Fraunces and Instrument Sans, from fonts/
  base.css                 colours, type, shared controls
  door.css                 the room (wall, floor, HUD), the painted door and its themes, the things on the wall, the postcard, the book that opens over the room, level up and +XP
  panel.css                place panel, quiz and hints, Today, the paper passport and stamps, badges, pop-ups, dialogs
js/                        plain scripts, loaded in this order (no build step)
  config.js                settings: share address, live Google embeds, phone share menu
  classics.js              the 38 Classics, used when data/places.js is missing (written by build_places.py)
  rules.js                 game rules with no page access: picking the next door, quiz, hints, daily door, streaks, quests, themed doors, stamps, ranks, badges
  util.js                  small helpers (dates, distance, storage, escaping)
  sun.js                   sun position, used for day, night, golden hour and polar night
  state.js                 page elements and saved progress
  tabs.js                  opening and closing the book (Today, Passport, Badges, Atlas) from the things on the wall
  effects.js               pop-up messages and confetti
  sound.js                 knock, creak, the rare-door bell and place sounds (all synthesised)
  scene.js                 photo behind the door, plus the drawn fallback scene
  panel.js                 the place panel beside the door
  quiz.js                  Guess the place: four choices and two hints
  passport.js              the passport: holder page, visa spreads and ink stamps (the ink filters are in index.html)
  today.js                 the daily door, quests, keys, themed doors and the day streak
  room.js                  draws the things on the wall, the rising +XP, keys landing on the rack, and level up
  game.js                  stamps, XP, ranks, badges, goals, door paint, golden door, reset
  share.js                 share links and the share dialog
  app.js                   opening the door, event wiring, start-up
data/
  places.js                the full place list (written by build_places.py, never edit by hand)
  blocklist.txt            places to leave out, one per line
  places-report.md         what the last build found: counts by continent, country and kind
  contact-sheet.html       every photo as a thumbnail, to look the list over
fonts/                     the two web fonts (woff2, Latin subset)
images/places/<slug>.webp  the Classics' photos, loaded only when their door opens
source/photos/             the original photos from Wikimedia Commons
favicon.svg                tab icon
images/share.jpg           link-preview picture
tools/build_places.py      builds data/places.js from Wikidata, Wikipedia and Wikimedia Commons
tools/places/              its parts: the 38 Classics, sources, rules, output
tools/build_web.py         builds dist/web/, the folder you upload to your domain
tools/build_offline.py     builds the single-file offline version
tools/smoke.py             opens the page in headless Edge and checks it works
tests/                     unit tests for the place tool (pytest) and rules.js (node)
dist/                      build output
CREDITS.md                 photographer and licence of every photo
```

## Offline single file

```
python tools/build_offline.py
```

This writes `dist/The Wander Door (offline).html` (about 7.5 MB). It holds the 38 Classics with their photos, plus the styles, scripts and fonts. It works with no internet and no other files, so you can send it to someone as one file. The full list stays online, because its photos come from Wikimedia Commons. Rebuild it after changing anything.

## Share links

Links look like `…#kyoto` to open a place, or `…#guess-0k3x9ab` for a guessing challenge. The challenge code hides the answer. Links made by the 38-place version still work. A link to a place that has since been removed opens another place and says so. Links are built from `shareUrl` in `js/config.js`, or from the page's own address when that is empty.

## Put it on your own domain

The game is a static site: plain files, no server code, no database. Any web host works.

1. Build the upload folder, using your real address:

   ```
   python tools/build_web.py --site https://yourdomain.com
   ```

   This writes `dist/web/`, which holds only what the site needs. It needs `data/places.js`, so run `build_places.py` once first (see below).

2. Upload **everything inside** `dist/web/` to your site's public folder (often `public_html` or `www`). Pick whichever fits how you host:
   - **Shared hosting with cPanel:** use File Manager or FTP, and upload into `public_html`.
   - **Netlify (how this site is published):** connect the GitHub repository in Netlify ("Add new site" > "Import an existing project"). `netlify.toml` already tells it to run `build_web.py` and publish `dist/web`, so leave the build settings empty. Every push to `main` then rebuilds and publishes the site, and you can skip step 1. Add your domain under Domain settings. To publish without Git instead, build `dist/web` yourself and drag it onto app.netlify.com/drop.
   - **Cloudflare Pages:** create a project, choose "Upload assets", upload `dist/web`, then add a custom domain.
   - **GitHub Pages:** push the contents of `dist/web` to a repository, turn on Pages, and set the custom domain.

3. Turn on HTTPS. Most hosts do this for free. Copying links and the phone share menu only work over HTTPS.

**Share links:**
- They use whatever address the page is opened at, for example `https://yourdomain.com/#kyoto`. Nothing needs setting.
- To force one address (for example always `www.`), set `shareUrl` in `js/config.js` and rebuild.

**Link previews:** with `--site`, a shared link shows a preview card with `images/share.jpg` in WhatsApp, Facebook, X and others. Every link shows the same card, because the part after `#` never reaches the server.

**Updating the site:** change the files in the main folder, run the build again and re-upload `dist/web/`. Each stylesheet and script link carries a version code, so visitors get the new version instead of an old cached copy.

## Grow the list

```
pip install -r tools/requirements.txt
python tools/build_places.py --count 2000
```

This asks Wikidata, Wikipedia and Wikimedia Commons for well-known sights, natural wonders and beautiful-spot photos, and writes `data/places.js`, `js/classics.js`, `CREDITS.md`, a report and a contact sheet. It takes about an hour for 1,000 places, because it is polite to those servers.

- **The list only grows.** Every place already in the list stays, with the same id, so nobody loses a stamp and old links keep working. Running it again with the same `--count` adds nothing.
- **To remove a place,** add its id, Wikidata id (Q…) or photo file name to `data/blocklist.txt` and run it again. That is the only way a place leaves the list.
- **Photos are filtered automatically:** no maps, diagrams, logos, black-and-white or small pictures. Open `data/contact-sheet.html` to look the list over.
- **No country takes more than 6%** of the list, so the door doesn't keep opening in the same few countries.

Then rebuild and re-upload the website.

## Tests

```
python -m pytest tests/tools -q          # the place tool
node --test "tests/js/*.test.js"         # game rules
python tools/smoke.py                    # the page itself, in headless Edge
python tools/smoke.py --page "dist/The Wander Door (offline).html" fresh links-place hide
```

## Credits

Photos are from Wikimedia Commons; see [CREDITS.md](CREDITS.md). Fonts are Fraunces and Instrument Sans, SIL Open Font License 1.1.
# Anywhere-Door
