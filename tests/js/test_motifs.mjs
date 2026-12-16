// Motifs' pure parts (static/js/motifs.js, 2.115.0): the settings, the bodies, the
// lines the card writes, the motif pictures and which rows it shows. Run with
//
//     node tests/js/test_motifs.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const M = await import(pathToFileURL(path.join(jsDir, 'motifs.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(k, String(v)); },
    data,
  };
}

const row = (Motif, Name, Pattern, Observed, extra = {}) => ({
  Motif, Name, Pattern, Observed, NullMean: null, NullSD: null, Ratio: null, Z: null, PHigh: null, PLow: null,
  P: null, PHolm: null, ...extra,
});

const REPORT = {
  source: 'RC1', group_by: 'class', threshold: 1, null: 'swap', samples: 0, samples_asked: 1000, seed: 0,
  min_linked: 0.5, ready: false, compared: false,
  why: ['c476 has 38% of its synapses linked (142 of 374); the comparison needs 50%'],
  columns: { cells: ['CellID', 'Label', 'Group'] },
  cells: [
    { CellID: 476, Label: 'GAC Aii', Group: 'AC', Synapses: 374, SynapsesLinked: 142, Linked: 142 / 374 },
    { CellID: 518, Label: 'RodBC', Group: 'BC', Synapses: 0, SynapsesLinked: 0, Linked: null },
    { CellID: 514, Label: 'GAC Aii', Group: 'AC', Synapses: 516, SynapsesLinked: 513, Linked: 513 / 516 },
  ],
  motifs: [
    row('connections', 'Connections', 'a→b', 14),
    row('reciprocal', 'Reciprocal pairs', 'a→b, b→a', 2),
    row('one-way', 'One-way pairs', 'a→b, not b→a', 10),
    row('003', 'Unconnected', '', 31),
    row('012', 'One connection', 'a→b', 0),
    row('030T', 'Feed-forward', 'a→b, b→c, a→c', 1),
    row('300', 'All three pairs reciprocal', 'a→b, b→a, a→c, c→a, b→c, c→b', 0),
  ],
  feed_forward: [{ Triad: '030T' }, { Triad: '120D' }],
  reciprocal: [{ CellA: 476, CellB: 518 }, { CellA: 476, CellB: 9 }, { CellA: 514, CellB: 518 }],
  connections: [{ PreID: 518, PostID: 476 }],
};

test('settings: the defaults, a saved choice, and anything else refused', () => {
  const storage = memoryStorage();
  assert.deepEqual(M.readMotifSettings(storage), M.DEFAULT_SETTINGS);
  assert.deepEqual(M.readMotifSettings(null), M.DEFAULT_SETTINGS);
  M.writeMotifSettings(storage, { groupBy: 'label', threshold: 3, null: 'pairs', samples: 5000, minLinked: 80 });
  assert.deepEqual(M.readMotifSettings(storage),
    { groupBy: 'label', threshold: 3, null: 'pairs', samples: 5000, minLinked: 80 });
  storage.setItem(M.SETTINGS_KEY, JSON.stringify({ groupBy: 'type', threshold: 0, null: 'erdos', samples: 7,
    minLinked: 120 }));
  assert.deepEqual(M.readMotifSettings(storage), M.DEFAULT_SETTINGS);
  storage.setItem(M.SETTINGS_KEY, '[1, 2]');
  assert.deepEqual(M.readMotifSettings(storage), M.DEFAULT_SETTINGS);
  storage.setItem(M.SETTINGS_KEY, 'not json');
  assert.deepEqual(M.readMotifSettings(storage), M.DEFAULT_SETTINGS);
  assert.equal(M.writeMotifSettings({ setItem: () => { throw new Error('full'); } }, M.DEFAULT_SETTINGS), false);
});

test('bodies: the first request, and the tables again from the rows the page holds', () => {
  const settings = { groupBy: 'label', threshold: 2, null: 'pairs', samples: 200, minLinked: 75 };
  assert.deepEqual(M.motifsBody(settings, { AII: 'AC' }), {
    group_by: 'label', label_map: { AII: 'AC' }, threshold: 2, null: 'pairs', samples: 200, min_linked: 0.75,
    force: false,
  });
  const body = M.tablesBody(REPORT, settings, true);
  assert.equal(body.source, 'RC1');
  assert.equal(body.group_by, 'class', 'the grouping the rows were made with, not the new one');
  assert.equal(body.cells, REPORT.cells);
  assert.equal(body.connections, REPORT.connections);
  assert.equal(body.min_linked, 0.75);
  assert.equal(body.force, true);
});

test('summary: counts among the loaded cells, and the threshold when above one', () => {
  assert.equal(M.summaryText(REPORT, 'RC1'), '3 loaded cells of RC1: 14 connections among them, 2 reciprocal '
    + 'pairs, 1 feed-forward triad; 3 reciprocal pairs with any partner.');
  assert.match(M.summaryText({ ...REPORT, threshold: 3 }, 'RC1'), /14 connections of 3 synapses or more among/);
});

test('readiness: held with why, forced, compared, and nothing to compare', () => {
  const held = M.readinessText(REPORT);
  assert.equal(held.kind, 'held');
  assert.match(held.text, /^Not compared with random networks: c476 has 38%/);
  const forced = M.readinessText({ ...REPORT, compared: true, samples: 1000 });
  assert.equal(forced.kind, 'forced');
  assert.match(forced.text, /1,000 random networks \(same connections per cell\), though the loaded set/);
  const ok = M.readinessText({ ...REPORT, ready: true, compared: true, why: [], samples: 400, null: 'pairs' });
  assert.equal(ok.kind, 'compared');
  assert.equal(ok.text, 'Compared with 400 random networks (same rate per group pair), fewer than the 1,000 '
    + 'asked so the triads counted stay within bounds.');
  const none = M.readinessText({ ...REPORT, cells: REPORT.cells.slice(0, 1), why: ['one cell'] });
  assert.equal(none.kind, 'none');
  const empty = { ...REPORT, why: [], motifs: [row('connections', 'Connections', 'a→b', 0)] };
  assert.equal(M.readinessText(empty).kind, 'none');
});

test('patterns: the connections read from the text, a "not" left out', () => {
  assert.deepEqual(M.patternEdges('a→b, b→c, a→c'), [['a', 'b'], ['b', 'c'], ['a', 'c']]);
  assert.deepEqual(M.patternEdges('a→b, not b→a'), [['a', 'b']]);
  assert.deepEqual(M.patternEdges(''), []);
  assert.deepEqual(M.patternEdges(null), []);
  assert.deepEqual(M.patternEdges('a→x, <script>'), []);
});

test('pictures: a dot per cell and a line and head per connection, nothing else', () => {
  const ff = M.motifSvg('a→b, b→c, a→c');
  assert.equal((ff.match(/<circle/g) || []).length, 3);
  assert.equal((ff.match(/<line/g) || []).length, 3);
  assert.equal((ff.match(/<polygon/g) || []).length, 3);
  const dyad = M.motifSvg('a→b, b→a', { triad: false });
  assert.equal((dyad.match(/<circle/g) || []).length, 2);
  assert.equal((dyad.match(/<line/g) || []).length, 2);
  // A reciprocal pair's arrows are drawn apart, not over each other.
  const ys = [...dyad.matchAll(/<line x1="[\d.]+" y1="([\d.]+)"/g)].map((m) => m[1]);
  assert.notEqual(ys[0], ys[1]);
  assert.equal((M.motifSvg('').match(/<line/g) || []).length, 0);
  assert.doesNotMatch(M.motifSvg('a→b, "><script>'), /script/);
  assert.doesNotMatch(ff, /id=/, 'no id, so many pictures on a page do not collide');
});

test('rows: the dyads, 003, and the triads that occur or that the random networks make', () => {
  const shown = M.shownMotifs({ ...REPORT, motifs: [...REPORT.motifs.slice(0, 6),
    row('300', 'All three', 'a→b', 0, { NullMean: 0.2 }), row('210', 'Two and one', 'a→b', 0, { NullMean: 0.01 })] });
  assert.deepEqual(shown.map((m) => m.Motif), ['connections', 'reciprocal', 'one-way', '003', '030T', '300']);
});

test('numbers: p values, stands out after Holm, the hover, linked and partners', () => {
  assert.equal(M.pText(null), '—');
  assert.equal(M.pText(0.0004), '< 0.001');
  assert.equal(M.pText(0.012345), '0.012');
  assert.equal(M.pText(1), '1');
  assert.equal(M.standsOut({ PHolm: 0.01 }), true);
  assert.equal(M.standsOut({ PHolm: 0.2 }), false);
  assert.equal(M.standsOut({ PHolm: null }), false);
  assert.equal(M.motifHover(REPORT.motifs[1]), 'Reciprocal pairs: 2 among the loaded cells (not compared)');
  assert.equal(M.motifHover({ ...REPORT.motifs[1], NullMean: 1.5, NullSD: 0.5, Ratio: 4 / 3, PHigh: 0.3, PLow: 0.9 }),
    'Reciprocal pairs: 2 among the loaded cells; 1.50 ± 0.50 in the random networks, 1.33 times as many. '
    + 'More often in 0.3 of them, fewer in 0.9.');
  assert.equal(M.linkedText(REPORT.cells[0]), '142 of 374 (38 %)');
  assert.equal(M.linkedText(REPORT.cells[1]), '—');
  assert.equal(M.partnerCountsText({ Synapses: 41, Unlinked: 6, OnePartner: 16, TwoPartners: 19, ThreePartners: 0,
    FourOrMore: 0 }), '16 with one partner, 19 with two');
  assert.equal(M.partnerCountsText({ Synapses: 3, Unlinked: 3 }), 'none linked');
});

test('all alike: drawn, and no motif varies across the random networks', () => {
  assert.equal(M.allAlike(REPORT), false, 'not drawn');
  const drawn = { ...REPORT, compared: true, motifs: REPORT.motifs.map((m) => ({ ...m, NullMean: m.Observed, NullSD: 0 })) };
  assert.equal(M.allAlike(drawn), true);
  drawn.motifs[4] = { ...drawn.motifs[4], NullSD: 0.4 };
  assert.equal(M.allAlike(drawn), false);
});

test('csv: the volume first, as coupling writes it', () => {
  const csv = M.tableCsv(REPORT, 'cells');
  assert.equal(csv.split('\n')[0], 'Volume,CellID,Label,Group');
  assert.equal(csv.split('\n')[1], 'RC1,476,GAC Aii,AC');
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error.stack}`);
  }
}
if (failed) process.exit(1);
