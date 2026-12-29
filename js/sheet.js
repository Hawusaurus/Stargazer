// The list on phones: a sheet at the bottom that follows the finger. On big screens it is a normal side panel and this does nothing.
(function (SG) {
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const STOPS = ['low', 'half', 'full'];

  /** Heights the sheet can rest at. `room` is what the map and the list share, `low` just shows the tabs. */
  SG.sheetStops = (room, low) => ({ low, half: Math.round(clamp(room * 0.44, Math.min(low + 70, room), room)), full: Math.max(room, low) });

  /** Where a sheet let go at height h comes to rest. Speed is in pixels per millisecond, upwards positive. */
  SG.sheetRest = (from, h, speed, stops) => {
    const goal = h + speed * 60, way = Math.sign(speed);
    const nearest = (list) => list.reduce((a, b) => (Math.abs(stops[b] - goal) < Math.abs(stops[a] - goal) ? b : a));
    if (Math.abs(speed) < 0.3) {
      // Let go calmly: a small nudge snaps back, anything clearly meant goes on, unless the finger was on its way back.
      const moved = h - stops[from];
      if (Math.abs(moved) < 45) return from;
      if (speed * moved < 0 && Math.abs(speed) > 0.05) return nearest(STOPS);
      return nearest(STOPS.filter((s) => (stops[s] - stops[from]) * moved > 0));
    }
    // A quick flick always goes on in its direction, however short it was. A stop it has only just passed still counts.
    const ahead = STOPS.filter((s) => { const d = (stops[s] - h) * way; return d > 0 || (d > -60 && (stops[s] - stops[from]) * way > 0); });
    return ahead.length ? nearest(ahead) : way > 0 ? 'full' : 'low';
  };

  SG.createSheet = ({ app, panel, bar, above, onRest = () => {} }) => {
    const HEAD = '.sheet, .tabs, .backrow';
    let at = 'half', h = 0, room = 0, stops = null, anim = 0, on = false;
    let drag = null, press = null, touch = null, swallow = false;

    const put = (px) => {
      h = px;
      app.style.setProperty('--sheet', `${px}px`);
      app.classList.toggle('tight', on && room - px < 190);
    };
    function measure() {
      on = getComputedStyle(bar).display !== 'none';
      if (!on) { app.classList.remove('tight'); return; }
      room = app.clientHeight - above.reduce((sum, e) => sum + e.offsetHeight, 0);
      // The phone's own bar at the very bottom counts too: that part of the sheet cannot be used.
      stops = SG.sheetStops(room, bar.offsetHeight + 50 + (parseFloat(getComputedStyle(panel).paddingBottom) || 0));
    }
    function name(to) {
      at = to; app.dataset.sheet = to;
      bar.setAttribute('aria-expanded', to !== 'low');
    }
    function rest(to) {
      if (!on) return;
      name(to);
      cancelAnimationFrame(anim);
      const from = h, goal = stops[to], t0 = performance.now(), ms = clamp(Math.abs(goal - from) * 0.9, 140, 300);
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden || Math.abs(goal - from) < 1) { put(goal); return onRest(to); }
      const tick = (now) => {
        const k = clamp((now - t0) / ms, 0, 1);
        put(from + (goal - from) * (1 - (1 - k) ** 3));
        if (k < 1) anim = requestAnimationFrame(tick); else onRest(to);
      };
      anim = requestAnimationFrame(tick);
    }

    // ---- one drag, whether it began on the bar or in the list ----
    function begin(y, inList) {
      cancelAnimationFrame(anim); measure();
      drag = { y, h, inList, trail: [[performance.now(), y]] };
      app.classList.add('sliding');
    }
    function move(y) {
      const now = performance.now(), want = drag.h + drag.y - y;
      drag.trail = [...drag.trail.filter(([t]) => now - t < 90), [now, y]];
      put(clamp(want, stops.low, stops.full));
      // Once the sheet is all the way up, the same swipe goes on to scroll the list.
      if (drag.inList) panel.scrollTop = Math.max(0, want - stops.full);
    }
    function end() {
      const now = performance.now(), [t, y] = drag.trail.find(([s]) => now - s < 90) || [now, 0], last = drag.trail[drag.trail.length - 1];
      const speed = last[0] - t > 8 ? (y - last[1]) / (last[0] - t) : 0;
      drag = null; app.classList.remove('sliding');
      rest(SG.sheetRest(at, h, speed, stops));
    }

    // The bar and the tabs: finger or mouse.
    panel.addEventListener('pointerdown', (e) => { if (on && !press && e.button === 0 && e.target.closest(HEAD)) press = { id: e.pointerId, y: e.clientY }; });
    panel.addEventListener('pointermove', (e) => {
      if (press?.id !== e.pointerId) return;
      if (!drag) {
        if (Math.abs(e.clientY - press.y) < 6) return;
        panel.setPointerCapture(e.pointerId); begin(press.y, false);
      }
      move(e.clientY);
    });
    const up = (e) => {
      if (press?.id !== e.pointerId) return;
      press = null;
      if (!drag) return;
      end();
      swallow = true; setTimeout(() => { swallow = false; }, 60); // the end of a slide is not a tap on a tab
    };
    panel.addEventListener('pointerup', up); panel.addEventListener('pointercancel', up);
    addEventListener('pointerup', (e) => { if (!drag && press?.id === e.pointerId) press = null; });
    panel.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);

    // The list itself: slides the sheet until it is all the way up, then scrolls as usual.
    panel.addEventListener('touchstart', (e) => {
      if (drag?.inList) end();
      touch = on && e.touches.length === 1 && !e.target.closest(`${HEAD}, input[type="range"], select`) ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }, { passive: true });
    panel.addEventListener('touchmove', (e) => {
      if (!touch) return;
      const { clientX: x, clientY: y } = e.touches[0], dx = x - touch.x, dy = y - touch.y;
      if (!drag) {
        if (!dx && !dy) return;
        // The browser wants to know straight away whose swipe this is.
        const ours = e.cancelable && Math.abs(dy) > Math.abs(dx) && (dy < 0 ? at !== 'full' : panel.scrollTop <= 0);
        if (!ours) { touch = null; return; }
        begin(touch.y, true);
      }
      e.preventDefault(); move(y);
    }, { passive: false });
    const lift = () => { touch = null; if (drag?.inList) end(); };
    panel.addEventListener('touchend', lift); panel.addEventListener('touchcancel', lift);

    // Without sliding: tap the bar to open or close, or use the arrow keys on it.
    bar.addEventListener('click', () => rest(at === 'half' ? 'low' : 'half'));
    bar.addEventListener('keydown', (e) => {
      const step = { ArrowUp: 1, ArrowDown: -1 }[e.key];
      if (step) { e.preventDefault(); rest(STOPS[clamp(STOPS.indexOf(at) + step, 0, 2)]); }
    });
    panel.addEventListener('focusin', (e) => {
      if (e.target.matches('input[type="search"], input[type="text"], input[type="number"]')) rest('full'); // leaves room for the keyboard
      else if (at === 'low' && !e.target.closest(HEAD)) rest('half');
    });

    const fit = () => { if (drag) return; measure(); if (on) { cancelAnimationFrame(anim); put(stops[at]); } };
    const seen = new ResizeObserver(fit);
    [app, ...above].forEach((e) => seen.observe(e));
    name(at); fit();
    return { rest, get at() { return at; }, get on() { return on; } };
  };
})(window.SG = window.SG || {});
