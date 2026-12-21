/* The Wander Door: game rules. No page access here, so this file is unit-tested in Node (tests/js/). */

// The 38 Classics in their original order: old saved stamps and old challenge links refer to places by this order.
const OLD_ORDER = ['kyoto', 'reykjavik', 'merzouga', 'machu-picchu', 'santorini', 'new-york', 'sundarbans', 'coxs-bazar', 'paris', 'giza', 'moraine-lake', 'mcmurdo', 'rio', 'male', 'sydney', 'whitehaven', 'grand-canyon', 'everest', 'manaus', 'serengeti', 'istanbul', 'bora-bora', 'zermatt', 'tromso', 'marrakech', 'ha-long-bay', 'petra', 'cape-town', 'ubud', 'venice', 'torres-del-paine', 'dubai', 'waikiki', 'atacama', 'hong-kong', 'lake-baikal', 'london', 'galapagos'];
const CN = { AS: 'Asia', EU: 'Europe', AF: 'Africa', NA: 'North America', SA: 'South America', OC: 'Oceania', AN: 'Antarctica' };
const HOME = [23.8103, 90.4125];   // distances are measured from Dhaka
const RANKS = [[0, 'Day-tripper'], [100, 'Backpacker'], [400, 'Explorer'], [1200, 'Globetrotter'], [3000, 'Voyager'], [7000, 'Legend of the Door']];
const FAMOUS = 40;   // fame (number of Wikipedia languages) from which the quiz asks for the place, not the country

const fold = s => String(s || '').replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/ß/g, 'ss').replace(/[łŁ]/g, 'l').replace(/[đĐ]/g, 'd').replace(/ı/g, 'i')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// "McMurdo, Antarctica" already ends with its country: don't say it twice
const placeLabel = p => { const c = p.area || p.country; return p.name.endsWith(c) ? p.name : `${p.name}, ${c}`; };
const isFamous = p => !!p.classic || (p.fame || 0) >= FAMOUS;
function shuffled(a, rand) { a = a.slice(); for (let k = a.length - 1; k > 0; k--) { const j = rand() * (k + 1) | 0; [a[k], a[j]] = [a[j], a[k]]; } return a; }

function migrateStamps(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const s of raw) {
    const id = typeof s === 'number' && Number.isInteger(s) ? OLD_ORDER[s] : typeof s === 'string' && s ? s : null;
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

// FNV-1a 32-bit: a stable number from a string (challenge codes, rare places, stamp shapes, the daily door)
function hash(s) {
  let h = 0x811c9dc5;
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
  return h;
}
const challengeCode = id => hash(id).toString(36).padStart(7, '0');
// a repeatable random source
const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// about 1 place in 18 is rare: it comes up less often, behind a door of its own colour
const isRare = p => hash('rare:' + p.id) % 18 === 0;
const codeCache = new WeakMap();
function decodeChallenge(code, places) {
  code = String(code || '').toLowerCase();
  if (code.length === 7) {
    let m = codeCache.get(places);
    if (!m) { m = new Map(places.map((p, i) => [challengeCode(p.id), i])); codeCache.set(places, m); }
    return m.has(code) ? m.get(code) : -1;
  }
  const n = parseInt(code, 36) / 7919 - 1;   // links made by the 38-place version
  if (!Number.isInteger(n) || !OLD_ORDER[n]) return -1;
  return places.findIndex(p => p.id === OLD_ORDER[n]);
}

// allow(i): only these places, as behind a themed door
function pickNext(places, { stamps, hidden, failed, lastCountry, rankIndex, quiz, rand, allow }) {
  const open = [];
  places.forEach((p, i) => { if (!hidden.has(p.id) && !failed.has(p.id) && (!allow || allow(i))) open.push(i); });
  if (!open.length) return -1;
  let pool = quiz ? open : open.filter(i => !stamps.has(places[i].id));
  if (!pool.length) pool = open;
  const away = pool.filter(i => places[i].country !== lastCountry);
  if (away.length) pool = away;
  const alpha = Math.max(0.15, 1.1 - 0.2 * rankIndex);   // early on, famous places come up much more often
  const w = pool.map(i => Math.pow((places[i].fame || 0) + 5, alpha) * (isRare(places[i]) ? 0.4 : 1));
  let r = rand() * w.reduce((a, b) => a + b, 0);
  for (let k = 0; k < pool.length; k++) { r -= w[k]; if (r < 0) return pool[k]; }
  return pool[pool.length - 1];
}

function quizFor(places, i, rand) {
  const p = places[i];
  if (isFamous(p)) {
    const others = shuffled(places.filter((q, k) => k !== i && q.continent === p.continent), rand);
    const pick = [], seen = new Set([p.country]), labels = new Set([placeLabel(p)]);
    for (const pass of [true, false]) for (const q of others) {   // different countries first
      if (pick.length === 3) break;
      if ((pass && seen.has(q.country)) || labels.has(placeLabel(q))) continue;
      pick.push(q); seen.add(q.country); labels.add(placeLabel(q));
    }
    for (const q of shuffled(places, rand)) { if (pick.length === 3) break; if (!labels.has(placeLabel(q))) { pick.push(q); labels.add(placeLabel(q)); } }
    return { kind: 'place', answer: placeLabel(p), options: shuffled([placeLabel(p), ...pick.map(placeLabel)], rand) };
  }
  const near = shuffled([...new Set(places.filter(q => q.continent === p.continent && q.country !== p.country).map(q => q.country))], rand);
  const far = shuffled([...new Set(places.filter(q => q.country !== p.country).map(q => q.country))].filter(c => !near.includes(c)), rand);
  return { kind: 'country', answer: p.country, options: shuffled([p.country, ...near.concat(far).slice(0, 3)], rand) };
}

// Hint 1 for Guess the place: the fact, with the place's own names blanked out
function maskFact(p) {
  const words = [p.name, p.country, p.area].filter(Boolean).join(' ').split(/[\s,()/-]+/).filter(w => w.length > 3);
  let f = String(p.fact || '');
  for (const w of words.sort((a, b) => b.length - a.length)) f = f.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '…');
  return f;
}
const GUESS_XP = [15, 10, 5];   // XP for a right guess with 0, 1 or 2 hints

function searchPlaces(places, query, limit = 10) {
  const q = fold(query).trim();
  if (!q) return [];
  const hits = [];
  places.forEach((p, i) => {
    const name = fold(p.name);
    if (name.startsWith(q)) hits.push([0, i]);
    else if (name.includes(q) || fold(p.country).includes(q) || fold(p.area).includes(q)) hits.push([1, i]);
  });
  hits.sort((a, b) => a[0] - b[0] || (places[b[1]].fame || 0) - (places[a[1]].fame || 0));
  return hits.slice(0, limit).map(h => h[1]);
}

function progress(places, stamps) {
  const tally = (key) => { const m = new Map(); for (const p of places) for (const k of [].concat(key(p))) { const e = m.get(k) || { got: 0, total: 0 }; e.total++; if (stamps.has(p.id)) e.got++; m.set(k, e); } return m; };
  const byC = tally(p => p.continent), byCountry = tally(p => p.country), byTheme = tally(p => p.themes || []);
  const got = places.filter(p => stamps.has(p.id)).length, classics = places.filter(p => p.classic);
  const rows = (m) => [...m].map(([name, e]) => ({ name, got: e.got, total: e.total }));
  return {
    total: places.length, got,
    countriesVisited: [...byCountry.values()].filter(e => e.got).length,
    continentsVisited: [...byC.values()].filter(e => e.got).length,
    continents: Object.keys(CN).filter(c => byC.has(c)).map(code => ({ code, got: byC.get(code).got, total: byC.get(code).total })),
    countries: rows(byCountry).filter(c => c.total >= 5).sort((a, b) => b.got / b.total - a.got / a.total || a.name.localeCompare(b.name)),
    themes: rows(byTheme).sort((a, b) => b.got - a.got || b.total - a.total || a.name.localeCompare(b.name)),
    classics: { got: classics.filter(p => stamps.has(p.id)).length, total: classics.length },
  };
}

function rankIndex(xp, floor = 0) {
  let r = 0;
  RANKS.forEach((k, i) => { if (xp >= k[0]) r = i; });
  return Math.max(r, floor || 0);
}

const classicsIn = c => OLD_ORDER.filter((_, i) => 'AS EU AF SA EU NA AS AS EU AF NA AN SA AS OC OC NA AS SA AF EU OC EU EU AF AS AS AF AS EU SA AS OC SA AS AS EU SA'.split(' ')[i] === c);
const allIn = (ids, x) => ids.every(id => x.stamps.has(id));
// [id, name, how to earn it, test(ctx)]; ctx = {stampCount, progress, score, G, stamps}. A null test is earned by an event.
const BADGES = [
  ['first', 'First knock', 'Open your first door', x => x.stampCount >= 1],
  ...[10, 50, 100, 250, 500, 1000].map(n => ['m' + n, `${n} stamps`, `Collect ${n} stamps`, x => x.stampCount >= n]),
  ...[10, 25, 50, 100].map(n => ['c' + n, `${n} countries`, `Visit places in ${n} countries`, x => x.progress.countriesVisited >= n]),
  ['con7', 'Seven continents', 'Visit every continent, Antarctica too', x => x.progress.continentsVisited >= 7],
  ['cset', 'Country complete', 'Collect every place in one country (with 5 or more)', x => x.progress.countries.some(c => c.got === c.total)],
  ['theme10', 'Theme collector', 'Visit 10 places of one kind, like 10 waterfalls', x => x.progress.themes.some(t => t.got >= 10)],
  ...Object.keys(CN).map(c => ['set-' + c, `Classic ${CN[c]}`, `Collect the ${classicsIn(c).length} Classic${classicsIn(c).length > 1 ? 's' : ''} in ${CN[c]}`, x => allIn(classicsIn(c), x)]),
  ['half', 'Halfway round', 'Collect 19 of the 38 Classics', x => OLD_ORDER.filter(id => x.stamps.has(id)).length >= 19],
  ['all', 'World Wanderer', 'Collect all 38 Classics. Unlocks the golden door', x => allIn(OLD_ORDER, x)],
  ['home', 'Home soil', 'Visit both Classics in Bangladesh', x => allIn(['sundarbans', 'coxs-bazar'], x)],
  ['poles', 'Ends of the Earth', 'Visit Tromsø and McMurdo', x => allIn(['tromso', 'mcmurdo'], x)],
  ['far', 'Long haul', 'Open a door over 15,000 km from Dhaka', null],
  ['night', 'Night owl', 'Arrive somewhere while it is night there', null],
  ['glow', 'Golden hour', 'Arrive at sunrise, sunset, dawn or dusk', null],
  ['eye', 'Sharp eye', 'Guess a place right', x => x.score.right >= 1],
  ['roll', 'On a roll', 'Guess 5 places in a row', x => x.G.best >= 5],
  ['geo', 'Geographer', 'Guess 20 places right', x => x.score.right >= 20],
  ['clean', 'Clean guess', 'Guess a place right without a hint', null],
  ['rare', 'Rare find', 'Find a rare place', null],
  ['daily', 'Daily door', 'Get the daily door right', null],
  ['keys', 'Key ring', 'Unlock a themed door', x => (x.G.doors || []).length >= 1],
  ['doors', 'Every door', 'Unlock all three themed doors', x => (x.G.doors || []).length >= 3],
  ['week', 'A week of doors', 'Open a door 7 days running', x => ((x.G.days || {}).best || 0) >= 7],
];

// ---------- days: the daily door, daily quests and the day streak run on the player's own calendar date ----------
const EPOCH = Date.UTC(2026, 11, 21);   // daily door no. 1, a Monday
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayNum = key => { const [y, m, d] = String(key).split('-').map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 864e5); };
const weekOf = n => Math.floor(n / 7);   // weeks start on Monday
// the daily door: the same famous place for everyone on a date, going through them all before any repeats
function dailyIndex(places, key) {
  const pool = places.map((p, i) => i).filter(i => isFamous(places[i])).sort((a, b) => places[a].id < places[b].id ? -1 : 1);
  if (!pool.length) return -1;
  const order = shuffled(pool, seeded(20261221)), n = order.length, d = dayNum(key);
  return order[((d % n) + n) % n];
}
// the day streak: one missed day a week is forgiven
function nextStreak(s, today) {
  s = Object.assign({ last: null, count: 0, best: 0, pass: null }, s);
  if (s.last === today) return s;
  const t = dayNum(today), gap = s.last ? t - dayNum(s.last) : Infinity;
  if (gap === 1) s.count++;
  else if (gap === 2 && s.pass !== weekOf(t - 1)) { s.count++; s.pass = weekOf(t - 1); }
  else s.count = 1;
  s.last = today; s.best = Math.max(s.best, s.count);
  return s;
}
// what the streak is today, before playing: kept, at risk (yesterday was missed but can be forgiven), or gone
function streakNow(s, today) {
  if (!s || !s.last) return { count: 0, passLeft: true, risk: false };
  const t = dayNum(today), gap = t - dayNum(s.last), passLeft = s.pass !== weekOf(t) && s.pass !== weekOf(t - 1);
  if (gap <= 1) return { count: s.count, passLeft: s.pass !== weekOf(t), risk: false };
  if (gap === 2 && s.pass !== weekOf(t - 1)) return { count: s.count, passLeft: false, risk: true };
  return { count: 0, passLeft, risk: false };
}
// daily quests: three a day, each worth a key. [id, label, how many]
const QUESTS = [
  ['open3', 'Open 3 doors', 3], ['new2', 'Collect 2 new stamps', 2], ['guess2', 'Guess 2 places right', 2],
  ['clean', 'Guess a place without a hint', 1], ['daily', 'Play the daily door', 1], ['night', 'Arrive somewhere at night', 1],
  ['far', 'Open a door over 10,000 km from Dhaka', 1],
  ...['AS', 'EU', 'AF', 'NA', 'SA', 'OC'].map(c => ['in-' + c, `Open a door in ${CN[c]}`, 1]),
];
function questsFor(key) {
  const out = [];
  for (const q of shuffled(QUESTS, seeded(hash('quests ' + key)))) {
    if (out.length === 3) break;
    if (q[0].startsWith('in-') && out.some(o => o[0].startsWith('in-'))) continue;
    out.push(q);
  }
  return out.map(q => q[0]);
}
// themed doors, unlocked with 3 keys. Classics are listed by hand; the full list also has volcano, temple and ruins themes.
const has = (p, t) => (p.themes || []).includes(t);
const DOORS = [
  { id: 'volcano', name: 'Volcano', test: p => has(p, 'volcano') || ['santorini', 'reykjavik', 'galapagos', 'waikiki', 'ubud', 'bora-bora'].includes(p.id) },
  { id: 'night', name: 'Night City', test: p => p.type === 'city' || has(p, 'city') },
  { id: 'temple', name: 'Lost Temple', test: p => has(p, 'temple') || has(p, 'ruins') || ['kyoto', 'machu-picchu', 'petra', 'giza', 'ubud'].includes(p.id) },
];
// each stamp's own shape, tilt and ink, from its id
const SHAPES = ['circle', 'oval', 'rect', 'octagon', 'hexagon', 'ticket', 'double'];
function stampLook(id) {
  const h = hash('stamp:' + id);
  return { shape: SHAPES[h % SHAPES.length], tilt: (h >>> 4) % 17 - 8, dx: (h >>> 9) % 9 - 4, dy: (h >>> 13) % 9 - 4 };
}

// "Read more": a Wikidata link goes straight to the right English article ("Acre" the city, not the unit).
// A Classic stands for a whole city or area, so it searches by its name instead.
const readMoreUrl = p => p.qid && !p.classic ? `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${p.qid}`
  : `https://en.wikipedia.org/wiki/Special:Search?search=${encodeURIComponent(p.name)}`;
// A time zone this browser doesn't know would throw on every clock; UTC keeps the door working.
const zoneOk = new Map();
function safeZone(tz) {
  if (!zoneOk.has(tz)) { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); zoneOk.set(tz, tz); } catch (e) { zoneOk.set(tz, 'UTC'); } }
  return zoneOk.get(tz);
}

if (typeof module !== 'undefined') module.exports = { readMoreUrl, safeZone, OLD_ORDER, CN, HOME, RANKS, FAMOUS, fold, placeLabel, isFamous, shuffled, migrateStamps, hash, seeded, challengeCode, decodeChallenge, isRare, pickNext, quizFor, maskFact, GUESS_XP, searchPlaces, progress, rankIndex, BADGES, dayKey, dayNum, weekOf, dailyIndex, nextStreak, streakNow, QUESTS, questsFor, DOORS, SHAPES, stampLook };
