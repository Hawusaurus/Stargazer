// From a star you can see to the thing you are looking for: works out the way, puts it into words and draws each step.
(function (SG) {
  'use strict';
  const { DEG, clamp, dot, norm } = SG;
  const TAU = Math.PI * 2, angle = (a, b) => Math.acos(clamp(dot(a, b), -1, 1)) / DEG;
  const S = SG.stars, named = new Map(SG.namedStars.map((s) => [s.i, s])), rank = Object.fromEntries(SG.CONS.map((c) => [c.id, c.rank]));
  const vec = (i) => [S.x[i], S.y[i], S.z[i]];

  /** Places on the line from one star to another that are easy to judge by eye, and how much harder than halfway. */
  const LINES = [[1 / 2, 0], [1 / 3, 0.35], [2 / 5, 0.5], [1 / 4, 0.6], [2, 0.6], [1.5, 0.8]];
  const LINE_WORDS = { [1 / 2]: () => 'halfway between them', [1 / 3]: (a, b) => `a third of the way from ${a} to ${b}`, [2 / 5]: (a) => `not quite halfway between them, a little closer to ${a}`, [1 / 4]: (a, b) => `a quarter of the way from ${a} to ${b}` };

  /** What sits on the tube. "view" is how much it shows, in degrees; "hop" the longest comfortable step from star to star. */
  SG.FINDERS = {
    scope: { view: 6, hop: 6.4, near: 3.5, far: 6.4, stars: 5.6, off: 2.6 },
    dot: { view: 0, hop: 9, near: 4.5, far: 8, stars: 4.8, off: 2.6 },
    none: { view: 0, hop: 9, near: 4.5, far: 8, stars: 4.8, off: 2.6 },
  };

  const TOO_CLOSE = Math.cos(0.2 * DEG);

  /** Bright enough to aim at directly, without any help. */
  const bare = (t, limit) => (['star', 'double'].includes(t.kind) && t.mag <= Math.min(limit - 1, 3.6)) || ['m45', 'hyades'].includes(t.id) || (['lmc', 'smc'].includes(t.id) && limit > 5);
  /** Things that need no star path at all, or cannot be a target. */
  SG.canFind = (t) => !['constellation', 'milkyway', 'sun', 'moon'].includes(t.kind) && !['mercury', 'venus', 'mars', 'jupiter', 'saturn'].includes(t.id);

  /**
   * The easiest way to an object: hops between stars, or a spot between two bright ones.
   * Returns the points you aim at, one after the other. The last is the object itself.
   */
  SG.findWay = (t, o) => search(t, o, 1) || search(t, o, 2.4); // if need be, from a fainter star or with a longer last leg
  function search(t, { date, loc, kind = 'scope', limit = 5.2 }, more) {
    const F = SG.FINDERS[kind], goal = SG.vectorOf(t, date, loc), frame = SG.horizonFrame(date, loc);
    const altOf = (v) => Math.asin(clamp(dot(v, frame.z), -1, 1)) / DEG;
    const end = { v: goal, goal: true, name: t.name };
    if (bare(t, limit)) return [{ ...end, start: true }];

    // ---- every star that could be a stop on the way, brightest first ----
    const stars = [], faint = kind === 'scope' ? F.stars : Math.min(F.stars, limit - 0.2), wide = Math.cos(38 * DEG);
    for (let i = 0; i < S.N && S.mag[i] <= faint; i++) {
      const v = vec(i);
      if (dot(v, goal) > wide && dot(v, goal) < TOO_CLOSE && altOf(v) > 4) stars.push({ i, v, mag: S.mag[i] });
    }
    /** How many others nearby look the same or brighter. Those are easy to mix up. */
    const rivals = (s) => (s.rivals ??= stars.filter((o) => o !== s && o.mag < s.mag + 0.4 && dot(o.v, s.v) > Math.cos(2.6 * DEG)));
    const plain = Math.min(more > 1 ? 3.4 : 3.1, limit - 1.1);
    const startCost = (s) => {
      const n = named.get(s.i), alt = altOf(s.v);
      if (s.mag > plain || alt < 8) return Infinity;
      return 0.3 * Math.max(0, s.mag - 1) + 1.3 * Math.max(0, s.mag - 2.3) + (n?.proper ? 0 : 1.2) + 0.25 * ((rank[n?.con] || 3) - 1) + (alt < 14 ? 0.8 : 0) + (alt > 80 ? 0.4 : 0);
    };

    // ---- the cheapest chain of hops, worked out backwards from the object ----
    for (const s of stars) { s.cost = Infinity; s.done = false; const d = angle(s.v, goal); if (d <= F.far * more) { s.cost = 0.6 + 0.2 * d + 0.8 * Math.max(0, d - F.near); s.next = end; } }
    const cosHop = Math.cos(F.hop * DEG);
    for (;;) {
      let b = null;
      for (const s of stars) if (!s.done && s.cost < Infinity && (!b || s.cost < b.cost)) b = s;
      if (!b) break;
      b.done = true;
      for (const a of stars) {
        if (a.done) continue;
        const k = dot(a.v, b.v);
        if (k < cosHop) continue;
        const mix = rivals(b).length - (rivals(b).includes(a) ? 1 : 0);
        const d = angle(a.v, b.v), c = b.cost + 1 + 0.12 * d + 0.6 * Math.max(0, d - 5.2) * (F.view ? 1 : 0.3) + 0.35 * Math.max(0, b.mag - 4) + 0.4 * Math.min(3, mix);
        if (c < a.cost) { a.cost = c; a.next = b; }
      }
    }
    let best = { cost: Infinity };
    for (const s of stars) { const c = s.cost + startCost(s); if (c < best.cost) best = { cost: c, from: s }; }

    // ---- or a spot on the line through two bright stars, between them or further on ----
    const bright = stars.filter((s) => startCost(s) < Infinity && named.get(s.i)?.proper && s.mag < 3.1);
    for (const a of bright) for (const b of bright) {
      if (a === b) continue;
      const sep = angle(a.v, b.v);
      if (sep < 5 || sep > 42) continue;
      for (const [f, extra] of LINES) {
        if ((f === 1 / 2 && a.i > b.i) || (f > 1 && sep * f > 40)) continue;
        const w = sep * DEG, p = norm(a.v.map((x, k) => (x * Math.sin((1 - f) * w) + b.v[k] * Math.sin(f * w)) / Math.sin(w))), off = angle(p, goal);
        if (off > F.off) continue;
        const c = 1.3 + 0.5 * off + 0.75 * (startCost(a) + startCost(b)) + 0.035 * sep * Math.max(1, f) + extra;
        if (c < best.cost) best = { cost: c, between: { v: p, start: true, a: full(a), b: full(b), f }, off };
      }
    }
    if (best.between) return [best.between, end];
    if (!best.from) return null;
    const way = [];
    for (let s = best.from; s !== end; s = s.next) way.push({ ...full(s), alone: rivals(s).length === 0 });
    way[0].start = true;
    return [...way, end];

    function full(s) { const n = named.get(s.i); return { v: s.v, mag: s.mag, i: s.i, name: n?.proper ? n.name : '', con: SG.CONS.find((c) => c.id === n?.con)?.name || '' }; }
  }

  // ---------- words ----------
  const MOVE = ['right', 'up and to the right', 'up', 'up and to the left', 'left', 'down and to the left', 'down', 'down and to the right'];
  const SIDE = ['on the right', 'at the top right', 'at the top', 'at the top left', 'on the left', 'at the bottom left', 'at the bottom', 'at the bottom right'];
  const eighth = (x, y) => Math.round((Math.atan2(y, x) / DEG + 360) / 45) % 8;
  /** Which way to move from one point to another: in the real sky, and where that is in the finder's own picture. */
  SG.wayBetween = (a, b, { date, loc, flip = 'none' }) => {
    const frame = SG.horizonFrame(date, loc), p = SG.altAz(a, frame), cam = SG.camera(p.az, p.alt, frame), x = dot(b, cam.r), y = dot(b, cam.u);
    return { d: angle(a, b), move: MOVE[eighth(x, y)], side: SIDE[eighth(flip === 'none' ? x : -x, flip === 'rot' ? -y : y)], alt: p.alt };
  };
  const hand = (d) => `about ${d < 1.5 ? 'a little finger' : d < 3 ? 'a thumb' : d < 7 ? 'three fingers' : d < 12.5 ? 'one fist' : 'one and a half fists'} away, measured with your arm stretched out`;
  const bright = (m) => (m < 1.6 ? 'one of the brightest stars' : m < 2.6 ? 'a bright star' : 'a fairly bright star');

  /** The heading and the sentences for one step. Step number "way.length" is the look into the telescope. */
  SG.stepWords = (t, way, k, { date, loc, kind, flip = 'none', mag = 50 }) => {
    const scope = kind === 'scope', frame = SG.horizonFrame(date, loc), where = (v) => SG.whereToLook(SG.altAz(v, frame));
    const put = { scope: 'until it sits right on the cross', dot: 'until the red dot sits right on it', none: 'by looking along the tube, until it points right at it' }[kind];
    const s = way[k];
    if (k === way.length) return {
      title: 'Now look in the telescope',
      text: t.kind === 'hidden' ? `You are pointing at the exact spot. ${t.spot === 'no' ? 'A small telescope shows nothing there, but now you know where it is.' : 'It is a real challenge, so do not worry if you see nothing.'}` : `This is how it should look at ${mag}×. Start with the eyepiece that has the biggest number on it, because it shows the most sky.`,
      hint: t.kind === 'hidden' ? '' : 'Not there? Move the telescope in small, slow circles. For faint things, look slightly beside the spot and wait a moment: the corner of your eye sees better in the dark.',
    };
    const check = 'Do this once each evening: look in the telescope too. If the star is not in there, move the telescope until it is, then turn the little screws on the finder until both point at the star.';
    if (k === 0 && s.goal) return { title: `Point at ${t.name.replace(/^The /, 'the ')}`, text: `You can see it without any help. Look ${where(s.v)}. Move the telescope ${put}.`, hint: kind === 'none' ? '' : check };
    if (k === 0 && s.a) return {
      title: `${s.f > 1 ? 'From' : 'Between'} ${s.a.name} ${s.f > 1 ? 'past' : 'and'} ${s.b.name}`,
      text: `Find ${s.a.name}, ${where(s.a.v)}, and ${s.b.name}, ${where(s.b.v)}. ${s.f > 1 ? `Imagine a line from the first to the second, and follow it on for ${s.f === 2 ? 'the same distance' : 'half the distance'} again. Point the telescope there.` : `Point the telescope ${LINE_WORDS[s.f](s.a.name, s.b.name)}.`}`,
      hint: 'It helps to stretch out your arm and measure with your fingers. It does not have to be perfect.',
    };
    if (k === 0) return { title: s.name ? `Start at ${s.name}` : `Start in ${s.con}`, text: `Look ${where(s.v)}. It is ${bright(s.mag)}${s.con ? ` in ${s.con}` : ''}. Move the telescope ${put}.`, hint: kind === 'none' ? '' : check };
    const w = SG.wayBetween(way[k - 1].v, s.v, { date, loc, flip }), r = SG.FINDERS[kind].view / 2, up = w.alt > 75 ? ' You are pointing almost straight up, so “up” means tipping further back.' : '';
    const title = w.d < 0.4 ? 'You are almost there' : `Move ${w.move}`;
    const how = w.d < 0.4 ? '' : scope
      ? `${w.d < r - 0.3 ? `It is already in the finder, ${w.side}.` : w.d < r * 2 ? `It is just outside the view of the finder and comes in ${w.side}.` : `It is about ${w.d < r * 2.6 ? 'one whole view' : 'a view and a half'} away and comes in ${w.side}.`} `
      : `It is ${hand(w.d)}. `;
    if (!s.goal) return { title, text: `The next stop is ${s.name ? `the star ${s.name}` : s.alone ? 'the brightest star around there' : s.mag < 4 ? 'a fairly bright star' : 'a fainter star'}. ${how}Go on ${put}.${up}`, hint: '' };
    const seen = scope ? 7 : 4, asDot = ['star', 'double', 'planet'].includes(t.kind), shows = t.id === 'uranus' ? scope : t.id === 'neptune' ? false : t.kind !== 'hidden' && t.mag <= (asDot ? seen : seen - 0.6);
    return {
      title, text: `Now to ${t.name.replace(/^The /, 'the ')}. ${how}${shows ? (asDot ? 'It looks like an ordinary star there.' : 'Look for a small, soft patch instead of a sharp point.') : `You will not see it ${scope ? 'in the finder' : 'with your eyes'}, so use the stars in the picture and aim at the orange mark.`}${up}`,
      hint: scope || w.d < 0.4 ? '' : 'Compare the stars around it with the picture. Being off by a finger is normal, and you can search the rest in the telescope.',
    };
  };

  // ---------- pictures ----------
  /** Draws one step the way it looks in the finder (or to the eye), with the stop you are at and the one you go to. */
  SG.drawStep = (canvas, t, way, k, { date, loc, kind, flip = 'none', limit = 5.2 }) => {
    const F = SG.FINDERS[kind], s = way[k], eyes = k === 0 || !F.view;
    if (eyes) flip = 'none'; // you look at the first one with your own eyes
    const px = canvas.width, g = canvas.getContext('2d'), c = px / 2, dpr = px / (canvas.clientWidth || px / 2), rad = c - 2;
    const pts = k === 0 ? [...(s.a ? [s.a.v, s.b.v] : []), ...way.map((p) => p.v)] : [way[k - 1].v, s.v];
    let mid = norm(pts.reduce((a, v) => a.map((x, i) => x + v[i]), [0, 0, 0]));
    if (k === 0 && !s.a) mid = norm(s.v.map((x, i) => x * 0.6 + mid[i] * 0.4));
    const reach = Math.max(...pts.map((v) => angle(v, mid)));
    const wide = k === 0 ? Math.max(17, reach + 5) : eyes ? Math.max(9, reach + 5) : reach + F.view / 2 + 0.7; // half the width, in degrees
    const frame = SG.horizonFrame(date, loc), p = SG.altAz(mid, frame), cam = SG.camera(p.az, p.alt, frame);
    const A = rad / (2 * Math.tan((wide * DEG) / 2)), fx = flip === 'none' ? 1 : -1, fy = flip === 'rot' ? 1 : -1;
    const at = (v) => { const q = 2 / (1 + Math.max(-0.5, dot(v, cam.f))); return [c + dot(v, cam.r) * q * A * fx, c + dot(v, cam.u) * q * A * fy]; };
    const deg = (d) => 2 * Math.tan((d * DEG) / 2) * A;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
    g.save(); g.beginPath(); g.arc(c, c, rad, 0, TAU); g.fillStyle = '#060b17'; g.fill(); g.clip();

    if (eyes) { // the lines of the constellations, to recognise the place
      g.strokeStyle = 'rgba(120,152,206,.38)'; g.lineWidth = 1.2 * dpr; g.lineCap = 'round';
      for (const con of SG.CONS) if (dot(con.v, mid) > Math.cos((wide + 25) * DEG)) for (const l of con.lines) { g.beginPath(); l.forEach((v, i) => g[i ? 'lineTo' : 'moveTo'](...at(v))); g.stroke(); }
    }
    const faint = eyes ? clamp(limit, 4.4, 5.6) : 7.6, big = eyes ? 1.45 : 1, cosR = Math.cos((wide + 1) * DEG);
    for (let i = 0; i < S.N && S.mag[i] <= faint; i++) {
      if (S.x[i] * mid[0] + S.y[i] * mid[1] + S.z[i] * mid[2] < cosR) continue;
      const [x, y] = at(vec(i)), r = clamp((faint + 0.9 - S.mag[i]) * big, 0.8, 7) * dpr;
      g.fillStyle = S.HUES[S.hue[i]]; g.globalAlpha = clamp((faint + 1.2 - S.mag[i]) / 3, 0.4, 1); g.beginPath(); g.arc(x, y, r * 0.8, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;

    const ring = (v, r, col, dash) => { const [x, y] = at(v); g.setLineDash(dash ? [7 * dpr, 6 * dpr] : []); g.strokeStyle = col; g.lineWidth = 2.2 * dpr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); g.setLineDash([]); keep(x, y, r); return [x, y]; };
    const LAMP = '#ffcf7a', MINT = '#a0e2d6', GOAL = '#ff9d5c', taken = [], circles = [];
    /** Remembers a ring, so that no name is written over it. In a big one there is room, so only its line counts. */
    const keep = (x, y, r) => { if (r > 40 * dpr) circles.push([x, y, r]); else taken.push([x - r - 3 * dpr, y - r - 3 * dpr, x + r + 3 * dpr, y + r + 3 * dpr, 5]); };
    /** A name beside a point, on whichever side there is room. One that is only nice to have stays away when there is none. */
    const label = (v, text, gap, col = '#eef3fb', nice) => {
      if (!text) return;
      g.font = `700 ${14 * dpr}px "Atkinson Hyperlegible", system-ui, sans-serif`; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const [x, y] = at(v), w = g.measureText(text).width, h = 9 * dpr, down = gap + h, spots = [[x + gap, y], [x - gap - w, y], [x - w / 2, y + down], [x - w / 2, y - down], [x + gap * 0.6, y + down], [x - gap * 0.6 - w, y + down], [x + gap * 0.6, y - down], [x - gap * 0.6 - w, y - down]];
      for (const dy of [down, -down, down + 13 * dpr, -down - 13 * dpr, down + 26 * dpr, -down - 26 * dpr, down + 40 * dpr, -down - 40 * dpr]) { // the same again, slid along until it fits into the round picture
        const half = Math.sqrt(Math.max(0, (rad * 0.96) ** 2 - (Math.abs(y + dy - c) + h * 0.7) ** 2)), lo = c - half, hi = c + half - w;
        if (hi >= lo) for (const a of [x - w / 2, x + gap * 0.6, x - gap * 0.6 - w]) spots.push([clamp(a, lo, hi), y + dy]);
      }
      const cost = ([a, b], i) => {
        const far = Math.max(...[a, a + w].map((q) => Math.hypot(q - c, Math.abs(b - c) + h * 0.7))), hit = taken.reduce((n, o) => n + (a < o[2] && a + w > o[0] && b - h < o[3] && b + h > o[1] ? o[4] || 2 : 0), 0);
        const line = circles.filter(([p, q, r]) => Math.hypot(clamp(p, a, a + w) - p, clamp(q, b - h, b + h) - q) < r && Math.max(...[a, a + w].map((m) => Math.hypot(m - p, Math.abs(b - q) + h))) > r).length;
        return (far > rad * 0.98 ? 40 : 0) + hit + line * 0.8 + i * 0.02;
      };
      const q = spots.map((o, i) => ({ a: o[0], b: o[1], bad: cost(o, i) })).reduce((m, o) => (o.bad < m.bad ? o : m));
      if (nice && q.bad >= 2) return;
      taken.push([q.a, q.b - h, q.a + w, q.b + h, 5]);
      g.lineWidth = 4 * dpr; g.strokeStyle = 'rgba(4,8,18,.9)'; g.strokeText(text, q.a, q.b); g.fillStyle = col; g.fillText(text, q.a, q.b);
    };
    const mark = (v) => { // the object: four short strokes around the exact place
      const [x, y] = at(v), q = 8 * dpr; g.strokeStyle = GOAL; g.lineWidth = 2.6 * dpr; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) { const a = (i * TAU) / 4; g.beginPath(); g.moveTo(x + Math.cos(a) * q * 0.8, y + Math.sin(a) * q * 0.8); g.lineTo(x + Math.cos(a) * q * 1.7, y + Math.sin(a) * q * 1.7); g.stroke(); }
      taken.push([x - 14 * dpr, y - 14 * dpr, x + 14 * dpr, y + 14 * dpr, 5]);
    };
    /** A line from one place to the next that stops short of both. */
    const arrow = (a, b, ra, rb, col, head) => {
      const [x1, y1] = at(a), [x2, y2] = at(b), l = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / l, uy = (y2 - y1) / l;
      if (l < ra + rb + 8 * dpr) return;
      const ex = x2 - ux * rb, ey = y2 - uy * rb, h = 9 * dpr, z = 5 * dpr;
      for (let q = ra; q < l - rb; q += 2 * z) taken.push([x1 + ux * q - z, y1 + uy * q - z, x1 + ux * q + z, y1 + uy * q + z]); // names keep off the line
      g.strokeStyle = g.fillStyle = col; g.lineWidth = 2.4 * dpr; g.lineCap = 'round'; g.setLineDash(head ? [] : [3 * dpr, 7 * dpr]);
      g.beginPath(); g.moveTo(x1 + ux * ra, y1 + uy * ra); g.lineTo(head ? ex - ux * h : ex, head ? ey - uy * h : ey); g.stroke(); g.setLineDash([]);
      if (head) { g.beginPath(); g.moveTo(ex, ey); g.lineTo(ex - ux * h * 1.5 - uy * h * 0.75, ey - uy * h * 1.5 + ux * h * 0.75); g.lineTo(ex - ux * h * 1.5 + uy * h * 0.75, ey - uy * h * 1.5 - ux * h * 0.75); g.fill(); }
    };
    const R = 13 * dpr;
    if (k === 0) {
      for (let i = 1; i < way.length; i++) arrow(way[i - 1].v, way[i].v, i === 1 ? R : 5 * dpr, i === way.length - 1 ? 13 * dpr : 5 * dpr, 'rgba(255,207,122,.75)', false);
      if (s.a) { arrow(s.a.v, s.b.v, 9 * dpr, 9 * dpr, 'rgba(160,226,214,.7)', false); if (s.f > 1) arrow(s.b.v, s.v, 9 * dpr, R, 'rgba(160,226,214,.7)', false); ring(s.v, R, LAMP); label(s.a.v, s.a.name, 11 * dpr); label(s.b.v, s.b.name, 11 * dpr); } else ring(s.v, R, LAMP);
      if (way.length > 1) mark(way[way.length - 1].v);
      if (!s.a) label(s.v, s.name || 'Start here', R + 6 * dpr, LAMP);
      const seen = s.a ? [] : SG.namedStars.filter((n) => n.proper && n.mag < 2.3 && n.i !== s.i && angle(n.vec, mid) < wide * 0.92).slice(0, 4);
      for (const n of seen) { const [x, y] = at(n.vec); keep(x, y, 5 * dpr); }
      if (way.length > 1 && angle(way[way.length - 1].v, s.v) > wide * 0.12) label(way[way.length - 1].v, t.name, 17 * dpr, GOAL);
      for (const n of seen) label(n.vec, n.name, 9 * dpr, '#aebdd6', true);
    } else {
      const a = way[k - 1], view = F.view ? deg(F.view / 2) : 0;
      if (view) { // everything outside the two round views is dimmed, like it is out of sight
        const [x1, y1] = at(a.v), [x2, y2] = at(s.v), dim = new Path2D(); dim.rect(0, 0, px, px);
        g.save(); const out = document.createElement('canvas'); out.width = out.height = px; const o = out.getContext('2d');
        o.fillStyle = 'rgba(5,9,19,.6)'; o.fill(dim); o.globalCompositeOperation = 'destination-out'; o.fillStyle = '#000'; for (const [x, y] of [[x1, y1], [x2, y2]]) { o.beginPath(); o.arc(x, y, view, 0, TAU); o.fill(); }
        g.drawImage(out, 0, 0); g.restore();
        ring(a.v, view, MINT); ring(s.v, view, LAMP, true);
        g.strokeStyle = 'rgba(160,226,214,.4)'; g.lineWidth = 1.2 * dpr; g.beginPath(); g.moveTo(x1 - view, y1); g.lineTo(x1 + view, y1); g.moveTo(x1, y1 - view); g.lineTo(x1, y1 + view); g.stroke();
      } else ring(a.v, R, MINT);
      if (s.goal) mark(s.v); else ring(s.v, R * 0.9, LAMP);
      arrow(a.v, s.v, R, s.goal ? 18 * dpr : R * 1.15, LAMP, true);
      label(s.v, s.goal ? t.name : s.name || 'Next star', R + 7 * dpr, s.goal ? GOAL : LAMP);
      label(a.v, a.name || 'You are here', R + 6 * dpr, MINT);
    }
    g.restore();
  };
})(window.SG = window.SG || {});
