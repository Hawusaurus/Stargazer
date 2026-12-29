// Towns for setting a location by hand: [name, latitude, longitude, time zone].
(function (SG) {
  'use strict';
  const T = {
    'Europe/Berlin': [['Berlin', 52.52, 13.40], ['Hamburg', 53.55, 9.99], ['Munich', 48.14, 11.58], ['Cologne', 50.94, 6.96], ['Frankfurt', 50.11, 8.68], ['Stuttgart', 48.78, 9.18], ['Düsseldorf', 51.23, 6.78], ['Dortmund', 51.51, 7.47], ['Leipzig', 51.34, 12.37], ['Dresden', 51.05, 13.74], ['Hanover', 52.37, 9.73], ['Nuremberg', 49.45, 11.08], ['Bremen', 53.08, 8.80], ['Kiel', 54.32, 10.14], ['Lübeck', 53.87, 10.69], ['Rostock', 54.09, 12.10], ['Münster', 51.96, 7.63], ['Kassel', 51.31, 9.49], ['Freiburg', 47.99, 7.85], ['Saarbrücken', 49.24, 6.99], ['Erfurt', 50.98, 11.03], ['Magdeburg', 52.12, 11.63], ['Flensburg', 54.78, 9.44], ['Regensburg', 49.01, 12.10], ['Karlsruhe', 49.01, 8.40]],
    'Europe/Vienna': [['Vienna', 48.21, 16.37], ['Graz', 47.07, 15.44], ['Salzburg', 47.80, 13.04], ['Innsbruck', 47.27, 11.39]],
    'Europe/Zurich': [['Zurich', 47.38, 8.54], ['Bern', 46.95, 7.45], ['Geneva', 46.20, 6.14]],
    'Europe/Copenhagen': [['Copenhagen', 55.68, 12.57], ['Aarhus', 56.16, 10.20], ['Odense', 55.40, 10.39], ['Aalborg', 57.05, 9.92]],
    'Europe/Stockholm': [['Stockholm', 59.33, 18.07], ['Gothenburg', 57.71, 11.97], ['Malmö', 55.60, 13.00], ['Kiruna', 67.86, 20.23]],
    'Europe/Oslo': [['Oslo', 59.91, 10.75], ['Bergen', 60.39, 5.32], ['Tromsø', 69.65, 18.96]],
    'Europe/Helsinki': [['Helsinki', 60.17, 24.94]],
    'Atlantic/Reykjavik': [['Reykjavik', 64.15, -21.94]],
    'Europe/Amsterdam': [['Amsterdam', 52.37, 4.90], ['Rotterdam', 51.92, 4.48]],
    'Europe/Brussels': [['Brussels', 50.85, 4.35]],
    'Europe/Luxembourg': [['Luxembourg', 49.61, 6.13]],
    'Europe/London': [['London', 51.51, -0.13], ['Manchester', 53.48, -2.24], ['Bristol', 51.45, -2.59], ['Edinburgh', 55.95, -3.19], ['Cardiff', 51.48, -3.18], ['Belfast', 54.60, -5.93]],
    'Europe/Dublin': [['Dublin', 53.35, -6.26]],
    'Europe/Paris': [['Paris', 48.86, 2.35], ['Lyon', 45.76, 4.84], ['Marseille', 43.30, 5.37], ['Bordeaux', 44.84, -0.58]],
    'Europe/Madrid': [['Madrid', 40.42, -3.70], ['Barcelona', 41.39, 2.17], ['Seville', 37.39, -5.98], ['Palma', 39.57, 2.65]],
    'Atlantic/Canary': [['Tenerife', 28.29, -16.63]],
    'Europe/Lisbon': [['Lisbon', 38.72, -9.14]],
    'Europe/Rome': [['Rome', 41.90, 12.50], ['Milan', 45.46, 9.19], ['Naples', 40.85, 14.27]],
    'Europe/Athens': [['Athens', 37.98, 23.73], ['Heraklion', 35.34, 25.14]],
    'Europe/Prague': [['Prague', 50.08, 14.44]],
    'Europe/Warsaw': [['Warsaw', 52.23, 21.01], ['Kraków', 50.06, 19.94]],
    'Europe/Budapest': [['Budapest', 47.50, 19.04]],
    'Europe/Zagreb': [['Zagreb', 45.81, 15.98], ['Split', 43.51, 16.44]],
    'Europe/Istanbul': [['Istanbul', 41.01, 28.98]],
    'America/New_York': [['New York', 40.71, -74.01], ['Boston', 42.36, -71.06], ['Miami', 25.76, -80.19]],
    'America/Toronto': [['Toronto', 43.65, -79.38]],
    'America/Chicago': [['Chicago', 41.88, -87.63], ['Austin', 30.27, -97.74]],
    'America/Denver': [['Denver', 39.74, -104.99]],
    'America/Los_Angeles': [['Los Angeles', 34.05, -118.24], ['San Francisco', 37.77, -122.42], ['Seattle', 47.61, -122.33]],
    'America/Vancouver': [['Vancouver', 49.28, -123.12]],
    'America/Mexico_City': [['Mexico City', 19.43, -99.13]],
    'America/Sao_Paulo': [['São Paulo', -23.55, -46.63]],
    'America/Argentina/Buenos_Aires': [['Buenos Aires', -34.60, -58.38]],
    'Africa/Cairo': [['Cairo', 30.04, 31.24]],
    'Africa/Nairobi': [['Nairobi', -1.29, 36.82]],
    'Africa/Johannesburg': [['Cape Town', -33.92, 18.42], ['Johannesburg', -26.20, 28.05]],
    'Asia/Dubai': [['Dubai', 25.20, 55.27]],
    'Asia/Kolkata': [['Mumbai', 19.08, 72.88], ['Delhi', 28.61, 77.21]],
    'Asia/Bangkok': [['Bangkok', 13.76, 100.50]],
    'Asia/Singapore': [['Singapore', 1.35, 103.82]],
    'Asia/Tokyo': [['Tokyo', 35.68, 139.69]],
    'Australia/Perth': [['Perth', -31.95, 115.86]],
    'Australia/Sydney': [['Sydney', -33.87, 151.21]],
    'Australia/Melbourne': [['Melbourne', -37.81, 144.96]],
    'Pacific/Auckland': [['Auckland', -36.85, 174.76]],
  };
  SG.PLACES = Object.entries(T).flatMap(([tz, l]) => l.map(([name, lat, lon]) => ({ name, lat, lon, tz })));

  const km = (a, b) => {
    const s = SG.dot(SG.unit(a.lon, a.lat), SG.unit(b.lon, b.lat));
    return Math.acos(SG.clamp(s, -1, 1)) * 6371;
  };
  SG.distanceKm = km;
  SG.nearestPlace = (p) => [...SG.PLACES, ...(SG.towns?.() || [])].reduce((best, q) => {
    if (Math.abs(q.lat - p.lat) > 6 && best) return best;
    const d = km(p, q);
    return !best || d < best.d ? { q, d } : best;
  }, null);
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ł/g, 'l');
  const ALSO = { munchen: 'Munich', koln: 'Cologne', nurnberg: 'Nuremberg', hannover: 'Hanover', wien: 'Vienna', kobenhavn: 'Copenhagen', goteborg: 'Gothenburg', genf: 'Geneva', praha: 'Prague', warszawa: 'Warsaw', roma: 'Rome', milano: 'Milan', 'den haag': 'The Hague' };
  SG.findPlaces = (text, max = 7) => {
    const q = plain(text.trim());
    if (!q) return [];
    const extra = Object.entries(ALSO).filter(([k]) => k.startsWith(q)).map(([, v]) => v);
    const all = [...SG.PLACES, ...(SG.towns?.() || [])].filter((p) => extra.includes(p.name) || plain(p.name).includes(q));
    const one = (p) => ALSO[plain(p.name)] || (Object.values(ALSO).includes(p.name) ? p.name : plain(p.name)); // Köln and Cologne are one place
    const rank = (p) => (extra.includes(p.name) || plain(p.name).startsWith(q) ? 0 : 1);
    const out = [];
    for (const p of all.sort((a, b) => rank(a) - rank(b) || (b.pop || 1e6) - (a.pop || 1e6))) {
      if (!out.some((o) => one(o) === one(p) && km(o, p) < 40)) out.push(p);
      if (out.length >= max) break;
    }
    return out;
  };

  /**
   * Asks the device where it is. First the quick, rough way, which phones work out from Wi-Fi and phone masts. If that
   * fails or takes too long, real GPS joins in: it needs no signal at all, but can take a minute or two. Whichever
   * answers first wins. "ready" settles once the person has allowed it, so waiting for that tap does not count.
   */
  SG.findPosition = (geo, { onGps = () => {}, ready = Promise.resolve(), patience = 8e3, rough = 20e3, gps = 120e3, grace = 15e3 } = {}) => {
    let stop;
    const found = new Promise((yes, no) => {
      const timers = [];
      let over = false, watch = null, asked = false, roughGone = false, gpsGone = false;
      const end = (settle, value) => { if (over) return; over = true; timers.forEach(clearTimeout); if (watch !== null) geo.clearWatch(watch); settle(value); };
      const lost = (e) => { if (roughGone && gpsGone) end(no, e); };
      const askGps = () => {
        if (over || asked) return;
        asked = true; onGps();
        const giveUp = () => { gpsGone = true; lost({ code: 3 }); };
        timers.push(setTimeout(giveUp, gps));
        let hurry = false;
        const id = geo.watchPosition((pos) => end(yes, { pos, gps: true }), (e) => {
          if (e.code === 1) end(no, e);
          else if (!hurry) { hurry = true; timers.push(setTimeout(giveUp, grace)); } // no GPS in here, or just a hiccup: a little longer, then stop
        }, { enableHighAccuracy: true, maximumAge: 10 * 60e3, timeout: gps });
        if (over) geo.clearWatch(id); else watch = id;
      };
      stop = () => end(no, { code: 0 });
      ready.then(() => { if (!over) timers.push(setTimeout(askGps, patience)); }, () => {});
      geo.getCurrentPosition((pos) => end(yes, { pos, gps: false }), (e) => { if (e.code === 1) return end(no, e); roughGone = true; askGps(); lost(e); }, { enableHighAccuracy: false, maximumAge: 5 * 60e3, timeout: rough });
    });
    return { found, stop: () => stop() };
  };

  /** Starting guess before anyone has shared a location: the biggest town in the device's time zone. */
  SG.guessPlace = () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
    const hit = SG.PLACES.find((p) => p.tz === tz);
    if (hit) return { ...hit, guessed: true };
    const lon = SG.clamp(-new Date().getTimezoneOffset() / 4, -180, 180);
    return { name: 'your time zone', lat: 45, lon, tz, guessed: true };
  };
})(window.SG = window.SG || {});
