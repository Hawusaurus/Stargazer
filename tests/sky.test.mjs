import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { load } from './load.mjs';

const SG = load('vendor/astronomy.browser.min.js', 'astro.js', 'places.js', 'catalog.js');
const A = globalThis.Astronomy;
const GREENWICH = { lat: 51.4779, lon: 0, tz: 'Europe/London' };
const BERLIN = { lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: got ${a}, expected ${b}`);

// Azimuth and height from NASA JPL Horizons (airless), seen from Greenwich
const JPL = {
  '2026-12-29T18:00:00Z': { Saturn: [179.553688, 39.527925], Jupiter: [39.786943, -16.684225], Mars: [27.859096, -23.705759], Venus: [302.397891, -40.611522], Moon: [17.454775, -38.751494] },
  '2027-04-04T21:36:00Z': { Saturn: [315.517054, -24.333426], Jupiter: [207.658309, 52.66129], Mars: [200.948026, 54.501378], Venus: [350.780337, -46.455023], Moon: [343.684407, -39.779198] },
};
test('planets and Moon stand where NASA JPL says they do', () => {
  for (const [when, bodies] of Object.entries(JPL)) {
    const d = new Date(when), frame = SG.horizonFrame(d, GREENWICH);
    for (const [b, [az, alt]] of Object.entries(bodies)) {
      const p = SG.altAz(SG.bodyVector(b, d, GREENWICH).v, frame);
      near(p.az, az, 0.02, `${b} azimuth`); near(p.alt, alt, 0.02, `${b} height`);
    }
  }
});

test('the North Star stays put, at the height of your latitude', () => {
  for (const h of [0, 6, 12, 18]) near(SG.altitudeOf(SG.byId.polaris, new Date(Date.UTC(2027, 2, 1, h)), BERLIN), BERLIN.lat, 0.8, 'Polaris');
});

test('facing south, east is on the left', () => {
  const f = SG.horizonFrame(new Date('2027-01-15T20:00Z'), BERLIN), cam = SG.camera(180, 30, f), east = f.w.map((x) => -x);
  assert.ok(SG.dot(east, cam.r) < -0.99);
});

test('Titan follows its real orbit around Saturn (JPL, years later)', () => {
  // Kilometres from Saturn on 3 Nov 2036; the fit used 2027
  const want = SG.norm([8.294173680486446e4, 1.216310976290447e6, -8.849093843233235e4]);
  const d = new Date('2036-11-03T00:00Z'), det = SG.planetDetail('Saturn', d, GREENWICH);
  const sat = det.v.map((x) => x * det.dist), light = det.dist * 0.0057755;
  const t = det.moons[0], later = SG.planetDetail('Saturn', new Date(+d + light * 864e5), GREENWICH).moons[0];
  assert.ok(t.name === 'Titan' && sat.length === 3);
  const s2 = SG.planetDetail('Saturn', new Date(+d + light * 864e5), GREENWICH);
  const east = SG.norm(SG.cross([0, 0, 1], s2.v)), sep = SG.dot(later.v, east) - SG.dot(s2.v, east);
  const wantSep = SG.dot(want, east) * (1221870 / 149597870.7) / s2.dist;
  near(sep / wantSep, 1, 0.12, 'Titan east-west distance');
});

test('Saturn’s ring tilt matches the library', () => {
  const d = new Date('2030-06-01T00:00Z');
  near(Math.abs(SG.planetDetail('Saturn', d, BERLIN).tilt), Math.abs(A.Illumination('Saturn', d).ring_tilt), 0.1, 'tilt');
});

test('local time survives clock changes', () => {
  for (const [y, m, d, h] of [[2027, 3, 28, 12], [2027, 10, 31, 12], [2027, 7, 1, 23]]) {
    const p = SG.localParts(SG.fromLocal(y, m, d, h, 0, 'Europe/Berlin'), 'Europe/Berlin');
    assert.deepEqual([p.y, p.m, p.d, p.h], [y, m, d, h]);
  }
});

test('nights work everywhere, even with midnight sun and polar night', () => {
  for (const loc of [BERLIN, { lat: 69.65, lon: 18.96, tz: 'Europe/Oslo' }, { lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' }, { lat: 0, lon: 0, tz: 'UTC' }]) {
    for (const m of [3, 6, 9, 12]) {
      const n = SG.night({ y: 2027, m, d: 21 }, loc);
      assert.ok(n.end > n.start && n.samples.length > 20, `${loc.tz} month ${m}`);
      for (const t of SG.TARGETS) { const v = SG.visibility(t, n, loc); if (v) assert.ok(v.from <= v.best && v.best <= v.to); }
    }
  }
});

test('seasons make sense from Berlin', () => {
  const level = (id, m) => SG.yearOutlook(SG.byId[id], { y: 2027, m, d: 1 }, BERLIN)[0].level;
  assert.ok(level('m42', 2) >= 2 && level('m42', 7) === 0, 'Orion is a winter sight');
  assert.ok(level('m13', 7) === 3 && level('m13', 1) === 0, 'Hercules is a summer sight');
  assert.ok(SG.yearOutlook(SG.byId.omega, { y: 2027, m: 1, d: 1 }, BERLIN).every((x) => !x.level && !x.late), 'Omega Centauri never rises');
});

const data = (f) => new URL(`../node_modules/d3-celestial/data/${f}`, import.meta.url);
test('Messier objects sit at their catalogue positions', { skip: !existsSync(data('messier.json')) }, () => {
  // Two lists, because the older Messier one is a few tenths of a degree off for M41 and M44.
  const messier = Object.fromEntries(JSON.parse(readFileSync(data('messier.json'))).features.map((f) => [f.id, f]));
  const ngc = Object.fromEntries(JSON.parse(readFileSync(data('dsos.14.json'))).features.map((f) => [f.id.replace(/ /g, ''), f]));
  let n = 0;
  for (const t of SG.TARGETS) {
    const m = messier[t.id.toUpperCase()];
    if (!m || t.body || t.id === 'm81') continue; // the M81 entry points between two galaxies on purpose
    const lists = [m, ngc[m.properties.desig.replace(/ /g, '')]].filter(Boolean);
    const sep = Math.min(...lists.map((f) => Math.acos(SG.clamp(SG.dot(SG.unit(t.ra * 15, t.dec), SG.unit(...f.geometry.coordinates)), -1, 1)) / SG.DEG));
    assert.ok(sep < 0.1, `${t.id} is ${sep.toFixed(2)}° off`); n++;
  }
  assert.ok(n >= 18);
});
