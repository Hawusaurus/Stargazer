import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const saved = [...read('sw.js').match(/const FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

test('every file the page needs exists and is saved for offline use', () => {
  const page = [...read('index.html').matchAll(/(?:src|href)="([^"#:]+)"/g)].map((m) => m[1]);
  const style = [...read('css/style.css').matchAll(/url\(\.\.\/([^)"]+)\)/g)].map((m) => m[1]);
  const icons = JSON.parse(read('manifest.webmanifest')).icons.map((i) => i.src);
  const pictures = [...read('js/app.js').matchAll(/'((?:scope|finder)-[a-z]+)'/g)].map((m) => `img/${m[1]}.webp`);
  assert.ok(page.length > 12 && style.length === 3 && new Set(pictures).size === 7);
  for (const f of new Set([...page, ...style, ...icons, ...pictures])) assert.ok(saved.includes(f), `${f} is missing from sw.js`);
  for (const f of saved.filter((x) => x !== './')) assert.ok(existsSync(new URL(`../${f}`, import.meta.url)), `${f} does not exist`);
});
