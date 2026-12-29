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

/** A phone with a smooth gyroscope that starts anywhere and a trembling compass, as on Android. */
function android({ seconds, pose, tremble = 2, start = 77, gyroFrom = 0, drift = 0 }) {
  const p = new SG.Pointing(), out = [];
  let seed = 3, slow = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let ms = 0; ms < seconds * 1000; ms += 16) {
    const [az, alt] = pose(ms / 1000); slow = slow * 0.97 + rnd() * tremble * 0.6;
    if (ms >= gyroFrom) out.push(p.feed({ alpha: -(az + start + (drift * ms) / 1000), beta: 90 + alt, gamma: 0, absolute: false, time: ms }));
    out.push(p.feed({ alpha: -(az + slow + rnd() * tremble * 2), beta: 90 + alt, gamma: 0, absolute: true, time: ms + 4 }));
  }
  return { p, out: out.filter(Boolean) };
}
const spread = (views) => { const a = views.map((v) => ((v.az - views[0].az + 540) % 360) - 180); return Math.max(...a) - Math.min(...a); };

test('Android: a trembling compass does not make the map wiggle', () => {
  const { p, out } = android({ seconds: 12, pose: () => [10, 25] });
  assert.equal(p.source, 'absolute'); assert.equal(p.known, true); assert.equal(p.shaky, false);
  const late = out.slice(-750);
  assert.ok(spread(late) < 1, `wanders ${spread(late).toFixed(2)} degrees`); near(late[late.length - 1].az, 10, 1.2); near(late[late.length - 1].alt, 25, 1e-6);
});

test('Android: turning is followed at once, also straight up and through north', () => {
  const { out } = android({ seconds: 10, pose: (t) => [t < 5 ? 350 : t < 6 ? 350 + (t - 5) * 60 : 50, t < 5 ? 20 : 60], tremble: 1 });
  near(out[out.length - 1].az, 50, 1.2); near(out[out.length - 1].alt, 60, 1e-6);
  const turned = out.slice(Math.round((6.05 / 10) * out.length))[0]; near(turned.az, 50, 1.6, 'right after turning');
});

test('Android: a drifting or restarted gyroscope is put right by the compass', () => {
  const slow = android({ seconds: 40, pose: () => [200, 30], drift: 0.05 }).out; near(slow[slow.length - 1].az, 200, 1.5);
  const p = new SG.Pointing(), say = (alpha, absolute, time) => p.feed({ alpha, beta: 120, gamma: 0, absolute, time });
  let v; for (let t = 0; t < 3000; t += 16) { say(-120, false, t); v = say(-30, true, t + 4); } near(v.az, 30, 0.1);
  for (let t = 9000; t < 12000; t += 16) { say(-250, false, t); v = say(-30, true, t + 4); } near(v.az, 30, 0.1, 'after a pause');
  for (let t = 12000; t < 17000; t += 16) { say(-100, false, t); v = say(-30, true, t + 4); } near(v.az, 30, 0.1, 'after a jump');
});

test('Android: without a gyroscope the compass is used as it is', () => {
  const p = new SG.Pointing(); let v;
  for (let t = 0; t < 1000; t += 16) v = p.feed({ alpha: 300, beta: 110, gamma: 0, absolute: true, time: t });
  assert.equal(p.shaky, true); near(v.az, 60, 1e-6); near(v.alt, 20, 1e-6);
});

test('Android: lining up holds, even when the compass disagrees', () => {
  const p = new SG.Pointing(); let v;
  const run = (from, to) => { for (let t = from; t < to; t += 16) { p.feed({ alpha: -190, beta: 120, gamma: 0, absolute: false, time: t }); v = p.feed({ alpha: -100, beta: 120, gamma: 0, absolute: true, time: t + 4 }); } };
  run(0, 2000); near(v.az, 100, 0.1); p.lineUp(108, v.az); run(2000, 20000); near(v.az, 108, 0.1);
});

/** Holds the phone still, then moves away evenly. How fast does the shown direction move, compared with the hand? */
function leave({ gyro, speed = 15, tremble = 2.5, seed = 4 }) {
  const p = new SG.Pointing(), calm = new SG.Calm(), rates = [], still = [];
  let slow = 0, sent = null, last = null;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let ms = 0; ms < 7300; ms += 16) {
    const t = ms / 1000, az = 20 + (t < 5 ? 0 : t < 5.4 ? (speed * (t - 5) ** 2) / 0.8 : speed * (t - 5.2)), rel = az + 77 + rnd() * 0.04;
    // Chrome keeps quiet while a reading changes by less than a tenth of a degree.
    if (gyro && (sent === null || Math.abs(rel - sent) >= 0.1)) { sent = rel; p.feed({ alpha: -rel, beta: 120, gamma: 0, absolute: false, time: ms }); }
    slow = slow * 0.97 + rnd() * tremble * 0.6;
    p.feed({ alpha: -(az + slow + rnd() * tremble), beta: 120, gamma: 0, absolute: true, time: ms + 4 });
    const v = calm.step(p.f, p.u, 0.016, p.shaky);
    if (last !== null && t > 2) (t < 5 ? still : rates).push((((v.az - last + 540) % 360) - 180) / 0.016);
    last = v.az;
  }
  return { still: Math.max(...still.map(Math.abs)), fastest: Math.max(...rates) / speed, back: Math.min(...rates) / speed, shaky: p.shaky };
}

test('moving away from an object is followed evenly, without a jump', () => {
  for (let seed = 5; seed < 12; seed++) for (const speed of [6, 15, 40]) {
    const g = leave({ gyro: true, speed, seed: seed * 97 }), what = `${speed} deg/s: ${JSON.stringify(g)}`;
    assert.equal(g.shaky, false, 'a quiet gyroscope still counts'); assert.ok(g.fastest < 1.25 && g.back > -0.25 && g.still < 2, what);
    const c = leave({ gyro: false, speed, seed: seed * 97 }); assert.equal(c.shaky, true); assert.ok(c.fastest < (speed < 10 ? 3 : 2), `compass only, ${speed} deg/s: ${JSON.stringify(c)}`);
  }
});

test('arriving somewhere: an uneven compass does not push the map away', () => {
  for (const error of [6, 14, 25]) for (let phase = 0; phase < 360; phase += 45) for (const quiet of [true, false]) {
    const p = new SG.Pointing(), calm = new SG.Calm(); let sent = null, seed = 11 + phase, at = null, worst = 0;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    for (let ms = 0; ms < 20000; ms += 16) {
      const t = ms / 1000, x = Math.min(1, Math.max(0, (t - 6) / 3)), az = 20 + 90 * x * x * (3 - 2 * x), rel = az + 77 + 0.03 * t + rnd() * 0.05;
      if (!quiet || sent === null || Math.abs(rel - sent) >= 0.1) { sent = rel; p.feed({ alpha: -rel, beta: 125, gamma: 0, absolute: false, time: ms }); }
      p.feed({ alpha: -(az + error * Math.sin((az - phase) * Math.PI / 180) + rnd() * 2), beta: 125, gamma: 0, absolute: true, time: ms + 4 });
      if (!p.f) continue;
      const v = calm.step(p.f, p.u, 0.016, p.shaky);
      if (t > 9.4) { at ??= v.az; worst = Math.max(worst, Math.abs((((v.az - at) % 360) + 540) % 360 - 180)); } // the hand is still from here on
    }
    assert.equal(p.shaky, false); assert.ok(worst < 2.2, `compass up to ${error} degrees off, phase ${phase}: moved ${worst.toFixed(1)} degrees`);
  }
});

test('a compass that starts out wrong is put right while turning', () => {
  const p = new SG.Pointing(); let v;
  for (let ms = 0; ms < 60000; ms += 16) {
    const t = ms / 1000, az = 60 + 80 * Math.sin(t / 3), wrong = t < 4 ? 30 : 0;
    p.feed({ alpha: -(az + 50), beta: 120, gamma: 0, absolute: false, time: ms }); v = p.feed({ alpha: -(az + wrong), beta: 120, gamma: 0, absolute: true, time: ms + 4 });
    if (ms > 59900) assert.ok(Math.abs(v.az - az) < 6, `still ${(v.az - az).toFixed(1)} off`);
  }
});

test('a gyroscope that really stops hands over to the compass', () => {
  const p = new SG.Pointing(); let v;
  for (let t = 0; t < 3000; t += 16) { p.feed({ alpha: -100, beta: 120, gamma: 0, absolute: false, time: t }); v = p.feed({ alpha: -20, beta: 120, gamma: 0, absolute: true, time: t + 4 }); }
  assert.equal(p.shaky, false); near(v.az, 20, 0.1);
  for (let t = 3000; t < 9000; t += 16) v = p.feed({ alpha: -60, beta: 140, gamma: 0, absolute: true, time: t });
  assert.equal(p.shaky, true); near(v.az, 60, 0.1); near(v.alt, 50, 0.1);
});

test('smoothing works in every position, also straight up', () => {
  for (const [f, u] of [[[0, 0, 1], [0, -1, 0]], [[0, 1, 0], [0, 0, 1]], [[0.6, 0, 0.8], [-0.8, 0, 0.6]]]) for (const shaky of [true, false]) {
    const calm = new SG.Calm(); calm.step([1, 0, 0], [0, 0, 1], 0.016, shaky);
    let v; for (let i = 0; i < 400; i++) v = calm.step(f, u, 0.016, shaky);
    const w = SG.viewOf(f, u); near(v.alt, w.alt, 0.05); assert.ok(calm.behind(f, u) < 0.1, `${f} ${calm.behind(f, u)}`);
  }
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

test('the words and the arrow never contradict each other', () => {
  for (let i = 0; i < 5000; i++) {
    const g = SG.guide({ az: (i * 137.5) % 360, alt: 2 + ((i * 31.7) % 86) }, { az: 0, alt: 5 + ((i * 17.3) % 83) }), s = g.say;
    if (/right/.test(s)) assert.ok(g.dx > 0, s); if (/left/.test(s)) assert.ok(g.dx < 0, s);
    if (/tip up/i.test(s)) assert.ok(g.dy < 0, s); if (/tip down/i.test(s)) assert.ok(g.dy > 0, s);
    if (g.sep > 6) assert.notEqual(s, '');
  }
});

/** A slow approach with a shaky hand. Returns the stages and texts in the order they appeared. */
function approach(path, to, shake = 1.2, fov = 6.5) {
  const guide = new SG.Guide(), seen = [];
  let seed = 11, nx = 0, ny = 0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  for (let ms = 0; ms < path.length * 1000 - 1000; ms += 120) {
    const i = Math.floor(ms / 1000), k = (ms % 1000) / 1000, at = path[i].map((v, n) => v + (path[i + 1][n] - v) * k);
    nx = nx * 0.6 + rnd() * shake; ny = ny * 0.6 + rnd() * shake;
    const view = { az: to.az + (at[0] + nx) / Math.cos((to.alt * Math.PI) / 180), alt: to.alt + at[1] + ny }, sep = SG.guide(view, to).sep;
    const s = guide.step(view, to, { room: 190 - sep * fov, reach: 3.5 }, ms), text = `${s.stage} ${s.say}`.trim();
    if (seen[seen.length - 1] !== text) seen.push(text);
  }
  return seen;
}

test('near the object the guide goes far, near, there, without flickering', () => {
  for (const alt of [15, 40, 65, 80]) {
    const stages = approach([[-40, -10], [-30, -8], [-20, -5], [-12, -3], [-6, -2], [-2, 0], [0, 0], [0, 0], [0, 0]], { az: 180, alt }).map((s) => s.split(' ')[0]);
    assert.deepEqual(stages.filter((s, i) => s !== stages[i - 1]), ['far', 'near', 'there'], `at ${alt} degrees`);
  }
  // Hovering right on an old or new limit, where it used to flip back and forth.
  for (const d of [3.5, 4, 5, 7, 20]) assert.ok(approach([[-30, 0], [-d, 0], [-d, 0], [-d, 0], [-d, 0], [-d, 0], [-d, 0]], { az: 90, alt: 40 }).length <= 5, `hovering at ${d}: ${approach([[-30, 0], [-d, 0], [-d, 0], [-d, 0], [-d, 0], [-d, 0], [-d, 0]], { az: 90, alt: 40 })}`);
});

test('with the object right behind you it keeps turning one way', () => {
  const guide = new SG.Guide(), ways = new Set();
  for (let i = 0; i < 60; i++) { const v = { az: 180 + (i % 2 ? 3 : -3), alt: 20 }; guide.step(v, { az: 0, alt: 25 }, {}, i * 120); ways.add(Math.sign(SG.guide(v, { az: 0, alt: 25 }, guide.way).dx)); }
  assert.equal(ways.size, 1);
});

test('a text has to settle before it replaces another', () => {
  const show = SG.steady(260, 900);
  assert.equal(show('a', 0), 'a');
  for (let t = 100; t < 800; t += 100) assert.equal(show(t % 200 ? 'b' : 'a', t), 'a');
  assert.equal(show('b', 800), 'a'); assert.equal(show('b', 1100), 'b');
});

test('compass correction matches the World Magnetic Model', () => {
  for (const [name, lat, lon, d] of [['Berlin', 52.52, 13.4, 5.21], ['Cologne', 50.94, 6.96, 3.38], ['Munich', 48.14, 11.58, 4.39], ['London', 51.5, -0.12, 1.25], ['Seattle', 47.6, -122.3, 14.84]]) near(SG.declination(lat, lon), d, 0.6, name);
  for (const [lat, lon] of [[90, 180], [-90, -180], [0, 180], [85, 179.9]]) assert.ok(Number.isFinite(SG.declination(lat, lon)));
});
