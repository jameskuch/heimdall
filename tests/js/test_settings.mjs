// The Settings tab's rules (static/js/settings.js): what the browser holds and
// what a reset removes, which build the page is, the server card's rows, where a
// restart stands, and the Volumes card's rows.  Run it with
//
//     node tests/js/test_settings.mjs
//
// It prints one line per case and exits non-zero if any failed.  Dependency free.

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const load = (name) => import(pathToFileURL(path.join(jsDir, name)).href);
const {
  STORAGE_GROUPS, groupOf, inventory, resetGroups, pageAssets, buildCheck,
  formatBytes, formatDuration, restartPhase, serverRows, RESTART_WAIT_S,
  RATIO_KEY, RATIO_LIMITS, parseRatio, formatRatio, correctionLogView,
  savedRatio, pullTitle, cellPullsView, PULLS_HELP,
  OUTLINE_RULE, OUTLINE_CAUSES, OUTLINE_IDS_SHOWN, outlineTitle, outlineRuleText, outlinesHelp,
  EXPERT_RENDER_KEY, EXPERT_RENDER_HELP, expertRender, setExpertRender, FAILURE_CHOICES,
  RESTORE_KEY, RESTORE_HELP, restoreDefaults, setRestoreDefaults, restoreRenderChoice, restoreWords,
  localStamp, firstClause, logLines, logText, logCsv, logSummary,
  machineText, activeBuildLines, serverSummary, sparkPoints,
  STALE_RELOAD_KEY, fromBrowserCache, staleStart,
  IPL_METHOD_KEY, IPL_METHOD_CHOICES, IPL_METHOD_DEFAULT, IPL_METHOD_HELP, iplMethod, setIplMethod,
  VOLUME_COLUMNS, volumeRows, organizationCell, damagedCell, iplCell, VOLUME_EDITS, settingText, settingLabel, changedTitle, historyRows,
  RETINA_QUADRANTS, RETINA_HINTS, retinaText, retinaValue, retinaCell,
  NO_FIT_NOW, RATIO_HELP, SCOPES, whoText, agoText, clockText, activityPeople, activityBuilds, activityRequests,
  agentText, activityVisitors,
  activitySummary, dayRange, dayLabel, historyDays, historyText, dateTimeText, pollPlan,
  SPEED_KEYS, speedFromPanel, speedWords, speedRows, speedHistoryRows,
} = await load('settings.js');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

/** A Storage the way the browser's behaves, over a Map. */
class FakeStorage {
  constructor(entries = {}) { this.map = new Map(Object.entries(entries)); }
  get length() { return this.map.size; }
  key(i) { return [...this.map.keys()][i] ?? null; }
  getItem(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setItem(k, v) { this.map.set(k, String(v)); }
  removeItem(k) { this.map.delete(k); }
}

class BlockedStorage {
  get length() { throw new Error('SecurityError'); }
  key() { throw new Error('SecurityError'); }
  getItem() { throw new Error('SecurityError'); }
  removeItem() { throw new Error('SecurityError'); }
}

const browser = () => ({
  local: new FakeStorage({
    'sbfsem.session.v1': '{"schema":1}',
    'sbfsem.session.v1.tab.k1-abc': '{"schema":1,"neurons":[]}',
    'sbfsem:technique-defaults': '{}',
    'sbfsem:swatches': '["#ff0000"]',
    'someone.else': 'x',
  }),
  session: new FakeStorage({ 'sbfsem.tab': 'k1-abc', 'sbfsem.vikingChoice': 'viking' }),
});

test('every key is put in its group, a tab slot by its prefix, an unknown one under Other', () => {
  assert.equal(groupOf('sbfsem.session.v1.tab.zz-9').id, 'session');
  assert.equal(groupOf('sbfsem.session.v1').id, 'session');
  assert.equal(groupOf('sbfsem:sidebar-width').id, 'layout');
  assert.equal(groupOf('sbfsem.vikingClients').id, 'viking');
  assert.equal(groupOf('mystery').id, 'other');
  const ids = STORAGE_GROUPS.map((g) => g.id);
  assert.equal(new Set(ids).size, ids.length, 'group ids are unique');
});

test('the inventory groups both stores, sizes them as the browser counts, in the list order', () => {
  const rows = inventory(browser());
  assert.deepEqual(rows.map((r) => r.id), ['session', 'render', 'swatches', 'viking', 'tab', 'other']);
  const session = rows.find((r) => r.id === 'session');
  assert.equal(session.items.length, 2);
  const key = 'sbfsem.session.v1';
  assert.equal(session.items.find((i) => i.key === key).bytes, 2 * (key.length + '{"schema":1}'.length));
  assert.equal(rows.find((r) => r.id === 'tab').keep, true);
  assert.deepEqual(rows.find((r) => r.id === 'viking').items.map((i) => i.area), ['session']);
});

test('blocked or absent storage lists nothing and throws nothing', () => {
  assert.deepEqual(inventory({ local: new BlockedStorage(), session: null }), []);
  assert.deepEqual(inventory(), []);
});

test('a reset removes the chosen groups from their own store and never a kept one', () => {
  const stores = browser();
  const rows = inventory(stores);
  const removed = resetGroups(rows, new Set(['session', 'tab', 'other']), stores);
  assert.equal(removed, 3, 'two session items and the unknown one; the tab id is kept');
  assert.equal(stores.local.getItem('sbfsem.session.v1'), null);
  assert.equal(stores.local.getItem('sbfsem.session.v1.tab.k1-abc'), null);
  assert.equal(stores.local.getItem('someone.else'), null);
  assert.equal(stores.session.getItem('sbfsem.tab'), 'k1-abc');
  assert.equal(stores.local.getItem('sbfsem:swatches'), '["#ff0000"]', 'what was not ticked stays');
});

test('the page knows its build from its own module address', () => {
  assert.equal(pageAssets('https://sbfsem-tools.com/static/js/app.js?v=2.7.1-7d6b91d78be2'), '2.7.1-7d6b91d78be2');
  assert.equal(pageAssets('http://127.0.0.1:8765/static/js/app.js'), '');
  assert.equal(pageAssets('not a url'), '');
});

test('the build check says same, differs (what to do) or unknown', () => {
  const server = { version: '2.7.1', assets: '2.7.1-7d6b91d78be2', instance: 'a' };
  assert.equal(buildCheck('2.7.1-7d6b91d78be2', server).state, 'same');
  const stale = buildCheck('2.7.0-0000aaaa', server);
  assert.equal(stale.state, 'differs');
  assert.match(stale.text, /2\.7\.0-0000aaaa.*2\.7\.1-7d6b91d78be2/);
  assert.match(stale.text, /clear cached files/);
  assert.equal(buildCheck('x', null).state, 'unknown');
  assert.equal(buildCheck('', server).state, 'unknown');
});

test('a page shown from the browser\'s copy, of a build the server no longer serves, reloads once', () => {
  // 2026-10-22: a restored tab ran 2.27's code the day after 2.28.0 shipped, and never offered a reload.
  const server = { version: '2.30.0', assets: '2.30.0-e7fabe41297f', instance: 'b' };
  const old = '2.27.0-1234abcd5678';
  assert.equal(staleStart({ page: old, server, fromCache: true }), 'reload');
  assert.equal(staleStart({ page: old, server, fromCache: true, tried: '2.29.0-71214eb7b968' }), 'reload',
    'reloaded for an earlier build: this one is new');
  assert.equal(staleStart({ page: old, server, fromCache: true, tried: server.assets }), 'banner',
    'the reload came back old too: say so, never reload again');
  assert.equal(staleStart({ page: old, server, fromCache: false }), null,
    'a page the server just sent (a dev server whose files changed, a deploy installing)');
  assert.equal(staleStart({ page: server.assets, server, fromCache: true }), null);
  assert.equal(staleStart({ page: '', server, fromCache: true }), null);
  assert.equal(staleStart({ page: old, server: null, fromCache: true }), null);
  assert.equal(fromBrowserCache({ type: 'navigate', transferSize: 0 }), true, 'a restored tab: no bytes came');
  assert.equal(fromBrowserCache({ type: 'back_forward', transferSize: 812 }), true);
  assert.equal(fromBrowserCache({ type: 'navigate', transferSize: 31544 }), false);
  assert.equal(fromBrowserCache({ type: 'reload', transferSize: 31544 }), false);
  assert.equal(fromBrowserCache(undefined), false);
  assert.equal(STALE_RELOAD_KEY, 'sbfsem:stale-reload');
});

test('sizes and durations read in the units people use', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 kB');
  assert.equal(formatBytes(4.7 * 1024 ** 3), '4.7 GB');
  assert.equal(formatBytes(65536 * 1024 ** 2), '64.0 GB');
  assert.equal(formatBytes(null), '—');
  assert.equal(formatDuration(42), '42 s');
  assert.equal(formatDuration(3 * 3600 + 120), '3 h 2 min');
  assert.equal(formatDuration(2 * 86400 + 5 * 3600), '2 d 5 h');
  assert.equal(formatDuration(undefined), '—');
});

test('a restart is back only on a new instance, and gives up after its wait', () => {
  assert.equal(restartPhase('old', { instance: 'old' }, 1), 'stopping');
  assert.equal(restartPhase('old', null, 4), 'down');
  assert.equal(restartPhase('old', { instance: 'new' }, 9), 'back');
  assert.equal(restartPhase('old', null, RESTART_WAIT_S), 'timeout');
  assert.equal(restartPhase('old', { instance: 'new' }, RESTART_WAIT_S + 5), 'back', 'back wins over late');
});

test('the server card reads the status the server sends', () => {
  const rows = new Map(serverRows({
    version: '2.7.2', assets: '2.7.2-abc', instance: 'i1', uptime_s: 7260, pid: 42, supervised: true,
    service_memory_bytes: 1553 * 1024 ** 2,
    memory: { neurons_loaded: 342, copies_held: 350, annotations_held: 1234567, meshes_cached: 12,
      mesh_cache_limit: 12, mesh_bytes: 300 * 1024 ** 2, mesh_cache_limit_bytes: 1024 ** 3 },
    disk_cache: { files: 4012, bytes: 21 * 1024 ** 3, budget_bytes: 64 * 1024 ** 3 },
    answers_cache: { files: 22622, bytes: 3.2 * 1024 ** 3, budget_bytes: 4 * 1024 ** 3 },
    pool: { build_processes: 4, pool_running: true, pool_recycles: 1 },
    builds: { running: 1, queued: 2, gate_waits: 3, gate_wait_max_s: 30.2 },
  }));
  assert.match(rows.get('Instance'), /up 2 h 1 min · pid 42 · run by systemd/);
  assert.match(rows.get('Memory'), /1\.5 GB for the service and its build processes/);
  assert.match(rows.get('Cells'), /342 loaded · 350 copies · 1,234,567 annotations/);
  assert.match(rows.get('Surfaces on disk'), /4,012 files · 21\.0 GB of 64\.0 GB/);
  assert.match(rows.get('Surfaces in memory'), /12 of 12 · 300 MB of 1\.0 GB/);
  assert.match(rows.get('Viking answers on disk'), /22,622 files · 3\.2 GB of 4\.0 GB/);
  assert.match(rows.get('Build processes'), /4 · running · replaced 1 time for memory/);
  assert.match(rows.get('Builds'), /1 running · 2 queued · 3 waits for memory \(longest 30\.2 s\)/);
  const local = new Map(serverRows({ version: 'v', assets: 'a', instance: 'i', uptime_s: 5, pid: 1,
    supervised: false, service_memory_bytes: null, memory: { process_rss_bytes: 1024 ** 3 },
    disk_cache: null, pool: { build_processes: 0 }, builds: null }));
  assert.match(local.get('Memory'), /1\.0 GB for this process/);
  assert.equal(local.get('Surfaces on disk'), 'no disk cache');
  assert.equal(local.get('Viking answers on disk'), 'no disk cache', 'an older server sends none');
  assert.doesNotMatch(local.get('Surfaces in memory'), / of .* of /, 'an older server sends no byte limit');
  const open = new Map(serverRows({ version: 'v', assets: 'a', instance: 'i', uptime_s: 5, pid: 1,
    memory: {}, answers_cache: { files: 3, bytes: 2048, budget_bytes: null } }));
  assert.match(open.get('Viking answers on disk'), /3 files · 2\.0 kB · no limit/);
  assert.match(local.get('Build processes'), /none: builds run in the server process/);
  assert.match(local.get('Instance'), /not run by systemd/);
  assert.equal(local.get('Machine'), '—', 'an older server says nothing of its machine');
  assert.equal(local.get('Started'), '—');
});

test('the server card says the machine, the builds by name and a short summary', () => {
  assert.equal(machineText({ cpus: 4, load: [0.31, 0.4, 0.525], memory_total_mb: 15622, memory_free_mb: 12034 }),
    '4 cores · load 0.31 / 0.40 / 0.53 · 12,034 of 15,622 MB free');
  assert.equal(machineText({ cpus: 1, load: null, memory_total_mb: null, memory_free_mb: null }), '1 core');
  assert.equal(machineText(null), '—');
  const lines = activeBuildLines({ active: [
    { kind: 'mesh', label: 'c1178 NeitzInferiorMonkey voxel2', status: 'running', stage: 'decimating', seconds: 41, weight_mb: 900 },
    { kind: 'deviation', label: 'c943 RC1', status: 'queued', waiting: 'memory', seconds: 3, weight_mb: 400 },
  ] });
  assert.deepEqual(lines.map((l) => l.text), [
    'c1178 NeitzInferiorMonkey voxel2 · running 41 s: decimating',
    'c943 RC1 (deviation) · waiting 3 s for memory',
  ]);
  assert.equal(lines[0].title, 'About 900 MB at its peak');
  assert.deepEqual(activeBuildLines({}), []);
  assert.deepEqual(activeBuildLines(undefined), []);
  assert.equal(serverSummary({ version: '2.86.0', uptime_s: 7260, service_memory_bytes: 1553 * 1024 ** 2,
    builds: { running: 1, queued: 0 } }), '2.86.0 · up 2 h 1 min · 1.5 GB · 1 building, 0 waiting');
  assert.equal(serverSummary(null), '');
  // The memory line: from the least at the bottom to the most at the top, left to right.
  assert.equal(sparkPoints([1, 3, 2], 100, 20), '0.0,19.0 50.0,1.0 100.0,10.0');
  assert.equal(sparkPoints([5], 100, 20), '', 'one answer draws no line');
  assert.equal(sparkPoints([4, 4], 10, 10), '0.0,9.0 10.0,9.0', 'a flat line sits at the bottom');
});

// -- the Correction log ------------------------------------------------------

test('the ratio box takes a number within the limits, and refuses what is not one', () => {
  assert.equal(parseRatio('4'), 4);
  assert.equal(parseRatio(' 2.5 '), 2.5);
  assert.equal(parseRatio('6×'), 6);
  assert.equal(parseRatio('0.2'), RATIO_LIMITS.min);
  assert.equal(parseRatio('500'), RATIO_LIMITS.max);
  assert.equal(parseRatio('3', { min: 1, max: 2 }), 2);
  for (const bad of ['', '  ', 'four', null, undefined, 'NaN']) assert.equal(parseRatio(bad), null, String(bad));
  assert.equal(RATIO_LIMITS.fallback, 4);
  assert.equal(groupOf(RATIO_KEY).id, 'correction-log', 'the saved ratio has a group');
});

test('a cell its settings cannot build is built with settings that work unless this browser keeps "leave it"', () => {
  const store = new FakeStorage();
  assert.equal(expertRender(store), false);
  assert.equal(expertRender(null), false);
  assert.equal(expertRender(new BlockedStorage()), false);
  assert.equal(setExpertRender(store, true), true);
  assert.equal(store.getItem(EXPERT_RENDER_KEY), '1');
  assert.equal(expertRender(store), true);
  assert.equal(setExpertRender(store, false), true);
  assert.equal(store.getItem(EXPERT_RENDER_KEY), null, 'off is no entry at all');
  assert.equal(setExpertRender(new BlockedStorage(), true), false);
  assert.equal(groupOf(EXPERT_RENDER_KEY).id, 'render-prefs');
  // The choice is named for what it does, the default first (2.86.0: the render options
  // have an Expert level of their own); the hover says both.
  assert.deepEqual(FAILURE_CHOICES.map(([v]) => v), ['fallback', 'mark']);
  assert.match(FAILURE_CHOICES[0][1], /\(default\)$/);
  assert.match(EXPERT_RENDER_HELP, /Build it with settings that work \(the default\)/);
  assert.match(EXPERT_RENDER_HELP, /Leave it unbuilt and mark its settings: the settings are built exactly as set/);
});

test('a restore builds as saved unless this browser keeps default renders, and never a file or the page\'s own reload', () => {
  const store = new FakeStorage();
  assert.equal(restoreDefaults(store), 'off');
  assert.equal(restoreDefaults(null), 'off');
  assert.equal(restoreDefaults(new BlockedStorage()), 'off');
  assert.equal(restoreDefaults(new FakeStorage({ [RESTORE_KEY]: 'everything' })), 'off', 'an unknown value is off');
  assert.equal(setRestoreDefaults(store, 'own'), true);
  assert.equal(restoreDefaults(store), 'own');
  assert.equal(setRestoreDefaults(store, 'all'), true);
  assert.equal(restoreDefaults(store), 'all');
  assert.equal(setRestoreDefaults(store, 'off'), true);
  assert.equal(store.getItem(RESTORE_KEY), null, 'off is no entry at all');
  assert.equal(setRestoreDefaults(new BlockedStorage(), 'own'), false);
  assert.equal(groupOf(RESTORE_KEY).id, 'render-prefs');
  // A person's Restore: as saved, as a new load of each cell starts, or the defaults for all.
  assert.equal(restoreRenderChoice('off'), 'saved');
  assert.equal(restoreRenderChoice('own'), 'start');
  assert.equal(restoreRenderChoice('all'), 'defaults');
  // A workspace or file opened, and the reload after a deploy or a reset, come back as saved.
  for (const mode of ['own', 'all']) {
    assert.equal(restoreRenderChoice(mode, { workspace: true }), 'saved');
    assert.equal(restoreRenderChoice(mode, { automatic: true }), 'saved');
  }
  assert.match(RESTORE_HELP, /Remember/);
  assert.match(RESTORE_HELP, /Render compare file/);
  assert.match(RESTORE_HELP, /saved with the defaults from then on/);
  assert.equal(restoreWords('all'), 'restores with defaults for every cell');
  assert.equal(restoreWords('nonsense'), 'restores as saved');
});

test('IPL depth is measured along the normals unless this browser keeps the column', () => {
  // The schema's choices and the app's default (render_schema.py ipl_method, 2026-10-22).
  assert.deepEqual(IPL_METHOD_CHOICES.map(([value]) => value), ['normal', 'column']);
  assert.equal(IPL_METHOD_DEFAULT, 'normal');
  const store = new FakeStorage();
  assert.equal(iplMethod(store), 'normal');
  assert.equal(iplMethod(null), 'normal');
  assert.equal(iplMethod(new BlockedStorage()), 'normal');
  assert.equal(setIplMethod(store, 'column'), true);
  assert.equal(store.getItem(IPL_METHOD_KEY), 'column');
  assert.equal(iplMethod(store), 'column');
  assert.equal(setIplMethod(store, 'normal'), true);
  assert.equal(store.getItem(IPL_METHOD_KEY), null, 'the default is no entry at all');
  // A value an older or newer page left is read as the default, never sent on.
  assert.equal(iplMethod(new FakeStorage({ [IPL_METHOD_KEY]: 'vertical' })), 'normal');
  assert.equal(setIplMethod(new BlockedStorage(), 'column'), false);
  assert.equal(groupOf(IPL_METHOD_KEY).id, 'ipl-method');
  assert.match(IPL_METHOD_HELP, /Along the layers’ normals \(the default\)/);
  assert.match(IPL_METHOD_HELP, /Straight along Z \(MATLAB’s column\)/);
});

test('a ratio is written as the log shows it', () => {
  assert.equal(formatRatio(13.42), '13×');
  assert.equal(formatRatio(4.35), '4.3×');
  assert.equal(formatRatio(4), '4×');
  assert.equal(formatRatio(null), '∞');
});

const LOG = {
  ratio: 4, default_ratio: 4, min_ratio: 1, max_ratio: 50, ratio_sent_to_viking: false,
  cells: [
    { source: 'NeitzInferiorMonkey', neuron_id: 1178, copy_tag: 'curvefit.1', mode: 'curvefit', checked: true,
      note: '', service_version: '1.2.0', stos_group: 'Grid16', n_annotations: 2436, n_moved: 2179,
      n_next_to_wider: 12, pulls: [
        { location_id: 1328721, z: 1160, r_um: 0.737, dx_um: -10.6, dy_um: 0.5, move_um: 10.645,
          neighbor_id: 1557441, neighbor_r_um: 9.887, ratio: 13.42, distance_um: 21.5, frac: 0.495, cos: 1.0,
          moved_with: [1328723] },
      ] },
    { source: 'RC1', neuron_id: 476, copy_tag: 'all.1', mode: 'all', checked: true, note: '',
      service_version: null, n_annotations: 10, n_moved: 9, n_next_to_wider: 1, pulls: [] },
    { source: 'RC1', neuron_id: 943, copy_tag: 'neighbor.1', mode: 'neighbor', checked: false,
      note: 'Not checked: this mode has no curve fit', n_annotations: 0, n_moved: 0, n_next_to_wider: 0, pulls: [] },
  ],
};

test('the log view names each cell with its volume and mode, and keeps the unchecked apart', () => {
  const view = correctionLogView(LOG, { volumeName: (s) => ({ NeitzInferiorMonkey: 'Inferior Monkey' })[s] || s });
  assert.equal(view.ratio, 4);
  assert.equal(view.checked.length, 2);
  const [c1178, c476] = view.checked;
  assert.deepEqual([c1178.volume, c1178.cellId, c1178.mode, c1178.service, c1178.copy],
    ['Inferior Monkey', 1178, 'Curve fit (retired)', '1.2.0', 'curvefit.1']);
  assert.match(c1178.summary, /^1 of the 12 moved annotations next to one 4× as wide or wider was pulled toward it$/);
  const [row] = c1178.rows;
  assert.deepEqual([row.locationId, row.z, row.r, row.move, row.neighborId, row.neighborR, row.ratio, row.frac],
    [1328721, '1160', '0.74', '10.64', 1557441, '9.89', '13×', '0.49']);
  assert.deepEqual(row.movedWith, [1328723]);
  assert.match(row.title, /0\.49 of the way there/);
  assert.equal(c476.mode, 'Field + fit (retired)');
  assert.equal(c476.service, '');
  assert.equal(c476.rows.length, 0);
  assert.match(c476.summary, /^None pulled: 1 moved annotation next to one 4× as wide or wider/);
  assert.deepEqual(view.unchecked.map((c) => [c.cellId, c.mode, c.note]),
    [[943, 'Residual field', 'Not checked: this mode has no curve fit']]);
});

test('the log is a line per copy of a cell, oldest first, with its time', () => {
  const stamped = { ...LOG, cells: [
    { ...LOG.cells[0], checked_utc: '2026-12-15T14:03:21Z' },
    { ...LOG.cells[1], checked_utc: '2026-12-15T09:00:00Z' },
    { ...LOG.cells[2], checked_utc: null,
      note: 'Not checked: this mode has no curve fit; the field alone pulls nothing this way' },
  ] };
  const view = correctionLogView(stamped);
  const lines = logLines(view);
  assert.deepEqual(lines.map((l) => [l.cellId, l.at, l.checked]),
    [[943, null, false], [476, '2026-12-15T09:00:00Z', true], [1178, '2026-12-15T14:03:21Z', true]],
    'a copy with no time first (corrected before times were kept), then by time');
  assert.equal(lines[2].result, '1 pull toward a wider annotation, 0 outlines moved off');
  assert.equal(lines[0].result, 'Not checked: this mode has no curve fit', 'the line says the note\'s first clause');
  assert.match(lines[0].title, /the field alone pulls nothing/, 'its hover the whole note');
  assert.equal(firstClause('a; b; c'), 'a');
  assert.equal(firstClause(''), '');
  // Local time on the page (the test runs in whatever zone the machine has).
  const d = new Date('2026-12-15T14:03:21Z');
  const two = (n) => String(n).padStart(2, '0');
  assert.equal(localStamp('2026-12-15T14:03:21Z'),
    `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`);
  assert.equal(localStamp(null), '—');
  assert.equal(localStamp('not a time'), '—');
  assert.match(logSummary(view), /^3 cells · 2 checked · latest /);
  assert.equal(logSummary(correctionLogView({ ratio: 4, cells: [] })), 'no cell loaded on this server');
});

test('the log saves as text with its times in UTC and every pull, and as a .csv a row per copy', () => {
  const stamped = { ...LOG, cells: [
    { ...LOG.cells[0], checked_utc: '2026-12-15T14:03:21Z' },
    { ...LOG.cells[2], checked_utc: '2026-12-15T09:00:00Z', note: 'Not checked: no fit, "none"' },
  ] };
  const view = correctionLogView(stamped);
  const text = logText(view, { now: new Date('2026-12-15T15:00:00.123Z'), where: 'sbfsem-tools.com', server: '2.86.0' });
  const lines = text.split('\n');
  assert.equal(lines[0], 'SBFSEM-pytools correction log');
  assert.match(lines[1], /\(2026-12-15T15:00:00Z\) from sbfsem-tools\.com, server 2\.86\.0$/);
  assert.match(lines[2], /at least 4× as wide$/);
  const head = lines.findIndex((l) => l.startsWith('Time (UTC)'));
  assert.ok(head > 0);
  assert.match(lines[head + 1], /^2026-12-15T09:00:00Z {2}RC1 +c943 +neighbor\.1 +Residual field +Not checked: no fit, "none"$/);
  assert.match(lines[head + 2], /^2026-12-15T14:03:21Z {2}NeitzInferiorMonkey +c1178 /);
  assert.ok(text.includes('  1328721 on Z 1160: r 0.74 µm, moved 10.64 µm toward 1557441 (r 9.89 µm, 13×), 0.49 of the way, with 1328723'));
  assert.ok(text.endsWith('\n'));
  const csv = logCsv(view).trim().split('\n');
  assert.equal(csv[0], 'time_utc,volume,source,cell,copy,correction,service,checked,pulls,outlines_moved_off,result');
  assert.equal(csv[1], '2026-12-15T09:00:00Z,RC1,RC1,943,neighbor.1,Residual field,,no,0,0,"Not checked: no fit, ""none"""');
  assert.match(csv[2], /^2026-12-15T14:03:21Z,NeitzInferiorMonkey,NeitzInferiorMonkey,1178,curvefit\.1,Curve fit \(retired\),1\.2\.0,yes,1,0,/);
});

test('an empty or missing log is drawn as nothing to show', () => {
  assert.deepEqual(correctionLogView({ ratio: 6, cells: [] }), { ratio: 6, checked: [], unchecked: [] });
  assert.deepEqual(correctionLogView(null), { ratio: 4, checked: [], unchecked: [] });
});

test('the saved ratio is the box value, or the default when there is none, it is not a number or the store refuses', () => {
  assert.equal(savedRatio(new FakeStorage({ [RATIO_KEY]: '6' })), 6);
  assert.equal(savedRatio(new FakeStorage({ [RATIO_KEY]: '500' })), RATIO_LIMITS.max);
  assert.equal(savedRatio(new FakeStorage({ [RATIO_KEY]: 'four' })), 4);
  assert.equal(savedRatio(new FakeStorage()), 4);
  assert.equal(savedRatio(null), 4);
  assert.equal(savedRatio({ getItem() { throw new Error('SecurityError'); } }), 4);
});

test('a pull in words names what moved with it', () => {
  const [pull] = LOG.cells[0].pulls;
  assert.equal(pullTitle(pull), 'Location 1328721 (r 0.74 µm, section 1160) moved 10.64 µm, cos 1.00 toward '
    + '1557441 (r 9.89 µm, 21.50 µm away): 0.49 of the way there; 1328723 moved with it');
  assert.equal(pullTitle({ ...pull, moved_with: [] }).endsWith('0.49 of the way there'), true);
});

test('a cell panel shows its pulls with a count, and nothing without a checked pull', () => {
  const answer = { ...LOG.cells[0], ratio: 4, ratio_sent_to_viking: false };
  const view = cellPullsView(answer);
  assert.equal(view.count, '1 pulled');
  assert.equal(view.line, 'Curve fit pulled 1 annotation toward one 4× as wide or wider:');
  assert.deepEqual(view.ids.map((i) => i.locationId), [1328721]);
  assert.equal(view.ids[0].title, pullTitle(answer.pulls[0]));
  const two = cellPullsView({ ...answer, ratio: 13.42, pulls: [answer.pulls[0], { ...answer.pulls[0], location_id: 7 }] });
  assert.equal(two.line, 'Curve fit pulled 2 annotations toward one 13× as wide or wider:');
  assert.equal(two.count, '2 pulled');
  assert.equal(cellPullsView({ ...LOG.cells[1], ratio: 4 }), null, 'none pulled');
  assert.equal(cellPullsView({ ...LOG.cells[2], ratio: 4 }), null, 'not checked');
  assert.equal(cellPullsView({ ...answer, checked: false }), null, 'pulls of an unchecked copy are not shown');
  assert.equal(cellPullsView(null), null);
  assert.match(PULLS_HELP, /halfway when its neighbors are a section either side/);
});

// InferiorMonkey c16137's 1337465 under Field + fit, 2026-10-22 (tests/fixtures/correction_outlines_c16137.json.gz).
const OUTLINE = {
  location_id: 1337465, z: 547, r_um: 4.729, dx_um: 0.387, dy_um: -0.43, move_um: 0.5786, n_linked: 2,
  overlap_traced: 0.975, overlap_moved: 0.9522, off_share: 0.2931, neighbor_id: 1337464, neighbor_z: 546,
  neighbor_r_um: 5.107, cos: 0.9987, step_um: 1.1623, overlap_neighbor: 0.9704, overlap_slid: 0.9001, cause: 'shape',
};

test('an outline moved off in words says how far off, toward what, and why', () => {
  assert.equal(outlineTitle(OUTLINE), 'Location 1337465 (r 4.73 µm, section 547) moved 0.58 µm off the 2 outlines '
    + 'linked to it: overlap 0.975 where Viking draws it, 0.952 moved, 0.29 of the way off; toward 1337464 (section 546), '
    + 'whose centroid sits 1.16 µm away though the two overlap 0.970 (0.900 slid by that step): a change of shape, not of place');
  assert.match(outlineTitle({ ...OUTLINE, cause: 'slide', overlap_slid: 0.99 }),
    /toward 1337464 \(section 546, 1\.16 µm away\), which it would overlap 0\.990 slid by that step \(0\.970 as drawn\)$/);
  assert.match(outlineTitle({ ...OUTLINE, cause: 'other', cos: 0.31, n_linked: 1 }),
    /off the outline linked to it: .*toward no linked outline’s centroid \(the nearest in direction, 1337464, is 1\.16 µm away at cos 0\.31\): carried along with the process$/);
  assert.deepEqual(Object.keys(OUTLINE_CAUSES), ['shape', 'slide', 'other']);
});

test('the log lists a cell’s outlines moved off apart from its pulls, with a summary', () => {
  const cell = { ...LOG.cells[0], n_outlines: 180, n_outlines_moved: 50, outline_moves: [OUTLINE] };
  const view = correctionLogView({ ...LOG, cells: [cell, LOG.cells[1]] });
  const [c1178, c476] = view.checked;
  assert.equal(c1178.rows.length, 1, 'the pulls are as before');
  const [row] = c1178.outlines.rows;
  assert.deepEqual([row.locationId, row.z, row.r, row.move, row.overlap, row.off, row.neighborId, row.step, row.cause],
    [1337465, '547', '4.73', '0.58', '0.975 → 0.952', '0.29', 1337464, '1.16', 'shape']);
  assert.equal(row.title, outlineTitle(OUTLINE));
  assert.match(row.causeHelp, /takes in a lobe or the base of a branch/);
  assert.equal(c1178.outlines.summary, '1 of the 50 traced outlines moved by the rule’s distance or more was moved off '
    + 'the outlines linked to it (180 linked in all)');
  // A cell without traced outlines has no outline block at all; one whose outlines all stayed says so.
  assert.deepEqual(c476.outlines, { summary: '', rows: [] });
  const kept = correctionLogView({ ...LOG, cells: [{ ...cell, outline_moves: [] }] }).checked[0].outlines;
  assert.match(kept.summary, /^None moved off: 50 of the 180 linked traced outlines moved/);
});

test('the rule is said with the server’s numbers', () => {
  assert.deepEqual({ ...OUTLINE_RULE }, { min_move_um: 0.25, min_overlap: 0.8, min_off_share: 0.2 });
  assert.match(outlineRuleText(), /0\.25 µm or more, .* at least 80 % of it .* at least 0\.2 of the way off/);
  assert.match(outlineRuleText({ min_move_um: 0.5, min_overlap: 0.9, min_off_share: 0.3 }), /0\.5 µm .* 90 % .* 0\.3 of/);
  assert.match(outlinesHelp(), /Click an ID to select it in the 3D view/);
});

test('a cell panel shows its outlines moved off after its pulls, the first few, and how many more', () => {
  const answer = { ...LOG.cells[0], ratio: 4, outline_moves: [OUTLINE], outline_rule: OUTLINE_RULE };
  const view = cellPullsView(answer);
  assert.equal(view.count, '1 pulled, 1 off');
  assert.equal(view.outlines.line, 'Curve fit moved 1 traced outline off the outlines linked to it:');
  assert.deepEqual(view.outlines.ids, [{ locationId: 1337465, title: outlineTitle(OUTLINE) }]);
  assert.equal(view.outlines.more, 0);
  const many = Array.from({ length: OUTLINE_IDS_SHOWN + 3 }, (_, i) => ({ ...OUTLINE, location_id: 100 + i }));
  const only = cellPullsView({ ...LOG.cells[1], ratio: 4, outline_moves: many });
  assert.equal(only.count, `${many.length} off`);
  assert.equal(only.line, '', 'no pulls: no pulls line');
  assert.deepEqual(only.ids, []);
  assert.equal(only.outlines.line, `Curve fit moved ${many.length} traced outlines off the outlines linked to them:`);
  assert.equal(only.outlines.ids.length, OUTLINE_IDS_SHOWN);
  assert.equal(only.outlines.more, 3);
  assert.equal(cellPullsView({ ...answer, checked: false }), null, 'nothing from an unchecked copy');
});

// -- the Volumes card ----------------------------------------------------------

/** /api/volumes rows as the server answers them (2026-10-30), Inferior, Nasal, RC1 and the demo. */
const VOLUMES = [
  { name: 'NeitzInferiorMonkey', display_name: 'Inferior Monkey', viking_name: 'InferiorMonkey', abbrev: 'i',
    lab: 'Neitz', animal: 'monkey', is_odata: true, has_boundary: true, has_cones: true, has_custom_transform: true,
    n_sections: 1893, volume_scale: [7.5, 7.5, 90], service_root: 'https://websvc.codepharm.net/NeitzInferiorMonkey/OData/',
    has_transforms: true, default_correction: 'neighbor', default_registration: true },
  { name: 'NeitzNasalMonkey', display_name: 'Nasal Monkey', viking_name: 'NM', abbrev: 'n', lab: 'Neitz', animal: 'monkey',
    is_odata: true, has_boundary: true, has_cones: false, has_custom_transform: true, n_sections: 2354,
    volume_scale: [5, 5, 50], has_transforms: false, default_correction: 'neighbor', default_registration: true },
  { name: 'RC1', display_name: 'RC1', viking_name: 'RC1', abbrev: 'r', lab: 'Marc', animal: 'rabbit', is_odata: true,
    has_boundary: false, has_cones: false, has_custom_transform: false, n_sections: null, volume_scale: [2.176, 2.176, 70],
    has_transforms: false, default_correction: 'off', default_registration: true },
  { name: 'DemoVolume', display_name: 'Demo Volume', viking_name: null, is_odata: false, volume_scale: [7.5, 7.5, 90] },
];
const INFERIOR_FACTS = {
  name: 'NeitzInferiorMonkey', scale_nm: [7.5, 7.5, 90], scale_from: 'viking', volume_name: 'InferiorMonkey',
  stos_group: 'SliceToVolume1', built_utc: '2026-10-28T02:13:52.298591Z', damaged_listed: true,
  damaged_z: [396, ...Array.from({ length: 21 }, (_, i) => 915 + i)], damaged_note: '',
};

test('the Volumes card has a row per volume the page can open, a cell per column', () => {
  const rows = volumeRows(VOLUMES);
  assert.deepEqual(rows.map((r) => r.name), ['NeitzInferiorMonkey', 'NeitzNasalMonkey', 'RC1'], 'the demo is not offered');
  for (const row of rows) assert.equal(row.cells.length, VOLUME_COLUMNS.length);
  const col = (name) => VOLUME_COLUMNS.findIndex(([n]) => n === name);
  const [inf, nasal, rc1] = rows.map((r) => Object.fromEntries(VOLUME_COLUMNS.map(([n], i) => [n, r.cells[i]])));
  assert.ok(col('Damaged sections') > 0 && col('IPL') > 0);
  assert.equal(inf.Volume.text, 'Inferior Monkey');
  assert.match(inf.Volume.title, /^NeitzInferiorMonkey in the API and saved files; “i” is its MATLAB short name\nhttps:/);
  assert.equal(nasal.Viking.text, 'NM');
  assert.equal(rc1.Organization.text, 'Marc · rabbit');
  // Before Viking answers, the stored scale, and the title says so.
  assert.deepEqual([inf['Pixel nm'].text, inf['Section nm'].text], ['7.5', '90']);
  assert.equal(rc1['Pixel nm'].text, '2.176');
  assert.match(inf['Pixel nm'].title, /stored scale, while Viking is asked/);
  assert.equal(inf.Sections.text, '1,893');
  assert.equal(rc1.Sections.text, '—');
  assert.deepEqual([inf.Transforms.text, nasal.Transforms.text], ['Read, on', 'Not read']);
  assert.deepEqual([inf.Correction.text, rc1.Correction.text], ['Residual field', 'None']);
  assert.deepEqual([inf['Damaged sections'].text, inf.IPL.text, rc1.IPL.text], ['…', 'Measure', 'No markers']);
  assert.ok(inf.IPL.measure && !rc1.IPL.measure);
  assert.deepEqual([inf.Cones.text, nasal.Cones.text, nasal['Custom XY'].text, rc1['Custom XY'].text], ['Yes', '—', 'Yes', '—']);
});

test('the Organization is Viking\'s where the server has it, the volume table\'s where not', () => {
  const answer = VOLUMES.map((v) => (v.name === 'RC1'
    ? { ...v, organization: 'Jones Lab', organization_from: 'viking' }
    : { ...v, organization: v.lab ?? null, organization_from: v.lab ? 'table' : null }));
  const col = VOLUME_COLUMNS.findIndex(([n]) => n === 'Organization');
  const [inf, , rc1] = volumeRows(answer).map((r) => r.cells[col]);
  assert.equal(rc1.text, 'Jones Lab · rabbit');
  assert.equal(rc1.title, 'From Viking’s Identity Server: the organizational unit of its volume tree that holds RC1'
    + '\nThis server’s volume table says Marc');
  assert.equal(inf.text, 'Neitz · monkey');
  assert.match(inf.title, /^From this server’s volume table: no Viking volume tree read here has listed/);
  const same = organizationCell({ ...answer[0], organization: 'Neitz', organization_from: 'viking' });
  assert.doesNotMatch(same.title, /volume table says/, 'no second name when the two agree');
  assert.deepEqual(organizationCell({ name: 'DemoVolume', animal: null }), { text: '—' });
});

test('a volume\'s facts give its scale, where it came from, and its damaged sections', () => {
  const facts = {
    NeitzInferiorMonkey: INFERIOR_FACTS,
    NeitzNasalMonkey: { scale_nm: [5, 5, 50], scale_from: 'stored', damaged_listed: false, damaged_note: 'x' },
    RC1: { scale_nm: [2.2, 2.176, 70], scale_from: 'fallback', damaged_listed: false,
      damaged_note: 'No damaged sections listed for RC1' },
  };
  const [inf, nasal, rc1] = volumeRows(VOLUMES, { facts });
  assert.equal(inf.cells[3].title, 'Viking’s Scale, as a load reads it');
  assert.match(nasal.cells[3].title, /not asked of Viking/);
  assert.deepEqual([rc1.cells[3].text, rc1.cells[3].class], ['2.2 × 2.176', 'num muted'], 'a fallback is muted');
  assert.match(rc1.cells[3].title, /did not answer/);
  assert.deepEqual(inf.cells[8], {
    text: '22 · 396, 915–935', class: 'settings-damaged',
    title: '22 damaged sections: 396, 915–935\nFrom Viking’s correction set SliceToVolume1 for InferiorMonkey, '
      + 'built 2026-10-28 02:13 UTC',
  });
  assert.deepEqual(rc1.cells[8], { text: '—', title: 'No damaged sections listed for RC1' });
  // A server that did not answer: the stored scale, muted, and why.
  const [failed] = volumeRows(VOLUMES, { facts: { NeitzInferiorMonkey: { error: 'HTTP 502' } } });
  assert.equal(failed.cells[3].text, '7.5');
  assert.equal(failed.cells[3].class, 'num muted');
  assert.deepEqual(failed.cells[8], { text: '—', title: 'No answer: HTTP 502' });
});

test('a long damaged list is cut between runs, the whole of it in the title', () => {
  const zs = Array.from({ length: 40 }, (_, i) => 10 + i * 7);
  const cell = damagedCell({ damaged_listed: true, damaged_z: zs, stos_group: null });
  assert.ok(cell.text.startsWith('40 · 10, 17, 24, '));
  assert.ok(cell.text.endsWith(', …'));
  assert.ok(cell.text.length <= '40 · '.length + 30 + 3);
  assert.equal(cell.title, `40 damaged sections: ${zs.join(', ')}`);
  assert.deepEqual(damagedCell(null), { text: '…', title: 'Asking Viking' });
});

test('the IPL cell: a button to measure it, then its median along the normals', () => {
  const inf = VOLUMES[0];
  assert.deepEqual(iplCell(inf, { asking: true }), { text: '…', title: 'Measuring' });
  const failed = iplCell(inf, { error: new Error('HTTP 500') });
  assert.deepEqual([failed.text, failed.measure, failed.title], ['Try again', true, 'Not measured: HTTP 500']);
  const answer = { normal_um: { median: 33.04, p5: 28.1, p95: 37.66 }, column_over_normal: { median: 1.0412, max: 1.2 } };
  assert.deepEqual(iplCell(inf, { answer }), {
    text: '33.0 µm', class: 'num',
    title: '33.0 µm along the layers’ normals (median); 28.1 to 37.7 µm for 90 % of it; '
      + 'along Z it reads 4.1 % thicker at the median',
  });
  assert.equal(iplCell(inf, { answer: { normal_um: { median: null } } }).text, '—');
});

test('the Volumes card says which volumes start with Flip Z on', () => {
  const rc2 = { name: 'RC2', display_name: 'RC2', viking_name: 'RC2', lab: 'Marc', animal: 'rabbit', is_odata: true,
    has_boundary: true, volume_scale: [2.176, 2.176, 70], has_transforms: false, default_correction: 'neighbor',
    default_registration: true, display_defaults: { flip_z: true } };
  const inferior = { ...VOLUMES[0], display_defaults: { flip_z: false } };
  const col = VOLUME_COLUMNS.findIndex(([n]) => n === 'Flip Z');
  assert.ok(col > 0, 'a Flip Z column');
  assert.match(VOLUME_COLUMNS[col][1], /kept per volume/);
  const [inf, r2, old] = volumeRows([inferior, rc2, VOLUMES[2]]).map((r) => r.cells[col]);
  assert.equal(r2.text, 'On');
  assert.match(r2.title, /starts this volume with Flip Z on, until you set it by hand/);
  assert.equal(inf.text, '—');
  assert.equal(old.text, '—', 'a server that lists no defaults: off');
  for (const row of volumeRows([inferior, rc2])) assert.equal(row.cells.length, VOLUME_COLUMNS.length);
});

const SETTINGS = {
  volumes: {
    NeitzInferiorMonkey: {
      values: { flip_z: false, default_correction: 'off', default_registration: true, note: 'Cut 2019' },
      builtin: { flip_z: false, default_correction: 'neighbor', default_registration: true, note: '' },
      changed: {
        default_correction: { value: 'off', by: 'reviewer', at: '2026-12-08T19:04:05Z' },
        note: { value: 'Cut 2019', by: 'jkuchen', at: '2026-12-08T19:05:00Z' },
      },
      editable: true, right: 'Review', inert: {},
    },
    NeitzNasalMonkey: {
      values: { flip_z: false, default_correction: 'neighbor', default_registration: true, note: '' },
      builtin: { flip_z: false, default_correction: 'neighbor', default_registration: true, note: '' },
      changed: {}, editable: true, right: 'site admin',
      inert: { default_registration: 'Its section transforms are not read here' },
    },
    RC1: { values: {}, builtin: {}, changed: {}, editable: false, right: null, inert: {} },
  },
  history: [
    { at: '2026-12-08T19:05:00Z', user: 'jkuchen', right: 'site admin', volume: 'NeitzInferiorMonkey',
      key: 'note', old: '', new: 'Cut 2019' },
    { at: '2026-12-08T19:04:05Z', user: 'reviewer', right: 'Review', volume: 'NeitzInferiorMonkey',
      key: 'default_correction', old: 'neighbor', new: 'off' },
  ],
};

test('every changeable column is a column, and a note has its own', () => {
  const names = VOLUME_COLUMNS.map(([n]) => n);
  for (const name of Object.keys(VOLUME_EDITS)) assert.ok(names.includes(name), name);
  assert.deepEqual(Object.values(VOLUME_EDITS).map((e) => e.key).sort(),
    ['default_correction', 'default_registration', 'flatten', 'flip_z', 'note', 'placement', 'retina']);
  const col = names.indexOf('Note');
  const [inf, nasal] = volumeRows([{ ...VOLUMES[0], note: 'Cut 2019' }, VOLUMES[1]]);
  assert.deepEqual(inf.cells[col], { text: 'Cut 2019', class: 'settings-volume-note', title: 'Cut 2019' });
  assert.deepEqual(nasal.cells[col], { text: '—' });
});

test('the Retina column: the position in words, the papers only as a hint, and what the editor sends', () => {
  const col = VOLUME_COLUMNS.findIndex(([n]) => n === 'Retina');
  assert.ok(col >= 0 && VOLUME_EDITS.Retina.key === 'retina' && !VOLUME_EDITS.Retina.readOnly);
  const where = { eccentricity_mm: 1.25, quadrant: 'inferior', eye: '', source: 'Lab notebook' };
  const [inf, nasal] = volumeRows([{ ...VOLUMES[0], retina: where }, VOLUMES[1]]);
  assert.equal(inf.cells[col].text, '1.25 mm eccentricity, inferior (from: Lab notebook)');
  assert.equal(nasal.cells[col].text, '—');
  // A volume no one has placed is a dash, and where the papers say, their figure in the title only.
  const bare = retinaCell({ name: 'NeitzInferiorMonkey', display_name: 'Inferior Monkey' });
  assert.equal(bare.text, '—');
  assert.match(bare.title, /about 1 to 1\.5 mm inferior: a hint, not a value/);
  assert.equal(retinaCell({ name: 'RC1', display_name: 'RC1' }).title, 'Not given for RC1');
  assert.deepEqual(Object.keys(RETINA_HINTS).sort(), ['NeitzInferiorMonkey', 'NeitzTemporalMonkey']);
  assert.equal(settingText('retina', null), '(none)');
  assert.equal(settingText('retina', { eccentricity_mm: 2, quadrant: 'temporal', eye: 'left', source: '' }),
    '2 mm eccentricity, temporal, left eye');
  assert.equal(retinaText({ eccentricity_mm: null, quadrant: '', eye: '', source: 'a guess' }),
    'place not given (from: a guess)');
  assert.deepEqual(retinaValue({ eccentricity: ' 1.5 ', quadrant: 'Inferior Nasal', eye: 'RIGHT', source: ' p.\t4 ' }),
    { eccentricity_mm: 1.5, quadrant: 'inferior nasal', eye: 'right', source: 'p. 4' });
  assert.equal(retinaValue({}), null);
  assert.throws(() => retinaValue({ eccentricity: '31' }), /0 to 30 mm/);
  assert.throws(() => retinaValue({ eccentricity: 'far' }), /0 to 30 mm/);
  assert.throws(() => retinaValue({ quadrant: 'north' }), /No quadrant/);
  assert.throws(() => retinaValue({ source: 'x'.repeat(301) }), /300/);
  assert.equal(RETINA_QUADRANTS.length, 10);
});

test('the Placement column says where everyone sees a volume, and its change in words', () => {
  const col = VOLUME_COLUMNS.findIndex(([n]) => n === 'Placement');
  assert.ok(col >= 0);
  const placed = { ...VOLUMES[0], placement: { t: [10, 0, 0], r: [0, 0, 30], s: [1, 1, 1.4], anchor: [0, 0, 0] } };
  const [inf, nasal] = volumeRows([placed, VOLUMES[1]]);
  assert.equal(inf.cells[col].text, 'moved (10, 0, 0) µm, turned (0, 0, 30)°, scaled ×(1, 1, 1.4)');
  assert.equal(nasal.cells[col].text, '—');
  assert.equal(settingText('placement', null), 'its own frame');
  assert.equal(settingText('placement', { s: [1, 1, -1] }), 'scaled ×(1, 1, −1), mirrored');
  // 2.113.0: shown and marked, never a control here: a site admin sets it in Volume alignment.
  assert.equal(VOLUME_EDITS.Placement.readOnly, true);
  const settings = { volumes: { NeitzInferiorMonkey: { editable: true, values: { placement: null }, builtin: {},
    changed: { placement: { by: 'jkuchen', at: '2026-12-16T10:00:00Z' } } } } };
  const [mine] = volumeRows([placed], { settings });
  assert.equal(mine.editable, true);
  assert.equal(mine.cells[col].edit, undefined, 'no control for Placement');
  assert.match(mine.cells[col].class, /settings-changed/);
  assert.match(mine.cells[col].title, /site admin in Settings → Volume alignment/);
  assert.match(VOLUME_COLUMNS[col][1], /Only a site admin places a volume, in Settings → Volume alignment/);
});

test('the Flatten column says how a site admin set a volume to be laid flat (2.124.0)', () => {
  const col = VOLUME_COLUMNS.findIndex(([n]) => n === 'Flatten');
  assert.ok(col >= 0);
  const marked = { ...VOLUMES[0], has_boundary: true, ipl_tilt_deg: 12.82 };
  const rows = volumeRows([{ ...marked, flatten: 'tilt' }, { ...marked, flatten: 'warp' }, marked,
    { ...VOLUMES[1], has_boundary: false }]);
  assert.deepEqual(rows.map((r) => r.cells[col].text), ['Tilt 12.82°', 'Warp', '—', '—']);
  assert.match(rows[2].cells[col].title, /starts off .* warps when turned on; its IPL is tilted 12.82°/);
  assert.match(rows[3].cells[col].title, /No IPL boundary markers/);
  assert.equal(VOLUME_EDITS.Flatten.readOnly, true, 'set only in Volume alignment');
  assert.equal(settingText('flatten', 'tilt'), 'Tilt');
  assert.equal(settingText('flatten', null), 'Not set');
  const settings = { volumes: { NeitzInferiorMonkey: { editable: true, values: { flatten: 'tilt' }, builtin: {},
    changed: { flatten: { by: 'jkuchen', at: '2026-12-16T10:00:00Z' } } } } };
  const [mine] = volumeRows([{ ...marked, flatten: 'tilt' }], { settings });
  assert.equal(mine.cells[col].edit, undefined, 'no control for Flatten');
  assert.match(mine.cells[col].class, /settings-changed/);
});

test('the Flatten column names the grid for the way a volume is laid flat (volume alignment stage 3)', () => {
  const col = VOLUME_COLUMNS.findIndex(([n]) => n === 'Flatten');
  const marked = { ...VOLUMES[0], has_boundary: true, ipl_tilt_deg: 12.82 };
  const grid = (nx, ny) => ({ nx, ny, x_um: [0, 100], y_um: [0, 100],
    inl_um: Array.from({ length: ny }, () => Array(nx).fill(0)),
    gcl_um: Array.from({ length: ny }, () => Array(nx).fill(0)) });
  const grids = { tilt: grid(8, 8), warp: grid(4, 6) };
  const rows = volumeRows([{ ...marked, flatten: 'tilt', flatten_grid: grids },
    { ...marked, flatten: 'warp', flatten_grid: grids }, { ...marked, flatten: 'warp', flatten_grid: { tilt: grid(8, 8) } },
    { ...marked, flatten: null, flatten_grid: grids }]);
  assert.deepEqual(rows.map((r) => r.cells[col].text), ['Tilt 12.82° · grid 8 × 8', 'Warp · grid 4 × 6', 'Warp', '—'],
    'only the grid for the way it is laid flat is drawn');
  assert.match(rows[0].cells[col].title, /a 8 × 8 grid on its sheets moves cells up or down/);
  assert.equal(settingText('flatten_grid', grids), 'tilt 8 × 8, warp 4 × 6');
  assert.equal(settingText('flatten_grid', null), '(none)');
  assert.equal(settingLabel('flatten_grid'), 'Flatten grid');
  // Only the grid changed: the column is marked all the same, and says who set it.
  const settings = { volumes: { NeitzInferiorMonkey: { editable: true, values: { flatten: 'tilt', flatten_grid: grids },
    builtin: { flatten_grid: null }, changed: { flatten_grid: { by: 'jkuchen', at: '2026-12-16T10:00:00Z' } } } } };
  const [mine] = volumeRows([{ ...marked, flatten: 'tilt', flatten_grid: grids }], { settings });
  assert.match(mine.cells[col].class, /settings-changed/);
  assert.match(mine.cells[col].title, /\nGrid: Set by jkuchen on 2026-12-16 10:00 UTC for everyone; built in: \(none\)$/);
});

test('a changed default is marked with who set it and what is built in', () => {
  const inferior = { ...VOLUMES[0], default_correction: 'off', note: 'Cut 2019' };
  const [inf, nasal, rc1] = volumeRows([inferior, VOLUMES[1], VOLUMES[2]], { settings: SETTINGS });
  const at = (row, name) => row.cells[VOLUME_COLUMNS.findIndex(([n]) => n === name)];
  const correction = at(inf, 'Correction');
  assert.equal(correction.text, 'None');
  assert.equal(correction.class, 'settings-changed');
  assert.match(correction.title, /\nSet by reviewer on 2026-12-08 19:04 UTC for everyone; built in: Residual field$/);
  assert.equal(at(inf, 'Note').class, 'settings-volume-note settings-changed');
  assert.ok(!at(inf, 'Flip Z').class, 'what was not changed is not marked');
  // A Reviewer's rows say what each changeable column sets; a reader's do not.
  assert.deepEqual([inf.editable, nasal.editable, rc1.editable], [true, true, false]);
  assert.deepEqual({ ...correction.edit, choices: undefined }, {
    ...VOLUME_EDITS.Correction, choices: undefined, value: 'off', changed: true, builtin: 'neighbor', inert: '' });
  assert.equal(at(nasal, 'Transforms').edit.inert, 'Its section transforms are not read here');
  assert.equal(at(nasal, 'Flip Z').edit.changed, false);
  assert.ok(rc1.cells.every((c) => !c.edit));
  // An older server sends no settings: the card is as it was.
  assert.ok(volumeRows(VOLUMES).every((row) => !row.editable && row.cells.every((c) => !c.edit)));
});

test('a setting and the change history read in words', () => {
  assert.deepEqual(
    [settingText('flip_z', true), settingText('default_registration', false), settingText('default_correction', 'off'),
      settingText('default_correction', 'neighbor'), settingText('note', ''), settingText('note', 'x')],
    ['On', 'Off', 'None', 'Residual field', '(none)', '“x”']);
  assert.equal(changedTitle('flip_z', null, false), '');
  assert.deepEqual(historyRows(SETTINGS.history, { volumeName: (s) => (s === 'NeitzInferiorMonkey' ? 'Inferior Monkey' : s) }), [
    { when: '2026-12-08 19:05 UTC', who: 'jkuchen', right: 'site admin', volume: 'Inferior Monkey', setting: 'Note',
      from: '(none)', to: '“Cut 2019”' },
    { when: '2026-12-08 19:04 UTC', who: 'reviewer', right: 'Review', volume: 'Inferior Monkey', setting: 'Correction',
      from: 'Residual field', to: 'None' },
  ]);
  assert.deepEqual(historyRows(undefined), []);
});

test('the Correction log says the curve fit went on 2026-10-27 and that a cell’s ticked switch is the residual field', () => {
  // The user's report of 2026-12-15: the ticked "Viking's section correction" read as the fit still on.
  assert.match(NO_FIT_NOW, /stopped running its curve fit on 2026-10-27/);
  assert.match(NO_FIT_NOW, /“Viking’s section correction” in each cell’s Registration section/);
  assert.match(NO_FIT_NOW, /its chip says “residual field”/);
  assert.match(RATIO_HELP, /^Wider by at least: a pull is listed only when/);
  assert.match(RATIO_HELP, /does not change Viking’s correction/);
});

test('every section says whose it is', () => {
  for (const name of ['server', 'you', 'browser', 'volumes', 'alignment', 'correction-log', 'activity']) {
    assert.ok(SCOPES[name]?.text && SCOPES[name]?.help, name);
  }
  assert.equal(SCOPES.volumes.text, 'everyone');
  assert.match(SCOPES.volumes.help, /Which volumes are listed is your account’s/);
  assert.match(SCOPES['correction-log'].help, /by anyone/);
  assert.equal(SCOPES.browser.text, 'this browser');
});

test('the builds by name say who asked for each', () => {
  const lines = activeBuildLines({ active: [
    { kind: 'mesh', label: 'c1178 NeitzInferiorMonkey voxel2', status: 'running', stage: 'decimating', seconds: 41,
      weight_mb: 900, users: ['alice', 'bob'] },
  ] });
  assert.equal(lines[0].text, 'c1178 NeitzInferiorMonkey voxel2 · running 41 s: decimating · alice, bob');
});

/** An /api/admin/activity answer: alice building, bob idle, the machine's poll. */
const NOW = 1797378500;
const REPORT = {
  now: NOW, since: NOW - 3600, ring_from: NOW - 3000, kept: 3000,
  people: [
    { user: 'alice', origin: 'user', first_seen: NOW - 1200, last_seen: NOW - 3, requests: 40, polls: 300,
      recent: 12, failed: 0, refused: 2, in_flight: 1, last: 'GET /api/neurons/RC1/1178/mesh-job',
      cells: ['RC1 c1178', 'RC1 c943', 'RC2 c5', 'RC1 c6', 'RC1 c7'] },
    { user: 'bob', origin: 'user', first_seen: NOW - 2000, last_seen: NOW - 900, requests: 3, polls: 0,
      recent: 0, failed: 1, refused: 0, in_flight: 0, last: 'GET /api/volumes', cells: [] },
    { user: null, origin: 'machine', first_seen: NOW - 3500, last_seen: NOW - 60, requests: 0, polls: 5,
      recent: 0, failed: 0, refused: 0, in_flight: 0, last: '', cells: [] },
  ],
  in_flight: [{ id: 90, at: NOW - 4, user: 'alice', origin: 'user', method: 'GET',
    path: '/api/neurons/RC1/1178/mesh-job', query: 'method=voxel2', kind: 'api', status: null, ms: null }],
  recent: [
    { id: 89, at: NOW - 5, user: 'alice', origin: 'user', method: 'GET', path: '/api/volumes', query: '',
      kind: 'api', status: 200, ms: 12.4 },
    { id: 88, at: NOW - 60, user: null, origin: 'machine', method: 'GET', path: '/api/neurons/RC1/9/summary',
      query: '', kind: 'api', status: 404, ms: 3 },
  ],
  builds: {
    now: NOW,
    active: [
      { id: 'a1', kind: 'mesh', label: 'c1178 NeitzInferiorMonkey voxel2', status: 'running', waiting: null,
        users: ['alice'], waiters: 2, created: NOW - 30, started: NOW - 28, finished: null, waited_s: 0,
        run_s: 28, stage: 'contouring', done: 412, total: 1830, weight_mb: 900, stop_asked: false, detail: '' },
      { id: 'a2', kind: 'deviation', label: 'c943 RC1 voxel2', status: 'queued', waiting: 'memory',
        users: [], waiters: 1, created: NOW - 10, started: null, finished: null, waited_s: 10, run_s: null,
        stage: '', done: null, total: null, weight_mb: 1200, stop_asked: false, detail: '' },
    ],
    ended: [
      { id: 'e1', kind: 'mesh', label: 'c5 RC2 closedcurve', status: 'error', waiting: null, users: ['bob'],
        waiters: 1, created: NOW - 400, started: NOW - 399, finished: NOW - 300, waited_s: 0, run_s: 99,
        stage: 'MeshLab remesh', done: null, total: null, weight_mb: 2400, stop_asked: false, detail: 'out of memory' },
    ],
  },
};

test('the Activity section: who, in words', () => {
  assert.equal(whoText('alice', 'user'), 'alice');
  assert.equal(whoText(null, 'machine'), 'this machine');
  assert.equal(whoText(null, 'guest'), 'not signed in');
  assert.equal(whoText(null, 'open'), 'no sign-in');
  assert.equal(agoText(0.4), 'now');
  assert.equal(agoText(75), '1 min 15 s ago');
  assert.equal(agoText(NaN), '—');
  assert.equal(clockText(undefined), '—');
  assert.match(clockText(NOW), /^\d\d:\d\d:\d\d$/);
});

test('the Activity section: a line per person, with their builds and cells', () => {
  const people = activityPeople(REPORT);
  assert.deepEqual(people.map((p) => [p.key, p.who, p.idle]),
    [['alice', 'alice', false], ['bob', 'bob', true], ['machine', 'this machine', false]]);
  const [alice, bob] = people;
  assert.equal(alice.lastSeen, '3 s ago');
  assert.equal(alice.builds, '1 running');
  assert.equal(alice.inFlight, 1);
  assert.equal(alice.recent, 12);
  assert.equal(alice.cells, 'RC1 c1178, RC1 c943, RC2 c5, RC1 c6 +1');
  assert.equal(alice.cellsTitle, 'Latest first: RC1 c1178, RC1 c943, RC2 c5, RC1 c6, RC1 c7');
  assert.match(alice.title, /^40 requests and 300 polls since \d{4}-\d\d-\d\d \d\d:\d\d; 2 refused \(4xx\), 0 failed \(5xx\)$/,
    'since the day they were first seen: kept across restarts');
  assert.equal(bob.builds, '—', 'a build that ended is not one of theirs now');
  assert.equal(bob.cells, '—');
  assert.deepEqual(activityPeople(undefined), []);
});

test('the Activity section: the builds, running and waiting first, then the ones that ended', () => {
  const rows = activityBuilds(REPORT);
  assert.deepEqual(rows.map((r) => [r.id, r.who, r.kind, r.state, r.time, r.ended]), [
    ['a1', 'alice', 'render', 'running: contouring 412 of 1,830', '28 s', false],
    ['a2', 'this machine or no sign-in', 'error map', 'waiting for memory', '10 s', false],
    ['e1', 'bob', 'render', 'failed during MeshLab remesh', '1 min 39 s', true],
  ]);
  assert.equal(rows[2].when, '5 min 0 s ago');
  assert.equal(rows[2].mb, '2,400');
  assert.match(rows[0].title, /2 requests waiting on it/);
  assert.match(rows[2].title, /The server said: out of memory/);
  assert.deepEqual(activityBuilds({}), []);
});

test('the Activity section: requests in flight first, then the latest, newest first', () => {
  const lines = activityRequests(REPORT);
  assert.deepEqual(lines.map((l) => [l.id, l.who, l.what, l.status, l.ms, l.flying, l.bad]), [
    [90, 'alice', 'GET /api/neurons/RC1/1178/mesh-job?method=voxel2', '…', '4 s', true, false],
    [89, 'alice', 'GET /api/volumes', '200', '12 ms', false, false],
    [88, 'this machine', 'GET /api/neurons/RC1/9/summary', '404', '3 ms', false, true],
  ]);
  assert.equal(activitySummary(REPORT), '1 signed in and active in the last 5 min · 1 building, 1 waiting · '
    + '1 request in flight');
  assert.equal(activitySummary(null), '');
});

test('who is not signed in: a browser in a few words, from the sender’s own User-Agent (2.101.2)', () => {
  // The User-Agents production saw from addresses not signed in, 2026-12-15 and 16.
  assert.equal(agentText('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Chrome/126.0 Safari/537.36'), 'Chrome 126 · Windows');
  assert.equal(agentText('Mozilla/5.0 (iPhone; CPU iPhone OS 13_2_3 like Mac OS X) AppleWebKit/605.1.15 '
    + '(KHTML, like Gecko) Version/13.0.3 Mobile/15E148 Safari/604.1'), 'Safari 13 · iOS 13');
  assert.equal(agentText('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Chrome/71.0.3578.98 Safari/537.36'), 'Chrome 71 · Linux');
  assert.equal(agentText('Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)'), 'Bing’s crawler');
  assert.equal(agentText('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) '
    + 'Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0'), 'Edge 120 · Windows', 'Edge before the Chrome it names');
  assert.equal(agentText('Mozilla/5.0 zgrab/0.x'), 'zgrab (a scanner)');
  assert.equal(agentText('curl/8.4.0'), 'curl 8.4.0');
  assert.equal(agentText('Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)'), 'AhrefsBot (a crawler)');
  assert.equal(agentText(''), 'no browser named');
  assert.equal(agentText(undefined), 'no browser named');
  assert.equal(agentText('x'.repeat(60)), `${'x'.repeat(39)}…`);
});

test('who is not signed in: a line per address, and its requests named by it (2.101.2)', () => {
  const report = {
    ...REPORT,
    visitors: [
      { addr: '185.177.72.14', first_seen: NOW - 7200, last_seen: NOW - 20, requests: 5, polls: 0, away: 3, refused: 1,
        failed: 0, agent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36',
        asked: ['GET /login?next=/.env', 'GET /.env', 'GET /.git/HEAD', 'GET /actuator/heapdump', 'GET /api'] },
      { addr: '10.1.2.3', first_seen: NOW - 9000, last_seen: NOW - 900, requests: 0, polls: 40, away: 0, refused: 0,
        failed: 0, agent: '', asked: [] },
    ],
    visitors_total: 2,
    recent: [{ id: 91, at: NOW - 20, user: null, origin: 'guest', method: 'GET', path: '/.env', query: '',
      kind: 'page', status: 302, ms: 0.2, addr: '185.177.72.14', agent: 'curl/8.4.0', away: true },
    { id: 92, at: NOW - 21, user: null, origin: 'guest', method: 'GET', path: '/login', query: '', kind: 'page',
      status: 200, ms: 1 }],
  };
  const [scanner, tab] = activityVisitors(report);
  assert.equal(scanner.addr, '185.177.72.14');
  assert.equal(scanner.lastSeen, '20 s ago');
  assert.equal(scanner.counts, '5 requests, 3 turned away, 1 refused');
  assert.equal(scanner.asked, 'GET /login?next=/.env, GET /.env, GET /.git/HEAD +2');
  assert.match(scanner.askedTitle, /GET \/actuator\/heapdump, GET \/api$/);
  assert.equal(scanner.agent, 'Chrome 126 · Windows');
  assert.match(scanner.title, /3 turned away by the sign-in/);
  assert.equal(tab.counts, '40 polls', 'a signed-out tab still asking the build stamp');
  assert.equal(tab.agent, 'no browser named');
  assert.equal(tab.idle, true);
  const [away, page] = activityRequests({ ...report, in_flight: [] });
  assert.equal(away.who, '185.177.72.14');
  assert.equal(away.guest, true);
  assert.match(away.title, /^Not signed in, from 185\.177\.72\.14 \(curl 8\.4\.0: curl\/8\.4\.0\)\. Turned away by the sign-in: answered 302, sent to the sign-in page$/);
  assert.equal(page.who, 'not signed in', 'a line read back from before 2.101.2 has no address');
  assert.deepEqual(activityVisitors(REPORT), []);
});

test('the Activity section offers the days the server keeps, as local days', () => {
  const today = new Date(2026, 11, 16, 9, 30);
  const [start, end] = dayRange('2026-12-15');
  assert.equal(start, new Date(2026, 11, 15).getTime() / 1000);
  assert.equal(end, new Date(2026, 11, 16).getTime() / 1000, 'to the next local midnight');
  assert.equal(dayLabel('2026-12-16', today), 'Today');
  assert.equal(dayLabel('2026-12-15', today), 'Yesterday');
  assert.equal(dayLabel('2026-12-14', today), 'Mon 2026-12-14');
  const days = historyDays({ on: true, first_day: '2026-12-14', keep_days: 90 }, today);
  assert.deepEqual(days.slice(0, 3).map((d) => d.label), ['Today (2026-12-16)', 'Yesterday (2026-12-15)', 'Mon 2026-12-14']);
  // The first file's UTC day begins on that local day, or the one before it west of Greenwich.
  const first = new Date(Date.UTC(2026, 11, 14));
  const local = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-${String(first.getDate()).padStart(2, '0')}`;
  assert.equal(days.at(-1).value, local);
  assert.equal(historyDays({ on: true, first_day: '2026-01-01', keep_days: 3 }, today).length, 4, 'at most the days kept');
  assert.deepEqual(historyDays({ on: false }, today), []);
  assert.deepEqual(historyDays({ on: true, first_day: null }, today), []);
  assert.equal(historyText({ on: true, keep_days: 90, first_day: '2026-12-16' }),
    'kept on the server 90 days, since 2026-12-16 (UTC)');
  assert.equal(historyText({ on: true, keep_days: 30, first_day: '2026-12-16', dropped: 1200 }),
    'kept on the server 30 days, since 2026-12-16 (UTC) · 1,200 lines not written');
  assert.equal(historyText({ on: false }), 'kept in the server’s memory only, since it started');
  assert.match(dateTimeText(NOW), /^\d{4}-\d\d-\d\d \d\d:\d\d$/);
});

test('a past day reads in the same tables: when each was seen, and its counts', () => {
  const [start, end] = dayRange('2026-12-15');
  const day = {
    ...REPORT, now: end + 3600, range: [start, end], total: 52, in_flight: [],
    people: [{ ...REPORT.people[0], first_seen: start + 3600, last_seen: start + 7200, recent: null, in_flight: null }],
    builds: { active: [], ended: [{ ...REPORT.builds.ended[0], finished: start + 5000 }] },
  };
  const [alice] = activityPeople(day);
  assert.equal(alice.lastSeen, `${clockText(start + 3600)} to ${clockText(start + 7200)}`);
  assert.deepEqual([alice.recent, alice.inFlight, alice.idle], ['—', '—', false]);
  assert.match(alice.title, / that day; /);
  assert.equal(activityBuilds(day)[0].when, clockText(day.builds.ended[0].created), 'a clock, not "ago"');
  assert.match(activitySummary(day), /: 1 signed in · 52 requests · 1 builds ended$/);
});

// -- render speeds by kind of cell (2.97.0) ----------------------------------------
const SPEEDS = {
  kinds: [{ id: 'discs', label: 'Discs only', help: 'd' }, { id: 'mixed', label: 'Discs and outlines', help: 'm' },
    { id: 'traced', label: 'Outlines only', help: 't' }],
  tiers: [{ id: 'fast', label: 'Fast' }, { id: 'best', label: 'Best' }],
  builtin: { fast: { method: 'closedcurve', pixel_size_um: 0.25 }, best: { method: 'closedcurve', pixel_size_um: 0.05 } },
  table: {
    discs: { fast: { method: 'closedcurve', pixel_size_um: 0.25 }, best: { method: 'closedcurve', pixel_size_um: 0.05 } },
    mixed: { fast: { method: 'closedcurve', pixel_size_um: 0.25 }, best: { method: 'closedcurve', pixel_size_um: 0.05 } },
    traced: { fast: { method: 'closedcurve', pixel_size_um: 0.25 }, best: { method: 'poisson', pathway: 'original' } },
  },
  changed: { traced: { best: { by: 'alice', at: '2026-12-15T20:01:00Z' } } },
  history: [{ at: '2026-12-15T20:01:00Z', user: 'alice', right: 'site admin', kind: 'traced', tier: 'best',
    old: { method: 'closedcurve', pixel_size_um: 0.05 }, new: { method: 'poisson', pathway: 'original' } }],
};

test('the render panel\'s options become a speed of what makes the surface, never the view', () => {
  assert.ok(SPEED_KEYS.includes('method') && SPEED_KEYS.includes('pixel_size_um'));
  assert.ok(!SPEED_KEYS.includes('clip_ipl') && !SPEED_KEYS.includes('color_by_strata'));
  const set = speedFromPanel({ method: 'closedcurve', pixel_size_um: 0.1, clip_ipl: 0.4, color_by_strata: true });
  assert.equal(set.method, 'closedcurve');
  assert.equal(set.pixel_size_um, 0.1);
  assert.ok(!('clip_ipl' in set) && !('color_by_strata' in set));
  assert.deepEqual(Object.keys(set).sort(), [...SPEED_KEYS].sort());
  assert.match(speedWords({ method: 'poisson' }).technique, /^Screened Poisson/);
  assert.ok(speedWords({ method: 'closedcurve', pixel_size_um: 0.25 }).knobs.includes('Outline detail 0.25'));
});

test('the speeds table is a row per kind, a box per speed, and says who changed one', () => {
  const rows = speedRows(SPEEDS);
  assert.deepEqual(rows.map((r) => r.kind), ['discs', 'mixed', 'traced']);
  assert.deepEqual(rows[0].cells.map((c) => c.tier), ['fast', 'best']);
  const best = rows[2].cells[1];
  assert.match(best.technique, /^Screened Poisson/);
  assert.deepEqual(best.change, { by: 'alice', at: '2026-12-15T20:01:00Z' });
  assert.match(best.title, /^Set by alice on .* for everyone; the app ships Closed curve/);
  assert.equal(rows[1].cells[1].change, null);
  assert.equal(rows[1].cells[1].title, 'As the app ships it');
  assert.deepEqual(speedRows(null), []);
  const history = speedHistoryRows(SPEEDS);
  assert.equal(history.length, 1);
  assert.equal(history[0].kind, 'Outlines only');
  assert.equal(history[0].speed, 'Best');
  assert.match(history[0].from, /^Closed curve/);
  assert.match(history[0].to, /^Screened Poisson/);
  assert.deepEqual(speedHistoryRows(undefined), []);
});

test('the tab asks the server on a timer only while it is shown, the page visible and the section open', () => {
  const open = { shown: true, visible: true, serverOpen: true, activityOpen: true, admin: true };
  assert.deepEqual(pollPlan(open), { server: true, activity: true });
  // The user's rule of 2026-12-15: nothing behind the scenes.
  assert.deepEqual(pollPlan({ ...open, shown: false }), { server: false, activity: false }, 'another tab chosen');
  assert.deepEqual(pollPlan({ ...open, visible: false }), { server: false, activity: false }, 'a background browser tab');
  assert.deepEqual(pollPlan({ ...open, serverOpen: false }), { server: false, activity: true }, 'This server folded');
  assert.deepEqual(pollPlan({ ...open, activityOpen: false }), { server: true, activity: false }, 'Activity folded');
  assert.deepEqual(pollPlan({ ...open, admin: false }), { server: true, activity: false }, 'not an admin');
  assert.deepEqual(pollPlan({ ...open, admin: undefined }), { server: true, activity: false }, 'not known yet');
  assert.deepEqual(pollPlan({ ...open, paused: true }), { server: true, activity: false });
  assert.deepEqual(pollPlan({ ...open, pastDay: true }), { server: true, activity: false }, 'a past day is asked once');
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL ${name}\n${error.stack || error}`);
  }
}
console.log(failed ? `${failed} of ${cases.length} failed` : `${cases.length} passed`);
process.exit(failed ? 1 : 0);
