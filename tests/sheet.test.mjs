import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const SG = load('sheet.js');
const stops = SG.sheetStops(590, 75);

test('the list leaves most of the space to the map until it is slid all the way up', () => {
  assert.deepEqual(Object.keys(stops), ['low', 'half', 'full']);
  assert.ok(stops.half < 590 / 2 && stops.half > stops.low + 69);
  assert.equal(stops.full, 590);
  // Even on a tiny screen the stops stay in order and inside the space there is.
  for (const room of [120, 200, 300, 428]) { const s = SG.sheetStops(room, 75); assert.ok(s.low < s.half && s.half <= s.full && s.full <= room, `${room}: ${JSON.stringify(s)}`); }
});

test('let go slowly, a clear slide goes on and a small nudge snaps back', () => {
  assert.equal(SG.sheetRest('half', stops.half + 60, 0, stops), 'full');
  assert.equal(SG.sheetRest('half', stops.half + 30, 0, stops), 'half');
  assert.equal(SG.sheetRest('full', stops.full - 60, 0, stops), 'half');
  assert.equal(SG.sheetRest('half', stops.half + 60, -0.1, stops), 'half');
  assert.equal(SG.sheetRest('half', 100, 0, stops), 'low');
  assert.equal(SG.sheetRest('low', 250, 0.1, stops), 'half');
  assert.equal(SG.sheetRest('half', 500, 0, stops), 'full');
});

test('a flick always moves the list on in its direction', () => {
  assert.equal(SG.sheetRest('low', stops.low + 20, 0.5, stops), 'half');
  assert.equal(SG.sheetRest('half', stops.half + 20, 0.5, stops), 'full');
  assert.equal(SG.sheetRest('half', stops.half - 20, -0.5, stops), 'low');
  assert.equal(SG.sheetRest('full', stops.full - 20, -0.5, stops), 'half');
  // A normal swipe from the bottom stops halfway, so the map stays visible. A long, fast one goes to the top.
  assert.equal(SG.sheetRest('low', stops.half + 15, 0.6, stops), 'half');
  assert.equal(SG.sheetRest('low', stops.half + 30, 2.5, stops), 'full');
  // Changing your mind on the way takes you back.
  assert.equal(SG.sheetRest('half', 100, 0.5, stops), 'half');
  assert.equal(SG.sheetRest('low', 200, -0.5, stops), 'low');
  // Already at the end.
  assert.equal(SG.sheetRest('full', stops.full, 1, stops), 'full');
  assert.equal(SG.sheetRest('low', stops.low, -1, stops), 'low');
});
