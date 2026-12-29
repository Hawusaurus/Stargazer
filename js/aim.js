// Turns the phone's motion sensors into "which bit of sky is behind the phone?".
// Directions here are [east, north, up].
(function (SG) {
  'use strict';
  const { DEG, clamp, wrap360, dot, cross, norm } = SG;
  const turn = (a) => (((a % 360) + 540) % 360) - 180;
  const headingOf = (v) => wrap360(Math.atan2(v[0], v[1]) / DEG);
  /** Turn a direction clockwise around the vertical, as seen from above. */
  const spin = ([e, n, z], deg) => { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [e * c + n * s, n * c - e * s, z]; };
  const toward = (az, alt) => [Math.sin(az * DEG) * Math.cos(alt * DEG), Math.cos(az * DEG) * Math.cos(alt * DEG), Math.sin(alt * DEG)];

  /** The phone's own axes (right edge, top edge, out of the screen) from the W3C orientation angles. */
  function phoneAxes(alpha, beta, gamma) {
    const [a, b, g] = [alpha * DEG, beta * DEG, gamma * DEG];
    const [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
    return {
      x: [ca * cg - sa * sb * sg, sa * cg + ca * sb * sg, -cb * sg],
      y: [-sa * cb, ca * cb, sb],
      z: [ca * sg + sa * sb * cg, sa * sg - ca * sb * cg, cb * cg],
    };
  }

  /** Forward and up directions as the map's view: direction, height, and how far the picture is tilted. */
  function viewOf(f, u) {
    const alt = Math.asin(clamp(f[2], -1, 1)) / DEG, az = headingOf(f), r = cross(f, u);
    const a = az * DEG, h = alt * DEG;
    const right = [Math.cos(a), -Math.sin(a), 0], up = [-Math.sin(h) * Math.sin(a), -Math.sin(h) * Math.cos(a), Math.cos(h)];
    return { az, alt, roll: Math.atan2(dot(r, up), dot(r, right)) / DEG };
  }

  /** Works out the direction from raw readings. No browser needed, so it can be tested. */
  SG.Pointing = class {
    constructor(declination = () => 0) { this.declination = declination; this.source = null; this.base = null; this.seen = 0; this.fix = 0; this.fixed = false; this.accuracy = null; }
    get known() { return this.base !== null || this.fixed; }

    feed({ alpha, beta, gamma, absolute, heading, accuracy }, screenAngle = 0) {
      const p = phoneAxes(alpha || 0, beta, gamma);
      if (absolute && alpha != null) { this.source = 'absolute'; this.base = 0; }
      else if (this.source !== 'absolute' && Number.isFinite(heading) && !(accuracy < 0)) {
        this.source = 'compass'; this.accuracy = accuracy ?? null;
        // iPhones give a heading beside freely starting angles. What that heading means is only certain while
        // the phone lies fairly flat, so learn the difference then and trust the steady gyroscope otherwise.
        const flat = p.z[2] > 0.3 && Math.hypot(p.y[0], p.y[1]) > 0.35;
        if (flat && !this.fixed) {
          const off = turn(heading - headingOf(p.y));
          this.seen++;
          this.base = this.base === null ? off : this.base + turn(off - this.base) * Math.max(0.01, 1 / this.seen);
        }
      } else if (!this.source) this.source = 'tilt';
      const by = (this.base || 0) + (this.source === 'tilt' ? 0 : this.declination()) + this.fix;
      const s = Math.sin(screenAngle * DEG), c = Math.cos(screenAngle * DEG);
      this.f = spin(p.z.map((v) => -v), by);
      this.u = spin(p.y.map((v, i) => v * c + p.x[i] * s), by);
      return viewOf(this.f, this.u);
    }

    /** The phone points at something whose real direction is known: from now on, that is right. */
    lineUp(realAz, seenAz) { this.fix += turn(realAz - seenAz); this.fixed = true; }
  };
  Object.assign(SG, { phoneAxes, viewOf });

  /** How far a compass needle is off true north here, in degrees east. */
  SG.declination = (lat, lon) => {
    const { step, rows } = window.SKY_NORTH, w = 360 / step;
    const y = clamp((lat + 80) / step, 0, rows.length - 1.001), x = wrap360(lon + 180) / step;
    const j = Math.floor(y), i = Math.floor(x) % w, fy = y - j, fx = x - Math.floor(x);
    const a = rows[j][i];
    // Blend around the first corner, so 179 and -179 near the poles do not average to zero.
    const near = (v) => a + turn(v - a);
    const top = a + (near(rows[j][(i + 1) % w]) - a) * fx, c = near(rows[j + 1][i]);
    return turn(top + (c + (near(rows[j + 1][(i + 1) % w]) - c) * fx - top) * fy);
  };

  /** Which way to move the phone to get from one view to a place in the sky. */
  SG.guide = (view, to) => {
    const f = toward(view.az, view.alt), t = toward(to.az, to.alt);
    const sep = Math.acos(clamp(dot(f, t), -1, 1)) / DEG;
    const side = turn(to.az - view.az), rise = to.alt - view.alt, across = (2 * Math.asin(Math.abs(Math.sin((side / 2) * DEG)) * Math.cos(to.alt * DEG))) / DEG;
    const wide = to.alt > 78 && Math.abs(rise) > 12 ? 0 : across; // for something overhead, tipping up is enough
    const ro = (view.roll || 0) * DEG;
    let a, b;
    if (sep < 70 || view.alt > 70) {
      const az = view.az * DEG, h = view.alt * DEG;
      a = dot(t, [Math.cos(az), -Math.sin(az), 0]); b = dot(t, [-Math.sin(h) * Math.sin(az), -Math.sin(h) * Math.cos(az), Math.cos(h)]);
    } else { a = Math.sign(side) || 1; b = clamp(rise / 60, -1, 1); }
    const x = a * Math.cos(ro) + b * Math.sin(ro), y = b * Math.cos(ro) - a * Math.sin(ro), l = Math.hypot(x, y) || 1;
    const words = [];
    if (sep >= 5) {
      // Looking straight up, left and right mean nothing, but a compass direction does.
      if (view.alt > 72 && rise < -12) words.push(`lower the phone towards the ${SG.compass(to.az)}`);
      else if (Math.abs(side) > 135 && wide > 25) words.push('turn around');
      else if (wide > 4) words.push(`turn ${side > 0 ? 'right' : 'left'}${wide < 15 ? ' a little' : ''}`);
      if (Math.abs(rise) > 4 && !(view.alt > 72 && rise < -12)) words.push(`tip ${rise > 0 ? 'up' : 'down'}${Math.abs(rise) < 12 ? ' a little' : ''}`);
      if (!words.length) words.push('move a tiny bit');
    }
    const say = words.join(' and ');
    return { sep, dx: x / l, dy: -y / l, say: say && say[0].toUpperCase() + say.slice(1) };
  };

  /** Listens to the sensors and reports a steady view many times a second. */
  SG.createAim = ({ declination, onMove }) => {
    let p = null, frame = 0, last = 0, f = null, u = null, shown = null, wake = null, first = null, heard = false;
    const angle = () => screen.orientation?.angle ?? window.orientation ?? 0;
    const hear = (e) => {
      if (!p || e.beta == null || e.gamma == null) return;
      const absolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
      if (p.source === 'absolute' && !absolute) return;
      heard = true;
      p.feed({ alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute, heading: e.webkitCompassHeading, accuracy: e.webkitCompassAccuracy }, angle());
      first?.();
    };
    const tick = (now) => {
      if (!p) return;
      frame = requestAnimationFrame(tick);
      if (!p.f) return;
      const dt = Math.min(0.4, (now - last) / 1000 || 0.016); last = now;
      if (!f) { f = p.f; u = p.u; }
      // Calm when held still, quick when swung around.
      const gap = Math.acos(clamp(dot(f, p.f), -1, 1)) / DEG + Math.acos(clamp(dot(u, p.u), -1, 1)) / DEG;
      const k = 1 - Math.exp(-dt / (0.28 - 0.22 * clamp(gap / 12, 0, 1)));
      const blend = (a, b) => norm(a.map((v, i) => v + (b[i] - v) * k));
      f = blend(f, p.f); u = blend(u, p.u);
      const id = `${p.known}${p.source}`;
      if (gap < 0.03 && shown === id) return;
      shown = id;
      onMove(viewOf(f, u), p);
    };
    const stayAwake = () => { if (p && !document.hidden) navigator.wakeLock?.request('screen').then((w) => { if (p) wake = w; else w.release(); }, () => {}); };
    const listen = (how) => { for (const t of ['deviceorientationabsolute', 'deviceorientation']) window[`${how}EventListener`](t, hear); };
    const stop = () => {
      p = null; f = u = shown = first = null; cancelAnimationFrame(frame);
      listen('remove'); document.removeEventListener('visibilitychange', stayAwake);
      wake?.release().catch(() => {}); wake = null;
    };
    return {
      /** Must be called straight from a tap, or browsers that ask for permission refuse. Gives 'ok', 'denied' or 'none'. */
      async start() {
        stop();
        const ask = window.DeviceOrientationEvent?.requestPermission;
        let unsure = false; // some browsers fail to ask; then just see whether anything arrives
        if (ask) { try { if (await ask.call(window.DeviceOrientationEvent) !== 'granted') return 'denied'; } catch { unsure = true; } }
        p = new SG.Pointing(declination); heard = false;
        listen('add'); document.addEventListener('visibilitychange', stayAwake); stayAwake();
        await new Promise((done) => { first = done; setTimeout(done, 2500); });
        if (!p) return 'stopped';
        if (!heard) { stop(); return unsure ? 'denied' : 'none'; }
        last = performance.now(); frame = requestAnimationFrame(tick);
        return 'ok';
      },
      stop,
      lineUp(realAz, seenAz) { if (p) { p.lineUp(realAz, seenAz); f = null; } },
    };
  };
})(window.SG = window.SG || {});
