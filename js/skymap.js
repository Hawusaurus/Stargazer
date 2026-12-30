// The big map. Stereographic view of the sky, like standing outside and turning your head.
(function (SG) {
  'use strict';
  const { DEG, clamp, wrap360, dot, unit } = SG;
  const D = window.SKY_DATA;

  const { N, x: sx, y: sy, z: sz, mag: smag, hue: shue, HUES } = SG.stars, CONS = SG.CONS;
  const milky = [];
  for (let i = 0; i < D.milkyWay.length; i += 3) milky.push([...unit(D.milkyWay[i], D.milkyWay[i + 1]), D.milkyWay[i + 2]]);

  // ---------- small glow stamps ----------
  const stamp = (size, stops) => {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([p, col]) => r.addColorStop(p, col));
    g.fillStyle = r; g.fillRect(0, 0, size, size);
    return c;
  };
  const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
  const glow = HUES.map((h) => stamp(64, [[0, '#ffffff'], [0.16, '#ffffff'], [0.24, rgba(h, 0.85)], [0.45, rgba(h, 0.18)], [1, rgba(h, 0)]]));
  const mist = stamp(64, [[0, 'rgba(176,196,235,.55)'], [0.5, 'rgba(160,184,228,.2)'], [1, 'rgba(150,176,224,0)']]);
  SG.glowFor = (hex) => (glowFor[hex] ||= stamp(96, [[0, '#ffffff'], [0.12, '#ffffff'], [0.2, rgba(hex, 0.95)], [0.42, rgba(hex, 0.22)], [1, rgba(hex, 0)]]));
  const glowFor = {};
  SG.rgba = rgba;

  const BODY_LOOK = {
    Sun: ['#fff3c4', 13], Moon: ['#f4f1e6', 11], Mercury: ['#d9cdbf', 3], Venus: ['#fff6df', 5], Mars: ['#ff9a6a', 4],
    Jupiter: ['#ffe6bf', 5], Saturn: ['#f7d58f', 4], Uranus: ['#a9e6e4', 2.4], Neptune: ['#8fb0ff', 2.2],
  };

  const lerp = (a, b, t) => a + (b - a) * t;
  const mixCol = (a, b, t) => a.map((x, i) => Math.round(lerp(x, b[i], t)));
  const SKY = [ // sun altitude, straight up, horizon
    [-18, [7, 12, 26], [16, 27, 48]],
    [-12, [9, 18, 40], [30, 48, 82]],
    [-6, [22, 42, 86], [120, 104, 116]],
    [-1, [52, 92, 150], [236, 164, 118]],
    [6, [74, 134, 202], [172, 208, 232]],
    [20, [64, 134, 214], [170, 212, 240]],
  ];
  function skyColours(sun) {
    if (sun <= SKY[0][0]) return SKY[0].slice(1);
    for (let i = 1; i < SKY.length; i++) if (sun < SKY[i][0]) {
      const t = (sun - SKY[i - 1][0]) / (SKY[i][0] - SKY[i - 1][0]);
      return [mixCol(SKY[i - 1][1], SKY[i][1], t), mixCol(SKY[i - 1][2], SKY[i][2], t)];
    }
    return SKY[SKY.length - 1].slice(1);
  }
  SG.skyColours = skyColours;
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  /** Faintest star the eye can pick out for a given Sun height. */
  const twilightLimit = (sun) => (sun > -1 ? -3 : sun > -6 ? lerp(-3, 1.5, (-1 - sun) / 5) : sun > -12 ? lerp(1.5, 4.5, (-6 - sun) / 6) : sun > -17 ? lerp(4.5, 9, (-12 - sun) / 5) : 9);

  const hills = (az) => 1.1 + 0.8 * Math.sin(az * 3 * DEG + 1) + 0.5 * Math.sin(az * 7 * DEG + 2.2) + 0.28 * Math.sin(az * 17 * DEG) + 0.16 * Math.sin(az * 41 * DEG + 0.6);

  SG.SkyMap = class {
    constructor(canvas, { onPick, onMove }) {
      this.canvas = canvas; this.ctx = canvas.getContext('2d');
      this.view = { az: 180, alt: 32, fov: 100, roll: 0 };
      this.following = false; this.aim = null; this.inset = 0; this.ring = 17;
      this.opts = { lines: true, names: true, sky: 6, deep: false };
      this.onPick = onPick; this.onMove = onMove || (() => {});
      this.state = null; this.hits = []; this.dirty = false; this.anim = null;
      new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
      this.resize(); this.bind();
    }

    /** Fits the map into its frame. On phones the list slides over it, so this runs for every step of the finger. */
    resize() {
      const r = this.canvas.parentElement.getBoundingClientRect(), c = this.canvas;
      const w = Math.max(1, r.width), h = Math.max(60, r.height), dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      // The canvas is as tall as the window and the frame cuts it off, so a sliding list never needs a new one.
      if (this.w !== w || this.dpr !== dpr || c.height < Math.round(h * dpr)) {
        const tall = Math.max(h, window.innerHeight);
        c.width = Math.round(w * dpr); c.height = Math.round(tall * dpr); c.style.height = `${tall}px`;
      }
      Object.assign(this, { w, h, dpr });
      if (this.state) this.draw(); // at once, or the edge would flicker while sliding
    }
    set(state) { this.state = state; this.invalidate(); }
    invalidate() { if (!this.dirty) { this.dirty = true; requestAnimationFrame(() => { this.dirty = false; if (this.state) this.draw(); }); } }

    get scale() {
      // In a wide, flat window let the view fill the width; for the whole-sky circle, make it fit.
      const small = Math.min(this.w, this.h), wide = Math.max(small, 0.6 * Math.max(this.w, this.h));
      return lerp(wide, small, clamp((this.view.fov - 110) / 60, 0, 1)) / (4 * Math.tan((this.view.fov * DEG) / 4));
    }
    clampView() {
      const v = this.view;
      v.fov = clamp(v.fov, 3, 195); v.az = wrap360(v.az);
      if (!this.following) { v.alt = clamp(v.alt, 2, 90); v.roll = 0; }
    }

    /** Let the phone hold the camera: any height, any tilt. */
    follow(view) {
      if (!this.following) { cancelAnimationFrame(this.anim); this.following = true; }
      Object.assign(this.view, view); this.clampView(); this.invalidate();
    }
    unfollow() { this.following = false; this.clampView(); this.invalidate(); }

    /** Glide the view to a direction (respects reduced motion). */
    goTo(target, ms = 700) {
      if (this.following) return;
      const from = { ...this.view };
      const to = { ...from, ...target };
      const turn = ((to.az - from.az + 540) % 360) - 180;
      cancelAnimationFrame(this.anim);
      const land = () => { Object.assign(this.view, to); this.clampView(); this.invalidate(); this.onMove(); };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) return land();
      const t0 = performance.now();
      const tick = (now) => {
        const k = clamp((now - t0) / ms, 0, 1);
        const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
        if (k >= 1) return land();
        this.view.az = wrap360(from.az + turn * e);
        this.view.alt = lerp(from.alt, to.alt, e);
        this.view.fov = Math.exp(lerp(Math.log(from.fov), Math.log(to.fov), e));
        this.clampView(); this.invalidate(); this.onMove();
        this.anim = requestAnimationFrame(tick);
      };
      this.anim = requestAnimationFrame(tick);
    }

    bind() {
      const c = this.canvas;
      const pts = new Map();
      let moved = 0, pinch = 0, lastTap = 0;
      const pan = (dx, dy) => {
        if (this.following) return;
        const k = 1 / this.scale / DEG;
        this.view.az -= (dx * k) / Math.max(0.3, Math.cos(this.view.alt * DEG));
        this.view.alt += dy * k;
        this.clampView(); this.invalidate(); this.onMove();
      };
      const zoom = (f) => { this.view.fov *= f; this.clampView(); this.invalidate(); this.onMove(); };
      this.zoomBy = (f) => (this.following ? zoom(f) : this.goTo({ fov: clamp(this.view.fov * f, 3, 195) }, 250));
      c.addEventListener('pointerdown', (e) => {
        cancelAnimationFrame(this.anim);
        c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 1) moved = 0;
        if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; }
      });
      c.addEventListener('pointermove', (e) => {
        const p = pts.get(e.pointerId);
        if (!p) return;
        const dx = e.clientX - p[0], dy = e.clientY - p[1];
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (pts.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) pan(dx, dy); }
        else if (pts.size === 2) {
          const [a, b] = [...pts.values()];
          const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
          if (pinch > 0 && d > 0) zoom(pinch / d);
          pinch = d; pan(dx / 2, dy / 2);
        }
      });
      const up = (e) => {
        if (!pts.delete(e.pointerId) || e.type === 'pointercancel') return;
        if (moved <= 6 && pts.size === 0) {
          const r = c.getBoundingClientRect();
          const now = performance.now();
          if (now - lastTap < 320) { this.zoomBy(0.5); lastTap = 0; } else { lastTap = now; this.pick(e.clientX - r.left, e.clientY - r.top); }
        }
      };
      c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
      c.addEventListener('wheel', (e) => { e.preventDefault(); cancelAnimationFrame(this.anim); zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.0018)); }, { passive: false });
      c.addEventListener('keydown', (e) => {
        const s = this.view.fov * 0.12 * this.scale * DEG;
        const k = { ArrowLeft: [s, 0], ArrowRight: [-s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
        if (k) pan(...k); else if (e.key === '+' || e.key === '=') this.zoomBy(0.7); else if (e.key === '-') this.zoomBy(1.4); else return;
        e.preventDefault();
      });
    }

    /** How far a direction is inside the free part of the screen, in pixels; negative outside it, null behind you. */
    room(v) {
      const p = this.project?.(v);
      return p ? Math.min(p[0], this.w - p[0], p[1], this.h - (this.inset || 0) - p[1]) : null;
    }

    pick(x, y) {
      let best = null;
      for (const h of this.hits) {
        const d = Math.hypot(h.x - x, h.y - y) - h.r;
        if (d < 18 && (!best || d - h.pri * 6 < best.d)) best = { d: d - h.pri * 6, id: h.id };
      }
      this.onPick(best ? best.id : null);
    }

    draw() {
      const { ctx, w, h, view, state, opts } = this;
      const { date, loc, selected } = state;
      // Where the planets are only changes with time and place, not when the view turns.
      const when = `${+date}|${loc.lat}|${loc.lon}`;
      if (this.sky?.when !== when) this.sky = { when, frame: SG.horizonFrame(date, loc), bodies: Object.fromEntries(SG.BODIES.map((b) => [b, SG.bodyVector(b, date, loc)])) };
      const { frame, bodies } = this.sky;
      const cam = SG.camera(view.az, view.alt, frame);
      const S = this.scale, cx = w / 2, cy = h / 2;
      const roll = view.roll * DEG, cr = Math.cos(roll), sr = Math.sin(roll);
      const R = cam.r.map((v, i) => v * cr + cam.u[i] * sr), U = cam.u.map((v, i) => v * cr - cam.r[i] * sr), F = cam.f;
      const hits = (this.hits = []);
      const project = (v) => {
        const k = 1 + dot(v, F);
        if (k < 0.06) return null;
        const q = (2 * S) / k;
        return [cx + dot(v, R) * q, cy - dot(v, U) * q, k];
      };
      this.project = project;
      const on = (p, m = 20) => p && p[0] > -m && p[0] < w + m && p[1] > -m && p[1] < h + m;
      const sunAlt = SG.altAz(bodies.Sun.v, frame).alt;

      // ---- sky colour ----
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      const [zen, hor] = skyColours(sunAlt);
      const a = Math.max(view.alt, -60) * DEG;
      const hr = (2 / Math.sin(a)) * S, low = view.alt < 3;
      const reachOut = Math.hypot(w, h) / 2 + 2;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(roll); ctx.translate(-cx, -cy);
      if (low ? S < 1600 : hr < 60000) {
        const zy = cy - 2 * Math.tan((Math.PI / 2 - a) / 2) * S;
        const hy = cy - (2 / Math.tan(a)) * S;
        // Near the horizon the circle is so large that a straight fade looks the same.
        const g = low ? ctx.createLinearGradient(cx, zy, cx, cy + 2 * Math.tan(a / 2) * S) : ctx.createRadialGradient(cx, zy, 0, cx, hy, hr);
        g.addColorStop(0, css(zen)); g.addColorStop(0.55, css(mixCol(zen, hor, 0.22))); g.addColorStop(0.86, css(mixCol(zen, hor, 0.62))); g.addColorStop(1, css(hor));
        ctx.fillStyle = g;
      } else ctx.fillStyle = css(mixCol(zen, hor, clamp(1 - view.alt / 45, 0, 1) * 0.6));
      ctx.fillRect(cx - reachOut, cy - reachOut, 2 * reachOut, 2 * reachOut);
      ctx.restore();

      // Fewer stars in the wide view so the shapes stay readable; more as you zoom in, as a telescope would.
      const eye = Math.min(opts.sky, twilightLimit(sunAlt));
      const reach = view.fov > 90 ? 5.3 : view.fov > 45 ? 6 : view.fov > 20 ? 7 : 8.2;
      const limit = view.fov > 45 ? Math.min(eye, reach) : Math.min(twilightLimit(sunAlt), reach);
      const dark = clamp((-sunAlt - 5) / 9, 0, 1);

      // ---- Milky Way ----
      if (dark > 0.3 && opts.sky > 4.6) {
        ctx.globalCompositeOperation = 'lighter';
        const strength = (opts.sky > 5.5 ? 0.115 : 0.05) * dark * (selected?.kind === 'milkyway' ? 1.5 : 1);
        for (const m of milky) {
          const p = project(m);
          if (!p) continue;
          const r = (2 * S * 5.2 * DEG) / p[2];
          if (!on(p, r)) continue;
          ctx.globalAlpha = strength * m[3] * 0.5;
          ctx.drawImage(mist, p[0] - r, p[1] - r, 2 * r, 2 * r);
        }
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
      }

      // ---- constellation lines ----
      const selCon = selected?.con ? new Set([selected.con, ...(selected.also || [])]) : null;
      if ((opts.lines || selCon) && dark > 0) {
        ctx.lineCap = 'round';
        for (const c of CONS) {
          const hot = selCon?.has(c.id);
          if (!opts.lines && !hot) continue;
          ctx.strokeStyle = hot ? `rgba(255,205,120,${0.85 * dark})` : `rgba(142,174,226,${(c.rank === 1 ? 0.36 : 0.22) * dark})`;
          ctx.lineWidth = hot ? 1.8 : 1;
          ctx.beginPath();
          for (const line of c.lines) {
            let prev = null;
            for (const v of line) {
              const p = project(v);
              if (prev && p && prev[2] > 0.2 && p[2] > 0.2) {
                const dx = p[0] - prev[0], dy = p[1] - prev[1], len = Math.hypot(dx, dy);
                if (len > 12 && len < 4000) {
                  const q = 5 / len;
                  ctx.moveTo(prev[0] + dx * q, prev[1] + dy * q); ctx.lineTo(p[0] - dx * q, p[1] - dy * q);
                }
              }
              prev = p;
            }
          }
          ctx.stroke();
        }
      }

      // ---- stars ----
      const boost = view.fov < 45 ? 1.25 : 1;
      for (let i = 0; i < N; i++) {
        const m = smag[i];
        if (m > limit) break;
        const k = 1 + sx[i] * F[0] + sy[i] * F[1] + sz[i] * F[2];
        if (k < 0.1) continue;
        const q = (2 * S) / k;
        const x = cx + (sx[i] * R[0] + sy[i] * R[1] + sz[i] * R[2]) * q;
        if (x < -8 || x > w + 8) continue;
        const y = cy - (sx[i] * U[0] + sy[i] * U[1] + sz[i] * U[2]) * q;
        if (y < -8 || y > h + 8) continue;
        const fade = clamp((limit - m) * 0.9 + 0.22, 0, 1);
        const r = clamp((5.4 - m) * 0.46 + 0.55, 0.55, 4.6) * boost;
        if (r > 1.15) {
          const d = r * 3.4;
          ctx.globalAlpha = fade;
          ctx.drawImage(glow[shue[i]], x - d, y - d, 2 * d, 2 * d);
        } else {
          ctx.globalAlpha = fade * 0.85;
          ctx.fillStyle = HUES[shue[i]];
          ctx.fillRect(x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4);
        }
      }
      ctx.globalAlpha = 1;

      // Labels avoid each other; the important ones go first.
      const boxes = [], named = [];
      const free = (b) => !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
      const before = this.following ? this.placed : null;
      this.placed = new Map();
      const label = (text, x, y, { size = 13, color = '#dfe8f7', weight = 400, center = false, gap = 9, force = false, spacing = '0px' } = {}) => {
        ctx.font = `${weight} ${size}px "Atkinson Hyperlegible", system-ui, sans-serif`;
        ctx.letterSpacing = spacing;
        const tw = ctx.measureText(text).width;
        const spots = center ? [[x - tw / 2, y]] : [[x + gap, y + size * 0.35], [x - gap - tw, y + size * 0.35], [x - tw / 2, y + gap + size], [x - tw / 2, y - gap]];
        // While the phone holds the map, names keep their place, and new ones need clear room, so a shaky hand does not make them flicker.
        const old = before?.get(text), pad = before && old === undefined ? 7 : 0;
        for (const n of old ? [old, ...spots.keys()] : spots.keys()) {
          const [lx, ly] = spots[n] || spots[0], b = [lx - 3, ly - size, lx + tw + 3, ly + 4];
          if (!force && (!free(pad ? [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad] : b) || b[0] < pad || b[2] > w - pad)) continue;
          boxes.push(b); this.placed.set(text, n);
          ctx.lineWidth = 3; ctx.strokeStyle = css(mixCol(zen, [4, 8, 18], 0.4), 0.75); ctx.lineJoin = 'round';
          ctx.strokeText(text, lx, ly);
          ctx.fillStyle = color; ctx.fillText(text, lx, ly);
          ctx.letterSpacing = '0px';
          return true;
        }
        ctx.letterSpacing = '0px';
        return false;
      };
      // The compass letters are drawn last, on the ground, but keep their place free from the start.
      const letters = this.compassLetters(project, frame);
      for (const c of letters) boxes.push([c.x - c.size * 0.5 * c.t.length, c.y - c.size, c.x + c.size * 0.5 * c.t.length, c.y + 4]);
      const above = (v) => dot(v, frame.z) > 0.012;

      // ---- Sun, Moon and planets ----
      for (const b of SG.BODIES) {
        const { v, dist } = bodies[b];
        const p = project(v);
        if (!on(p, 60) || !above(v)) continue;
        if (b === 'Neptune' || b === 'Uranus') { if (view.fov > 70 && selected?.body !== b) continue; if (dark < 0.7) continue; }
        else if (b !== 'Sun' && b !== 'Moon' && sunAlt > (b === 'Venus' ? 0 : -3)) continue;
        const [col, base] = BODY_LOOK[b];
        const real = SG.angularRadius(b, dist) / 60 * DEG * S;
        const r = Math.max(base, real);
        if (b === 'Moon') this.drawMoon(p, r, bodies, R, U, F, sunAlt);
        else {
          const d = r * (b === 'Sun' ? 5 : 3.6);
          ctx.drawImage(SG.glowFor(col), p[0] - d, p[1] - d, 2 * d, 2 * d);
          if (b === 'Saturn') {
            ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.ellipse(p[0], p[1], r * 2, r * 0.6, -0.35, 0, 7); ctx.stroke();
          }
        }
        label(b === 'Moon' ? 'Moon' : b, p[0], p[1], { size: 15, weight: 700, color: b === 'Sun' ? '#7a3b00' : '#fff1d6', gap: r + (selected?.body === b ? 16 : 8) });
        hits.push({ x: p[0], y: p[1], r, pri: 3, id: b === 'Sun' ? 'sun' : b.toLowerCase() });
      }

      // ---- the name of the Milky Way: after the planets, but before the many small names along the band ----
      if (opts.names && dark > 0.35 && opts.sky > 4.6) this.drawBandName(ctx, project, frame, free, boxes, selected?.kind === 'milkyway');

      // ---- telescope targets ----
      if (dark > 0.35) {
        for (const t of SG.TARGETS) {
          if (t.body || t.kind === 'constellation' || t.kind === 'star' || (t.deep && opts.deep)) continue;
          if (view.fov > 70 && t.prio < 7 && t !== selected) continue;
          const v = (t.vec ||= unit(t.ra * 15, t.dec));
          const p = project(v);
          if (!on(p) || !above(v)) continue;
          const real = ((t.size || 0) / 120) * DEG * S;
          const r = clamp(real, 6, 60);
          if (t.kind !== 'double') {
            ctx.strokeStyle = 'rgba(150,226,214,.75)'; ctx.lineWidth = 1.2;
            ctx.setLineDash(t.kind === 'cluster' ? [2.5, 2.5] : []);
            ctx.beginPath();
            if (t.kind === 'galaxy') ctx.ellipse(p[0], p[1], r, r * 0.45, -0.5, 0, 7); else ctx.arc(p[0], p[1], r, 0, 7);
            ctx.stroke(); ctx.setLineDash([]);
          } else {
            ctx.strokeStyle = 'rgba(255,214,150,.7)'; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.arc(p[0], p[1], 7, 0, 7); ctx.stroke();
          }
          if (view.fov < 125 && label(t.name, p[0], p[1], { size: 12, color: t.kind === 'double' ? '#f6d9a8' : '#a8e6db', gap: r + 5 })) named.push(v);
          hits.push({ x: p[0], y: p[1], r, pri: 2, id: t.id });
        }
      }

      // ---- black holes, pulsars and friends ----
      if (SG.DEEP && (opts.deep || selected?.deep)) {
        for (const t of SG.DEEP) {
          if (!opts.deep && t !== selected) continue;
          const v = (t.vec ||= unit(t.ra * 15, t.dec)), p = project(v);
          if (!on(p) || !above(v)) continue;
          const r = view.fov > 110 ? 9 : 13;
          ctx.globalAlpha = dark > 0.35 ? 1 : 0.55;
          SG.deepGlyph(ctx, t, p[0], p[1], r);
          ctx.globalAlpha = 1;
          if (view.fov < 125) label(t.name, p[0], p[1], { size: 12, color: '#ffc9a3', gap: r + 5 });
          hits.push({ x: p[0], y: p[1], r, pri: 2, id: t.id });
        }
      }

      // ---- star names ----
      const nameLimit = Math.min(limit - 0.5, view.fov > 110 ? 1.3 : view.fov > 70 ? 1.9 : view.fov > 40 ? 2.8 : view.fov > 20 ? 4 : 6);
      for (const s of SG.namedStars) {
        if (s.mag > Math.max(nameLimit, 3.5) && s !== selected) break;
        const p = project(s.vec);
        if (!on(p) || !above(s.vec)) continue;
        if (s.mag <= nameLimit && (s.proper || view.fov < 25) && !named.some((v) => dot(v, s.vec) > 0.999998)) label(s.name, p[0], p[1], { size: 12, color: '#c3d1e8', gap: 7 });
        if (s.mag <= limit) hits.push({ x: p[0], y: p[1], r: 2, pri: s.mag < 2 ? 1 : 0, id: s.id });
      }

      // ---- constellation names ----
      if (opts.names && dark > 0.35) {
        for (const c of CONS) {
          const hot = selCon?.has(c.id);
          if (!hot && (c.rank > 1 && view.fov > 75 || c.rank > 2 && view.fov > 45)) continue;
          const p = project(c.v);
          if (!on(p) || !above(c.v)) continue;
          if (label(c.name, p[0], p[1], { size: hot ? 15 : 13, color: hot ? '#ffd58c' : '#8fa8d2', center: true, spacing: '1.5px' })) {
            const t = SG.TARGETS.find((x) => x.con === c.id);
            hits.push({ x: p[0], y: p[1], r: 14, pri: -1, id: t ? t.id : `con-${c.id}` });
          }
        }
      }

      this.drawGround(ctx, project, frame, sunAlt);
      for (const c of letters) label(c.t, c.x, c.y, { size: c.size, weight: 700, color: c.t.length === 1 ? '#ffd58c' : '#b9a47a', center: true, force: true });
      if (selected) this.drawSelection(ctx, project, selected, date, loc, frame, S);
      if (this.following) this.drawAim(ctx, project);
    }

    /** Writes "Milky Way" along the band, where there is room. It stays at its place in the sky as long as it can. */
    drawBandName(ctx, project, frame, free, boxes, hot) {
      // The glow wanders a little to both sides of its middle line. The name goes where the glow is.
      this.glow ||= (() => {
        const sum = Array.from({ length: 90 }, () => [0, 0]);
        for (const m of milky) { const [l, b] = SG.bandPlace(m); if (Math.abs(b) < 14) for (let k = -2; k <= 2; k++) { const s = sum[(Math.round(l / 4) + k + 90) % 90]; s[0] += b * m[3]; s[1] += m[3]; } }
        return sum.map(([b, n]) => (n ? b / n : 0));
      })();
      const spot = (l) => SG.bandPoint(l, this.glow[(l / 4) % 90]);
      const { w, h } = this, text = 'Milky Way';
      ctx.font = `400 ${w < 620 ? 13 : 15}px "Atkinson Hyperlegible", system-ui, sans-serif`; ctx.letterSpacing = w < 620 ? '3px' : '4px';
      const half = ctx.measureText(text).width / 2, small = w < 620; // on a phone, buttons cover the edges of the map
      const edge = small ? [14, 66, w - 62, h - 68] : [24, 24, w - 70, h - 60];
      // Better not on top of a cluster, a bright star or the name of a constellation.
      let busy = null;
      const look = () => [...[...SG.TARGETS, ...(this.opts.deep && SG.DEEP ? SG.DEEP : [])].filter((t) => !t.body && t.kind !== 'constellation').map((t) => (t.vec ||= unit(t.ra * 15, t.dec))), ...SG.namedStars.filter((s) => s.mag < 2).map((s) => s.vec), ...CONS.filter((c) => c.rank === 1).map((c) => c.v)].map((v) => dot(v, frame.z) > 0 && project(v)).filter(Boolean);
      const at = (l) => {
        const v = spot(l), p = dot(v, frame.z) > 0.1 && project(v), q = p && project(spot((l + 4) % 360));
        if (!q || p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) return null;
        // Both ends have to be clear of the ground too.
        const reach = (4 * (half + 10)) / Math.max(1, Math.hypot(q[0] - p[0], q[1] - p[1]));
        if (reach > 60 || [-reach, reach].some((d) => dot(SG.bandPoint(l + d, this.glow[(l / 4) % 90]), frame.z) < 0.1)) return null;
        let turn = Math.atan2(q[1] - p[1], q[0] - p[0]);
        if (turn > Math.PI / 2) turn -= Math.PI; else if (turn < -Math.PI / 2) turn += Math.PI; // never upside down
        const spots = [-1, -0.67, -0.33, 0, 0.33, 0.67, 1].map((k) => [p[0] + k * half * Math.cos(turn), p[1] + k * half * Math.sin(turn)]);
        const fits = spots.every(([x, y]) => x > edge[0] && x < edge[2] && y > edge[1] && y < edge[3] && free([x - 11, y - 11, x + 11, y + 11]));
        const over = fits && l !== this.bandAt && (busy ||= look()).filter((b) => spots.some(([x, y]) => Math.hypot(b[0] - x, b[1] - y) < 20)).length;
        return fits ? { l, p, turn, spots, far: Math.hypot(p[0] - w / 2, p[1] - h * 0.45) + (over || 0) * 110 } : null;
      };
      // Zoomed out, the letters cover more sky, so what was a clear spot may not be one any more.
      if (Math.abs(Math.log(this.view.fov / (this.bandFov || 1))) > 0.2) { this.bandAt = null; this.bandFov = this.view.fov; }
      let best = this.bandAt == null ? null : at(this.bandAt);
      if (!best) for (let l = 0; l < 360; l += 4) { const s = at(l); if (s && (!best || s.far < best.far)) best = s; }
      this.bandAt = best ? best.l : null;
      if (best) {
        ctx.save(); ctx.translate(best.p[0], best.p[1]); ctx.rotate(best.turn);
        ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(10,18,36,.6)'; ctx.strokeText(text, -half, 5);
        ctx.fillStyle = hot ? '#ffd58c' : '#c2cbe6'; ctx.fillText(text, -half, 5); ctx.restore();
        for (const [x, y] of best.spots) { boxes.push([x - 11, y - 11, x + 11, y + 11]); this.hits.push({ x, y, r: 7, pri: 0, id: 'milky-way' }); }
      }
      ctx.letterSpacing = '0px';
    }

    drawMoon(p, r, bodies, R, U, F, sunAlt) {
      const { ctx } = this;
      const m = bodies.Moon, s = bodies.Sun;
      // The Sun is so far away that its direction from the Moon is nearly its direction from us.
      const g = [0, 1, 2].map((i) => s.v[i] * s.dist - m.v[i] * m.dist);
      const l = Math.hypot(...g);
      const sd = g.map((x) => x / l);
      const lx = dot(sd, R), ly = dot(sd, U), lz = -dot(sd, m.v);
      if (sunAlt < 0) { const d = r * 4.5; ctx.globalAlpha = 0.35; ctx.drawImage(mist, p[0] - d, p[1] - d, 2 * d, 2 * d); ctx.globalAlpha = 1; }
      ctx.save();
      ctx.translate(p[0], p[1]); ctx.rotate(Math.atan2(-ly, lx));
      ctx.fillStyle = sunAlt > -4 ? 'rgba(120,150,190,.35)' : '#2b3345';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#f7f3e6';
      SG.phasePath(ctx, r, lz); ctx.fill();
      ctx.restore();
    }

    /** False when zoomed in so far above the horizon that no ground can be in view. */
    seesGround() { return !(this.view.alt - ((this.following ? Math.hypot(this.w, this.h) : this.h) / 2 / this.scale / DEG) * 1.2 > 6 && this.view.fov < 60); }

    /** Turns a compass direction and height into a place on the screen. */
    pointer(project, frame) {
      return (az, alt) => {
        const a = az * DEG, e = alt * DEG;
        const n = Math.cos(e) * Math.cos(a), wst = -Math.cos(e) * Math.sin(a), z = Math.sin(e);
        return project([0, 1, 2].map((i) => n * frame.n[i] + wst * frame.w[i] + z * frame.z[i]));
      };
    }

    compassLetters(project, frame) {
      if (!this.seesGround()) return [];
      const { w, h, view } = this, point = this.pointer(project, frame);
      return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].flatMap((t, i) => {
        const p = point(i * 45, view.fov > 150 ? -4.5 : -2.6);
        if (!p || p[2] < 0.25 || p[0] < 8 || p[0] > w - 8 || p[1] > h + 60) return [];
        return [{ t, x: p[0], y: clamp(p[1], 18, h - (this.inset || (w < 620 ? 62 : 8))), size: t.length === 1 ? 18 : 13 }];
      });
    }

    drawGround(ctx, project, frame, sunAlt) {
      if (!this.seesGround()) return;
      const { w, h, view, scale: S } = this, point = this.pointer(project, frame);
      const ring = Math.abs(view.alt) > 22, reach = ring ? 180 : 150, down = [-Math.sin(view.roll * DEG) * 40 * S, Math.cos(view.roll * DEG) * 40 * S];
      const step = view.fov < 40 ? 0.25 : 1;
      const day = clamp((sunAlt + 8) / 12, 0, 1);
      const layer = (lift, colour) => {
        ctx.fillStyle = colour;
        ctx.beginPath();
        // Looking well up, the horizon is a circle around the sky; looking well down, a circle around the ground.
        if (ring && view.alt > 0) ctx.rect(-10, -10, w + 20, h + 20);
        let start = null, end = null;
        for (let d = -reach; d <= reach; d += step) {
          const az = view.az + d;
          const p = point(az, (hills(az + lift * 60) * 0.7 + lift * 0.9));
          if (!p) continue;
          if (start) ctx.lineTo(p[0], p[1]); else { ctx.moveTo(p[0], p[1]); start = p; }
          end = p;
        }
        // In between it is nearly a straight line, so everything on the down side of it is ground.
        if (!ring && start) { ctx.lineTo(end[0] + down[0], end[1] + down[1]); ctx.lineTo(start[0] + down[0], start[1] + down[1]); }
        ctx.closePath(); ctx.fill('evenodd');
      };
      layer(0.9, css(mixCol([14, 24, 40], [70, 104, 104], day)));
      layer(0, css(mixCol([6, 11, 20], [40, 64, 56], day)));
    }

    /** The middle of the screen, and an arrow towards something that is not in view. */
    drawAim(ctx, project) {
      const { w, h, aim } = this, cx = w / 2, cy = h / 2, wide = aim?.lining;
      ctx.lineCap = 'round'; ctx.lineWidth = wide ? 3 : 1.5; ctx.strokeStyle = wide ? '#ffcf7a' : 'rgba(223,232,247,.6)';
      if (aim?.stage === 'there') { if (!aim.big) return; ctx.strokeStyle = '#7ff0c0'; ctx.lineWidth = 4; } // the green circle says it all; a constellation has none
      const r = wide ? 26 : 13;
      for (let i = 0; i < 4; i++) { const c = Math.cos(i * Math.PI / 2), s = Math.sin(i * Math.PI / 2); ctx.beginPath(); ctx.moveTo(cx + c * r, cy + s * r); ctx.lineTo(cx + c * (r + 9), cy + s * (r + 9)); ctx.stroke(); }
      if (!aim?.to || wide) return;
      const p = project(aim.vector), away = p ? Math.hypot(p[0] - cx, p[1] - cy) : Infinity;
      ctx.save();
      if (aim.stage === 'near' && p) {
        // Its circle is on the screen: a line from the middle leads right up to it, and fades as the two meet.
        const from = 25, to = away - this.ring - 6;
        if (to > from) {
          ctx.globalAlpha = clamp((to - from) / 24, 0, 1);
          ctx.translate(cx, cy); ctx.rotate(Math.atan2(p[1] - cy, p[0] - cx));
          for (const [width, colour] of [[7, 'rgba(8,14,26,.75)'], [3, '#ffcf7a']]) {
            ctx.lineWidth = width; ctx.strokeStyle = colour; ctx.lineJoin = 'round';
            ctx.beginPath(); ctx.moveTo(from, 0); ctx.lineTo(to, 0); ctx.moveTo(to - 11, -10); ctx.lineTo(to, 0); ctx.lineTo(to - 11, 10); ctx.stroke();
          }
        }
      } else if (aim.stage === 'far') {
        // Further off, an arrow circles the middle, where the eye already is.
        const { dx, dy } = SG.guide(this.view, aim.to, aim.way), reach = clamp(Math.min(w / 2 - 78, h / 2 - (this.inset || 8) - 34), 44, 110);
        ctx.translate(cx + dx * reach, cy + dy * reach); ctx.rotate(Math.atan2(dy, dx));
        ctx.beginPath(); ctx.moveTo(24, 0); ctx.lineTo(-10, -20); ctx.lineTo(-3, 0); ctx.lineTo(-10, 20); ctx.closePath();
        ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,14,26,.85)'; ctx.stroke(); ctx.fillStyle = '#ffcf7a'; ctx.fill();
      }
      ctx.restore();
    }

    drawSelection(ctx, project, t, date, loc, frame, S) {
      if (t.kind === 'constellation' || t.kind === 'milkyway') return;
      const v = SG.vectorOf(t, date, loc);
      if (dot(v, frame.z) < 0) return;
      const p = project(v);
      if (!p) return;
      const r = clamp(((t.size || 0) / 120) * DEG * S + 8, 17, 90);
      this.ring = r;
      const there = this.following && this.aim?.stage === 'there';
      ctx.strokeStyle = there ? '#7ff0c0' : '#ffcf7a'; ctx.lineWidth = there ? 4 : 2; ctx.lineCap = 'round';
      if (there) { ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.stroke(); return; }
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(p[0], p[1], r, i * Math.PI / 2 + 0.35, (i + 1) * Math.PI / 2 - 0.35); ctx.stroke(); }
    }
  };

  /** Outline of the lit part of a ball. The Sun is towards +x; lz is how much it shines from our side (-1..1). */
  SG.phasePath = (ctx, r, lz, squash = 1) => {
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * squash, 0, -Math.PI / 2, Math.PI / 2);
    ctx.ellipse(0, 0, Math.abs(lz) * r, r * squash, 0, Math.PI / 2, -Math.PI / 2, lz < 0);
    ctx.closePath();
  };
})(window.SG = window.SG || {});
