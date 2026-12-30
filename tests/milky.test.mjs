import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const SG = load('vendor/astronomy.browser.min.js', 'astro.js', 'places.js');
const BERLIN = { lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' }, SYDNEY = { lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' };
const apart = (a, b) => Math.acos(Math.min(1, SG.dot(a, b))) * 180 / Math.PI;

test('Milky Way: the middle line passes the places everyone knows', () => {
  assert.ok(apart(SG.bandPoint(0), SG.unit(266.4, -28.9)) < 0.2, 'centre of the galaxy, in Sagittarius');
  assert.ok(apart(SG.bandPoint(84.3), SG.unit(310.36, 45.28)) < 3, 'Deneb');
  assert.ok(apart(SG.bandPoint(123), SG.unit(14.18, 60.72)) < 4, 'Cassiopeia');
  assert.ok(apart(SG.bandPoint(300), SG.unit(186.65, -63.1)) < 2, 'the Southern Cross');
});
test('Milky Way: places on the band work both ways', () => {
  for (const [l, b] of [[0, 0], [84, 5], [200, -12], [359, 3]]) { const [m, c] = SG.bandPlace(SG.bandPoint(l, b)); assert.ok(Math.abs(((m - l + 540) % 360) - 180) < 1e-3 && Math.abs(c - b) < 1e-3, `${l} ${b}: ${m} ${c}`); }
});
test('Milky Way: its highest point really is the highest', () => {
  for (const loc of [BERLIN, SYDNEY]) for (const d of ['2026-12-30T19:30:00Z', '2026-08-10T21:00:00Z', '2026-04-15T20:00:00Z', '2026-07-01T10:00:00Z']) {
    const date = new Date(d), f = SG.horizonFrame(date, loc), top = SG.altAz(SG.bandTop(date, loc), f).alt;
    const best = Math.max(...Array.from({ length: 360 }, (_, l) => SG.altAz(SG.bandPoint(l), f).alt));
    assert.ok(Math.abs(top - best) < 0.1, `${d} at ${loc.lat}: ${top} and ${best}`);
  }
});
test('Milky Way: the bright part is up in August evenings, not in December ones', () => {
  assert.equal(SG.bandBright(new Date('2026-08-10T20:30:00Z'), BERLIN), true);
  assert.equal(SG.bandBright(new Date('2026-12-30T19:30:00Z'), BERLIN), false);
  assert.equal(SG.bandBright(new Date('2026-06-15T11:00:00Z'), SYDNEY), true);
});
