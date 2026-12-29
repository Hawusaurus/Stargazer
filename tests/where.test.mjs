import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const SG = load('vendor/astronomy.browser.min.js', 'data/towns.js', 'astro.js', 'places.js');
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
/** A pretend device. Its two ways of finding a position answer only when told to. */
const device = () => {
  const d = { rough: null, gps: null, cleared: 0, asks: [] };
  d.geo = { getCurrentPosition: (ok, no, o) => { d.asks.push(o); d.rough = { ok, no }; }, watchPosition: (ok, no, o) => { d.asks.push(o); d.gps = { ok, no }; return 7; }, clearWatch: (id) => { assert.equal(id, 7); d.cleared++; } };
  return d;
};
const start = (d, o) => { const r = { gpsAsked: 0 }; const s = SG.findPosition(d.geo, { onGps: () => r.gpsAsked++, ...o }); r.stop = s.stop; s.found.then((v) => { r.got = v; }, (e) => { r.failed = e; }); return r; };
const timed = (name, f) => test(name, async () => { mock.timers.enable({ apis: ['setTimeout'] }); try { await f((ms) => mock.timers.tick(ms)); } finally { mock.timers.reset(); } });

timed('position: with signal, GPS is never bothered', async (tick) => {
  const d = device(), r = start(d); await flush(); tick(3000); d.rough.ok('here'); await flush(); tick(200e3); await flush();
  assert.deepEqual(r.got, { pos: 'here', gps: false }); assert.equal(r.gpsAsked, 0); assert.equal(d.asks.length, 1); assert.equal(d.asks[0].enableHighAccuracy, false);
});
timed('position: without signal, GPS takes over at once', async (tick) => {
  const d = device(), r = start(d); await flush(); d.rough.no({ code: 2 }); await flush(); assert.equal(r.gpsAsked, 1); assert.equal(d.asks[1].enableHighAccuracy, true);
  tick(70e3); d.gps.ok('there'); await flush(); assert.deepEqual(r.got, { pos: 'there', gps: true }); assert.equal(d.cleared, 1, 'GPS is switched off again');
});
timed('position: when the quick way is slow, both race and the first wins', async (tick) => {
  const d = device(), r = start(d); await flush(); tick(7900); assert.equal(r.gpsAsked, 0); tick(200); assert.equal(r.gpsAsked, 1);
  d.rough.ok('quick after all'); await flush(); assert.equal(r.got.gps, false); assert.equal(d.cleared, 1); d.gps.ok('late'); await flush(); assert.equal(r.got.pos, 'quick after all');
});
timed('position: a "no" from the person is respected, GPS does not ask again', async () => {
  const d = device(), r = start(d); await flush(); d.rough.no({ code: 1 }); await flush(); assert.equal(r.failed.code, 1); assert.equal(r.gpsAsked, 0);
});
timed('position: waiting for the tap on Allow does not start GPS', async (tick) => {
  let allow; const d = device(), r = start(d, { ready: new Promise((go) => { allow = go; }) }); await flush(); tick(60e3); assert.equal(r.gpsAsked, 0); allow(); await flush(); tick(8100); assert.equal(r.gpsAsked, 1);
});
timed('position: it gives up in the end, sooner on a device without GPS', async (tick) => {
  const a = device(), r = start(a); await flush(); a.rough.no({ code: 3 }); await flush(); tick(119e3); await flush(); assert.equal(r.failed, undefined); tick(2000); await flush(); assert.equal(r.failed.code, 3); assert.equal(a.cleared, 1);
  const b = device(), q = start(b); await flush(); b.rough.no({ code: 2 }); await flush(); b.gps.no({ code: 2 }); tick(14e3); await flush(); assert.equal(q.failed, undefined); tick(1500); await flush(); assert.equal(q.failed.code, 3);
});
timed('position: it can be stopped', async (tick) => {
  const d = device(), r = start(d); await flush(); d.rough.no({ code: 2 }); await flush(); r.stop(); await flush(); assert.equal(r.failed.code, 0); assert.equal(d.cleared, 1); d.gps.ok('late'); tick(200e3); await flush(); assert.equal(r.got, undefined);
});
