const test = require('node:test');
const assert = require('node:assert');
const R = require('../../js/rules.js');

// a seeded random source, so weighted picks are repeatable
const seeded = (s = 42) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const CONT = 'AS EU AF SA EU NA AS AS EU AF NA AN SA AS OC OC NA AS SA AF EU OC EU EU AF AS AS AF AS EU SA AS OC SA AS AS EU SA'.split(' ');
const place = (o) => Object.assign({ name: o.id, country: 'Japan', continent: 'AS', lat: 0, lon: 0, tz: 'UTC', type: 'city', themes: ['temple'], fame: 10, fact: '', photo: {}, classic: false }, o);
function fixture() {
  const ps = R.OLD_ORDER.map((id, i) => place({ id, name: id === 'tromso' ? 'Tromsø' : id, country: 'Country' + (i % 19), continent: CONT[i], fame: 100, classic: true, themes: [i % 2 ? 'city' : 'beach'] }));
  for (let k = 0; k < 6; k++) ps.push(place({ id: 'jp' + k, name: 'Japan place ' + k, country: 'Japan', continent: 'AS', fame: 10 + k }));
  ps.push(place({ id: 'big', name: 'Big', country: 'Peru', continent: 'SA', fame: 135 }));
  ps.push(place({ id: 'small', name: 'Small', country: 'Chile', continent: 'SA', fame: 15 }));
  return ps;
}
const idx = (ps, id) => ps.findIndex(p => p.id === id);

test('migrateStamps maps old indexes to ids and drops junk', () => {
  assert.deepStrictEqual(R.migrateStamps([7, 0, 23, 'zermatt', 7, 99, null]), ['coxs-bazar', 'kyoto', 'tromso', 'zermatt']);
  assert.deepStrictEqual(R.migrateStamps('nope'), []);
});

test('challenge codes: new codes are 7 characters and stable; old codes still open the right Classic', () => {
  const ps = fixture();
  assert.strictEqual(R.challengeCode('kyoto').length, 7);
  assert.strictEqual(R.challengeCode('kyoto'), R.challengeCode('kyoto'));
  assert.notStrictEqual(R.challengeCode('kyoto'), R.challengeCode('paris'));
  assert.strictEqual(R.decodeChallenge(R.challengeCode('jp3'), ps), idx(ps, 'jp3'));
  assert.strictEqual(R.decodeChallenge(((26 + 1) * 7919).toString(36), ps), idx(ps, 'petra'));
  assert.strictEqual(R.decodeChallenge('zzzzzzz', ps), -1);
  assert.strictEqual(R.decodeChallenge('', ps), -1);
});

test('pickNext never returns a hidden or failed place', () => {
  const ps = fixture(), rand = seeded(1);
  const hidden = new Set(ps.slice(0, 30).map(p => p.id)), failed = new Set(['big']);
  for (let k = 0; k < 1000; k++) {
    const i = R.pickNext(ps, { stamps: new Set(), hidden, failed, lastCountry: null, rankIndex: 0, quiz: false, rand });
    assert.ok(!hidden.has(ps[i].id) && !failed.has(ps[i].id));
  }
});

test('pickNext avoids the last country when it can', () => {
  const ps = fixture(), rand = seeded(2);
  for (let k = 0; k < 300; k++) {
    const i = R.pickNext(ps, { stamps: new Set(), hidden: new Set(), failed: new Set(), lastCountry: 'Japan', rankIndex: 2, quiz: false, rand });
    assert.notStrictEqual(ps[i].country, 'Japan');
  }
});

test('pickNext falls back to visited places, and gives -1 only when nothing is left', () => {
  const ps = fixture(), all = new Set(ps.map(p => p.id)), rand = seeded(3);
  const i = R.pickNext(ps, { stamps: all, hidden: new Set(), failed: new Set(), lastCountry: null, rankIndex: 0, quiz: false, rand });
  assert.ok(i >= 0);
  assert.strictEqual(R.pickNext(ps, { stamps: new Set(), hidden: all, failed: new Set(), lastCountry: null, rankIndex: 0, quiz: false, rand }), -1);
});

test('pickNext leans to famous places at low rank', () => {
  const ps = [place({ id: 'big', fame: 135, country: 'A' }), place({ id: 'small', fame: 15, country: 'B' })], rand = seeded(4);
  let big = 0, small = 0;
  for (let k = 0; k < 20000; k++) {
    const i = R.pickNext(ps, { stamps: new Set(), hidden: new Set(), failed: new Set(), lastCountry: null, rankIndex: 0, quiz: true, rand });
    if (ps[i].id === 'big') big++; else small++;
  }
  assert.ok(big > 5 * small, `big ${big} small ${small}`);
});

test('quizFor: famous places get place names, little-known ones get countries', () => {
  const ps = fixture(), rand = seeded(5);
  const q = R.quizFor(ps, idx(ps, 'kyoto'), rand);
  assert.strictEqual(q.kind, 'place');
  assert.strictEqual(new Set(q.options).size, 4);
  assert.ok(q.options.includes(q.answer) && q.answer === R.placeLabel(ps[idx(ps, 'kyoto')]));
  const c = R.quizFor(ps, idx(ps, 'jp1'), rand);
  assert.strictEqual(c.kind, 'country');
  assert.strictEqual(new Set(c.options).size, 4);
  assert.ok(c.options.includes('Japan') && c.answer === 'Japan');
});

test('searchPlaces: accents ignored, name prefix first, empty query empty', () => {
  const ps = fixture();
  assert.strictEqual(ps[R.searchPlaces(ps, 'tromso')[0]].id, 'tromso');
  assert.strictEqual(ps[R.searchPlaces(ps, 'JAPAN PLACE')[0]].id, 'jp5');   // all match by prefix: higher fame first
  assert.ok(R.searchPlaces(ps, 'japan').length <= 10);
  assert.deepStrictEqual(R.searchPlaces(ps, ''), []);
  assert.deepStrictEqual(R.searchPlaces(ps, '   '), []);
});

test('progress counts only places in the list, and lists countries with at least 5 places', () => {
  const ps = fixture();
  const p = R.progress(ps, new Set(['kyoto', 'jp0', 'jp1', 'gone-forever']));
  assert.strictEqual(p.got, 3);
  assert.strictEqual(p.total, ps.length);
  assert.strictEqual(p.classics.got, 1);
  assert.strictEqual(p.classics.total, 38);
  assert.deepStrictEqual(p.countries.map(c => c.name), ['Japan']);
  assert.deepStrictEqual(p.countries[0], { name: 'Japan', got: 2, total: 6 });
  assert.strictEqual(p.countriesVisited, 2);
});

test('rankIndex never goes below the floor', () => {
  assert.strictEqual(R.rankIndex(50, 3), 3);
  assert.strictEqual(R.rankIndex(7000, 0), 5);
  assert.strictEqual(R.rankIndex(99, 0), 0);
  assert.strictEqual(R.rankIndex(100, 0), 1);
});

test('badges: milestones and Classics rules', () => {
  const ps = fixture();
  const ctx = (ids, extra = {}) => { const stamps = new Set(ids); return Object.assign({ stamps, stampCount: stamps.size, progress: R.progress(ps, stamps), score: { right: 0, total: 0 }, G: { best: 0 } }, extra); };
  const got = (c) => R.BADGES.filter(b => b[3] && b[3](c)).map(b => b[0]);
  assert.ok(got(ctx(['kyoto'])).includes('first'));
  assert.ok(!got(ctx(['kyoto'])).includes('m10'));
  assert.ok(got(ctx(R.OLD_ORDER)).includes('all'));
  assert.ok(got(ctx(R.OLD_ORDER)).includes('m10'));
  assert.ok(got(ctx(['sundarbans', 'coxs-bazar'])).includes('home'));
  assert.ok(got(ctx(['jp0', 'jp1', 'jp2', 'jp3', 'jp4', 'jp5'])).includes('cset'));
  const ids = new Set(R.BADGES.map(b => b[0]));
  for (const id of ['first', 'half', 'all', 'home', 'poles', 'far', 'night', 'glow', 'eye', 'roll', 'geo', 'set-AS', 'set-AN', 'm1000', 'c100', 'con7', 'theme10']) assert.ok(ids.has(id), id);
});

test('daily door: the same place for a date, famous, and no repeats until all are used', () => {
  const ps = fixture(), famous = ps.filter(p => R.isFamous(p)).length, seen = new Set();
  assert.strictEqual(R.dailyIndex(ps, '2027-03-04'), R.dailyIndex(ps.slice(), '2027-03-04'));
  for (let d = 0; d < famous; d++) {
    const key = R.dayKey(new Date(2026, 11, 21 + d)), i = R.dailyIndex(ps, key);
    assert.ok(R.isFamous(ps[i]));
    seen.add(i);
  }
  assert.strictEqual(seen.size, famous);
  assert.strictEqual(R.dayNum('2026-12-21'), 0);
  assert.strictEqual(R.dayNum('2027-01-01'), 11);
});

test('day streak forgives one missed day a week', () => {
  let s = null;
  for (const d of ['2026-12-21', '2026-12-22']) s = R.nextStreak(s, d);
  assert.strictEqual(s.count, 2);
  assert.strictEqual(R.streakNow(s, '2026-12-24').risk, true);    // the 23rd was missed: still forgivable
  s = R.nextStreak(s, '2026-12-24');
  assert.strictEqual(s.count, 3);
  assert.strictEqual(R.nextStreak(s, '2026-12-24').count, 3);     // twice in a day counts once
  assert.strictEqual(R.nextStreak(s, '2026-12-26').count, 1);     // a second miss in the same week ends it
  assert.strictEqual(R.nextStreak(s, '2026-12-29').count, 1);     // more than one day missed ends it
  const next = R.nextStreak(Object.assign({}, s, { last: '2026-12-27' }), '2026-12-29');   // the 28th is in the next week
  assert.strictEqual(next.count, 4);
  assert.strictEqual(R.streakNow(s, '2026-12-30').count, 0);
});

test('daily quests: three a day, at most one continent quest, same for a date', () => {
  for (let d = 0; d < 60; d++) {
    const key = R.dayKey(new Date(2026, 11, 21 + d)), q = R.questsFor(key);
    assert.strictEqual(q.length, 3);
    assert.strictEqual(new Set(q).size, 3);
    assert.ok(q.filter(id => id.startsWith('in-')).length <= 1);
    assert.deepStrictEqual(q, R.questsFor(key));
  }
});

test('themed doors only open onto their own places', () => {
  const ps = fixture(), volcano = R.DOORS.find(d => d.id === 'volcano');
  const allow = i => volcano.test(ps[i]);
  for (let k = 0; k < 40; k++) {
    const i = R.pickNext(ps, { stamps: new Set(), hidden: new Set(), failed: new Set(), lastCountry: null, rankIndex: 0, quiz: false, rand: seeded(k + 1), allow });
    assert.ok(allow(i), ps[i].id);
  }
  assert.strictEqual(R.pickNext(ps, { stamps: new Set(), hidden: new Set(), failed: new Set(), rankIndex: 0, rand: seeded(), allow: () => false }), -1);
});

test('rare places, stamp looks and masked facts', () => {
  const ps = fixture(), rare = ps.filter(R.isRare).map(p => p.id);
  assert.deepStrictEqual(R.OLD_ORDER.filter(id => R.isRare({ id })), ['mcmurdo', 'male']);
  assert.ok(rare.length < ps.length / 5);
  const a = R.stampLook('kyoto');
  assert.deepStrictEqual(a, R.stampLook('kyoto'));
  assert.ok(R.SHAPES.includes(a.shape) && Math.abs(a.tilt) <= 8);
  const f = R.maskFact({ name: 'Kyoto', country: 'Japan', fact: "Kyoto was Japan's capital; kyoto has temples." });
  assert.ok(!/kyoto|japan/i.test(f), f);
  assert.deepStrictEqual(R.GUESS_XP, [15, 10, 5]);
});

test('read more: a Wikidata link for list places, a name search for Classics', () => {
  const { readMoreUrl } = require('../../js/rules.js');
  assert.equal(readMoreUrl({ name: 'Acre', qid: 'Q126084' }), 'https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/Q126084');
  assert.equal(readMoreUrl({ name: 'Kyoto', qid: 'Q221716', classic: true }), 'https://en.wikipedia.org/wiki/Special:Search?search=Kyoto');
  assert.equal(readMoreUrl({ name: 'Old Town' }), 'https://en.wikipedia.org/wiki/Special:Search?search=Old%20Town');
});

test('safeZone: a time zone this browser does not know falls back to UTC', () => {
  const { safeZone } = require('../../js/rules.js');
  assert.equal(safeZone('Asia/Tokyo'), 'Asia/Tokyo');
  assert.equal(safeZone('Mars/Olympus_Mons'), 'UTC');
});
