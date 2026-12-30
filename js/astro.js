// Sky maths: time zones, where things are, when it gets dark, what is worth looking at.
// Everything runs on the device; nothing here talks to the network.
(function (SG) {
  'use strict';
  const A = window.Astronomy;
  const DEG = Math.PI / 180;
  const HOUR = 3600e3;
  const DAY = 24 * HOUR;
  const AU_KM = 149597870.7;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const wrap360 = (d) => ((d % 360) + 360) % 360;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const unit = (raDeg, decDeg) => {
    const c = Math.cos(decDeg * DEG);
    return [c * Math.cos(raDeg * DEG), c * Math.sin(raDeg * DEG), Math.sin(decDeg * DEG)];
  };

  // ---------- time zones ----------
  const fmtCache = {};
  const partsFormat = (tz) => (fmtCache[tz] ||= new Intl.DateTimeFormat('en-GB', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }));
  function localParts(date, tz) {
    const o = {};
    for (const p of partsFormat(tz).formatToParts(date)) if (p.type !== 'literal') o[p.type] = +p.value;
    return { y: o.year, m: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second };
  }
  function fromLocal(y, m, d, h, mi, tz) {
    const guess = Date.UTC(y, m - 1, d, h, mi);
    const offset = (ms) => {
      const p = localParts(new Date(ms), tz);
      return Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s) - ms;
    };
    let ms = guess - offset(guess);
    ms = guess - offset(ms); // settle across a clock change
    return new Date(ms);
  }
  /** The date a night belongs to: anything before noon counts as the evening before. */
  function nightKey(date, tz) {
    const p = localParts(new Date(date.getTime() - 12 * HOUR), tz);
    return { y: p.y, m: p.m, d: p.d };
  }
  function addDays(key, n) {
    const t = new Date(Date.UTC(key.y, key.m - 1, key.d + n));
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
  }

  // ---------- directions ----------
  const observer = (loc) => new A.Observer(loc.lat, loc.lon, 0);

  /** Rows are north, west and up, each written as a direction among the stars (J2000). */
  function horizonFrame(date, loc) {
    const r = A.Rotation_EQJ_HOR(A.MakeTime(date), observer(loc)).rot;
    const row = (j) => [r[0][j], r[1][j], r[2][j]];
    return { n: row(0), w: row(1), z: row(2) };
  }
  function altAz(v, frame) {
    return {
      alt: Math.asin(clamp(dot(v, frame.z), -1, 1)) / DEG,
      az: wrap360(Math.atan2(-dot(v, frame.w), dot(v, frame.n)) / DEG),
    };
  }
  /** Camera basis (right, up, forward) as star directions, looking at az/alt. */
  function camera(azDeg, altDeg, frame) {
    const a = azDeg * DEG, h = altDeg * DEG;
    const mix = (n, w, z) => [0, 1, 2].map((i) => n * frame.n[i] + w * frame.w[i] + z * frame.z[i]);
    return {
      r: mix(-Math.sin(a), -Math.cos(a), 0),
      u: mix(-Math.sin(h) * Math.cos(a), Math.sin(h) * Math.sin(a), Math.cos(h)),
      f: mix(Math.cos(h) * Math.cos(a), -Math.cos(h) * Math.sin(a), Math.sin(h)),
    };
  }

  const BODIES = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
  function bodyVector(body, date, loc) {
    const e = A.Equator(body, A.MakeTime(date), observer(loc), false, true);
    return { v: norm([e.vec.x, e.vec.y, e.vec.z]), dist: e.dist };
  }
  const vectorOf = (t, date, loc) => (t.body ? bodyVector(t.body, date, loc).v : (t.vec ||= unit(t.ra * 15, t.dec)));
  const altitudeOf = (t, date, loc) => altAz(vectorOf(t, date, loc), horizonFrame(date, loc)).alt;
  const sunAltitude = (date, loc) => altitudeOf({ body: 'Sun' }, date, loc);

  const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const compass = (az) => COMPASS[Math.round(wrap360(az) / 45) % 8];
  function whereToLook(p) {
    if (p.alt < 0) return 'below the horizon';
    if (p.alt > 80) return 'almost straight up';
    const f = Math.round(p.alt / 5) / 2;
    if (f < 1) return `${compass(p.az)}, right down on the horizon`;
    const whole = Math.floor(f);
    const n = f === whole ? `${whole}` : `${whole}½`;
    return `${compass(p.az)}, ${n} ${f === 1 ? 'fist' : 'fists'} up from the horizon`;
  }

  // ---------- one night ----------
  const nights = new Map();
  function night(key, loc) {
    const id = `${key.y}-${key.m}-${key.d}|${loc.lat}|${loc.lon}|${loc.tz}`;
    if (nights.has(id)) return nights.get(id);
    const noon = fromLocal(key.y, key.m, key.d, 12, 0, loc.tz);
    const obs = observer(loc);
    const find = (dir, from, alt) => {
      const r = alt === undefined
        ? A.SearchRiseSet('Sun', obs, dir, from, 1)
        : A.SearchAltitude('Sun', obs, dir, from, 1, alt);
      return r && r.date.getTime() < noon.getTime() + DAY + HOUR ? r.date : null;
    };
    const sunset = find(-1, noon);
    const sunrise = sunset && find(1, sunset);
    const sunHigh = sunAltitude(new Date(noon.getTime() + 12 * HOUR), loc) > -0.8;
    const start = sunset && sunrise ? new Date(sunset.getTime() - 0.75 * HOUR) : fromLocal(key.y, key.m, key.d, sunHigh ? 20 : 14, 0, loc.tz);
    const end = sunset && sunrise ? new Date(sunrise.getTime() + 0.75 * HOUR) : new Date(start.getTime() + (sunHigh ? 9 : 19) * HOUR);

    const step = 10 * 60e3;
    const samples = [];
    for (let t = start.getTime(); t <= end.getTime(); t += step) {
      const date = new Date(t);
      const frame = horizonFrame(date, loc);
      samples.push({
        t, frame,
        sun: altAz(bodyVector('Sun', date, loc).v, frame).alt,
        moon: altAz(bodyVector('Moon', date, loc).v, frame).alt,
      });
    }
    const mid = new Date((start.getTime() + end.getTime()) / 2);
    const out = {
      key, start, end, sunset, sunrise, samples, sunHigh,
      moonLit: A.Illumination('Moon', mid).phase_fraction,
      moonPhase: A.MoonPhase(mid),
      darkest: Math.min(...samples.map((s) => s.sun)),
    };
    const dark = samples.filter((s) => s.sun < -12);
    out.darkFrom = dark.length ? new Date(dark[0].t) : null;
    out.darkTo = dark.length ? new Date(dark[dark.length - 1].t) : null;
    if (nights.size > 80) nights.clear();
    nights.set(id, out);
    return out;
  }

  // Bright things cope with twilight and low altitude; faint fuzzies need dark and height.
  const FAINT = new Set(['nebula', 'galaxy', 'globular', 'cluster']);
  const needs = (t) => ({
    sun: t.kind === 'planet' || t.kind === 'moon' ? -6 : t.kind === 'galaxy' || t.kind === 'nebula' ? -12 : -9,
    alt: t.id === 'mercury' ? 5 : t.id === 'venus' ? 7 : t.kind === 'planet' || t.kind === 'moon' ? 10 : FAINT.has(t.kind) ? 18 : 12,
  });

  /** When (and how well) a target can be seen in a given night. Null if it never gets good. */
  function visibility(t, n, loc) {
    const need = needs(t);
    if (n.darkest > need.sun) return null;
    const late = fromLocal(n.key.y, n.key.m, n.key.d, 22, 0, loc.tz).getTime();
    let best = null, run = null, v = null, vAt = -Infinity; // run: the unbroken stretch it is well placed in
    for (const s of n.samples) {
      if (!v || (t.body && s.t - vAt > HOUR)) { v = vectorOf(t, new Date(s.t), loc); vAt = s.t; }
      const p = s.sun > need.sun ? null : altAz(v, s.frame);
      if (!p || p.alt < need.alt) { run = null; continue; }
      run ||= { from: s.t }; run.to = s.t;
      // Prefer high, but lean towards bedtime-friendly hours.
      const lateness = clamp((s.t - late) / (8 * HOUR), 0, 1);
      const q = Math.sin(Math.min(p.alt, 65) * DEG) * (1 - 0.55 * lateness);
      if (!best || q > best.q + 1e-4) best = { q, t: s.t, alt: p.alt, az: p.az, moon: s.moon, run };
    }
    if (!best) return null;
    const moonGlare = FAINT.has(t.kind) && best.moon > 0 ? n.moonLit : 0;
    return {
      from: new Date(best.run.from), to: new Date(best.run.to), best: new Date(best.t), alt: best.alt, az: best.az,
      evening: best.t <= late + 0.5 * HOUR, moonGlare,
      score: best.q * (t.prio || 5) * (1 - (t.kind === 'cluster' ? 0.35 : 0.6) * moonGlare),
    };
  }

  /** Height in the evening (dusk to 23:00 or two hours of darkness, whichever is later). */
  function eveningHeight(t, key, loc) {
    const n = night(key, loc);
    const need = needs(t);
    const usable = n.samples.filter((s) => s.sun <= need.sun);
    if (!usable.length) return null;
    const until = Math.max(fromLocal(key.y, key.m, key.d, 23, 0, loc.tz).getTime(), usable[0].t + 2 * HOUR);
    const v = vectorOf(t, new Date(usable[0].t), loc);
    let top = -90, at = usable[0].t, lateTop = -90, lateAt = at;
    for (const s of usable) {
      const alt = altAz(v, s.frame).alt;
      if (s.t <= until) { if (alt > top) { top = alt; at = s.t; } }
      else if (alt > lateTop) { lateTop = alt; lateAt = s.t; }
    }
    return { alt: top, at: new Date(at), low: need.alt, late: top < need.alt && lateTop >= need.alt ? new Date(lateAt) : null };
  }

  /** Twelve months from a date: how high does it stand on a mid-month evening? */
  function yearOutlook(t, fromKey, loc) {
    const out = [];
    for (let i = 0; i < 12; i++) {
      const m0 = fromKey.m - 1 + i;
      const key = { y: fromKey.y + Math.floor(m0 / 12), m: (m0 % 12) + 1, d: 15 };
      const e = eveningHeight(t, key, loc);
      const level = !e || e.alt < e.low ? 0 : e.alt < 30 ? 1 : e.alt < 50 ? 2 : 3;
      out.push({ key, level, alt: e ? e.alt : null, at: e ? (level ? e.at : e.late) : null, late: !!(e && !level && e.late) });
    }
    return out;
  }

  // ---------- planets up close ----------
  const RADIUS_KM = { Moon: 1737.4, Mercury: 2439.7, Venus: 6051.8, Mars: 3396.2, Jupiter: 71492, Saturn: 60268, Uranus: 25559, Neptune: 24764, Sun: 695700 };
  const angularRadius = (body, dist) => Math.asin(RADIUS_KM[body] / (dist * AU_KM)) / DEG * 60; // arcminutes

  // Titan: circular orbit fitted to two JPL Horizons positions (kilometres from Saturn, J2000 axes).
  const TITAN = (() => {
    const p0 = norm([5.726586499703003e5, -1.052995067378998e6, 1.987343975669906e4]);
    const p1 = [9.910200468004189e5, 6.573510331796954e5, -1.318870039341184e5];
    const pole = norm(cross(p0, p1));
    return { epoch: 2461406.5, period: 15.945421, a: 1221870 / AU_KM, p0, q0: cross(pole, p0) };
  })();
  function titanOffset(jdTdb) {
    const th = (2 * Math.PI * (jdTdb - TITAN.epoch)) / TITAN.period;
    return [0, 1, 2].map((i) => TITAN.a * (Math.cos(th) * TITAN.p0[i] + Math.sin(th) * TITAN.q0[i]));
  }

  function planetDetail(body, date, loc) {
    const { v, dist } = bodyVector(body, date, loc);
    const time = A.MakeTime(date);
    const lightDays = dist * 0.0057755183;
    const then = time.AddDays(-lightDays);
    const g = [v[0] * dist, v[1] * dist, v[2] * dist];
    const s = A.GeoVector('Sun', time, true);
    const d = { v, dist, radius: angularRadius(body, dist), sun: norm(sub([s.x, s.y, s.z], g)) };
    if (body !== 'Sun') {
      const ax = A.RotationAxis(body, then);
      d.pole = [ax.north.x, ax.north.y, ax.north.z];
      d.spin = ax.spin; d.poleRa = ax.ra;
      d.lit = A.Illumination(body, time).phase_fraction;
      d.mag = A.Illumination(body, time).mag;
    }
    const satellite = (name, off, mag) => {
      const p = [g[0] + off[0], g[1] + off[1], g[2] + off[2]];
      return { name, v: norm(p), behind: dot(off, v) > 0, mag };
    };
    if (body === 'Jupiter') {
      const jm = A.JupiterMoons(then);
      d.moons = [['Io', jm.io, 5.0], ['Europa', jm.europa, 5.3], ['Ganymede', jm.ganymede, 4.6], ['Callisto', jm.callisto, 5.6]]
        .map(([n, o, m]) => satellite(n, [o.x, o.y, o.z], m));
    }
    if (body === 'Saturn') {
      d.tilt = Math.asin(-dot(d.pole, v)) / DEG;
      d.moons = [satellite('Titan', titanOffset(2451545 + then.tt), 8.4)];
    }
    return d;
  }

  // ---------- the year's events ----------
  // at: where the meteors seem to come from (degrees). south: what changes south of the Equator.
  const SHOWERS = [
    { m: 1, d: 3, at: [230, 49], name: 'Quadrantid meteors', rate: 'up to 80 an hour in a dark sky', tip: 'A short, sharp peak. Best after midnight, looking north-east.', south: { rate: 'only a few an hour from here', tip: 'Low in the north, just before dawn.' } },
    { m: 4, d: 22, at: [271, 34], name: 'Lyrid meteors', rate: 'about 15 an hour', tip: 'Look towards bright Vega late in the evening.', south: { rate: 'about 5 an hour from here', tip: 'Low in the north in the hours before dawn.' } },
    { m: 5, d: 6, at: [338, -1], name: 'Eta Aquariid meteors', rate: 'about 10 to 40 an hour, more further south', tip: 'Crumbs from Halley’s Comet. Only just before dawn.', south: { rate: 'about 20 to 40 an hour in a dark sky', tip: 'Crumbs from Halley’s Comet, and the south gets the best view. Look east in the last hours before dawn.' } },
    { m: 7, d: 30, at: [340, -16], name: 'Delta Aquariid meteors', rate: 'about 5 to 10 an hour', tip: 'A quiet warm-up for the Perseids, after midnight.', south: { rate: 'about 20 an hour in a dark sky', tip: 'High overhead after midnight.' } },
    { m: 8, d: 12, at: [48, 58], name: 'Perseid meteors', rate: 'up to 60 to 100 an hour in a dark sky', tip: 'The summer favourite: blankets, snacks and no telescope needed.', south: { rate: 'fewer from here than the famous numbers', tip: 'Low in the north in the hours before dawn.' } },
    { m: 10, d: 21, at: [95, 16], name: 'Orionid meteors', rate: 'about 20 an hour', tip: 'More crumbs from Halley’s Comet, best after midnight.' },
    { m: 11, d: 17, at: [152, 22], name: 'Leonid meteors', rate: 'about 10 to 15 an hour', tip: 'Very fast streaks, best after midnight.', south: { rate: 'about 5 to 10 an hour', tip: 'Very fast streaks, in the last hours before dawn.' } },
    { m: 12, d: 13, at: [112, 33], name: 'Geminid meteors', rate: 'up to 100 or more an hour in a dark sky', tip: 'The strongest shower of the year, and it starts at bedtime. Wrap up warm!', south: { rate: 'about 30 to 50 an hour in a dark sky', tip: 'The strongest shower of the year. Look north after midnight.' } },
  ];
  const PLANET_IDS = { Mercury: 'mercury', Venus: 'venus', Mars: 'mars', Jupiter: 'jupiter', Saturn: 'saturn', Uranus: 'uranus', Neptune: 'neptune' };

  /** Returns a list of small jobs so the page can stay responsive while they run. */
  function eventJobs(from, loc) {
    const end = from.getTime() + 365 * DAY;
    const events = [];
    const add = (date, e) => { const t = date.getTime(); if (t >= from.getTime() - 12 * HOUR && t < end) events.push({ date, ...e }); };
    const obs = observer(loc);
    const evening = (date, h = 21) => { const k = nightKey(date, loc.tz); return fromLocal(k.y, k.m, k.d, h, 0, loc.tz); };
    const jobs = [];

    jobs.push(() => {
      const y0 = localParts(from, loc.tz).y;
      for (const y of [y0, y0 + 1]) for (const all of SHOWERS) {
        if (90 - Math.abs(loc.lat - all.at[1]) < 12) continue; // never gets high enough here
        const s = loc.lat < 0 ? { ...all, ...all.south } : all;
        const date = fromLocal(y, s.m, s.d, 23, 0, loc.tz);
        const lit = A.Illumination('Moon', date).phase_fraction;
        const moon = lit < 0.35 ? 'The Moon stays dim, so this is a good year for it.' : lit > 0.75 ? 'A bright Moon will hide the fainter ones this time.' : 'The Moon is about half lit, so expect a bit fewer.';
        add(date, { kind: 'meteor', title: s.name, text: `Shooting stars: ${s.rate}. ${s.tip} ${moon}` });
      }
      for (const y of [y0, y0 + 1]) {
        const s = A.Seasons(y);
        add(s.mar_equinox.date, { kind: 'season', title: 'March equinox', text: 'Day and night are about the same length everywhere on Earth.' });
        add(s.jun_solstice.date, { kind: 'season', title: 'June solstice', text: loc.lat >= 0 ? 'The longest day and the shortest night of the year.' : 'The shortest day and the longest night of the year.' });
        add(s.sep_equinox.date, { kind: 'season', title: 'September equinox', text: 'Day and night are about the same length everywhere on Earth.' });
        add(s.dec_solstice.date, { kind: 'season', title: 'December solstice', text: loc.lat >= 0 ? 'The longest night of the year: the most stargazing time you can get.' : 'The longest day and the shortest night of the year.' });
      }
    });

    jobs.push(() => {
      const why = {
        Mars: 'Mars is opposite the Sun: closest, biggest and up all night. This only happens about every 26 months.',
        Jupiter: 'Jupiter is opposite the Sun: at its biggest and brightest, and up all night.',
        Saturn: 'Saturn is opposite the Sun: the best weeks of the year for looking at the rings.',
        Uranus: 'Uranus is at its closest. A tiny blue-green dot, for a patient evening.',
        Neptune: 'Neptune is at its closest. Very faint, but you can say you have seen it!',
      };
      for (const b of Object.keys(why)) {
        const r = A.SearchRelativeLongitude(b, 0, from);
        add(evening(r.date, 22), { kind: 'planet', target: PLANET_IDS[b], title: `${b} at its best`, text: why[b] });
      }
      for (const b of ['Venus', 'Mercury']) {
        let t = from;
        for (let i = 0; i < 7; i++) {
          const e = A.SearchMaxElongation(b, t);
          if (e.time.date.getTime() > end) break;
          const pm = e.visibility === 'evening';
          const n = night(nightKey(new Date(e.time.date.getTime() - (pm ? 0 : DAY / 2)), loc.tz), loc);
          const when = n.sunset && n.sunrise ? new Date(pm ? n.sunset.getTime() + 0.7 * HOUR : n.sunrise.getTime() - 0.8 * HOUR) : e.time.date;
          if (altitudeOf({ body: b }, when, loc) > 4) {
            add(when, { kind: 'planet', target: PLANET_IDS[b], title: `${b} far from the Sun`, text: `A good time to catch ${b} low in the ${pm ? 'west after sunset' : 'east before sunrise'}. Only use the telescope while the Sun is below the horizon.` });
          }
          t = e.time.AddDays(10);
        }
      }
    });

    jobs.push(() => {
      let e = A.SearchLunarEclipse(from);
      while (e.peak.date.getTime() < end) {
        const up = altitudeOf({ body: 'Moon' }, e.peak.date, loc) > 2;
        if (up && e.kind !== 'penumbral') {
          add(e.peak.date, { kind: 'eclipse', target: 'moon', title: e.kind === 'total' ? 'Total eclipse of the Moon' : 'Partial eclipse of the Moon', text: e.kind === 'total' ? 'The Moon slides into Earth’s shadow and turns copper red. Safe to look at, and lovely in the telescope.' : 'Earth’s shadow takes a bite out of the Moon. Safe to look at with anything.' });
        }
        e = A.NextLunarEclipse(e.peak);
      }
      let s = A.SearchLocalSolarEclipse(from, obs);
      while (s.peak.time.date.getTime() < end) {
        if (s.peak.altitude > 0) {
          add(s.peak.time.date, { kind: 'eclipse', danger: true, title: `${s.kind === 'total' ? 'Total' : s.kind === 'annular' ? 'Annular' : 'Partial'} eclipse of the Sun`, text: `The Moon covers up to ${Math.round(s.obscuration * 100)}% of the Sun here. Use certified eclipse glasses, and leave the telescope indoors.` });
        }
        s = A.NextLocalSolarEclipse(s.peak.time, obs);
      }
    });

    // Moon close to a planet on an evening when both are up.
    const sunsets = new Map();
    const pairs = (days0, days1) => () => {
      for (const b of ['Venus', 'Mars', 'Jupiter', 'Saturn']) {
        let prev = null, prev2 = null;
        for (let i = days0; i <= days1; i++) {
          const k = addDays(nightKey(from, loc.tz), i);
          const set = sunsets.get(i) ?? A.SearchRiseSet('Sun', obs, -1, fromLocal(k.y, k.m, k.d, 12, 0, loc.tz), 0.6);
          sunsets.set(i, set || false);
          if (!set) { prev = prev2 = null; continue; }
          const t = new Date(set.date.getTime() + (b === 'Venus' ? 0.8 : 1.3) * HOUR);
          const pv = bodyVector(b, t, loc).v;
          const sep = Math.acos(clamp(dot(bodyVector('Moon', t, loc).v, pv), -1, 1)) / DEG;
          const alt = altAz(pv, horizonFrame(t, loc)).alt;
          const cur = { sep, alt, t };
          if (prev && prev2 && prev.sep <= sep && prev.sep < prev2.sep && prev.sep < 7 && prev.alt > 8) {
            const w = prev.sep < 1.5 ? 'almost touching' : `about ${Math.max(1, Math.round(prev.sep / 1.5))} finger${Math.round(prev.sep / 1.5) > 1 ? 's' : ''} apart at arm’s length`;
            add(prev.t, { kind: 'pair', target: PLANET_IDS[b], title: `The Moon meets ${b}`, text: `They sit ${w}. An easy way to find ${b}: the bright “star” beside the Moon.` });
          }
          prev2 = prev; prev = cur;
        }
      }
    };
    for (let d = -1; d < 365; d += 45) jobs.push(pairs(d, Math.min(366, d + 46)));

    return { jobs, finish: () => {
      const seen = new Set();
      return events.sort((a, b) => a.date - b.date).filter((e) => {
        const k = `${e.title}|${Math.round(e.date / (5 * DAY))}`;
        return seen.has(k) ? false : seen.add(k);
      });
    } };
  }

  function moonPhases(from, count = 4) {
    const names = ['New Moon', 'First quarter', 'Full Moon', 'Last quarter'];
    const out = [];
    let q = A.SearchMoonQuarter(from);
    for (let i = 0; i < count; i++) { out.push({ name: names[q.quarter], quarter: q.quarter, date: q.time.date }); q = A.NextMoonQuarter(q); }
    return out;
  }

  // ---------- the Milky Way ----------
  const POLE = unit(192.8595, 27.1283), MIDDLE = unit(266.405, -28.9362), QUARTER = cross(POLE, MIDDLE);
  /** A point on the middle line of the Milky Way, l degrees from the centre of our galaxy, or b degrees beside that line. */
  const bandPoint = (l, b = 0) => [0, 1, 2].map((i) => Math.cos(b * DEG) * (Math.cos(l * DEG) * MIDDLE[i] + Math.sin(l * DEG) * QUARTER[i]) + Math.sin(b * DEG) * POLE[i]);
  /** The other way round: [l, b] of a direction in the sky. */
  const bandPlace = (v) => [wrap360(Math.atan2(dot(v, QUARTER), dot(v, MIDDLE)) / DEG), Math.asin(clamp(dot(v, POLE), -1, 1)) / DEG];
  /** The point of that line which stands highest in the sky right now. */
  const bandTop = (date, loc) => { const { z } = horizonFrame(date, loc), k = dot(z, POLE); return norm(z.map((x, i) => x - k * POLE[i])); };
  /** True while the bright part, towards the middle of our galaxy, stands clear of the haze. */
  const bandBright = (date, loc) => { const f = horizonFrame(date, loc); return [0, 15, 30, 340].some((l) => altAz(bandPoint(l), f).alt > 18); };

  Object.assign(SG, {
    bandPoint, bandPlace, bandTop, bandBright,
    DEG, HOUR, DAY, clamp, wrap360, dot, cross, norm, unit, localParts, fromLocal, nightKey, addDays,
    horizonFrame, altAz, camera, BODIES, bodyVector, vectorOf, altitudeOf, sunAltitude, compass, whereToLook,
    night, visibility, eveningHeight, yearOutlook, planetDetail, angularRadius, eventJobs, moonPhases, observer,
  });
})(window.SG = window.SG || {});
