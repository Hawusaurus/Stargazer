import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';
const SG = load('vendor/astronomy.browser.min.js', 'astro.js', 'diary.js');
const make = (start = null) => { const box = { text: start }; return { box, d: new SG.Diary(() => box.text, (t) => { box.text = t; return true; }) }; };
const T = Date.UTC(2027, 0, 5, 20);

test('diary: what is added is still there after closing the app', () => {
  const { box, d } = make(), a = d.add({ id: 'm31', name: 'The Andromeda Galaxy', at: T, place: 'Home' });
  assert.equal(a.first, true); assert.ok(d.change(a.entry.u, { note: 'A soft smudge.\nIt was cold!' }));
  const e = make(box.text).d; assert.equal(e.seen.length, 1); assert.equal(e.seen[0].note, 'A soft smudge.\nIt was cold!'); assert.equal(e.seen[0].at, T);
});
test('diary: two taps in one evening count once, another evening counts again', () => {
  const { d } = make(); d.add({ id: 'm42', name: 'Orion', at: T });
  assert.equal(d.add({ id: 'm42', name: 'Orion', at: T + 60e3 }).again, true); assert.equal(d.seen.length, 1);
  assert.equal(d.add({ id: 'm42', name: 'Orion', at: T + 26 * 3600e3 }).first, false); assert.equal(d.seen.length, 2); assert.equal(d.things, 1);
  assert.ok(d.seen[0].at > d.seen[1].at, 'newest first');
});
test('diary: a removed entry can be put back', () => {
  const { box, d } = make(), { entry } = d.add({ id: 'm45', name: 'The Pleiades', at: T });
  const gone = d.remove(entry.u); assert.equal(make(box.text).d.seen.length, 0); d.putBack(gone); d.putBack(gone); assert.equal(make(box.text).d.seen.length, 1);
});
test('diary: a copy loads on another phone, and twice does no harm', () => {
  const one = make().d, two = make().d; one.add({ id: 'm31', name: 'Andromeda', at: T }); const x = one.add({ id: 'm13', name: 'Hercules', at: T + 1e9 }); two.add({ id: 'saturn', name: 'Saturn', at: T });
  one.change(x.entry.u, { note: 'wow' });
  assert.deepEqual(two.load(one.file()), { ok: true, added: 2, same: 0, saved: true }); assert.deepEqual(two.load(one.file()), { ok: true, added: 0, same: 2, saved: true });
  assert.equal(two.seen.length, 3); two.change(x.entry.u, { note: 'wow, really wow' }); two.load(one.file()); assert.equal(two.of('m13')[0].note, 'wow, really wow');
});
test('diary: broken or foreign files change nothing', () => {
  const { d } = make('not json at all'); d.add({ id: 'm31', name: 'Andromeda', at: T });
  for (const f of ['', 'hello', '[]', '{}', 'null', '{"app":"other","seen":[]}', '{"app":"stargazer","seen":5}']) assert.equal(d.load(f).ok, false, f);
  const r = d.load(JSON.stringify({ app: 'stargazer', seen: [null, 5, {}, { u: 'a', id: 'x', name: 'No date' }, { u: 'b', id: 'x', name: 'Bad', at: 'soon' }, { u: 'c', id: { evil: 1 }, name: 'Y', at: T }, { u: 'd', id: 'ok', name: 'N'.repeat(500), at: T, note: 'n'.repeat(9000), more: 1 }] }));
  assert.equal(r.added, 1); const e = d.of('ok')[0]; assert.equal(e.name.length, 80); assert.equal(e.note.length, 1000); assert.equal(e.more, undefined); assert.equal(d.seen.length, 2);
});
test('diary: it says so when the phone refuses to save', () => {
  const d = new SG.Diary(() => { throw new Error('private'); }, () => false); assert.equal(d.add({ id: 'm31', name: 'Andromeda', at: T }).saved, false);
});
