// What you see when you look into the telescope. Positions, sizes, ring tilt, phases and moons are
// calculated; the soft glow of clusters, nebulae and galaxies is an illustration.
(function (SG) {
  'use strict';
  const { DEG, clamp, dot, cross, norm } = SG;
  const TAU = Math.PI * 2;

  const rng = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261);
  const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());

  // ---------- the Moon's surface, built once: brightness and height ----------
  const TW = 1024, TH = 512;
  let moonTex = null;
  function buildMoon() {
    const albedo = new Float32Array(TW * TH), height = new Float32Array(TW * TH);
    const r = rng(20260704);
    // Smooth value noise, wrapped in longitude
    const grid = (nx, ny) => { const g = Float32Array.from({ length: nx * (ny + 1) }, () => r()); return (u, v) => {
      const x = u * nx, y = v * ny, x0 = Math.floor(x), y0 = Math.min(ny - 1, Math.floor(y));
      const s = (t) => t * t * (3 - 2 * t), fx = s(x - x0), fy = s(y - y0);
      const at = (i, j) => g[(i % nx) + j * nx];
      return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
    }; };
    const n1 = grid(24, 12), n2 = grid(64, 32), n3 = grid(180, 90), n4 = grid(420, 210);
    const seas = SG.MOON_SEAS.map(([, la, lo, wKm, hKm]) => ({ v: SG.unit(lo, la), la, lo, a: wKm / 2 / 30.32, b: hKm / 2 / 30.32 }));
    for (let y = 0; y < TH; y++) {
      const lat = 90 - ((y + 0.5) / TH) * 180;
      for (let x = 0; x < TW; x++) {
        const lon = ((x + 0.5) / TW) * 360 - 180;
        const u = x / TW, v = y / TH, i = y * TW + x;
        const wob = (n1(u, v) - 0.5) * 0.75 + (n2(u, v) - 0.5) * 0.7 + (n3(u, v) - 0.5) * 0.34;
        let sea = 0;
        for (const s of seas) {
          const dx = (lon - s.lo) * Math.cos(((lat + s.la) / 2) * DEG), dy = lat - s.la;
          if (Math.abs(dx) > s.a * 1.7 || Math.abs(dy) > s.b * 1.7) continue;
          sea = Math.max(sea, clamp((1.04 + wob - Math.hypot(dx / s.a, dy / s.b)) / 0.34, 0, 1));
        }
        const rough = (n3(u, v) - 0.5) * 0.1 + (n4(u, v) - 0.5) * 0.09;
        albedo[i] = (0.8 + rough + (n2(u, v) - 0.5) * 0.12) * (1 - sea) + (0.4 + rough * 0.5 + (n1(u, v) - 0.5) * 0.14) * sea;
        height[i] = ((n3(u, v) - 0.5) * 1.5 + (n4(u, v) - 0.5) * 1.1 + (n2(u, v) - 0.5) * 1.6) * (1 - sea * 0.93);
      }
    }
    // Round dents with a raised rim
    const crater = (la, lo, radDeg, depth, tint = 0, floor = 0) => {
      const c = SG.unit(lo, la), reach = radDeg * 1.7;
      const y0 = Math.max(0, Math.floor(((90 - la - reach) / 180) * TH)), y1 = Math.min(TH - 1, Math.ceil(((90 - la + reach) / 180) * TH));
      const wide = reach / Math.max(0.12, Math.cos(la * DEG));
      const x0 = Math.floor(((lo - wide + 180) / 360) * TW), x1 = Math.ceil(((lo + wide + 180) / 360) * TW);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const xx = ((x % TW) + TW) % TW;
        const q = SG.unit(((xx + 0.5) / TW) * 360 - 180, 90 - ((y + 0.5) / TH) * 180);
        const d = Math.acos(clamp(dot(c, q), -1, 1)) / DEG / radDeg;
        if (d > 1.7) continue;
        const i = y * TW + xx;
        const bowl = d < 1 ? -depth * (1 - Math.max(d, floor) ** 2.4) + depth * 0.55 * d ** 6 : depth * 0.55 * ((1.7 - d) / 0.7) ** 2;
        height[i] = height[i] * (d < 1 ? 0.35 : 1) + bowl;
        if (tint && d < 1) albedo[i] = albedo[i] * (1 - Math.abs(tint)) + (tint < 0 ? 0.3 : 0.98) * Math.abs(tint);
      }
    };
    for (let k = 0; k < 1500; k++) {
      const la = Math.asin(r() * 2 - 1) / DEG, lo = r() * 210 - 105;
      const x = Math.floor(((lo + 180) / 360) * TW), y = Math.floor(((90 - la) / 180) * TH);
      const onSea = albedo[y * TW + x] < 0.55;
      if (onSea && r() < 0.86) continue;
      const rad = 0.35 + 0.35 * (r() ** -0.55 - 1);
      if (rad < 3.2) crater(la, lo, rad, 1.1 + rad * 1.1, 0);
    }
    for (const [, la, lo, km, kind] of SG.MOON_FEATURES) {
      const rad = km / 2 / 30.32;
      crater(la, lo, rad, 2.2 + rad * 1.5, kind === 'dark' ? -0.75 : kind === 'ray' ? 0.35 : 0, km > 80 ? 0.55 : 0);
      if (kind !== 'ray') continue;
      const c = SG.unit(lo, la), pole = [0, 0, 1];
      const e = norm(cross(pole, c)), nn = cross(c, e);
      const long = la < -40 ? 44 : 9 + km / 12;
      for (let k = 0; k < (la < -40 ? 15 : 22); k++) {
        const th = r() * TAU, len = long * (0.35 + 0.65 * r()), wd = 0.35 + r() * 0.5;
        for (let s = rad; s < len; s += 0.25) {
          for (let j = -2; j <= 2; j++) {
            const side = (j / 2) * wd * (1 + s / 25) + (r() - 0.5) * 0.5;
            const ex = Math.cos(th) * s - Math.sin(th) * side, ny = Math.sin(th) * s + Math.cos(th) * side;
            const p = norm([0, 1, 2].map((q) => c[q] + Math.tan(ex * DEG) * e[q] + Math.tan(ny * DEG) * nn[q]));
            const xx = Math.floor(((Math.atan2(p[1], p[0]) / DEG + 180) / 360) * TW) % TW, yy = clamp(Math.floor(((90 - Math.asin(p[2]) / DEG) / 180) * TH), 0, TH - 1);
            const i = yy * TW + xx;
            albedo[i] += (0.98 - albedo[i]) * 0.13 * (1 - s / len);
          }
        }
      }
    }
    moonTex = { albedo, height };
  }

  /** Body-fixed axes of the Moon as star directions: X to longitude 0, Z to the north pole. */
  function moonAxes(d) {
    const Z = d.pole, a = d.poleRa * 15 * DEG, w = d.spin * DEG;
    const Q = [-Math.sin(a), Math.cos(a), 0], P = cross(Z, Q);
    const X = [0, 1, 2].map((i) => Q[i] * Math.cos(w) + P[i] * Math.sin(w));
    return { X, Y: cross(Z, X), Z };
  }
  SG.moonAxes = moonAxes;
  const moonPoint = (axes, la, lo) => {
    const p = SG.unit(lo, la);
    return [0, 1, 2].map((i) => p[0] * axes.X[i] + p[1] * axes.Y[i] + p[2] * axes.Z[i]);
  };

  function moonImage(d, cam, px) {
    if (!moonTex) buildMoon();
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d'), img = g.createImageData(px, px), out = img.data;
    const ax = moonAxes(d);
    const inBody = (v) => [dot(v, ax.X), dot(v, ax.Y), dot(v, ax.Z)];
    const R = inBody(cam.r), U = inBody(cam.u), F = inBody(cam.f), S = inBody(d.sun);
    const { albedo, height } = moonTex;
    const half = px / 2;
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const dx = (x + 0.5 - half) / (half - 1), dy = (half - y - 0.5) / (half - 1);
      const rr = dx * dx + dy * dy;
      if (rr > 1.02) continue;
      const mu = Math.sqrt(Math.max(0, 1 - rr));
      const nx = dx * R[0] + dy * U[0] - mu * F[0], ny = dx * R[1] + dy * U[1] - mu * F[1], nz = dx * R[2] + dy * U[2] - mu * F[2];
      const lon = Math.atan2(ny, nx), cl = Math.sqrt(Math.max(1e-4, 1 - nz * nz));
      const tx = ((lon / TAU + 0.5) * TW) | 0, ty = clamp(((0.5 - Math.asin(clamp(nz, -1, 1)) / Math.PI) * TH) | 0, 1, TH - 2);
      const i = ty * TW + (tx % TW);
      const xl = ty * TW + ((tx + TW - 1) % TW), xr = ty * TW + ((tx + 1) % TW);
      const ge = (height[xr] - height[xl]) / Math.max(0.25, cl), gn = height[i - TW] - height[i + TW];
      // Tilt the surface: east = (-sin lon, cos lon, 0), north = (-sin lat cos lon, -sin lat sin lon, cos lat)
      const cosL = nx / cl, sinL = ny / cl, k = 0.085;
      let bx = nx - k * (ge * -sinL + gn * -nz * cosL), by = ny - k * (ge * cosL + gn * -nz * sinL), bz = nz - k * gn * cl;
      const bl = Math.hypot(bx, by, bz);
      const flat = nx * S[0] + ny * S[1] + nz * S[2];
      const mu0 = Math.max(0, (bx * S[0] + by * S[1] + bz * S[2]) / bl) * clamp((flat + 0.05) / 0.09, 0, 1);
      const lit = albedo[i] * clamp((1.85 * mu0) / (mu0 + mu * 0.75 + 0.24), 0, 1.12);
      const v = Math.pow(clamp(lit, 0, 1), 0.92) * 255;
      const o = (y * px + x) * 4;
      out[o] = v + 5; out[o + 1] = v * 0.975 + 7; out[o + 2] = v * 0.925 + 13;
      out[o + 3] = 255 * clamp((1 - Math.sqrt(rr)) * half + 0.5, 0, 1);
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  const moonCache = new Map();

  /** Named craters near the shadow line right now, best first. */
  SG.moonHighlights = (date, loc) => {
    const d = SG.planetDetail('Moon', date, loc), ax = moonAxes(d);
    return SG.MOON_FEATURES.map(([name, la, lo, km]) => {
      const p = moonPoint(ax, la, lo);
      return { name, km, sun: Math.asin(clamp(dot(p, d.sun), -1, 1)) / DEG, face: -dot(p, d.v) };
    }).filter((f) => f.face > 0.25 && f.sun > 1.5 && f.sun < 24).sort((a, b) => Math.abs(a.sun - 9) - Math.abs(b.sun - 9));
  };

  // ---------- main drawing ----------
  /**
   * o: { target, date, loc, field (arcminutes across), flip: 'none'|'rot'|'mirror', labels, mini }
   */
  SG.drawEyepiece = (canvas, o) => {
    const { target: t, date, loc, field, flip = 'none', labels = false, mini = false } = o;
    const px = canvas.width, g = canvas.getContext('2d'), c = px / 2, rad = c - (mini ? 0.5 : 2);
    const dpr = mini ? px / 56 : px / (canvas.clientWidth || px);
    const A = px / field; // pixels per arcminute
    const v = SG.vectorOf(t, date, loc);
    const frame = SG.horizonFrame(date, loc);
    const pos = SG.altAz(v, frame);
    const cam = SG.camera(pos.az, pos.alt, frame);
    const MIN = 180 * 60 / Math.PI;
    const at = (q) => { const k = dot(q, cam.f); return k > 0.5 ? [(dot(q, cam.r) / k) * MIN * A, (-dot(q, cam.u) / k) * MIN * A] : [1e9, 1e9]; };
    // Celestial north and east at the target, in screen terms
    const e3 = norm(cross([0, 0, 1], v)), n3 = cross(v, e3);
    const N = [dot(n3, cam.r), -dot(n3, cam.u)], E = [dot(e3, cam.r), -dot(e3, cam.u)];
    const off = (east, north) => [(east * E[0] + north * N[0]) * A, (east * E[1] + north * N[1]) * A];
    const byPa = (sepMin, pa) => off(sepMin * Math.sin(pa * DEG), sepMin * Math.cos(pa * DEG));
    const names = [];

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, px, px);
    g.save();
    g.beginPath(); g.arc(c, c, rad, 0, TAU); g.clip();
    const bg = g.createRadialGradient(c, c, 0, c, c, rad);
    bg.addColorStop(0, '#070b16'); bg.addColorStop(0.9, '#050811'); bg.addColorStop(1, '#010205');
    g.fillStyle = bg; g.fillRect(0, 0, px, px);
    g.translate(c, c);
    if (flip === 'rot') g.scale(-1, -1); else if (flip === 'mirror') g.scale(-1, 1);

    const dotStar = (x, y, mag, col = '#ffffff', a = 1) => {
      if (Math.hypot(x, y) > rad + 20) return;
      const r = clamp((9.6 - mag) * 0.34, 0.5, 3.6) * dpr * (mini ? 0.55 : 1);
      g.globalAlpha = a * clamp((11.5 - mag) / 3, 0.25, 1);
      if (r > 0.8 * dpr) { const d = r * 3.6; g.drawImage(SG.glowFor(col), x - d, y - d, 2 * d, 2 * d); }
      else { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
    };
    const blob = (x, y, rx, ry, rot, stops) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.scale(rx, ry);
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      stops.forEach(([p, col]) => gr.addColorStop(p, col));
      g.fillStyle = gr; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore();
    };

    // ---- real catalogue stars in the field ----
    const S = SG.stars, cosR = Math.cos((field / 2 + 3) / MIN);
    const hide = t.pair ? 5 / 60 + (t.pair.sep / 60) * 1.4 : t.kind === 'star' ? 0.8 : t.id === 'm42' ? 0.7 : t.id === 'm57' ? 1 : 0;
    const cosHide = Math.cos(hide / MIN);
    for (let i = 0; i < S.N; i++) {
      const k = S.x[i] * v[0] + S.y[i] * v[1] + S.z[i] * v[2];
      if (k < cosR || (hide && k > cosHide)) continue;
      const p = at([S.x[i], S.y[i], S.z[i]]);
      dotStar(p[0], p[1], S.mag[i], S.HUES[S.hue[i]]);
    }
    // ---- a sprinkle of stars too faint for the catalogue ----
    const r = rng(hash(t.id));
    if (!t.body && !mini) {
      const n = t.kind === 'cluster' ? 70 : 38;
      for (let i = 0; i < n; i++) { const x = (r() - 0.5) * 70, y = (r() - 0.5) * 70; const p = off(x, y); dotStar(p[0], p[1], 9 + r() * 2.2, '#dfe7fb', 0.75); }
    }

    const draw = { moon: drawMoon, planet: drawPlanet, cluster: drawCluster, globular: drawGlobular, nebula: drawNebula, galaxy: drawGalaxy, double: drawDouble, star: drawStar, hidden: drawHidden }[t.kind];
    if (draw) draw();
    g.restore();

    // ---- soft edge and names (never flipped) ----
    if (!mini) {
      const ed = g.createRadialGradient(c, c, rad * 0.9, c, c, rad);
      ed.addColorStop(0, 'rgba(0,0,0,0)'); ed.addColorStop(1, 'rgba(0,0,0,.75)');
      g.fillStyle = ed; g.beginPath(); g.arc(c, c, rad, 0, TAU); g.fill();
      if (labels) {
        g.font = `400 ${12 * dpr}px "Atkinson Hyperlegible", system-ui, sans-serif`;
        g.textBaseline = 'middle';
        const taken = [];
        for (const [text, x0, y0, gap] of names) {
          const x = c + (flip === 'none' ? x0 : -x0), y = c + (flip === 'rot' ? -y0 : y0);
          if (Math.hypot(x - c, y - c) > rad * 0.9) continue;
          const tw = g.measureText(text).width, right = x + gap + tw < c + Math.sqrt(Math.max(0, rad * rad - (y - c) ** 2)) - 4;
          const lx = right ? x + gap : x - gap - tw;
          const b = [lx, y - 8 * dpr, lx + tw, y + 8 * dpr];
          if (taken.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
          taken.push(b);
          g.lineWidth = 3.5 * dpr; g.strokeStyle = 'rgba(2,5,12,.85)'; g.lineJoin = 'round'; g.strokeText(text, lx, y);
          g.fillStyle = '#ffd58c'; g.fillText(text, lx, y);
        }
      }
    }
    return { pos };

    // ---------- the individual objects ----------
    function drawMoon() {
      const d = SG.planetDetail('Moon', date, loc);
      const R = d.radius * A;
      const size = mini ? 96 : 640;
      const key = `${size}|${Math.round(date / 3e5)}|${loc.lat.toFixed(1)}|${loc.lon.toFixed(1)}`;
      let im = moonCache.get(key);
      if (!im) { im = moonImage(d, cam, size); if (moonCache.size > 12) moonCache.clear(); moonCache.set(key, im); }
      g.imageSmoothingQuality = 'high';
      g.drawImage(im, -R, -R, 2 * R, 2 * R);
      if (!labels) return;
      const ax = moonAxes(d);
      const place = (la, lo) => { const p = moonPoint(ax, la, lo); return { x: dot(p, cam.r) * R, y: -dot(p, cam.u) * R, face: -dot(p, cam.f), sun: dot(p, d.sun) }; };
      const near = SG.moonHighlights(date, loc).slice(0, 7).map((f) => f.name);
      for (const [name, la, lo, km, kind] of SG.MOON_FEATURES) {
        const p = place(la, lo);
        if (p.face < 0.25 || p.sun < 0.02 || !(near.includes(name) || kind === 'ray' || field < 20)) continue;
        names.push([name, p.x, p.y, (km / 2 / 1737) * R + 4 * dpr]);
      }
      for (const [name, la, lo] of SG.MOON_SEAS) {
        const p = place(la, lo);
        if (name && p.face > 0.35 && p.sun > 0.1) names.push([name, p.x - 34 * dpr, p.y, 0]);
      }
    }


    function drawPlanet() {
      const d = SG.planetDetail(t.body, date, loc);
      const R = d.radius * A;
      const pole = d.pole;
      const px1 = dot(pole, cam.r), py1 = dot(pole, cam.u);
      const tiltTo = -dot(pole, cam.f); // sine of the pole's lean towards us
      const rot = Math.atan2(px1, py1);
      const soft = { Mercury: '#cfc4b8', Venus: '#fffaf0', Mars: '#e88a56', Jupiter: '#f1dfc2', Saturn: '#efd49a', Uranus: '#a8e4e2', Neptune: '#7fa3ff' }[t.body];
      const squash = { Jupiter: 0.935, Saturn: 0.902 }[t.body] || 1;

      // A little light spills around bright planets
      const halo = Math.max(R * 2.4, 7 * dpr);
      blob(0, 0, halo, halo, 0, [[0, SG.rgba(soft, 0.34)], [0.45, SG.rgba(soft, 0.12)], [1, SG.rgba(soft, 0)]]);

      const ringHalf = (front) => {
        const k = Math.max(0.006, Math.abs(tiltTo));
        const down = tiltTo > 0; // near side of the ring hangs below the disc when the north pole leans to us
        g.save(); g.rotate(rot);
        g.beginPath();
        if (front === down) g.rect(-R * 3, 0, R * 6, R * 3); else g.rect(-R * 3, -R * 3, R * 6, R * 3);
        g.clip();
        for (const [a, b, col] of [[1.235, 1.525, 'rgba(150,130,100,.35)'], [1.525, 1.95, 'rgba(246,226,180,.95)'], [2.027, 2.269, 'rgba(206,186,146,.85)']]) {
          g.fillStyle = col; g.beginPath();
          g.ellipse(0, 0, R * b, R * b * k, 0, 0, TAU); g.ellipse(0, 0, R * a, R * a * k, 0, 0, TAU);
          g.fill('evenodd');
        }
        g.restore();
      };
      if (t.body === 'Saturn') ringHalf(false);

      // Disc, painted on its own layer so the night side can be cut away
      const box = Math.ceil(Math.max(4, R * 2 + 6)), layer = document.createElement('canvas');
      layer.width = layer.height = box;
      const main = g; const lg = layer.getContext('2d');
      lg.translate(box / 2, box / 2);
      {
        const gg = lg; const rr = Math.max(R, 0.9 * dpr);
        gg.save(); gg.rotate(rot);
        gg.beginPath(); gg.ellipse(0, 0, rr, rr * squash, 0, 0, TAU); gg.clip();
        gg.fillStyle = soft; gg.fillRect(-rr, -rr, 2 * rr, 2 * rr);
        const bands = { Jupiter: [[-1, -0.62, '#cdb79a', 0.55], [-0.44, -0.36, '#c9a884', 0.5], [-0.27, -0.09, '#a9744e', 0.9], [0.11, 0.29, '#b17f58', 0.8], [0.42, 0.5, '#cbb08e', 0.5], [0.64, 1, '#c6b197', 0.55]],
          Saturn: [[-1, -0.7, '#c9ad74', 0.55], [-0.34, -0.16, '#d8b678', 0.5], [0.16, 0.34, '#d5b275', 0.5], [0.7, 1, '#c7aa72', 0.55]] }[t.body] || [];
        for (const [y0, y1, col, al] of bands) { gg.globalAlpha = al; gg.fillStyle = col; gg.fillRect(-rr, y0 * rr * squash - tiltTo * rr * 0.3, 2 * rr, (y1 - y0) * rr * squash); }
        gg.globalAlpha = 1;
        if (t.body === 'Mars') {
          gg.fillStyle = 'rgba(110,58,40,.55)';
          gg.beginPath(); gg.ellipse(rr * 0.1, rr * 0.22, rr * 0.62, rr * 0.17, 0.2, 0, TAU); gg.ellipse(-rr * 0.3, -rr * 0.4, rr * 0.3, rr * 0.1, -0.3, 0, TAU); gg.fill();
          gg.fillStyle = 'rgba(255,255,255,.92)';
          const s = tiltTo > 0 ? -1 : 1; gg.beginPath(); gg.ellipse(0, s * rr * 0.93, rr * 0.36, rr * 0.13, 0, 0, TAU); gg.fill();
        }
        if (t.body === 'Saturn') { gg.fillStyle = 'rgba(60,45,25,.5)'; const k = Math.abs(tiltTo); gg.beginPath(); gg.ellipse(0, (tiltTo > 0 ? -1 : 1) * rr * 0.05, rr * 1.6, rr * (1.6 * k + 0.03), 0, 0, TAU); gg.ellipse(0, 0, rr * 1.5, rr * 1.5 * k, 0, 0, TAU); gg.fill('evenodd'); }
        const limb = gg.createRadialGradient(0, 0, rr * 0.5, 0, 0, rr);
        limb.addColorStop(0, 'rgba(30,18,5,0)'); limb.addColorStop(1, t.body === 'Venus' ? 'rgba(80,60,20,.12)' : 'rgba(30,18,5,.5)');
        gg.fillStyle = limb; gg.fillRect(-rr, -rr, 2 * rr, 2 * rr);
        gg.restore();
        if (R > 1.5 && ['Mercury', 'Venus', 'Mars'].includes(t.body)) {
          const lx = dot(d.sun, cam.r), ly = -dot(d.sun, cam.u), lz = -dot(d.sun, cam.f);
          gg.save(); gg.rotate(Math.atan2(ly, lx)); gg.globalCompositeOperation = 'destination-in';
          SG.phasePath(gg, rr, lz); gg.fillStyle = '#000'; gg.fill(); gg.restore();
        }
      }
      main.drawImage(layer, -box / 2, -box / 2);
      if (t.body === 'Saturn') ringHalf(true);

      for (const m of d.moons || []) {
        const [x, y] = at(m.v);
        const over = Math.hypot(x, y) < R * 0.97;
        if (over) continue; // passing in front of or behind the planet
        dotStar(x, y, m.mag + (mini ? -1 : 0), '#fff4dd');
        names.push([m.name, x, y, 8 * dpr]);
      }
      if (R < 1.2 * dpr) dotStar(0, 0, d.mag > 7 ? 7.5 : 5, soft);
    }

    function drawCluster() {
      const s = t.size;
      if (t.id === 'm45') { // the brightest sisters glow in a thin veil
        for (const [x, y] of [[0, 0], [-14, -9], [9, -13], [-17, 14], [-24, 0]]) { const p = off(x, y); blob(p[0], p[1], 9 * A, 7 * A, 0.5, [[0, 'rgba(120,160,255,.13)'], [1, 'rgba(120,160,255,0)']]); }
        return;
      }
      if (['hyades', 'coathanger', 'm44'].includes(t.id)) return; // the real stars tell the story
      if (t.id === 'double') {
        for (const [cx0, n] of [[-13.5, 85], [13.5, 75]]) for (let i = 0; i < n; i++) {
          const q = Math.abs(gauss(r)) * 5.4, th = r() * TAU, p = off(cx0 + q * Math.cos(th), q * Math.sin(th));
          dotStar(p[0], p[1], 7.4 + r() * 3.6, r() < 0.06 ? '#ff9f5e' : '#d5e2ff');
        }
        return;
      }
      if (t.id === 'owl') {
        const ET = [[-4.6, -4.4, 5.2, '#fff0c8'], [-3.0, -5.6, 7.2, '#cfe0ff'], [-2.4, -2.6, 9], [-1.2, -1.4, 8.8], [-0.2, -0.6, 8.5, '#ffb27a'], [0.6, 0.8, 9.1], [1.6, 1.6, 9], [2.6, 3, 9.3], [3.6, 3.8, 9.6], [-0.6, -3.4, 9.2], [1.2, -4.4, 9], [3, -5.2, 9.1], [4.6, -5.8, 8.8], [-2.2, 0.6, 9.2], [-3.4, 2.2, 9.1], [-4.4, 3.8, 9.3], [-5.2, 5, 8.9], [0.4, 2.2, 9.7], [2, -0.4, 9.8], [0, -2, 9.9], [1.2, 0, 9.7]];
        for (const [x, y, m, col] of ET) { const p = off(-x, y); dotStar(p[0], p[1], m, col || '#d9e5ff'); }
        return;
      }
      if (t.id === 'jewel') {
        for (const [x, y, m, col] of [[0, 3.4, 5.8], [-2.6, -1.6, 5.9], [2.4, -2.2, 6.7], [-1.2, 0.8, 7.2], [0.2, 0.6, 7.4, '#ff8a4a'], [1.2, 0.5, 7.6]]) { const p = off(x, y); dotStar(p[0], p[1], m, col || '#bcd2ff'); }
      }
      const n = { m11: 190, m37: 130, m35: 90, jewel: 50, m7: 60, m41: 45, m47: 34 }[t.id] || 60;
      const [m0, m1] = { m11: [8.8, 11.6], m37: [8.8, 11.2], m35: [8, 11], jewel: [8, 11] }[t.id] || [7.6, 10.6];
      if (t.id === 'm11' || t.id === 'm37') blob(0, 0, s * 0.55 * A, s * 0.5 * A, 0, [[0, 'rgba(190,205,240,.2)'], [1, 'rgba(190,205,240,0)']]);
      for (let i = 0; i < n; i++) {
        let q = Math.abs(gauss(r)) * s * 0.24, th = r() * TAU;
        let x = q * Math.cos(th), y = q * Math.sin(th);
        if (t.id === 'm11') { x = Math.abs(x) * 1.2 - s * 0.16; y *= 0.45 + 0.11 * Math.max(0, x + 2); }
        const p = off(x, y); dotStar(p[0], p[1], m0 + r() * (m1 - m0), r() < 0.08 ? '#ffc08a' : '#d9e5ff');
      }
      if (t.id === 'm11') { const p = off(-1.6, 0); dotStar(p[0], p[1], 8, '#fff4da'); }
      if (t.id === 'm37' || t.id === 'm41') { const p = off(0.4, 0.3); dotStar(p[0], p[1], t.id === 'm41' ? 6.9 : 9, '#ff9c5c'); }
    }

    function drawGlobular() {
      const big = t.size > 28, s = t.size * (big ? 0.5 : 0.42) * A;
      blob(0, 0, s, s, 0, [[0, 'rgba(255,246,224,.95)'], [0.1, 'rgba(240,234,220,.68)'], [0.3, 'rgba(205,212,226,.3)'], [0.62, 'rgba(180,194,222,.09)'], [1, 'rgba(180,194,222,0)']]);
      const n = mini ? 40 : t.id === 'omega' ? 900 : big ? 520 : 260;
      for (let i = 0; i < n; i++) {
        const q = s * (0.12 + Math.abs(gauss(r)) * 0.34), th = r() * TAU;
        g.globalAlpha = 0.18 + r() * 0.5; g.fillStyle = r() < 0.2 ? '#ffe0b4' : '#eef2ff';
        const z = (0.35 + r() * 0.5) * dpr; g.fillRect(q * Math.cos(th), q * Math.sin(th), z, z);
      }
      g.globalAlpha = 1;
    }

    /** Nothing to see here, so mark the exact place. */
    function drawHidden() {
      if (t.star) { const z = clamp(10 - t.mag * 0.62, 2.6, 7) * dpr, d = z * 2.4; g.drawImage(SG.glowFor(t.star), -d, -d, 2 * d, 2 * d); }
      if (t.deep === 'nebula' && t.size > 20) blob(0, 0, t.size * 0.5 * A, t.size * 0.45 * A, 0, [[0, 'rgba(150,170,190,.09)'], [1, 'rgba(150,170,190,0)']]);
      if (t.id === 'rosette' || t.id === 'eagle') for (let i = 0; i < 26; i++) { const p = off(gauss(r) * 6, gauss(r) * 6); dotStar(p[0], p[1], 6.6 + r() * 3.6, '#d5e2ff'); }
      if (t.id === 'crabpsr') { const d = byPa(1, 125); blob(0, 0, 3.4 * A, 2.3 * A, Math.atan2(d[1], d[0]), [[0, 'rgba(180,200,210,.3)'], [1, 'rgba(160,185,205,0)']]); }
      const q = 17 * dpr;
      g.strokeStyle = 'rgba(255,170,110,.9)'; g.lineWidth = 1.6 * dpr; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; g.beginPath(); g.moveTo(Math.cos(a) * q * 0.75, Math.sin(a) * q * 0.75); g.lineTo(Math.cos(a) * q * 1.5, Math.sin(a) * q * 1.5); g.stroke(); }
      names.push(['right here', 0, 0, q * 1.7]);
    }

    function drawNebula() {
      if (t.disc) { // small round planetary nebulae
        const s = Math.max(t.size * 0.5 * A, 2.2 * dpr);
        blob(0, 0, s * 1.35, s * 1.25, 0.4, [[0, SG.rgba(t.disc, 0.85)], [0.55, SG.rgba(t.disc, 0.66)], [0.78, SG.rgba(t.disc, 0.24)], [1, SG.rgba(t.disc, 0)]]);
        if (t.id !== 'snowball') { g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(0, 0, 1.1 * dpr * (mini ? 0.6 : 1), 0, TAU); g.fill(); }
        return;
      }
      if (t.id === 'tarantula') {
        blob(0, 0, 15 * A, 12 * A, 0.3, [[0, 'rgba(180,214,206,.4)'], [0.4, 'rgba(160,196,196,.18)'], [1, 'rgba(150,185,195,0)']]);
        blob(0, 0, 3 * A, 2.6 * A, 0, [[0, 'rgba(236,250,244,.95)'], [0.4, 'rgba(200,230,222,.6)'], [1, 'rgba(170,205,205,0)']]);
        const q = rng(11);
        for (let i = 0; i < 8; i++) { // the legs: soft, bent wisps that fade outwards
          const w = (i / 8) * TAU + q() * 0.5, l = 5 + q() * 6, bend = (q() - 0.5) * 1.5;
          for (let k = 1; k <= 12; k++) {
            const f = k / 12, a = w + bend * f * f, d = (1.4 + (l - 1.4) * f) * A;
            blob(Math.cos(a) * d, Math.sin(a) * d, 1.15 * A, 0.5 * A, a + bend * f, [[0, `rgba(196,228,220,${0.34 * (1 - f * 0.75)})`], [1, 'rgba(170,205,205,0)']]);
          }
        }
        return;
      }
      if (t.id === 'm1') { const d = byPa(1, 125); blob(0, 0, 3.6 * A, 2.4 * A, Math.atan2(d[1], d[0]), [[0, 'rgba(180,200,210,.42)'], [0.5, 'rgba(165,188,205,.24)'], [1, 'rgba(160,185,205,0)']]); return; }
      if (t.id === 'm57') {
        g.save(); g.rotate(Math.atan2(E[1], E[0]) - 0.5);
        const a = 0.72 * A, b = 0.53 * A;
        blob(0, 0, a * 1.35, b * 1.4, 0, [[0, 'rgba(150,180,180,.26)'], [0.42, 'rgba(160,190,190,.34)'], [0.68, 'rgba(196,222,218,.8)'], [0.82, 'rgba(170,198,200,.4)'], [1, 'rgba(150,180,190,0)']]);
        g.restore(); return;
      }
      if (t.id === 'm27') {
        g.save(); g.rotate(Math.atan2(N[1], N[0]) + 0.35);
        for (const x of [-1.9, 1.9]) blob(x * A, 0, 2.3 * A, 2.9 * A, 0, [[0, 'rgba(180,210,212,.46)'], [0.55, 'rgba(160,192,200,.22)'], [1, 'rgba(150,180,200,0)']]);
        blob(0, 0, 2.4 * A, 1.5 * A, 0, [[0, 'rgba(190,216,216,.42)'], [1, 'rgba(150,180,200,0)']]);
        g.restore(); return;
      }
      const cloud = (x, y, rx, ry, rot, a) => { const p = off(x, y); blob(p[0], p[1], rx * A, ry * A, rot, [[0, `rgba(172,208,200,${a})`], [0.4, `rgba(150,186,190,${a * 0.5})`], [1, 'rgba(130,160,190,0)']]); };
      if (t.id === 'm42') {
        const base = Math.atan2(E[1], E[0]);
        // The bright fan opens to the south-west; two wings curve away from it.
        cloud(0, -2, 9, 8, base, 0.62); cloud(-3, -5, 13, 9, base + 0.7, 0.36);
        cloud(11, -8, 15, 4.5, base + 0.75, 0.24); cloud(-13, 1, 16, 5, base - 0.55, 0.24); cloud(-2, -14, 20, 11, base, 0.13); cloud(-1, 8, 3.4, 3, 0, 0.24);
        const bay = off(3.4, 3.2);
        blob(bay[0], bay[1], 5 * A, 2.6 * A, base - 0.7, [[0, 'rgba(5,8,17,.88)'], [0.6, 'rgba(5,8,17,.5)'], [1, 'rgba(5,8,17,0)']]);
        for (const [x, y, m] of [[0, 0, 5.1], [-9.1, 8.5, 6.7], [-4.8, 16, 7.9], [11.9, 6.2, 6.7]]) {
          const p = off(x / 60, y / 60), z = clamp((8.8 - m) * 0.42, 0.7, 1.5) * dpr * (mini ? 0.7 : 1);
          g.fillStyle = '#f4f8ff'; g.beginPath(); g.arc(p[0], p[1], z, 0, TAU); g.fill();
        }
        names.push(['Trapezium', 0, 0, 9 * dpr]);
        return;
      }
      if (t.id === 'm8') { cloud(-6, 0, 16, 11, 0.2, 0.36); cloud(10, 0, 13, 9, 0.2, 0.2); for (let i = 0; i < 26; i++) { const p = off(9 + gauss(r) * 3.4, gauss(r) * 3); dotStar(p[0], p[1], 7.4 + r() * 2.8, '#dce7ff'); } const p = off(1.5, 0); blob(p[0], p[1], 2.4 * A, 13 * A, 0.7, [[0, 'rgba(5,8,17,.8)'], [1, 'rgba(5,8,17,0)']]); return; }
      cloud(0, 0, 26, 22, 0, 0.42); cloud(-14, 14, 24, 14, 0.7, 0.26); cloud(16, -12, 24, 14, 0.6, 0.24);
      for (const [x, y, w, h, q] of [[2, -6, 4, 24, 0.9], [-4, 4, 3.4, 20, -0.7]]) { const p = off(x, y); blob(p[0], p[1], w * A, h * A, q, [[0, 'rgba(5,8,17,.85)'], [1, 'rgba(5,8,17,0)']]); }
      for (let i = 0; i < 50; i++) { const p = off(gauss(r) * 14, gauss(r) * 14); dotStar(p[0], p[1], 7 + r() * 3.4, '#dfe8ff'); }
    }

    function drawGalaxy() {
      const smudge = (x, y, a, b, pa, k) => {
        const p = off(x, y), d = byPa(1, pa);
        blob(p[0], p[1], a * A, b * A, Math.atan2(d[1], d[0]), [[0, `rgba(255,246,226,${0.9 * k})`], [0.07, `rgba(235,232,226,${0.6 * k})`], [0.25, `rgba(196,206,226,${0.3 * k})`], [0.6, `rgba(170,184,214,${0.11 * k})`], [1, 'rgba(160,176,210,0)']]);
      };
      if (t.id === 'm31') { smudge(0, 0, 62, 17, 38, 1); smudge(3.6, -24, 3.2, 2.6, 170, 0.62); smudge(-22, 29, 6, 3.4, 170, 0.22); names.push(['M32, a small companion', ...off(3.6, -24), 8 * dpr]); return; }
      if (t.id === 'm81') { smudge(1.2, -18, 11, 6, 157, 0.8); smudge(1.6, 18.5, 5.6, 1.6, 65, 0.7); names.push(['M81', ...off(1.2, -18), 12 * dpr], ['M82', ...off(1.6, 18.5), 12 * dpr]); return; }
      if (t.id === 'lmc' || t.id === 'smc') { // wider than the view, so: a broad glow with knots in it
        const big = t.id === 'lmc' ? 1 : 0.7, q = rng(hash(t.id) + 7);
        blob(0, 0, 75 * A, 30 * A, Math.atan2(byPa(1, 115)[1], byPa(1, 115)[0]), [[0, `rgba(196,206,226,${0.3 * big})`], [0.5, `rgba(180,192,218,${0.17 * big})`], [1, 'rgba(160,176,210,0)']]);
        for (let i = 0; i < 16; i++) smudge((q() - 0.5) * 56, (q() - 0.5) * 34, 1.5 + q() * 4, 1.2 + q() * 2.6, q() * 180, (0.16 + q() * 0.2) * big);
        return;
      }
      if (t.id === 'cena') {
        smudge(0, 0, 9, 8, 35, 0.75);
        const d = byPa(1, 122), a = Math.atan2(d[1], d[0]);
        for (const k of [0, 1]) blob(0, 0, (8 - k * 2) * A, (1.3 - k * 0.5) * A, a, [[0, 'rgba(8,10,18,.6)'], [0.6, 'rgba(8,10,18,.42)'], [1, 'rgba(8,10,18,0)']]);
        return;
      }
      if (t.id === 'm87') { smudge(0, 0, 4.2, 3.8, 160, 0.72); return; }
      smudge(0, -1.2, 5, 4, 30, 0.6); smudge(0.6, 3.4, 2.2, 1.7, 80, 0.55);
    }

    function drawDouble() {
      const p = t.pair, b = byPa(p.sep / 60, p.pa), h = [b[0] / 2, b[1] / 2];
      const near = Math.hypot(...b);
      const ball = (x, y, mag, col) => {
        const z = clamp((8 - mag) * 0.62, 1.1, 3.6) * dpr * (mini ? 0.55 : 1), d = Math.min(z * 3.4, near * 0.9 + z);
        g.drawImage(SG.glowFor(col), x - d, y - d, 2 * d, 2 * d);
      };
      ball(-h[0], -h[1], p.mags[0], p.colors[0]); ball(h[0], h[1], p.mags[1], p.colors[1]);
      if (t.id === 'mizar') names.push(['Mizar', 0, 0, 10 * dpr], ['Alcor', ...at(SG.unit(201.306, 54.988)), 9 * dpr]);
    }

    function drawStar() {
      const col = t.color || SG.stars.HUES[SG.stars.hue[t.i ?? 0]];
      const z = clamp(9 - t.mag * 0.9, 4, 10) * dpr * (mini ? 0.6 : 1), d = z * 2.6;
      g.drawImage(SG.glowFor(col), -d, -d, 2 * d, 2 * d);
    }
  };
})(window.SG = window.SG || {});
