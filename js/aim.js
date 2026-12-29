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

  /** How far one set of phone axes is turned around the vertical against another, in degrees clockwise. */
  const turnedBy = (a, b) => {
    let c = 0, s = 0;
    for (const k of ['x', 'y', 'z']) { c += b[k][0] * a[k][0] + b[k][1] * a[k][1]; s += b[k][1] * a[k][0] - b[k][0] * a[k][1]; }
    return Math.atan2(s, c) / DEG;
  };

  /** Seconds to settle north; degrees a second it may creep later; and how much of a turn may hide a correction. */
  const SETTLE = 2.5, CREEP = 0.12, HIDDEN = 0.07;

  /**
   * Works out the direction from raw readings. No browser needed, so it can be tested.
   * Phones have two senses of direction. The gyroscope is smooth but does not know north; the compass knows north but
   * trembles. So the gyroscope moves the map, and the compass only tells it, slowly, how far it is turned from north.
   */
  SG.Pointing = class {
    constructor(declination = () => 0) {
      this.declination = declination; this.source = null; this.base = null; this.seen = 0; this.fix = 0; this.fixed = false; this.accuracy = null;
      this.gyro = null; this.now = 0; this.learned = 0; this.age = 0; this.miss = 0; this.shown = null; this.busy = 0; this.moved = 0; this.mark = null;
    }
    get known() { return this.base !== null || this.fixed; }
    /** True while only the trembling compass is there to go by. */
    get shaky() { return this.source === 'absolute' && !this.smooth; }
    get smooth() { return this.gyro !== null; }
    /**
     * Browsers send nothing while a sensor reads the same, so a silent gyroscope normally just means a phone held still.
     * It has only really stopped when the compass meanwhile clearly sees the phone move. A compass can wander by a few
     * degrees on its own, but it never tips over, and it does not turn by a quarter.
     */
    stopped(axes) {
      if (this.now - this.gyro.at < 1500) { this.mark = null; return false; }
      this.mark ||= axes;
      const lean = (a) => [a.x[2], a.y[2], a.z[2]];
      return dot(lean(axes), lean(this.gyro.axes)) < Math.cos(5 * DEG) || Math.abs(turnedBy(axes, this.mark)) > 45;
    }

    /**
     * Compares the compass with the gyroscope to learn where north is.
     *
     * A compass is off by a different amount in every direction, more so near metal. Following it everywhere would drag
     * the map along each time the phone comes to rest somewhere new, which feels like being pushed away from the very
     * thing you were led to. So north is settled in the first seconds. From then on it only creeps towards the average
     * of everything seen so far, and nearly all of that hides inside the turns of the hand.
     */
    learnNorth(axes) {
      const off = turnedBy(axes, this.gyro.axes), dt = clamp((this.now - this.learned) / 1000, 0, 0.5), moved = this.moved;
      this.learned = this.now; this.moved = 0;
      if (this.seen === 0) { this.base = this.shown = off; this.miss = this.age = 0; this.seen = 1; return; }
      this.seen++;
      const settling = this.age < SETTLE && !this.fixed, gap = turn(off - this.base);
      if (this.now >= this.busy || settling) { // in a quick turn the two sensors may not be in step
        this.age += dt;
        this.miss += (gap - this.miss) * (1 - Math.exp(-dt / 4));
        // Far beyond what any compass gets wrong, and for long: the gyroscope must have started afresh without a sign.
        if (this.age > SETTLE && Math.abs(this.miss) > 60) { this.seen = 0; return; }
        // The plain average to begin with, later one over about the last minute. After lining up by hand, hardly any say.
        this.base = turn(this.base + gap * (this.fixed ? 1 - Math.exp(-dt / 300) : Math.max(1 / this.seen, dt / clamp(this.age, 0.3, 60))));
      }
      const left = turn(this.base - this.shown), most = settling ? Math.abs(left) * (1 - Math.exp(-dt / 0.5)) : CREEP * dt + HIDDEN * moved;
      this.shown = turn(this.shown + clamp(left, -most, most));
    }

    feed({ alpha, beta, gamma, absolute, heading, accuracy, time }, screenAngle = 0) {
      const p = phoneAxes(alpha || 0, beta, gamma);
      this.now = time ?? this.now + 16;
      if (absolute && alpha != null) {
        this.source = 'absolute';
        if (this.smooth && !this.stopped(p)) { this.learnNorth(p); return this.view(this.gyro.axes, screenAngle); }
        this.base = this.shown = 0; this.seen = 0; this.miss = 0; this.gyro = null;
        return this.view(p, screenAngle);
      }
      if (this.source === 'absolute') {
        // The first gyroscope reading waits for the compass to say where north is.
        if (this.gyro) {
          const by = Math.abs(turnedBy(p, this.gyro.axes)), pause = this.now - this.gyro.at;
          if (by > 15 && (pause > 1500 || by > 0.6 * pause)) this.seen = 0; // no hand turns that fast: the sensor was switched off and starts afresh
          else { if (by > 0.05 * clamp(pause, 1, 100)) this.busy = this.now + 250; if (by > 0.004 * clamp(pause, 1, 100)) this.moved += by; } // over 50 and over 4 degrees a second
        }
        this.gyro = { axes: p, at: this.now };
        return this.view(this.seen ? p : null, screenAngle);
      }
      this.gyro = { axes: p, at: this.now };
      if (Number.isFinite(heading) && !(accuracy < 0)) {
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
      return this.view(p, screenAngle);
    }

    /** Turns phone axes towards true north and keeps them as the direction to show. Without axes the last one stays. */
    view(p, screenAngle) {
      if (p) {
        const by = ((this.source === 'absolute' ? this.shown : this.base) || 0) + (this.source === 'tilt' ? 0 : this.declination()) + this.fix;
        const s = Math.sin(screenAngle * DEG), c = Math.cos(screenAngle * DEG);
        this.f = spin(p.z.map((v) => -v), by);
        this.u = spin(p.y.map((v, i) => v * c + p.x[i] * s), by);
      }
      return this.f ? viewOf(this.f, this.u) : null;
    }

    /** The phone points at something whose real direction is known: from now on, that is right. */
    lineUp(realAz, seenAz) { this.fix += turn(realAz - seenAz); this.fixed = true; }
  };
  Object.assign(SG, { phoneAxes, viewOf });

  /**
   * Takes the tremble out of the direction, evenly. It must never hold on first and then catch up: that looks like the
   * map jumping away. So a bare compass gets a steady, slightly late left and right, while up and down stay direct.
   */
  SG.Calm = class {
    constructor() { this.f = this.u = null; this.raw = this.half = this.yaw = 0; this.speed = 0; }
    /** How far the shown picture is from the real direction, in degrees. */
    behind(f, u) { return (Math.acos(clamp(dot(this.f, f), -1, 1)) + Math.acos(clamp(dot(this.u, u), -1, 1))) / DEG; }
    step(f, u, dt, shaky) {
      const axes = { x: cross(f, u), y: u, z: f };
      if (!this.f) { this.f = f; this.u = u; this.was = axes; return viewOf(f, u); }
      const by = turnedBy(axes, this.was);
      this.was = axes; this.raw += by;
      this.speed += (by / Math.max(dt, 0.004) - this.speed) * (1 - Math.exp(-dt / 0.35));
      if (!shaky) { this.half += by; this.yaw += by; } // the gyroscope is followed directly
      // Twice through the same gentle filter; a real, fast turn shortens the wait bit by bit.
      const k = 1 - Math.exp(-dt * (4 + 0.12 * Math.max(0, Math.abs(this.speed) - 12)));
      this.half += (this.raw - this.half) * k; this.yaw += (this.half - this.yaw) * k;
      const late = this.yaw - this.raw, h = 1 - Math.exp(-dt / (shaky ? 0.12 : 0.12 / (1 + Math.abs(this.speed) / 25))), // the faster, the closer
        blend = (a, b) => norm(a.map((v, i) => v + (b[i] - v) * h));
      this.f = blend(this.f, spin(f, late)); this.u = blend(this.u, spin(u, late));
      return viewOf(this.f, this.u);
    }
  };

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

  /**
   * Which way to move the phone to get from one view to a place in the sky. The words and the arrow come from the same
   * two numbers, so they always agree. `way` keeps turning in one direction when the target is right behind you.
   */
  SG.guide = (view, to, way = 0) => {
    const f = toward(view.az, view.alt), t = toward(to.az, to.alt);
    const sep = Math.acos(clamp(dot(f, t), -1, 1)) / DEG;
    const side = turn(to.az - view.az), rise = to.alt - view.alt;
    const fromTop = view.alt > 72 && rise < -12;
    let across, up, round = false;
    if (sep < 35 || view.alt > 72) {
      // Close by, or near the top of the sky where left and right change quickly: straight towards it.
      const az = view.az * DEG, h = view.alt * DEG;
      const a = dot(t, [Math.cos(az), -Math.sin(az), 0]), b = dot(t, [-Math.sin(h) * Math.sin(az), -Math.sin(h) * Math.cos(az), Math.cos(h)]), l = Math.hypot(a, b) || 1;
      across = (sep * a) / l; up = (sep * b) / l;
    } else {
      // Further away: turn on the spot and tip the phone, without going over the top of your head.
      const wide = (2 * Math.asin(Math.abs(Math.sin((side / 2) * DEG)) * Math.cos(to.alt * DEG))) / DEG;
      across = to.alt > 78 ? 0 : wide * (Math.abs(side) > 150 && way ? way : Math.sign(side) || 1); // for something overhead, tipping up is enough
      up = rise; round = Math.abs(side) > 135 && Math.abs(across) > 25;
    }
    const ro = (view.roll || 0) * DEG, x = across * Math.cos(ro) + up * Math.sin(ro), y = up * Math.cos(ro) - across * Math.sin(ro), l = Math.hypot(x, y) || 1;
    const words = [], little = (v) => (Math.abs(v) < 13 ? ' a little' : '');
    // Looking straight up, left and right mean nothing, but a compass direction does.
    if (fromTop) words.push(`lower the phone towards the ${SG.compass(to.az)}`);
    else {
      const main = Math.max(Math.abs(across), Math.abs(up));
      const counts = (v) => Math.abs(v) > 4 && Math.abs(v) > main * 0.27; // leave out what hardly matters yet
      if (round) words.push('turn around'); else if (counts(across)) words.push(`turn ${across > 0 ? 'right' : 'left'}${little(across)}`);
      if (counts(up)) words.push(`tip ${up > 0 ? 'up' : 'down'}${little(up)}`);
    }
    const say = words.join(' and ');
    return { sep, side, dx: x / l, dy: -y / l, say: say && say[0].toUpperCase() + say.slice(1) };
  };

  /** Shows a new text only once it has settled, so a shaky hand does not make it flip back and forth. */
  SG.steady = (wait = 260, longest = 900) => {
    let shown = null, next = null, since = 0, late = 0;
    return (text, now) => {
      if (shown === null || text === shown) { shown = text; next = null; late = now; return shown; }
      if (text !== next) { next = text; since = now; }
      if (now - since >= wait || now - late >= longest) { shown = text; next = null; late = now; }
      return shown;
    };
  };

  /**
   * Leads to one object in three steps: 'far' (follow the arrow), 'near' (its circle is on the screen: bring it to the
   * middle) and 'there'. Each step is a little easier to stay in than to enter, so it never flickers at the edge.
   */
  SG.Guide = class {
    constructor() { this.stage = 'far'; this.way = 0; this.words = SG.steady(); }
    /** `room` is how far inside the free part of the screen the object is, in pixels; `reach` is what counts as the middle, in degrees. */
    step(view, to, { room = null, reach = 3.5 } = {}, now = 0) {
      const g = SG.guide(view, to, this.way), was = this.stage;
      if (Math.abs(g.side) < 150 || !this.way) this.way = Math.sign(g.side) || 1;
      if (g.sep < reach * (was === 'there' ? 2 : 1)) this.stage = 'there';
      else if (was === 'far' ? room !== null && room > 30 && g.sep < 20 : room !== null && room > 0 && g.sep < 27) this.stage = 'near';
      else this.stage = 'far';
      if (this.stage !== 'far') this.words = SG.steady();
      return { ...g, stage: this.stage, changed: this.stage !== was, say: this.stage === 'far' ? this.words(g.say, now) : '' };
    }
  };

  /** Listens to the sensors and reports a steady view many times a second. */
  SG.createAim = ({ declination, onMove }) => {
    let p = null, frame = 0, last = 0, calm = null, rested = false, shown = null, wake = null, first = null, heard = false, late = 0;
    const angle = () => screen.orientation?.angle ?? window.orientation ?? 0;
    const hear = (e) => {
      if (!p || e.beta == null || e.gamma == null) return;
      const absolute = e.type === 'deviceorientationabsolute' || e.absolute === true;
      heard = true;
      p.feed({ alpha: e.alpha, beta: e.beta, gamma: e.gamma, absolute, heading: e.webkitCompassHeading, accuracy: e.webkitCompassAccuracy, time: performance.now() }, angle());
      // Tilt alone does not know north. The compass may just be a moment behind, so give it that moment.
      if (p.source !== 'tilt') first?.(); else late ||= setTimeout(() => first?.(), 1000);
    };
    const tick = (now) => {
      if (!p) return;
      frame = requestAnimationFrame(tick);
      if (!p.f) return;
      const dt = Math.min(0.4, (now - last) / 1000 || 0.016); last = now;
      calm ||= new SG.Calm();
      const view = calm.step(p.f, p.u, dt, p.shaky), id = `${p.known}${p.source}`;
      if (shown === id && calm.behind(p.f, p.u) < 0.03 && rested) return;
      rested = calm.behind(p.f, p.u) < 0.03; shown = id;
      onMove(view, p);
    };
    const stayAwake = () => { if (p && !document.hidden) navigator.wakeLock?.request('screen').then((w) => { if (p) wake = w; else w.release(); }, () => {}); };
    const listen = (how) => { for (const t of ['deviceorientationabsolute', 'deviceorientation']) window[`${how}EventListener`](t, hear); };
    const stop = () => {
      p = null; calm = shown = first = null; cancelAnimationFrame(frame); clearTimeout(late); late = 0;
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
      lineUp(realAz, seenAz) { if (p) { p.lineUp(realAz, seenAz); calm = null; } },
    };
  };
})(window.SG = window.SG || {});
