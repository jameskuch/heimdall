// The Linked neurons card's pure parts (linkedneurons.js): the Untagged PSDs
// worklist and the Label details words (James Kuchenbecker, 2026-12-17).
// Run: node tests/js/test_linkedneurons.mjs

import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const jsDir = process.env.SBFSEM_JS_DIR
  || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..',
    'src', 'sbfsem_web', 'static', 'js');
const M = await import(pathToFileURL(path.join(jsDir, 'linkedneurons.js')).href);

const cases = [];
const test = (name, fn) => cases.push([name, fn]);

test('every Label details value has its hover words', () => {
  assert.deepEqual(Object.keys(M.LABEL_DETAILS_HELP).sort(),
    ['inferred from post', 'inferred from pre', 'labelled', 'unlabelled']);
});

test('the worklist carries each untagged PSD once, with its label details', () => {
  const rows = [
    { synapse_id: 201, location_id: 3, synapse_type: 'RibbonPost', tag_status: 'inferred',
      label_details: 'inferred from pre', tags: '', suggested_tag: 'Ribbon', neuron_id: 555,
      neuron_label: 'CBb', synapse_xyz_um: [1, 2, 3] },
    { synapse_id: 201, location_id: 3, synapse_type: 'RibbonPost', tag_status: 'inferred',
      label_details: 'inferred from pre', tags: '', suggested_tag: 'Ribbon', neuron_id: 556,
      neuron_label: 'CBb', synapse_xyz_um: [1, 2, 3] },
    { synapse_id: 203, location_id: 5, synapse_type: 'UntaggedPost', tag_status: 'untagged',
      label_details: 'unlabelled', tags: 'AC', suggested_tag: '', neuron_id: null,
      neuron_label: '', synapse_xyz_um: null },
    { synapse_id: 200, location_id: 2, synapse_type: 'RibbonPost', tag_status: 'tagged',
      label_details: 'labelled', tags: 'Ribbon', suggested_tag: '', neuron_id: 1,
      neuron_label: '', synapse_xyz_um: null },
  ];
  const { text, n } = M.worklistCsv(rows, 'RC1', () => ['10', '20', '30']);
  assert.equal(n, 2);
  const lines = text.trim().split('\n');
  assert.equal(lines[0], 'Volume,SynapseID,LocationID,VikingX,VikingY,VikingZ,TypeHere,'
    + 'TagStatus,LabelDetails,VikingTags,SuggestedTag,PartnerID,PartnerLabel');
  assert.equal(lines[1], 'RC1,201,3,10,20,30,RibbonPost,inferred,inferred from pre,,Ribbon,555,CBb');
  assert.ok(lines[2].startsWith('RC1,203,5,,,,UntaggedPost,untagged,unlabelled,AC,'));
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
