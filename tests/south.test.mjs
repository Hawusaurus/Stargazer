import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const SG = load('vendor/astronomy.browser.min.js', 'data/towns.js', 'data/north.js', 'astro.js', 'places.js', 'catalog.js', 'photo.js', 'aim.js');
const SYDNEY = { lat: -33.87, lon: 151.21, tz: 'Australia/Sydney' }, BERLIN = { lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' };
const up = (id, y, m, d, loc) => SG.visibility(SG.byId[id], SG.night({ y, m, d }, loc), loc);
const events = (loc) => { const { jobs, finish } = SG.eventJobs(new Date('2027-01-01T00:00Z'), loc); jobs[0](); return finish(); };

test('southern highlights are up in Sydney and never in Berlin', () => {
  for (const [id, m] of [['lmc', 1], ['tarantula', 1], ['smc', 11], ['alphacen', 5], ['cena', 5], ['c-cru', 5], ['omega', 5], ['carina', 4]]) {
    const v = up(id, 2027, m, 8, SYDNEY);
    assert.ok(v?.evening && v.alt > 30, `${id} in Sydney`);
    assert.equal(up(id, 2027, m, 8, BERLIN), null, `${id} in Berlin`);
  }
  assert.equal(up('polaris', 2027, 5, 8, SYDNEY), null); assert.equal(up('c-uma', 2027, 5, 8, SYDNEY), null);
});

test('the new objects sit where NASA/IPAC says they are', () => {
  for (const [id, ra, dec] of [['lmc', 80.894, -69.756], ['smc', 13.187, -72.829], ['tarantula', 84.676, -69.101], ['cena', 201.365, -43.019]]) {
    const t = SG.byId[id]; assert.ok(Math.abs(t.ra * 15 - ra) < 0.02 && Math.abs(t.dec - dec) < 0.01, id);
  }
});

test('the south pole of the sky stays put, as high as your latitude', () => {
  for (const h of [0, 7, 15]) { const p = SG.altAz(SG.unit(0, -90), SG.horizonFrame(new Date(Date.UTC(2027, 5, 1, h)), SYDNEY)); assert.ok(Math.abs(p.alt - 33.87) < 0.3 && Math.abs(p.az - 180) < 0.4, `${p.az} ${p.alt}`); }
});

test('the Sun and the seasons are the right way round', () => {
  const noon = (m, loc, h) => SG.altAz(SG.bodyVector('Sun', new Date(Date.UTC(2027, m - 1, 21, h)), loc).v, SG.horizonFrame(new Date(Date.UTC(2027, m - 1, 21, h)), loc));
  const dec = noon(12, SYDNEY, 2), jun = noon(6, SYDNEY, 2);
  assert.ok(dec.alt > 75 && jun.alt < 36 && (jun.az < 20 || jun.az > 340), 'low in the north in June');
});

test('meteor showers fit the place', () => {
  const s = events(SYDNEY), b = events(BERLIN), has = (l, n) => l.find((e) => e.title.startsWith(n));
  assert.ok(!has(s, 'Perseid') && !has(s, 'Quadrantid') && has(b, 'Perseid') && has(b, 'Quadrantid'));
  assert.match(has(s, 'Eta').text, /best view/); assert.match(has(b, 'Eta').text, /Only just before dawn/);
  assert.match(has(s, 'Geminid').text, /Look north/); assert.match(has(s, 'June').text, /shortest day/);
});

test('photo tips and compass fit the south', () => {
  const tips = (loc) => SG.cameraAdvice({ subject: 'trails', date: new Date('2027-05-06T12:00Z'), loc, base: 21, brand: 'samsung', mag: 50, aperture: 90, clouds: null }).tips.join(' ');
  assert.match(tips(SYDNEY), /Point south/); assert.match(tips(BERLIN), /Point north/);
  assert.ok(Math.abs(SG.declination(SYDNEY.lat, SYDNEY.lon) - 12.8) < 0.8);
  assert.equal(SG.nearestPlace(SYDNEY).q.name, 'Sydney');
});
