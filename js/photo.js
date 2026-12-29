// Camera advice for phones: works out how bright the sky is right now and turns that into settings.
// These are good starting points, not exact numbers: every phone and every sky is a little different.
(function (SG) {
  'use strict';
  const { DEG, clamp } = SG;

  // ---------- towns, for names and light pollution ----------
  let towns = null;
  SG.towns = () => (towns ||= Object.entries(window.SKY_TOWNS || {}).flatMap(([tz, l]) => l.split(';').map((s) => { const [name, lat, lon, k] = s.split('|'); return { name, lat: lat / 100, lon: lon / 100, pop: k * 1000, tz }; })));
  const bearing = (a, b) => {
    const dl = (b.lon - a.lon) * DEG, p1 = a.lat * DEG, p2 = b.lat * DEG;
    return SG.wrap360(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / DEG);
  };
  const NATURAL = 21.7; // darkest sky, magnitudes per square arcsecond
  const glowCache = new Map();
  /** Sky glow from towns around (Walker's law: people x distance^-2.5). */
  SG.lightPollution = (loc) => {
    const id = `${loc.lat},${loc.lon}`;
    if (glowCache.has(id)) return glowCache.get(id);
    let sum = 0;
    const near = [];
    for (const t of SG.towns()) {
      if (Math.abs(t.lat - loc.lat) > 1.6 || Math.abs(t.lon - loc.lon) * Math.cos(loc.lat * DEG) > 1.6) continue;
      const d = SG.distanceKm(loc, t), r = 0.2456 * t.pop ** 0.24; // softens the formula inside a town, so its centre comes out about right (Berlin 17.7, a town of 20,000 about 19.8)
      const g = 0.01 * t.pop * Math.hypot(d, r) ** -2.5;
      sum += g * 0.3;
      if (d > r + 3 && g > 0.12) near.push({ name: t.name, km: d, dir: bearing(loc, t), glow: g });
    }
    const out = { mu: NATURAL - 2.5 * Math.log10(1 + sum), glow: near.sort((a, b) => b.glow - a.glow).slice(0, 2) };
    glowCache.set(id, out);
    return out;
  };
  /** Faintest star by eye for a sky brightness. */
  SG.faintest = (mu) => 7.93 - 5 * Math.log10(10 ** (4.316 - mu / 5) + 1);
  SG.skyName = (mu) => (mu < 18.4 ? 'bright city sky' : mu < 19.7 ? 'town sky' : mu < 20.9 ? 'fairly dark sky' : 'really dark sky');

  const lum = (mu) => 1.08e5 * 10 ** (-0.4 * mu);
  /** How bright the sky background is at a moment, everything added up. */
  SG.skyBrightness = (date, loc, base) => {
    const A = window.Astronomy, sun = SG.sunAltitude(date, loc), moonAlt = SG.altitudeOf({ body: 'Moon' }, date, loc), ill = A.Illumination('Moon', date);
    const T = [[-18, 22.5], [-15, 21.2], [-12, 19.2], [-9, 16.2], [-6, 12.8], [0, 7.5], [90, 4]];
    let twi = T[0][1];
    for (let i = 1; i < T.length; i++) if (sun > T[i - 1][0]) twi = T[i - 1][1] + ((T[i][1] - T[i - 1][1]) * (Math.min(sun, T[i][0]) - T[i - 1][0])) / (T[i][0] - T[i - 1][0]);
    const a = ill.phase_angle;
    const moon = moonAlt > 0 ? lum(18) * 10 ** (-0.4 * (0.026 * a + 4e-9 * a ** 4)) * (0.35 + 0.65 * Math.sin(moonAlt * DEG)) : 0;
    const L = lum(base) + moon + lum(twi);
    return { mu: -2.5 * Math.log10(L / 1.08e5), L, sun, moonAlt, moonLit: ill.phase_fraction, phaseAngle: a };
  };

  // ---------- phones ----------
  SG.PHONES = {
    samsung: { name: 'Samsung Galaxy', mode: 'Pro', path: 'Open Camera, swipe to More and tap Pro.', max: 30, extra: 'Newer Galaxy S, Note and Fold phones can also use Samsung’s Expert RAW app. Its astrophoto option lines up many pictures for you.' },
    pixel: { name: 'Google Pixel', mode: 'Night Sight', auto: true, path: 'Open Camera and tap Night Sight.', max: 16, night: 'Put the phone on a tripod or lean it against something and let go. Once it is completely still it switches to Astrophotography by itself. Tap the shutter and do not touch it until the countdown ends.', extra: 'Recent Pixel Pro phones also have Pro controls behind the settings icon, where you can type in the numbers below.' },
    iphone: { name: 'iPhone', mode: 'Night mode', auto: true, path: 'Open Camera. On an iPhone 11 or newer, the moon icon appears when it is dark.', max: 30, night: 'Put the phone on a tripod, tap the moon icon and slide the time to Max. On a tripod it often offers around 30 seconds. Then use the timer so you do not shake it.', extra: 'Apple’s camera has no Pro mode. To set ISO and time yourself, you need a separate manual camera app.' },
    xiaomi: { name: 'Xiaomi, Redmi or POCO', mode: 'Pro', path: 'Open Camera, swipe to More and tap Pro.', max: 30 },
    huawei: { name: 'Huawei or Honor', mode: 'Pro', path: 'Open Camera, swipe to Pro (sometimes under More).', max: 30 },
    oppo: { name: 'OnePlus, OPPO or realme', mode: 'Pro', path: 'Open Camera, swipe to More and tap Pro.', max: 30 },
    motorola: { name: 'Motorola', mode: 'Pro', path: 'Open Camera, swipe to More and tap Pro.', max: 30 },
    sony: { name: 'Sony Xperia', mode: 'Pro or M', path: 'Open the camera app and switch the mode to Pro or M.', max: 30 },
    nothing: { name: 'Nothing', mode: 'Expert', path: 'Open Camera, swipe to More and tap Expert.', max: 30 },
    other: { name: 'Another phone', mode: 'Pro or Manual', path: 'Open Camera and look for Pro, Expert or Manual, often under More.', max: 30 },
  };
  const GALAXY = { S901: 'S22', S906: 'S22+', S908: 'S22 Ultra', S911: 'S23', S916: 'S23+', S918: 'S23 Ultra', S711: 'S23 FE', S921: 'S24', S926: 'S24+', S928: 'S24 Ultra', S721: 'S24 FE', S931: 'S25', S936: 'S25+', S938: 'S25 Ultra', S937: 'S25 Edge', S731: 'S25 FE', G980: 'S20', G981: 'S20', G985: 'S20+', G986: 'S20+', G988: 'S20 Ultra', G780: 'S20 FE', G781: 'S20 FE', G990: 'S21 FE', G991: 'S21', G996: 'S21+', G998: 'S21 Ultra', G970: 'S10e', G973: 'S10', G975: 'S10+', N970: 'Note10', N975: 'Note10+', N980: 'Note20', N981: 'Note20', N985: 'Note20 Ultra', N986: 'Note20 Ultra', A515: 'A51', A525: 'A52', A526: 'A52', A528: 'A52s', A536: 'A53', A546: 'A54', A556: 'A55', A566: 'A56', A336: 'A33', A346: 'A34', A356: 'A35', A366: 'A36', F711: 'Z Flip3', F721: 'Z Flip4', F731: 'Z Flip5', F741: 'Z Flip6', F766: 'Z Flip7', F926: 'Z Fold3', F936: 'Z Fold4', F946: 'Z Fold5', F956: 'Z Fold6', F966: 'Z Fold7' };
  /** Turns what the browser says into a brand and a friendly name. */
  SG.identifyPhone = (model, ua = '') => {
    if (/iPhone/.test(ua)) return { brand: 'iphone', name: 'iPhone' };
    const m = (model || /Android [\d.]+; ([^;)]+?)(?: Build|\)|;|$)/.exec(ua)?.[1] || '').trim();
    if (!m || m === 'K') return /SamsungBrowser/.test(ua) ? { brand: 'samsung', name: 'Samsung Galaxy' } : null;
    const g = /^SM-([A-Z]\d{3})/.exec(m);
    if (g) return { brand: 'samsung', name: GALAXY[g[1]] ? `Samsung Galaxy ${GALAXY[g[1]]}` : `Samsung ${m}` };
    if (/^Pixel/.test(m)) return { brand: 'pixel', name: `Google ${m}` };
    if (/redmi|poco|xiaomi|^mi |^M\d{4}|^2\d{3,}[A-Z0-9]*$/i.test(m)) return { brand: 'xiaomi', name: /redmi|poco|mi/i.test(m) ? m : `Xiaomi ${m}` };
    if (/^(CPH|RMX|IN20|LE21|KB20|NE22|PJ|PH)|oneplus|oppo|realme/i.test(m)) return { brand: 'oppo', name: m };
    if (/^moto|^XT\d/i.test(m)) return { brand: 'motorola', name: m };
    if (/^XQ-|xperia/i.test(m)) return { brand: 'sony', name: `Sony ${m}` };
    if (/^A(0|1)\d{2}[A-Z]?$/.test(m)) return { brand: 'nothing', name: `Nothing ${m}` };
    if (/huawei|honor|^[A-Z]{3}-[A-Z]{1,2}\d/i.test(m)) return { brand: 'huawei', name: m };
    return { brand: 'other', name: m };
  };
  SG.detectPhone = async () => {
    let model = '';
    try { model = (await navigator.userAgentData?.getHighEntropyValues(['model']))?.model || ''; } catch { /* not shared */ }
    return SG.identifyPhone(model, navigator.userAgent);
  };

  // ---------- settings ----------
  const ISO = [50, 100, 200, 400, 800, 1600, 3200];
  const TIMES = [...[8000, 4000, 2000, 1000, 500, 250, 125, 60, 30, 15, 8, 4, 2].map((x) => 1 / x), 1, 2, 4, 8, 10, 15, 20, 30];
  const nearest = (list, x) => list.reduce((a, b) => (Math.abs(Math.log(b / x)) < Math.abs(Math.log(a / x)) ? b : a));
  SG.shutterText = (t) => (t >= 1 ? `${t} s` : `1/${Math.round(1 / t)} s`);
  /** Shares an amount of light between ISO and time, keeping ISO low and time under a limit. */
  const share = (H, tMax) => {
    const iso = ISO.find((i) => H / i <= tMax * 1.2) || 3200;
    return { iso, time: Math.min(nearest(TIMES, H / iso), nearest(TIMES, tMax)) };
  };
  // Surface brightness compared with a full Moon
  const PLANET = { jupiter: [0.16, 1 / 60], saturn: [0.043, 1 / 30], mars: [0.6, 1 / 125], venus: [12, 1 / 500] };

  SG.SUBJECTS = [['stars', 'Stars'], ['moon', 'Moon'], ['moonscope', 'Moon through the telescope'], ['planet', 'Planet through the telescope'], ['milky', 'Milky Way'], ['trails', 'Star trails']];

  /**
   * o: { subject, date, loc, base (sky brightness without Moon), brand, mag, aperture, clouds (percent or null) }
   * Returns the settings plus an honest verdict.
   */
  SG.cameraAdvice = (o) => {
    const { subject, date, loc } = o;
    const phone = SG.PHONES[o.brand] || SG.PHONES.other;
    const sky = SG.skyBrightness(date, loc, o.base);
    const cloudy = o.clouds != null && o.clouds > 70, patchy = o.clouds != null && o.clouds > 35 && !cloudy;
    const r = { sky, verdict: 'good', say: '', focus: 'Infinity (the mountain)', wb: '4000 K', lens: 'Main, 1×', timer: '3 s', hold: 'Tripod', tips: [] };
    const night = () => {
      if (sky.sun > -6) return ['no', 'It is still too light for stars. Move the time bar into the night.'];
      if (sky.sun > -12) return ['meh', 'The sky is not fully dark yet, so only the brighter stars will show.'];
      if (sky.mu < 18.6) return ['meh', sky.moonAlt > 0 && sky.moonLit > 0.5 && o.base > 19 ? 'The Moon is lighting up the sky. Bright stars and constellations will work, faint ones will not.' : 'There is a lot of light around. Bright stars and constellations will work, faint ones will not.'];
      return ['good', 'Good conditions for stars.'];
    };
    const starISO = (t) => nearest(ISO, clamp((12.5 * 1.8 ** 2) / (sky.L * t) / 2, 50, 3200));

    if (subject === 'stars' || subject === 'milky' || subject === 'trails') {
      const t = Math.min(subject === 'stars' ? 15 : subject === 'milky' ? 20 : 30, phone.max);
      r.time = nearest(TIMES, t); r.iso = starISO(t);
      if (r.iso === 50) r.time = nearest(TIMES, clamp((12.5 * 3.24) / (sky.L * 50) / 2, 1 / 500, t));
      r.wb = o.base < 19 ? '3800 K' : '4200 K';
      [r.verdict, r.say] = night();
      if (subject === 'stars') r.tips.push('Longer than about 15 seconds and the stars turn into little lines, because the Earth is turning.', 'Too bright? Halve the ISO. Too dark? Double it.', 'Put a tree, a house or a friend with a torch in the picture. It looks far better than sky alone.');
      if (subject === 'milky') {
        const f = SG.horizonFrame(date, loc);
        const up = [[270, -28], [285, 0], [309, 41], [165, -60], [15, 61], [82, 34], [105, -5]].map(([a, d], i) => ({ i, ...SG.altAz(SG.unit(a, d), f) })).filter((p) => p.alt > 18);
        const rich = up.filter((p) => p.i < 4).sort((a, b) => a.i - b.i)[0] || up.sort((a, b) => b.alt - a.alt)[0];
        if (r.verdict !== 'no') {
          if (o.base < 20.2) { r.verdict = 'no'; r.say = 'There is too much light where you are for the Milky Way. An hour’s drive away from town makes all the difference.'; }
          else if (sky.moonAlt > 0 && sky.moonLit > 0.3) { r.verdict = 'no'; r.say = 'The Moon is washing out the Milky Way right now. Try again when it has set, or around new Moon.'; }
          else if (!up.some((p) => p.i < 4)) { r.verdict = 'meh'; r.say = loc.lat < 0 ? 'Only the fainter side of the Milky Way is up. The bright part is at its best on winter evenings.' : 'Only the fainter winter side of the Milky Way is up. The bright part is a summer sight.'; }
          else { r.verdict = 'good'; r.say = 'Good conditions for the Milky Way.'; }
        }
        if (rich) r.tips.push(`Point the phone towards the ${SG.compass(rich.az)}, ${Math.round(rich.alt / 10)} fists up from the horizon.`);
        r.tips.push('Take ten pictures in a row without moving anything. A free stacking app can merge them into one much cleaner picture.');
      }
      if (subject === 'trails') r.tips.push('Take 60 or more pictures one after the other, without a gap. That is about half an hour of turning sky.', 'A free program like StarStaX joins them into circles.', loc.lat < 0 ? 'Point south to get full circles. No bright star marks the middle there, so the sky seems to turn around nothing.' : 'Point north to get full circles around the North Star.', 'Plug in a power bank, this eats battery.');
    }

    if (subject === 'moon' || subject === 'moonscope') {
      const scope = subject === 'moonscope';
      const N = scope ? Math.max(1.8, (6.3 * o.mag) / o.aperture) : 2.8;
      const lit = sky.moonLit, rel = lit > 0.95 ? 1 : lit > 0.65 ? 0.5 : lit > 0.35 ? 0.25 : 0.12;
      const low = sky.moonAlt < 15 ? 2 : 1;
      Object.assign(r, share(((N * N) / 121 / rel) * low, scope ? 1 / 100 : 1 / 200));
      r.wb = '5200 K'; r.lens = scope ? 'Main, 1× to 2×' : 'Longest zoom lens'; r.timer = '2 s'; r.hold = scope ? 'Phone holder on the eyepiece' : 'Tripod, or lean on something'; r.focus = scope ? 'Tap the edge of the Moon' : 'Infinity (the mountain)';
      if (sky.moonAlt < 3) { r.verdict = 'no'; r.say = 'The Moon is not up at this time. Move the time bar to find it.'; }
      else if (lit > 0.95) { r.verdict = 'meh'; r.say = 'The Moon is up and nearly full: bright, but flat, with hardly any shadows in the craters.'; }
      else if (lit < 0.03) { r.verdict = 'no'; r.say = 'It is nearly new Moon, so there is nothing to photograph.'; }
      else { r.say = 'The Moon is up, with nice shadows along its edge.'; if (sky.moonAlt < 12) { r.verdict = 'meh'; r.say = 'The Moon is up but low, so it will look soft and yellowish.'; } }
      r.tips.push('The Moon is sunlit rock, so it needs short times. If it looks like a white blob, halve the shutter time.');
      if (scope) r.tips.push('Focus the telescope with your eye first. Then hold the phone’s main lens right over the eyepiece and move it slowly until the circle appears.', 'A cheap phone holder that clamps onto the eyepiece makes this ten times easier.');
      else r.tips.push('Switch off the scene optimiser or AI option if you want the real Moon and not a prettied-up one.');
    }

    if (subject === 'planet') {
      const f = SG.horizonFrame(date, loc);
      const up = Object.keys(PLANET).map((id) => ({ id, name: SG.byId[id].name, ...SG.altAz(SG.vectorOf(SG.byId[id], date, loc), f) })).filter((p) => p.alt > 10 && sky.sun < -4).sort((a, b) => ({ saturn: 0, jupiter: 0, venus: 1, mars: 2 })[a.id] - ({ saturn: 0, jupiter: 0, venus: 1, mars: 2 })[b.id] || b.alt - a.alt);
      const p = up[0] || { id: 'jupiter' };
      const N = Math.max(1.8, (6.3 * o.mag) / o.aperture), [rel, tMax] = PLANET[p.id];
      Object.assign(r, share(((N * N) / 121 / rel) * 2, tMax));
      r.wb = '5000 K'; r.lens = 'Main, 2× to 3×'; r.hold = 'Phone holder on the eyepiece'; r.focus = 'Tap the planet, then lock'; r.timer = '2 s'; r.target = up[0] ? p.id : null;
      if (!up.length) { r.verdict = 'no'; r.say = 'No bright planet is well placed at this time. Try moving the time bar.'; }
      else { r.say = `${up.map((x) => x.name).join(' and ')} ${up.length > 1 ? 'are' : 'is'} up. These settings are for ${p.name}.`; if (p.alt < 20) { r.verdict = 'meh'; r.say += ' It is low, so expect a wobbly picture.'; } }
      r.tips.push('Film a one-minute video instead of taking single pictures, then keep the sharpest moments. That is how the pros do it.', 'It will be small. Do not zoom in too far, or it turns to mush.', 'If you see a bright blob with no stripes or rings, halve the ISO or the time.');
    }

    if (cloudy) { r.verdict = 'no'; r.say = `Too cloudy at this time (about ${Math.round(o.clouds)}% cover).`; }
    else if (patchy && r.verdict !== 'no') { r.verdict = 'meh'; r.say += ` There are some clouds about (${Math.round(o.clouds)}%), so wait for a gap.`; }
    return r;
  };

  // ---------- clouds, only when switched on ----------
  const weather = new Map();
  /** Hourly cloud cover for the coming week. The position is rounded to a tenth of a degree first. */
  SG.cloudForecast = async (loc) => {
    const lat = loc.lat.toFixed(1), lon = loc.lon.toFixed(1), id = `${lat},${lon}`, hit = weather.get(id);
    if (hit && Date.now() - hit.at < 30 * 60e3) return hit.data;
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=cloud_cover&forecast_days=7&past_days=1&timeformat=unixtime&timezone=GMT`, { referrerPolicy: 'no-referrer', credentials: 'omit' });
    if (!res.ok) throw new Error(`weather ${res.status}`);
    const h = (await res.json()).hourly, data = h.time.map((t, i) => ({ t: t * 1000, c: h.cloud_cover[i] })).filter((x) => x.c != null);
    weather.set(id, { at: Date.now(), data });
    return data;
  };
  SG.cloudsAt = (data, ms) => {
    if (!data?.length || ms < data[0].t || ms > data[data.length - 1].t + 36e5) return null;
    const i = data.findIndex((x) => x.t > ms);
    if (i <= 0) return data[data.length - 1].c;
    const a = data[i - 1], b = data[i];
    return a.c + ((b.c - a.c) * (ms - a.t)) / (b.t - a.t);
  };
})(window.SG = window.SG || {});
