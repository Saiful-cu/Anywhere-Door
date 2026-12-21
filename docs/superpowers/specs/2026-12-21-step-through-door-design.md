# The Wander Door: step through the door

Implementation spec for the first release of the immersive blueprint ("The Wander Door — Complete Product Development Blueprint", Modules A and B and the blueprint's MVP). It is written for the developers who will build it.

## Intent

Today the door opens onto a photo. This release lets you **walk through the doorway and stand in the place**: look around in 360°, hop between a few viewpoints, and come back to the room. Everything the game already has (passport, stamps, keys, quests, daily door, guessing, badges, ranks, share links, the offline file) stays and keeps working.

**The test for this release** comes from the blueprint itself. A new visitor, with no account, searches for a place or knocks, walks through, and is standing somewhere real and looking around within 30 seconds. They can then save it to their passport.

**The most important measure** is successful journeys per player: the door opened, the player stepped through, a real view loaded, and the player stayed at least 20 seconds.

## Decisions already taken

- **Imagery: hybrid.**
  - Real 360° panoramas from Wikimedia Commons, curated per place. These come from the same pipeline that already supplies the photos.
  - Google Street View through Google's official embed.
  - The existing photo as the last fallback.
  - 3D environments are for later phases.
- **Platform: desktop and mobile web first.** VR comes later, as an add-on.
- **Approach: upgrade the existing app without losing features.** This release keeps today's setup: plain scripts, no build step, static hosting on Netlify, progress saved in the browser. A React/TypeScript and backend rebuild is not part of it.

## Goals

- **Walk through.** After the door opens, one click, tap or Enter walks you through the doorway into a full-screen view of the place.
- **A real view, every time.** Use the best view available, in this order:
  1. a curated 360° panorama;
  2. Google Street View;
  3. the photo, with a slow pan.
  The player never sees a grey or empty box.
- **Look around.** Drag, swipe, arrow keys and zoom. Hop between up to 4 viewpoints at one place.
- **Hide the controls.** One key hides every control, leaving only the view.
- **At least 100 places with a reviewed 360° panorama,** all 38 Classics among them wherever Commons has a good one.
- **Honest labels.** Every view says what it is (360° photo, Google Street View, or photo) and who made it, with its licence.
- **Rewards for exploring.** A new "Explored" mark and XP go to players who actually look around, not just to those who arrive.
- **Works everywhere.** Mouse, touch and keyboard; screen readers; reduced motion; slow connections.

## Non-goals (this release)

- Accounts, login, syncing across devices, leaderboards, any server code.
- The 3D globe, the AI companion, multiplayer rooms, time travel, VR / WebXR.
- A Three.js 3D door. The painted CSS door already knocks, opens and creaks, and this release animates the walk *through* it. A modelled door comes later as an isolated module.
- Google's Street View Tiles API with a custom tile viewer, and Photorealistic 3D Tiles. Both are paid and metered, and the free official embed covers this release.
- Our own 360° photography.
- A full interactive mini map. A small "where am I" locator stands in (see Explorer screen).
- An analytics provider. Events are defined, and sending them is a no-op hook until the owner picks a provider (see Analytics).

## Anti-goals (a failure even if it works)

- Implying a view is live. The current "Street View (live)" label goes.
- A blank, grey or broken view after stepping through.
- Losing or duplicating anyone's stamps, or breaking `#kyoto` and `#guess-…` links.
- In guess mode, the view giving away the answer. Google's embed shows place names and addresses, so it is held back until the player has answered.
- A slower first page load. The viewer and panoramas load only when the player first steps through.
- Using Google outside its terms. That means no unofficial embed addresses and no storing of Google panorama IDs or imagery.
- Missing credits for Commons panoramas, most of which are CC BY-SA.

## Constraints

- Plain scripts loaded in order from `index.html`, sharing globals. No bundler and no npm dependencies for the site. Pure rules live in `js/rules.js` (Node-tested); page code lives in the other files. New code follows the same pattern.
- **Static hosting.** `tools/build_web.py` copies a fixed list of paths into `dist/web/`, and Netlify runs it on every push to `main`.
- **The offline single file** (`tools/build_offline.py`) inlines every `<script src>` and drops `data/places.js`. It must keep working with no network. Offline, stepping through shows the photo view only.
- Progress is saved in `localStorage` under `wander-*` keys (`js/state.js`). New keys follow the pattern, and any change must migrate old saves.
- The build tools are Python. Wikimedia requests use the existing polite client (`tools/places/wiki.py`: User-Agent, cache, rate gap).
- **Commons images are hotlinked.** `thumb.wikimedia.org` sends `Access-Control-Allow-Origin: *` (checked), so panoramas load as WebGL textures. Thumbnails only come in standard widths; 3840 and 1920 are used here.
- **Google Maps Platform** (checked against Google's pricing pages on 2026-12-21):
  - The Maps Embed API, including Street View mode, is free with unlimited use, but needs an API key.
  - The Street View metadata endpoint ("is there imagery here?") is free and uses no quota. It answers browsers directly (it sends `Access-Control-Allow-Origin: *`).
  - Google requires a billing account on the project even for free use.
  - Panorama IDs are temporary and must not be stored.

## Approaches considered

### 1. Stack

| Option | Trade-off |
|---|---|
| **Keep today's setup (chosen)** | Everything this release needs runs in the browser. It ships in weeks, and the offline file, the saved stamps and the share links stay. |
| Move to React + TypeScript + Node + Postgres now | Matches the blueprint's architecture and suits later multiplayer, AI and sync. But the first month goes on rebuilding features that already work before any immersion ships, and the offline file would probably go. |

A backend (Supabase was already considered; see `.gitignore`) comes with accounts in a later phase. It can be added beside the static site without rewriting it.

### 2. Real-world imagery

| Option | Trade-off |
|---|---|
| Street View Tiles API + our own tile viewer (the blueprint's first choice) | Fullest control, but metered ($2 / 1,000 after 100k), needs session handling, and means building a tile renderer. Coverage is thin at natural sites, which are most of our list. |
| **Commons panoramas + official Street View embed (chosen)** | Free. Commons covers nature and landmarks and has credits built in. The embed covers streets and cities. The embed can't be styled or listened to, but nothing in this release needs that. |
| Street View embed only | Simplest, but grey at many natural places, and it can't be used during a guess. |

### 3. 360° viewer

| Option | Trade-off |
|---|---|
| **Pannellum 2.5.7 (chosen)** | MIT, about 60 kB, no dependencies, one script and one stylesheet. It handles equirectangular images, touch, keyboard, zoom, device orientation and fullscreen. 2.5.7 (Feb 2026) is a security release. |
| A custom Three.js sphere viewer | More control, but we would have to rebuild touch, inertia, keyboard and accessibility handling that Pannellum already has. Three.js is worth adding when the 3D door or environments arrive. |
| Photo Sphere Viewer | Capable, but larger and ships as ES modules with a three.js peer, which is awkward without a bundler. |

## The design

### Journey

1. **Room.** The player knocks, or searches for and picks a place. The door knocks, opens and shows the place through the doorway, as today. The postcard beside the door fills in, as today.
2. **Doorway.** The hint under the door now reads "Step through". Clicking or tapping the doorway, pressing Enter on it, or pressing the new **Step through** button on the postcard all walk the player in. The **Knock** button still opens a new door. Clicking the open doorway no longer knocks again; it steps through.
3. **Walk-through (about 0.9 s).** The view grows from the doorway's rectangle to the full screen while the door frame scales past the camera and fades. Footsteps play, then the place's ambience swells. With reduced motion, this is a 150 ms crossfade and there are no footsteps.
4. **Explorer.** The player looks around, hops between viewpoints, and opens the place card. After the "explored" condition is met, the Explored toast shows.
5. **Leave.** **Back to the room** (or Esc) reverses the walk-through. **Knock again** leaves the place, walks back and knocks: the door closes and opens somewhere new, keeping the ritual.

The stamp is still given when the door opens (`arrive()`), exactly as today, so nothing about collecting changes.

While the door is open in the room, the best view for the place is fetched in the background (see "Choosing the view"), so stepping through is instant on a reasonable connection.

### Choosing the view

`views(i)` returns the views for place `i`, best first:

1. Each curated Commons panorama for the place, from `data/views.js`, in curated order, up to 4.
2. Google Street View, when all of these hold:
   - a Maps key is configured;
   - the page is online;
   - the player isn't in an unanswered guess;
   - the free metadata check finds outdoor imagery within 100 m of the place. Call `…/streetview/metadata?location=lat,lon&radius=100&source=outdoor&key=…`. Keep the result in memory for the visit only.
3. The photo (always present).

The explorer opens on the first view that loads. A failure always falls through to the next view and never shows an error screen:

- **Panorama.** It has failed if it doesn't load within 12 s, or if the image or WebGL errors.
- **Metadata check.** Anything but `status: "OK"` means no Street View.
- **Street View frame.** It isn't watched, because a cross-origin frame can't be inspected. Its presence is decided by the metadata check.

A panorama that failed is skipped for the rest of the visit, the same way `failed` works for photos.

**Image size.** Desktop loads the 3840 px panorama (about 2 MB). The 1920 px one loads in these cases:
- `navigator.connection.saveData` is on;
- the connection is slow (`effectiveType` of `2g` or `3g`);
- the screen is narrow (under 600 px) **and** the device has 4 GB of memory or less (`deviceMemory` ≤ 4).

**Guess mode and the daily door.** Before the player answers:
- Only panoramas and the photo are shown.
- The place card is hidden, and the explorer shows the four answer buttons and the hint button where the card would be.
- Viewpoint labels are hidden too (they show as "View 1", "View 2"…).
- The credit line is cut down to "360° photo · CC BY-SA 4.0 · full credit after you answer", with no artist and no file link, because Commons file names and photographers often name the place. The full credit appears as soon as the player answers. This follows today's quiz, which shows no photo credit until the reveal. *(Spec author's call; the owner can overrule.)*

After the answer, the explorer shows its normal card, and Street View becomes available if present.

### Explorer screen

```
┌──────────────────────────────────────────────────────────────┐
│ Kyoto · Japan            [i] place card   [⛶]   [✕ Back]     │
│ 7:42 PM · twilight                                           │
│                                                              │
│                  (full-screen 360° view)                     │
│                                                              │
│ ┌──────┐                                                     │
│ │ ·  ● │ where am I                                          │
│ └──────┘                                                     │
│ [View 1: Kiyomizu-dera] [View 2: Gion] [Street View] [Photo] │
│ 360° photo by Jordy Meow, CC BY-SA 4.0 · Wikimedia Commons   │
│                  [Knock again]   [stamp ✓]  [explored ◌]     │
└──────────────────────────────────────────────────────────────┘
```

- **Top left:** the place name and country, the local time and its phase (reuse `fmtS` and `phase`).
- **Top right:**
  - Place card toggle: the fact, Read more, Open in Google Maps and Share. This is the postcard's content, rendered by the same code.
  - Fullscreen: the browser's Fullscreen API, shown only where it's supported.
  - Back to the room.
- **Bottom strip:** one chip per view, showing its kind and label. Selecting a chip swaps the view. A panorama swap fades.
- **Credit line,** always visible:
  - panorama: artist, licence and a Commons link;
  - Street View: "Google Street View, imagery date YYYY" from the metadata, plus the attribution Google draws in its frame;
  - photo: today's credit.
- **Bottom left: "Where am I" locator.** A small world outline with a dot for the place and its distance from Dhaka. This stands in for a real mini map (see Non-goals).
- **Bottom right:**
  - the stamp state, as an icon of this place's ink stamp (`stampSVG`);
  - the Explored state: an outlined footprint that fills in.
- **Keyboard:**
  - Arrow keys and `+`/`-` (Pannellum's own) look around and zoom.
  - `1`–`9` pick the chip in that position (a place has at most 6: 4 panoramas, Street View, the photo).
  - `H` hides or shows the controls.
  - `I` toggles the place card.
  - `F` toggles fullscreen.
  - `Esc` goes back.

  Keys are ignored while focus is inside the Street View frame, which takes the keyboard. Tab moves through the controls; when hidden, controls leave the tab order.
- **Touch:** drag to look and pinch to zoom (Pannellum). A **Move your phone to look** toggle (Pannellum's `orientationOnByDefault: false` plus its orientation control) shows only where the device reports orientation. iOS asks permission on the first tap.
- **Screen readers:**
  - The explorer is a modal region (`role="dialog"`, labelled with the place name). The room is set `inert` while it is open, as the book already does.
  - On entry, `announce()` says "You are standing in Kyoto, Japan. 360° photo, view 1 of 2. Use the arrow keys to look around."
  - The view itself is a labelled image: `aria-label` holds the view label and the place.
- **Sizing:** it uses `100dvh` and the safe-area insets. Controls are at least 44 px touch targets. Hidden controls fade with `opacity` and `visibility`.

### The walk-through, technically

FLIP on a fixed explorer layer:

- Measure `.hole`'s bounding rect.
- Place `#explore` there, then transition `transform` and `clip-path` to full screen.
- At the same time, scale `.stage` up about 3× around the doorway centre and fade it out.

Only `transform`, `opacity` and `clip-path` animate, so it stays at 60 fps on mid-range phones. The panorama starts rendering under the growing layer, so the player looks into the place as they pass through. The reverse runs the same steps backwards.

`busy` (in `js/app.js`) also covers the walk-through, so a knock queued during it waits as it does today.

### Data: `data/views.js`

This is a new file written by a new tool. It is separate from `data/places.js`, so the append-only place builder is untouched, and the panorama list can be curated and rebuilt in minutes.

```js
window.WANDER_VIEWS = {
  "kyoto": [
    {
      "kind": "pano",                         // only "pano" in this release
      "file": "Kiyomizu-dera_360.jpg",         // Commons file name, without "File:"
      "url": "https://thumb.wikimedia.org/…/3840px-….jpg",
      "small": "https://thumb.wikimedia.org/…/1920px-….jpg",
      "label": "Kiyomizu-dera terrace",        // shown on the chip, hidden while guessing
      "lat": 34.9949, "lon": 135.7850,         // where it was taken
      "yaw": 120,                              // which way the view first faces, degrees (0 = image centre)
      "artist": "Jordy Meow", "license": "CC BY-SA 4.0"
    }
  ]
};
```

Rules:
- Keys are place ids from `data/places.js`. Ids that are not in the place list are ignored at runtime and reported by the tool.
- There are at most 4 views per place, in display order.
- Every view is a full 360 × 180 sphere, with width exactly twice the height (the tool enforces this).
- `index.html` loads it with `<script src="data/views.js">` after `data/places.js`. A missing file just means "no panoramas", so the page must work without it.

### Panorama tool: `tools/build_panoramas.py`

**Two steps, with a person in between:**

1. **`python tools/build_panoramas.py --find`.** For each place, fame order first and every Classic first of all:
   - Ask Commons for geotagged files within 1.5 km. Use `generator=geosearch`, namespace 6, with the radius stepping down to 500 m where results hit the 500 cap, as happens around the Eiffel Tower.
   - Keep files that pass all of these:
     - JPEG;
     - width ÷ height = 2.00 ± 1%;
     - width ≥ 4000 px;
     - in a category whose name contains "360°" or "spherical", or with the `{{Pano360}}` template. Wide ordinary photos also come out 2:1, so the aspect ratio alone isn't enough; this was seen at Cox's Bazar.
   - Rank: Commons "quality" or "featured" first. Then files not imported from Mapillary, since the many street-level Mapillary imports vary in quality. Then distance.
   - Write `data/panorama-candidates.html`: per place, up to 8 candidates, each in a small embedded Pannellum preview, with its file name and a "copy line" button.
2. **Curate.** Someone opens the candidates page and copies good lines into `data/panoramas.txt` (hand-edited, committed). A good panorama:
   - shows the sight the place is named for, or the view it is known for, from where a visitor would stand;
   - is outdoors, unless the place is an interior (a cathedral, a cave);
   - is sharp and level, with no large tripod, blur or stitching tear in the view's first direction;
   - is in daylight or at golden hour, unless the place is known for its night view.

   People in the scene are fine. A Mapillary import is fine if it meets the rules above. When choosing, prefer fewer, better viewpoints over filling all 4.

   Each line looks like this:
   ```
   # place-id | Commons file | label | yaw
   kyoto | Kiyomizu-dera_360.jpg | Kiyomizu-dera terrace | 120
   ```
3. **`python tools/build_panoramas.py`** (no flag). Read `panoramas.txt`, then:
   - fetch the image info: thumbnail URLs at 3840 and 1920, artist, licence, coordinates;
   - re-check the 2:1 rule and the licence (CC0, CC BY or CC BY-SA, as `tools/places` already accepts);
   - write `data/views.js`;
   - add the panoramas to `CREDITS.md`, in a new "360° photos" section of the existing credits writer;
   - print a summary: places covered, Classics covered, rejected lines and why.

The tool reuses `tools/places/wiki.py` (client, cache, `image_info`). It adds `geosearch_files()` and a `panorama_ok()` rule next to `photo_ok()` in `tools/places/rules.py`. Both get pytest coverage in `tests/tools/`.

**Coverage target:** 100 places with at least one reviewed panorama, every Classic Commons can cover, then by fame. Spot checks on 2026-12-21:
- Machu Picchu and Reykjavík have many usable 360s.
- The Louvre courtyard (`Louvre_panosphere_20200303.jpg`, CC BY-SA 3.0) loads at 3840 px with CORS.
- Dense city centres need the smaller radius.

### Google Street View

- **Config.** `js/config.js` gains `mapsKey: ''`. An empty key means no Street View and no satellite embed: the place card keeps its outbound "Open in Google Maps" link, and the app is otherwise unchanged.
- **Street View frame.** Use the official embed: `https://www.google.com/maps/embed/v1/streetview?key=KEY&pano=PANO&heading=0&pitch=0&fov=90`. The `pano` comes from this visit's metadata response and is never saved.
- **Remove the unofficial addresses.**
  - The postcard's view tabs (`setView` in `js/panel.js`) switch to the official embeds: Street View as above, and satellite through `embed/v1/view?key=KEY&center=lat,lon&zoom=16&maptype=satellite`.
  - Rename the tab "Street View". Drop "(live)".
  - With no key, the tabs collapse to Photo only.
  - The `embeds` config flag goes. `mapsKey` replaces it, and old configs with `embeds` are harmless.
- **Owner setup**, documented in the README under "Google Street View (optional)":
  1. Create a Google Cloud project with a billing account. Google requires one even for free use.
  2. Enable the **Maps Embed API** and the **Street View Static API**. The Static API is needed for the free metadata check only.
  3. Create a key restricted by **HTTP referrer** to the site's domain and `localhost`, and to those two APIs.
  4. Set a budget alert at $1. Street View Static image requests are never made, so nothing should be billed.
  5. Put the key in `js/config.js`.

  The key is meant to be public in the page; the referrer restriction is what protects it.

### Game: exploring

- **Real views and the photo.** A *real view* is a panorama or Street View. The photo is a fallback and never counts towards exploring. *Viewpoints* means panoramas only (at most 4 per place).
- **Explored.** A place becomes explored when either:
  - the player has spent 45 s in one continuous stay in its explorer on a real view (time with the tab visible only; switching between real views doesn't reset the count; leaving the explorer does); **or**
  - the place has 2 or more viewpoints and the player has looked at every one of them.
  - Saved in a new key `wander-explored`, as `{ "<place id>": "<YYYY-MM-DD>" }`. Absent means none; no migration is needed.
  - A photo-only place can't be explored. Because of that, the explored goals and badges below are sized to the roughly 100 places with panoramas plus the places with Street View.
  - Hiding a place ("Don't show me this again") also takes back its explored mark, as it does its stamp, and Undo restores both.
- **XP.** `xp()` gains `+5 × explored places`. Ranks never go down, so nothing breaks.
- **Toast:** "Explored: Kyoto +5 XP".
- **Passport.** The stamp of an explored place gets a small footprint mark in the corner of its ink stamp (`passport.js` and `stampSVG`). Coordinate with the in-progress passport changes (see "Left to the builder").
- **Badges** (added to `BADGES` in `rules.js`; event-free tests on counts):
  - `ex1` Through the door: step through for the first time.
  - `ex10` Wanderer: explore 10 places.
  - `ex50` Pathfinder: explore 50 places.
  - `views4` Every angle: look at all 4 viewpoints of a place that has 4 panoramas.
- **Quests.** Add `['step2', 'Step through 2 doors', 2]` and `['explore1', 'Explore a place', 1]` to `QUESTS`. The existing day-seeded picker includes them automatically.

  Adding quests changes which three quests a given date picks. Today's players would see their current set reshuffle mid-day. Gate the new quests to days after the release date in `questsFor`, so a day's set never changes once shown.
- **Goals.** Add "Explore N places" (10, 25, 50) to `goals()`.
- **Save size.** About 1,000 explored entries at about 25 bytes each is roughly 25 kB, well within `localStorage`.

### Code layout

| File | Change |
|---|---|
| `vendor/pannellum/pannellum.js`, `.css`, `LICENSE` | New. Pannellum 2.5.7, unmodified, never loaded by `index.html` directly. |
| `js/explore.js` | New, loaded after `js/panel.js`. It handles: the explorer layer, the walk-through, view choosing (`views(i)`), lazy loading Pannellum (inject its script and stylesheet on the first step-through and keep the promise), the Street View check, controls, keys, the explored timer, and the hooks into `arrive`/quiz. |
| `css/explore.css` | New: the explorer and the walk-through. |
| `data/views.js` | New, generated by the panorama tool. |
| `data/panoramas.txt`, `data/panorama-candidates.html` | New: the curated list, and the review page the tool writes. |
| `tools/build_panoramas.py`, additions in `tools/places/rules.py` and `wiki.py` | New tool. |
| `js/rules.js` | Pure, Node-tested additions: `orderViews(placeViews, {online, mapsKey, guessing, streetView})`, `exploredNow({secondsIn, seenViews, viewCount})`, `panoSize({saveData, effectiveType, width, deviceMemory})`, the new badges and quests (date-gated), and the `xp` term. |
| `js/app.js` | The open doorway steps through instead of knocking. The hint text changes. `busy` covers the walk-through. Knock again. |
| `js/panel.js` | Step-through button. Official embeds. No "(live)". |
| `js/sound.js` | `footsteps()`, synthesised like the knock and creak. |
| `js/game.js`, `js/passport.js`, `js/state.js` | Explored state, XP, toast, stamp mark, hide/undo. |
| `js/config.js`, `js/util.js` (`CFG` defaults) | `mapsKey`. |
| `index.html` | `#explore` markup (hidden), `css/explore.css`, `data/views.js` and `js/explore.js` script tags, intro copy mentions stepping through. |
| `tools/build_web.py` | Add `vendor`, `data/views.js` to `COPY`. |
| `tools/build_offline.py` | Drop `data/views.js` as it drops `places.js`. Offline the explorer offers the photo view only; Pannellum is not inlined. |
| `tools/smoke.py` | New scenarios (see QA). |
| `README.md` | Feature list, folder structure, panorama tool, Street View setup. |

### Analytics

Define `track(name, props)` in `js/util.js` as a no-op unless `CFG.analytics` is set to a function. These events are defined now so a provider can be added later with a one-line config change:
- `door_open` with `{id, source: knock|search|daily|link|themed}`
- `step_through` with `{id, view: pano|street|photo}`
- `view_failed` with `{id, kind}`
- `explored` with `{id, seconds}`
- `back_to_room` with `{id, seconds}`

A successful journey is `step_through` with a non-photo view, followed by 20 s or more inside.

## Sprints

Assumes one or two developers. One-week sprints; each ends deployable.

**Sprint 1: panoramas exist**
- Add `panorama_ok` and `geosearch_files` with pytest coverage.
- Build `build_panoramas.py --find` and the candidates page.
- Build the no-flag build step that writes `views.js` and the credits.
- Curate the first 40 places, the Classics first.
- *Done when* `data/views.js` has 40 or more places, every line passes the checks, and the credits include every panorama.

**Sprint 2: walk through**
- Vendor Pannellum.
- Add the `#explore` layer, the walk-through and reverse, and lazy loading.
- Add `orderViews` and `panoSize` with Node tests.
- Add the panorama → photo fallback, view chips, the credit line, Back and Knock again.
- Add keyboard controls, hide-controls, focus and `inert`.
- *Done when* a player can step into any place and back, a panorama or photo always shows, and the first page load is unchanged (no Pannellum request before the first step-through).

**Sprint 3: Street View and the game**
- Add `mapsKey`, the metadata check, and the official Street View and satellite embeds; remove `svembed` and "(live)".
- Apply the guess-mode rules in the explorer.
- Add explored state, XP, the toast, badges, quests (date-gated), goals and the passport mark.
- Add footsteps and ambience.
- *Done when* every place with Street View offers it (outside guessing), and exploring changes XP, badges and quests as specified.

**Sprint 4: polish and ship**
- Mobile: `dvh`, safe areas, orientation toggle, the 1920 px rule.
- Reduced motion; screen-reader pass; fullscreen.
- Curate up to 100 places.
- Add smoke scenarios; update the README.
- Run the QA gates below on real devices.
- *Done when* every gate passes.

## QA gates

These are the blueprint's MVP acceptance criteria as this release meets them. All must pass before release.

**Tests**
- `node --test "tests/js/*.test.js"` passes, with new tests for:
  - `orderViews`: every combination of pano, key, online, guessing and Street View;
  - `exploredNow`;
  - `panoSize`;
  - the new badges;
  - date-gated `questsFor`, where the sets for dates before the release are unchanged from today's output.
- `python -m pytest tests/tools -q` passes, with tests for `panorama_ok` (2:1, size, category, Mapillary ranking) and for reading `panoramas.txt`.

**Smoke scenarios** (`tools/smoke.py`, headless Edge), all with no script errors:
- `step`: open `#kyoto`, step through, the explorer is visible, and Pannellum loaded only now.
- `step-fallback`: a place with a panorama URL forced to 404 lands on the photo.
- `step-guess`: on a guess link, no Street View chip, no place name in the explorer, and the answer buttons are present.
- `explored`: a simulated 45 s inside on a panorama sets `wander-explored` and the XP rises by 5. The same 45 s on the photo sets nothing.
- `no-views`: with `data/views.js` dropped, stepping through still works.
- The offline file: stepping through shows the photo.

**Manual, on current Chrome, Safari, Firefox and Edge desktop, plus an iPhone (Safari) and a mid-range Android (Chrome):**
- The door opens and the player steps through and back with mouse, touch and keyboard.
- Search finds the place by name and the player can step into it.
- Looking around and zooming are smooth (no visible stutter on the mid-range phone).
- Viewpoint hopping works.
- Loading shows progress: the doorway view is visible underneath while the panorama loads, plus a small "Loading 360° view" note after 1 s. Errors fall back without a message box.
- No stamp is ever given twice: arrive, step through, come back, step through again.
- Old saves and old links still work (the existing `migrate` and `links-*` smoke scenarios pass).
- Only the referrer-restricted Maps key appears in the page; nothing else secret ships. With no key, there is no Google request at all.
- Every panorama, Street View and photo shows its credit.
- Nothing says "live".
- With reduced motion, the walk-through is a crossfade.
- With sound off, it is silent.
- With controls hidden, only the view shows.
- The first page load is no heavier than before, compared on the Network tab.

## Left to the builder

- Exact animation curves, the footsteps sound and the explorer's visual styling. Follow the room's existing look: Fraunces and Instrument Sans, the palette in `css/base.css`.
- How the "Where am I" locator is drawn. It can reuse the atlas outline in the wall map's SVG.
- The explored mark's exact look on the stamp. Note that `js/passport.js` and `css/panel.css` have uncommitted passport-redesign work in progress. Build on top of it once it is committed; don't overwrite it.
- Whether the candidates page previews with Pannellum or with flat thumbnails, if 8 previews per place is too heavy.
- Copy wording, within `design:ux-copy` norms: plain, short, no "live".

## After this release (not designed here)

In blueprint order, each gets its own spec:
1. **Accounts and sync.** Supabase Auth plus a small Postgres schema mirroring the `wander-*` keys. This is also where the blueprint's tables start: `users`, `user_passports`, `exploration_sessions`, `favorites`.
2. **Globe / World Explorer.**
3. **AI companion,** grounded in place data.
4. **Adventures:** hidden objects, which suit panoramas well.
5. **Social rooms.**
6. **Time travel.**
7. **WebXR.** Pannellum has no VR mode, so it arrives with a Three.js viewer.

Keeping `data/views.js` separate from the place list, and keeping place ids as the permanent ids, is what lets those phases add providers (Mapillary, the Street View Tiles API, our own captures) without touching the game.
