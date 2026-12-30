import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const SG = load('vendor/astronomy.browser.min.js', 'data/sky-data.js', 'data/towns.js', 'data/north.js', 'astro.js', 'places.js', 'catalog.js', 'deep.js', 'stars.js', 'finder.js');
const BERLIN = { lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' }, SYDNEY = { lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' };
const DEG = Math.PI / 180, angle = (a, b) => Math.acos(Math.min(1, SG.dot(a, b))) / DEG;
const things = [...SG.TARGETS, ...SG.DEEP.filter((d) => d.spot !== 'yes')].filter(SG.canFind);
/** Every object, on the first fifth of a month in 2027 on which it is up in the dark. */
function* ways() {
  for (const loc of [BERLIN, SYDNEY]) for (const t of things) {
    let v = null; for (let m = 1; m <= 12 && !v; m++) v = SG.visibility(t, SG.night({ y: 2027, m, d: 5 }, loc), loc);
    if (!v) continue;
    for (const kind of ['scope', 'dot', 'none']) for (const limit of [4.2, 5.4]) { const o = { date: v.best, loc, kind, limit, flip: kind === 'scope' ? 'rot' : 'none', mag: 50 }; yield { t, o, way: SG.findWay(t, o) }; }
  }
}
const all = [...ways()];
const names = (id, kind = 'scope', limit = 5.2) => { const { o, t } = all.find((w) => w.t.id === id); return SG.findWay(t, { ...o, kind, limit }).map((p) => (p.goal ? 'goal' : p.a ? `${p.a.name}+${p.b.name}@${p.f}` : p.name)); };

test('there is a way to everything, starting at something bright that is up', () => {
  assert.ok(all.length > 600, String(all.length));
  for (const { t, o, way } of all) {
    const what = `${t.id} ${o.kind} ${o.limit} ${o.loc.tz}`;
    assert.ok(way, `no way to ${what}`); assert.ok(way.at(-1).goal && way[0].start && way.length <= 7, what);
    assert.ok(angle(way.at(-1).v, SG.vectorOf(t, o.date, o.loc)) < 0.01, what);
    const frame = SG.horizonFrame(o.date, o.loc), first = way[0].a ? [way[0].a, way[0].b] : way.length > 1 ? [way[0]] : [];
    for (const s of first) { assert.ok(s.mag <= 3.4 && s.mag <= o.limit - 1, `${what}: start too faint ${s.mag}`); assert.ok(SG.altAz(s.v, frame).alt > 7.9, `${what}: start too low`); }
    for (let i = 1; i < way.length; i++) { const d = angle(way[i - 1].v, way[i].v), max = way[i].goal ? (['neptune', 'helix', 'trappist', 'lmc'].includes(t.id) ? 19.3 : 8) : o.kind === 'scope' ? 6.41 : 9.01; assert.ok(d <= max, `${what}: leg ${i} is ${d.toFixed(1)} degrees`); }
  }
});

test('it finds the routes stargazers know', () => {
  assert.deepEqual(names('m57'), ['Vega', 'Sheliak', 'goal']);
  assert.deepEqual(names('m3'), ['Arcturus+Cor Caroli@0.5', 'goal']);
  assert.deepEqual(names('m81'), ['Phecda+Dubhe@2', 'goal']);
  assert.deepEqual(names('double'), ['Mirfak+Navi@0.5', 'goal']);
  assert.equal(names('m31')[0], 'Mirach'); assert.equal(names('m1')[0], 'Tianguan');
  assert.deepEqual(names('mizar'), ['goal'], 'bright enough to aim at directly');
});

test('the words say the way the telescope really has to move', () => {
  for (const { o, way } of all) for (let i = 1; i < way.length; i++) {
    const frame = SG.horizonFrame(o.date, o.loc), a = SG.altAz(way[i - 1].v, frame), b = SG.altAz(way[i].v, frame), w = SG.wayBetween(way[i - 1].v, way[i].v, o);
    if (w.d < 0.5 || a.alt > 65) continue;
    const up = b.alt - a.alt, right = ((((b.az - a.az + 540) % 360) - 180) * Math.cos(a.alt * DEG)), say = `${w.move}: up ${up.toFixed(1)}, right ${right.toFixed(1)}`;
    if (w.move.includes('up')) assert.ok(up > 0, say); if (w.move.includes('down')) assert.ok(up < 0.2, say);
    if (w.move.includes('right')) assert.ok(right > 0, say); if (w.move.includes('left')) assert.ok(right < 0, say);
  }
});

test('an upside-down or mirrored finder shows the next star on the right side', () => {
  const { o, way } = all.find((w) => w.t.id === 'm31' && w.o.kind === 'scope'), flipUp = { top: 'bottom', bottom: 'top' }, flipSide = { left: 'right', right: 'left' };
  const plain = SG.wayBetween(way[0].v, way[1].v, { ...o, flip: 'none' }), rot = SG.wayBetween(way[0].v, way[1].v, { ...o, flip: 'rot' }), mirror = SG.wayBetween(way[0].v, way[1].v, { ...o, flip: 'mirror' });
  const swap = (s, m) => s.replace(/top|bottom|left|right/g, (x) => m[x] || x);
  assert.equal(plain.move, rot.move); assert.equal(rot.side, swap(plain.side, { ...flipUp, ...flipSide })); assert.equal(mirror.side, swap(plain.side, flipSide));
});

test('every step reads well', () => {
  for (const { t, o, way } of all) for (let k = 0; k <= way.length; k++) {
    const s = SG.stepWords(t, way, k, o), text = `${s.title} ${s.text} ${s.hint}`;
    assert.ok(!/undefined|NaN|null|\s\s|\s[.,]|\.\./.test(text.trim()), `${t.id} ${k}: ${text}`); assert.ok(s.title.length < 60, s.title);
  }
});

test('names in the pictures stay clear of the rings and inside the round edge', () => {
  const wide = (text, font) => text.length * parseFloat(font.split(' ')[1]) * 0.545; // about as wide as the real letters
  const before = { Path2D: globalThis.Path2D, document: globalThis.document }, nothing = () => new Proxy({}, { get: () => () => {}, set: () => true });
  globalThis.Path2D = class { rect() {} }; globalThis.document = { createElement: () => ({ getContext: nothing }) };
  const bad = []; let pictures = 0, names = 0;
  try {
    for (const { t, o, way } of all) for (const css of [303, 358]) way.forEach((_, k) => { // the picture on a normal and on a large phone
      const dpr = 720 / css, h = 6 * dpr, rings = [], texts = []; let round = null;
      const g = new Proxy({}, { set: (p, key, v) => { p[key] = v; return true; }, get: (p, key) => key in p ? p[key] : ({
        measureText: (x) => ({ width: wide(x, p.font) }), beginPath: () => { round = null; }, arc: (x, y, r, a, b) => { round = b - a > 6 ? [x, y, r] : null; },
        stroke: () => { if (round && round[2] < 40 * dpr) rings.push(round); round = null; }, fillText: (x, a, b) => texts.push([x, a, b, wide(x, p.font)]) })[key] || (() => {}) });
      SG.drawStep({ width: 720, height: 720, clientWidth: css, getContext: () => g }, t, way, k, o); pictures++; names += texts.length;
      for (const [x, a, b, w] of texts) {
        for (const [p, q, r] of rings) if (Math.hypot(Math.max(a, Math.min(p, a + w)) - p, Math.max(b - h, Math.min(q, b + h)) - q) < r) bad.push(`${x} on a ring: ${t.id} ${o.kind} ${o.loc.tz} step ${k + 1}`);
        if ([a, a + w].some((p) => Math.hypot(p - 360, b - 360) > 358)) bad.push(`${x} cut off: ${t.id} ${o.kind} ${o.loc.tz} step ${k + 1}`);
      }
    });
  } finally { Object.assign(globalThis, before); }
  assert.ok(pictures > 1500 && names > pictures, `${pictures} pictures, ${names} names`);
  assert.deepEqual([...new Set(bad)].slice(0, 10), []);
});
