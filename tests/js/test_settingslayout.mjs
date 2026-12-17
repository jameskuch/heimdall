// The Settings tab's layout (settingslayout.js, 2.147.0): the defaults, cleaning a kept layout,
// moving a section by drag and by key, the split and the heights.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const {
  LAYOUT_KEY, REGIONS, SPLIT, HEIGHT, SECTIONS, defaultLayout, cleanLayout, readLayout, writeLayout, placeOf,
  moveSection, stepSection, dropIndex, withSplit, withHeight, sameLayout,
} = await import(pathToFileURL(path.join(jsDir, 'settingslayout.js')).href);

let failed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`ok    ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}\n${error.stack}`);
  }
}

const every = (layout) => REGIONS.flatMap((r) => layout[r]).sort();

test('the defaults place every section once, an admin\'s with everything but the server\'s on the left', () => {
  for (const admin of [false, true]) {
    const d = defaultLayout(admin);
    assert.deepEqual(every(d), [...SECTIONS].sort());
    assert.equal(d.split, SPLIT.default);
  }
  assert.deepEqual(defaultLayout(true).right, ['server', 'activity']);
  assert.deepEqual(defaultLayout(true).wide, []);
  assert.deepEqual(defaultLayout(false).wide, ['volumes', 'alignment', 'speeds', 'correction-log', 'query']);
});

test('a kept layout is cleaned: unknown and repeated names dropped, missing ones where the default has them', () => {
  const raw = { left: ['speeds', 'you', 'nope', 'you'], right: ['server'], wide: ['volumes', 7], split: 2,
    heights: { you: 10, server: 300.4, nope: 200, browser: 'x' } };
  const out = cleanLayout(raw, { admin: true });
  assert.deepEqual(every(out), [...SECTIONS].sort());
  assert.deepEqual(out.right, ['server', 'activity'], 'Activity after the server, as the default has it');
  assert.equal(out.left[0], 'speeds');
  // Each one left out goes after the nearest the default puts before it: the log after Render speeds.
  assert.equal(out.left[1], 'correction-log');
  assert.ok(out.left.indexOf('browser') === out.left.indexOf('you') + 1, 'after the one the default puts before it');
  assert.ok(out.left.indexOf('alignment') === out.left.indexOf('browser') + 1, 'Volumes is not here: after This browser');
  assert.deepEqual(out.wide, ['volumes']);
  assert.equal(out.split, SPLIT.max);
  assert.deepEqual(out.heights, { you: HEIGHT.min, server: 300 });
  assert.deepEqual(cleanLayout(null), defaultLayout(false));
  assert.deepEqual(cleanLayout('x', { admin: true }), defaultLayout(true));
});

test('kept in the browser: none until written, then read back; null forgets it', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) };
  assert.equal(readLayout(storage), null);
  const layout = moveSection(defaultLayout(false), 'server', 'left', 0);
  writeLayout(storage, layout);
  assert.ok(store.has(LAYOUT_KEY));
  assert.ok(sameLayout(readLayout(storage), layout));
  writeLayout(storage, null);
  assert.equal(readLayout(storage), null);
  store.set(LAYOUT_KEY, '{not json');
  assert.equal(readLayout(storage), null);
  assert.equal(readLayout({ getItem: () => { throw new Error('refused'); } }), null);
});

test('a section moved to a region and place, the end past its end', () => {
  const d = defaultLayout(false);
  const a = moveSection(d, 'volumes', 'right', 1);
  assert.deepEqual(a.right, ['server', 'volumes', 'activity']);
  assert.ok(!a.wide.includes('volumes'));
  assert.deepEqual(placeOf(a, 'volumes'), { region: 'right', index: 1 });
  assert.deepEqual(moveSection(d, 'you', 'wide', 99).wide.at(-1), 'you');
  assert.equal(moveSection(d, 'you', 'nowhere', 0), d);
  assert.equal(moveSection(d, 'nope', 'left', 0), d);
  assert.deepEqual(every(a), [...SECTIONS].sort());
});

test('keys on a grip: up and down among the sections shown, left and right across regions, Home and End', () => {
  const d = defaultLayout(true);
  assert.deepEqual(stepSection(d, 'browser', 'ArrowUp').left.slice(0, 2), ['browser', 'you']);
  assert.equal(stepSection(d, 'you', 'ArrowUp'), d, 'the top goes no higher');
  // Volume alignment hidden (not an admin): Volumes steps over it.
  const shown = d.left.filter((n) => n !== 'alignment');
  const down = stepSection(d, 'volumes', 'ArrowDown', shown);
  assert.ok(down.left.indexOf('volumes') > down.left.indexOf('speeds'));
  assert.deepEqual(stepSection(d, 'speeds', 'Home').left[0], 'speeds');
  assert.deepEqual(stepSection(d, 'you', 'End').left.at(-1), 'you');
  const right = stepSection(d, 'browser', 'ArrowRight');
  assert.deepEqual(right.right, ['server', 'browser', 'activity'], 'at the same place in the next region');
  assert.deepEqual(stepSection(right, 'browser', 'ArrowRight').wide, ['browser']);
  assert.equal(stepSection(d, 'you', 'ArrowLeft'), d, 'nothing left of the left column');
  assert.equal(stepSection(d, 'you', 'x'), d);
});

test('a drop goes before the first section whose middle is under the pointer', () => {
  const rects = [{ name: 'a', top: 0, bottom: 100 }, { name: 'b', top: 110, bottom: 210 }];
  assert.equal(dropIndex(rects, 20, ['a', 'h', 'b']), 0);
  assert.equal(dropIndex(rects, 60, ['a', 'h', 'b']), 2);
  assert.equal(dropIndex(rects, 300, ['a', 'h', 'b']), 3);
  assert.equal(dropIndex([], 5, []), 0);
});

test('the split is held to its range, and a height to its own; null takes a height away', () => {
  const d = defaultLayout(false);
  assert.equal(withSplit(d, 0.1).split, SPLIT.min);
  assert.equal(withSplit(d, 0.5).split, 0.5);
  assert.equal(withSplit(d, 'x').split, SPLIT.default);
  const h = withHeight(d, 'server', 250);
  assert.equal(h.heights.server, 250);
  assert.equal(withHeight(h, 'server', null).heights.server, undefined);
  assert.equal(withHeight(d, 'server', 5).heights.server, HEIGHT.min);
  assert.ok(sameLayout(d, defaultLayout(false)) && !sameLayout(d, h) && !sameLayout(d, withSplit(d, 0.5)));
  assert.equal(d.heights.server, undefined, 'the layout given is left as it was');
});

if (failed) {
  console.log(`\n${failed} failed`);
  process.exit(1);
}
