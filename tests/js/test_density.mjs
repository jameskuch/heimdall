// The Synapse density and direction card's pure parts (static/js/density.js).
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ALL, ANGLE_BINS, DEFAULT_SETTINGS, SETTINGS_KEY, cableText, densityBody, densityRows, mapGroups,
  pText, partnersText, rayleighRows, readSettings, writeSettings,
} from '../../src/sbfsem_web/static/js/density.js';

const store = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), data };
};

const BODY = {
  side: 'input', unit: 'contact', direction_from: 'partner', n_partners: 10,
  partners_missing: [3, 4, 5], partners_without_soma: [6], min_soma_um: 5,
  cable: { dendritic_um: 100, axon_um: 20, soma_um: 5, whole_um: 125, not_reached_um: 0 },
  groups: [
    { group: 'AC', identified: true, count: 4, dendrite: 3, soma: 1, axon: 0, per_100um: 3, per_um_whole_cable: 0.032, color: '#1f77b4' },
    { group: 'GC', identified: true, count: 1, dendrite: 0, soma: 1, axon: 0, per_100um: 0, per_um_whole_cable: 0.008, color: '#ff7f0e' },
    { group: '(not linked)', identified: false, count: 1, dendrite: 1, soma: 0, axon: 0, per_100um: 1, per_um_whole_cable: 0.008, color: '#888888' },
    { group: ALL, identified: true, count: 6, dendrite: 4, soma: 2, axon: 0, per_100um: 4, per_um_whole_cable: 0.048, color: '#222222' },
  ],
  directions: [
    { group: 'AC', n: 3, mean_angle_deg: 355.5, r: 0.389, z: 13.3, p: 1e-6, angular_deviation_deg: 63.4, partners_missing: [3], partners_without_soma: [] },
    { group: 'GC', n: 0, mean_angle_deg: null, r: null, z: null, p: null, angular_deviation_deg: null, partners_missing: [], partners_without_soma: [] },
    { group: ALL, n: 3, mean_angle_deg: 355.5, r: 0.389, z: 13.3, p: 0.0123, angular_deviation_deg: 63.4, partners_missing: [3, 4, 5], partners_without_soma: [6] },
  ],
};

test('the settings come back checked, each out-of-range value its default', () => {
  const s = store();
  assert.deepEqual(readSettings(s), { ...DEFAULT_SETTINGS });
  s.setItem(SETTINGS_KEY, JSON.stringify({ side: 'output', groupBy: 'type', from: 'partner', step: 2.5,
    depthStep: 500, mapBin: -1, smoothing: 0, angleBin: 25, minSoma: 4, mapGroup: 'AC' }));
  const got = readSettings(s);
  assert.equal(got.side, 'output');
  assert.equal(got.groupBy, 'type');
  assert.equal(got.from, 'partner');
  assert.equal(got.step, 2.5);
  assert.equal(got.depthStep, DEFAULT_SETTINGS.depthStep);
  assert.equal(got.mapBin, DEFAULT_SETTINGS.mapBin);
  assert.equal(got.smoothing, 0);
  assert.equal(got.angleBin, DEFAULT_SETTINGS.angleBin);   // 25 does not divide 360
  assert.equal(got.minSoma, 4);
  assert.equal(got.mapGroup, 'AC');
  s.setItem(SETTINGS_KEY, JSON.stringify({ side: 'sideways', groupBy: 'mood', from: 'moon' }));
  assert.deepEqual(readSettings(s), { ...DEFAULT_SETTINGS });
  s.setItem(SETTINGS_KEY, '{not json');
  assert.deepEqual(readSettings(s), { ...DEFAULT_SETTINGS });
  writeSettings(s, { ...DEFAULT_SETTINGS, angleBin: 45 });
  assert.equal(readSettings(s).angleBin, 45);
  assert.ok(ANGLE_BINS.every((d) => 360 % d === 0));
});

test('the body names everything the server needs, groups only for My groups', () => {
  const groups = [{ name: 'near', ids: [1, 2], extra: 'x' }];
  const body = densityBody(DEFAULT_SETTINGS, { groups, axon: [7, 8], iplMethod: 'normal', figures: false });
  assert.equal(body.side, 'input');
  assert.equal(body.group_by, 'class');
  assert.equal(body.ipl_method, 'normal');
  assert.equal(body.axon, '7,8');
  assert.equal(body.placement, 'segment');
  assert.deepEqual(body.groups, []);
  assert.equal(body.direction_from, 'cell');
  assert.equal(body.figures, false);
  assert.equal(body.min_soma_um, 5);
  const mine = densityBody({ ...DEFAULT_SETTINGS, groupBy: 'group' }, { groups });
  assert.deepEqual(mine.groups, [{ name: 'near', ids: [1, 2] }]);
});

test('p values, the cable and the rows read as a paper prints them', () => {
  assert.equal(pText(1e-6), '< 0.0001');
  assert.equal(pText(0.0005), '5.0e-4');
  assert.equal(pText(0.0123), '0.012');
  assert.equal(pText(null), '—');
  assert.match(cableText(BODY), /^100\.0 µm of dendrite; 20\.0 µm of axon left out; 5\.0 µm in the soma; 125\.0 µm in all\.$/);
  const rows = densityRows(BODY);
  assert.equal(rows.length, 4);
  assert.deepEqual(rows[0].cells, ['4', '3', '1', '0', '3.00', '3.20']);
  assert.ok(rows[3].all);
  const directions = rayleighRows(BODY);
  assert.deepEqual(directions.map((d) => d.group), ['AC', ALL]);   // GC has none
  assert.deepEqual(directions[0].cells, ['3', '355.5', '0.389', '13.30', '< 0.0001', '63.4']);
  assert.deepEqual(directions[1].missing, [3, 4, 5]);
  assert.deepEqual(directions[1].noSoma, [6]);
});

test('the map offers every synapse and each identified group on the dendrites', () => {
  assert.deepEqual(mapGroups(BODY), [ALL, 'AC']);
});

test('what partner-based directions leave out', () => {
  assert.equal(partnersText(BODY), '6 of 10 partners have a soma to measure from; 3 are not loaded; '
    + '1 loaded is a piece of dendrite (largest annotation under 5.0 µm across).');
  assert.equal(partnersText({ ...BODY, direction_from: 'cell' }), '');
});
