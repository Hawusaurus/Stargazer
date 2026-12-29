import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const SG = load('vendor/astronomy.browser.min.js', 'data/towns.js', 'astro.js', 'places.js', 'catalog.js', 'photo.js');
const at = (lat, lon) => ({ lat, lon, tz: 'Europe/Berlin' });
const BERLIN = at(52.52, 13.4), WESTHAVELLAND = at(52.7, 12.35), POTSDAM = at(52.4, 13.06);
const advise = (subject, when, loc, more = {}) => SG.cameraAdvice({ subject, date: new Date(when), loc, base: SG.lightPollution(loc).mu, brand: 'samsung', mag: 50, aperture: 90, clouds: null, ...more });

test('light pollution: city centre, small town and a dark-sky park come out in the right order', () => {
  const b = SG.lightPollution(BERLIN).mu, p = SG.lightPollution(POTSDAM).mu, w = SG.lightPollution(WESTHAVELLAND).mu;
  assert.ok(b < 18.4, `Berlin ${b}`); assert.ok(p > b && p < 19.8, `Potsdam ${p}`); assert.ok(w > 20.7, `Westhavelland ${w}`);
  assert.ok(SG.lightPollution(at(52.75, 13.0)).glow.some((g) => g.name === 'Berlin'), 'Berlin glow is named');
});

test('settings move the right way as the sky changes', () => {
  const city = advise('stars', '2027-02-06T21:00Z', BERLIN), dark = advise('stars', '2027-02-06T21:00Z', WESTHAVELLAND), moonlit = advise('stars', '2027-01-22T22:00Z', WESTHAVELLAND);
  assert.ok(city.iso < dark.iso && moonlit.iso < dark.iso, `${city.iso} ${moonlit.iso} ${dark.iso}`);
  assert.ok(dark.iso >= 1600 && dark.time === 15);
  assert.equal(dark.verdict, 'good');
  assert.equal(advise('stars', '2027-06-21T12:00Z', BERLIN).verdict, 'no', 'no stars at noon');
  assert.equal(advise('milky', '2027-08-05T22:30Z', BERLIN).verdict, 'no', 'no Milky Way from the city');
  assert.equal(advise('milky', '2027-08-31T21:30Z', WESTHAVELLAND).verdict, 'good');
  assert.equal(advise('stars', '2027-02-06T21:00Z', WESTHAVELLAND, { clouds: 95 }).verdict, 'no');
});

test('the Moon gets short times, and shorter when full', () => {
  const full = advise('moon', '2027-01-22T22:00Z', BERLIN), half = advise('moon', '2027-01-15T18:00Z', BERLIN);
  assert.ok(full.time <= 1 / 250 && full.iso <= 100, `${full.iso} ${full.time}`);
  assert.ok(full.time * full.iso < half.time * half.iso);
  assert.equal(advise('moon', '2027-01-07T20:00Z', BERLIN).verdict, 'no', 'new Moon');
});

test('planets: Saturn needs more light than Jupiter', () => {
  const sat = advise('planet', '2026-12-29T17:30Z', BERLIN), jup = advise('planet', '2027-03-10T22:30Z', BERLIN);
  assert.equal(sat.target, 'saturn'); assert.equal(jup.target, 'jupiter');
  assert.ok(sat.iso * sat.time > jup.iso * jup.time);
});

test('phones are recognised', () => {
  const id = (m, ua) => SG.identifyPhone(m, ua);
  assert.deepEqual(id('SM-S928B'), { brand: 'samsung', name: 'Samsung Galaxy S24 Ultra' });
  assert.equal(id('SM-A999B').brand, 'samsung'); assert.equal(id('Pixel 9 Pro').name, 'Google Pixel 9 Pro');
  assert.equal(id('23127PN0CG').brand, 'xiaomi'); assert.equal(id('CPH2581').brand, 'oppo'); assert.equal(id('ELS-NX9').brand, 'huawei');
  assert.equal(id('', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)').brand, 'iphone');
  assert.equal(id('', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/140.0 Mobile'), null);
  assert.equal(id('', 'Mozilla/5.0 (Linux; Android 10; K) SamsungBrowser/28.0 Mobile').brand, 'samsung');
  assert.equal(id('', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0'), null);
});

test('towns are found with or without umlauts', () => {
  for (const [q, name] of [['Münch', 'Munich'], ['koln', 'Cologne'], ['Lübe', 'Lübeck'], ['potsd', 'Potsdam']]) assert.ok(SG.findPlaces(q).some((p) => p.name === name), `${q} finds ${name}`);
  assert.equal(SG.nearestPlace(POTSDAM).q.name, 'Potsdam');
  assert.equal(SG.findPlaces('köln').filter((p) => ['Köln', 'Cologne'].includes(p.name)).length, 1, 'Cologne is listed once');
});
