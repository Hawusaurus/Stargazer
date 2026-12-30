// Writes the real stars above the eastern horizon on a winter evening, for the welcome picture.
// Usage: node tools/blender/stars.mjs out.json
import { writeFileSync } from 'node:fs';
import { load } from '../../tests/load.mjs';
const SG = load('vendor/astronomy.browser.min.js', 'data/sky-data.js', 'astro.js', 'places.js', 'stars.js');
const S = SG.stars, frame = SG.horizonFrame(new Date('2026-12-30T18:45:00Z'), { lat: 52.52, lon: 13.4, tz: 'Europe/Berlin' }), out = [];
for (let i = 0; i < S.N; i++) {
  if (S.mag[i] > 6.2) continue;
  const p = SG.altAz([S.x[i], S.y[i], S.z[i]], frame);
  if (p.alt > -1 && p.alt < 65 && p.az > 45 && p.az < 195) out.push([+p.az.toFixed(2), +p.alt.toFixed(2), +S.mag[i].toFixed(1), S.HUES[S.hue[i]]]);
}
writeFileSync(process.argv[2], JSON.stringify(out));
console.log(out.length, 'stars; brightest:', out.filter((s) => s[2] < 1.7).map((s) => s.join(' ')).join(' | '));
