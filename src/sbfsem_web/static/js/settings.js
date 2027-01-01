// The Settings tab (rebuilt in 2.86.0, the user's request of 2026-12-15): sections that
// fold (drawer.js), grouped by whose they are, the server's at the top right.
//
//   Your settings   the account (who is signed in, Sign out), rendering (a restored
//                   session with default renders; what to do with a cell its settings
//                   cannot build), how IPL depth is measured, and the layout's size tier
//                   (layout.js)
//   This browser    the page's build against the server's, clearing its cached files,
//                   and what it saved, with a reset
//   This server     its build, memory (with its last minutes), machine, cells, surfaces
//                   and builds by name, asked again every few seconds while the tab is
//                   shown; an admin's tools (clear its cached renders, replace its build
//                   processes, restart it): the server decides, through /api/admin/whoami
//   Volumes         each volume's scale, sections, transforms, correction, damaged
//                   sections and IPL, and their defaults for a Reviewer
//   Correction log  a line per loaded cell with its time (/api/correction-log), the
//                   annotations Viking's curve fit pulled and the outlines it moved, saved
//                   as .txt or .csv, and able to move into a window of its own (popout.js)
//   Activity        an admin's (2.94.0): who is asking the server what, live: a line per
//                   person, the builds each one started, and the latest requests
//                   (/api/admin/activity), asked every 2 s while it is open; since 2.96.0
//                   kept across restarts, with any past day kept (/api/admin/activity/history)
//                   and saved as .jsonl (/api/admin/activity/export)
//   Render speeds   Fast, Recommended and Best for each kind of cell (discs only, both,
//                   outlines only), as shipped or as a site admin set them (2.97.0,
//                   /api/render-speeds), and who changed them
//
// Each section's bar says whose it is (SCOPES, 2.94.0): yours, this browser's, or
// everyone's, as the user asked of the Correction log and the Volumes on 2026-12-15.
//
// The rules are pure and exported, so node can test them (tests/js/test_settings.mjs);
// SettingsPanel is the view, and touches the page only when it is shown.

import { sectionRanges } from './damaged.js';
import { MODE_LABELS, correctionSetting } from './regstatus.js';
import { FIELD_BY_KEY, DEFAULT_RENDER, knobSummary, normalizeRender } from './renderoptions.js';
import { techniqueWords } from './renderpanel.js';
import { Drawer, makeDrawer } from './drawer.js';
import { explain, helpOn, helpSign } from './helphover.js';
import {
  REGIONS, SPLIT, cleanLayout, defaultLayout, dropIndex, moveSection, readLayout, stepSection, withHeight, withSplit,
  writeLayout,
} from './settingslayout.js';
import { TIERS, TIER_LABELS, sizeText, tierText } from './layout.js';
import { MODE_LABELS as CELL_LIST_LABELS } from './celllist.js';
import { normalizePlacement, placementText } from './placement.js';
import { ALIGN_INTRO, AlignmentPanel, gridText } from './alignpanel.js';
import { readGrids } from './flatgrid.js';

/**
 * Everything this site keeps in the browser, by what it is for.  `keys` are
 * exact names, `prefixes` the start of a family of names; `keep` is shown and
 * never offered for a reset (the tab's id names its own saved session).
 * tests/unit/test_settings_storage.py fails when a key the scripts use is in
 * none of these, so a new one gets a name here the day it is written.
 */
export const STORAGE_GROUPS = [
  {
    id: 'session', label: 'Saved sessions',
    help: 'The cells, their renders and the view each tab brings back after a reload, and Render compare as '
      + 'each tab left it, its renders included (in the browser\'s database, not counted here)',
    // .own: a window opened for what someone sent writes its own slot only (2.98.0).
    keys: ['sbfsem.session.v1', 'sbfsem.restore.auto', 'sbfsem.session.v1.own'], prefixes: ['sbfsem.session.v1.tab.'],
  },
  {
    id: 'render-prefs', label: 'Render preferences',
    help: 'Whether a restored session starts with default renders, and whether a cell its settings cannot '
      + 'build is left unbuilt (Settings → Your settings → Rendering)',
    keys: ['sbfsem:expert-render', 'sbfsem:restore-defaults'],
  },
  {
    id: 'file-dialog', label: 'Save and Open windows',
    help: 'The size you dragged the Save on server and Open on server windows to, how their list is sorted, '
      + 'and the folder each was last in',
    keys: ['sbfsem:file-dialog'],
  },
  {
    id: 'ipl-method', label: 'IPL depth measured',
    help: 'Whether IPL depth is measured along the layers’ normals (the default) or straight along Z',
    keys: ['sbfsem:ipl-method'],
  },
  {
    id: 'render', label: 'Render defaults',
    help: 'The render settings you saved as defaults, for a new cell and for each technique',
    keys: ['sbfsem:startup-render', 'sbfsem:technique-defaults'],
  },
  {
    id: 'cell-renders', label: 'Remembered renders',
    help: 'This browser\'s copy of the renders you kept for single cells with Remember, which each later load '
      + 'of them starts from.  Signed in, they are kept on the server and come back at the next start: '
      + 'Reset to default forgets one everywhere',
    // sbfsem:server-copy:*: whose copy this is and whether a change waits to be sent (personalsync.js, 2.125.0).
    keys: ['sbfsem:cell-renders', 'sbfsem:server-copy:cell-renders'],
  },
  {
    id: 'named-renders', label: 'Named renders',
    help: 'This browser\'s copy of the renders you saved for single cells under names, with Save this render as… '
      + 'in a cell\'s Render list.  Signed in, they are kept on the server and come back at the next start: '
      + 'delete one in the Render list to let it go everywhere',
    // sbfsem:server-copy:*: whose copy this is and whether a change waits to be sent (personalsync.js, 2.119.0).
    keys: ['sbfsem:cell-named-renders', 'sbfsem:server-copy:named-renders'],
  },
  {
    id: 'layout', label: 'Layout',
    help: "The size tier, the cell list's mode, whether it is shown and how wide, the render options' level, whether "
      + 'they are open or in a window, and where that window was, which panels are folded, where '
      + 'panels in windows of their own were, and where the Settings tab’s sections are and how tall',
    // render-dock-height: the docked options' height, 2.56.0 to 2.60.0, cleared with the rest.
    // render-window-alive: when the options' window last said it holds them;
    // render-window-here (this tab's session): the options are in this tab's window (2.69.0).
    // layout-tier, cell-list and the panels' windows: 2.86.0; cell-list-mode: 2.106.0;
    // panel-windows-out (this tab's session): the panels in windows of their own, for its next page (2.109.0).
    // settings-layout: the Settings tab's sections, their heights and the columns' widths (settingslayout.js).
    // cell-pick: the cell list's quick picks open or folded, and Shown or Selected (cellpick.js, 2.166.0).
    // side-panels: Display & context and Render settings docked beside the list, and their split (sidepanels.js, 2.187.0).
    keys: ['sbfsem:sidebar-width', 'sbfsem:fullscreen-sidebar', 'sbfsem:render-panel', 'sbfsem:side-panels', 'sbfsem:layout-tier',
      'sbfsem:cell-list', 'sbfsem:cell-list-mode', 'sbfsem:panel-windows-out',
      'sbfsem:render-window', 'sbfsem:render-window-alive', 'sbfsem:render-window-here',
      'sbfsem:render-dock-height', 'sbfsem:render-level', 'sbfsem:settings-layout', 'sbfsem:cell-pick'],
    // drawer.js (2.85.0): each folding panel's open or folded, `sbfsem:drawer:<name>`; since 2.90.0
    // the Analyses cards, the controls hint and the marker table's too.
    prefixes: ['sbfsem:drawer:', 'sbfsem:panel-window:'],
  },
  { id: 'swatches', label: 'Saved colors', help: "The color picker's saved swatches", keys: ['sbfsem:swatches'] },
  {
    id: 'visualizations', label: 'Saved visualizations',
    help: 'This browser\'s copy of the looks you saved from a cell (its Look list).  Signed in, they are kept on '
      + 'the server and come back at the next start; signed out, save them to a file first to keep them',
    keys: ['sbfsem.visualizations.v1', 'sbfsem:server-copy:looks'],
  },
  {
    id: 'volume-query', label: 'Advanced Find',
    help: 'The Advanced Find tab: the search as you last left it, and the searches you saved by name',
    keys: ['sbfsem:volume-query', 'sbfsem:volume-queries'],
  },
  {
    id: 'correction-log', label: 'Correction log ratio',
    help: 'How many times wider a linked annotation must be for the Correction log to list a pull toward it',
    keys: ['sbfsem:correction-log-ratio'],
  },
  {
    id: 'strata', label: 'Stratification chart',
    help: 'The Stratification tab’s gridline step and what its PDF includes, as last chosen',
    keys: ['sbfsem:strata-ticks', 'sbfsem:strata-pdf'],
  },
  {
    id: 'volume-display', label: 'Flip Z per volume',
    help: 'Flip Z as you set it by hand on each volume; a volume you have not set starts from its own default (on for RC2)',
    keys: ['sbfsem:volume-display'],
  },
  {
    id: 'volume-placement', label: 'Volume placements',
    help: 'Where you placed each volume (moved, turned, scaled) in Display & context → Volumes; a volume you have not placed is drawn where it is placed for everyone, in its own frame unless a site admin set one',
    keys: ['sbfsem:volume-placement'],
  },
  {
    id: 'alignment-cells', label: 'Volume alignment cells and view',
    help: 'The cells on Settings → Volume alignment’s view, by volume (a site admin’s), and its switches: Orthographic, '
      + 'Axes, View cube, Bounds, Fade others, Side by side, and each volume’s Show and Opacity; clearing it empties '
      + 'the view and puts the switches back, and no placement changes',
    keys: ['sbfsem:alignment-cells', 'sbfsem:alignment-view'],
  },
  { id: 'connectivity', label: 'Connectivity query', help: 'The last query on the Connectivity tab', keys: ['sbfsem.connectivity.query'] },
  {
    id: 'synapse-distance', label: 'Synapse distance groups and colors',
    help: 'The groups you pasted into the Synapse distance card (per cell, the last 50) and the colors you chose for its groups (per volume)',
    keys: ['sbfsem:synapse-groups', 'sbfsem:synapse-colors'],
  },
  {
    id: 'partner-classes', label: 'Partner classes (label map)',
    help: 'The class you gave each partner label in the Input composition card (per volume), and the card\'s choices',
    keys: ['sbfsem:partner-classes', 'sbfsem:composition'],
  },
  {
    id: 'density-settings', label: 'Synapse density settings',
    help: 'The Synapse density and direction card\'s choices: the side, grouping, bins, map and where directions are measured from',
    keys: ['sbfsem:density'],
  },
  {
    id: 'compare-groups', label: 'Compare groups',
    help: 'The group you typed for each loaded cell (per volume and cell) and Compare groups\' choices: the grouping, the measures, the test, and whether its drawers are open',
    keys: ['sbfsem:cell-groups', 'sbfsem:compare-groups'],
  },
  {
    id: 'type-connectivity', label: 'Connectivity by type',
    help: 'The Connectivity by type card\'s choices: the grouping, what the matrix shows, the synapses a connection needs, and the shared partners\' side and group',
    keys: ['sbfsem:type-connectivity'],
  },
  {
    id: 'coupling', label: 'Gap-junction coupling',
    help: 'The Gap-junction coupling card\'s choice: group the partners by class or by label',
    keys: ['sbfsem:coupling'],
  },
  {
    id: 'motifs', label: 'Motifs',
    help: 'The Motifs card\'s choices: the grouping, the synapses a connection needs, the random networks and how many, and the share of synapses linked the comparison needs',
    keys: ['sbfsem:motifs'],
  },
  {
    id: 'mosaic', label: 'Mosaic',
    help: 'The Mosaic card\'s choices: the loaded cells or a label search (the label per volume), the window and its corners, the profile\'s bins and the random patterns',
    keys: ['sbfsem:mosaic'],
  },
  {
    id: 'synapse-check', label: 'Synapse check',
    help: 'The Synapse check card\'s thresholds: the sections a synapse needs, how near the cell, and how near a duplicate',
    keys: ['sbfsem:synapse-check'],
  },
  {
    id: 'axon-starts', label: 'Axon starts and Branches settings',
    help: 'Where you said each cell\'s axon starts (per volume and cell), left out of the Branches card and the Morphology card\'s field, and the Branches card\'s Sholl choices',
    keys: ['sbfsem:axon-starts', 'sbfsem:branches'],
  },
  {
    id: 'compare-settings', label: 'Render compare settings',
    help: 'Render compare as each person who signed in here last set it up: the panes, every layer and its options, and the toggles',
    keys: ['sbfsem:compare-settings'],
  },
  {
    id: 'compare-save', label: 'Render compare Save… downloads',
    help: 'Kept once this browser refused to write a saved Render compare where it was picked (File editing blocked for '
      + 'the site): Save… downloads since. Clear it to be asked where to save again',
    keys: ['sbfsem:compare-save'],
  },
  {
    id: 'error-display', label: 'Error map look',
    help: 'How every error map is drawn, in Render compare and the 3D render (the legend\'s Display panel), and the '
      + '3D render\'s error legend: Hide within, the scale typed, the open panel and how much of it shows',
    keys: ['sbfsem:error-display', 'sbfsem:render-error'],
  },
  {
    id: 'report', label: 'Report options',
    help: 'Render compare’s report: the viewpoints, sign, paper and what to include, as last chosen',
    keys: ['sbfsem:compare-report'],
  },
  {
    id: 'registrations', label: 'Registrations choice',
    help: 'Render compare’s Registrations…: the registrations ticked and where they go, as last set up',
    keys: ['sbfsem:compare-registrations'],
  },
  { id: 'dropdowns', label: 'Dropdown lists', help: 'Whether dropdowns open as the page’s own lists', keys: ['sbfsem:select-lists'] },
  {
    id: 'viking', label: 'Viking programs',
    help: 'Which Viking programs Open in Viking has seen answer, and the one chosen in this tab',
    keys: ['sbfsem.vikingClients', 'sbfsem.vikingChoice'],
  },
  { id: 'tab', label: 'This tab’s id', help: 'Names the tab’s own saved session; kept', keys: ['sbfsem.tab'], keep: true },
  { id: 'note', label: 'Settings note', help: 'What this tab did just before its last reload; kept', keys: ['sbfsem.settings.note'], keep: true },
  {
    id: 'stale-reload', label: 'Old page reload',
    help: 'The server build this tab reloaded itself for, after the browser showed an older page from its cache, so it reloads once and not again; kept',
    keys: ['sbfsem:stale-reload'], keep: true,
  },
];

const OTHER = { id: 'other', label: 'Other', help: 'Saved by this site under names this list does not know' };

/** The group a key belongs to, or the catch-all. */
export function groupOf(key) {
  for (const group of STORAGE_GROUPS) {
    if ((group.keys || []).includes(key)) return group;
    if ((group.prefixes || []).some((p) => key.startsWith(p))) return group;
  }
  return OTHER;
}

/** Every key of a Storage-like object, which may be absent or throw (a private window). */
function entries(store, area) {
  const out = [];
  if (!store) return out;
  try {
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i);
      if (key == null) continue;
      const value = store.getItem(key) ?? '';
      // UTF-16, as the browser counts its quota.
      out.push({ area, key, bytes: 2 * (key.length + value.length) });
    }
  } catch { /* blocked storage: nothing to list */ }
  return out;
}

/**
 * What the browser holds for this site, grouped: `[{ id, label, help, keep,
 * items: [{ area, key, bytes }], bytes }]`, in the order of STORAGE_GROUPS with
 * the unknown names last.  Groups with nothing saved are left out.
 */
export function inventory({ local = null, session = null } = {}) {
  const all = [...entries(local, 'local'), ...entries(session, 'session')];
  const groups = new Map();
  for (const item of all) {
    const group = groupOf(item.key);
    if (!groups.has(group.id)) {
      groups.set(group.id, { id: group.id, label: group.label, help: group.help,
        keep: Boolean(group.keep), items: [], bytes: 0 });
    }
    const row = groups.get(group.id);
    row.items.push(item);
    row.bytes += item.bytes;
  }
  const order = [...STORAGE_GROUPS.map((g) => g.id), OTHER.id];
  return [...groups.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Remove the items of the chosen groups (never a kept one); the number removed. */
export function resetGroups(rows, chosen, { local = null, session = null } = {}) {
  const stores = { local, session };
  let removed = 0;
  for (const row of rows) {
    if (row.keep || !chosen.has(row.id)) continue;
    for (const item of row.items) {
      try {
        stores[item.area]?.removeItem(item.key);
        removed += 1;
      } catch { /* blocked: leave it */ }
    }
  }
  return removed;
}

/** The build a page was loaded as: the `?v=` its own module was fetched with. */
export function pageAssets(moduleUrl) {
  try {
    return new URL(moduleUrl).searchParams.get('v') || '';
  } catch {
    return '';
  }
}

/**
 * This page's build against the one the server serves (CLAUDE.md ground rule 7:
 * the first question when "the bug is still there").
 */
export function buildCheck(page, server) {
  if (!server) return { state: 'unknown', text: 'The server did not answer, so the builds cannot be compared.' };
  if (!page) return { state: 'unknown', text: `The server serves ${server.assets}; this page could not tell which build it is.` };
  if (page === server.assets) return { state: 'same', text: `This page is the build the server serves (${page}).` };
  return {
    state: 'differs',
    text: `This page was loaded as ${page}, and the server now serves ${server.assets}. `
      + 'Reload; if it stays the old build, clear cached files below.',
  };
}

/** Where this browser keeps which build a stale page reloaded itself for (sessionStorage). */
export const STALE_RELOAD_KEY = 'sbfsem:stale-reload';

/**
 * Whether the page was shown from the browser's own copy rather than asked of the
 * server: a tab the browser restored, or Back.  `nav` is the page's
 * PerformanceNavigationTiming.  A copy is used as it is, even one the server
 * marked to be checked first (`no-cache`), and nothing came over the network
 * for it: no bytes.
 */
export function fromBrowserCache(nav) {
  if (!nav) return false;
  return nav.transferSize === 0 || nav.type === 'back_forward';
}

/**
 * What a page does on starting when it may be a build the server no longer
 * serves (2026-10-22).  `page`: its own build (pageAssets); `server`: the
 * server's /api/build answer; `fromCache`: fromBrowserCache; `tried`: the
 * server build it already reloaded itself for, in this tab.
 *
 * A browser that shows a page from its own copy runs that copy's code, and the
 * redeploy watch only compares the server's answers with each other, so such a
 * page never offered a reload: the GraphApp tab of 2.28.0 was missing from a
 * restored tab the day after.  It reloads itself once ('reload'), and if that
 * still comes back old (a cache between it and the server) says so ('banner').
 * A page the server just sent is left alone (null): its build can differ from
 * /api/build's only on a dev server whose files changed after it started, or
 * while a deploy is installing, which the watch then sees as a restart.
 */
export function staleStart({ page, server, fromCache, tried = null }) {
  if (!page || !server?.assets || page === server.assets || !fromCache) return null;
  return tried === server.assets ? 'banner' : 'reload';
}

export function formatBytes(n) {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n < 1024) return `${n} B`;
  const units = ['kB', 'MB', 'GB', 'TB'];
  let value = n / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${value >= 100 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

export function formatDuration(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const s = Math.max(0, Math.round(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d} d ${h} h`;
  if (h) return `${h} h ${m} min`;
  if (m) return `${m} min ${s % 60} s`;
  return `${s} s`;
}

/** How long the page waits for a restarted server before saying it has not come back. */
export const RESTART_WAIT_S = 120;

/**
 * Where a restart stands, from the instance it was asked of and the server's
 * latest answer to /api/build (null while it is down).
 */
export function restartPhase(beforeInstance, answer, elapsedS, limitS = RESTART_WAIT_S) {
  if (answer && answer.instance && answer.instance !== beforeInstance) return 'back';
  if (elapsedS >= limitS) return 'timeout';
  return answer ? 'stopping' : 'down';
}

/** The machine in a line: "4 cores · load 0.31 / 0.40 / 0.52 · 12,034 of 15,622 MB free". */
export function machineText(machine) {
  if (!machine) return '—';
  const parts = [];
  if (machine.cpus) parts.push(plural(machine.cpus, 'core'));
  if (machine.load) parts.push(`load ${machine.load.map((v) => v.toFixed(2)).join(' / ')}`);
  if (machine.memory_free_mb != null && machine.memory_total_mb != null) {
    parts.push(`${machine.memory_free_mb.toLocaleString('en-US')} of ${machine.memory_total_mb.toLocaleString('en-US')} MB free`);
  }
  return parts.join(' · ') || '—';
}

/** The builds running and waiting, by name: one line each, oldest first. */
export function activeBuildLines(builds) {
  return (builds?.active || []).map((j) => {
    const what = j.kind === 'mesh' ? '' : ` (${j.kind})`;
    const state = j.status === 'running'
      ? `running ${formatDuration(j.seconds)}${j.stage ? `: ${j.stage}` : ''}`
      : `waiting ${formatDuration(j.seconds)}${j.waiting === 'memory' ? ' for memory'
        : j.waiting === 'machine' ? ' for the machine' : ''}`;
    const who = (j.users || []).length ? ` · ${j.users.join(', ')}` : '';
    return { text: `${j.label || 'a build'}${what} · ${state}${who}`, title: `About ${j.weight_mb} MB at its peak`, status: j.status };
  });
}

/** The server in a few words, for its folded line. */
export function serverSummary(status) {
  if (!status) return '';
  const builds = status.builds || {};
  const memory = status.service_memory_bytes ?? status.memory?.process_rss_bytes;
  return [status.version, status.uptime_s != null ? `up ${formatDuration(status.uptime_s)}` : '',
    memory != null ? formatBytes(memory) : '',
    status.builds ? `${builds.running ?? 0} building, ${builds.queued ?? 0} waiting` : '']
    .filter(Boolean).join(' · ');
}

/** The points of a small line chart of `values` in a `width` x `height` box ('x,y x,y …'). */
export function sparkPoints(values, width, height) {
  const finite = values.filter(Number.isFinite);
  if (finite.length < 2) return '';
  const lo = Math.min(...finite);
  const hi = Math.max(...finite);
  const span = hi - lo || 1;
  const step = width / (values.length - 1);
  return values.map((v, i) => (Number.isFinite(v)
    ? `${(i * step).toFixed(1)},${(height - 1 - ((v - lo) / span) * (height - 2)).toFixed(1)}` : null))
    .filter(Boolean).join(' ');
}

/** The rows of the server card, from /api/admin/status. */
export function serverRows(status) {
  const mem = status.memory || {};
  const disk = status.disk_cache;
  const answers = status.answers_cache;
  const pool = status.pool || {};
  const builds = status.builds || {};
  const serviceMemory = status.service_memory_bytes ?? mem.process_rss_bytes;
  return [
    ['Version', `${status.version} · assets ${status.assets}`],
    ['Instance', `${status.instance} · up ${formatDuration(status.uptime_s)} · pid ${status.pid}`
      + (status.supervised ? ' · run by systemd' : ' · not run by systemd')],
    ['Started', status.started_at ? localStamp(new Date(status.started_at * 1000).toISOString()) : '—'],
    ['Memory', status.service_memory_bytes != null
      ? `${formatBytes(serviceMemory)} for the service and its build processes`
      : `${formatBytes(serviceMemory)} for this process`],
    ['Machine', machineText(status.machine)],
    ['Cells', `${mem.neurons_loaded ?? '—'} loaded · ${mem.copies_held ?? '—'} copies · `
      + `${(mem.annotations_held ?? 0).toLocaleString('en-US')} annotations`],
    ['Surfaces in memory', `${mem.meshes_cached ?? '—'} of ${mem.mesh_cache_limit ?? '—'} · ${formatBytes(mem.mesh_bytes)}`
      + (mem.mesh_cache_limit_bytes != null ? ` of ${formatBytes(mem.mesh_cache_limit_bytes)}` : '')],
    ['Surfaces on disk', disk ? `${disk.files.toLocaleString('en-US')} files · ${formatBytes(disk.bytes)} `
      + `of ${formatBytes(disk.budget_bytes)}` : 'no disk cache'],
    ['Viking answers on disk', answers ? `${answers.files.toLocaleString('en-US')} files · ${formatBytes(answers.bytes)} `
      + (answers.budget_bytes != null ? `of ${formatBytes(answers.budget_bytes)}` : '· no limit') : 'no disk cache'],
    ['Build processes', pool.build_processes
      ? `${pool.build_processes} · ${pool.pool_running ? 'running' : 'not started'} · `
        + `replaced ${pool.pool_recycles} time${pool.pool_recycles === 1 ? '' : 's'} for memory`
      : 'none: builds run in the server process'],
    ['Builds', `${builds.running ?? 0} running · ${builds.queued ?? 0} queued · `
      + `${builds.gate_waits ?? 0} waits for memory (longest ${builds.gate_wait_max_s ?? 0} s)`],
  ];
}

// -- render preferences ---------------------------------------------------------------
// "Expert render mode" until 2.86.0.  The render options gained levels of their own,
// Simple to Expert (2.56.0), and the two Experts meant different things, so the
// choice is named for what it does.  The key and its '1' are as they were.

/** Where the choice is kept in this browser: '1' leaves a cell unbuilt; anything else, or nothing, falls back. */
export const EXPERT_RENDER_KEY = 'sbfsem:expert-render';

/** What may happen to a cell its render settings cannot build: `[value, label]`. */
export const FAILURE_CHOICES = Object.freeze([
  ['fallback', 'Build it with settings that work (default)'],
  ['mark', 'Leave it unbuilt and mark its settings'],
]);

/** The choice's hover help. */
export const FAILURE_HELP = 'What happens when a cell cannot be built with its render settings (a Closed curve '
  + 'too fine for the server, settings that make no surface).\n\n'
  + 'Build it with settings that work (the default): it is built again with the next settings that draw it (the '
  + "technique's defaults, Voxel remesh, Hybrid, then Closed curve), keeps the first that does until its "
  + 'annotations change, and a notice says what changed, with a button to build it as set after all.\n\n'
  + 'Leave it unbuilt and mark its settings: the settings are built exactly as set. A cell they cannot build '
  + 'is left without a surface, and its render options mark the settings to change (black, red text) with '
  + 'ways to fix them, best first.';
// Kept for the code and pages that knew it by its old name.
export const EXPERT_RENDER_HELP = FAILURE_HELP;

/** Where the restored session's renders are chosen in this browser: 'own' or 'all' (nothing: as saved). */
export const RESTORE_KEY = 'sbfsem:restore-defaults';

/**
 * How Restore builds a session's cells (2.86.0, the user's request of 2026-12-15):
 * 'off' as they were saved, 'own' as a cell newly loaded starts (its remembered or
 * attached render, else the defaults), 'all' with the defaults even then.
 */
export function restoreDefaults(store) {
  let value = null;
  try { value = store?.getItem(RESTORE_KEY) ?? null; } catch { /* refused */ }
  return value === 'own' || value === 'all' ? value : 'off';
}

/** Keep the restore choice ('off' as nothing); false when this browser will not keep it. */
export function setRestoreDefaults(store, mode) {
  try {
    if (mode === 'own' || mode === 'all') store.setItem(RESTORE_KEY, mode);
    else store.removeItem(RESTORE_KEY);
    return true;
  } catch {
    return false;
  }
}

/**
 * What a restore builds each cell with: 'saved' (as the session saved it), 'start' (as a
 * cell newly loaded starts: its remembered or attached render, else the defaults) or
 * 'defaults'.  A workspace or a file opened (`workspace`) and the reload the page asked
 * for itself (`automatic`: a new version deployed, a reset in Settings) always come back
 * as saved: they are the work a person kept, or the same visit going on.
 */
export function restoreRenderChoice(mode, { workspace = false, automatic = false } = {}) {
  if (workspace || automatic) return 'saved';
  if (mode === 'all') return 'defaults';
  if (mode === 'own') return 'start';
  return 'saved';
}

/** The restore choice's hover help: how it meets the renders kept for cells and the files. */
export const RESTORE_HELP = 'On: Restore, when you come back to the site, builds each cell with the default render '
  + 'settings, which are quick to build, instead of the settings it had when the session was saved. A cell with a '
  + 'render of its own (one kept for it with Remember in its render options, or one attached to it on the server) '
  + 'still starts with that, unless the second box is ticked too.\n\n'
  + 'Only the render settings change: the cells, their colors, opacity and visibility, and the view come back as '
  + 'saved. The session is saved with the defaults from then on; to keep a cell\'s own settings for every load, '
  + 'Remember them.\n\n'
  + 'Never changed: a workspace opened with Files → Open…, a Render compare file opened with Open…, and the '
  + 'reload after a new version is deployed or after a reset here. They come back exactly as saved.\n\n'
  + 'The defaults are your startup default (Set as startup default in the render options), else the app\'s '
  + '(Voxel remesh), seeded for what each cell\'s annotations can render.';

/** The restore choice in a few words, for the section's folded line. */
export function restoreWords(mode) {
  return { off: 'restores as saved', own: 'restores with defaults', all: 'restores with defaults for every cell' }[mode]
    || 'restores as saved';
}

/** The cell list's modes' hover help (2.106.0, the layout audit's R3). */
export const CELL_LIST_HELP = 'Where the cell list goes. Beside the view (docked) takes its own column; ◀ hides it '
  + 'to a strip down the left edge. Over the view, it floats see-through over the left of the page, and ◀, a '
  + 'click in the view or on a tab, or Esc folds it to a rail: a chip per cell, its eye and its number (a click '
  + 'on the number opens that cell\'s panel). Auto, the default, puts it over the view at the Compact size and '
  + 'beside it otherwise. The pin beside ◀ chooses too.';

/** The size tier's hover help. */
export const TIER_HELP = 'How the page is laid out for the room it has. Auto, the default, follows the window\'s '
  + 'size in CSS px, which counts the system\'s scaling and the browser\'s zoom: Compact below 1280 × 760 (either '
  + 'way), Spacious from 1800 × 1000, Regular between. The tier decides which panels start folded (open at '
  + 'Spacious) and how tight the tab row and toolbars are. A panel you open or fold stays as you left it.';

// -- how IPL depth is measured ------------------------------------------------------

/** Where the IPL depth method is kept in this browser (nothing: the default). */
export const IPL_METHOD_KEY = 'sbfsem:ipl-method';

/** The methods, as the schema names them (`[value, label]`), and the viewer's default. */
export const IPL_METHOD_CHOICES = FIELD_BY_KEY.ipl_method.choices;
export const IPL_METHOD_DEFAULT = FIELD_BY_KEY.ipl_method.appDefault;

/** The control's hover help: what each method measures, and what it changes. */
export const IPL_METHOD_HELP = 'How a depth in the IPL is measured, for the Stratification tab and its '
  + 'files, Color by IPL depth and Clip IPL.\n\n'
  + 'Along the layers’ normals (the default): from the nearest point of the fitted INL surface and of '
  + 'the GCL surface, so the depth is a distance from the INL and the IPL’s thickness is measured '
  + 'square to the layers, wherever they tilt.\n\n'
  + 'Straight along Z (MATLAB’s column): between the two surfaces’ heights above and below the point, '
  + 'as SBFSEM-tools did before 2.31.0. A tilted IPL reads thicker this way by 1/cos(tilt); the '
  + 'depth as a percent of the IPL moves by about 1 % or less for 95 % of points.';

/** The IPL depth method kept in this browser, or the default (`store`: localStorage, or null). */
export function iplMethod(store) {
  let kept = null;
  try { kept = store?.getItem(IPL_METHOD_KEY) ?? null; } catch { kept = null; }
  return IPL_METHOD_CHOICES.some(([value]) => value === kept) ? kept : IPL_METHOD_DEFAULT;
}

/** Keep the IPL depth method (the default is kept as nothing); false when this browser will not keep it. */
export function setIplMethod(store, method) {
  try {
    if (method === IPL_METHOD_DEFAULT) store.removeItem(IPL_METHOD_KEY);
    else store.setItem(IPL_METHOD_KEY, method);
    return true;
  } catch {
    return false;
  }
}

/** Whether expert render mode is on in this browser (`store`: localStorage, or null: off). */
export function expertRender(store) {
  try { return store?.getItem(EXPERT_RENDER_KEY) === '1'; } catch { return false; }
}

/** Keep expert render mode on or off; false when this browser will not keep it. */
export function setExpertRender(store, on) {
  try {
    if (on) store.setItem(EXPERT_RENDER_KEY, '1');
    else store.removeItem(EXPERT_RENDER_KEY);
    return true;
  } catch {
    return false;
  }
}

// -- the correction log ----------------------------------------------------------

/** Where the Correction log's ratio is kept in this browser. */
export const RATIO_KEY = 'sbfsem:correction-log-ratio';
/** The server's limits, until it has said its own (/api/correction-log answers them). */
export const RATIO_LIMITS = Object.freeze({ min: 1, max: 50, fallback: 4 });

/**
 * The ratio typed in the box, as a number within the limits; `null` when the
 * text is not a number at all (the box then says so and the last good value holds).
 */
export function parseRatio(text, { min = RATIO_LIMITS.min, max = RATIO_LIMITS.max } = {}) {
  const value = Number(String(text ?? '').trim().replace(/[×x]$/i, ''));
  if (String(text ?? '').trim() === '' || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, value));
}

/** The ratio this browser keeps for the log (`store`: localStorage, or null), else the default. */
export function savedRatio(store) {
  let text = '';
  try { text = store?.getItem(RATIO_KEY) ?? ''; } catch { /* refused: the default */ }
  return parseRatio(text) ?? RATIO_LIMITS.fallback;
}

/** A ratio as the log writes it: 13.4×, 4×, ∞ for a zero-width annotation. */
export function formatRatio(ratio) {
  if (ratio == null || !Number.isFinite(ratio)) return '∞';
  return `${ratio >= 10 ? ratio.toFixed(0) : String(Number(ratio.toFixed(1)))}×`;
}

const um = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '—');

/** One pull in words: a log row's hover, and an ID's in the cell panel. */
export function pullTitle(p) {
  const moved = p.moved_with?.length ? `; ${p.moved_with.join(', ')} moved with it` : '';
  return `Location ${p.location_id} (r ${um(p.r_um)} µm, section ${p.z}) moved ${um(p.move_um)} µm, `
    + `cos ${um(p.cos)} toward ${p.neighbor_id} (r ${um(p.neighbor_r_um)} µm, ${um(p.distance_um)} µm away): `
    + `${um(p.frac)} of the way there${moved}`;
}

/** When the server lists an outline, until it has said its own (/api/correction-log answers it). */
export const OUTLINE_RULE = Object.freeze({ min_move_um: 0.25, min_overlap: 0.8, min_off_share: 0.2 });

/** Why an outline moved off its linked outlines, as the log's Why column says it and its hover explains it. */
export const OUTLINE_CAUSES = Object.freeze({
  shape: { word: 'shape', help: 'It moved toward a linked outline whose centroid steps away from its own because '
    + 'that outline’s shape changes (it takes in a lobe or the base of a branch): slid by that step, the two would '
    + 'overlap less, not more. Viking’s curve fit takes the centroid as a point of the process.' },
  slide: { word: 'slide', help: 'It moved toward a linked outline that is this one displaced (slid by the step '
    + 'between their centroids they would overlap more), yet the move lowered its overlap with all its linked outlines.' },
  other: { word: 'other', help: 'No linked outline’s centroid lies the way it moved and as far: the fit carried it '
    + 'along with other annotations of the process (often one it pulled toward a much wider annotation).' },
});

const share = (value, digits = 2) => (Number.isFinite(value) ? value.toFixed(digits) : '—');
/** An overlap: three places, as a soma's outline loses little of it when it moves. */
const overlap = (value) => share(value, 3);

/** One outline moved off its linked outlines in words: a log row's hover, and an ID's in the cell panel. */
export function outlineTitle(m) {
  const why = m.cause === 'shape'
    ? `; toward ${m.neighbor_id} (section ${m.neighbor_z}), whose centroid sits ${um(m.step_um)} µm away though `
      + `the two overlap ${overlap(m.overlap_neighbor)} (${overlap(m.overlap_slid)} slid by that step): a change of shape, not of place`
    : m.cause === 'slide'
      ? `; toward ${m.neighbor_id} (section ${m.neighbor_z}, ${um(m.step_um)} µm away), which it would overlap `
        + `${overlap(m.overlap_slid)} slid by that step (${overlap(m.overlap_neighbor)} as drawn)`
      : `; toward no linked outline’s centroid (the nearest in direction, ${m.neighbor_id}, is ${um(m.step_um)} µm `
        + `away at cos ${um(m.cos)}): carried along with the process`;
  return `Location ${m.location_id} (r ${um(m.r_um)} µm, section ${m.z}) moved ${um(m.move_um)} µm off the `
    + `${m.n_linked === 1 ? 'outline' : `${m.n_linked} outlines`} linked to it: overlap ${overlap(m.overlap_traced)} where `
    + `Viking draws it, ${overlap(m.overlap_moved)} moved, ${share(m.off_share)} of the way off${why}`;
}

/**
 * The log as the card draws it: one entry per checked cell, in the server's
 * order, with its heading and its rows' texts, and the cells that were not
 * checked, apart.  `volumeName(source)` names a volume as the page does.
 */
export function correctionLogView(log, { volumeName = (s) => s } = {}) {
  const ratio = log?.ratio ?? RATIO_LIMITS.fallback;
  const checked = [];
  const unchecked = [];
  for (const cell of log?.cells || []) {
    const mode = MODE_LABELS[cell.mode] || cell.mode;
    const base = { source: cell.source, cellId: cell.neuron_id, copy: cell.copy_tag, mode,
      volume: volumeName(cell.source), service: cell.service_version || '', at: cell.checked_utc || null };
    if (!cell.checked) {
      unchecked.push({ ...base, note: cell.note || 'Not checked' });
      continue;
    }
    const n = cell.pulls.length;
    const near = cell.n_next_to_wider;
    checked.push({
      ...base,
      summary: n
        ? `${n} of the ${near} moved annotation${near === 1 ? '' : 's'} next to one ${formatRatio(ratio)} as wide or wider `
          + `${n === 1 ? 'was' : 'were'} pulled toward it`
        : `None pulled: ${near} moved annotation${near === 1 ? '' : 's'} next to one ${formatRatio(ratio)} as wide or wider, `
          + `none moved toward it by more than its diameter`,
      rows: cell.pulls.map((p) => ({
        locationId: p.location_id,
        z: String(p.z),
        r: um(p.r_um),
        move: um(p.move_um),
        neighborId: p.neighbor_id,
        neighborR: um(p.neighbor_r_um),
        ratio: formatRatio(p.ratio),
        frac: um(p.frac),
        distance: um(p.distance_um),
        movedWith: [...(p.moved_with || [])],
        title: pullTitle(p),
      })),
      outlines: outlinesOf(cell),
    });
  }
  return { ratio, checked, unchecked };
}

const two = (n) => String(n).padStart(2, '0');

/** "2026-12-15 14:03:21", local, from an ISO time; '—' for none. */
export function localStamp(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(+d)) return '—';
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} `
    + `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** A note's first clause: the log's line says it, its hover the rest. */
export function firstClause(note) {
  const text = String(note || '');
  const cut = text.indexOf(';');
  return cut > 0 ? text.slice(0, cut) : text;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The log as lines, one per copy of a cell, oldest first (2.86.0: the user asked for
 * times and lines): `{ at, volume, source, cellId, copy, mode, service, checked, result,
 * title, pulls, off }`.  `at` is when the copy was corrected here (UTC ISO, or null).
 */
export function logLines(view) {
  const line = (c, checked, result, title) => ({
    at: c.at || null, volume: c.volume, source: c.source, cellId: c.cellId, copy: c.copy, mode: c.mode,
    service: c.service, checked, result, title,
    pulls: checked ? c.rows.length : 0, off: checked ? c.outlines.rows.length : 0,
  });
  const lines = [
    ...view.checked.map((c) => line(c, true,
      `${plural(c.rows.length, 'pull')} toward a wider annotation, ${plural(c.outlines.rows.length, 'outline')} moved off`,
      [c.summary, c.outlines.summary].filter(Boolean).join('. '))),
    ...view.unchecked.map((c) => line(c, false, firstClause(c.note), c.note)),
  ];
  return lines.sort((a, b) => (a.at || '').localeCompare(b.at || '')
    || a.volume.localeCompare(b.volume) || a.cellId - b.cellId);
}

/**
 * The log as a text file: a heading, one aligned line per copy with its time in UTC,
 * and every pull and outline of the checked cells.  `now` a Date; `where` the site;
 * `server` its version.
 */
export function logText(view, { now = new Date(), where = '', server = '' } = {}) {
  const lines = logLines(view);
  const cols = [
    ['Time (UTC)', (l) => l.at || '—'],
    ['Volume', (l) => l.volume],
    ['Cell', (l) => `c${l.cellId}`],
    ['Copy', (l) => l.copy],
    ['Correction', (l) => l.mode],
    ['Result', (l) => (l.checked ? l.result : l.title)],
  ];
  const widths = cols.slice(0, -1).map(([name, get]) => Math.max(name.length, ...lines.map((l) => String(get(l)).length)));
  const row = (cells) => cells.map((c, i) => (i < widths.length ? String(c).padEnd(widths[i]) : c)).join('  ');
  const out = [
    'SBFSEM-pytools correction log',
    `Saved ${localStamp(now.toISOString())} (${now.toISOString().replace(/\.\d{3}Z$/, 'Z')})`
      + `${where ? ` from ${where}` : ''}${server ? `, server ${server}` : ''}`,
    `Listed: annotations pulled toward a linked one at least ${formatRatio(view.ratio)} as wide`,
    NO_FIT_NOW,
    '',
    row(cols.map(([name]) => name)),
    ...lines.map((l) => row(cols.map(([, get]) => get(l)))),
  ];
  for (const c of view.checked) {
    if (!c.rows.length && !c.outlines.rows.length) continue;
    out.push('', `c${c.cellId} (${c.volume}, ${c.mode}, copy ${c.copy}): ${c.summary}`);
    for (const r of c.rows) {
      out.push(`  ${r.locationId} on Z ${r.z}: r ${r.r} µm, moved ${r.move} µm toward ${r.neighborId} `
        + `(r ${r.neighborR} µm, ${r.ratio}), ${r.frac} of the way`
        + (r.movedWith.length ? `, with ${r.movedWith.join(', ')}` : ''));
    }
    if (c.outlines.rows.length) out.push(`  ${c.outlines.summary}`);
    for (const r of c.outlines.rows) {
      out.push(`  outline ${r.locationId} on Z ${r.z}: moved ${r.move} µm, overlap ${r.overlap}, off ${r.off}, `
        + `toward ${r.neighborId} by ${r.step} µm (${r.cause})`);
    }
  }
  return `${out.join('\n')}\n`;
}

const csvCell = (v) => {
  const text = v == null ? '' : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The log's lines as a .csv: one row per copy, its time in UTC. */
export function logCsv(view) {
  const head = ['time_utc', 'volume', 'source', 'cell', 'copy', 'correction', 'service', 'checked', 'pulls',
    'outlines_moved_off', 'result'];
  const rows = logLines(view).map((l) => [l.at || '', l.volume, l.source, l.cellId, l.copy, l.mode, l.service,
    l.checked ? 'yes' : 'no', l.pulls, l.off, l.checked ? l.result : l.title]);
  return `${[head, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')}\n`;
}

/** The log in a few words, for its folded line. */
export function logSummary(view) {
  const lines = logLines(view);
  if (!lines.length) return 'no cell loaded on this server';
  const checked = lines.filter((l) => l.checked).length;
  const latest = lines.map((l) => l.at).filter(Boolean).pop();
  return `${plural(lines.length, 'cell')} · ${checked} checked`
    + (latest ? ` · latest ${localStamp(latest)}` : '');
}

/** A checked cell's outlines moved off their linked outlines: its summary and rows. */
function outlinesOf(cell) {
  const moves = cell.outline_moves || [];
  const n = moves.length;
  const tested = cell.n_outlines_moved ?? 0;
  const linked = cell.n_outlines ?? 0;
  const summary = !linked ? ''
    : n ? `${n} of the ${tested} traced outline${tested === 1 ? '' : 's'} moved by the rule’s distance or more `
      + `${n === 1 ? 'was' : 'were'} moved off the outlines linked to ${n === 1 ? 'it' : 'them'} (${linked} linked in all)`
      : `None moved off: ${tested} of the ${linked} linked traced outline${linked === 1 ? '' : 's'} moved by the rule’s `
        + 'distance or more, none away from where it overlaps its linked ones';
  return {
    summary,
    rows: moves.map((m) => ({
      locationId: m.location_id,
      z: String(m.z),
      r: um(m.r_um),
      move: um(m.move_um),
      overlap: `${overlap(m.overlap_traced)} → ${overlap(m.overlap_moved)}`,
      off: share(m.off_share),
      neighborId: m.neighbor_id,
      step: um(m.step_um),
      cause: OUTLINE_CAUSES[m.cause]?.word || m.cause,
      causeHelp: OUTLINE_CAUSES[m.cause]?.help || '',
      title: outlineTitle(m),
    })),
  };
}

/** The rule in words: the log's card and the cell panel's hover say it. */
export function outlineRuleText(rule = OUTLINE_RULE) {
  return `Listed when the correction moved a traced outline ${rule.min_move_um} µm or more, where Viking draws it `
    + `at least ${Math.round(rule.min_overlap * 100)} % of it (of the smaller of two) overlaps the outlines linked to it, `
    + `and the move took it at least ${rule.min_off_share} of the way off them: the overlap it lost, as a share of `
    + 'what the same move takes from a circle of its area lying on a copy of itself.';
}

/**
 * Why the log lists no cell corrected now: Viking's service no longer runs the fit (2026-10-27).
 * Said again in 2.94.0 after the user read the cell's ticked "Viking's section correction" as
 * the fit still on (2026-12-15): it names the switch, says what it is now and when the fit went.
 */
export const NO_FIT_NOW = 'Viking’s corrections service stopped running its curve fit on 2026-10-27 (service '
  + '1.5.0), and this viewer has not asked for it since 2.42.0. This log looks for one flaw of that fit: it pulled '
  + 'a thin process toward a much wider annotation linked to it. The section correction cells get now, '
  + '“Viking’s section correction” in each cell’s Registration section (its chip says “residual field”), is '
  + 'Viking’s residual field alone, with no curve fit, so those cells are listed here as not checked. Only a cell '
  + 'read from a file saved under Curve fit or Field + fit before then is checked.';

/** What of it stays on the page: that the correction cells get now is not the fit (his misreading, above). */
export const NO_FIT_LINE = 'Viking stopped running its curve fit on 2026-10-27. The section correction cells get now '
  + 'does not use it, so they are listed here as not checked.';

/** What *Wider by at least* is: its label's hover. */
export const RATIO_HELP = 'Wider by at least: a pull is listed only when the annotation it moved toward is at least '
  + 'this many times as wide as the one it moved. It sets only what this log (and a cell’s pull list) shows, and '
  + 'only a cell corrected with the curve fit has pulls; it does not change Viking’s correction, which takes no '
  + `such setting. Default ${RATIO_LIMITS.fallback}×; kept in this browser.`;

/** What the pull line's hover says about the bug (the log's card says it at more length). */
export const PULLS_HELP = 'Viking’s section correction (Curve fit, or Field + fit) takes a soma’s or a large '
  + 'outline’s center as a point of the process, so a thin process leaving it is pulled toward that center: '
  + 'halfway when its neighbors are a section either side, a third, two thirds or three quarters of the way when '
  + 'they are not. These annotations moved toward a linked one at least this many times as wide, by more than '
  + 'their diameter and not past it. The ratio is the Settings tab’s Correction log’s, kept in this browser; it '
  + 'changes what is listed, not Viking’s correction. Click an ID to select it in the 3D view.';

/** What the outline line's hover says (the log's card says it at more length). */
export function outlinesHelp(rule = OUTLINE_RULE) {
  return 'Viking’s section correction (Curve fit, or Field + fit) takes a traced outline’s centroid as a point of '
    + 'the process, so where an outline takes in a lobe or the base of a branch its centroid steps sideways though '
    + 'its membrane does not, and the fit moves the next outline toward that step; others it carries along with the '
    + 'annotations around them. These outlines lined up with the outlines linked to them where Viking draws them, '
    + `and the correction moved them off. ${outlineRuleText(rule)} Click an ID to select it in the 3D view; `
    + 'the Settings tab’s Correction log lists them all, with their numbers.';
}

/** How many of a cell's outline IDs its panel shows; the Settings tab's log lists the rest. */
export const OUTLINE_IDS_SHOWN = 12;
/** How many of a cell's outline rows the log shows before "Show all". */
export const OUTLINE_ROWS_FOLDED = 10;

/**
 * A cell's own pulls and outlines moved off (`GET /neurons/{source}/{id}/correction-pulls`)
 * as its Position shift section shows them: `count` for the section's summary, `line`
 * before the pulls' IDs, one `{ locationId, title }` per pull, and `outlines`: its
 * `line`, the first {@link OUTLINE_IDS_SHOWN} IDs and how many `more`.  Null with
 * nothing to show: not checked (no curve fit), or neither found.
 */
export function cellPullsView(answer) {
  const n = answer?.checked ? (answer.pulls?.length ?? 0) : 0;
  const moves = answer?.checked ? (answer.outline_moves || []) : [];
  const m = moves.length;
  if (!n && !m) return null;
  const ratio = formatRatio(answer.ratio ?? RATIO_LIMITS.fallback);
  const shown = moves.slice(0, OUTLINE_IDS_SHOWN);
  return {
    count: [n ? `${n} pulled` : '', m ? `${m} off` : ''].filter(Boolean).join(', '),
    line: n ? `Curve fit pulled ${n} annotation${n === 1 ? '' : 's'} toward one ${ratio} as wide or wider:` : '',
    ids: (answer.pulls || []).map((p) => ({ locationId: p.location_id, title: pullTitle(p) })),
    outlines: m ? {
      line: `Curve fit moved ${m} traced outline${m === 1 ? '' : 's'} off the outlines linked to `
        + `${m === 1 ? 'it' : 'them'}:`,
      ids: shown.map((o) => ({ locationId: o.location_id, title: outlineTitle(o) })),
      more: m - shown.length,
      help: outlinesHelp(answer.outline_rule || OUTLINE_RULE),
    } : null,
  };
}

// -- the Volumes card ----------------------------------------------------------
// One row per volume this account may open: what /api/volumes says of it, the scale
// and damaged sections its /facts adds (asked each time the tab is shown; the server
// keeps both), and its IPL thickness, measured on a button (each fits the volume's
// INL and GCL surfaces on the server, about a second) or shown at once when this page
// has measured it already.
//
// Everyone sees the card.  A person Viking ranks Review on a volume, or a site admin,
// may also change its defaults for everyone (Change defaults: Transforms, Correction,
// Flip Z, Note; /api/volumes/settings); each change is kept on the server with who
// made it and when, and listed under the card.  The parameter list behind the card
// (/api/volumes/parameters, JSON or CSV) is open without a sign-in.

/** The card's columns: `[header, help]`. */
export const VOLUME_COLUMNS = Object.freeze([
  ['Volume', 'What the page calls it; hover a name for the name the API and saved files use, and its OData address'],
  ['Viking', 'What Viking and its Identity Server call it: Open in Viking and /open links use this name'],
  ['Organization', 'Who owns the volume, as Viking’s Identity Server names it (this server’s volume table where '
    + 'Viking has not said), and the animal'],
  ['Pixel nm', 'Nanometers per pixel in X and Y, as a load reads them'],
  ['Section nm', 'Section thickness in nanometers: Z in µm is the section number times this, over 1000'],
  ['Sections', 'How many sections the volume has, where this server’s volume table knows it'],
  ['Transforms', 'Whether the volume’s current section transforms (the stos files its VikingXML lists) are read here, '
    + 'and whether a load draws its cells through them'],
  ['Correction', 'The section correction a load gets when it names none; each cell’s Registration section switches it'],
  ['Damaged sections', 'The sections Viking’s slice-to-volume registration was built without, from the set its '
    + 'section-correction service uses; Display → Mark damaged sections marks the ones a cell crosses'],
  ['IPL', 'How thick the IPL is between the INL and GCL boundary markers, along the layers’ normals (median); '
    + 'a volume without markers has no IPL depth, stratification or Flatten IPL'],
  ['Flip Z', 'Whether the 3D render starts the volume with Flip Z on.  Flip Z is kept per volume: once you set it '
    + 'by hand on a volume, this browser keeps what you set for it'],
  ['Cones', 'Whether the volume has traced cone outlines (lmTRACE, sTRACE, uTRACE)'],
  ['Custom XY', 'Whether MATLAB’s Custom transform (stored per-section XY offsets) can be applied'],
  ['Retina', 'Where the volume sits in the retina: eccentricity (mm from the fovea), quadrant, eye, and where '
    + 'those numbers come from. Once set, every export names it: the SWC and mesh headers, the cell JSON and the '
    + 'analyses’ workbooks. A Reviewer on the volume in Viking, or a site admin, sets it for everyone'],
  ['Note', 'A note on the volume for everyone who opens it; a Reviewer on the volume in Viking, or a site '
    + 'admin, may write one'],
  ['Placement', 'Where the volume sits in the world frame volumes share (moved, turned, scaled about an anchor), '
    + 'for everyone: for display only, never a measurement. Only a site admin places a volume, in Settings → '
    + 'Volume alignment'],
  ['Flatten', 'How the volume’s IPL is laid flat when Flatten IPL is on, and whether it starts on: Tilt (the '
    + 'volume turned, rigid, so its IPL’s fitted plane is level; with the angle) or Warp (both boundaries flat, '
    + 'cells stretched). — is warp, off until turned on. Set by a site admin in Settings → Volume alignment'],
]);

/**
 * The columns a Reviewer on the volume (or a site admin) may change, by header: the
 * setting each one changes (`/api/volumes/settings`), and the values it takes.
 */
export const VOLUME_EDITS = Object.freeze({
  Transforms: { key: 'default_registration', kind: 'bool', label: 'Live registration' },
  Correction: { key: 'default_correction', kind: 'choice', label: 'Correction',
    choices: Object.freeze([['neighbor', 'Residual field'], ['off', 'None']]) },
  'Flip Z': { key: 'flip_z', kind: 'bool', label: 'Flip Z' },
  Retina: { key: 'retina', kind: 'retina', label: 'Retina position' },
  Note: { key: 'note', kind: 'text', label: 'Note' },
  // Shown and marked here, set only in Volume alignment, by a site admin (2.113.0, 2.124.0).
  Placement: { key: 'placement', kind: 'placement', label: 'Placement', readOnly: true },
  Flatten: { key: 'flatten', kind: 'choice', label: 'Flatten IPL', readOnly: true,
    choices: Object.freeze([['tilt', 'Tilt'], ['warp', 'Warp']]) },
});

const EDIT_BY_KEY = Object.fromEntries(Object.values(VOLUME_EDITS).map((e) => [e.key, e]));

/** The settings with no column of their own, by the name the history gives them. */
const OTHER_LABELS = Object.freeze({ flatten_grid: 'Flatten grid' });

/** A setting's name as the card and its history give it. */
export function settingLabel(key) {
  return EDIT_BY_KEY[key]?.label || OTHER_LABELS[key] || key;
}

/** A volume's grids in words: `tilt 8 × 8, warp 4 × 4`, or (none). */
export function gridsText(value) {
  const grids = readGrids(value);
  const ways = Object.keys(grids);
  return ways.length ? ways.map((w) => `${w} ${gridText(grids[w])}`).join(', ') : '(none)';
}

// -- where a volume sits in the retina (2.117.0; the analysis plan's C3) ---------------
/** The quadrants a volume may be given, as sbfsem/core/retina.py QUADRANTS. */
export const RETINA_QUADRANTS = Object.freeze([
  'superior', 'inferior', 'nasal', 'temporal',
  'superior nasal', 'superior temporal', 'inferior nasal', 'inferior temporal',
  'fovea', 'visual streak',
]);
export const RETINA_EYES = Object.freeze(['left', 'right']);
export const RETINA_MAX_MM = 30;
export const RETINA_SOURCE_MAX = 300;
/**
 * What the papers say of a volume with no position given: a hint shown beside the empty
 * cell, never a value (the analysis plan's decision A7: the lab gives the numbers).
 */
export const RETINA_HINTS = Object.freeze({
  NeitzInferiorMonkey: 'about 1 to 1.5 mm inferior',
  NeitzTemporalMonkey: 'about 2 mm temporal',
});

/** A retina position in words, as the exports write it; '' when none. */
export function retinaText(value) {
  if (!value || typeof value !== 'object') return '';
  const parts = [];
  if (value.eccentricity_mm !== null && value.eccentricity_mm !== undefined && Number.isFinite(Number(value.eccentricity_mm))) {
    parts.push(`${Number(value.eccentricity_mm)} mm eccentricity`);
  }
  if (value.quadrant) parts.push(String(value.quadrant));
  if (value.eye) parts.push(`${value.eye} eye`);
  if (!parts.length && !value.source) return '';
  return (parts.join(', ') || 'place not given') + (value.source ? ` (from: ${value.source})` : '');
}

/**
 * The editor's fields as the server takes them: a number of mm or null, a quadrant and an
 * eye from the lists or '', the source as one line; `null` when every field is empty.
 * Throws an Error naming what is wrong.
 */
export function retinaValue({ eccentricity = '', quadrant = '', eye = '', source = '' } = {}) {
  const text = String(eccentricity ?? '').trim();
  let mm = null;
  if (text) {
    mm = Number(text);
    if (!Number.isFinite(mm) || mm < 0 || mm > RETINA_MAX_MM) {
      throw new Error(`Eccentricity is 0 to ${RETINA_MAX_MM} mm, not ${text}`);
    }
  }
  const q = String(quadrant ?? '').trim().toLowerCase();
  if (q && !RETINA_QUADRANTS.includes(q)) throw new Error(`No quadrant ${q}`);
  const e = String(eye ?? '').trim().toLowerCase();
  if (e && !RETINA_EYES.includes(e)) throw new Error(`No eye ${e}`);
  const from = String(source ?? '').split(/\s+/).filter(Boolean).join(' ');
  if (from.length > RETINA_SOURCE_MAX) throw new Error(`The source may be ${RETINA_SOURCE_MAX} characters at most`);
  if (mm === null && !q && !e && !from) return null;
  return { eccentricity_mm: mm, quadrant: q, eye: e, source: from };
}

/** A setting's value in words: On, Off, Residual field, None, a note in quotes or (none). */
export function settingText(key, value) {
  const edit = EDIT_BY_KEY[key];
  if (edit?.kind === 'bool' || typeof value === 'boolean') return value ? 'On' : 'Off';
  if (key === 'flatten' && value == null) return 'Not set';
  if (edit?.kind === 'choice') return edit.choices.find(([v]) => v === value)?.[1] ?? String(value);
  if (key === 'note') return value ? `“${value}”` : '(none)';
  if (key === 'placement') return value ? placementText(normalizePlacement(value)) : 'its own frame';
  if (key === 'retina') return retinaText(value) || '(none)';
  if (key === 'flatten_grid') return gridsText(value);
  return value == null ? '—' : String(value);
}

/** What a changed value's title adds: who set it, when, and what is built in. */
export function changedTitle(key, change, builtin) {
  if (!change) return '';
  return `Set by ${change.by || 'someone'} on ${utcMinute(change.at)} for everyone; `
    + `built in: ${settingText(key, builtin)}`;
}

/**
 * The change history under the card, newest first: `[{ when, who, volume, setting,
 * from, to, right }]` from `/api/volumes/settings`' `history`.  `volumeName(source)`
 * names a volume as the page does; the API name follows it (an ID or a setting
 * always travels with its volume).
 */
export function historyRows(history, { volumeName = (s) => s } = {}) {
  return (history || []).map((entry) => ({
    when: utcMinute(entry.at),
    who: entry.user || '—',
    right: entry.right || '',
    volume: volumeName(entry.volume),
    setting: settingLabel(entry.key),
    from: settingText(entry.key, entry.old),
    to: settingText(entry.key, entry.new),
  }));
}

const SCALE_FROM = Object.freeze({
  viking: 'Viking’s Scale, as a load reads it',
  stored: 'The stored scale: this volume’s Scale is not asked of Viking, which once answered another volume’s for it',
  fallback: 'The stored scale: Viking’s Scale did not answer, so a load uses this one',
});

/** A scale value without trailing zeros: 7.5, 5.315, 70. */
const nm = (v) => String(Number(Number(v).toFixed(4)));

/** "2026-10-28T02:13:52.298591Z" as "2026-10-28 02:13 UTC". */
function utcMinute(stamp) {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(String(stamp || ''));
  return m ? `${m[1]} ${m[2]} UTC` : String(stamp || '');
}

/**
 * The card's damaged-sections cell from a volume's facts (`null` while asked, `{ error }`
 * when the server did not answer): how
 * many and their runs, cut at about `max` characters, the whole list and the set it
 * came from in the title.
 */
export function damagedCell(facts, { max = 30 } = {}) {
  if (!facts) return { text: '…', title: 'Asking Viking' };
  if (facts.error) return { text: '—', title: `No answer: ${facts.error}` };
  if (!facts.damaged_listed) return { text: '—', title: facts.damaged_note || 'No damaged sections listed' };
  const zs = facts.damaged_z || [];
  const runs = sectionRanges(zs);
  let shown = runs;
  if (runs.length > max) {
    const cut = runs.lastIndexOf(', ', max);
    shown = `${cut > 0 ? runs.slice(0, cut) : runs.slice(0, max)}, …`;
  }
  const set = facts.stos_group
    ? `\nFrom Viking’s correction set ${facts.stos_group} for ${facts.volume_name}`
      + `${facts.built_utc ? `, built ${utcMinute(facts.built_utc)}` : ''}` : '';
  const n = zs.length;
  return {
    text: `${n} · ${shown}`, class: 'settings-damaged',
    title: `${n} damaged section${n === 1 ? '' : 's'}: ${runs}${set}`,
  };
}

/** The card's Flatten cell (2.124.0): how a site admin set the volume's IPL to be laid flat. */
export function flattenCell(v) {
  const deg = Number.isFinite(v?.ipl_tilt_deg) ? `${v.ipl_tilt_deg.toFixed(2)}°` : '';
  if (!v?.has_boundary) return { text: '—', title: 'No IPL boundary markers: nothing to lay flat' };
  // The grid on its flattened IPL for the way it is laid flat (the volume-alignment plan's stage 3).
  const grid = v.flatten ? readGrids(v.flatten_grid)[v.flatten] : null;
  const gridded = grid ? ` · grid ${gridText(grid)}` : '';
  const gridTitle = grid ? `; a ${gridText(grid)} grid on its sheets moves cells up or down where the markers `
    + 'lay them wrong' : '';
  if (v.flatten === 'tilt') {
    return { text: `Tilt ${deg}`.trim() + gridded, title: `Flatten IPL starts on for ${v.display_name}, turning it ${deg} `
      + 'so its IPL’s fitted plane is level (rigid), as a site admin set it in Settings → Volume alignment'
      + gridTitle };
  }
  if (v.flatten === 'warp') {
    return { text: `Warp${gridded}`, title: `Flatten IPL starts on for ${v.display_name}, warped so both boundaries `
      + `are flat, as a site admin set it in Settings → Volume alignment${gridTitle}` };
  }
  return { text: '—', title: `Flatten IPL starts off for ${v.display_name} and warps when turned on`
    + `${deg ? `; its IPL is tilted ${deg}` : ''}` };
}

/**
 * The card's IPL cell: `state` is undefined (not measured), `{ asking: true }`,
 * `{ answer }` (the /ipl-thickness reply) or `{ error }`.  `measure` asks for the
 * button that measures it.
 */
export function iplCell(volume, state) {
  if (!volume.has_boundary) {
    return { text: 'No markers', title: 'No INL or GCL boundary markers: no IPL depth, stratification or Flatten IPL' };
  }
  if (!state) return { text: 'Measure', measure: true, title: 'Measure the IPL’s thickness (about a second on the server)' };
  if (state.asking) return { text: '…', title: 'Measuring' };
  if (state.error) {
    return { text: 'Try again', measure: true, title: `Not measured: ${state.error.message || state.error}` };
  }
  const t = state.answer || {};
  const n = t.normal_um;
  if (n?.median == null) return { text: '—', title: 'No column has a marker of each layer nearby' };
  const over = t.column_over_normal?.median;
  const z = Number.isFinite(over) ? `; along Z it reads ${((over - 1) * 100).toFixed(1)} % thicker at the median` : '';
  return {
    text: `${n.median.toFixed(1)} µm`,
    class: 'num',
    title: `${n.median.toFixed(1)} µm along the layers’ normals (median); ${n.p5.toFixed(1)} to ${n.p95.toFixed(1)} µm `
      + `for 90 % of it${z}`,
  };
}

/**
 * The card's rows, one per volume the page can open (`/api/volumes`, the OData ones):
 * `[{ name, cells: [{ text, title, class, measure }] }]`, a cell per VOLUME_COLUMNS
 * entry.  `facts` and `ipl` are keyed by the volume's wire name.
 */
/**
 * The Organization cell: Viking's name for who owns the volume where the server has
 * one (`organization_from` `viking`), else the volume table's `lab`; the hover says
 * which, and names the volume table's when Viking's differs.
 */
export function organizationCell(v) {
  const name = v.organization || v.lab || null;
  const text = [name, v.animal].filter(Boolean).join(' · ') || '—';
  if (!name) return { text };
  if (v.organization_from === 'viking') {
    const typed = v.lab && v.lab !== v.organization ? `\nThis server’s volume table says ${v.lab}` : '';
    return { text, title: `From Viking’s Identity Server: the organizational unit of its volume tree that holds `
      + `${v.viking_name || v.display_name}${typed}` };
  }
  return { text, title: 'From this server’s volume table: no Viking volume tree read here has listed this volume yet' };
}

/** The Retina column's cell: the position given, or a dash and, where the papers say, their hint. */
export function retinaCell(v) {
  const text = retinaText(v.retina);
  if (text) {
    return { text, class: 'settings-volume-note',
      title: `Every export of ${v.display_name}'s cells names this: the SWC and mesh headers, the cell JSON and the workbooks` };
  }
  const hint = RETINA_HINTS[v.name];
  return { text: '—', title: `Not given for ${v.display_name}`
    + (hint ? `. The papers put it ${hint}: a hint, not a value; a Reviewer gives the lab's numbers here` : '') };
}

export function volumeRows(volumes, { facts = {}, ipl = {}, settings = null } = {}) {
  return (volumes || []).filter((v) => v.is_odata).map((v) => {
    const f = facts[v.name] || null;
    const mine = settings?.volumes?.[v.name] || null;
    const scale = f?.scale_nm || v.volume_scale || [];
    let scaleTitle = f ? SCALE_FROM[f.scale_from] || f.scale_from : 'The stored scale, while Viking is asked';
    if (f?.error) scaleTitle = `The stored scale: this server did not answer (${f.error})`;
    const scaleClass = f?.scale_from === 'fallback' || f?.error ? 'num muted' : 'num';
    const pixel = scale.length >= 2 ? (scale[0] === scale[1] ? nm(scale[0]) : `${nm(scale[0])} × ${nm(scale[1])}`) : '—';
    const correction = correctionSetting(v.default_correction);
    const correctionLabel = correction === 'off' ? 'None' : MODE_LABELS[correction] || correction;
    let transforms = { text: 'Not read', title: 'Not read here: its cells are always at the positions Viking stores' };
    if (v.has_transforms) {
      transforms = v.default_registration
        ? { text: 'Read, on', title: 'Read here; a load draws its cells where Viking draws them now' }
        : { text: 'Read, off', title: 'Read here; a load draws its cells at their stored positions unless asked' };
    }
    const row = {
      name: v.name,
      cells: [
        { text: v.display_name,
          title: `${v.name} in the API and saved files${v.abbrev ? `; “${v.abbrev}” is its MATLAB short name` : ''}`
            + `${v.service_root ? `\n${v.service_root}` : ''}` },
        { text: v.viking_name || '—', title: v.viking_name ? null : 'Not a volume Viking’s Identity Server knows' },
        organizationCell(v),
        { text: pixel, class: scaleClass, title: scaleTitle },
        { text: scale.length >= 3 ? nm(scale[2]) : '—', class: scaleClass, title: scaleTitle },
        Number.isFinite(v.n_sections)
          ? { text: v.n_sections.toLocaleString('en-US'), class: 'num' }
          : { text: '—', title: 'Not in this server’s volume table' },
        transforms,
        { text: correctionLabel, title: `A load that names no correction gets ${correctionLabel === 'None' ? 'none' : `the ${correctionLabel.toLowerCase()}`}` },
        damagedCell(f),
        iplCell(v, ipl[v.name]),
        v.display_defaults?.flip_z
          ? { text: 'On', title: 'The 3D render starts this volume with Flip Z on, until you set it by hand on the volume' }
          : { text: '—', title: 'The 3D render starts this volume with Flip Z off, until you set it by hand on the volume' },
        { text: v.has_cones ? 'Yes' : '—' },
        { text: v.has_custom_transform ? 'Yes' : '—' },
        retinaCell(v),
        v.note ? { text: v.note, class: 'settings-volume-note', title: v.note } : { text: '—' },
        v.placement
          ? { text: placementText(normalizePlacement(v.placement)), class: 'settings-volume-note',
            title: `Everyone sees ${v.display_name} ${placementText(normalizePlacement(v.placement))}, set by a `
              + 'site admin in Settings → Volume alignment' }
          : { text: '—', title: `${v.display_name} is in its own frame for everyone` },
        flattenCell(v),
      ],
    };
    // What was changed from the built-in value is marked, and says by whom; a Reviewer's
    // row carries what each changeable column sets.
    VOLUME_COLUMNS.forEach(([name], i) => {
      const edit = VOLUME_EDITS[name];
      if (!edit) return;
      const cell = row.cells[i];
      const change = mine?.changed?.[edit.key];
      if (change) {
        cell.class = [cell.class, 'settings-changed'].filter(Boolean).join(' ');
        const said = changedTitle(edit.key, change, mine.builtin?.[edit.key]);
        cell.title = cell.title ? `${cell.title}\n${said}` : said;
      }
      if (mine?.editable && !edit.readOnly) {
        const value = mine.values?.[edit.key];
        cell.edit = { ...edit, value, changed: Boolean(change), builtin: mine.builtin?.[edit.key],
          inert: mine.inert?.[edit.key] || '' };
      }
      // The Flatten column also shows the grid on the flattened IPL, which has no column of its own.
      const grid = edit.key === 'flatten' ? mine?.changed?.flatten_grid : null;
      if (grid) {
        if (!change) cell.class = [cell.class, 'settings-changed'].filter(Boolean).join(' ');
        const said = changedTitle('flatten_grid', grid, mine.builtin?.flatten_grid);
        cell.title = cell.title ? `${cell.title}\nGrid: ${said}` : `Grid: ${said}`;
      }
    });
    row.editable = Boolean(mine?.editable);
    return row;
  });
}

// -- the view ----------------------------------------------------------------

// -- render speeds by kind of cell (2.97.0) -------------------------------------------

/** The options a render speed may set: the ones that make the surface (speed_table.SPEED_KEYS). */
export const SPEED_KEYS = Object.freeze(Object.values(FIELD_BY_KEY)
  .filter((f) => f.scope !== 'view' && f.inRender !== false).map((f) => f.key));

/** The render panel's options as a speed: the ones that make the surface, nothing of the view. */
export function speedFromPanel(options) {
  const full = normalizeRender({ ...DEFAULT_RENDER, ...(options || {}) });
  return Object.fromEntries(SPEED_KEYS.filter((k) => full[k] !== undefined).map((k) => [k, full[k]]));
}

/** A speed's set in words: `{ technique, knobs }`, the knobs as the render panel names them. */
export function speedWords(set) {
  const full = normalizeRender({ ...DEFAULT_RENDER, ...(set || {}) });
  return { technique: techniqueWords(full), knobs: knobSummary(full) };
}

/**
 * The Render speeds table from `/api/render-speeds`: a row per kind of cell, a cell per speed,
 * each with its words and, when a site admin changed it, by whom and when.
 */
export function speedRows(answer) {
  if (!answer?.kinds || !answer?.tiers) return [];
  return answer.kinds.map((kind) => ({
    kind: kind.id, label: kind.label, help: kind.help,
    cells: answer.tiers.map((tier) => {
      const set = answer.table?.[kind.id]?.[tier.id] ?? answer.builtin?.[tier.id] ?? {};
      const change = answer.changed?.[kind.id]?.[tier.id] ?? null;
      return {
        tier: tier.id, label: tier.label, set, ...speedWords(set), change,
        title: change ? `Set by ${change.by || 'someone'} on ${utcMinute(change.at)} for everyone; `
          + `the app ships ${speedWords(answer.builtin?.[tier.id]).technique}` : 'As the app ships it',
      };
    }),
  }));
}

/** The speeds' change history, newest first: `[{ when, who, kind, speed, from, to, right }]`. */
export function speedHistoryRows(answer) {
  const kindLabel = (id) => answer?.kinds?.find((k) => k.id === id)?.label ?? id;
  const tierLabel = (id) => answer?.tiers?.find((t) => t.id === id)?.label ?? id;
  const words = (set) => {
    const w = speedWords(set);
    return [w.technique, ...w.knobs].join(', ');
  };
  return (answer?.history || []).map((entry) => ({
    when: utcMinute(entry.at), who: entry.user || '—', right: entry.right || '',
    kind: kindLabel(entry.kind), speed: tierLabel(entry.tier), from: words(entry.old), to: words(entry.new),
  }));
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  let help = '';
  for (const [name, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (name === 'text') node.textContent = value;
    // `help` is the hover help (helphover.js); `title`, the browser's own tooltip, is for values and names.
    else if (name === 'help') help = String(value);
    else if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  for (const child of [].concat(children)) {
    if (child != null) node.append(child);
  }
  // A button that shows only a sign is named by its help.
  if (help) (tag === 'button' && !props['aria-label'] && !/[\p{L}\p{N}]/u.test(node.textContent) ? helpSign : helpOn)(node, help);
  return node;
}

// What each section is, on its title's hover.
const VOLUMES_HELP = 'Each volume you may open, as this server reads it. Hover a value for '
  + 'where it comes from; the scale and damaged sections are Viking’s, asked each time this tab is shown. '
  + 'A Reviewer on a volume in Viking, or a site admin, may change its defaults for everyone.';
const SPEEDS_HELP = 'What Fast, Recommended and Best build, in the 3D render’s Render '
  + 'options → More and each Render compare pane’s options, by what a cell was annotated with: discs only, '
  + 'discs and traced outlines, or traced outlines only. The same for everyone; a site admin may change '
  + 'them. Each speed sets the options named here and leaves the rest at the app’s defaults.';
const ACTIVITY_HELP = 'Who is asking this server what, as it happens: a line per person, '
  + 'the builds each one started, and the latest requests. Kept on the server across restarts, for the days '
  + 'its SBFSEM_ACTIVITY_DAYS says (90 unless set), all but this tab’s own polls, which are live only; '
  + 'Showing picks a past day.';
const VISITORS_HELP = 'Everything but the sign-in page, the build stamp and the health check needs a sign-in, so an '
  + 'address not signed in was shown the sign-in page and nothing else. Click an address for its requests.';

const NOTE_KEY = 'sbfsem.settings.note';
/** How often the server is asked while the tab is shown, and how many answers the memory line keeps (5 min). */
export const SERVER_POLL_MS = 5000;

/**
 * Which of the tab's two timers run (2.99.1, the user's rule of 2026-12-15: "only update the
 * Settings tab if it's currently selected and open; otherwise, do not poll the server to
 * update that behind the scenes").  A timer runs only while the Settings tab is the one
 * shown, the page is visible (not a background browser tab, not minimized), and its section
 * is open or in a window of its own; otherwise it is stopped, not left ticking.  This server
 * every SERVER_POLL_MS; Activity every ACTIVITY_POLL_MS, an admin's, and not while paused
 * or showing a past day.  Reading the tab when it is chosen, or a section when it is
 * opened, is not a poll and is not ruled by this.
 */
export function pollPlan({ shown, visible, serverOpen, activityOpen, admin, paused = false, pastDay = false }) {
  const live = !!(shown && visible);
  return {
    server: live && !!serverOpen,
    activity: live && !!activityOpen && !!admin && !paused && !pastDay,
  };
}
export const SERVER_SERIES = 60;

/**
 * Whose each section is, as a tag at the right of its bar, with a hover saying more (2.94.0:
 * the user asked whether the Correction log and the Volumes were theirs alone).
 */
export const SCOPES = Object.freeze({
  server: { text: 'everyone', help: 'The server everyone using this site shares: what it says is the same for '
    + 'everyone, and its tools (an admin’s) act for everyone' },
  you: { text: 'you', help: 'Your account, and your own choices, kept in this browser: another browser or '
    + 'computer starts with its own' },
  browser: { text: 'this browser', help: 'This browser only: what it has cached and saved of this site' },
  volumes: { text: 'everyone', help: 'The same for everyone who may open the volume: what Viking says, and the '
    + 'defaults a Reviewer on it or a site admin set. Which volumes are listed is your account’s. Flip Z may '
    + 'also be set for yourself alone, in Display & context' },
  alignment: { text: 'everyone · admin', help: 'Where each volume is drawn for everyone: a site admin’s to set. '
    + 'The cells on its view are kept in this browser' },
  'correction-log': { text: 'everyone’s cells', help: 'Every cell loaded on this server, by anyone, in the '
    + 'volumes you may open. Its ratio is yours, kept in this browser' },
  speeds: { text: 'everyone', help: 'The same for everyone: Fast, Recommended and Best in the render options’ '
    + 'More menus, for each kind of cell, as the app ships them or as a site admin set them' },
  activity: { text: 'everyone · admin', help: 'Every person’s requests and builds on this server since it last '
    + 'started, held in its memory only; only a site admin sees this' },
});

// -- activity (an admin's, 2.94.0) ---------------------------------------------------

/** How often the Activity section asks while it is open and the tab shown. */
export const ACTIVITY_POLL_MS = 2000;
/** How many requests it asks for. */
export const ACTIVITY_LIMIT = 300;
/** How many requests of a past day it lists (the day's file has them all: Save .jsonl). */
export const HISTORY_LIMIT = 2000;

/** Who sent a request, or who a person is, in words: the name, else what kind of caller. */
export function whoText(user, origin) {
  if (user) return user;
  return { machine: 'this machine', guest: 'not signed in', open: 'no sign-in' }[origin] || '—';
}

/** Crawlers and link previews that say who they are, by their User-Agent's own word. */
const NAMED_BOTS = Object.freeze([
  [/bingbot|msnbot|BingPreview/i, 'Bing’s crawler'],
  [/Googlebot|Google-InspectionTool|GoogleOther|AdsBot-Google/i, 'Google’s crawler'],
  [/Applebot/i, 'Apple’s crawler'],
  [/DuckDuckBot/i, 'DuckDuckGo’s crawler'],
  [/YandexBot/i, 'Yandex’s crawler'],
  [/Baiduspider/i, 'Baidu’s crawler'],
  [/GPTBot|OAI-SearchBot|ChatGPT-User/i, 'OpenAI’s crawler'],
  [/ClaudeBot|Claude-User|Claude-SearchBot/i, 'Anthropic’s crawler'],
  [/PerplexityBot/i, 'Perplexity’s crawler'],
  [/CCBot/i, 'Common Crawl’s crawler'],
  [/facebookexternalhit|meta-externalagent/i, 'Meta’s link preview'],
  [/Slackbot/i, 'Slack’s link preview'],
  [/Twitterbot/i, 'X’s link preview'],
]);
/** Tools that scan for weak servers. */
const SCANNERS = /\b(zgrab|masscan|Nmap|Nuclei|sqlmap|Nikto|WPScan|Censys|Expanse|InternetMeasurement|l9scan|Odin)\b/i;
/** Programs, not browsers. */
const PROGRAMS = /\b(curl|Wget|python-requests|python-httpx|python-urllib|aiohttp|Go-http-client|okhttp|libwww-perl|axios|node-fetch|undici|Java|Scrapy|HeadlessChrome)(?:\/([\d.]+))?/i;

/**
 * A browser's User-Agent in a few words (2.101.2): a crawler that names itself, a scanner,
 * a program, or the browser and its version on its system ("Chrome 126 · Windows").  A
 * User-Agent is the sender's own word, so a bot can claim to be a browser: an old version
 * on an address that only asks for /.env is a bot.
 */
export function agentText(ua) {
  const text = String(ua || '').trim();
  if (!text) return 'no browser named';
  for (const [rule, name] of NAMED_BOTS) if (rule.test(text)) return name;
  let m = text.match(SCANNERS);
  if (m) return `${m[1]} (a scanner)`;
  m = text.match(PROGRAMS);
  if (m) return m[2] ? `${m[1]} ${m[2]}` : m[1];
  m = text.match(/\b([\w-]*(?:bot|crawler|spider))\b/i);
  if (m) return `${m[1]} (a crawler)`;
  const ios = text.match(/(?:iPhone|iPad|iPod).*? OS (\d+)_/);
  const system = ios ? `iOS ${ios[1]}` : /iPhone|iPad|iPod/.test(text) ? 'iOS'
    : /Android/.test(text) ? 'Android' : /Windows/.test(text) ? 'Windows' : /CrOS/.test(text) ? 'ChromeOS'
      : /Macintosh|Mac OS X/.test(text) ? 'Mac' : /Linux/.test(text) ? 'Linux' : '';
  const version = (re) => text.match(re)?.[1];
  const browser = version(/Edg(?:e|A|iOS)?\/(\d+)/) ? `Edge ${version(/Edg(?:e|A|iOS)?\/(\d+)/)}`
    : version(/OPR\/(\d+)/) ? `Opera ${version(/OPR\/(\d+)/)}`
      : version(/(?:Firefox|FxiOS)\/(\d+)/) ? `Firefox ${version(/(?:Firefox|FxiOS)\/(\d+)/)}`
        : version(/(?:Chrome|CriOS)\/(\d+)/) ? `Chrome ${version(/(?:Chrome|CriOS)\/(\d+)/)}`
          : version(/Version\/(\d+)[\d.]*.*Safari/) ? `Safari ${version(/Version\/(\d+)[\d.]*.*Safari/)}`
            : '';
  const words = [browser, system].filter(Boolean).join(' · ');
  return words || (text.length > 40 ? `${text.slice(0, 39)}…` : text);
}

/** "now", "12 s ago", "3 min 5 s ago". */
export function agoText(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  return seconds < 1.5 ? 'now' : `${formatDuration(seconds)} ago`;
}

/** "2026-12-15 14:03", local, from seconds since 1970; '—' for none. */
export function dateTimeText(epochS) {
  if (!Number.isFinite(epochS)) return '—';
  const d = new Date(epochS * 1000);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** A Date's local day as "2026-12-15". */
const localDay = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;

/** A local day ("2026-12-15") as `[start, end)`, seconds since 1970, from its midnight to the next. */
export function dayRange(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return [new Date(y, m - 1, d).getTime() / 1000, new Date(y, m - 1, d + 1).getTime() / 1000];
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "Today", "Yesterday", or "Mon 2026-12-14", for a local day and `today` (a Date). */
export function dayLabel(day, today = new Date()) {
  const [y, m, d] = String(day).split('-').map(Number);
  const date = new Date(y, m - 1, d);
  const back = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - date) / 86400000);
  if (back === 0) return 'Today';
  if (back === 1) return 'Yesterday';
  return `${WEEKDAYS[date.getDay()]} ${day}`;
}

/**
 * The days the Activity section offers, newest first, as local days: from today back to the
 * local day the server's first file begins in (`history.first_day`, a UTC day), at most its
 * `keep_days`.  None when nothing is kept on disk.
 */
export function historyDays(history, today = new Date()) {
  if (!history?.on || !history.first_day) return [];
  const [y, m, d] = String(history.first_day).split('-').map(Number);
  const first = localDay(new Date(Date.UTC(y, m - 1, d)));
  const out = [];
  for (let back = 0; back <= (history.keep_days ?? 90); back += 1) {
    const day = localDay(new Date(today.getFullYear(), today.getMonth(), today.getDate() - back));
    if (day < first) break;
    out.push({ value: day, label: back < 2 ? `${dayLabel(day, today)} (${day})` : dayLabel(day, today) });
  }
  return out;
}

/** What the live line says about the history kept. */
export function historyText(history) {
  if (!history?.on) return 'kept in the server’s memory only, since it started';
  return `kept on the server ${history.keep_days} days${history.first_day ? `, since ${history.first_day} (UTC)` : ''}`
    + (history.dropped ? ` · ${history.dropped.toLocaleString('en-US')} lines not written` : '');
}

/** "14:03:21", local, from seconds since 1970; '—' for none. */
export function clockText(epochS) {
  if (!Number.isFinite(epochS)) return '—';
  const d = new Date(epochS * 1000);
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/**
 * The people table: a row per person, the latest seen first, as the server ordered them:
 * `{ key, who, lastSeen, recent, inFlight, builds, cells, cellsTitle, last, title, idle }`.
 * `idle` when not seen in the last five minutes.  `key` is what `?user=` takes.
 */
export function activityPeople(report) {
  const now = report?.now ?? Date.now() / 1000;
  const active = report?.builds?.active || [];
  // A past span (/api/admin/activity/history): when they were seen in it, and its counts.
  const past = Array.isArray(report?.range);
  return (report?.people || []).map((p) => {
    const mine = p.user ? active.filter((b) => (b.users || []).includes(p.user)) : [];
    const running = mine.filter((b) => b.status === 'running').length;
    const waiting = mine.length - running;
    const cells = p.cells || [];
    return {
      key: p.user || p.origin,
      who: whoText(p.user, p.origin),
      lastSeen: past ? `${clockText(p.first_seen)} to ${clockText(p.last_seen)}` : agoText(now - p.last_seen),
      idle: !past && now - p.last_seen > 300,
      recent: past ? '—' : (p.recent ?? 0),
      inFlight: past ? '—' : (p.in_flight ?? 0),
      builds: mine.length ? `${running} running${waiting ? `, ${waiting} waiting` : ''}` : '—',
      cells: cells.length ? cells.slice(0, 4).join(', ') + (cells.length > 4 ? ` +${cells.length - 4}` : '') : '—',
      cellsTitle: cells.length ? `Latest first: ${cells.join(', ')}` : 'No cell asked for yet',
      last: p.last || '—',
      title: `${p.requests} request${p.requests === 1 ? '' : 's'} and ${p.polls} poll${p.polls === 1 ? '' : 's'} `
        + `${past ? 'that day' : `since ${dateTimeText(p.first_seen)}`}; ${p.refused} refused (4xx), `
        + `${p.failed} failed (5xx)`,
    };
  });
}

/**
 * The addresses that asked without signing in (2.101.2), the latest seen first:
 * `{ addr, lastSeen, idle, counts, asked, askedTitle, agent, agentTitle, title }`.
 */
export function activityVisitors(report) {
  const now = report?.now ?? Date.now() / 1000;
  const past = Array.isArray(report?.range);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return (report?.visitors || []).map((v) => {
    const asked = v.asked || [];
    const requests = v.requests ?? 0;
    const counts = [plural(requests, 'request'), v.away ? `${v.away} turned away` : '',
      v.refused ? `${v.refused} refused` : ''].filter(Boolean).join(', ');
    return {
      addr: v.addr,
      lastSeen: past ? `${clockText(v.first_seen)} to ${clockText(v.last_seen)}` : agoText(now - v.last_seen),
      idle: !past && now - v.last_seen > 300,
      counts: requests || !v.polls ? counts : plural(v.polls, 'poll'),
      asked: asked.length ? asked.slice(0, 3).join(', ') + (asked.length > 3 ? ` +${asked.length - 3}` : '') : '—',
      askedTitle: asked.length ? `Latest first: ${asked.join(', ')}` : 'Only what a page asks again on a timer',
      agent: agentText(v.agent),
      agentTitle: v.agent ? `Its User-Agent, its own word: ${v.agent}` : 'It sent no User-Agent',
      title: `${plural(requests, 'request')} and ${plural(v.polls ?? 0, 'poll')} `
        + `${past ? 'that day' : `since ${dateTimeText(v.first_seen)}`}; ${v.away ?? 0} turned away by the sign-in `
        + `(sent to the sign-in page, or 401); ${v.refused ?? 0} refused (4xx: a wrong password is a 401); `
        + `${v.failed ?? 0} failed (5xx)`,
    };
  });
}

const JOB_KINDS = Object.freeze({ mesh: 'render', grid: 'move grid', deviation: 'error map', diff: 'difference',
  report: 'report', mosaic: 'mosaic', 'volume-query': 'volume query', 'cell-survey': 'cell survey' });

const CHANGE_HEADS = [['When', 'The day and time of the change, by this computer’s clock'], ['Who', 'The account that made it']];
const FROM_TO_HEADS = [['From', 'The value before'], ['To', 'The value it was given']];

/** Table headings from `[text, help]`: the help on hover, in the app's own panel (2.218.0). */
const explainedHeads = (names) => names.map(([text, help]) => (
  help ? explain(el('th', { text }), help) : el('th', { text })));

/** What each row of This server says on hover, by the name `serverRows` gives it. */
export const SERVER_ROW_HELP = Object.freeze({
  Version: 'The release the server runs, and the stamp of the page files it serves. A tab showing another stamp needs a reload.',
  Instance: 'This run of the server: a new name at each restart, how long it has been up, and its process number.',
  Started: 'When this run of the server began, by this computer’s clock.',
  Memory: 'Memory in use now by the server and the processes that build surfaces.',
  Machine: 'The computer the server runs on: its processors, how busy they are (the load over the last 1, 5 and 15 minutes; as many as '
    + 'there are cores is fully busy), and its free memory.',
  Cells: 'Cells held in memory for everyone using the server. A cell under another registration, or with manual moves, is a '
    + 'copy of its own.',
  'Surfaces in memory': 'Built surfaces kept ready to send, and the most that are kept. The ones unused longest go first.',
  'Surfaces on disk': 'Built surfaces kept on the server’s disk, so a cell asked for again, or after a restart, need not be '
    + 'built. The ones unused longest go when the limit is reached.',
  'Viking answers on disk': 'What Viking answered, kept so a cell loads faster. Answers that may have changed are checked with '
    + 'Viking before they are used.',
  'Build processes': 'Separate processes that build surfaces, so the page stays quick meanwhile. One that grows too large is '
    + 'replaced, which gives its memory back.',
  Builds: 'Surfaces being built and waiting now, and how often one had to wait for enough free memory.',
});

/** A job's state in words: what it is doing or waiting for, or how it ended. */
function jobState(j) {
  if (j.status === 'running') {
    const count = Number.isFinite(j.done) && Number.isFinite(j.total) ? ` ${j.done.toLocaleString('en-US')} of `
      + `${j.total.toLocaleString('en-US')}` : '';
    return `${j.stop_asked ? 'stopping' : 'running'}${j.stage ? `: ${j.stage}${count}` : ''}`;
  }
  if (j.status === 'queued') {
    return `waiting for ${j.waiting === 'memory' ? 'memory' : j.waiting === 'machine' ? 'the machine' : 'a worker'}`;
  }
  if (j.status === 'error') return `failed${j.stage ? ` during ${j.stage}` : ''}`;
  if (j.status === 'cancelled') return 'stopped';
  return 'done';
}

/**
 * The builds table: every queued and running job, oldest first, then the ones that
 * ended, newest first: `{ id, who, what, kind, state, time, when, mb, status, ended, title }`.
 * `who` the names that asked (a job two people asked for is one build).
 */
export function activityBuilds(report) {
  const b = report?.builds || {};
  const now = b.now ?? report?.now ?? Date.now() / 1000;
  const row = (j, ended) => ({
    id: j.id,
    who: (j.users || []).length ? j.users.join(', ') : 'this machine or no sign-in',
    what: j.label || 'a build',
    kind: JOB_KINDS[j.kind] || j.kind,
    state: jobState(j),
    status: j.status,
    ended,
    time: formatDuration(j.started != null ? j.run_s : j.waited_s),
    when: ended && !Array.isArray(report?.range) ? agoText(now - (j.finished ?? now)) : clockText(j.created),
    mb: Number.isFinite(j.weight_mb) ? j.weight_mb.toLocaleString('en-US') : '—',
    title: [`Job ${j.id}, asked for at ${clockText(j.created)}`,
      j.waited_s ? `waited ${formatDuration(j.waited_s)} before it started` : '',
      j.waiters > 1 && !ended ? `${j.waiters} requests waiting on it` : '',
      j.detail ? `The server said: ${j.detail}` : ''].filter(Boolean).join('; '),
  });
  return [...(b.active || []).map((j) => row(j, false)), ...(b.ended || []).map((j) => row(j, true))];
}

/**
 * The requests, as lines: those in flight first (the longest waiting first), then the
 * latest answered, newest first: `{ id, time, who, what, status, ms, kind, flying, bad, title }`.
 */
export function activityRequests(report) {
  const now = report?.now ?? Date.now() / 1000;
  const line = (e, flying) => ({
    id: e.id,
    time: clockText(e.at),
    // Someone not signed in by the address it came from (2.101.2).
    who: e.addr || whoText(e.user, e.origin),
    what: `${e.method} ${e.path}${e.query ? `?${e.query}` : ''}`,
    status: flying ? '…' : String(e.status ?? '—'),
    ms: flying ? formatDuration(now - e.at) : (Number.isFinite(e.ms) ? `${Math.round(e.ms).toLocaleString('en-US')} ms` : '—'),
    kind: e.kind,
    flying,
    guest: e.origin === 'guest',
    bad: !flying && e.status >= 400,
    title: [e.origin === 'guest' ? `Not signed in${e.addr ? `, from ${e.addr}` : ''}`
      + `${e.agent ? ` (${agentText(e.agent)}: ${e.agent})` : ''}` : '',
    e.away ? `Turned away by the sign-in: answered ${e.status}${e.status === 401 ? '' : ', sent to the sign-in page'}`
      : flying ? `Waiting for its answer for ${formatDuration(now - e.at)}`
        : `Answered ${e.status} after ${Number.isFinite(e.ms) ? Math.round(e.ms) : '?'} ms (to the answer’s first line)`,
    ].filter(Boolean).join('. '),
  });
  return [...(report?.in_flight || []).map((e) => line(e, true)), ...(report?.recent || []).map((e) => line(e, false))];
}

/** The Activity section's folded line. */
export function activitySummary(report) {
  if (!report) return '';
  if (Array.isArray(report.range)) {
    const people = (report.people || []).filter((p) => p.user).length;
    return [`${dayLabel(localDay(new Date(report.range[0] * 1000)))}: ${people} signed in`,
      `${(report.total ?? 0).toLocaleString('en-US')} requests`,
      `${(report.builds?.ended || []).length} builds ended`].join(' · ');
  }
  const now = report.now ?? Date.now() / 1000;
  const people = (report.people || []).filter((p) => p.user && now - p.last_seen <= 300).length;
  const active = report.builds?.active || [];
  const running = active.filter((j) => j.status === 'running').length;
  return [`${people} signed in and active in the last 5 min`,
    `${running} building, ${active.length - running} waiting`,
    `${(report.in_flight || []).length} request${(report.in_flight || []).length === 1 ? '' : 's'} in flight`].join(' · ');
}

function browserStore(name) {
  try {
    const store = window[name];
    store.getItem(NOTE_KEY);
    return store;
  } catch {
    return null;
  }
}

export class SettingsPanel {
  /**
   * `api`: the page's api; `assets`: the build this page was loaded as;
   * `beforeReload()`: saves the session so the reload brings it back;
   * `stopSaving()`: no more session writes from this page (a reset that
   * reloads must not be written back by the page on its way out).
   */
  /**
   * `onExpertChange(on)`: what to do with a cell its settings cannot build was changed (on:
   * leave it unbuilt; the render panel says it).  `account`: `{ user }`, as the server
   * stamped the page.  `layout`: the size tier's watcher (layout.js `watchTier`).
   * `panels`: the windows panels move into (popout.js `PanelWindows`), for the log's ⧉.
   * `annotations`: what the Correction log's rows do in the page:
   * `{ loaded(source, cellId), select(source, cellId, locationId), load(source, cellId),
   * viking(source), openInViking(source, cellId, locationId), volumeName(source) }`.
   * `onRatioChange(ratio)`: the log's ratio was changed (the cell panels list by it too).
   * `onIplMethodChange(method)`: the IPL depth method was switched (the page measures again).
   * `volumes()`: the volume list the page has (`/api/volumes`); `iplThickness(source, { ask })`:
   * the page's own measure of a volume's IPL, so the Volumes card and the Stratification tab
   * ask once between them (`ask` false: only one already asked for, else null).
   */
  constructor({
    root, api, assets, beforeReload = () => {}, stopSaving = () => {}, annotations = null, onRatioChange = null,
    onExpertChange = null, onIplMethodChange = null, volumes = () => [], iplThickness = null,
    onVolumesChange = null, account = null, layout = null, panels = null, makeAlignView = null,
    renderOptions = null, onSpeedsChange = null, cellList = () => null,
  }) {
    // The cell list's modes (`() => CellList`, celllist.js), for Layout's Cell list choice.
    this.cellList = cellList;
    // The 3D render panel's options (`() => options`), which Render speeds' "Use the render
    // panel's" takes; and what to do when the speeds changed (`(table) => ...`).
    this.renderOptions = renderOptions;
    this.onSpeedsChange = onSpeedsChange;
    this.speeds = null;
    this.editingSpeeds = false;
    this.account = account || { user: null };
    this.layout = layout;
    this.panels = panels;
    this.shown = false;
    this.pollTimer = 0;
    this.memorySeries = [];
    this.root = root;
    this.api = api;
    this.assets = assets;
    this.beforeReload = beforeReload;
    this.stopSaving = stopSaving;
    this.annotations = annotations;
    this.onRatioChange = onRatioChange;
    this.onExpertChange = onExpertChange;
    this.onIplMethodChange = onIplMethodChange;
    this.volumes = volumes;
    // A volume's defaults were changed here: the page asks for /api/volumes again
    // (and shows the new Flip Z where it was not set by hand); `(source, keys)`.
    this.onVolumesChange = onVolumesChange;
    // `(container, { onChange }) => view`: Volume alignment's bare-bones view (alignview.js),
    // made by the page so this module needs no three.js.
    this.makeAlignView = makeAlignView;
    this.alignment = null;
    // /api/volumes/settings: what was changed per volume, and what this account may change.
    this.volumeSettings = null;
    this.editingVolumes = false;
    this.iplThickness = iplThickness || ((source, { ask = true } = {}) => (ask ? api.iplThickness(source) : null));
    this.facts = {};
    this.ipl = {};
    this.built = false;
    // How the person arranged the tab (settingslayout.js), kept in this browser; null: the default.
    this.arrangement = null;
    this.storage = globalThis.localStorage ?? null;
  }

  /**
   * Called when the tab is shown: every section is read once, and the open ones are asked
   * again on a timer while the tab stays shown and the page visible (pollPlan).
   */
  async show() {
    if (!this.built) this._build();
    this.shown = true;
    if (this.drawers?.alignment && !this.drawers.alignment.section.hidden) {
      this.alignment?.opened(this.drawers.alignment.isOpen);
    }
    this._drawLayout();
    this._watchVisibility();
    this._syncPolling();
    await this._readAll();
  }

  /** Every section read once (not a poll: pollPlan rules only the timers). */
  _readAll() {
    return Promise.all([this._refreshBuild(), this._refreshStorage(), this._refreshVolumes(), this._refreshLog(),
      this._refreshServer({ whoami: true }), this._refreshSpeeds()]);
  }

  /**
   * A section was in a window of its own when this tab last reloaded (popout.js): the tab is
   * built now, which takes it back into its window, and read once to fill it.  Its timers
   * still wait for the tab to be shown (pollPlan).
   */
  async prepare() {
    if (this.built) return;
    this._build();
    await this._readAll();
  }

  /** Called when another tab is shown: both timers stop, and nothing is asked until it is shown again. */
  hide() {
    this.shown = false;
    this.alignment?.setFull(false);
    this.alignment?.view?.setPaused(true);
    this._syncPolling();
  }

  /** Whether a section can be seen: open, or in a window of its own, and not hidden. */
  _sectionVisible(name) {
    const d = this.drawers?.[name];
    return !!(d && !d.section.hidden && (d.isOpen || d.popped));
  }

  /** Start the timers pollPlan wants and stop the others; called on every change it depends on. */
  _syncPolling() {
    const plan = pollPlan({
      shown: this.shown, visible: document.visibilityState === 'visible',
      serverOpen: this._sectionVisible('server'), activityOpen: this._sectionVisible('activity'),
      admin: this.me?.admin, paused: this.activityPaused, pastDay: !!this.activityDay?.value,
    });
    if (plan.server && !this.pollTimer) {
      this.pollTimer = setInterval(() => { if (!this.polling) this._refreshServer(); }, SERVER_POLL_MS);
    } else if (!plan.server && this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = 0;
    }
    if (plan.activity && !this.activityTimer) {
      this.activityTimer = setInterval(() => { if (!this.activityAsking) this._refreshActivity(); }, ACTIVITY_POLL_MS);
    } else if (!plan.activity && this.activityTimer) {
      clearInterval(this.activityTimer);
      this.activityTimer = 0;
    }
    return plan;
  }

  /** The page hidden: the timers stop; visible again: they start, and what is open is read at once. */
  _watchVisibility() {
    if (this.onVisible) return;
    this.onVisible = () => {
      const plan = this._syncPolling();
      if (document.visibilityState !== 'visible' || !this.shown) return;
      if (plan.server && !this.polling) this._refreshServer();
      if (plan.activity) this._refreshActivity();
    };
    document.addEventListener('visibilitychange', this.onVisible);
  }

  _build() {
    this.built = true;
    this.root.replaceChildren();
    this.drawers = {};
    const note = this._takeNote();
    if (note) this.root.append(el('div', { class: 'card settings-note', role: 'status', text: note }));
    // Three regions (2.147.0): a left and a right column with a divider between them, and the
    // full width under both.  Each section goes where the person put it (its grip), else where
    // the default has it (settingslayout.js; as 2.99.1 laid the tab out): the server's at the
    // top right, Activity under it for a site admin; one column, the right's first, when narrow.
    const cols = el('div', { class: 'settings-cols' });
    this.regions = Object.fromEntries(REGIONS.map((region) => [region, el('div', {
      class: `settings-region ${region === 'wide' ? 'settings-wide' : 'settings-col'}`, 'data-region': region,
    })]));
    this.splitter = el('div', { class: 'settings-split', role: 'separator', tabindex: '0',
      'aria-orientation': 'vertical', 'aria-label': 'Width of the left column',
      help: 'Drag to set how wide the two columns are (← → with it focused); double-click: as they were' });
    // The right column first in the page: the server's is read first, by the keyboard and when narrow.
    cols.append(this.regions.right, this.splitter, this.regions.left);
    this.cols = cols;
    this.root.append(cols, this.regions.wide);
    const left = this.regions.left;
    const side = this.regions.right;
    this.serverBody = el('div', { class: 'settings-server-body' });
    const server = this._section('server', 'This server', [this.serverBody],
      { open: 'true', className: 'settings-server', parent: side });
    server.onToggle = (open) => { this._syncPolling(); if (open && this.shown && !this.polling) this._refreshServer(); };
    this._section('you', 'Your settings', [...this._buildAccount(), ...this._buildRendering(), ...this._buildLayout()],
      { open: 'true', className: 'settings-you', parent: left });
    this._section('browser', 'This browser', this._buildBrowser(), { open: 'spacious', className: 'settings-browser',
      parent: left });
    this._section('volumes', 'Volumes', this._buildVolumes(), { open: 'spacious', className: 'settings-volumes',
      parent: left, help: VOLUMES_HELP });
    // A site admin's (2.113.0): hidden until the server says this is one (_showActivity).  Not
    // moved into a window of its own: its view is a WebGL canvas of this page's.
    this.alignment = new AlignmentPanel({
      api: this.api, volumes: () => this.volumes() || [], makeView: this.makeAlignView,
      storage: globalThis.localStorage ?? null,
      onSaved: (source, answer) => this._alignmentSaved(source, answer),
      onChange: () => this.drawers?.alignment?.summary(this.alignment.summary()),
    });
    const alignment = this._section('alignment', 'Volume alignment', this.alignment.build(),
      { open: 'false', className: 'settings-alignment', id: 'settings-alignment', parent: left, popout: false,
        help: ALIGN_INTRO });
    alignment.onToggle = (open) => this.alignment.opened(open && this.shown);
    this.alignment.mount(alignment);
    this._section('speeds', 'Render speeds', this._buildSpeeds(), { open: 'spacious', className: 'settings-speeds',
      parent: left, help: SPEEDS_HELP });
    this._section('correction-log', 'Correction log', this._buildLog(),
      { open: 'spacious', className: 'settings-log-section', id: 'correction-log', parent: left,
        help: NO_FIT_NOW });
    // Volume Query (2.183.0) moved to its own tab, Advanced Find, in 2.190.0 (volumequery.js).
    // An admin's: hidden until the server says this is one (_drawAccount).
    const activity = this._section('activity', 'Activity', this._buildActivity(),
      { open: 'true', className: 'settings-activity', id: 'settings-activity', parent: side,
        help: ACTIVITY_HELP });
    this._showActivity(!!this.me?.admin);
    activity.onToggle = (open) => { this._syncPolling(); if (open && this.shown) this._refreshActivity(); };
    this._listenSplit();
    this._arrange();
    this._summaries();
  }

  // -- the layout as the person arranges it (2.147.0) -------------------------------------------

  /** The layout in force: the person's (kept in this browser), else the default for who they are. */
  arrangementNow() {
    const admin = !!this.me?.admin;
    if (this.arrangement === null) {
      const kept = readLayout(this.storage, { admin });
      this.arrangement = kept ?? false;
    }
    return this.arrangement ? cleanLayout(this.arrangement, { admin }) : defaultLayout(admin);
  }

  /** Keep `layout` as the person's and lay the tab out by it. */
  _keepArrangement(layout) {
    this.arrangement = layout;
    writeLayout(this.storage, layout);
    this._arrange();
  }

  /** Reset layout: the default for who the person is, every height and the divider as they were. */
  resetLayout() {
    this.arrangement = false;
    writeLayout(this.storage, null);
    this._arrange();
  }

  /** The sections shown (not hidden for who the person is), by name. */
  _shownSections() {
    return Object.entries(this.drawers || {}).filter(([, d]) => !d.section.hidden).map(([name]) => name);
  }

  /**
   * Every section into its region and place, each body as tall as the person set it, the divider
   * where it was left; a column with nothing shown in it gives the other the whole width.
   */
  _arrange() {
    // Never while a section, a foot or the divider is dragged: the tab asks the server on a timer,
    // and a section moved in the page then loses the pointer the drag holds.
    if (!this.regions || !this.drawers || this._drag || this._sizing) return;
    const layout = this.arrangementNow();
    for (const region of REGIONS) {
      const want = layout[region].map((name) => this.drawers[name]?.section).filter(Boolean);
      const have = [...this.regions[region].children].filter((e) => e.dataset?.section);
      // Only a region out of order is laid out again (a section moved loses its focus and pointer).
      if (want.length === have.length && want.every((e, i) => e === have[i])) continue;
      for (const section of want) this.regions[region].append(section);
    }
    for (const [name, drawer] of Object.entries(this.drawers)) {
      const body = drawer.section.querySelector(':scope > .drawer-body');
      const height = layout.heights[name];
      if (!body) continue;
      body.classList.toggle('settings-sized', !!height);
      body.style.height = height ? `${height}px` : '';
    }
    this.root.style.setProperty('--settings-split', String(layout.split));
    this.splitter?.setAttribute('aria-valuenow', String(Math.round(layout.split * 100)));
    this._markEmpty();
  }

  /** Which regions have nothing shown in them (`data-empty`): hidden but while a section is dragged. */
  _markEmpty() {
    const shown = new Set(this._shownSections());
    const empty = REGIONS.filter((region) => ![...this.regions[region].children]
      .some((e) => e.dataset?.section && shown.has(e.dataset.section)));
    for (const region of REGIONS) this.regions[region].toggleAttribute('data-empty', empty.includes(region));
    this.cols.dataset.empty = empty.filter((r) => r !== 'wide').join(' ');
  }

  /** A section's grip: dragged, it moves the section; ↑ ↓ ← → Home End move it by key. */
  _grip(name, title, section) {
    const grip = el('button', { type: 'button', class: 'settings-grip', text: '⠿',
      'aria-label': `Move ${title}`,
      help: 'Drag to move this section: up or down, to the other column, or under both at the full width. '
        + 'With it focused: ↑ ↓ to move it, ← → to the region beside, Home End to the top or bottom' });
    grip.addEventListener('keydown', (e) => {
      if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const layout = this.arrangementNow();
      const next = stepSection(layout, name, e.key, this._shownSections());
      if (next === layout) return;
      this._keepArrangement(next);
      grip.focus();
    });
    grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch { /* a synthetic event has no pointer */ }
      this._drag = { name, section, grip, id: e.pointerId, x: e.clientX, y: e.clientY, moving: false, drop: null };
    });
    grip.addEventListener('pointermove', (e) => this._dragMove(e));
    grip.addEventListener('pointerup', (e) => this._dragEnd(e, true));
    grip.addEventListener('pointercancel', (e) => this._dragEnd(e, false));
    grip.addEventListener('lostpointercapture', (e) => this._dragEnd(e, false));
    return grip;
  }

  /** The region under (x, y), or the nearest. */
  _regionAt(x, y) {
    let best = null;
    for (const region of REGIONS) {
      const box = this.regions[region].getBoundingClientRect();
      if (!box.width && !box.height) continue;
      const dx = x < box.left ? box.left - x : x > box.right ? x - box.right : 0;
      const dy = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
      const d = Math.hypot(dx, dy);
      if (!best || d < best.d) best = { region, d };
    }
    return best?.region ?? null;
  }

  _dragMove(e) {
    const drag = this._drag;
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moving) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return;
      drag.moving = true;
      this.root.classList.add('arranging');
      drag.section.classList.add('dragging');
      drag.marker = el('div', { class: 'settings-drop', 'aria-hidden': 'true' });
    }
    const region = this._regionAt(e.clientX, e.clientY);
    if (!region) return;
    const layout = this.arrangementNow();
    const all = layout[region].filter((n) => n !== drag.name);
    const shown = new Set(this._shownSections());
    const rects = all.filter((n) => shown.has(n) && this.drawers[n]).map((n) => {
      const box = this.drawers[n].section.getBoundingClientRect();
      return { name: n, top: box.top, bottom: box.bottom };
    });
    const index = dropIndex(rects, e.clientY, all);
    drag.drop = { region, index };
    const before = all.slice(index).find((n) => shown.has(n) && this.drawers[n]);
    if (before) this.regions[region].insertBefore(drag.marker, this.drawers[before].section);
    else this.regions[region].append(drag.marker);
  }

  _dragEnd(e, commit) {
    const drag = this._drag;
    if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    this._drag = null;
    drag.marker?.remove();
    drag.section.classList.remove('dragging');
    this.root.classList.remove('arranging');
    if (commit && drag.moving && drag.drop) {
      this._keepArrangement(moveSection(this.arrangementNow(), drag.name, drag.drop.region, drag.drop.index));
    }
  }

  /** A section's foot: dragged, it sets how tall the section's body is; double-click, as tall as it is. */
  _resizer(name, title, section) {
    const bar = el('div', { class: 'settings-resize', role: 'separator', tabindex: '0', 'aria-orientation': 'horizontal',
      'aria-label': `Height of ${title}`,
      help: 'Drag to set how tall this section is (↑ ↓ with it focused); double-click: as tall as it is' });
    const body = () => section.querySelector(':scope > .drawer-body');
    const set = (px, keep) => {
      const b = body();
      if (!b) return;
      b.classList.add('settings-sized');
      b.style.height = `${Math.max(80, Math.round(px))}px`;
      if (keep) this._keepArrangement(withHeight(this.arrangementNow(), name, px));
    };
    let start = null;
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      try { bar.setPointerCapture(e.pointerId); } catch { /* a synthetic event has no pointer */ }
      start = { id: e.pointerId, y: e.clientY, height: body()?.getBoundingClientRect().height ?? 0, moved: false };
      this._sizing = true;
    });
    bar.addEventListener('pointermove', (e) => {
      if (!start || e.pointerId !== start.id) return;
      start.moved = true;
      set(start.height + (e.clientY - start.y), false);
    });
    const end = (e) => {
      if (!start || e.pointerId !== start.id) return;
      const done = start;
      start = null;
      this._sizing = false;
      if (done.moved) set(done.height + (e.clientY - done.y), true);
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    bar.addEventListener('dblclick', () => this._keepArrangement(withHeight(this.arrangementNow(), name, null)));
    bar.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const now = body()?.getBoundingClientRect().height ?? 0;
      set(now + (e.key === 'ArrowDown' ? 1 : -1) * (e.shiftKey ? 100 : 20), true);
    });
    return bar;
  }

  /** The divider between the columns: dragged, ← →, or double-clicked back to the default. */
  _listenSplit() {
    const bar = this.splitter;
    let dragging = null;
    const share = (x) => {
      const box = this.cols.getBoundingClientRect();
      return box.width ? (x - box.left) / box.width : SPLIT.default;
    };
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      try { bar.setPointerCapture(e.pointerId); } catch { /* a synthetic event has no pointer */ }
      dragging = e.pointerId;
      this._sizing = true;
      this.root.classList.add('splitting');
    });
    bar.addEventListener('pointermove', (e) => {
      if (dragging !== e.pointerId) return;
      const layout = withSplit(this.arrangementNow(), share(e.clientX));
      this.root.style.setProperty('--settings-split', String(layout.split));
    });
    const end = (e) => {
      if (dragging !== e.pointerId) return;
      dragging = null;
      this._sizing = false;
      this.root.classList.remove('splitting');
      this._keepArrangement(withSplit(this.arrangementNow(), share(e.clientX)));
    };
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
    bar.addEventListener('dblclick', () => this._keepArrangement(withSplit(this.arrangementNow(), SPLIT.default)));
    bar.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const layout = this.arrangementNow();
      this._keepArrangement(withSplit(layout, layout.split + (e.key === 'ArrowRight' ? 0.02 : -0.02)));
    });
  }

  /**
   * A section that folds to its title and a line saying what is in it (drawer.js), with a tag
   * at the right of its bar saying whose it is (SCOPES).  Each can move into a window of its
   * own (popout.js; the Correction log and Activity since 2.86.0, every section since 2.109.0).
   * `help`: what the section is, on its title's hover (it stood at its top until 2.216.0).
   */
  _section(name, title, children, { open, className, id = null, parent = this.root, popout = true, help = '' }) {
    const scope = SCOPES[name];
    const { section, body } = makeDrawer(document, {
      name: `settings-${name}`, title, open, id, className: `card settings-section ${className}`,
      extra: scope ? [el('span', { class: 'settings-scope', text: scope.text, help: scope.help })] : [],
    });
    body.append(...children);
    if (help) explain(section.querySelector('.drawer-title'), help);
    section.dataset.section = name;
    section.querySelector(':scope > .drawer-bar')?.prepend(this._grip(name, title, section));
    section.append(this._resizer(name, title, section));
    parent.append(section);
    const drawer = new Drawer(section);
    this.drawers[name] = drawer;
    if (popout) this.panels?.attach(drawer, `${title} · Settings`, { onChange: () => this._syncPolling() });
    return drawer;
  }

  /** Activity shown (an admin) or hidden, and the panel's two columns with it. */
  _showActivity(on) {
    const activity = this.drawers?.activity;
    if (!activity) return;
    activity.section.hidden = !on;
    // The default layout is a site admin's or everyone else's (settingslayout.js).
    this.root.classList.toggle('with-activity', on);
    // Volume alignment is a site admin's too (2.113.0).
    const alignment = this.drawers?.alignment;
    if (alignment) {
      alignment.section.hidden = !on;
      if (on) this.alignment?.refresh();
      this.alignment?.opened(on && this.shown && alignment.isOpen);
    }
    // Who the person is decides the default layout and what is shown: laid out again when it changed.
    if (this._admin !== on) {
      this._admin = on;
      this._arrange();
    }
  }

  /** Move a section's body into a window of its own, or bring that window to the front. */
  /** The folded sections' lines. */
  _summaries() {
    const d = this.drawers;
    if (!d) return;
    const who = this.me ? (this.me.user || (this.me.login ? 'not signed in' : 'sign-in off')) : (this.account.user || '');
    const tier = this.layout ? tierText(this.layout.info().choice, this.layout.info().tier) : '';
    d.you.summary([who && `${who}${this.me?.admin ? ' (admin)' : ''}`, restoreWords(this.restoreMode),
      this.expert ? 'unbuildable cells left unbuilt' : '', tier && `layout ${tier}`].filter(Boolean).join(' · '));
    if (this.alignment) d.alignment?.summary(this.alignment.summary());
    if (this.rows) {
      const total = this.rows.reduce((sum, row) => sum + row.bytes, 0);
      const check = buildCheck(this.assets, this.server);
      d.browser.summary(`${check.state === 'same' ? 'page is the server’s build' : check.state === 'differs'
        ? 'page is an older build' : 'build not checked'} · ${this.rows.length} kinds of saved items, ${formatBytes(total)}`);
    }
  }

  // -- your settings ------------------------------------------------------------

  _buildAccount() {
    this.accountText = el('span', { class: 'settings-text', id: 'settings-account' });
    this.signOut = el('a', { class: 'button-link', href: '/logout', text: 'Sign out', hidden: true,
      help: 'Sign out of this site; your sessions and saved settings stay in this browser' });
    this._drawAccount();
    return [el('h4', { text: 'Account' }), el('div', { class: 'row settings-account' }, [this.accountText, this.signOut])];
  }

  _drawAccount() {
    if (!this.accountText) return;
    const me = this.me;
    const user = me ? me.user : this.account.user;
    this.accountText.replaceChildren(...(user
      ? ['Signed in as ', el('strong', { text: user }), me?.admin ? ' · admin of this server' : '']
      : [me && !me.login ? 'Sign-in is off on this server: anyone who reaches it can use it.' : 'Not signed in.']));
    this.signOut.hidden = !user;
  }

  _buildRendering() {
    const store = browserStore('localStorage');
    const restore = restoreDefaults(store);
    this.restoreBox = el('input', { id: 'restore-defaults', type: 'checkbox', checked: restore !== 'off',
      onchange: () => this._restoreChanged() });
    this.restoreAllBox = el('input', { id: 'restore-defaults-all', type: 'checkbox', checked: restore === 'all',
      disabled: restore === 'off', onchange: () => this._restoreChanged() });
    this.restoreStatus = el('p', { class: 'settings-text muted', role: 'status' });
    this.failureSelect = el('select', { id: 'expert-render', onchange: () => this._expertChanged() },
      FAILURE_CHOICES.map(([value, label]) => el('option', { value, text: label })));
    this.failureSelect.value = expertRender(store) ? 'mark' : 'fallback';
    this.expertStatus = el('p', { class: 'settings-text muted', role: 'status' });
    this.iplSelect = el('select', { id: 'ipl-method', onchange: () => this._iplMethodChanged() },
      IPL_METHOD_CHOICES.map(([value, label]) => el('option', {
        value, text: value === IPL_METHOD_DEFAULT ? `${label} (default)` : label,
      })));
    this.iplSelect.value = iplMethod(store);
    this.iplStatus = el('p', { class: 'settings-text muted', role: 'status' });
    return [
      el('h4', { text: 'Rendering' }),
      el('label', { class: 'settings-check', 'data-help': RESTORE_HELP }, [
        this.restoreBox, 'Restore sessions with default renders (faster)',
      ]),
      el('label', { class: 'settings-check settings-sub', 'data-help': RESTORE_HELP }, [
        this.restoreAllBox, 'Also for cells with a render of their own (remembered here or attached on the server)',
      ]),
      this.restoreStatus,
      el('label', { class: 'settings-field', 'data-help': FAILURE_HELP }, [
        'When settings cannot build a cell ', this.failureSelect,
      ]),
      this.expertStatus,
      el('label', { class: 'settings-field', 'data-help': IPL_METHOD_HELP }, [
        'IPL depth measured ', this.iplSelect,
      ]),
      this.iplStatus,
    ];
  }

  _restoreChanged() {
    const on = this.restoreBox.checked;
    this.restoreAllBox.disabled = !on;
    if (!on) this.restoreAllBox.checked = false;
    const mode = !on ? 'off' : this.restoreAllBox.checked ? 'all' : 'own';
    this.restoreMode_ = mode;
    const kept = setRestoreDefaults(browserStore('localStorage'), mode);
    this.restoreStatus.textContent = kept ? ''
      : 'This browser will not keep site data (a private window, or storage turned off): '
        + 'the choice holds until the page is reloaded.';
    this._summaries();
  }

  /** How a person's Restore builds the cells: 'off', 'own' or 'all' (what this page uses even when not kept). */
  get restoreMode() {
    return this.restoreMode_ ?? restoreDefaults(browserStore('localStorage'));
  }

  _buildLayout() {
    this.tierSelect = el('select', { id: 'layout-tier', onchange: () => this._tierChanged() }, [
      el('option', { value: 'auto', text: 'Auto: follow the window (default)' }),
      ...TIERS.map((t) => el('option', { value: t, text: TIER_LABELS[t] })),
    ]);
    this.tierText = el('p', { class: 'settings-text muted', id: 'layout-size' });
    this.cellModeSelect = el('select', { id: 'cell-list-mode', onchange: () => this._cellModeChanged() },
      Object.entries(CELL_LIST_LABELS).map(([value, text]) => el('option', { value, text })));
    this.cellModeText = el('p', { class: 'settings-text muted', id: 'cell-list-mode-now' });
    window.addEventListener('resize', () => { if (this.shown) this._drawLayout(); });
    return [
      el('h4', { text: 'Layout' }),
      el('label', { class: 'settings-field', 'data-help': TIER_HELP }, ['Size ', this.tierSelect]),
      this.tierText,
      el('label', { class: 'settings-field', 'data-help': CELL_LIST_HELP }, ['Cell list ', this.cellModeSelect]),
      this.cellModeText,
    ];
  }

  _drawLayout() {
    if (!this.tierSelect || !this.layout) return;
    const now = this.layout.info();
    this.tierSelect.value = now.choice;
    this.tierText.textContent = `${sizeText(now.width, now.height, now.ratio)} · ${tierText(now.choice, now.tier)}`;
    this.drawCellList();
    this._summaries();
  }

  /** The Cell list choice and what is in effect (the cell list calls this when it changes). */
  drawCellList() {
    const list = this.cellList?.();
    if (!this.cellModeSelect || !list) return;
    this.cellModeSelect.value = list.choice;
    this.cellModeText.textContent = list.mode === 'overlay'
      ? 'Now over the view: ◀, a click in the view or Esc folds it to a rail of the cells'
      : 'Now beside the view: ◀ hides it';
  }

  _cellModeChanged() {
    const kept = this.cellList?.()?.choose(this.cellModeSelect.value);
    this.drawCellList();
    if (kept === false) {
      this.cellModeText.textContent += '. This browser will not keep it: it holds until the page is reloaded.';
    }
  }

  _tierChanged() {
    const kept = this.layout?.choose(this.tierSelect.value);
    this._drawLayout();
    if (kept === false) {
      this.tierText.textContent += '. This browser will not keep it: it holds until the page is reloaded.';
    }
  }

  /** Open the section at Layout and point at it: the status bar's tier chip does this. */
  showLayout() {
    if (!this.built) return;
    this.drawers.you.set(true);
    this.tierSelect.scrollIntoView({ block: 'nearest' });
    this.tierSelect.focus();
  }

  // -- this browser ------------------------------------------------------------------

  _buildBrowser() {
    this.buildText = el('p', { class: 'settings-text' });
    this.storageBody = el('tbody');
    this.storageTotal = el('p', { class: 'settings-text muted' });
    this.resetButton = el('button', { type: 'button', text: 'Reset the ticked items and reload', disabled: true,
      onclick: () => this._resetStorage() });
    return [
      el('h4', { text: 'This page' }),
      this.buildText,
      el('div', { class: 'row settings-actions' }, [
        el('button', { type: 'button', text: 'Check again', onclick: () => this._refreshBuild() }),
        el('button', { type: 'button', text: 'Copy details', help: 'Copy this page’s build, the server’s, the window '
          + 'and the browser, for a bug report', onclick: () => this._copyDetails() }),
        el('button', { type: 'button', text: 'Clear cached files and reload', help: 'Drops what this browser has cached '
          + 'of the site (the page, its scripts and styles) and reloads, so the page is the build the server serves. '
          + 'Your sessions, saved settings and sign-in stay.', onclick: () => this._clearBrowserCache() }),
      ]),
      el('h4', { text: 'Saved in this browser' }),
      el('div', { class: 'settings-scroll' }, el('table', { class: 'settings-table' }, [this.storageBody])),
      this.storageTotal,
      el('div', { class: 'row settings-actions' }, [this.resetButton]),
    ];
  }

  _buildVolumes() {
    this.volumeBody = el('tbody');
    this.volumeStatus = el('p', { class: 'settings-text muted', role: 'status' });
    const numeric = new Set(['Pixel nm', 'Section nm', 'Sections']);
    const head = el('thead', {}, el('tr', {}, VOLUME_COLUMNS.map(([name, help]) => el('th', {
      text: name, help, class: numeric.has(name) ? 'num' : null }))));
    this.volumeEditButton = el('button', { type: 'button', text: 'Change defaults', hidden: true,
      help: 'Change the defaults of the volumes you review, for everyone who opens them',
      onclick: () => this._toggleVolumeEditing() });
    this.volumeEditNote = el('p', { class: 'settings-text', hidden: true, text: 'A change here is kept on the '
      + 'server for everyone who opens the volume, at once, and listed below with your name. Flip Z changes '
      + 'only for browsers that have not set it by hand on the volume. ↺ puts the built-in value back.' });
    this.volumeHistoryCount = el('span');
    this.volumeHistoryBody = el('tbody');
    this.volumeHistory = el('details', { class: 'settings-volume-history', hidden: true }, [
      el('summary', {}, this.volumeHistoryCount),
      el('div', { class: 'settings-scroll' }, el('table', { class: 'settings-table settings-log-table' }, [
        el('thead', {}, el('tr', {}, explainedHeads([...CHANGE_HEADS,
          ['Volume', 'The volume whose default changed.'], ['Setting', 'Which default changed.'], ...FROM_TO_HEADS]))),
        this.volumeHistoryBody,
      ])),
    ]);
    return [
      this.volumeEditNote,
      el('div', { class: 'settings-scroll' }, el('table', { class: 'settings-table settings-volume-table' }, [head, this.volumeBody])),
      this.volumeStatus,
      el('div', { class: 'row settings-actions' }, [
        el('button', { type: 'button', text: 'Check again', onclick: () => this._refreshVolumes() }),
        this.volumeEditButton,
        el('span', { class: 'settings-text muted' }, [
          'Every parameter: ',
          el('a', { href: '/api/volumes/parameters', target: '_blank', rel: 'noopener', text: 'JSON',
            help: 'Each parameter of a volume: its type, unit, meaning, where it comes from and whether it '
              + 'may be changed here' }),
          ' · ',
          el('a', { href: '/api/volumes/parameters?format=csv', download: 'sbfsem-volume-parameters.csv',
            text: 'CSV', help: 'The same list as a table' }),
        ]),
      ]),
      this.volumeHistory,
    ];
  }

  _toggleVolumeEditing() {
    this.editingVolumes = !this.editingVolumes;
    this._drawVolumes();
  }

  /** A changeable cell as its control, for a Reviewer while Change defaults is on. */
  _volumeControl(row, cell) {
    const edit = cell.edit;
    const send = (value) => this._changeVolume(row.name, { [edit.key]: value });
    let control;
    if (edit.kind === 'bool') {
      control = el('input', { type: 'checkbox', 'data-setting': edit.key, help: `${edit.label} on by default`,
        'aria-label': `${edit.label} on by default`,
        onchange: (e) => send(e.target.checked) });
      control.checked = Boolean(edit.value);
    } else if (edit.kind === 'choice') {
      control = el('select', { 'data-setting': edit.key, 'aria-label': edit.label, onchange: (e) => send(e.target.value) },
        edit.choices.map(([value, label]) => el('option', { value, text: label })));
      control.value = edit.value;
    } else if (edit.kind === 'retina') {
      control = this._retinaControl(row, edit, send);
    } else {
      control = el('input', { type: 'text', 'data-setting': edit.key, class: 'settings-volume-note-input',
        maxlength: this.volumeSettings?.note_max || 500, placeholder: 'A note for everyone',
        onchange: (e) => send(e.target.value) });
      control.value = edit.value || '';
    }
    const reset = edit.changed
      ? el('button', { type: 'button', class: 'settings-reset', text: '↺',
        help: `Back to the built-in value (${settingText(edit.key, edit.builtin)}) for everyone`,
        onclick: () => send(null) })
      : null;
    return el('td', { class: cell.class?.includes('settings-changed') ? 'settings-changed' : null, help: cell.title },
      [control, reset]);
  }

  /**
   * The Retina column's editor: eccentricity, quadrant, eye and source, kept together by Save
   * (an edit of one field alone would redraw the table under the others).
   */
  _retinaControl(row, edit, send) {
    const now = edit.value || {};
    const hint = RETINA_HINTS[row.name];
    const mm = el('input', { type: 'number', min: '0', max: String(RETINA_MAX_MM), step: '0.01',
      class: 'settings-retina-mm', 'data-retina': 'eccentricity', help: 'Eccentricity, mm from the fovea',
      placeholder: 'mm', 'aria-label': 'Eccentricity in mm' });
    mm.value = now.eccentricity_mm ?? '';
    const quadrant = el('select', { 'data-retina': 'quadrant', help: 'Quadrant', 'aria-label': 'Quadrant' },
      [el('option', { value: '', text: 'quadrant' }), ...RETINA_QUADRANTS.map((q) => el('option', { value: q, text: q }))]);
    quadrant.value = now.quadrant || '';
    const eye = el('select', { 'data-retina': 'eye', help: 'Eye', 'aria-label': 'Eye' },
      [el('option', { value: '', text: 'eye' }), ...RETINA_EYES.map((e) => el('option', { value: e, text: e }))]);
    eye.value = now.eye || '';
    const source = el('input', { type: 'text', 'data-retina': 'source', class: 'settings-volume-note-input',
      maxlength: String(RETINA_SOURCE_MAX), placeholder: 'Where the numbers come from',
      help: 'A paper, a lab notebook or a person', 'aria-label': 'Source' });
    source.value = now.source || '';
    const said = el('span', { class: 'error', hidden: true });
    const save = el('button', { type: 'button', 'data-setting': edit.key, text: 'Save',
      help: hint ? `The papers put it ${hint}: a hint, not a value` : 'Keep these for everyone',
      onclick: () => {
        try {
          send(retinaValue({ eccentricity: mm.value, quadrant: quadrant.value, eye: eye.value, source: source.value }));
        } catch (error) {
          said.textContent = error.message;
          said.hidden = false;
        }
      } });
    return el('span', { class: 'settings-retina' }, [mm, quadrant, eye, source, save, said]);
  }

  /**
   * Volume alignment saved `source` for everyone: the page draws it so, and the Volumes card
   * shows its Placement and Flatten (2.124.0) and the history with the change.
   */
  async _alignmentSaved(source, answer) {
    if (answer && this.volumeSettings?.volumes) {
      const { values, builtin, changed, editable, right, inert } = answer;
      this.volumeSettings.volumes[source] = { values, builtin, changed, editable, right, inert,
        private: answer.private ?? null };
      this.volumeSettings.history = [...[...(answer.changes || [])].reverse(),
        ...(this.volumeSettings.history || [])];
    }
    await this.onVolumesChange?.(source, ['placement', 'flatten', 'flatten_grid']);
    this._drawVolumes();
  }

  /** Change `source`'s settings for everyone, then show the card and the page with them. */
  async _changeVolume(source, changes) {
    const name = (this.volumes() || []).find((v) => v.name === source)?.display_name || source;
    this.volumeStatus.textContent = `Saving ${name}…`;
    try {
      const answer = await this.api.changeVolumeSettings(source, changes);
      const { values, builtin, changed, editable, right, inert } = answer;
      if (this.volumeSettings?.volumes) {
        this.volumeSettings.volumes[source] = { values, builtin, changed, editable, right, inert };
        this.volumeSettings.history = [...[...(answer.changes || [])].reverse(),
          ...(this.volumeSettings.history || [])];
      }
      await this.onVolumesChange?.(source, Object.keys(changes));
      const said = (answer.changes || []).map((c) => `${settingLabel(c.key)} `
        + `${settingText(c.key, c.new)} (was ${settingText(c.key, c.old)})`);
      this.volumeStatus.textContent = said.length
        ? `${name}: ${said.join(', ')}, for everyone.` : `${name}: nothing changed.`;
    } catch (error) {
      this.volumeStatus.textContent = `Not changed: ${error.detail || error.message || error}`;
    }
    this._drawVolumes();
  }

  _drawVolumeHistory() {
    const rows = historyRows(this.volumeSettings?.history, {
      volumeName: (source) => {
        const v = (this.volumes() || []).find((x) => x.name === source);
        return v ? v.display_name : source;
      },
    });
    this.volumeHistory.hidden = !rows.length;
    this.volumeHistoryCount.textContent = `Changes to the volumes’ defaults (${rows.length})`;
    this.volumeHistoryBody.replaceChildren(...rows.map((r) => el('tr', {}, [
      el('td', { text: r.when }),
      el('td', { text: r.who, help: r.right ? `As ${r.right}` : null }),
      el('td', { text: r.volume }),
      el('td', { text: r.setting }),
      el('td', { text: r.from }),
      el('td', { text: r.to }),
    ])));
  }

  _drawVolumes() {
    const rows = volumeRows(this.volumes(), { facts: this.facts, ipl: this.ipl, settings: this.volumeSettings });
    const mayEdit = rows.some((row) => row.editable);
    if (!mayEdit) this.editingVolumes = false;
    this.volumeEditButton.hidden = !mayEdit;
    this.volumeEditButton.textContent = this.editingVolumes ? 'Done' : 'Change defaults';
    this.volumeEditNote.hidden = !this.editingVolumes;
    this._drawVolumeHistory();
    const changed = this.volumeSettings?.history?.length || 0;
    this.drawers?.volumes?.summary(rows.length
      ? `${plural(rows.length, 'volume')} you may open`
        + (changed ? ` · ${plural(changed, 'change')} to their defaults` : '') + (mayEdit ? ' · you may change some' : '')
      : 'the list has not arrived yet');
    if (!rows.length) {
      this.volumeBody.replaceChildren(el('tr', {}, el('td', {
        class: 'muted', colspan: VOLUME_COLUMNS.length, text: 'The volume list has not arrived yet.' })));
      return;
    }
    this.volumeBody.replaceChildren(...rows.map((row) => el('tr', { 'data-volume': row.name }, row.cells.map((cell) => {
      if (cell.measure) {
        return el('td', {}, el('button', { type: 'button', class: 'settings-measure', text: cell.text, help: cell.title,
          onclick: () => this._measureIpl(row.name) }));
      }
      // A setting that does nothing on this volume stays as text, with why in its title.
      if (this.editingVolumes && row.editable && cell.edit && !cell.edit.inert) return this._volumeControl(row, cell);
      return el('td', { class: cell.class, text: cell.text, help: cell.title });
    }))));
  }

  async _refreshVolumes() {
    if (!this.volumeBody) return;
    const volumes = (this.volumes() || []).filter((v) => v.is_odata);
    this._drawVolumes();
    this.alignment?.refresh();
    // What this page has measured already (the Stratification tab), without asking.
    for (const v of volumes) {
      if (!v.has_boundary || this.ipl[v.name]?.answer) continue;
      this.iplThickness(v.name, { ask: false })?.then((answer) => {
        this.ipl[v.name] = { answer };
        this._drawVolumes();
      }, () => {});
    }
    const settings = this.api.volumeSettings?.().then((answer) => {
      this.volumeSettings = answer;
      this._drawVolumes();
    }, () => {});  // An older server, or none: the card stays read-only.
    const asked = await Promise.allSettled(volumes.map((v) => this.api.volumeFacts(v.name)));
    await settings;
    const failed = [];
    asked.forEach((result, i) => {
      if (result.status === 'fulfilled') this.facts[volumes[i].name] = result.value;
      else {
        const error = String(result.reason?.message || result.reason);
        // A volume answered before keeps that answer; one never answered says why.
        if (!this.facts[volumes[i].name]?.scale_nm) this.facts[volumes[i].name] = { error };
        failed.push(`${volumes[i].display_name} (${error})`);
      }
    });
    this.volumeStatus.textContent = failed.length ? `No answer for ${failed.join(', ')}.` : '';
    this._drawVolumes();
  }

  async _measureIpl(source) {
    this.ipl[source] = { asking: true };
    this._drawVolumes();
    try {
      this.ipl[source] = { answer: await this.iplThickness(source, { ask: true }) };
    } catch (error) {
      this.ipl[source] = { error };
    }
    this._drawVolumes();
  }

  // -- render speeds (2.97.0) ------------------------------------------------------

  _buildSpeeds() {
    this.speedBody = el('tbody');
    this.speedHead = el('tr');
    this.speedStatus = el('p', { class: 'settings-text muted', role: 'status' });
    this.speedEditButton = el('button', { type: 'button', text: 'Change speeds', hidden: true,
      help: 'Set Fast, Recommended or Best for a kind of cell, for everyone', onclick: () => {
        this.editingSpeeds = !this.editingSpeeds;
        this._drawSpeeds();
      } });
    this.speedEditNote = el('p', { class: 'settings-text', hidden: true, text: 'Set the 3D render’s options as '
      + 'the speed should build (Render options), then press “Use the render panel’s” in its box: every cell of '
      + 'that kind takes it, for everyone, at once, and the change is listed below with your name. ↺ puts the '
      + 'speed the app ships back. The view’s options (Clip IPL) are never part of a speed.' });
    this.speedHistoryCount = el('span');
    this.speedHistoryBody = el('tbody');
    this.speedHistory = el('details', { class: 'settings-speed-history', hidden: true }, [
      el('summary', {}, this.speedHistoryCount),
      el('div', { class: 'settings-scroll' }, el('table', { class: 'settings-table settings-log-table' }, [
        el('thead', {}, el('tr', {}, explainedHeads([...CHANGE_HEADS,
          ['Cells', 'The kind of cell it is for, by how the cell is annotated.'],
          ['Speed', 'Which speed changed: Fast, Recommended or Best.'], ...FROM_TO_HEADS]))),
        this.speedHistoryBody,
      ])),
    ]);
    return [
      this.speedEditNote,
      el('div', { class: 'settings-scroll' }, el('table', { class: 'settings-table settings-speed-table' }, [
        el('thead', {}, this.speedHead), this.speedBody,
      ])),
      this.speedStatus,
      el('div', { class: 'row settings-actions' }, [
        el('button', { type: 'button', text: 'Check again', onclick: () => this._refreshSpeeds() }),
        this.speedEditButton,
      ]),
      this.speedHistory,
    ];
  }

  async _refreshSpeeds() {
    if (!this.speedBody) return;
    try {
      this.speeds = await this.api.renderSpeeds();
      this.speedStatus.textContent = '';
    } catch (error) {
      this.speedStatus.textContent = `The server did not say (${error?.message || error}).`;
    }
    this._drawSpeeds();
  }

  _drawSpeeds() {
    const answer = this.speeds;
    const rows = speedRows(answer);
    const mayEdit = !!answer?.editable;
    if (!mayEdit) this.editingSpeeds = false;
    this.speedEditButton.hidden = !mayEdit;
    this.speedEditButton.textContent = this.editingSpeeds ? 'Done' : 'Change speeds';
    this.speedEditNote.hidden = !this.editingSpeeds;
    const changed = Object.values(answer?.changed || {}).reduce((n, tiers) => n + Object.keys(tiers).length, 0);
    this.drawers?.speeds?.summary(rows.length
      ? (changed ? `${plural(changed, 'speed')} set by a site admin` : 'as the app ships them')
        + (mayEdit ? ' · you may change them' : '')
      : 'not read yet');
    this.speedHead.replaceChildren(el('th', { text: 'Cells annotated with' }),
      ...(answer?.tiers || []).map((t) => el('th', { text: t.label })));
    this.speedBody.replaceChildren(...rows.map((row) => el('tr', { 'data-kind': row.kind }, [
      el('th', { text: row.label, help: row.help, scope: 'row' }),
      ...row.cells.map((cell) => el('td', { 'data-tier': cell.tier, class: cell.change ? 'settings-changed' : null,
        help: cell.title }, [
        el('div', { class: 'settings-speed-technique', text: `${cell.change ? '◆ ' : ''}${cell.technique}` }),
        el('div', { class: 'settings-speed-knobs muted', text: cell.knobs.join(' · ') }),
        this.editingSpeeds ? el('div', { class: 'row settings-speed-edit' }, [
          el('button', { type: 'button', text: 'Use the render panel’s', 'data-speed-use': `${row.kind}:${cell.tier}`,
            disabled: !this.renderOptions,
            help: `Set ${cell.label} for ${row.label.toLowerCase()} to what the 3D render’s options say now`,
            onclick: () => this._useRenderPanel(row, cell) }),
          cell.change ? el('button', { type: 'button', class: 'icon-btn', text: '↺', 'data-speed-reset': `${row.kind}:${cell.tier}`,
            help: `Put back the ${cell.label} the app ships (${speedWords(answer.builtin?.[cell.tier]).technique})`,
            onclick: () => this._changeSpeed(row, cell, null) }) : null,
        ]) : null,
      ])),
    ])));
    const history = speedHistoryRows(answer);
    this.speedHistory.hidden = !history.length;
    this.speedHistoryCount.textContent = `Changes to the render speeds (${history.length})`;
    this.speedHistoryBody.replaceChildren(...history.map((r) => el('tr', {}, [
      el('td', { text: r.when }), el('td', { text: r.who, help: r.right ? `As ${r.right}` : null }),
      el('td', { text: r.kind }), el('td', { text: r.speed }), el('td', { text: r.from }), el('td', { text: r.to }),
    ])));
  }

  _useRenderPanel(row, cell) {
    const set = speedFromPanel(this.renderOptions?.());
    const words = speedWords(set);
    const ask = `Set ${cell.label} for cells with ${row.label.toLowerCase()} to ${words.technique}`
      + `${words.knobs.length ? ` (${words.knobs.join(', ')})` : ''}, for everyone?`;
    const view = this.root?.ownerDocument?.defaultView;
    if (view?.confirm && !view.confirm(ask)) return;
    this._changeSpeed(row, cell, set);
  }

  async _changeSpeed(row, cell, set) {
    this.speedStatus.textContent = 'Saving…';
    try {
      this.speeds = await this.api.changeRenderSpeed(row.kind, cell.tier, set);
      this.speedStatus.textContent = this.speeds?.change
        ? `${cell.label} for ${row.label.toLowerCase()} is now ${speedWords(this.speeds.change.new).technique}, for everyone.`
        : `${cell.label} for ${row.label.toLowerCase()} was already that.`;
      this.onSpeedsChange?.(this.speeds?.table ?? null);
    } catch (error) {
      this.speedStatus.textContent = `Not changed: ${error?.detail || error?.message || error}`;
    }
    this._drawSpeeds();
  }

  _iplMethodChanged() {
    const method = this.iplSelect.value;
    const kept = setIplMethod(browserStore('localStorage'), method);
    this.iplStatus.textContent = kept ? ''
      : 'This browser will not keep site data (a private window, or storage turned off): '
        + 'the choice holds until the page is reloaded.';
    this.onIplMethodChange?.(method);
  }

  /** The IPL depth method chosen: what this page uses even when the browser would not keep it. */
  get iplMethod() {
    return this.iplSelect ? this.iplSelect.value : iplMethod(browserStore('localStorage'));
  }

  _expertChanged() {
    const on = this.failureSelect.value === 'mark';
    const kept = setExpertRender(browserStore('localStorage'), on);
    this.expertStatus.textContent = kept ? ''
      : 'This browser will not keep site data (a private window, or storage turned off): '
        + 'the choice holds until the page is reloaded.';
    this.onExpertChange?.(on);
    this._summaries();
  }

  /** Whether a cell its settings cannot build is left unbuilt: what this page uses even when not kept. */
  get expert() {
    return this.failureSelect ? this.failureSelect.value === 'mark' : expertRender(browserStore('localStorage'));
  }

  // -- activity (an admin's, 2.94.0) ---------------------------------------------------

  _buildActivity() {
    this.activityLive = el('p', { class: 'settings-text muted settings-live' });
    // Live, or a past day (2.96.0): the days the server keeps, filled in from its first answer.
    this.activityDay = el('select', { id: 'settings-activity-day', 'aria-label': 'What to show',
      onchange: () => this._activityDayChanged() }, [el('option', { value: '', text: 'Live' })]);
    this.activitySave = el('a', { class: 'button-link', text: 'Save day .jsonl', download: '',
      help: 'Every request and ended build of the day shown (today, while Live), polls included, as JSON lines' });
    this.activityWho = el('select', { id: 'settings-activity-who', 'aria-label': 'Whose requests to list',
      onchange: () => this._refreshActivity() }, [el('option', { value: '', text: 'Everyone' })]);
    this.activityPolls = el('input', { type: 'checkbox', id: 'settings-activity-polls',
      onchange: () => this._refreshActivity() });
    this.activityPause = el('button', { type: 'button', text: 'Pause', 'aria-pressed': 'false',
      help: 'Stop asking the server, to read the lists as they are', onclick: () => this._toggleActivityPause() });
    this.activityPeopleBody = el('tbody');
    this.activityBuildBody = el('tbody');
    // Where someone not signed in asked from (2.101.2, the user's question of 2026-12-15).
    this.activityVisitorBody = el('tbody');
    this.activityVisitorsHead = el('h4', {},
      explain(el('span', { text: 'Not signed in, by address' }), VISITORS_HELP));
    this.activityVisitorsNote = el('p', { class: 'settings-text muted settings-activity-visitors-note' });
    this.activityLines = el('div', { class: 'settings-activity-lines', role: 'log',
      'aria-label': 'Requests, newest first' });
    this.activityStatus = el('p', { class: 'settings-text muted', role: 'status' });
    const head = (names) => el('thead', {}, el('tr', {}, explainedHeads(names)));
    this.activityVisitorsWrap = el('div', { class: 'settings-scroll' }, el('table', {
      class: 'settings-table settings-activity-visitors' }, [
      head([['Address', 'Where the requests came from'], ['Last seen'],
        ['Requests', 'Requests (not polls); turned away: sent to the sign-in page or answered 401 by it; '
          + 'refused: answered 400 to 499, a wrong password among them'],
        ['Asked for', 'What it asked, the latest first: a path the sign-in turned away is what it was after'],
        ['Browser', 'What its User-Agent says it is; the sender writes it, so a bot can claim to be a browser']]),
      this.activityVisitorBody,
    ]));
    return [
      this.activityLive,
      el('div', { class: 'row settings-actions' }, [
        el('label', { for: 'settings-activity-day', text: 'Showing' }), this.activityDay,
        el('label', { for: 'settings-activity-who', text: 'Requests of' }), this.activityWho,
        el('label', { class: 'check', help: 'Also list what a page asks again on a timer: a build’s progress, '
          + 'the build stamp, this tab’s own (live only: an admin’s polls are not kept on disk)' },
        [this.activityPolls, ' Show polls']),
        this.activityPause,
        el('button', { type: 'button', text: 'Refresh', onclick: () => this._refreshActivity() }),
        this.activitySave,
      ]),
      el('h4', { text: 'People' }),
      el('div', { class: 'settings-scroll' }, el('table', { class: 'settings-table settings-activity-people' }, [
        head([['Person'], ['Last seen'], ['Last 5 min', 'Requests in the last five minutes, polls not counted'],
          ['Waiting', 'Requests waiting for their answer now'], ['Builds', 'Builds they asked for, running and waiting'],
          ['Cells', 'The cells they asked about, the latest first'], ['Last request']]),
        this.activityPeopleBody,
      ])),
      this.activityVisitorsHead,
      this.activityVisitorsNote,
      this.activityVisitorsWrap,
      el('h4', { text: 'Builds' }),
      el('div', { class: 'settings-scroll settings-activity-builds' }, el('table', { class: 'settings-table settings-activity-jobs' }, [
        head([['Asked for', 'When it was asked for; for one that ended, how long ago it ended'], ['By', 'Who asked for it, by account; this machine or no sign-in when it came without one'],
          ['What', 'What is being made, and of which cell'],
          ['Kind', 'The kind of work: a render, an error map, a difference, a report, a search and others'],
          ['State', 'What it is doing now, what it is waiting for (a worker, memory), or how it ended'], ['Time', 'How long it has run (or ran); for one waiting, how long it has waited'],
          ['MB', 'Its estimated peak memory']]),
        this.activityBuildBody,
      ])),
      el('h4', { text: 'Requests' }),
      el('div', { class: 'settings-log-scroll settings-activity-scroll' }, this.activityLines),
      this.activityStatus,
    ];
  }

  /** Whether the Activity section can be seen: an admin's, open or in a window of its own. */
  _activityVisible() {
    return !!this.me?.admin && this._sectionVisible('activity');
  }

  /** Live, or a past day: a past day is asked once, and the live asking stops until Live. */
  _activityDayChanged() {
    const past = !!this.activityDay.value;
    this.activityPause.disabled = past;
    this._syncPolling();
    this._refreshActivity();
  }

  /** The day shown, as `[start, end)` seconds: the one picked, or today while Live. */
  _activityRange() {
    return dayRange(this.activityDay.value || localDay(new Date()));
  }

  _toggleActivityPause() {
    this.activityPaused = !this.activityPaused;
    this.activityPause.textContent = this.activityPaused ? 'Resume' : 'Pause';
    this.activityPause.setAttribute('aria-pressed', String(this.activityPaused));
    this._syncPolling();
    if (!this.activityPaused) this._refreshActivity();
    else this.activityLive.textContent = `Paused at ${new Date().toLocaleTimeString('en-US', { hour12: false })}: `
      + 'Resume to ask again.';
  }

  async _refreshActivity() {
    if (!this.me?.admin || this.activityAsking) return;
    this.activityAsking = true;
    const asked = performance.now();
    const day = this.activityDay.value;
    const filters = { polls: this.activityPolls.checked, user: this.activityWho.value || null };
    const [start, end] = this._activityRange();
    this.activitySave.href = this.api.adminActivityExportUrl({ start, end, user: filters.user });
    this.activitySave.download = `sbfsem-activity-${day || localDay(new Date())}.jsonl`;
    try {
      const report = day
        ? await this.api.adminActivityHistory({ ...filters, start, end, limit: HISTORY_LIMIT })
        : await this.api.adminActivity({ ...filters, limit: ACTIVITY_LIMIT });
      // A day picked while this was out: that answer comes next.
      if (day !== this.activityDay.value) return;
      this._drawActivity(report, Math.round(performance.now() - asked));
    } catch (error) {
      this.activityStatus.textContent = `No answer: ${error.message}. Asked again in ${ACTIVITY_POLL_MS / 1000} s.`;
    } finally {
      this.activityAsking = false;
    }
  }

  _drawActivity(report, ms) {
    this.activityReport = report;
    const past = Array.isArray(report.range);
    this._fillDays(report.history);
    if (past) {
      const shown = (report.recent || []).length;
      this.activityLive.textContent = `${dayLabel(this.activityDay.value)} (${this.activityDay.value}), read from `
        + `the server’s files in ${ms} ms: ${(report.total ?? 0).toLocaleString('en-US')} requests`
        + `${report.total > shown ? `, the last ${shown.toLocaleString('en-US')} listed (Save day .jsonl has them all)` : ''}`
        + ` · ${historyText(report.history)}`;
    } else if (!this.activityPaused) {
      this.activityLive.textContent = `Live: asked every ${ACTIVITY_POLL_MS / 1000} s while open · last `
        + `${new Date().toLocaleTimeString('en-US', { hour12: false })}, answered in ${ms} ms · `
        + `${historyText(report.history)}`;
    }
    this.activityStatus.textContent = '';
    // The person list: everyone seen, the one chosen kept even when gone.
    const people = activityPeople(report);
    const chosen = this.activityWho.value;
    const options = [el('option', { value: '', text: 'Everyone' }),
      ...people.map((p) => el('option', { value: p.key, text: p.who }))];
    if (chosen && !people.some((p) => p.key === chosen)) options.push(el('option', { value: chosen, text: chosen }));
    this.activityWho.replaceChildren(...options);
    this.activityWho.value = chosen;
    this.activityPeopleBody.replaceChildren(...(people.length ? people.map((p) => el('tr', {
      class: p.idle ? 'muted' : null, title: p.title, 'data-person': p.key,
    }, [
      el('td', {}, el('button', { type: 'button', class: 'link-btn', text: p.who,
        title: `List only ${p.who}’s requests`, onclick: () => { this.activityWho.value = p.key; this._refreshActivity(); } })),
      el('td', { text: p.lastSeen }),
      el('td', { class: 'num', text: String(p.recent) }),
      el('td', { class: 'num', text: String(p.inFlight) }),
      el('td', { text: p.builds }),
      el('td', { class: 'settings-activity-long', text: p.cells, title: p.cellsTitle }),
      el('td', { class: 'settings-activity-path', text: p.last }),
    ])) : [el('tr', {}, el('td', { colspan: 7, class: 'muted',
      text: past ? 'Nobody asked anything that day.' : 'Nobody has asked anything yet.' }))]));
    const visitors = activityVisitors(report);
    const total = report.visitors_total ?? visitors.length;
    for (const node of [this.activityVisitorsHead, this.activityVisitorsNote, this.activityVisitorsWrap]) {
      node.hidden = !visitors.length;
    }
    if (total <= visitors.length) this.activityVisitorsNote.hidden = true;
    this.activityVisitorsNote.textContent = `The ${visitors.length} latest of ${total.toLocaleString('en-US')} kept.`;
    this.activityVisitorBody.replaceChildren(...visitors.map((v) => el('tr', {
      class: v.idle ? 'muted' : null, title: v.title, 'data-addr': v.addr,
    }, [
      el('td', {}, el('button', { type: 'button', class: 'link-btn', text: v.addr,
        title: `List only ${v.addr}’s requests`, onclick: () => this._listOnly(v.addr) })),
      el('td', { text: v.lastSeen }),
      el('td', { text: v.counts }),
      el('td', { class: 'settings-activity-path', text: v.asked, title: v.askedTitle }),
      el('td', { class: 'settings-activity-long', text: v.agent, title: v.agentTitle }),
    ])));
    const builds = activityBuilds(report);
    this.activityBuildBody.replaceChildren(...(builds.length ? builds.map((b) => el('tr', {
      class: `settings-job ${b.status}${b.ended ? ' ended' : ''}`, title: b.title, 'data-job': b.id,
    }, [
      el('td', { text: b.when }), el('td', { text: b.who }), el('td', { class: 'settings-activity-long', text: b.what }),
      el('td', { text: b.kind }),
      el('td', { text: b.state }), el('td', { class: 'num', text: b.time }), el('td', { class: 'num', text: b.mb }),
    ])) : [el('tr', {}, el('td', { colspan: 7, class: 'muted',
      text: past ? 'No build ended that day.' : 'No build kept yet.' }))]));
    const lines = activityRequests(report);
    this.activityLines.replaceChildren(...(lines.length ? lines.map((l) => el('div', {
      class: `settings-activity-line ${l.kind}${l.flying ? ' flying' : ''}${l.bad ? ' bad' : ''}${l.guest ? ' guest' : ''}`,
      title: l.title,
    }, [
      el('time', { text: l.time }), el('span', { class: 'settings-activity-who', text: l.who }),
      el('span', { class: 'settings-activity-status', text: l.status }),
      el('span', { class: 'settings-activity-ms', text: l.ms }),
      el('span', { class: 'settings-activity-path', text: l.what }),
    ])) : [el('div', { class: 'muted', text: 'No request to list.' })]));
    this.drawers?.activity?.summary(activitySummary(report));
  }

  /** List one address's requests: "Requests of" offers an address only once it is picked. */
  _listOnly(addr) {
    if (![...this.activityWho.options].some((o) => o.value === addr)) {
      this.activityWho.append(el('option', { value: addr, text: addr }));
    }
    this.activityWho.value = addr;
    this._refreshActivity();
  }

  /** The Showing list: Live, then each day the server keeps, newest first; the one picked stays. */
  _fillDays(history) {
    const days = historyDays(history);
    const key = days.map((d) => d.value).join(',');
    if (key === this.activityDaysKey) return;
    this.activityDaysKey = key;
    const chosen = this.activityDay.value;
    this.activityDay.replaceChildren(el('option', { value: '', text: 'Live' }),
      ...days.map((d) => el('option', { value: d.value, text: d.label })));
    this.activityDay.value = days.some((d) => d.value === chosen) ? chosen : '';
    this.activityDay.disabled = !days.length;
    helpOn(this.activityDay, days.length ? '' : 'Nothing is kept on the server’s disk (SBFSEM_ACTIVITY_DAYS=0)');
  }

  _buildLog() {
    this.ratio = savedRatio(browserStore('localStorage'));
    this.ratioInput = el('input', {
      id: 'correction-log-ratio', type: 'number', inputmode: 'decimal', step: '0.5',
      min: RATIO_LIMITS.min, max: RATIO_LIMITS.max, value: this.ratio, class: 'settings-ratio',
      'aria-description': RATIO_HELP,
      onchange: () => this._ratioChanged(),
      onkeydown: (event) => { if (event.key === 'Enter') this._ratioChanged(); },
    });
    this.logStatus = el('p', { class: 'settings-text muted', role: 'status' });
    this.logLines = el('div', { class: 'settings-log-lines', role: 'log', 'aria-label': 'Correction log, a line per cell' });
    this.logBody = el('div', { class: 'settings-log' });
    this.logIntro = el('p', { class: 'settings-text', text: NO_FIT_LINE });
    return [
      this.logIntro,
      el('details', { class: 'settings-about' }, [
        el('summary', { text: 'What it lists' }),
        el('p', { class: 'settings-text', text: 'Annotations Viking’s section correction (Curve fit, or Field + fit) '
          + 'moved toward a much wider annotation linked to them, in the cells loaded on this server that you may see. '
          + 'Viking’s curve fit takes a soma’s or a large outline’s center as a point of the process, so a thin process '
          + 'leaving it is pulled toward that center: halfway when its neighbors are a section either side, '
          + 'a third, two thirds or three quarters of the way when they are not. An annotation that moved past '
          + 'the wider one (more than 1 of the way) is not this bug and is not listed. '
          + 'A second table lists the traced outlines the correction moved off the outlines linked to them: '
          + 'the fit takes an outline’s centroid as a point of the process, so where an outline takes in a lobe or '
          + 'the base of a branch, the next one is moved toward that lobe though the membranes line up. '
          + 'Each line is a copy of a cell, with the time this server corrected it; a table row selects its '
          + 'annotation in the 3D view; ↗ shows it in Viking.' }),
      ]),
      el('div', { class: 'row settings-actions' }, [
        el('label', { for: 'correction-log-ratio', text: 'Wider by at least', class: 'explained', 'data-help': RATIO_HELP }),
        this.ratioInput,
        el('span', { class: 'settings-unit', text: '×' }),
        el('button', { type: 'button', text: 'Refresh', onclick: () => this._refreshLog() }),
        el('button', { type: 'button', text: 'Save .txt', help: 'The log as a text file: a line per cell, its time '
          + 'in UTC, and every pull and outline', onclick: () => this._saveLog('txt') }),
        el('button', { type: 'button', text: 'Save .csv', help: 'A row per cell, for a spreadsheet',
          onclick: () => this._saveLog('csv') }),
      ]),
      this.logStatus,
      el('div', { class: 'settings-log-scroll' }, [this.logLines, this.logBody]),
    ];
  }

  /** The log, as last asked, to a file on this computer. */
  _saveLog(kind) {
    if (!this.logView) return;
    const now = new Date();
    const text = kind === 'csv' ? logCsv(this.logView)
      : logText(this.logView, { now, where: window.location.host, server: this.server?.version || '' });
    const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, (c) => (c === 'T' ? '-' : ''));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([text], { type: kind === 'csv' ? 'text/csv' : 'text/plain' }));
    link.download = `sbfsem-correction-log-${stamp}.${kind}`;
    link.ownerDocument.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  /** A line per copy of a cell, oldest first, its time local (UTC on hover). */
  _drawLogLines(view) {
    const lines = logLines(view);
    this.logLines.replaceChildren(...(lines.length ? lines.map((l) => el('div', {
      class: `settings-log-line${l.checked ? ' checked' : ''}`, help: l.title,
    }, [
      el('time', { datetime: l.at || null, text: l.at ? localStamp(l.at) : '—', help: l.at ? `${l.at} (UTC)` : 'Not known: corrected before 2.86.0' }),
      el('span', { class: 'settings-log-where', text: `${l.volume} c${l.cellId}` }),
      el('span', { class: 'muted', text: `${l.mode}${l.copy ? ` · ${l.copy}` : ''}` }),
      el('span', { class: 'settings-log-result', text: l.result }),
    ])) : [el('div', { class: 'muted settings-log-line', text: 'No cell is loaded on this server.' })]));
    this.logLines.scrollTop = this.logLines.scrollHeight;
  }

  /** The outlines table: one block of rows per cell, a long one folded to {@link OUTLINE_ROWS_FOLDED} rows. */
  _outlineTable(checked, rule) {
    const cells = checked.filter((c) => c.outlines.summary);
    if (!cells.length) return null;
    const head = el('tr', {}, ['Volume', 'Cell', 'Mode', 'Service', 'Location', 'Z', 'r µm', 'Moved µm',
      'Overlap', 'Off', 'Toward', 'Step µm', 'Why', ''].map((t) => el('th', { text: t })));
    explain(head.children[8], 'Their shared area over the smaller outline’s, summed over the linked outlines: '
      + 'where Viking draws it → moved by the correction');
    explain(head.children[9], 'How far off them the move took it: the overlap it lost, as a share of what the same '
      + 'move takes from a circle of its area lying on a copy of itself (1: straight off)');
    explain(head.children[11], 'From its centroid to that of the linked outline the move points at most');
    const body = el('tbody');
    for (const cell of cells) {
      const where = () => [el('td', { text: cell.volume }), el('td', { text: `c${cell.cellId}` }),
        el('td', { text: cell.mode, help: `Copy ${cell.copy}` }),
        el('td', { class: 'num', text: cell.service || '—', help: 'The corrections service’s version' })];
      const rows = cell.outlines.rows;
      if (!rows.length) {
        body.append(el('tr', { class: 'settings-log-none' }, [...where(),
          el('td', { colspan: 10, class: 'muted', text: cell.outlines.summary })]));
        continue;
      }
      const folded = [];
      rows.forEach((row, i) => {
        const tr = el('tr', { help: row.title, 'data-location': row.locationId, 'data-outline': '' },
          [...(i === 0 ? where() : where().map(() => el('td'))),
            el('td', {}, [this._idButton(cell, row.locationId)]),
            el('td', { class: 'num', text: row.z }),
            el('td', { class: 'num', text: row.r }),
            el('td', { class: 'num', text: row.move }),
            el('td', { class: 'num', text: row.overlap }),
            el('td', { class: 'num', text: row.off }),
            el('td', {}, [this._idButton(cell, row.neighborId)]),
            el('td', { class: 'num', text: row.step }),
            el('td', { class: 'help', text: row.cause, help: row.causeHelp }),
            el('td', {}, [this._vikingButton(cell, row.locationId)])]);
        if (i >= OUTLINE_ROWS_FOLDED) {
          tr.hidden = true;
          folded.push(tr);
        }
        body.append(tr);
      });
      if (folded.length) {
        const more = el('button', { type: 'button', class: 'settings-more',
          text: `Show all ${rows.length} (${folded.length} more)` });
        const fold = el('tr', { class: 'settings-log-more' }, [el('td', { colspan: 14 }, [more])]);
        more.addEventListener('click', () => {
          const open = folded[0].hidden;
          for (const tr of folded) tr.hidden = !open;
          more.textContent = open ? `Show the first ${OUTLINE_ROWS_FOLDED}` : `Show all ${rows.length} (${folded.length} more)`;
        });
        body.append(fold);
      }
      body.append(el('tr', { class: 'settings-log-sum' }, [el('td', { colspan: 14, class: 'muted', text: cell.outlines.summary })]));
    }
    return [
      el('h4', { class: 'settings-subhead' },
        explain(el('span', { text: 'Traced outlines moved off the outlines linked to them' }), outlineRuleText(rule))),
      el('div', { class: 'settings-scroll' }, [
        el('table', { class: 'settings-table settings-log-table settings-outline-table' }, [el('thead', {}, [head]), body])]),
    ];
  }

  _ratioChanged() {
    const limits = this.limits || RATIO_LIMITS;
    const value = parseRatio(this.ratioInput.value, limits);
    if (value == null) {
      // A number box empties itself of text it cannot read, so there is nothing to quote.
      this.logStatus.textContent = `Not a number: type a ratio from ${limits.min}× to ${limits.max}×; `
        + `the log stays at ${formatRatio(this.ratio)}.`;
      this.ratioInput.value = this.ratio;
      return;
    }
    this.ratio = value;
    this.ratioInput.value = value;
    try { browserStore('localStorage')?.setItem(RATIO_KEY, String(value)); } catch { /* not kept: fine */ }
    this.onRatioChange?.(value);
    this._refreshLog();
  }

  async _refreshLog() {
    if (!this.logBody) return;
    let log;
    try {
      log = await this.api.correctionLog(this.ratio);
    } catch (error) {
      this.logStatus.textContent = `No answer: ${error.message}`;
      return;
    }
    this.limits = { min: log.min_ratio, max: log.max_ratio };
    const page = this.annotations || {};
    const view = correctionLogView(log, { volumeName: page.volumeName || ((s) => s) });
    this.logView = view;
    this._drawLogLines(view);
    this.drawers?.['correction-log']?.summary(logSummary(view));
    const pulled = view.checked.reduce((sum, c) => sum + c.rows.length, 0);
    const off = view.checked.reduce((sum, c) => sum + c.outlines.rows.length, 0);
    this.logStatus.textContent = view.checked.length
      ? `${pulled} pull${pulled === 1 ? '' : 's'} toward an annotation ${formatRatio(view.ratio)} as wide or wider, `
        + `and ${off} traced outline${off === 1 ? '' : 's'} moved off the outlines linked to them, `
        + `in ${view.checked.length} loaded cell${view.checked.length === 1 ? '' : 's'} with a curve fit.`
      : 'No cell loaded on this server was corrected with the curve fit, so none was checked: the residual '
        + 'field they have moves nothing this way.';
    // The ratio filters pulls, and only a curve-fit cell has any: greyed out until one is loaded.
    this.ratioInput.disabled = !view.checked.length;
    helpOn(this.ratioInput, view.checked.length ? '' : 'Only for a cell corrected with the retired curve fit; '
      + 'none is loaded on this server');
    const blocks = [];
    if (view.checked.length) {
      const head = el('tr', {}, ['Volume', 'Cell', 'Mode', 'Service', 'Location', 'Z', 'r µm', 'Moved µm',
        'Toward', 'Its r µm', 'Ratio', 'Of the way', 'Moved with', ''].map((t) => el('th', { text: t })));
      const body = el('tbody');
      for (const cell of view.checked) {
        const where = [el('td', { text: cell.volume }), el('td', { text: `c${cell.cellId}` }),
          el('td', { text: cell.mode, help: `Copy ${cell.copy}` }),
          el('td', { class: 'num', text: cell.service || '—', help: 'The corrections service’s version' })];
        if (!cell.rows.length) {
          body.append(el('tr', { class: 'settings-log-none' }, [...where,
            el('td', { colspan: 10, class: 'muted', text: cell.summary })]));
          continue;
        }
        cell.rows.forEach((row, i) => {
          body.append(el('tr', { help: row.title, 'data-location': row.locationId },
            [...(i === 0 ? where : where.map(() => el('td'))),
              el('td', {}, [this._idButton(cell, row.locationId)]),
              el('td', { class: 'num', text: row.z }),
              el('td', { class: 'num', text: row.r }),
              el('td', { class: 'num', text: row.move }),
              el('td', {}, [this._idButton(cell, row.neighborId)]),
              el('td', { class: 'num', text: row.neighborR }),
              el('td', { class: 'num', text: row.ratio }),
              el('td', { class: 'num', text: row.frac }),
              el('td', {}, row.movedWith.length ? row.movedWith.map((id) => this._idButton(cell, id)) : [el('span', { class: 'muted', text: '—' })]),
              el('td', {}, [this._vikingButton(cell, row.locationId)])]));
        });
        body.append(el('tr', { class: 'settings-log-sum' }, [el('td', { colspan: 14, class: 'muted', text: cell.summary })]));
      }
      blocks.push(el('div', { class: 'settings-scroll' }, [
        el('table', { class: 'settings-table settings-log-table' }, [el('thead', {}, [head]), body])]));
      const outlines = this._outlineTable(view.checked, log.outline_rule || OUTLINE_RULE);
      if (outlines) blocks.push(...outlines);
    }
    this.logBody.replaceChildren(...blocks);
  }

  /** A Location ID that selects its annotation, or offers to load its cell when this tab has not. */
  _idButton(cell, locationId) {
    const page = this.annotations;
    const loaded = page?.loaded?.(cell.source, cell.cellId);
    const button = el('button', {
      type: 'button', class: 'settings-id', text: String(locationId),
      help: loaded
        ? `Select ${locationId}, an annotation of c${cell.cellId} in ${cell.volume}, in the 3D view`
        : `c${cell.cellId} (${cell.volume}) is not loaded in this tab: put it in the Structure ID box to load it`,
      onclick: async () => {
        if (!page) return;
        if (!page.loaded(cell.source, cell.cellId)) {
          page.load(cell.source, cell.cellId);
          return;
        }
        const ok = await page.select(cell.source, cell.cellId, locationId);
        if (!ok) this.logStatus.textContent = `c${cell.cellId} (${cell.volume}) has no annotation ${locationId} in this tab’s copy.`;
      },
    });
    button.dataset.cell = String(cell.cellId);
    button.dataset.source = cell.source;
    return button;
  }

  /** Show in Viking, for a volume Viking serves. */
  _vikingButton(cell, locationId) {
    const page = this.annotations;
    if (!page?.viking?.(cell.source)) return el('span');
    const button = el('button', {
      type: 'button', class: 'settings-viking', text: '↗',
      help: `Show in Viking: annotation ${locationId} of c${cell.cellId}, in ${cell.volume} `
        + '(the first open of a session may ask which Viking)',
      'aria-label': `Show annotation ${locationId} in Viking`,
      onclick: () => page.openInViking(cell.source, cell.cellId, locationId),
    });
    return button;
  }

  /** Whether the last reload was one this tab asked for, with a note to show. */
  hasNote() {
    try { return Boolean(browserStore('sessionStorage')?.getItem(NOTE_KEY)); } catch { return false; }
  }

  _note(text) {
    try { browserStore('sessionStorage')?.setItem(NOTE_KEY, `${text} (${new Date().toLocaleTimeString('en-US')})`); } catch { /* fine */ }
  }

  _takeNote() {
    const store = browserStore('sessionStorage');
    try {
      const note = store?.getItem(NOTE_KEY);
      store?.removeItem(NOTE_KEY);
      return note || '';
    } catch {
      return '';
    }
  }

  async _refreshBuild() {
    let server = null;
    try { server = await this.api.build(); } catch { /* down, or restarting */ }
    this.server = server;
    const check = buildCheck(this.assets, server);
    this.buildText.textContent = check.text;
    this.buildText.dataset.state = check.state;
    this._summaries();
  }

  async _copyDetails() {
    const lines = [
      `page build: ${this.assets || 'unknown'}`,
      `server build: ${this.server ? `${this.server.version} · ${this.server.assets} · instance ${this.server.instance}` : 'no answer'}`,
      `browser: ${navigator.userAgent}`,
      `window: ${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}`
        + (this.layout ? ` · ${tierText(this.layout.info().choice, this.layout.info().tier)}` : ''),
      `time: ${new Date().toISOString()}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      this.buildText.textContent = `${buildCheck(this.assets, this.server).text} Details copied.`;
    } catch {
      window.prompt('Copy these details:', lines.join(' | '));
    }
  }

  async _clearBrowserCache() {
    this.beforeReload();
    try {
      await this.api.clearBrowserCache();
      this._note('Cached files were cleared.');
    } catch (error) {
      this._note(`Cached files could not be cleared (${error.message}); the page was reloaded.`);
    }
    window.location.reload();
  }

  _stores() {
    return { local: browserStore('localStorage'), session: browserStore('sessionStorage') };
  }

  _refreshStorage() {
    this.rows = inventory(this._stores());
    this.chosen = new Set();
    this.storageBody.replaceChildren(...this.rows.map((row) => {
      const box = row.keep
        ? el('span', { class: 'muted', help: 'Kept: not offered for a reset', text: '—' })
        : el('input', { type: 'checkbox', 'aria-label': `Reset ${row.label}`,
          onchange: (e) => {
            if (e.target.checked) this.chosen.add(row.id); else this.chosen.delete(row.id);
            this.resetButton.disabled = this.chosen.size === 0;
          } });
      const where = [...new Set(row.items.map((i) => (i.area === 'local' ? 'all tabs' : 'this tab')))].join(', ');
      return el('tr', {}, [
        el('td', {}, [box]),
        el('td', {}, row.help ? explain(el('span', { text: row.label }), row.help) : el('span', { text: row.label })),
        el('td', { class: 'num', text: `${row.items.length} · ${formatBytes(row.bytes)}`,
          title: row.items.map((i) => i.key).join('\n') }),
        el('td', { class: 'muted settings-where', text: where }),
      ]);
    }));
    if (!this.rows.length) this.storageBody.append(el('tr', {}, [el('td', { colspan: 4, class: 'muted', text: 'Nothing is saved.' })]));
    const total = this.rows.reduce((sum, row) => sum + row.bytes, 0);
    this.storageTotal.textContent = `${formatBytes(total)} in all. A reset removes the ticked items from every tab of this site, then reloads. `
      + 'Signed in, the renders and Looks you saved are on the server too, and come back at the next start.';
    this.resetButton.disabled = true;
    this._summaries();
  }

  _resetStorage() {
    const names = this.rows.filter((r) => this.chosen.has(r.id)).map((r) => r.label);
    if (!names.length) return;
    if (!window.confirm(`Reset ${names.join(', ')}? This removes them from every tab of this site, and reloads.`)) return;
    // The page saves its session on the way out; a reset session must stay reset.
    if (this.chosen.has('session')) this.stopSaving();
    else this.beforeReload();
    // Read again now: the page saves its session moments after the tab opens
    // (and on every change), after the list on screen was made.
    const stores = this._stores();
    const removed = resetGroups(inventory(stores), this.chosen, stores);
    this._note(`Reset ${names.join(', ')}: ${removed} item${removed === 1 ? '' : 's'} removed.`);
    window.location.reload();
  }

  /**
   * Ask the server how it is, and draw it.  `whoami`: ask who this is first (when the tab
   * is shown); otherwise the answer from then stands.  Called every few seconds while the
   * tab is shown, the page visible and This server open (SERVER_POLL_MS, pollPlan).
   */
  async _refreshServer({ whoami = false } = {}) {
    this.polling = true;
    try {
      if (whoami || !this.me) {
        try {
          this.me = await this.api.adminWhoami();
        } catch (error) {
          this._drawServerError(error);
          return;
        }
        this._drawAccount();
        this._showActivity(!!this.me.admin);
        this._syncPolling();
        if (this.me.admin && this._activityVisible()) this._refreshActivity();
      }
      const asked = performance.now();
      let status;
      try {
        status = this.me.admin ? await this.api.adminStatus() : await this.api.build();
      } catch (error) {
        this._drawServerError(error);
        return;
      }
      const ms = Math.round(performance.now() - asked);
      if (this.me.admin) this.status = status;
      else this.server = status;
      this._drawServer(status, ms);
    } finally {
      this.polling = false;
      this._summaries();
    }
  }

  _drawServerError(error) {
    this.serverMode = 'error';
    this.serverBody.replaceChildren(el('p', { class: 'settings-text', role: 'status',
      text: `No answer: ${error.message}. Asked again in ${SERVER_POLL_MS / 1000} s.` }));
    this.drawers?.server.summary('no answer');
  }

  /** The card's frame, once per kind of answer; its values are written again on each answer. */
  _frameServer(admin) {
    const mode = admin ? 'admin' : 'public';
    if (this.serverMode === mode) return;
    this.serverMode = mode;
    this.memorySeries = [];
    // Not a live region: it changes every few seconds, and would be read out each time.
    this.serverLive = el('p', { class: 'settings-text muted settings-live' });
    this.serverSpark = el('div', { class: 'settings-spark', hidden: true });
    this.serverRowsBody = el('tbody');
    this.serverBuilds = el('div', { class: 'settings-builds' });
    this.serverText = el('p', { class: 'settings-text', role: 'status' });
    const parts = [this.serverLive, this.serverSpark,
      el('table', { class: 'settings-table settings-server-table' }, [this.serverRowsBody])];
    if (!admin) {
      parts.push(el('p', { class: 'settings-text muted', text: 'The server’s state and tools (clear its cached '
        + 'renders, replace its build processes, restart it) need an admin account; the server names its '
        + `admins in ${this.me?.admin_setting || 'its settings'}.` }));
      this.serverBody.replaceChildren(...parts);
      return;
    }
    this.restartHelp = el('p', { class: 'settings-text muted' });
    this.recycleButton = el('button', { type: 'button', text: 'Replace build processes',
      help: 'Builds running now finish in the old processes; the next one starts in new ones, which hold nothing',
      onclick: () => this._recycle() });
    this.restartButton = el('button', { type: 'button', class: 'danger', text: 'Restart the server',
      onclick: () => this._restart() });
    parts.push(
      el('h4', { text: 'Builds by name' }), this.serverBuilds,
      el('div', { class: 'row settings-actions' }, [
        el('button', { type: 'button', text: 'Refresh', onclick: () => this._refreshServer() }),
        el('button', { type: 'button', text: 'Clear surfaces in memory',
          help: 'Every surface held in memory is built again on its next request, from the disk cache where it is there',
          onclick: () => this._clearRenders(false) }),
        el('button', { type: 'button', class: 'danger', text: 'Clear surfaces in memory and on disk',
          help: 'Every surface is built from scratch on its next request, for everyone using this server',
          onclick: () => this._clearRenders(true) }),
        this.recycleButton,
        this.restartButton,
      ]),
      this.restartHelp,
      this.serverText,
    );
    this.serverBody.replaceChildren(...parts);
  }

  _drawServer(status, ms) {
    const admin = !!this.me?.admin;
    this._frameServer(admin);
    const rows = admin ? serverRows(status) : [
      ['Version', `${status.version} · assets ${status.assets}`],
      ['Instance', `${status.instance}${status.started_at ? ` · up ${formatDuration(Date.now() / 1000 - status.started_at)}` : ''}`],
      ['Started', status.started_at ? localStamp(new Date(status.started_at * 1000).toISOString()) : '—'],
    ];
    this.serverRowsBody.replaceChildren(...rows.map(([name, value]) =>
      el('tr', {}, [SERVER_ROW_HELP[name] ? explain(el('th', { text: name }), SERVER_ROW_HELP[name]) : el('th', { text: name }),
        el('td', { text: value })])));
    this.serverLive.textContent = `Live: asked every ${SERVER_POLL_MS / 1000} s while this tab is shown and this section open · `
      + `last ${new Date().toLocaleTimeString('en-US', { hour12: false })}, answered in ${ms} ms`;
    this.drawers?.server.summary(admin ? serverSummary(status) : `${status.version} · ${status.instance}`);
    if (!admin) return;
    // Memory over the last minutes, as this page heard it.
    const memory = status.service_memory_bytes ?? status.memory?.process_rss_bytes;
    if (Number.isFinite(memory)) {
      this.memorySeries.push(memory);
      if (this.memorySeries.length > SERVER_SERIES) this.memorySeries.shift();
    }
    this._drawSpark();
    const builds = activeBuildLines(status.builds);
    this.serverBuilds.replaceChildren(...(builds.length
      ? builds.map((b) => el('div', { class: `settings-build ${b.status}`, title: b.title, text: b.text }))
      : [el('div', { class: 'muted', text: 'None running or waiting.' })]));
    this.recycleButton.disabled = !status.pool?.build_processes;
    this.restartButton.disabled = !status.supervised;
    const help = status.supervised
      ? 'Down for about 10 s for everyone; every open page is asked to reload and gets its session back. Builds running now are lost.'
      : 'This server was not started by systemd, so it would not come back: restart it where it was started.';
    helpOn(this.restartButton, help);
    this.restartHelp.textContent = help;
  }

  /** The service's memory over the last minutes, as a line with its least and most. */
  _drawSpark() {
    const values = this.memorySeries;
    this.serverSpark.hidden = values.length < 2;
    if (values.length < 2) return;
    const width = 160;
    const height = 28;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.setAttribute('aria-hidden', 'true');
    const line = document.createElementNS(ns, 'polyline');
    line.setAttribute('points', sparkPoints(values, width, height));
    svg.append(line);
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = formatDuration(((values.length - 1) * SERVER_POLL_MS) / 1000);
    this.serverSpark.replaceChildren(svg, el('span', { class: 'settings-text muted', text:
      `Memory, last ${span}: ${formatBytes(lo)} to ${formatBytes(hi)}, now ${formatBytes(values[values.length - 1])}` }));
  }

  async _clearRenders(disk) {
    const files = this.status?.disk_cache?.files ?? 0;
    const ask = disk
      ? `Delete every cached surface, in memory and the ${files.toLocaleString('en-US')} files on disk? `
        + 'Every cell is built from scratch on its next request, for everyone using this server.'
      : 'Forget the surfaces held in memory? Each is read again from the disk cache, or built, on its next request.';
    if (!window.confirm(ask)) return;
    try {
      const done = await this.api.adminClearRenders(disk);
      await this._refreshServer();
      this.serverText.textContent = `Cleared ${done.memory_meshes} surface${done.memory_meshes === 1 ? '' : 's'} in memory`
        + (disk ? ` and ${done.disk_files.toLocaleString('en-US')} files (${formatBytes(done.disk_bytes)}) on disk.` : '.');
    } catch (error) {
      this.serverText.textContent = `Not cleared: ${error.message}`;
    }
  }

  async _recycle() {
    if (!window.confirm('Replace the build processes? Builds running now finish first in the old ones.')) return;
    try {
      const done = await this.api.adminRecycleWorkers();
      await this._refreshServer();
      this.serverText.textContent = done.recycled
        ? 'The build processes were replaced; the old ones exit when their builds are done.'
        : 'There were no build processes to replace (none has been started yet).';
    } catch (error) {
      this.serverText.textContent = `Not replaced: ${error.message}`;
    }
  }

  async _restart() {
    if (!window.confirm('Restart the server for everyone? It is down for about 10 s, every open page is asked '
      + 'to reload, and builds running now are lost.')) return;
    const before = this.status?.instance;
    try {
      await this.api.adminRestart();
    } catch (error) {
      this.serverText.textContent = `Not restarted: ${error.message}`;
      return;
    }
    this.beforeReload();
    const started = Date.now();
    for (;;) {
      const elapsed = (Date.now() - started) / 1000;
      let answer = null;
      try { answer = await this.api.build(); } catch { /* down */ }
      const phase = restartPhase(before, answer, elapsed);
      if (phase === 'back') {
        this._note(`The server restarted in ${Math.round(elapsed)} s.`);
        window.location.reload();
        return;
      }
      if (phase === 'timeout') {
        this.serverText.textContent = `The server has not come back after ${RESTART_WAIT_S} s: deploy/status.sh on the server says why.`;
        return;
      }
      this.serverText.textContent = phase === 'down'
        ? `Restarting: the server is down (${Math.round(elapsed)} s)…`
        : `Restarting: the server is finishing its requests (${Math.round(elapsed)} s)…`;
      await new Promise((resolve) => { setTimeout(resolve, 1000); });
    }
  }
}
