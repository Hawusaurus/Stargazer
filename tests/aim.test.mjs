import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const SG = load('vendor/astronomy.browser.min.js', 'data/north.js', 'astro.js', 'aim.js');
const near = (a, b, tol, what = '') => assert.ok(Math.abs(((a - b + 540) % 360) - 180) <= tol, `${what} ${a} should be ${b}`);
const absolute = (alpha, beta, gamma, angle = 0) => new SG.Pointing().feed({ alpha, beta, gamma, absolute: true }, angle);
const is = (v, az, alt, roll = 0) => { near(v.az, az, 1e-6, 'az'); near(v.alt, alt, 1e-6, 'alt'); near(v.roll, roll, 1e-6, 'roll'); };

test('the back of the phone gives the right direction', () => {
  is(absolute(0, 90, 0), 0, 0); // upright, facing north
  is(absolute(0, 135, 0), 0, 45); // leaning back, looking up
  is(absolute(0, 45, 0), 0, -45); // reading position, looking at the ground
  is(absolute(270, 120, 0), 90, 30); // east
  is(absolute(180, 100, 0), 180, 10); // south
});

test('turning the phone sideways keeps the picture upright', () => {
  is(absolute(90, 0, -90, 90), 0, 0); // top edge to the left
  is(absolute(270, 0, 90, 270), 0, 0); // top edge to the right
  is(absolute(90, 0, -90, 0), 0, 0, 90); // rotation locked: the picture turns instead
});

test('the map camera shows exactly what the phone sees', () => {
  const frame = { n: [1, 0, 0], w: [0, 1, 0], z: [0, 0, 1] }, there = ([e, n, z]) => [n, -e, z];
  for (let i = 0; i < 400; i++) {
    const p = new SG.Pointing();
    const v = p.feed({ alpha: (i * 47.3) % 360, beta: ((i * 31.7) % 360) - 180, gamma: ((i * 13.9) % 180) - 90, absolute: true }, [0, 90, 180, 270][i % 4]);
    const c = SG.camera(v.az, v.alt, frame), r = (v.roll * Math.PI) / 180;
    const up = c.u.map((x, k) => x * Math.cos(r) - c.r[k] * Math.sin(r));
    there(p.f).forEach((x, k) => assert.ok(Math.abs(x - c.f[k]) < 1e-9)); there(p.u).forEach((x, k) => assert.ok(Math.abs(x - up[k]) < 1e-7));
  }
});

test('the same pose written in another way gives the same answer', () => {
  const a = absolute(20, 130, 10), b = absolute(200, 50, -170);
  near(a.az, b.az, 1e-6); near(a.alt, b.alt, 1e-6); near(a.roll, b.roll, 1e-6);
});

test('iPhone: learns north while flat, then ignores the compass flipping over when raised', () => {
  const p = new SG.Pointing(() => 5);
  const feed = (alpha, beta, heading, accuracy = 10) => p.feed({ alpha, beta, gamma: 0, heading, accuracy });
  feed(77, 120, 200); assert.equal(p.known, false, 'not yet: the phone was never flat');
  feed(77, 40, 100, -1); assert.equal(p.known, false, 'an invalid compass does not count');
  for (let i = 0; i < 50; i++) feed(77, 40, 100 + (i % 3) - 1);
  assert.equal(p.known, true);
  is2(feed(77, 130, 100), 105, 40); // held up
  is2(feed(77, 130, 280), 105, 40); // compass now reports the other way round
  is2(feed(47, 130, 310), 135, 40); // turned 30 degrees to the right
  function is2(v, az, alt) { near(v.az, az, 0.6, 'az'); near(v.alt, alt, 1e-6, 'alt'); }
});

test('without a compass it waits for lining up', () => {
  const p = new SG.Pointing(() => 5);
  let v = p.feed({ alpha: 10, beta: 120, gamma: 0 });
  assert.equal(p.source, 'tilt'); assert.equal(p.known, false); near(v.alt, 30, 1e-6);
  p.lineUp(200, v.az); v = p.feed({ alpha: 10, beta: 120, gamma: 0 });
  assert.equal(p.known, true); near(v.az, 200, 1e-6); near(p.feed({ alpha: 350, beta: 120, gamma: 0 }).az, 220, 1e-6);
});

test('lining up also corrects a compass that is off', () => {
  const p = new SG.Pointing(() => 5), s = { alpha: 100, beta: 110, gamma: 0, absolute: true };
  const v = p.feed(s); near(v.az, 265, 1e-6);
  p.lineUp(250, v.az); near(p.feed(s).az, 250, 1e-6);
});

test('the guide sends you the right way', () => {
  const say = (az, alt, to, roll = 0) => SG.guide({ az, alt, roll }, to);
  assert.equal(say(180, 20, { az: 240, alt: 22 }).say, 'Turn right');
  assert.equal(say(10, 20, { az: 330, alt: 50 }).say, 'Turn left and tip up');
  assert.equal(say(0, 30, { az: 180, alt: 30 }).say, 'Turn around');
  assert.equal(say(100, 40, { az: 101, alt: 40 }).say, '');
  assert.equal(say(100, 40, { az: 110, alt: 47 }).say, 'Turn right a little and tip up a little');
  assert.equal(say(350, 60, { az: 170, alt: 88 }).say, 'Tip up');
  assert.equal(say(350, 88, { az: 170, alt: 40 }).say, 'Lower the phone towards the south');
  const right = say(0, 10, { az: 40, alt: 10 }), up = say(0, 10, { az: 0, alt: 50 }), left = say(0, 10, { az: 260, alt: 10 }), tilted = say(0, 10, { az: 0, alt: 50 }, 90);
  assert.ok(right.dx > 0.95 && up.dy < -0.99 && left.dx < -0.95);
  assert.ok(tilted.dx > 0.99, 'with the picture turned, up in the sky is sideways on the screen');
});

test('compass correction matches the World Magnetic Model', () => {
  for (const [name, lat, lon, d] of [['Berlin', 52.52, 13.4, 5.21], ['Cologne', 50.94, 6.96, 3.38], ['Munich', 48.14, 11.58, 4.39], ['London', 51.5, -0.12, 1.25], ['Seattle', 47.6, -122.3, 14.84]]) near(SG.declination(lat, lon), d, 0.6, name);
  for (const [lat, lon] of [[90, 180], [-90, -180], [0, 180], [85, 179.9]]) assert.ok(Number.isFinite(SG.declination(lat, lon)));
});
