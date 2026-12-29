// The hover help (static/js/helphover.js): what is true of a control now goes under its
// own words, once.  Where the panel is drawn needs a browser: tools/check_app.py
// --only dialoghelp.  Run with
//
//     node tests/js/test_helphover.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const jsDir = process.env.SBFSEM_JS_DIR || path.join(here, '..', '..', 'src', 'sbfsem_web', 'static', 'js');
const { helpNow } = await import(pathToFileURL(path.join(jsDir, 'helphover.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('helpNow replaces what it said last and keeps the explanation', () => {
  const el = { dataset: { help: 'Build every loaded cell.' } };
  helpNow(el, 'No cell is loaded.');
  assert.equal(el.dataset.help, 'Build every loaded cell.\n\nNo cell is loaded.');
  helpNow(el, 'Now: c476.');
  assert.equal(el.dataset.help, 'Build every loaded cell.\n\nNow: c476.');
  helpNow(el, '');
  assert.equal(el.dataset.help, 'Build every loaded cell.');
});

test('a control with no explanation of its own says only what is true now', () => {
  const el = { dataset: {} };
  helpNow(el, 'Now: c476.');
  assert.equal(el.dataset.help, 'Now: c476.');
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok - ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`not ok - ${name}\n${error.stack}`);
  }
}
process.exit(failed ? 1 : 0);
