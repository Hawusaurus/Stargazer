import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const SG = load('vendor/astronomy.browser.min.js', 'astro.js', 'places.js', 'catalog.js', 'deep.js');

test('pulsars and magnetars sit where their J2000 names say', () => {
  // A name like J1921+2153 means 19h 21m, +21° 53'
  const names = { lgm: '1921+2153', b0329: '0332+5434', b1937: '1939+2134', ter5ad: '1748-2446', b1257: '1300+1240', hulse: '1915+1606', crabpsr: '0534+2200', vela: '0835-4510', geminga: '0633+1746', sgr1935: '1935+2154', rxj1856: '1856-3754' };
  for (const [id, j] of Object.entries(names)) {
    const t = SG.byId[id], ra = +j.slice(0, 2) + +j.slice(2, 4) / 60, dec = (+j.slice(5, 7) + +j.slice(7, 9) / 60) * (j[4] === '-' ? -1 : 1);
    assert.ok(Math.abs(t.ra - ra) < 1.1 / 60, `${id} right ascension`);
    assert.ok(Math.abs(t.dec - dec) < 1.1 / 60, `${id} declination`);
  }
});

test('neighbours mentioned in the texts really are close', () => {
  const sep = (id, ra, dec) => Math.acos(SG.dot(SG.unit(SG.byId[id].ra * 15, SG.byId[id].dec), SG.unit(ra, dec))) / SG.DEG;
  assert.ok(sep('cygx1', 299.077, 35.083) < 0.6, 'Cygnus X-1 beside Eta Cygni');
  assert.ok(sep('horsehead', 85.19, -1.943) < 0.7, 'Horsehead below Alnitak');
  assert.ok(sep('lgm', 291.555, 20.1) < 2.5, 'first pulsar by the Coathanger');
  assert.ok(sep('m1', 84.411, 21.143) < 1.3, 'Crab by the Bull’s horn tip');
  assert.ok(sep('northam', 310.358, 45.28) < 4, 'North America Nebula by Deneb');
});

test('every deep-space entry is complete and unique', () => {
  const ids = new Set();
  for (const t of SG.DEEP) {
    assert.ok(!ids.has(t.id)); ids.add(t.id);
    for (const k of ['name', 'label', 'tag', 'see', 'kid', 'dist', 'deep']) assert.ok(t[k], `${t.id} needs ${k}`);
    assert.ok(t.ra >= 0 && t.ra < 24 && Math.abs(t.dec) <= 90);
    assert.ok(SG.DEEP_GROUPS.some(([g]) => g === t.label));
  }
  assert.equal(new Set(SG.TARGETS.map((t) => t.id)).size, SG.TARGETS.length);
});
