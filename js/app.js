// Ties everything together: location, time, lists and the map.
(function (SG) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { HOUR, DAY, clamp } = SG;
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'on') for (const [e, f] of Object.entries(v)) n.addEventListener(e, f);
      else if (k.startsWith('aria-')) n.setAttribute(k, v); else if (v === true) n.setAttribute(k, ''); else if (v !== false && v != null) n.setAttribute(k, v);
    }
    n.append(...kids.filter((x) => x != null && x !== false));
    return n;
  };

  // ---------- settings, kept on this device only ----------
  const store = {
    get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem(`stargazer.${k}`)) }; } catch { return { ...d }; } },
    set(k, v) { try { localStorage.setItem(`stargazer.${k}`, JSON.stringify(v)); } catch { /* private mode: just forget */ } },
  };
  const opts = store.get('settings', { mag: 50, flip: 'none', sky: 5.2, lines: true, names: true, red: false, deep: false, apt: 90, phone: '', clouds: false, finder: '', fflip: 'rot', flipAsked: false });
  if (store.get('settings', {}).skyByHand !== true) opts.sky = 'auto';
  const saved = store.get('place', {});
  let loc = Number.isFinite(saved.lat) && saved.tz ? saved : SG.guessPlace();

  const S = { t: Date.now(), live: false, mode: 'night', sel: null, playing: null, gear: 'all', field: null, labels: true, yearStart: null };
  const APPARENT = 50; // degrees of view a simple eyepiece gives
  const wholeField = () => (APPARENT / opts.mag) * 60; // arcminutes
  const extra = { sun: { id: 'sun', name: 'The Sun', kind: 'sun', body: 'Sun' } };
  for (const s of SG.namedStars) extra[s.id] = s;
  for (const c of SG.CONS) extra[`con-${c.id}`] = { id: `con-${c.id}`, name: c.name, alt: c.nick !== c.name ? c.nick : '', kind: 'constellation', con: c.id, vec: c.v, plain: true };
  // It runs across the whole sky, so its place is wherever it stands highest at the time shown.
  extra['milky-way'] = { id: 'milky-way', name: 'The Milky Way', label: 'Our own galaxy, seen from the inside', tag: 'The pale band across the sky', kind: 'milkyway', get vec() { return SG.bandTop(now(), loc); } };
  const wide = (t) => t.kind === 'constellation' || t.kind === 'milkyway'; // too big to be one spot in the sky
  const lookup = (id) => SG.byId[id] || extra[id];
  /** A text about an object, in the version for this side of the Equator. */
  const words = (t, k) => (loc.lat < 0 && t.south?.[k]) || t[k];

  // ---------- words for dates and times ----------
  const fmt = (o) => (d) => new Intl.DateTimeFormat('en-GB', { timeZone: loc.tz, ...o }).format(d);
  const hm = (d) => fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })(d);
  const longDay = (d) => fmt({ weekday: 'long', day: 'numeric', month: 'long' })(d);
  const shortDay = (d) => fmt({ weekday: 'short', day: 'numeric', month: 'short', ...(SG.localParts(d, loc.tz).y !== SG.localParts(new Date(), loc.tz).y ? { year: 'numeric' } : {}) })(d);
  const monthName = (k, style = 'long') => new Intl.DateTimeFormat('en-GB', { month: style, timeZone: 'UTC' }).format(new Date(Date.UTC(k.y, k.m - 1, 15)));
  const keyDate = (k) => SG.fromLocal(k.y, k.m, k.d, 20, 0, loc.tz);
  const sameKey = (a, b) => a.y === b.y && a.m === b.m && a.d === b.d;
  const cap = (s) => s[0].toUpperCase() + s.slice(1);

  const now = () => new Date(S.t);
  const key = () => SG.nightKey(now(), loc.tz);
  const night = () => SG.night(key(), loc);
  const isTonight = () => sameKey(key(), SG.nightKey(new Date(), loc.tz));

  // ---------- map ----------
  /** Everything about pointing the phone at the sky. Only offered on things you can hold up. */
  const P = { on: false, lining: false };
  const canAim = 'DeviceOrientationEvent' in window && window.isSecureContext && (matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
  const map = new SG.SkyMap($('map'), { onPick: (id) => (P.lining ? id && lineUp(id) : id ? select(id, { fly: false }) : select(null)) });
  Object.assign(map.opts, { lines: opts.lines, names: opts.names, sky: 5.2, deep: opts.deep });
  /** Sky brightness here without Moon or twilight: measured from the towns around, unless set by hand. */
  const baseSky = () => (opts.sky !== 'auto' ? { 4.2: 17.9, 5.2: 19.3, 6.3: 21.3 }[opts.sky] : loc.guessed ? 19.3 : SG.lightPollution(loc).mu);
  const mapSky = () => (opts.sky !== 'auto' ? +opts.sky : clamp(SG.faintest(baseSky()), 4.2, 6.4));
  map.opts.sky = mapSky();

  // ---------- time ----------
  function setTime(ms, { live = false } = {}) {
    const before = S.nightId;
    S.t = ms; S.live = live;
    const n = night();
    S.nightId = `${n.key.y}-${n.key.m}-${n.key.d}|${loc.lat}|${loc.lon}`;
    draw();
    // Lists only depend on the night, and are too slow to redo while the year is playing.
    if (before !== S.nightId) { if (S.playing) S.stale = true; else refreshLists(); }
  }
  const stepDay = (n) => {
    const p = SG.localParts(now(), loc.tz), k = SG.addDays({ y: p.y, m: p.m, d: p.d }, n);
    setTime(SG.fromLocal(k.y, k.m, k.d, p.h, p.mi, loc.tz).getTime());
  };
  /** A comfortable first look: now if it is dark, otherwise soon after tonight's dusk. */
  function tonightStart() {
    const t = new Date();
    if (SG.sunAltitude(t, loc) < -6) return { ms: t.getTime(), live: true };
    const p = SG.localParts(t, loc.tz);
    const n = SG.night({ y: p.y, m: p.m, d: p.d }, loc);
    const d = n.samples.find((s) => s.t > n.start.getTime() + HOUR && s.sun < -10) || n.samples.reduce((a, b) => (b.sun < a.sun ? b : a));
    return { ms: Math.round(d.t / 3e5) * 3e5, live: false };
  }
  setInterval(() => { if (S.live && !document.hidden) setTime(Date.now(), { live: true }); }, 20e3);

  const strip = $('strip'), slider = $('slider');
  const PAD = 8;
  let stripBase = null, stripKey = '';
  function stripRange() {
    if (S.mode === 'night') { const n = night(); return { from: n.start.getTime(), count: Math.round((n.end - n.start) / 60e3) }; }
    const p = SG.localParts(now(), loc.tz), y = S.yearStart;
    const day = y ? (Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(y.y, y.m - 1, 1)) / DAY : -1;
    if (day < 0 || day > 365) S.yearStart = { y: p.y, m: p.m, d: 1 };
    return { count: 365 };
  }
  const yearDay = (i) => { const p = SG.localParts(now(), loc.tz), k = SG.addDays(S.yearStart, i); return SG.fromLocal(k.y, k.m, k.d, p.h, p.mi, loc.tz); };
  function sliderPos() {
    if (S.mode === 'night') return Math.round((S.t - stripRange().from) / 60e3);
    const p = SG.localParts(now(), loc.tz);
    return Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(S.yearStart.y, S.yearStart.m - 1, 1)) / DAY);
  }
  slider.addEventListener('input', () => {
    stop();
    const v = +slider.value;
    setTime(S.mode === 'night' ? stripRange().from + v * 60e3 : yearDay(v).getTime());
  });

  function drawStrip() {
    const t = S.sel && S.sel.kind !== 'sun' && S.sel.kind !== 'milkyway' ? S.sel : null;
    const dpr = Math.min(window.devicePixelRatio || 1, 2), W = strip.clientWidth, H = strip.clientHeight;
    if (!W) return;
    const { count } = stripRange();
    const p = SG.localParts(now(), loc.tz);
    const id = [S.mode, S.mode === 'night' ? S.nightId : `${JSON.stringify(S.yearStart)}${p.h}:${p.mi}|${loc.lat},${loc.lon}`, t?.id, W, H, dpr].join('|');
    if (id !== stripKey) {
      stripKey = id;
      strip.width = W * dpr; strip.height = H * dpr;
      const g = strip.getContext('2d');
      g.scale(dpr, dpr);
      const inner = W - PAD * 2, X = (f) => PAD + f * inner;
      const top = 18, base = H - 18, Y = (alt) => base - (clamp(alt, 0, 80) / 80) * (base - top);
      const pts = [];
      if (S.mode === 'night') {
        const n = night(), span = n.end - n.start;
        let v = null, at = 0;
        for (const s of n.samples) {
          if (t && (!v || (t.body && s.t - at > HOUR))) { v = SG.vectorOf(t, new Date(s.t), loc); at = s.t; }
          pts.push({ f: (s.t - n.start) / span, sun: s.sun, moon: s.moon, alt: t ? SG.altAz(v, s.frame).alt : null });
        }
      } else {
        for (let i = 0; i <= 365; i += 5) {
          const d = yearDay(i), fr = SG.horizonFrame(d, loc);
          pts.push({ f: i / 365, sun: SG.altAz(SG.bodyVector('Sun', d, loc).v, fr).alt, alt: t && t.kind !== 'moon' ? SG.altAz(SG.vectorOf(t, d, loc), fr).alt : null });
        }
      }
      const bg = g.createLinearGradient(PAD, 0, W - PAD, 0);
      for (const q of pts) { const [z, h] = SG.skyColours(q.sun); bg.addColorStop(clamp(q.f, 0, 1), `rgb(${z.map((c, i) => Math.round(c * 0.75 + h[i] * 0.25)).join()})`); }
      g.fillStyle = bg; g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(5,9,18,.55)'; g.fillRect(0, base, W, H - base);

      g.font = '400 13px "Atkinson Hyperlegible", system-ui, sans-serif'; g.textAlign = 'center';
      const tick = (f, text) => {
        const x = X(f);
        g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x, 0, 1, base);
        if (text && x > 20 && x < W - 20) { g.fillStyle = '#c9d5ea'; g.fillText(text, x, H - 5); }
      };
      if (S.mode === 'night') {
        const n = night(), span = n.end - n.start, every = span / HOUR / (W / (W < 560 ? 26 : 52)) > 1 ? 2 : 1;
        for (let ms = Math.ceil(n.start / HOUR) * HOUR; ms < n.end; ms += HOUR) { const h = SG.localParts(new Date(ms), loc.tz).h; tick((ms - n.start) / span, h % every ? '' : `${String(h).padStart(2, '0')}${W < 560 ? '' : ':00'}`); }
        // When the Moon is up
        g.fillStyle = '#e9e4d2'; g.globalAlpha = 0.75;
        let run = null, wide = null;
        pts.forEach((q, i) => {
          if (q.moon > 0 && run === null) run = q.f;
          if (run !== null && (q.moon <= 0 || i === pts.length - 1)) { g.fillRect(X(run), 4, X(q.f) - X(run), 3); if (!wide || q.f - run > wide[1]) wide = [run, q.f - run]; run = null; }
        });
        g.globalAlpha = 1;
        if (wide && wide[1] * inner > 74 && t?.kind !== 'moon' && !(t && W < 560)) { g.textAlign = 'left'; g.fillStyle = '#e9e4d2'; g.fillText('Moon is up', X(wide[0]) + 3, 20); g.textAlign = 'center'; }
      } else {
        for (let i = 0; i < 12; i++) { const k = SG.addDays(S.yearStart, 0), m = { y: k.y + Math.floor((k.m - 1 + i) / 12), m: ((k.m - 1 + i) % 12) + 1, d: 1 }; const f = (Date.UTC(m.y, m.m - 1, 1) - Date.UTC(k.y, k.m - 1, 1)) / DAY / 365; tick(f, ''); g.fillStyle = '#c9d5ea'; g.fillText(monthName(m, W < 560 ? 'narrow' : 'short'), X(f + 15 / 365), H - 5); }
      }
      if (t && pts[0].alt != null) {
        g.save(); g.beginPath(); g.rect(0, 0, W, base); g.clip();
        g.beginPath(); pts.forEach((q, i) => { const y = q.alt < 0 ? base + 6 : Y(q.alt); i ? g.lineTo(X(q.f), y) : g.moveTo(X(q.f), y); });
        g.lineWidth = 5; g.strokeStyle = 'rgba(5,9,18,.55)'; g.stroke(); g.lineWidth = 2; g.strokeStyle = '#ffcf7a'; g.stroke(); g.restore();
        const peak = pts.reduce((a, b) => (b.alt > a.alt ? b : a));
        g.textAlign = 'left';
        const text = peak.alt > 0 ? `${t.name}: how high` : `${t.name} stays below the horizon`, tw = g.measureText(text).width;
        // Sits in the top corner that the Moon's bar leaves free
        const moonLeft = S.mode === 'night' && pts.some((q) => q.moon > 0 && X(q.f) < tw + 24);
        const x = moonLeft ? W - tw - 10 : 10, y = 15;
        g.lineWidth = 4; g.strokeStyle = 'rgba(5,9,18,.8)'; g.lineJoin = 'round'; g.strokeText(text, x, y); g.fillStyle = '#ffdf9f'; g.fillText(text, x, y);
      }
    }
    slider.max = count; slider.value = clamp(sliderPos(), 0, count);
    slider.setAttribute('aria-valuetext', `${longDay(now())}, ${hm(now())}`);
  }

  function setMode(m) {
    S.mode = m; S.yearStart = null; stop();
    document.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === m));
    draw();
  }
  function stop() {
    if (!S.playing) return;
    cancelAnimationFrame(S.playing); S.playing = null;
    playLook();
    if (S.stale) { S.stale = false; refreshLists(); }
  }
  const playLook = () => {
    $('playBtn').querySelector('span').textContent = S.playing ? 'Pause' : 'Play';
    $('playBtn').setAttribute('aria-label', S.playing ? 'Pause' : S.mode === 'night' ? 'Play through the night' : 'Play through the year');
    $('playBtn').querySelector('path').setAttribute('d', S.playing ? 'M5 4h3.500v12H5zM11.500 4H15v12h-3.500z' : 'M6 4v12l10-6z');
  };
  function play() {
    if (S.playing) return stop();
    const { count } = stripRange();
    let pos = sliderPos();
    if (pos >= count - 1 || pos < 0) pos = 0;
    const from = S.mode === 'night' ? stripRange().from : 0;
    let last = performance.now();
    const speed = S.mode === 'night' ? count / 28 : 365 / 40; // steps per second
    let shown = -1;
    const tick = (t) => {
      pos += (Math.min(100, t - last) / 1000) * speed; last = t;
      if (pos >= count) { pos = count; }
      const p = S.mode === 'night' ? pos : Math.floor(pos);
      if (p !== shown) { shown = p; setTime(S.mode === 'night' ? from + p * 60e3 : yearDay(p).getTime()); }
      if (pos >= count) return stop();
      S.playing = requestAnimationFrame(tick);
    };
    S.playing = requestAnimationFrame(tick);
    playLook();
  }

  // ---------- redraw what depends on the exact time ----------
  const skyWord = (sun) => (sun > 0 ? 'Daylight' : sun > -6 ? 'Bright twilight' : sun > -12 ? 'Getting dark' : sun > -18 ? 'Nearly dark' : 'Fully dark');
  function draw() {
    const d = now();
    map.set({ date: d, loc, selected: S.sel });
    const day = shortDay(d), cut = day.indexOf(' ') + 1;
    if ($('dateText').textContent !== day) { const [, date, year] = day.slice(cut).match(/^(.*?)( \d{4})?$/); $('dateText').replaceChildren(el('span', { class: 'wd' }, day.slice(0, cut)), date, el('span', { class: 'yr' }, year || '')); } // narrow phones leave out the weekday
    $('dateText').classList.toggle('long', day.length > 12);
    const p = SG.localParts(d, loc.tz);
    $('dateIn').value = `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    $('clock').textContent = hm(d);
    $('skyWord').textContent = (S.live ? 'Live. ' : '') + skyWord(SG.sunAltitude(d, loc));
    $('nowBtn').setAttribute('aria-pressed', S.live);
    drawStrip();
    updateStatus();
    if (S.sel) updateDetail(); else if (tab === 'photo') updatePhoto();
    $('aimBtn').hidden = !canAim || !!S.sel;
    if (P.on) updateAim();
  }

  function whereNow(t) {
    const d = now();
    return SG.altAz(SG.vectorOf(t, d, loc), SG.horizonFrame(d, loc));
  }
  function updateStatus() {
    const box = $('status'), t = S.sel;
    box.hidden = !t;
    if (!t) return;
    const p = whereNow(t);
    const text = p.alt > 0 ? `: look ${SG.whereToLook(p)}.` : ' is below the horizon at this time.';
    if (box.dataset.k === t.id + text) return;
    box.dataset.k = t.id + text;
    box.replaceChildren(el('b', {}, t.name), text, ...(canAim && p.alt > 0 && t.kind !== 'sun' ? [' ', el('button', { type: 'button', on: { click: startAim } }, 'Guide me there')] : []));
  }

  // ---------- choosing something ----------
  function select(id, { fly = true, jump = false } = {}) {
    const t = id ? lookup(id) : null;
    if (t !== S.sel) leaveArt();
    if (!t) { S.sel = null; $('detail').hidden = true; $('lists').hidden = false; $('panel').scrollTop = S.listScroll || 0; draw(); return; }
    if (fly && sheet.at === 'full') { sheet.rest('half'); S.wasFull = true; } // so the map can show where it is
    if (!S.sel) S.listScroll = $('panel').scrollTop;
    const fresh = S.sel !== t;
    S.sel = t;
    if (jump && t.kind !== 'sun' && t.kind !== 'milkyway') {
      const v = SG.visibility(t, night(), loc);
      if (v) { stop(); S.t = v.best.getTime(); S.live = false; }
    }
    if (fresh) { S.field = null; buildDetail(t); }
    $('lists').hidden = true; $('detail').hidden = false;
    if (fresh) $('panel').scrollTop = 0;
    draw();
    const p = whereNow(t);
    if (fly && p.alt > -2) map.goTo({ az: p.az, alt: clamp(p.alt, 12, 88), fov: t.kind === 'milkyway' ? 95 : t.kind === 'constellation' ? 70 : clamp(map.view.fov, 35, 60) });
  }
  /** Back to the list, just as it was left. */
  function goBack() {
    const full = S.wasFull && sheet.at === 'half';
    S.wasFull = false;
    if (full) sheet.rest('full');
    select(null);
  }
  const goBest = (t) => { const v = SG.visibility(t, night(), loc); if (v) { stop(); setTime(v.best.getTime()); const p = whereNow(t); map.goTo({ az: p.az, alt: clamp(p.alt, 12, 88) }); } };
  function goMonth(t, m) {
    stop();
    const d = m.at || SG.fromLocal(m.key.y, m.key.m, m.key.d, 21, 0, loc.tz);
    setTime(Math.round(d.getTime() / 3e5) * 3e5);
    select(t.id);
  }

  // ---------- one object ----------
  let ui = {}, art = null, photo = null;
  function leaveArt() { art?.stop(); art = null; SG.stopSound(); }
  const spotText = (t) => t.spotText || { yes: 'You can spot it', near: 'Something beside it is visible', no: 'Invisible, but you can point at it' }[t.spot];
  function deepParts(t) {
    art?.stop();
    art = SG.deepArt(t);
    const parts = [el('p', { class: `spot ${t.spot}` }, spotText(t))];
    if (art) parts.push(el('div', { class: 'art' }, art.canvas, el('p', {}, art.caption)));
    if (t.hz) {
      const rate = t.hz >= 1 ? `It turns ${t.hz >= 10 ? Math.round(t.hz) : t.hz.toFixed(1)} times every second.` : `One turn takes ${(1 / t.hz).toFixed(1)} seconds.`;
      const b = el('button', { class: 'btn sound', type: 'button', 'aria-pressed': false }, 'Listen to it spin');
      b.addEventListener('click', () => { const on = b.getAttribute('aria-pressed') !== 'true'; on ? SG.playPulse(t.hz) : SG.stopSound(); b.setAttribute('aria-pressed', on); b.textContent = on ? 'Stop the sound' : 'Listen to it spin'; });
      parts.push(el('p', {}, rate, ' ', el('span', { class: 'muted' }, 'One click for every turn, at its true speed.')), b);
    }
    return parts;
  }
  const seeWell = (m) => (m.late ? 'only late at night or before dawn' : ['not up in the dark evening', 'low in the evening', 'good in the evening', 'high in the evening'][m.level]);
  function bandParts() {
    const south = loc.lat < 0, title = (x) => el('h3', {}, x), say = (x) => el('p', {}, x);
    return [
      title('What you are looking at'), say('Our own galaxy, from the inside. It is a flat disc of more than a hundred billion stars, and the Sun is one of them. Look along the disc and countless distant stars blur into a pale band. Look out of it and there are far fewer.'),
      title('What you will see'), say('A soft grey glow, much fainter than on this map. You need a place away from town, no Moon, and about twenty minutes for your eyes to get used to the dark.'),
      title('In your telescope'), say('Start with your lowest magnification and move slowly along the band. The glow turns into hundreds of tiny stars. Galileo was amazed by the same view more than 400 years ago.'),
      el('button', { class: 'btn', type: 'button', style: 'margin-top:12px', on: { click: () => { S.subject = 'milky'; select(null); openTab('photo'); } } }, 'Photograph it with your phone'),
      title('When to look'), say(south ? 'From about April to September the brightest part, towards the middle of our galaxy, passes high overhead. Around the end of the year you see the paler half.' : 'The bright part, towards the middle of our galaxy, is up on evenings from about July to September. In winter you look the other way, out of the galaxy, and the band is paler. On spring evenings it lies low along the horizon.'),
      el('div', { class: 'kid' }, title('For young astronomers'), say('In one second, light could race around the Earth more than seven times. To cross the Milky Way, it needs about 100,000 years.')),
    ];
  }
  function drawBandNow() {
    const p = whereNow(S.sel), sun = SG.sunAltitude(now(), loc), moon = SG.altAz(SG.vectorOf({ body: 'Moon' }, now(), loc), SG.horizonFrame(now(), loc)).alt, lit = night().moonLit, sky = mapSky();
    const text = sun > -12 ? 'The sky is still too bright for it.' : sky < 5 ? 'There is too much light where you are to see it. Darker places are worth the trip.' : moon > 0 && lit > 0.35 ? 'The Moon is up and washes most of it out.' : `${SG.bandBright(now(), loc) ? 'The bright part is up.' : 'You are looking at the paler part.'}${sky < 5.8 ? ' From where you are it is very faint.' : ''}`;
    const where = p.alt < 25 ? 'It lies low along the horizon at this time.' : `It stands highest ${p.alt > 80 ? 'almost straight above you' : `in the ${SG.compass(p.az)}`}.`, id = where + text;
    if (ui.now.dataset.k === id) return;
    ui.now.dataset.k = id; ui.now.replaceChildren(el('b', {}, where), ` ${text}`);
  }
  function buildDetail(t) {
    ui = {};
    const box = $('detail');
    const back = el('div', { class: 'backrow' }, el('button', { class: 'back', type: 'button', on: { click: goBack } }, '‹ Back to the list'), el('button', { class: 'about', type: 'button', on: { click: () => sheet.rest('half') } }, t.name));
    if (t.kind === 'sun') {
      box.replaceChildren(back, el('h2', {}, 'The Sun'), el('div', { class: 'safety' }, el('b', {}, 'Never point the telescope at the Sun. '), 'Not even for a second, and not through the little finder either. It can blind you instantly. Wait until it has set completely before you take the telescope out.'));
      return;
    }
    ui.now = el('div', { class: 'now' });
    const kids = [back, el('h2', {}, t.name), el('p', { class: 'kind' }, [t.label || (t.kind === 'constellation' && t.plain ? 'Constellation' : SG.KIND_LABEL[t.kind]), t.alt].filter(Boolean).join(' · ')), ui.now];
    if (canAim) kids.push(el('button', { class: 'btn', type: 'button', style: 'margin-top:12px', on: { click: startAim } }, 'Find it with your phone'));
    if (SG.canFind(t)) kids.push((ui.find = el('button', { class: 'btn', type: 'button', style: 'margin-top:12px', on: { click: () => openFinder(t) } }, 'Find it with the telescope')));
    kids.push((ui.saw = el('div', { class: 'saw' })));
    if (t.deep) kids.push(...deepParts(t));
    if (t.kind === 'milkyway') { box.replaceChildren(...[...kids, ...bandParts()].filter(Boolean)); drawSaw(); return; }

    if (t.kind !== 'constellation') {
      ui.canvas = el('canvas', { width: 680, height: 680, role: 'img', 'aria-label': `${t.name} as it looks in the eyepiece` });
      const min = Math.max(0.8, Math.min(t.field || 40, wholeField()) / 5), max = wholeField();
      S.field = clamp(t.field || 40, min, max);
      ui.zoom = el('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round((100 * Math.log(max / S.field)) / Math.log(max / min)), 'aria-label': 'Look closer' });
      ui.zoom.addEventListener('input', () => { S.field = max * (min / max) ** (ui.zoom.value / 100); drawScope(); });
      ui.cap = el('p', { class: 'cap' });
      ui.tog = el('button', { class: 'tog', type: 'button', on: { click: () => { S.labels = !S.labels; drawScope(); } } });
      kids.push(el('div', { class: 'scope' }, el('h3', {}, t.kind === 'hidden' ? 'Where to point your telescope' : 'In your telescope'), ui.canvas, el('label', {}, 'Whole view', ui.zoom, 'Closer'), ui.cap, ['moon', 'jupiter', 'saturn', 'm31', 'm42', 'm81', 'mizar'].includes(t.id) ? ui.tog : null));
    }
    if (t.see) kids.push(el('h3', {}, 'What you will see'), el('p', {}, words(t, 'see')));
    if (t.id === 'moon') { ui.craters = el('p'); kids.push(el('h3', {}, 'On the shadow line right now'), ui.craters); }
    if (t.id === 'saturn') { ui.rings = el('p'); kids.push(el('h3', {}, 'The rings right now'), ui.rings); }
    const shot = { moon: 'moonscope', jupiter: 'planet', saturn: 'planet', mars: 'planet', venus: 'planet' }[t.id] || (t.kind === 'constellation' ? 'stars' : null);
    if (shot) kids.push(el('button', { class: 'btn', type: 'button', style: 'margin-top:12px', on: { click: () => { S.subject = shot; select(null); openTab('photo'); } } }, 'Photograph it with your phone'));
    if (t.kid) kids.push(el('div', { class: 'kid' }, el('h3', {}, 'For young astronomers'), el('p', {}, words(t, 'kid'))));

    if (t.kind !== 'moon') {
      const o = SG.yearOutlook(t, SG.nightKey(new Date(), loc.tz), loc);
      const good = o.filter((m) => m.level >= 2).map((m) => monthName(m.key));
      const some = o.filter((m) => m.level === 1).map((m) => monthName(m.key));
      const text = good.length === 12 ? 'Well placed all year round.' : good.length ? `Best evenings: ${span(good)}.` : some.length ? `Always low from here. Try ${span(some)}.` : o.some((m) => m.late) ? 'Not an evening object in the next twelve months. Look for it before dawn.' : 'It does not get high enough to see from here in the next twelve months.';
      kids.push(el('h3', {}, 'When to look, month by month'), el('p', { class: 'muted' }, text),
        el('div', { class: 'months' }, ...o.map((m) => el('button', { type: 'button', title: `${monthName(m.key)}: ${seeWell(m)}`, 'aria-label': `Go to ${monthName(m.key)}: ${seeWell(m)}`, on: { click: () => goMonth(t, m) } }, el('i', { class: m.late ? 'late' : `l${m.level}` }), monthName(m.key, 'narrow')))), legend());
    }
    const con = t.con && t.kind === 'star' ? SG.CONS.find((c) => c.id === t.con) : null;
    const facts = [
      con && ['Constellation', con.name], t.dist && ['Distance', t.dist],
      t.level && t.spot !== 'no' && ['How hard', ['', 'Easy', 'Takes a little patience', 'A real challenge'][t.level]],
      t.gear && t.kind !== 'hidden' && ['You need', t.gear === 'scope' ? 'The telescope' : 'Just your eyes'],
      t.plain && t.mag != null && ['Brightness', t.mag < 1.5 ? 'One of the brightest stars' : t.mag < 3 ? 'Easy to see, even in town' : t.mag < 4.5 ? 'Visible from a darker spot' : 'Faint: use the telescope'],
    ].filter(Boolean);
    if (facts.length) kids.push(el('h3', {}, 'Good to know'), el('dl', { class: 'facts' }, ...facts.flatMap(([a, b]) => [el('dt', {}, a), el('dd', {}, b)])));
    box.replaceChildren(...kids.filter(Boolean));
    drawSaw();
  }
  /** Turns a run of months into "October to February". */
  function span(names) {
    const all = Array.from({ length: 12 }, (_, i) => monthName({ y: 2025, m: i + 1 }));
    const runs = [];
    for (const n of names) { const r = runs[runs.length - 1]; if (r && all[(all.indexOf(r[1]) + 1) % 12] === n) r[1] = n; else runs.push([n, n]); }
    if (runs.length > 1 && all[(all.indexOf(runs[runs.length - 1][1]) + 1) % 12] === runs[0][0]) runs[0][0] = runs.pop()[0];
    return runs.map(([a, b]) => (a === b ? a : `${a} to ${b}`)).join(' and ');
  }
  const legend = () => el('p', { class: 'key' }, ...[['l3', 'High'], ['l2', 'Good'], ['l1', 'Low'], ['late', 'Only late or before dawn'], ['l0', 'Not visible']].map(([c, t]) => el('span', {}, el('i', { class: c }), t)));

  let scopePending = false;
  function drawScope() {
    if (scopePending || !ui.canvas) return;
    scopePending = true;
    requestAnimationFrame(() => {
      scopePending = false;
      if (!ui.canvas || !S.sel) return;
      SG.drawEyepiece(ui.canvas, { target: S.sel, date: now(), loc, field: S.field, flip: opts.flip, labels: S.labels });
      const zoom = wholeField() / S.field;
      ui.cap.textContent = zoom < 1.05 ? `This is everything you see at once at ${opts.mag}×.` : `Drawn ${zoom < 3 ? zoom.toFixed(1) : Math.round(zoom)} times bigger than it looks at ${opts.mag}×, so the details fit on a screen. Slide to “Whole view” for the real size.`;
      if (S.sel.pair) ui.cap.textContent += ' The two stars are drawn at their true distance and angle.';
      ui.tog.textContent = S.labels ? 'Hide names' : 'Show names';
    });
  }

  function updateDetail() {
    const t = S.sel;
    if (t.kind === 'sun' || !ui.now) return;
    if (t.kind === 'milkyway') return drawBandNow();
    const p = whereNow(t), sun = SG.sunAltitude(now(), loc);
    const v = SG.visibility(t, night(), loc);
    if (ui.find) ui.find.hidden = !finderTime(t);
    const id = [t.id, Math.round(p.alt), Math.round(p.az / 5), S.nightId, sun > -6].join();
    if (ui.now.dataset.k !== id) {
      ui.now.dataset.k = id;
      const up = p.alt > 0;
      ui.now.classList.toggle('down', !up);
      const kids = [el('b', {}, up ? `Look ${SG.whereToLook(p)}.` : 'Below the horizon at this time.'), up && sun > -4 && t.kind !== 'moon' ? ' The sky is still too bright, though.' : ''];
      if (up && p.alt >= 7.5 && p.alt <= 80) kids.push(el('span', { class: 'muted' }, ' One fist at arm’s length is about 10 degrees.'));
      if (v) {
        kids.push(el('div', {}, `${isTonight() ? 'Tonight' : 'That night'} it is well placed from ${hm(v.from)} to ${hm(v.to)}.`, v.moonGlare > 0.45 ? ' The Moon is bright, so it will look paler than usual.' : ''));
        if (Math.abs(v.best - S.t) > 15 * 60e3) kids.push(el('button', { class: 'btn', type: 'button', on: { click: () => goBest(t) } }, `Show me at ${hm(v.best)}, the best time`));
      } else kids.push(el('div', {}, `${isTonight() ? 'Tonight' : 'That night'} it is not high enough while it is dark.`));
      ui.now.replaceChildren(...kids);
    }
    if (ui.canvas) drawScope();
    if (ui.craters && !S.playing) {
      const c = SG.moonHighlights(now(), loc).slice(0, 5).map((f) => f.name), n = night();
      ui.craters.textContent = c.length ? `${c.join(', ')}. The Moon is ${Math.round(n.moonLit * 100)}% lit.` : `Nothing named sits on it at the moment. The Moon is ${Math.round(n.moonLit * 100)}% lit.`;
    }
    if (ui.rings && !S.playing) {
      const b = Math.abs(SG.planetDetail('Saturn', now(), loc).tilt);
      ui.rings.textContent = `They are tipped ${Math.round(b)} degrees towards us. ${b < 3 ? 'That is almost edge-on, so they look like a thin line.' : b < 10 ? 'That is quite narrow, so they look like a slim needle through the planet. They open wider every year until about 2032.' : b < 18 ? 'That is a nice open oval.' : 'That is wide open, as good as it gets.'}`;
    }
  }

  // ---------- lists ----------
  function thumb(t) {
    const c = el('canvas', { width: 112, height: 112, 'aria-hidden': 'true' });
    S.thumbs.push(() => {
      if (t.kind === 'constellation') return drawFigure(c, t);
      if (t.kind === 'milkyway') return drawBand(c);
      if (t.kind === 'hidden') return SG.deepGlyph(c.getContext('2d'), t, 56, 56, 38);
      const v = SG.visibility(t, night(), loc);
      const f = { moon: 36, saturn: 1.7, jupiter: 5, mars: 0.6, venus: 0.9, m45: 110, m44: 80, coathanger: 110, albireo: 2, mizar: 1.2, almach: 0.8, epslyr: 9, corcaroli: 1.2, iotacnc: 2, m57: 3.2, m27: 14, m31: 90 }[t.id] || (t.size ? clamp(t.size * 1.3, 12, 90) : t.kind === 'planet' ? 0.4 : 20);
      SG.drawEyepiece(c, { target: t, date: v ? v.best : now(), loc, field: f, flip: 'none', mini: true });
    });
    return c;
  }
  function runThumbs() {
    const jobs = S.thumbs; S.thumbs = [];
    const go = () => { const t0 = performance.now(); while (jobs.length && performance.now() - t0 < 12) jobs.shift()(); if (jobs.length) setTimeout(go, 0); };
    go();
  }
  function drawBand(c) {
    const g = c.getContext('2d'), at = (i, k) => { const x = Math.sin(i * k) * 43758.5; return x - Math.floor(x); };
    g.beginPath(); g.arc(56, 56, 55, 0, 7); g.clip(); g.fillStyle = '#070d1a'; g.fillRect(0, 0, 112, 112); g.translate(56, 56); g.rotate(-0.8);
    const glow = g.createLinearGradient(0, -26, 0, 26); glow.addColorStop(0, '#9fb2e000'); glow.addColorStop(0.5, '#b9c6ea88'); glow.addColorStop(1, '#9fb2e000'); g.fillStyle = glow; g.fillRect(-80, -26, 160, 52);
    g.fillStyle = '#eef3fb'; for (let i = 1; i < 90; i++) { const near = i % 3 ? 0.42 : 1; g.globalAlpha = 0.35 + 0.65 * at(i, 7.1); g.beginPath(); g.arc((at(i, 12.9) - 0.5) * 112, (at(i, 78.2) - 0.5) * 112 * near, 0.7 + at(i, 3.3), 0, 7); g.fill(); }
  }
  function drawFigure(c, t) {
    const g = c.getContext('2d'), cons = [t.con, ...(t.also || [])].map((id) => SG.CONS.find((x) => x.id === id));
    const mid = SG.norm(cons.reduce((a, k) => a.map((x, i) => x + k.v[i]), [0, 0, 0]));
    const e = SG.norm(SG.cross([0, 0, 1], mid)), n = SG.cross(mid, e);
    const pts = cons.flatMap((k) => k.lines.map((l) => l.map((v) => [-SG.dot(v, e), -SG.dot(v, n)])));
    const xs = pts.flat().map((p) => p[0]), ys = pts.flat().map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const k = 72 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    g.translate(56, 56); g.strokeStyle = '#7f97c4'; g.lineWidth = 2; g.fillStyle = '#ffe7b8';
    for (const l of pts) { g.beginPath(); l.forEach((p, i) => g[i ? 'lineTo' : 'moveTo']((p[0] - cx) * k, (p[1] - cy) * k)); g.stroke(); }
    for (const p of pts.flat()) { g.beginPath(); g.arc((p[0] - cx) * k, (p[1] - cy) * k, 3, 0, 7); g.fill(); }
  }

  function glyph(t) {
    const c = el('canvas', { width: 112, height: 112, 'aria-hidden': 'true' });
    SG.deepGlyph(c.getContext('2d'), t, 56, 56, 38);
    return c;
  }
  function listDeep() {
    const box = $('view-deep'), n = night();
    if (!opts.deep) setDeep(true);
    const neverUp = (t) => Math.abs(loc.lat - t.dec) > 89;
    box.replaceChildren(
      el('div', { class: 'lead' }, el('h2', {}, 'The really strange stuff'), el('p', {}, 'Black holes, dead stars and exploding ones, each at its true place in the sky. Most are too faint for any small telescope, but you can still point at them and know what is there.')),
      el('p', { class: 'key' }, el('span', { class: 'spot yes' }, 'You can spot it'), el('span', { class: 'spot near' }, 'Partly visible'), el('span', { class: 'spot no' }, 'Invisible, just point')),
      ...SG.DEEP_GROUPS.flatMap(([k, title]) => {
        const rows = SG.DEEP.filter((t) => t.label === k).map((t) => ({ t, v: SG.visibility(t, n, loc) })).sort((a, b) => !!b.v - !!a.v);
        return [el('h3', { class: 'group' }, title), el('ul', { class: 'items' }, ...rows.map(({ t, v }) => el('li', {}, el('button', { 'data-t': t.id, class: `item${diary.of(t.id).length ? ' seen' : ''}`, type: 'button', on: { click: () => select(t.id, { jump: true }) } }, glyph(t),
          el('div', {}, el('b', {}, t.name), el('span', {}, words(t, 'tag')), el('span', { class: `spot ${t.spot}` }, spotText(t)), el('span', { class: v ? 'when' : '' }, v ? `Best at ${hm(v.best)}, ${SG.compass(v.az)}` : neverUp(t) ? 'Never rises where you are' : `Not up in the dark ${isTonight() ? 'tonight' : 'that night'}`))))))];
      }));
  }
  function setDeep(on) { opts.deep = map.opts.deep = on; store.set('settings', opts); $('deepBtn').setAttribute('aria-pressed', on); map.invalidate(); }

  // ---------- phone photos ----------
  const VERDICT = { good: 'Go for it', meh: 'Worth a try', no: 'Not right now' };
  SG.detectPhone().then((p) => { S.phone = p; if (tab === 'photo' && !S.sel) listPhoto(); });
  function loadClouds() {
    if (!opts.clouds) { S.clouds = null; return; }
    const at = `${loc.lat},${loc.lon}`;
    SG.cloudForecast(loc).then((d) => { if (at === `${loc.lat},${loc.lon}`) { S.clouds = d; S.cloudError = false; updatePhoto(); tonightClouds(); } }, () => { S.clouds = null; S.cloudError = true; updatePhoto(); });
  }
  function listPhoto() {
    const box = $('view-photo');
    S.subject ||= 'stars';
    const brand = opts.phone || S.phone?.brand || '', auto = !opts.phone && S.phone;
    const choose = el('select', { 'aria-label': 'Your phone', on: { change: (e) => { opts.phone = e.target.value === S.phone?.brand ? '' : e.target.value; store.set('settings', opts); listPhoto(); } } },
      ...(brand ? [] : [el('option', { value: '' }, 'Choose your phone')]), ...Object.entries(SG.PHONES).map(([k, p]) => el('option', { value: k, selected: k === brand }, p.name)));
    photo = { brand, now: el('p'), verdict: el('div', { class: 'verdict', role: 'status' }), cam: el('dl', { class: 'cam' }), how: el('div'), tips: el('ul', { class: 'tips' }), sky: el('p'), clouds: el('div') };
    const sw = el('input', { type: 'checkbox', checked: opts.clouds });
    sw.addEventListener('change', () => { opts.clouds = sw.checked; store.set('settings', opts); S.cloudError = false; loadClouds(); updatePhoto(); });
    box.replaceChildren(
      el('div', { class: 'lead' }, el('h2', {}, 'Photograph the sky with your phone'), photo.now),
      el('div', { class: 'phone' }, el('div', {}, el('b', {}, auto ? S.phone.name : 'Your phone'), auto ? el('span', {}, 'Found automatically. Wrong? Change it here:') : el('span', {}, 'Pick the phone you will use:'), choose)),
      el('div', { class: 'chips', role: 'group', 'aria-label': 'What to photograph' }, ...SG.SUBJECTS.map(([k, l]) => el('button', { type: 'button', 'aria-pressed': S.subject === k, on: { click: () => { S.subject = k; listPhoto(); } } }, l))),
      photo.verdict, photo.cam, photo.how, el('h3', { class: 'group' }, 'Tips'), photo.tips,
      el('h3', { class: 'group' }, 'Your sky at this time'), photo.sky, photo.clouds,
      el('label', { class: 'switch' }, sw, el('div', {}, el('b', {}, 'Check the clouds'), el('span', {}, 'Sends your position, rounded to about 10 km, to the free weather service Open-Meteo. Everything else on this page works without the internet.'))));
    loadClouds();
    updatePhoto();
  }
  /** One line about the weather in tonight's summary, if the cloud check is on. */
  function tonightClouds() {
    const line = $('cloudLine');
    if (!line) return;
    const n = night(), v = opts.clouds && S.clouds ? n.samples.filter((s) => s.sun < -8 && s.t % HOUR < 6e5).map((s) => ({ t: s.t, c: SG.cloudsAt(S.clouds, s.t) })).filter((x) => x.c != null) : [];
    line.hidden = !v.length;
    if (!v.length) return;
    const best = v.reduce((a, b) => (b.c < a.c ? b : a)), mean = v.reduce((a, b) => a + b.c, 0) / v.length;
    line.textContent = best.c > 70 ? 'The forecast says clouds all night, so this one may be for the sofa.' : mean < 25 ? 'The forecast says mostly clear skies.' : `Some clouds are forecast. It looks clearest around ${hm(new Date(best.t))}.`;
  }
  function updatePhoto() {
    if (!photo || tab !== 'photo') return;
    const d = now(), phone = SG.PHONES[photo.brand] || SG.PHONES.other, base = baseSky();
    const clouds = opts.clouds ? SG.cloudsAt(S.clouds, S.t) : null;
    const a = SG.cameraAdvice({ subject: S.subject, date: d, loc, base, brand: photo.brand, mag: opts.mag, aperture: opts.apt, clouds });
    const id = JSON.stringify([a.iso, a.time, a.verdict, a.say, a.tips, a.sky.mu.toFixed(1), Math.round(a.sky.moonAlt / 3), clouds && Math.round(clouds / 5), S.cloudError, S.clouds?.length, S.nightId, hm(d), photo.brand]);
    if (photo.id === id) return;
    photo.id = id;
    photo.now.textContent = `Settings for ${longDay(d)} at ${hm(d)}. Move the time bar and they change with it.`;
    photo.verdict.className = `verdict ${a.verdict}`;
    photo.verdict.replaceChildren(el('b', {}, VERDICT[a.verdict]), a.say);
    const cell = (k, v, big) => el('div', { class: big ? 'big' : '' }, el('dt', {}, k), el('dd', {}, v));
    photo.cam.classList.toggle('faded', a.verdict === 'no');
    photo.cam.replaceChildren(cell('ISO', String(a.iso), true), cell('Shutter time', SG.shutterText(a.time), true), cell('Focus', a.focus), cell('White balance', a.wb), cell('Lens', a.lens), cell('Self-timer', a.timer), cell('Hold it with', a.hold), cell('File type', 'RAW, if it has it'));
    const starry = ['stars', 'milky', 'trails'].includes(S.subject);
    photo.how.replaceChildren(el('h3', { class: 'group' }, phone.auto ? 'On your phone' : `Where to find it: ${phone.mode} mode`),
      ...(phone.auto && starry && S.subject !== 'trails' ? [el('p', {}, `${phone.path} ${phone.night}`), el('p', { class: 'muted' }, phone.extra)]
        : phone.auto ? [el('p', {}, S.subject === 'trails' ? 'You need a manual camera app for this one, with the numbers above.' : 'Zoom in, hold your finger on the bright spot until the focus locks, then slide down to make the picture darker until you see detail.'), el('p', { class: 'muted' }, phone.extra)]
          : [el('p', {}, `${phone.path} Then set the numbers above. If your phone does not go that far, use the closest it offers.`), phone.extra ? el('p', { class: 'muted' }, phone.extra) : '']));
    photo.tips.replaceChildren(...a.tips.map((t) => el('li', {}, t)));
    const lp = SG.lightPollution(loc), glow = lp.glow.filter((g) => g.glow > 0.25);
    const parts = [`You have a ${SG.skyName(base)}${opts.sky === 'auto' ? loc.guessed ? ' (a guess until you share your location)' : ', worked out from the towns around you' : ', as you set it'}.`];
    if (!loc.guessed && glow.length) parts.push(`Expect a glow low in the ${glow.map((g) => `${SG.compass(g.dir)} from ${g.name} (${Math.round(g.km)} km)`).join(' and in the ')}, so point the other way for faint things.`);
    parts.push(a.sky.moonAlt > 0 ? `The Moon is up and ${Math.round(a.sky.moonLit * 100)}% lit.` : 'The Moon is below the horizon.');
    photo.sky.textContent = parts.join(' ');
    drawClouds(clouds);
  }
  function drawClouds(c) {
    if (!opts.clouds) return photo.clouds.replaceChildren();
    if (S.cloudError) return photo.clouds.replaceChildren(el('p', { class: 'msg bad' }, 'I could not reach the weather service. Everything else still works.'));
    if (!S.clouds) return photo.clouds.replaceChildren(el('p', { class: 'muted' }, 'Asking about the clouds…'));
    const n = night(), hours = [];
    for (let t = Math.ceil(n.start / HOUR) * HOUR; t < n.end; t += HOUR) { const v = SG.cloudsAt(S.clouds, t); if (v != null) hours.push({ t, v }); }
    if (!hours.length) return photo.clouds.replaceChildren(el('p', { class: 'muted' }, 'There is no cloud forecast for this night. It only looks about six days ahead.'));
    const word = (v) => (v <= 20 ? 'clear' : v <= 45 ? 'a few clouds' : v <= 75 ? 'mostly cloudy' : 'cloudy'), every = hours.length > 11 ? 2 : 1;
    photo.clouds.replaceChildren(el('p', {}, c == null ? '' : `Clouds at ${hm(now())}: about ${Math.round(c)}%, ${word(c)}.`),
      el('div', { class: 'hours' }, ...hours.map((h, i) => el('button', { type: 'button', title: `${hm(new Date(h.t))}: ${Math.round(h.v)}% cloud`, 'aria-label': `${hm(new Date(h.t))}: ${word(h.v)}`, on: { click: () => { stop(); setTime(h.t); } } }, el('i', { class: h.v <= 20 ? 'l3' : h.v <= 45 ? 'l2' : h.v <= 75 ? 'l1' : 'l0' }), i % every ? '\u00a0' : hm(new Date(h.t)).slice(0, 2)))),
      el('p', { class: 'key' }, ...[['l3', 'Clear'], ['l2', 'A few clouds'], ['l1', 'Mostly cloudy'], ['l0', 'Cloudy']].map(([k, t]) => el('span', {}, el('i', { class: k }), t))),
      el('p', { class: 'muted' }, 'Weather data by ', el('a', { href: 'https://open-meteo.com/', target: '_blank', rel: 'noopener noreferrer', style: 'color:inherit' }, 'Open-Meteo.com')));
  }

  const item = (t, line, when) => el('li', {}, el('button', { 'data-t': t.id, class: `item${diary.of(t.id).length ? ' seen' : ''}`, type: 'button', on: { click: () => { select(t.id, { jump: !!when }); } } }, thumb(t), el('div', {}, el('b', {}, t.name), line ? el('span', {}, line) : null, when ? el('span', { class: 'when' }, when) : null)));

  function moonLine(n) {
    const lit = Math.round(n.moonLit * 100);
    if (lit < 6) return 'There is no Moon to speak of, so it is a great night for faint things.';
    const up = n.samples.filter((s) => s.moon > 0 && s.sun < -6);
    if (!up.length) return `The Moon (${lit}% lit) stays out of the way.`;
    const dark = n.samples.filter((s) => s.sun < -6);
    const first = new Date(up[0].t), last = new Date(up[up.length - 1].t);
    const bright = lit > 65 ? ' It is bright, so faint clouds and galaxies will look pale.' : '';
    if (up[0] === dark[0] && up[up.length - 1] === dark[dark.length - 1]) return `The Moon is ${lit}% lit and up all night.${bright}`;
    return up[0] === dark[0] ? `The Moon is ${lit}% lit and sets around ${hm(last)}.${bright}` : `The Moon is ${lit}% lit and rises around ${hm(first)}.`;
  }

  function listTonight() {
    const box = $('view-tonight'), n = night();
    S.thumbs = [];
    const kids = [];
    if (S.unsure) {
      kids.push(el('div', { class: 'guess' }, el('p', {}, el('b', {}, loc.name === 'My location' ? 'Are you still in the same place? ' : `Are you still near ${loc.name.replace(/^Near /, '')}? `), `There is no signal here and GPS has not found you yet, so I am using your last place${loc.at ? `, from ${shortDay(new Date(loc.at))}` : ''}.`),
        el('div', { class: 'acts' }, el('button', { class: 'btn main', type: 'button', on: { click: () => { openPlace(); locate(); } } }, 'Try GPS again'), el('button', { class: 'btn', type: 'button', on: { click: openPlace } }, 'Choose a town'))));
    } else if (loc.guessed) {
      kids.push(el('div', { class: 'guess' }, el('p', {}, el('b', {}, 'Where are you? '), `I am guessing somewhere near ${loc.name}. Share your location and the map fits your own sky.`),
        el('div', { class: 'acts' }, el('button', { class: 'btn main', type: 'button', on: { click: () => { openPlace(); locate(); } } }, 'Use my location'), el('button', { class: 'btn', type: 'button', on: { click: openPlace } }, 'Choose a town'))));
    }
    const darkText = n.darkFrom ? `Dark from ${hm(n.darkFrom)} to ${hm(n.darkTo)}.` : n.sunHigh ? 'The Sun does not set tonight.' : n.sunset ? `The Sun sets at ${hm(n.sunset)}, but it never gets fully dark tonight.` : 'The Sun stays down all day.';
    kids.push(el('div', { class: 'lead' }, el('h2', {}, isTonight() ? 'Tonight' : longDay(keyDate(n.key))), el('p', {}, `${isTonight() ? `${longDay(keyDate(n.key))}. ` : ''}${darkText} ${moonLine(n)}`), el('p', { id: 'cloudLine', hidden: true }), el('button', { class: 'btn diarybtn', type: 'button', on: { click: () => openDiary() } }, el('b', {}, 'Our diary'), el('span', { id: 'diaryCount' }, diaryCount()))));
    const find = el('input', { class: 'find', type: 'search', placeholder: 'Find a star, planet or constellation', 'aria-label': 'Find a star, planet or constellation', autocomplete: 'off' });
    const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Show' }, ...[['all', 'Everything'], ['scope', 'Telescope'], ['eyes', 'Just eyes']].map(([k, l]) => el('button', { type: 'button', 'aria-pressed': S.gear === k, on: { click: () => { S.gear = k; listTonight(); } } }, l)));
    const out = el('div');
    kids.push(find, chips, out);
    box.replaceChildren(...kids);

    const seen = SG.TARGETS.map((t) => ({ t, v: SG.visibility(t, n, loc) })).filter((x) => x.v && (S.gear === 'all' || x.t.gear === S.gear)).sort((a, b) => b.v.score - a.v.score);
    const show = () => {
      const q = find.value.trim().toLowerCase();
      if (q) {
        const all = [...SG.TARGETS, ...SG.DEEP.filter((t) => t.spot !== 'yes'), ...SG.namedStars.filter((s) => s.proper && !SG.TARGETS.some((t) => t.name === s.name)), ...SG.CONS.filter((c) => !SG.TARGETS.some((t) => t.con === c.id && t.name.startsWith(c.name))).map((c) => lookup(`con-${c.id}`)), lookup('milky-way')];
        const hits = all.filter((t) => `${t.name} ${t.alt || ''} ${t.label || ''}`.toLowerCase().includes(q)).sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)).slice(0, 14);
        out.replaceChildren(hits.length ? el('ul', { class: 'items' }, ...hits.map((t) => { const v = t.kind === 'milkyway' ? null : SG.visibility(t, n, loc); return item(t, words(t, 'tag') || t.alt || SG.KIND_LABEL[t.kind], v ? `Best at ${hm(v.best)}, ${SG.compass(v.az)}` : ''); })) : el('p', { class: 'group muted' }, 'Nothing found with that name.'));
      } else {
        const groups = [['This evening', seen.filter((x) => x.v.evening).slice(0, 16)], ['For night owls and early birds', seen.filter((x) => !x.v.evening).slice(0, 12)]];
        out.replaceChildren(...groups.filter((g) => g[1].length).flatMap(([h, l]) => [el('h3', { class: 'group' }, h), el('ul', { class: 'items' }, ...l.map(({ t, v }) => item(t, words(t, 'tag'), `Best at ${hm(v.best)}, ${SG.compass(v.az)}`)))]), ...(seen.length ? [] : [el('p', { class: 'group muted' }, 'It does not get dark enough on this night. Try the “Year” tab.')]));
      }
      runThumbs();
    };
    find.addEventListener('input', show);
    show();
    tonightClouds();
  }

  function listYear() {
    const box = $('view-year');
    const from = SG.nightKey(new Date(), loc.tz), id = `${from.y}-${from.m}|${loc.lat}|${loc.lon}`;
    if (S.yearId === id) return;
    S.yearId = id;
    box.replaceChildren(el('p', { class: 'muted' }, 'Working out the next twelve months…'));
    setTimeout(() => {
      if (S.yearId !== id) return;
      const rows = SG.TARGETS.filter((t) => t.kind !== 'moon').map((t) => ({ t, o: SG.yearOutlook(t, from, loc) })).filter((r) => r.o.some((m) => m.level || m.late));
      const first = (r) => { const i = r.o.findIndex((m) => m.level >= 2); return i < 0 ? 20 : i; };
      const last = (r) => { let i = first(r); while (i < 11 && r.o[i + 1].level >= 2) i++; return i; };
      rows.sort((a, b) => first(a) - first(b) || last(a) - last(b));
      const hint = 'Hold or point at a square for details, tap it to go there.';
      const read = el('p', { class: 'read' }, hint);
      const part = (title, list) => [el('h3', { class: 'group' }, title), el('div', { class: 'grid' }, el('span'), ...list[0].o.map((m) => el('span', { class: 'm' }, monthName(m.key, 'narrow'))),
        ...list.flatMap(({ t, o }) => [el('button', { class: 'n', type: 'button', on: { click: () => select(t.id, { jump: true }) } }, t.name.replace(/^The /, '')),
          ...o.map((m) => el('button', { class: `c ${m.late ? 'late' : `l${m.level}`}`, type: 'button', tabindex: -1, 'aria-label': `${t.name}, ${monthName(m.key)}: ${seeWell(m)}`,
            on: { pointerenter: () => read.replaceChildren(el('b', {}, `${t.name}, ${monthName(m.key)}: `), seeWell(m), m.at ? `, around ${hm(m.at)}.` : '.'), click: () => goMonth(t, m) } }))]))];
      box.replaceChildren(el('div', { class: 'lead' }, el('h2', {}, 'What is up when'), el('p', {}, 'The Earth travels around the Sun, so the evening sky slowly changes. Stars come back at the same time every year. Planets wander.')), legend(), read,
        ...[['Planets', rows.filter((r) => r.t.kind === 'planet')], ['For the telescope', rows.filter((r) => r.t.kind !== 'planet' && r.t.gear === 'scope')], ['Just your eyes', rows.filter((r) => r.t.kind !== 'planet' && r.t.gear === 'eyes')]].filter((p) => p[1].length).flatMap(([a, b]) => part(a, b)));
    }, 30);
  }

  function listSoon() {
    const box = $('view-soon');
    const start = new Date(), id = `${SG.nightKey(start, loc.tz).d}|${loc.lat}|${loc.lon}`;
    if (S.soonId === id) return;
    S.soonId = id;
    const list = el('div', {}, el('p', { class: 'muted' }, 'Looking ahead…'));
    const phases = SG.moonPhases(start);
    box.replaceChildren(el('div', { class: 'lead' }, el('h2', {}, 'Worth staying up for'), el('p', {}, 'Around first quarter is the best time for craters. Around new Moon is the best time for faint clouds and galaxies.')),
      el('div', { class: 'phases' }, ...phases.map((p) => {
        const c = el('canvas', { width: 96, height: 96, 'aria-hidden': 'true' }), g = c.getContext('2d');
        g.translate(48, 48); g.fillStyle = '#2b3a57'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
        if (loc.lat < 0) g.scale(-1, 1);
        g.fillStyle = '#f7f1df';
        if (p.quarter === 2) { g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill(); } else if (p.quarter) { g.beginPath(); g.arc(0, 0, 40, -Math.PI / 2, Math.PI / 2, p.quarter === 3); g.fill(); }
        return el('button', { type: 'button', on: { click: () => { stop(); setTime(SG.fromLocal(...Object.values(SG.nightKey(p.date, loc.tz)), 21, 0, loc.tz).getTime()); select('moon', { jump: true }); } } }, c, el('b', {}, p.name), el('span', {}, fmt({ day: 'numeric', month: 'short' })(p.date)));
      })), list);
    const { jobs, finish } = SG.eventJobs(start, loc);
    const go = () => {
      if (S.soonId !== id) return;
      if (jobs.length) { jobs.shift()(); return setTimeout(go, 0); }
      let month = '';
      const kids = [];
      for (const e of finish()) {
        const m = fmt({ month: 'long', year: 'numeric' })(e.date);
        if (m !== month) { month = m; kids.push(el('h3', { class: 'group' }, m)); }
        kids.push(el('button', { class: `ev${e.danger ? ' danger' : ''}`, type: 'button', on: { click: () => { stop(); setTime(e.date.getTime()); if (e.target) select(e.target); } } },
          el('time', { datetime: e.date.toISOString() }, fmt({ weekday: 'short' })(e.date), el('b', {}, fmt({ day: 'numeric' })(e.date)), hm(e.date)), el('div', {}, el('b', {}, e.title), el('p', {}, e.text))));
      }
      list.replaceChildren(...kids);
    };
    setTimeout(go, 30);
  }

  const TABS = ['tonight', 'year', 'soon', 'deep', 'photo'];
  let tab = 'tonight';
  const refreshLists = () => ({ tonight: listTonight, year: listYear, soon: listSoon, deep: listDeep, photo: listPhoto })[tab]();
  function openTab(name) {
    tab = name;
    for (const n of TABS) { $(`tab-${n}`).setAttribute('aria-selected', n === name); $(`tab-${n}`).tabIndex = n === name ? 0 : -1; $(`view-${n}`).hidden = n !== name; }
    $('panel').scrollTop = 0;
    refreshLists();
    if (sheet.at === 'low') sheet.rest('half');
  }
  TABS.forEach((n, i) => {
    $(`tab-${n}`).addEventListener('click', () => openTab(n));
    $(`tab-${n}`).addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: 4 }[e.key]; if (d) { const m = TABS[(i + d) % 5]; openTab(m); $(`tab-${m}`).focus(); } });
  });

  // ---------- location ----------
  function setPlace(p) {
    const wasLive = S.live;
    loc = p; store.set('place', p); map.opts.sky = mapSky();
    $('placeName').textContent = placeLabel();
    S.nightId = null; S.yearStart = null;
    if (opts.clouds) { S.clouds = null; loadClouds(); }
    if (S.sel) { const id = S.sel.id; S.sel = null; setTime(S.t, { live: wasLive }); select(id, { fly: false }); } else setTime(S.t, { live: wasLive });
  }
  let watch = null, search = null;
  /** The name at the top, with a question mark while it is only a guess or may be out of date. */
  const placeLabel = () => (loc.guessed ? `Near ${loc.name}?` : S.unsure ? `${loc.name}?` : loc.name);
  function onPosition(pos) {
    // Two decimals is about a kilometre: plenty for the sky, and kinder to privacy.
    const lat = Math.round(pos.coords.latitude * 100) / 100, lon = Math.round(pos.coords.longitude * 100) / 100;
    const near = SG.nearestPlace({ lat, lon }), wasUnsure = S.unsure;
    const p = { lat, lon, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, name: near.d < 12 ? near.q.name : near.d < 90 ? `Near ${near.q.name}` : 'My location', follow: true, at: Date.now() };
    S.unsure = false;
    if (!loc.follow || SG.distanceKm(loc, p) > 3 || loc.tz !== p.tz) setPlace(p);
    else { loc.at = p.at; store.set('place', loc); if (wasUnsure) { $('placeName').textContent = placeLabel(); refreshLists(); } }
    return p;
  }
  /** Keeps following along while the page is open, so it stays right on holiday too. */
  function follow() {
    if (watch !== null || !navigator.geolocation) return;
    watch = navigator.geolocation.watchPosition((p) => { if (loc.follow) onPosition(p); }, (e) => { if (e.code !== 1) noSignal(); }, { enableHighAccuracy: false, maximumAge: 15 * 60e3, timeout: 20e3 });
  }
  function unfollow() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; }
  function seek(options) {
    search?.stop();
    const mine = (search = SG.findPosition(navigator.geolocation, options));
    return mine.found.finally(() => { if (search === mine) { search = null; $('gpsBox').hidden = true; $('geoBtn').textContent = 'Use my location'; $('placeBtn').classList.remove('finding'); } });
  }
  /** Out of reach of any network. The last place will do for an evening nearby; when it is older than that, GPS has a quiet try. */
  function noSignal() {
    const age = Date.now() - (loc.at || 0);
    if (!loc.follow || search || document.hidden || age < HOUR || Date.now() - (S.gpsTried || 0) < 30 * 60e3) return;
    S.gpsTried = Date.now();
    seek({ patience: 0, onGps: () => $('placeBtn').classList.add('finding') }).then(({ pos }) => { if (loc.follow) onPosition(pos); }, () => {
      if (!loc.follow || age < 12 * HOUR || search) return;
      S.unsure = true; $('placeName').textContent = placeLabel(); refreshLists();
    });
  }
  async function locate() {
    if (search && !$('gpsBox').hidden) return search.stop(); // the button says "Stop looking" by now
    const msg = $('geoMsg'), say = (text, bad) => { msg.className = bad ? 'msg bad' : 'msg'; msg.textContent = text; };
    if (!navigator.geolocation) return say('This browser cannot share a location. Please choose a town.', true);
    say('Asking your device… you may need to tap Allow.');
    // The clock for the quick way only starts after the tap on Allow.
    const asked = navigator.permissions?.query({ name: 'geolocation' }).then((s) => (s.state !== 'prompt' ? null : new Promise((go) => s.addEventListener('change', go, { once: true })))).catch(() => new Promise((go) => setTimeout(go, 8e3)));
    try {
      const { pos, gps } = await seek({ ready: asked, onGps: () => { say(''); $('gpsBox').hidden = false; $('geoBtn').textContent = 'Stop looking'; $('placeBtn').classList.add('finding'); } });
      onPosition(pos); follow();
      say(gps ? 'Found you with GPS. The map now follows you wherever you go.' : 'Got it. The map now follows you wherever you go.');
      setTimeout(() => $('placeDlg').close(), gps ? 1600 : 900);
    } catch (e) {
      if (!('code' in e)) throw e;
      say(e.code === 0 ? '' : e.code === 1 ? 'Location is switched off for this page. You can allow it in the browser settings, or choose a town below.' : 'GPS could not find you either. Walls and trees block it, so try again out in the open, or choose a town below.', true);
    }
  }
  const pickTown = (p) => { search?.stop(); unfollow(); S.unsure = false; setPlace({ ...p }); $('placeDlg').close(); };
  function listTowns() {
    const q = $('townIn').value.trim(), hits = SG.findPlaces(q);
    $('towns').replaceChildren(...hits.map((p) => el('li', {}, el('button', { type: 'button', on: { click: () => pickTown({ name: p.name, lat: p.lat, lon: p.lon, tz: p.tz }) } }, p.name))), ...(q && !hits.length ? [el('li', { class: 'muted' }, 'Not in my list. A bigger town nearby works just as well.')] : []));
  }
  function openPlace() { $('geoMsg').textContent = ''; $('gpsBox').hidden = !search; $('geoBtn').textContent = search ? 'Stop looking' : 'Use my location'; $('townIn').value = ''; listTowns(); $('placeDlg').showModal(); }
  $('placeBtn').addEventListener('click', openPlace);
  $('geoBtn').addEventListener('click', locate);
  $('townIn').addEventListener('input', listTowns);
  $('coordBtn').addEventListener('click', () => {
    const lat = parseFloat($('latIn').value.replace(',', '.')), lon = parseFloat($('lonIn').value.replace(',', '.'));
    if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) { $('geoMsg').className = 'msg bad'; $('geoMsg').textContent = 'Latitude goes from -90 to 90 and longitude from -180 to 180.'; return; }
    const near = SG.nearestPlace({ lat, lon });
    pickTown({ lat, lon, tz: near.d < 400 ? near.q.tz : Intl.DateTimeFormat().resolvedOptions().timeZone, name: near.d < 90 ? `Near ${near.q.name}` : `${lat.toFixed(1)}°, ${lon.toFixed(1)}°` });
  });

  // ---------- settings ----------
  const save = () => { store.set('settings', opts); Object.assign(map.opts, { lines: opts.lines, names: opts.names, sky: mapSky() }); draw(); };
  $('setBtn').addEventListener('click', () => {
    $('magIn').value = opts.mag; $('magText').textContent = `${opts.mag}×`;
    document.querySelectorAll('[name=flip]').forEach((r) => { r.checked = r.value === opts.flip; });
    document.querySelectorAll('[name=finder]').forEach((r) => { r.checked = r.value === opts.finder; });
    document.querySelectorAll('[name=fflip]').forEach((r) => { r.checked = r.value === opts.fflip; });
    $('finderFlip').hidden = opts.finder !== 'scope';
    $('aptIn').value = opts.apt;
    $('setDlg').showModal();
  });
  for (const k of ['finder', 'fflip']) document.querySelectorAll(`[name=${k}]`).forEach((r) => r.addEventListener('change', () => { opts[k] = r.value; G.way = null; $('finderFlip').hidden = opts.finder !== 'scope'; save(); }));
  $('optBtn').addEventListener('click', () => {
    document.querySelectorAll('[name=sky]').forEach((r) => { r.checked = r.value === String(opts.sky); });
    $('optLines').checked = opts.lines; $('optNames').checked = opts.names; $('optDeep').checked = opts.deep;
    $('optDlg').showModal();
  });
  $('optDeep').addEventListener('change', (e) => setDeep(e.target.checked));
  $('magIn').addEventListener('input', () => { opts.mag = +$('magIn').value; $('magText').textContent = `${opts.mag}×`; if (S.sel) { SG.stopSound(); buildDetail(S.sel); } save(); });
  document.querySelectorAll('[name=flip]').forEach((r) => r.addEventListener('change', () => { opts.flip = r.value; opts.flipAsked = true; save(); }));
  document.querySelectorAll('[name=sky]').forEach((r) => r.addEventListener('change', () => { opts.sky = r.value; opts.skyByHand = r.value !== 'auto'; save(); }));
  $('aptIn').addEventListener('change', (e) => { const v = +e.target.value; if (v >= 30 && v <= 500) { opts.apt = v; save(); } else e.target.value = opts.apt; });
  $('optLines').addEventListener('change', (e) => { opts.lines = e.target.checked; save(); });
  $('optNames').addEventListener('change', (e) => { opts.names = e.target.checked; save(); });
  const red = () => { document.documentElement.classList.toggle('red', opts.red); $('redBtn').setAttribute('aria-pressed', opts.red); };
  $('redBtn').addEventListener('click', () => { opts.red = !opts.red; store.set('settings', opts); red(); });
  document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

  // ---------- the introduction: comes back until its box is ticked, and lives on in the options ----------
  const introRead = () => store.get('intro', { read: false }).read === true;
  function openIntro() {
    $('introAim').hidden = !canAim;
    $('introRead').hidden = introRead(); $('introTick').checked = false;
    $('introGo').textContent = introRead() ? 'Got it' : 'Start looking';
    $('introDlg').showModal(); $('introDlg').scrollTop = 0;
  }
  $('introTick').addEventListener('change', (e) => store.set('intro', { read: e.target.checked }));
  $('introGo').addEventListener('click', () => $('introDlg').close());
  $('introBtn').addEventListener('click', () => { $('optDlg').close(); openIntro(); });

  // ---------- finding things with the telescope, one step at a time ----------
  const G = { t: null, k: 0, way: null, at: null, wake: null };
  /**
   * The moment to draw the steps for. Whoever stands outside needs the real time, even if the map shows another hour of
   * tonight. Otherwise the time on the map, or else when the thing is best that night.
   */
  function finderTime(t) {
    const up = (d) => SG.sunAltitude(d, loc) < -5 && SG.altitudeOf(t, d, loc) > 9, real = new Date();
    if (isTonight() && up(real)) return real;
    return up(now()) ? now() : SG.visibility(t, night(), loc)?.best || null;
  }
  const finderLive = () => Math.abs(G.at - Date.now()) < 5 * 60e3;
  const finderSet = () => ({ date: G.at, loc, kind: opts.finder, flip: opts.finder === 'scope' ? opts.fflip : 'none', limit: mapSky(), mag: opts.mag });
  function openFinder(t, k) {
    stop(); // a time bar that is playing would turn the pictures all the time
    const again = G.t === t && G.way && performance.now() - G.seen < 30 * 60e3; // closed by accident, or came back from the map
    G.k = k ?? (again ? G.k : 0);
    if (!again) G.way = null;
    G.t = t; G.at = finderTime(t);
    if (!G.at) return;
    $('findFor').textContent = t.name;
    if (!$('findDlg').open) $('findDlg').showModal();
    awake(true);
    drawFinder();
  }
  /** Keeps the screen on while the steps are open: hands are busy with the telescope. */
  function awake(on) {
    if (!on) { G.wake?.release().catch(() => {}); G.wake = null; return; }
    if (!G.wake && !document.hidden) navigator.wakeLock?.request('screen').then((w) => { if (!$('findDlg').open) return w.release(); G.wake = w; w.addEventListener('release', () => { G.wake = null; }); }, () => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && $('findDlg').open) { awake(true); refreshFinder(); } });
  $('findDlg').addEventListener('close', () => { G.seen = performance.now(); awake(false); });
  /** The sky turns, so the pictures do too. */
  function refreshFinder() {
    if (!$('findDlg').open || !opts.finder || !G.way || !finderLive()) return;
    G.at = new Date(); stepPicture();
  }
  setInterval(refreshFinder, 60e3);

  function drawFinder() {
    const box = $('findBody'), t = G.t, ask = (title, text, list) => {
      box.replaceChildren(el('h3', { tabindex: '-1' }, title), el('p', { class: 'muted' }, text), el('div', { class: 'choices' }, ...list.map(([label, more, go, pic, turn]) => {
        const words = [el('b', {}, label), more ? el('span', {}, more) : null];
        return el('button', { type: 'button', class: pic ? 'pic' : null, on: { click: go } }, ...(pic ? [el('img', { src: `img/${pic}.webp`, class: turn, alt: '', width: 72, height: 72 }), el('div', {}, ...words)] : words));
      })));
      $('findDlg').scrollTop = 0;
    };
    const pick = (v) => () => { opts.finder = v; save(); G.asking = v === 'scope'; G.way = null; drawFinder(); };
    const pickFlip = (v) => () => { opts.fflip = v; save(); G.asking = false; drawFinder(); };
    const pickView = (v) => () => { opts.flip = v; opts.flipAsked = true; save(); drawFinder(); };
    if (!opts.finder) return ask('What do you aim your telescope with?', 'I only ask this once. You can change it later under “My telescope”.', [
      ['A small finder scope', 'A tiny telescope on top, with a cross in it', pick('scope'), 'finder-scope'],
      ['A red dot', 'A little window with a red dot in it', pick('dot'), 'finder-dot'],
      ['Nothing extra', 'You look along the tube', pick('none'), 'finder-none']]);
    if (G.asking) return ask('How does the finder scope show things?', 'Try it on a house or a tree, in daylight and well away from the Sun.', [
      ['Upside down', 'The most common kind', pickFlip('rot'), 'scope-upright', 'rot'], ['The right way up', '', pickFlip('none'), 'scope-upright'], ['Mirrored left to right', '', pickFlip('mirror'), 'scope-upright', 'mirror'], ['I do not know yet', 'Then I go for upside down', pickFlip('rot')]]);
    // Asked by where the eye goes, which anyone can see. Whoever has set the picture by hand is not asked.
    if (!opts.flipAsked && opts.flip === 'none') return ask('Where do you look into the telescope itself?', 'Then the last picture is the same way round as what you see.', [
      ['From the side, near the top', 'A mirror telescope, like a Dobsonian. It shows things upside down', pickView('rot'), 'scope-side'],
      ['At the back, through a bent piece', 'It shows things mirrored left to right', pickView('mirror'), 'scope-bent'],
      ['At the back, straight through', 'It shows things upside down', pickView('rot'), 'scope-straight'],
      ['I tried it: it is the right way up', 'On a house or a tree, in daylight', pickView('none'), 'scope-upright']]);

    const o = finderSet();
    G.way ||= SG.findWay(t, o);
    if (!G.way) return box.replaceChildren(el('p', {}, `There is no good star near ${t.name} at the moment to start from. Try again when it is higher in the sky.`));
    G.k = clamp(G.k, 0, G.way.length);
    const n = G.way.length + 1, s = SG.stepWords(t, G.way, G.k, o), last = G.k === n - 1, here = G.way[G.k];
    const go = (d) => () => { G.k += d; drawFinder(); $('findDlg').scrollTop = 0; box.querySelector('h3').focus({ preventScroll: true }); };
    G.canvas = el('canvas', { width: 720, height: 720, role: 'img', 'aria-label': last ? `${t.name} as it looks in the eyepiece` : `Star map for this step: ${s.title}` });
    const stars = G.k || !canAim || !finderLive() || here.goal ? [] : here.a ? [here.a, here.b] : [here]; // the phone can lead to the first star
    const note = [];
    if (!finderLive()) note.push(`These steps are for ${isTonight() ? hm(G.at) : `${longDay(G.at)}, ${hm(G.at)}`}. At another time the pictures are turned a little.`);
    if (G.k === 1 && opts.finder === 'scope' && opts.fflip !== 'none') note.push(`From here on the pictures are ${opts.fflip === 'rot' ? 'upside down' : 'mirrored'}, just like in your finder. The green circle is what you see now, the yellow one is where you are going.`);
    if (last && opts.flip === 'rot') note.push('The picture is upside down, like in your telescope. It can also look tilted, depending on how you stand at the eyepiece.');
    if (last && opts.flip === 'mirror') note.push('The picture is mirrored, like in your telescope.');
    box.replaceChildren(
      el('p', { class: 'steps' }, el('span', {}, `Step ${G.k + 1} of ${n}`), ...Array.from({ length: n }, (_, i) => el('i', { class: i === G.k ? 'on' : i < G.k ? 'done' : '' }))),
      G.canvas,
      el('div', { 'aria-live': 'polite' }, el('h3', { tabindex: '-1' }, s.title), el('p', {}, s.text)),
      stars.length ? el('div', { class: 'show' }, ...stars.map((q) => el('button', { class: 'btn', type: 'button', on: { click: () => aimFrom(q) } }, stars.length > 1 ? `Show me ${q.name}` : 'Show me with the phone'))) : '',
      s.hint ? el('p', { class: 'muted' }, s.hint) : '', ...note.map((x) => el('p', { class: 'muted' }, x)),
      el('div', { class: 'foot' }, G.k ? el('button', { class: 'btn', type: 'button', on: { click: go(-1) } }, 'Back') : '', last ? el('button', { class: 'btn', type: 'button', on: { click: () => $('findDlg').close() } }, 'Close') : '', last ? el('button', { class: 'btn main', type: 'button', on: { click: () => { $('findDlg').close(); G.way = null; sawIt(t); } } }, sawText(t)) : el('button', { class: 'btn main', type: 'button', on: { click: go(1) } }, 'Got it, next')));
    stepPicture();
  }
  function stepPicture() {
    if (G.k === G.way.length) SG.drawEyepiece(G.canvas, { target: G.t, date: G.at, loc, field: wholeField(), flip: opts.flip, labels: false });
    else SG.drawStep(G.canvas, G.t, G.way, G.k, finderSet());
  }
  /** Lets the phone lead to the first star. The card on the map then has a button back to the steps. */
  function aimFrom(star) {
    P.back = G.t;
    $('findDlg').close();
    select(`star-${star.i}`, { fly: false });
    startAim();
  }
  $('aimBack').addEventListener('click', () => { const t = P.back; stopAim(); if (t) openFinder(t, 0); });

  // ---------- the diary ----------
  const diaryRead = () => localStorage.getItem('stargazer.diary');
  let diary = new SG.Diary(diaryRead, (text) => { try { localStorage.setItem('stargazer.diary', text); return true; } catch { return false; } });
  const D = { fresh: null, edit: null, gone: null };
  const dayWords = (at) => fmt({ day: 'numeric', month: 'long', year: 'numeric' })(new Date(at));
  const diaryCount = () => (diary.things ? `${diary.things} ${diary.things === 1 ? 'thing' : 'things'} seen` : 'still empty');
  const sawText = (t) => (t.spot === 'no' ? 'We pointed at it!' : 'We saw it!');
  const NOT_SAVED = 'This device does not let me save it. That happens in private windows, or when the storage is full.';
  const diarySay = (text, bad = false) => { $('diaryMsg').textContent = text; $('diaryMsg').classList.toggle('bad', bad); };
  /** The button on an object's page, with the times it was seen before. */
  function drawSaw() {
    if (!ui.saw || !S.sel) return;
    const t = S.sel, seen = diary.of(t.id);
    ui.saw.replaceChildren(el('button', { class: 'btn', type: 'button', on: { click: () => sawIt(t) } }, sawText(t)),
      seen.length ? el('span', {}, `In your diary: ${dayWords(seen[0].at)}${seen.length > 1 ? ` and ${seen.length - 1} more` : ''}`) : '');
  }
  function sawIt(t) {
    const r = diary.add({ id: t.id, name: t.name, place: loc.guessed ? '' : loc.name });
    if (r.first) navigator.storage?.persist?.().catch(() => {}); // asks the browser not to clear it when space runs low
    openDiary(r);
  }
  function openDiary(fresh = null) {
    Object.assign(D, { fresh, edit: fresh?.entry.u || null, gone: null });
    diarySay(fresh && !fresh.saved ? NOT_SAVED : '', true);
    $('diaryIos').hidden = !apple || navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    drawDiary();
    if (!$('diaryDlg').open) $('diaryDlg').showModal();
    $('diaryDlg').scrollTop = 0;
  }
  /** Everything outside the diary that shows what has been seen. */
  function diaryChanged() {
    drawSaw();
    if ($('diaryCount')) $('diaryCount').textContent = diaryCount();
    document.querySelectorAll('.item[data-t]').forEach((b) => b.classList.toggle('seen', diary.of(b.dataset.t).length > 0));
  }
  $('diaryDlg').addEventListener('close', diaryChanged);
  function drawDiary() {
    const f = D.fresh, n = diary.things, kids = [];
    if (f) kids.push(el('div', { class: 'found' }, el('b', {}, f.again ? `${f.entry.name} is already in for this evening` : f.first ? `${f.entry.name}: seen for the first time!` : `${f.entry.name}: seen again!`),
      el('span', {}, f.again ? 'You can still add to your note.' : f.first ? (n === 1 ? 'The first one in your diary.' : `That makes ${n} different things.`) : `That is ${diary.of(f.entry.id).length} times now.`)));
    else kids.push(el('p', { class: 'muted' }, diary.seen.length ? `${n} different ${n === 1 ? 'thing' : 'things'} so far. The first was on ${dayWords(diary.seen.at(-1).at)}.` : 'Nothing in here yet. Found something in the sky? Open its page and tap “We saw it!”.'));
    S.thumbs = [];
    kids.push(el('ul', { class: 'entries' }, ...diary.seen.map((e) => (e.u === D.edit ? editor(e) : entry(e)))));
    $('diaryBody').replaceChildren(...kids);
    runThumbs();
  }
  const picture = (e) => { const t = lookup(e.id); return t ? thumb(t) : el('i', { class: 'nothumb' }); };
  const entry = (e) => el('li', {}, picture(e), el('div', {}, el('b', {}, e.name), el('span', {}, [dayWords(e.at), e.place].filter(Boolean).join(', ')), e.note ? el('p', {}, e.note) : null),
    el('button', { class: 'btn', type: 'button', 'aria-label': `Edit ${e.name}, ${dayWords(e.at)}`, on: { click: () => { D.edit = e.u; D.fresh = null; drawDiary(); $('diaryBody').querySelector('textarea')?.focus(); } } }, 'Edit'));
  function editor(e) {
    const p = SG.localParts(new Date(e.at), loc.tz), two = (x) => String(x).padStart(2, '0'), put = (what) => { if (!diary.change(e.u, what)) diarySay(NOT_SAVED, true); };
    const today = SG.localParts(new Date(), loc.tz);
    const note = el('textarea', { rows: 3, maxlength: 1000, placeholder: 'What did it look like? Who saw it first?', 'aria-label': 'Note', on: { input: () => put({ note: note.value }) } });
    note.value = e.note;
    const day = el('input', { type: 'date', min: '2000-01-01', max: `${today.y}-${two(today.m)}-${two(today.d)}`, value: `${p.y}-${two(p.m)}-${two(p.d)}`, on: { change: () => { const [y, m, d] = day.value.split('-').map(Number); if (y && day.checkValidity()) put({ at: SG.fromLocal(y, m, d, p.h, p.mi, loc.tz).getTime() }); } } });
    return el('li', { class: 'edit' }, el('div', { class: 'top2' }, picture(e), el('div', {}, el('b', {}, e.name), el('label', {}, 'Seen on ', day))), note,
      el('div', { class: 'acts' }, el('button', { class: 'btn', type: 'button', on: { click: () => { D.gone = diary.remove(e.u); D.edit = D.fresh = null; drawDiary(); diarySay(''); $('diaryMsg').append(`${e.name} is out of the diary. `, el('button', { type: 'button', class: 'undo', on: { click: () => { diary.putBack(D.gone); drawDiary(); diarySay('It is back.'); } } }, 'Undo')); } } }, 'Remove'),
        el('button', { class: 'btn main', type: 'button', on: { click: () => { D.edit = D.fresh = null; drawDiary(); $('diaryDlg').scrollTop = 0; } } }, 'Save')));
  }
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  $('diarySave').addEventListener('click', async () => {
    if (!diary.seen.length) return diarySay('There is nothing to save yet.');
    const p = SG.localParts(new Date(), loc.tz), name = `stargazer-diary-${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
    if (apple) for (const [end, type] of [['json', 'application/json'], ['txt', 'text/plain']]) { // an app on the Home Screen has no downloads, but it can share
      const files = [new File([diary.file()], `${name}.${end}`, { type })];
      if (!navigator.canShare?.({ files })) continue;
      try { await navigator.share({ files }); return diarySay('Choose “Save to Files” there to keep it on the phone.'); } catch (e) { if (e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(new Blob([diary.file()], { type: 'application/json' })), a = el('a', { href: url, download: `${name}.json` });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60e3);
    diarySay(`Look for ${name}.json in your downloads.`);
  });
  $('diaryLoad').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const r = f.size > 8e6 ? { ok: false } : diary.load(await f.text().catch(() => ''));
    e.target.value = '';
    D.edit = D.fresh = null; drawDiary();
    if (!r.ok) return diarySay('That is not a copy of a Stargazer diary. Nothing was changed.', true);
    diarySay(!r.saved ? NOT_SAVED : r.added ? `${r.added} ${r.added === 1 ? 'entry' : 'entries'} added.${r.same ? ` ${r.same} you already had.` : ''}` : 'You already had everything in it.', !r.saved);
  });
  $('diaryBtn').addEventListener('click', () => { $('optDlg').close(); openDiary(); });
  window.addEventListener('storage', (e) => { if (e.key === 'stargazer.diary') { diary = new SG.Diary(diaryRead, diary.write); diaryChanged(); } }); // changed in another window

  // ---------- buttons on the map and time bar ----------
  document.querySelectorAll('[data-az]').forEach((b) => b.addEventListener('click', () => map.goTo({ az: +b.dataset.az, alt: 32, fov: 100 })));
  // Facing the way the planets are: south from the north, north from the south.
  $('wholeBtn').addEventListener('click', () => map.goTo({ az: loc.lat < 0 ? 0 : 180, alt: 90, fov: 192 }));
  $('zin').addEventListener('click', () => map.zoomBy(0.65)); $('zout').addEventListener('click', () => map.zoomBy(1.5));
  SG.deepGlyph(document.querySelector('#deepBtn canvas').getContext('2d'), SG.byId.cygx1, 30, 30, 26);
  $('deepBtn').setAttribute('aria-pressed', opts.deep);
  $('deepBtn').addEventListener('click', () => setDeep(!opts.deep));
  $('prevDay').addEventListener('click', () => { stop(); stepDay(-1); }); $('nextDay').addEventListener('click', () => { stop(); stepDay(1); });
  $('dateIn').addEventListener('change', (e) => {
    const [y, m, d] = e.target.value.split('-').map(Number);
    if (!y || y < 1900 || y > 2200) return draw();
    stop(); S.yearStart = null; const p = SG.localParts(now(), loc.tz); setTime(SG.fromLocal(y, m, d, p.h, p.mi, loc.tz).getTime());
  });
  $('nowBtn').addEventListener('click', () => { stop(); S.yearStart = null; setTime(Date.now(), { live: true }); });
  $('playBtn').addEventListener('click', play);
  document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
  const sheet = SG.createSheet({ app: $('app'), panel: $('panel'), bar: $('sheetBtn'), above: [document.querySelector('.top'), document.querySelector('.time')] });
  new ResizeObserver(() => drawStrip()).observe(strip);
  document.fonts?.ready.then(() => { stripKey = ''; draw(); });

  // ---------- pointing the phone at the sky ----------
  const aim = SG.createAim({
    declination: () => SG.declination(loc.lat, loc.lon),
    onMove: (view, p) => {
      P.known = p.known; P.source = p.source; P.accuracy = p.accuracy;
      map.follow(view);
      const t = performance.now();
      if (t - (P.shown || 0) > 120) { P.shown = t; updateAim(); }
    },
  });
  const say = (text) => { $('aimSay').textContent = text; };
  /** Hides everything but the map and a small card, or puts it all back. */
  function aimLayout() {
    $('aim').hidden = !P.on && !P.problem;
    $('app').classList.toggle('aiming', !$('aim').hidden);
    $('app').classList.toggle('full', P.on);
    $('aimLine').hidden = !P.on; $('aimStop').textContent = P.on ? 'Stop' : 'Close';
  }
  async function startAim() {
    if (P.on || P.busy) return;
    P.busy = true;
    // Phones only show their permission question if this comes first, straight from the tap.
    const answer = await aim.start();
    P.busy = false;
    if (answer === 'stopped') return;
    if (answer !== 'ok') {
      P.problem = answer === 'denied'
        ? ['The phone said no to motion access', 'Close this page completely, open it again, and tap Allow when the phone asks.']
        : ['No direction from this device', 'It has no motion sensors, or the browser keeps them private. You can still drag the map, or use the letters N, E, S and W.'];
      aimLayout(); updateAim(); say(P.problem.join('. '));
      return;
    }
    stop();
    Object.assign(P, { on: true, problem: null, lining: false, note: null, known: false, source: null, accuracy: null, guide: null, step: null, facing: SG.steady() });
    P.fov = map.view.fov;
    map.view.fov = clamp(map.view.fov, 45, 75);
    aimLayout();
    if (S.mode !== 'night') setMode('night');
    setTime(Date.now(), { live: true });
    say('The map now follows your phone.');
  }
  function stopAim() {
    if (P.on) { aim.stop(); map.unfollow(); map.view.fov = P.fov; map.view.alt = clamp(map.view.alt, 12, 88); }
    Object.assign(P, { on: false, problem: null, lining: false });
    map.aim = null; map.inset = 0;
    aimLayout(); draw();
    if (P.back) { select(P.back.id, { fly: false }); P.back = null; }
  }
  const sunUp = () => SG.sunAltitude(now(), loc) > -1;
  function nearSun(t) {
    const d = now(), a = SG.vectorOf(t, d, loc), b = SG.bodyVector('Sun', d, loc).v;
    return sunUp() && Math.acos(clamp(SG.dot(a, b), -1, 1)) / SG.DEG < 25;
  }
  function aimWords(t) {
    if (P.lining) return P.note || 'Point the phone at something you can really see up there. Keep it in the middle of the screen, then tap its name.';
    if (P.source === 'compass' && !P.known) return 'Hold the phone flat for a moment, like when you read a message, so the compass can settle.';
    if (P.note && performance.now() < P.noteEnd) return P.note;
    if (t?.kind === 'sun' || (t && nearSun(t))) return `${t.kind === 'sun' ? 'Never look at the Sun' : `${t.name} is too close to the Sun right now`}. Do not search for it, and keep the telescope away from there.`;
    if (t) {
      const p = whereNow(t);
      if (p.alt < 0) {
        const v = SG.visibility(t, night(), loc);
        return `${t.name} is below the horizon right now.${v && v.best.getTime() > S.t ? ` Try again around ${hm(v.best)}.` : ''}`;
      }
      const what = wide(t) ? t.name.replace(/^The /, 'the ') : 'the circle';
      return { far: `${t.name}: ${SG.whereToLook(p)}.`, near: `Bring ${what} into the middle of the screen.`, there: `${t.name}: right behind your phone. Not there in the real sky? Tap Line up.` }[P.step?.stage || 'far'];
    }
    // The introduction covers the Sun in general. Here it only matters when the phone is really pointed that way.
    if (sunUp() && SG.guide(map.view, whereNow(extra.sun)).sep < 25) return 'That is where the Sun is. Never look at it, and keep the telescope away from there.';
    if (P.accuracy > 25) return 'The compass is unsure. Swing the phone in a figure of eight, or tap Line up.';
    if (loc.guessed) return `I am guessing you are near ${loc.name}. Share your location for a better match.`;
    return 'Hold the phone up to the sky. Tap a name to find out more.';
  }
  /** Moves the guide on to the current direction and gives its big instruction, or nothing when there is nothing to lead to. */
  function guideTo(t) {
    map.aim = P.lining ? { lining: true } : null;
    P.step = null;
    if (!t || P.lining || !P.known) { P.guide = null; return ''; }
    const p = whereNow(t);
    if (p.alt < 0 || t.kind === 'sun' || nearSun(t)) { P.guide = null; return ''; }
    if (P.guide?.id !== t.id) P.guide = { id: t.id, to: new SG.Guide() };
    const vector = SG.vectorOf(t, now(), loc), big = wide(t);
    const s = (P.step = P.guide.to.step(map.view, p, { room: map.room(vector), reach: clamp(26 / (map.scale * SG.DEG), 0.4, 3.5) * (big ? 2 : 1) }, performance.now()));
    map.aim = { to: p, vector, stage: s.stage, way: P.guide.to.way, big };
    if (s.changed) {
      map.invalidate();
      if (s.stage === 'there') { navigator.vibrate?.(40); say(`There it is: ${t.name}.`); }
    }
    return { far: s.say || 'Follow the arrow', near: 'Nearly there', there: 'There it is!' }[s.stage];
  }
  function updateAim() {
    const t = S.sel, put = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; };
    if (P.problem) { put('aimDir', P.problem[0]); put('aimText', P.problem[1]); $('aimPick').hidden = $('aimMore').hidden = true; $('aimBack').hidden = !P.back; $('aimStop').hidden = !!P.back; return; }
    if (P.source === 'tilt' && !P.known && !P.lining) startLining();
    const lead = guideTo(t);
    put('aimText', aimWords(t));
    put('aimDir', P.lining ? 'Line up the map' : !P.known ? 'Finding north…' : lead || P.facing(map.view.alt < -4 ? 'Pointing at the ground' : (({ az, alt }) => { const w = SG.whereToLook({ az, alt: Math.max(0, alt) }).replace(' from the horizon', ''); return w[0].toUpperCase() + w.slice(1); })(map.view), performance.now()));
    put('aimLine', P.lining ? 'Cancel' : 'Line up');
    $('aimPick').hidden = !P.lining; $('aimBack').hidden = P.lining || !P.back; $('aimMore').hidden = P.lining || !t || !!P.back; $('aimStop').hidden = !$('aimBack').hidden;
    map.inset = $('aim').offsetWidth < map.w * 0.5 ? 0 : map.h - $('aim').offsetTop + 8; // in landscape the card stands to the side
  }
  /** Bright things that are up now, so anyone can recognise at least one. */
  function startLining() {
    P.lining = true; P.note = P.source === 'tilt' && !P.known ? 'This phone knows its tilt, but not where north is. Point it at something you can really see up there, then tap its name.' : null;
    const day = SG.sunAltitude(now(), loc) > -5;
    const up = [...['moon', 'venus', 'jupiter', 'saturn', 'mars'].map((id) => SG.byId[id]), ...SG.namedStars.filter((s) => s.mag < 1.3).sort((a, b) => a.mag - b.mag)]
      .filter((t) => t && (!day || t.id === 'moon') && !nearSun(t)).filter((t) => { const { alt } = whereNow(t); return alt > 8 && alt < 75; }).slice(0, 6);
    $('aimPick').replaceChildren(...(up.length ? up.map((t) => el('button', { type: 'button', on: { click: () => lineUp(t.id) } }, t.name)) : [el('span', { class: 'muted' }, 'Nothing bright is up at the moment. Try again when it is dark.')]));
    updateAim();
  }
  function lineUp(id) {
    const t = lookup(id);
    if (!t || wide(t)) return;
    const p = whereNow(t), rise = p.alt - map.view.alt;
    if (t.kind === 'sun' || nearSun(t)) P.note = 'Not with the Sun, please. Choose something else.';
    else if (p.alt < 0) P.note = `${t.name} is below the horizon, so it must be something else.`;
    else if (p.alt > 75) P.note = `${t.name} is too high up for this. Choose something lower.`;
    else if (Math.abs(rise) > 20) P.note = `${t.name} is ${rise > 0 ? 'higher' : 'lower'} than where your phone points. Aim the middle of the screen at it, then tap its name again.`;
    else {
      aim.lineUp(p.az, map.view.az);
      Object.assign(P, { lining: false, known: true, note: `Lined up with ${t.name}.`, noteEnd: performance.now() + 3500 });
      navigator.vibrate?.(30);
      setTimeout(() => { if (P.on) updateAim(); }, 3600); // a phone held still sends nothing that would clear the message
    }
    say(P.note); updateAim();
  }
  $('aimBtn').addEventListener('click', startAim);
  new ResizeObserver(() => { if (P.on) { updateAim(); map.invalidate(); } }).observe($('map').parentElement); // turned sideways, or the lists just made room
  $('aimStop').addEventListener('click', stopAim);
  $('aimMore').addEventListener('click', () => {
    stopAim(); sheet.rest('half'); $('panel').scrollTop = 0;
    const p = S.sel && whereNow(S.sel);
    if (p && p.alt > -2) map.goTo({ az: p.az, alt: clamp(p.alt, 12, 88) });
  });
  $('aimLine').addEventListener('click', () => { if (P.lining && (P.known || P.source !== 'tilt')) { P.lining = false; P.note = null; updateAim(); } else if (P.lining) stopAim(); else startLining(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (P.on || P.problem)) stopAim(); });

  // ---------- start ----------
  red(); playLook();
  $('placeName').textContent = placeLabel();
  const first = tonightStart();
  setTime(first.ms, { live: first.live });
  if (matchMedia('(max-width: 860px)').matches) map.view.fov = 80;
  if (loc.lat < 0) map.view.az = 0;
  const star = SG.TARGETS.filter((t) => t.kind !== 'constellation').map((t) => ({ t, v: SG.visibility(t, night(), loc) })).filter((x) => x.v?.evening).sort((a, b) => b.v.score - a.v.score)[0];
  if (star) { const p = whereNow(star.t); if (p.alt > 0) { map.view.az = p.az; map.invalidate(); } }
  if (!introRead()) openIntro();
  if (opts.clouds) loadClouds();
  if (loc.follow) {
    follow();
    document.addEventListener('visibilitychange', () => { if (!document.hidden && loc.follow) { unfollow(); follow(); } });
  }
  if ('serviceWorker' in navigator && window.isSecureContext && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
})(window.SG = window.SG || {});
