// Unpacks the star catalogue and the constellations for everything that draws or searches them.
(function (SG) {
  'use strict';
  const { DEG, wrap360, unit } = SG;
  const D = window.SKY_DATA;

  // ---------- unpack the catalogue ----------
  const bytes = Uint8Array.from(atob(D.stars), (c) => c.charCodeAt(0));
  const N = bytes.length / 8;
  const sx = new Float32Array(N), sy = new Float32Array(N), sz = new Float32Array(N), smag = new Float32Array(N), shue = new Uint8Array(N);
  const HUES = ['#a9c4ff', '#c4d6ff', '#e6edff', '#fff8ee', '#ffe9c4', '#ffd39a', '#ffb677'];
  const hueOf = (bv) => (bv < -0.05 ? 0 : bv < 0.15 ? 1 : bv < 0.4 ? 2 : bv < 0.7 ? 3 : bv < 1.0 ? 4 : bv < 1.4 ? 5 : 6);
  for (let i = 0; i < N; i++) {
    const o = i * 8;
    const ra = (((bytes[o] << 16) | (bytes[o + 1] << 8) | bytes[o + 2]) / 0xffffff) * 360;
    const dec = (((bytes[o + 3] << 16) | (bytes[o + 4] << 8) | bytes[o + 5]) / 0xffffff) * 180 - 90;
    const v = unit(ra, dec);
    sx[i] = v[0]; sy[i] = v[1]; sz[i] = v[2];
    smag[i] = bytes[o + 6] / 20 - 2;
    shue[i] = hueOf(bytes[o + 7] / 80 - 0.5);
  }
  SG.stars = { N, x: sx, y: sy, z: sz, mag: smag, hue: shue, HUES };
  SG.namedStars = D.labels.map(([i, name, bayer, con]) => ({
    id: `star-${i}`, i, name: name || `${bayer} ${D.constellations[con]?.n || con}`, proper: !!name, con,
    vec: [sx[i], sy[i], sz[i]], mag: smag[i], kind: 'star', plain: true,
    ra: wrap360(Math.atan2(sy[i], sx[i]) / DEG) / 15, dec: Math.asin(sz[i]) / DEG,
  }));
  const CONS = Object.entries(D.constellations).map(([id, c]) => ({
    id, name: c.n, nick: c.e, rank: c.r, v: unit(c.c[0], c.c[1]),
    lines: c.l.map((l) => { const o = []; for (let i = 0; i < l.length; i += 2) o.push(unit(l[i], l[i + 1])); return o; }),
  }));
  SG.CONS = CONS;
})(window.SG = window.SG || {});
