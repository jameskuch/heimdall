// Wiring: DOM events -> API calls -> views.

import {
  api, onBusy, ApiError, DownloadFailedError, setMovesProvider, loadsOf, onCellReloaded,
} from './api.js';
import {
  state, subscribe, upsertNeuron, removeNeuron, loadGeneration, selectNeuron, selectedRecord,
  selectedRecords, setSelected, selectRange, selectAll, clearSelection,
  isSelected, visibleRecords, setColor, setVisible, setSource, setRenderOptions,
  setShownKeys, setSelection,
  setDisplay, normalizeRender, normalizeDisplay, effectiveSignature, keyOf,
  DEFAULT_SYNAPSE_SIZE, typeSettings, hasTypeOverride, withTypeOverride,
  DEFAULT_RENDER, PALETTE, dataKey, annotationsMark, savedFallback,
  DEFAULT_DISC_HUE, discColorOf, firstLoadDisplay, turnHue, wantsSurface,
} from './state.js';
import { parseStructureSpec } from './ids.js';
import {
  activeSlot, choosable, hideLevels, inSlice, leadOf, markerReadout, markerReadoutText, markerRows,
  placeChoice, sameAnnotation, signed, SLICE_SCOPES, sliceStep, SLOT_NAMES, SLOTS, stepAnchor, stepMarker,
  sideOf,
} from './markers.js';
import {
  CLIENTS, CLIENT_IDS, clientName, planFromStores, planForPick, readMemory, writeChoice,
} from './vikingclient.js';
import {
  meshCacheKey, dropWithPrefix, dropOtherCopies, MeshCache, DrawTokens, importKind, isTypingTarget,
  registrationChoiceDiffers, singleFlight, sameOptions, paneCountMessage,
  StatusHold, extrasWanted, startExtras, adoptExtras, sharedRequest, sameCamera,
  extrasWeight, keptRequest, KEPT_EXTRAS_LIMIT, WORKSPACE_VERSION, workspaceProblem,
  workspacePage, workspacePageField, seedsSavedRender, positionField, vikingCheckText,
  VIKING_POLL_MS, vikingPollDue, vikingNoticeText, pageKeyToView, KEEPS_ITS_KEYS, activityCorner,
} from './appcore.js';
import { buildRenderForm } from './renderform.js';
import {
  LEVELS, LEVEL_OF, STEPS, STEP_KEYS, clampLevel, loadLevel, storeLevel, levelPlan, moreText, panelTitle,
  annotationNote, outlineChoice, customRender, customText, rememberedFor, remember as rememberRender,
  forget as forgetRender, techniqueGroups, mostAccurateRender, mostAccurateButton,
  SPEED_TIERS, speedTierRender, speedTierEntries, speedTierPixel,
  setSpeedTable, speedKindOf, speedKindLabel, commonSpeedKind, speedTierMatch, speedTierForCell,
  APPLY_BUTTONS, applyButton,
} from './renderpanel.js';
import { RenderDock } from './renderdock.js';
import { SidePanels } from './sidepanels.js';
import {
  TECH_KNOBS, loadTechDefaults, storeTechDefaults, techKey, techniqueDefaults,
  curvePixelFor, CURVE_METHODS, curvePixelSeed, estimateBuildSeconds,
  RENDER_PRESETS, RENDER_REQUIRES, matchPreset, presetOptions, knobSummary, withIplMethod,
  drawsIplDepth, flatQuery, retiredNote, hybridPathwayFor,
} from './renderoptions.js';
import {
  EstimateCache, estimateChip, estimateQuery, fittedPixel, fitStillWanted, interim, mainReason,
  coarsenedNotice, heavyEntries, heavyBuildQuestion,
  fineVoxelNotice, LONG_WAIT_S,
} from './renderestimate.js';
import { renderConflicts, buildsField, fieldNotes } from './renderconflicts.js';
import {
  FINEST_PIXEL, failureOf, fallbacks, failurePhrase, exhaustedNote, makeupText, troubleNext,
} from './renderfallback.js';
import { ConflictPanel } from './conflictpanel.js';

import { Renderer3D } from './render3d.js';
import { AlignView } from './alignview.js';
import { gridInForce, gridToken } from './flatgrid.js';
import { RenderErrorMap } from './rendererror.js';
import { lookFinish, surfaceParts } from './errorlook.js';
import { CompareView } from './compare.js';
import { readSettings as readCompareSettings, writeSettings as writeCompareSettings } from './comparesettings.js';
import { ReportDialog } from './reportdialog.js';
import {
  compareDocument, compareFileName, countsText, decodeCompareFile, encodeCompareFile, saveCompareFile, savedCounts,
  sizeText,
} from './comparefile.js';
import { RegistrationDialog } from './registrationdialog.js';
import { FileBrowser, KIND_WORDS, nameProblem, safeName, sizeText as fileSizeText } from './filebrowser.js';
import { CompareKeeper } from './comparekeep.js';
import { DisplayPanel } from './display.js';
import { ViewCube } from './viewcube.js';
import {
  isPresetMaterial, materialNames, materialSpec, resolveMaterialName, setMaterialLibrary,
} from './materials.js';
import { MATERIAL_APPLY_BUTTONS, bindMaterialsPanel } from './materialpanel.js';
import { bindGradientsPanel } from './gradientpanel.js';
import { setGradientLibrary } from './colormaps.js';
import { NetworkView, SYNAPSE_COLORS } from './network.js';
import { ConnectivityView, querySummary } from './connectivity.js';
import {
  SettingsPanel, pageAssets, savedRatio, expertRender, STALE_RELOAD_KEY, fromBrowserCache, staleStart,
  restoreDefaults, restoreRenderChoice,
  iplMethod, IPL_METHOD_CHOICES,
} from './settings.js';
import { fillLinkedNeuronsCard, sortableHead, sortRows } from './linkedneurons.js';
import { fillSynapseDistanceCard } from './synapsedistance.js';
import { fillCompositionCard, loadLabelMap } from './composition.js';
import { axonParam, fillBranchesCard, morphologyNumbers, readAxon } from './branches.js';
import { fillDensityCard } from './density.js';
import {
  ROWS_BY, SHARE_MEASURE, assignGroups, fillCompareGroups, groupCellText, groupCellTitle, groupTable,
  readCellGroups, readCompareSettings as readGroupSettings, resolveClasses, setCellGroup,
  writeCompareSettings as writeGroupSettings,
} from './comparegroups.js';
import { fillNetworkNumbersCard, fillReciprocalCard } from './connections.js';
import { fillTypeConnectivityCard } from './typeconnectivity.js';
import { fillCouplingCard } from './coupling.js';
import { fillMotifsCard } from './motifs.js';
import { fillMosaicCard, sendToMosaic } from './mosaic.js';
import { VolumeQueryPanel } from './volumequery.js';
import { fillCompletenessCard, fillSynapseCheckCard, snapshotCells } from './completeness.js';
import { ANALYSES, fillAnalysesHead, groupHeadings, indexEntries } from './analysesindex.js';
import {
  cellsToLoad, csvFilename, labelOptions, labelsCsv, labelsReadText, matchesCsv, nextSort, sortLabels,
  sortMatches, typeText, typesText, withLabel,
} from './searchtable.js';
import { stratificationChart, barChart, modeLine, STRATA_TICK_PCT } from './charts.js';
import * as session from './session.js';
import { browserShortcut, toggleFullscreen, watchFullscreen } from './fullscreen.js';
import { Drawer, Fold, foldCard, retierDrawers, setAllIn } from './drawer.js';
import { TabStrip } from './tabstrip.js';
import { ToolRow } from './toolrow.js';
import { watchTier, sizeText as windowSizeText, tierText, TIER_LABELS } from './layout.js';
import { CellList, railChips } from './celllist.js';
import {
  keptPick, keepPick, onKeys, volumesOf, pickedKeys,
  inverted, applied, isolated, changes, pickText, pickTitle,
} from './cellpick.js';
import { StatusBar } from './statusbar.js';
import { PanelWindows } from './popout.js';
import { installColorPicker } from './colorpicker.js';
import { installSelectPicker } from './selectpicker.js';
import { buildSkeletonCheck, skeletonCheckSummary, forgetSkeletonCheck } from './skeletoncheck.js';
import { showAnnotators, closeAnnotators } from './annotators.js';
import { LoadProgress, PHASE, stageText } from './loadprogress.js';
import { CellBuilds, STOPPED, makePageId } from './cellbuilds.js';
import { ShiftController, onlyShiftKeys } from './shiftcontrol.js';
import { buildShiftPanel, shiftSummary } from './shiftpanel.js';
import { pickShiftText } from './shiftlayer.js';
import { isOutlineType, normalizeShiftDisplay, stagePositions } from './shifts.js';
import { MoveController } from './movecontrol.js';
import { movesBody } from './manualmoves.js';
import { applied as visualizationLook, copyChoices, lookPlacement, normalizeScene } from './visualizations.js';
import { dismissApplyAll, visualizationItems, visualizationSelect } from './vismenu.js';
import { deleteNamed, namedRenders, renameNamed, renderChoices, saveNamed, savedForLayer } from './namedrenders.js';
import { ServerCopy, isCopyKey } from './personalsync.js';
import { renderItems, renderSelect } from './rendermenu.js';
import { SHOW_PRESETS, presetChanges, presetForKey, presetShown, presetStatus } from './showpresets.js';
import { THICK_MAX_UM, THICK_MIN_UM, partColors, partsLegend, thickAsked, thickNote } from './cellparts.js';
import { bindHelp, explain, helpNow, helpOn, helpSign, hideHelp, setHelp } from './helphover.js';
import { ENDED as PIVOT_ENDED, pivotAtPointer } from './pivot.js';
import { DAMAGED_COLOR, damagedText } from './damaged.js';
import {
  MODE_LABELS, REG_FIGURES, REG_HELP, correctionChip, correctionForCell, correctionSetting, transformsChip,
} from './regstatus.js';
import { planBulkSwc, savedNotice, bulkSwcSummary, exportQuery } from './exports.js';
import {
  SELECTABLE_KINDS, contextTitle, describeCandidate as nameCandidate, listCandidates, offersChoice,
  loadRenderNote, placeInside, sameCandidate,
} from './contextmenu.js';
import {
  cameraUnderFlip, choiceAfterUndo, effectiveDisplay, readChoices, remember, seedFromSession, unsettledKeys,
  writeChoices,
} from './volumedisplay.js';
import {
  PLACE_RIGHT_TEXT, effectivePlacement, mayPlace, placementText, readChoices as readPlacementChoices,
  rememberChoice as rememberPlacement, samePlacement, writeChoices as writePlacementChoices,
} from './placement.js';

// The render options can sit in a window of their own (renderdock.js), their
// elements moved there: an id not in the page is looked for in that window.
// Declared here, before anything can look an id up.
let renderDock = null;
// Display & context and the render options in the left column: the bar, over the list or docked (sidepanels.js).
let sidePanels = null;
/** What the render options' window coming back has to say once the page has started. */
let dockNote = '';
// Panels moved into windows of their own (popout.js): their ids are looked for there last.
let panelWindows = null;
const $ = (id) => document.getElementById(id) ?? renderDock?.doc().getElementById(id)
  ?? panelWindows?.find(id) ?? null;
const statusEl = $('status');
// What a Closed curve or Hybrid build would cost, as the server estimates it
// before building: the cost chip reads it, and every build of an outline method
// is held to it (addToScene).  One cache for the 3D render and Render compare.
const estimates = new EstimateCache(
  (record, options) => api.renderEstimate(record.source, record.id, estimateQuery(options)));
// The flared message's hold on the status line, and the timer that ends it.
const statusHold = new StatusHold();
let statusHoldTimer = 0;
/**
 * Say it so it cannot be missed: red, a swell, then back to the usual gray
 * (`.status.flare` in app.css, about 2.4 s).  For an answer of "no" that
 * leaves nothing else to notice -- no window, no tab, no error.  The busy
 * tracker's "working…" and "ready" wait until it has been read (StatusHold).
 */
function flareStatus(text) {
  statusEl.textContent = text;
  // A class that is already there does not restart the animation, so the same
  // message twice would flare only once: drop it, force layout, put it back.
  statusEl.className = 'status';
  void statusEl.offsetWidth;
  statusEl.className = 'status flare';
  holdStatusLine();
}

/**
 * Keep what the status line says now from the busy tracker's "working…" and "ready"
 * for `ms` (StatusHold): a flare until it has been read, an offer with a button on it
 * for as long as the button is offered.  Then work still going on takes the line back;
 * anything written over it meanwhile (an error, an answer) is left as it is.
 */
function holdStatusLine(ms = statusHold.ms) {
  const text = statusEl.textContent;
  statusHold.hold(performance.now(), ms);
  clearTimeout(statusHoldTimer);
  statusHoldTimer = setTimeout(() => {
    const update = statusHold.release();
    if (update && statusEl.textContent === text) showBusy(update);
  }, ms);
}

/** End a hold early (its button was pressed): the tracker has the line again. */
function releaseStatusLine() {
  clearTimeout(statusHoldTimer);
  statusHold.release();
}

// The status line never wraps (app.css); whatever it cuts off is its tooltip.
new MutationObserver(() => { statusEl.title = statusEl.textContent; })
  .observe(statusEl, { childList: true, characterData: true, subtree: true });
// So do the two texts under Render compare's grid: one line each, the rest on hover.
for (const id of ['compare-summary', 'compare-status']) {
  const el = $(id);
  new MutationObserver(() => { el.title = el.textContent; })
    .observe(el, { childList: true, characterData: true, subtree: true });
}

/** Read what /open asked for, if this page was reached through a deep link.
 *
 * The server has already translated Viking's volume name into ours and
 * checked that this account may open it, so what arrives here is either
 * instructions or a sentence explaining why there are none.
 */
function openLinkRequest() {
  const el = $('open-link');
  if (!el || !el.dataset.open) return null;
  try {
    return JSON.parse(el.dataset.open);
  } catch (error) {
    console.warn('unreadable open link:', error);
    return null;
  }
}

/** Act on a deep link: switch volume, then load the cells it named.
 *
 * Runs after the saved session is restored, so an explicit link wins over
 * whatever the browser was last looking at -- someone following a link from
 * Viking means to see *that*.
 */
async function applyOpenLink(request) {
  if (!request) return;
  if (request.error) {
    $('render-error-title').textContent = 'Cannot open that link.';
    $('render-error-text').textContent = request.error;
    $('render-error').dataset.key = '';
    $('render-error').hidden = false;
    return;
  }
  if (request.source) switchVolume(request.source);
  if (request.technique) {
    // The technique for a *new* load comes from the render controls, so set
    // them -- not the per-cell overrides, which belong to cells that exist.
    writeControls({ ...readControls(), pathway: request.technique });
    updateMethodControls();
  }
  if (request.note) {
    // The load below writes its own status line over this one, so the note
    // (an unknown technique, ignored cell IDs, the 50-cell limit, a bad
    // location) is also said where nothing overwrites it, for a while.
    statusEl.textContent = request.note;
    statusEl.className = 'status';
    // The headline and the text sit side by side (index.html): the text starts
    // with a space, as every other notice's does.
    showRenderNotice('About the link you followed:', ` ${request.note}`);
  }
  if (request.cells && request.cells.length) {
    await loadFromSpec(request.cells.join(','));
  }
  // The annotation the link was made from -- a Viking context menu on one
  // location -- so the view opens on it rather than on the whole cell.  The
  // volume was switched above, so the ID is looked up in the right one.
  if (request.location) {
    try {
      await gotoLocationId(String(request.location));
    } catch (error) {
      fail(error);
    }
  }
}

let renderer;
// The 3D render's error map (2.82.0): a cell's surface held to its annotations, per cell.
let errorMap = null;
let shifts;       // the Position shift layer's controller (shiftcontrol.js)
let moves;        // manual moves of annotations (movecontrol.js)
let network;
let connectivity;
let settings;     // the Settings tab's debug tools (settings.js)
let advancedFind; // the Advanced Find tab (volumequery.js, 2.190.0)
let tabStrip = null;   // the tab row on one line, the rest in its » menu (tabstrip.js)
let statusBar = null;  // the status line at the top of the view (statusbar.js)
// The size tier (layout.js), on <html> as data-density before any panel is made, so the
// panels start open or folded for it (drawer.js `openAt`).  A change of tier opens or
// folds the panels a person has not set, and says so on the status bar's chip.
let tierReady = false;
const layoutTier = watchTier({
  onChange: (tier) => {
    if (!tierReady) return;
    retierDrawers(tier);
    cellsPanel?.setTier(tier);
    sidePanels?.setTier(tier);
    showTier();
    tabStrip?.fit();
  },
});
let cellsPanel = null;   // the cell list's modes: docked or over the view (celllist.js)
let compare;
let display;
let viewCube;   // the view cube in the viewport's corner (viewcube.js)
// The surfaces this tab has, by meshCacheKey (the cell, its copy and stamp, the
// render options), least recently used first out (MeshCache).  A cell that is
// unloaded keeps its surfaces here for Undo; they go when the cell is loaded as
// other data (forgetDrawn, dropOtherCopies), after a redeploy, or when newer ones
// need the room.  A workspace that replaces the cells keeps them (2.77.0).
const meshCache = new MeshCache();
// The outlines, annotations and skeletons this tab was answered, kept past the load
// they came with by the state of the copy they are of (appcore `extrasKey`), least
// recently used first out: the per-cell caches hold the current load's and are emptied
// with it (forgetDrawn), these are what a later load at the same state is drawn from
// (askKept).  Let go of with the surfaces after a redeploy.
const keptExtras = new MeshCache(KEPT_EXTRAS_LIMIT, extrasWeight);
const skeletonCache = new Map();
/** key -> { method, data }: a cell's skeleton on the flattened IPL. */
const flatSkeletonCache = new Map();
// The newest draw of each cell: an older one still waiting on a build stands down.
const draws = new DrawTokens();
// This tab's own id to the server (2.169.0): its 3D render's build of a cell replaces the
// one it asked for before, there too, and Stop lets go of all it holds (cellbuilds.js).
const PAGE_ID = makePageId();
// One build per cell, the newest, aborted at once when a newer one begins; every one of
// them, and the error maps' measurements, ended by Stop (`stopEverything`).
const cellBuilds = new CellBuilds({ onChange: () => showStopButtons() });
// Stop pressed: a batch of rebuilds (Apply to all, settings for several cells) started
// before it starts no further cell.
let stopEpoch = 0;
// The cells each load under way has added and not drawn yet (its `started`): what its Stop
// drops.  A cell the person rebuilds meanwhile (new settings applied before the load's first
// surface arrived) is theirs from then on, not the load's: Stop keeps it with its settings
// and no surface, as it keeps any rebuild (2.169.0; it used to be unloaded).
const loadsUnderway = new Set();

// Short tags for the loaded list, so differing render styles are visible at a
// glance instead of only after selecting each neuron.
// Two-letter volume tags for the shut rows of the cell list, and the long
// names an open row spells out.
const VOLUME_ABBR = {
  NeitzTemporalMonkey: 'tm', NeitzInferiorMonkey: 'im', NeitzNasalMonkey: 'nm',
  NeitzCped: 'cp', RC1: 'rc1', RC2: 'rc2', RPC1: 'rpc1', RPC2: 'rpc2', DemoVolume: 'demo',
};
function volumeAbbrev(source) {
  return VOLUME_ABBR[source] || String(source).toLowerCase().slice(0, 4);
}
/**
 * A cell as a picker or a chart names it: `c1178`, and its volume's tag when
 * the loaded cells come from more than one volume -- an ID is numbered per
 * volume, so the bare number can name two of them.
 */
function cellLabel(record) {
  const volumes = new Set([...state.neurons.values()].map((r) => r.source));
  return volumes.size > 1 ? `c${record.id} · ${volumeAbbrev(record.source)}` : `c${record.id}`;
}

/** Whether a volume has the IPL boundary markers depth shading needs (true while the list is not loaded). */
function volumeHasBoundary(source) {
  const volume = state.volumes.find((v) => v.name === source);
  return volume ? !!volume.has_boundary : true;
}

// -- the flattened IPL (Display → Flatten IPL) ---------------------------------
// James Anderson's request of 2026-10-22: every cell drawn with its volume's INL and
// GCL flat, its Z the IPL depth times the volume's median IPL thickness along the
// normals (the INL at 0), at 1:1 with X and Y: a warp.  Since 2.124.0 (the
// volume-alignment plan's stage 2) a site admin may choose, per volume, a tilt instead:
// the whole volume turned, rigid, so the plane fitted through its IPL markers is level,
// the INL's plane at 0 (`/api/volumes` `flatten`).  One switch for the whole view, made
// in the Display panel, each cell laid flat its own volume's way; kept per volume as
// Flip Z is (volumedisplay.js), on from the start where the volume's admin chose a way.
// It hides what is drawn in section coordinates (rings, outlines, the annotation
// wireframe, the Position shift layer, manual moves, markers), which a flattened Z
// cannot carry.
let iplFlat = false;

// Display → Mark damaged sections: a ring where each cell crosses a damaged section of
// its volume (one its slice-to-volume registration was built without; Viking's
// correction service lists them), and a line in the cell's Registration section.  Off
// at every page load and not in the session, like Pivot and Hold; off, nothing is
// asked for or drawn.
let damagedOn = false;
// key -> the server's /damaged-sections answer for the cell's current load (forgetDrawn
// lets it go with the cell's other extras).
const damagedCache = new Map();
// key -> the request out for it (appcore.sharedRequest): the box ticked while the cell was
// being drawn asked twice, once for the tick and once for the draw's refreshExtras.
const damagedAsked = new Map();

/** How `source`'s IPL is laid flat when the view is flattened: its site admin's way, else `'warp'`. */
function flattenWayOf(source) {
  return state.volumes.find((v) => v.name === source)?.flatten === 'tilt' ? 'tilt' : 'warp';
}

/**
 * How `record` is drawn on the flattened IPL: `'warp'` or `'tilt'` (its volume's way) when
 * the view is flattened and its volume has boundary markers, else false.
 */
function flatFor(record) {
  return iplFlat && !!record && volumeHasBoundary(record.source) ? flattenWayOf(record.source) : false;
}

/**
 * The token of the grid `source`'s site admin put on its flattened IPL for the way it is laid
 * flat (flatgrid.js), '' for none: a flattened request names it, so a saved grid's surfaces are
 * asked for again and not taken from this page's cache.
 */
function gridTokenOf(source) {
  return gridToken(gridInForce(state.volumes.find((v) => v.name === source), flattenWayOf(source)));
}

/** What a request for a layer of `source` adds in the flattened view (`flatQuery`; {} otherwise). */
function flatParams(source) {
  const way = iplFlat && volumeHasBoundary(source) ? flattenWayOf(source) : false;
  return flatQuery(currentIplMethod(), way, way ? gridTokenOf(source) : '');
}

/** Whether `source` is shown flattened: what was set by hand on it in this browser, else its default. */
function volumeFlattenWanted(source) {
  if (!source || !volumeHasBoundary(source)) return false;
  return !!effectiveDisplay(state.volumes, readChoices(browserStore('localStorage')), source).ipl_flatten;
}

/**
 * Show `source`'s own Flatten IPL (2.124.0): on where its site admin chose a way or this
 * browser turned it on, off otherwise.  Every cell is drawn again only if that changes it.
 */
async function applyVolumeFlatten(source) {
  const want = volumeFlattenWanted(source);
  if (want === iplFlat) return;
  const name = volumeLongName(source);
  await setIplFlat(want, { why: want
    ? `IPL flattened, as ${name} is set (${flattenWayOf(source)}; Display → Flatten IPL)`
    : `IPL no longer flattened, as ${name} is set (Display → Flatten IPL)` });
}

/**
 * A site admin saved how `source` is flattened (Settings → Volume alignment): the volume in
 * view shows its Flatten IPL afresh, and its cells and sheets lie as the new way lays them.
 */
async function volumeFlattenChanged(source) {
  const before = iplFlat;
  if (source === state.source) await applyVolumeFlatten(source);
  if (!iplFlat || before !== iplFlat) return;
  const sheets = display?.flattenChanged();
  await rebuildEach([...state.neurons.values()].filter((r) => r.source === source));
  await sheets;
  await updateFlatNote();
}

/** A cell's Z range as the renderer takes it: none while the cell is flattened, where Z is IPL depth. */
function zHideOf(record, d) {
  return flatFor(record) ? { min: null, max: null } : { min: d.zMin, max: d.zMax };
}
/**
 * Whether a volume's current section transforms are read here (`has_transforms`),
 * so its cells can be drawn where Viking draws them now; true while the list is not
 * loaded, and for a server that predates the flag.
 */
function volumeHasTransforms(source) {
  const volume = state.volumes.find((v) => v.name === source);
  return volume ? volume.has_transforms !== false : true;
}
/**
 * Whether a volume's source provides `what` (`/api/volumes` `provides`, 2.118.0):
 * 'synapses', 'registration', 'manual_moves' or 'labels'.  A webKnossos volume provides
 * none of them, so a cell's panel leaves out the sections they feed (the user's request of
 * 2026-12-16).  True for a volume not listed yet and for a server that predates the list.
 */
function volumeProvides(source, what) {
  const volume = state.volumes.find((v) => v.name === source);
  return !Array.isArray(volume?.provides) || volume.provides.includes(what);
}
/**
 * The correction a volume's cells get when switched on (`default_correction`), and what
 * the Position shift's Apply offers while a cell's correction is off: the residual
 * field, whatever the server names (one from before 2026-10-27 says Curve fit or Field
 * + fit, which Viking's service no longer runs), and while the list is not loaded.
 */
function volumeDefaultCorrection(source) {
  const mode = correctionSetting(state.volumes.find((v) => v.name === source)?.default_correction);
  return mode === 'off' ? 'neighbor' : mode;
}

/**
 * A cell's correction choice as a saved session, Look, history step or link holds it,
 * as this page keeps it: undefined for the server's default, else `correctionSetting`'s
 * name, a retired mode (Curve fit, Field + fit) read as the residual field.
 */
function savedCorrection(value) {
  return value === undefined || value === null ? undefined : correctionSetting(value);
}
function volumeLongName(source) {
  if (source === 'NeitzCped') return 'Cone pedicles (cped)';
  const v = state.volumes.find((x) => x.name === source);
  return v ? v.display_name : source;
}

/** Global toggles worth restoring with the session. */
function uiFlags() {
  return {
    show_axes: $('show-axes').checked,
    show_viewcube: $('show-viewcube').checked,
    ortho: $('ortho').checked,
    controls: readControls(),
    // Materials, colormap, scale bar, context surfaces, crop: view state, so
    // it belongs in the session and in the undo history like everything else.
    display: display ? display.snapshot() : undefined,
  };
}

let restoring = false;

function persist() {
  // A restore fires dozens of state events; saving during one would only write
  // back what we are in the middle of reading.
  if (restoring) return;
  session.save(state, renderer, uiFlags());
  scheduleHistoryPush();
}

// -- undo / redo -----------------------------------------------------------
// One history of everything: cells, their settings, selection, the active
// tab, and the viewport. Each entry is a full workspace snapshot (a few kB),
// applied back by diffing against what is on screen so undoing a camera move
// never rebuilds a mesh.
const HISTORY_LIMIT = 100;
const HISTORY_MERGE_MS = 350;
const undoStack = []; // [..., current]; undo needs at least two entries
const redoStack = [];
let applyingHistory = false;
let historyTimer = null;
// Unload all is one step however long the server takes to let each cell go: each
// cell it forgets is a state change, and an unload slower than HISTORY_MERGE_MS
// made one step per cell, so Undo brought back only the last cell let go
// (2.106.1, found by check_app's undo section on a busy server).
let historyHeld = false;

function historySnapshot() {
  const snap = session.snapshot(state, renderer, uiFlags());
  snap.selection = [...state.selection];
  // The timestamp is volatile: with it in the JSON, no two snapshots ever
  // compare equal, the dedupe never fires, and undo's flush re-records the
  // current state instead of stepping back.
  delete snap.saved_at;
  // The camera drifts in its last float bits every frame (OrbitControls
  // round-trips position through spherical coordinates), which also broke
  // the dedupe. 1e-5 um is far beyond anything visible.
  if (snap.camera) {
    const r5 = (a) => a.map((v) => +v.toFixed(5));
    snap.camera = {
      ...snap.camera,
      position: r5(snap.camera.position),
      target: r5(snap.camera.target),
      up: r5(snap.camera.up),
      zoom: +snap.camera.zoom.toFixed(5),
      ...(Number.isFinite(snap.camera.halfHeightUm)
        ? { halfHeightUm: +snap.camera.halfHeightUm.toFixed(5) } : {}),
    };
  }
  return snap;
}

/** Record shortly after a burst of changes settles (a color drag is one step). */
function scheduleHistoryPush() {
  if (applyingHistory || restoring || historyHeld) return;
  clearTimeout(historyTimer);
  historyTimer = setTimeout(pushHistoryNow, HISTORY_MERGE_MS);
}

function pushHistoryNow() {
  clearTimeout(historyTimer);
  historyTimer = null;
  if (applyingHistory || restoring || historyHeld) return;
  const snap = historySnapshot();
  const json = JSON.stringify(snap);
  if (undoStack.length && undoStack[undoStack.length - 1].json === json) return;
  undoStack.push({ snap, json });
  // +1: the top entry is the current state, so 100 steps back stay reachable.
  while (undoStack.length > HISTORY_LIMIT + 1) undoStack.shift();
  redoStack.length = 0;
  updateUndoButtons();
}

function updateUndoButtons() {
  const undoBtn = $('undo-btn');
  const redoBtn = $('redo-btn');
  if (undoBtn) undoBtn.disabled = undoStack.length < 2;
  if (redoBtn) redoBtn.disabled = !redoStack.length;
}

async function undoHistory() {
  if (applyingHistory || historyHeld) return;   // a step is still being applied or made
  pushHistoryNow(); // a change still sitting in the merge window is a step too
  if (undoStack.length < 2) return;
  redoStack.push(undoStack.pop());
  await applyHistory(undoStack[undoStack.length - 1].snap);
}

async function redoHistory() {
  if (applyingHistory || historyHeld || !redoStack.length) return;
  const entry = redoStack.pop();
  undoStack.push(entry);
  await applyHistory(entry.snap);
}

/** Put the app into `snap`'s state, touching only what actually differs. */
async function applyHistory(snap) {
  applyingHistory = true;
  try {
    // Volume first: applyUiFlags re-fetches the context sheets for
    // state.source, and a sheet fetched for the wrong volume is wrong.
    if (snap.source) switchVolume(snap.source, { quiet: true });
    applyUiFlags(snap.ui);
    // An undone Flip Z stays undone when the volume is left and come back to.
    const undone = choiceAfterUndo(state.volumes, readChoices(browserStore('localStorage')),
      state.source, snap.ui?.display);
    if (undone) rememberVolumeDisplay(state.source, undone);

    const want = new Map(snap.neurons.map((n) => [keyOf(n.source, n.id), n]));
    for (const record of [...state.neurons.values()]) {
      if (want.has(record.key)) continue;
      forgetCell(record);
    }

    for (const [key, entry] of want) {
      let record = state.neurons.get(key);
      if (!record) {
        // An undone unload: the annotations are still in the server cache,
        // so this is quick.
        try {
          const detail = await api.load({
            id: entry.id, source: entry.source, include_synapses: true,
            section_corrections: savedCorrection(entry.corrections), live_registration: entry.registration,
            manual_moves: movesBody(entry.manualMoves),
          });
          const kept = savedFallback(entry, detail.summary);
          record = upsertNeuron(detail, {
            render: kept.render, display: entry.display,
          });
          record.fallback = kept.fallback;
          record.corrections = savedCorrection(entry.corrections);
          record.correctionMode = entry.correctionMode;
          record.registration = entry.registration;
          record.manualMoves = entry.manualMoves ?? null;
          record.color = entry.color ?? record.color;
          record.visible = entry.visible !== false;
          record.opacity = entry.opacity ?? record.opacity;
          await addToScene(record, { frame: false });
        } catch (error) {
          console.warn(`undo could not reload c${entry.id}:`, error);
        }
        continue;
      }
      // Viking's current transforms or its section correction was switched in
      // this step: the cell has to be loaded again under the step's choices,
      // not just redrawn (it kept drawing at the positions of the other).
      let reloaded = false;
      if (registrationChoiceDiffers(record, entry)) {
        try {
          const detail = await loadInOrder(record.key, {
            id: record.id, source: record.source, include_synapses: true,
            section_corrections: savedCorrection(entry.corrections), live_registration: entry.registration,
            manual_moves: movesBody(entry.manualMoves),
          });
          record = upsertNeuron(detail, {});
          record.corrections = savedCorrection(entry.corrections);
          record.correctionMode = entry.correctionMode;
          record.registration = entry.registration;
          record.manualMoves = entry.manualMoves ?? null;
          forgetDrawn(record);
          reloaded = true;
        } catch (error) {
          console.warn(`undo could not reload c${entry.id} under its earlier settings:`, error);
        }
      }
      const renderChanged =
        effectiveSignature(record.render) !== effectiveSignature(entry.render);
      const displayChanged = JSON.stringify(normalizeDisplay(record.display))
        !== JSON.stringify(normalizeDisplay(entry.display));
      record.color = entry.color ?? record.color;
      record.visible = entry.visible !== false;
      record.opacity = entry.opacity ?? record.opacity;
      record.render = normalizeRender(entry.render);
      record.display = normalizeDisplay(entry.display);
      renderer.setStyle(record.key, {
        color: record.color, opacity: record.opacity, visible: record.visible,
      });
      if (renderChanged || reloaded) {
        renderer.removeAll(record.key);
        await addToScene(record, { frame: false });
      } else if (displayChanged) {
        const d = normalizeDisplay(record.display);
        // An undone or redone Error map switch (2.82.0).
        if (!!d.showError !== (errorMap?.statusOf(record.key).status !== 'off')) errorMap?.setShown(record, !!d.showError);
        renderer.setSurface(record.key, d.showSurface);
        renderer.setWireframe(record.key, d.showWireframe);
        // The cell's Z range is a display setting like the rest: undoing or
        // redoing a Hide above/below must put the range back.
        renderer.setZHide(record.key, zHideOf(record, d));
        renderer.setWireframeStyle(record.key, {
          color: d.wireframeColor || record.color, opacity: d.wireframeOpacity,
        });
        await refreshExtras(record);
        renderer.setStyle(record.key, { visible: record.visible });
      }
    }

    state.selection = new Set(
      (snap.selection || []).filter((k) => state.neurons.has(k)));
    if (snap.selected && state.neurons.has(snap.selected)) {
      state.selected = snap.selected;
    }
    // The viewport, after the meshes exist so nothing re-frames over it.
    if (snap.camera) renderer.restoreCamera(snap.camera);
    display?.syncTwoD();   // the 2D box describes the camera just put back
    if (snap.view && snap.view !== state.view) activateView(snap.view);

    renderNeuronList();
    populateTableSelect();
    updateScopeNote();
    session.save(state, renderer, uiFlags());
  } finally {
    applyingHistory = false;
  }
  updateUndoButtons();
}

// -- status ----------------------------------------------------------------
function showBusy({ message, kind }) {
  statusEl.textContent = message;
  statusEl.className = `status ${kind || ''}`;
}
onBusy((update) => {
  if (statusHold.admit(update, performance.now())) showBusy(update);
});

// A cell the restarted server forgot, loaded again by api.js on its own (2.203.0): said
// once for every cell a moment's requests brought back, and held so "ready" does not
// cover it at once.
const reloadedCells = new Set();
let reloadedTimer = 0;
onCellReloaded(({ id }) => {
  reloadedCells.add(`c${id}`);
  clearTimeout(reloadedTimer);
  reloadedTimer = setTimeout(() => {
    const names = [...reloadedCells];
    reloadedCells.clear();
    const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
    statusEl.textContent = `The server restarted; ${list} loaded again`;
    statusEl.className = 'status';
    holdStatusLine(6000);
  }, 200);
});

function fail(error) {
  console.error(error);
  statusEl.textContent = error instanceof ApiError ? error.detail : String(error.message || error);
  statusEl.className = 'status error';
}

/**
 * Announce a failed cell render where it cannot be missed.
 *
 * The 12px status corner is fine for progress, but a cell that silently is
 * not there reads as "the render is broken", so a failure gets a banner over
 * the viewport naming the cell, the technique it failed under, and why --
 * enough to know which parameter to walk back.
 */
function showRenderError(record, options, reason, {
  failure = null, exhausted = false, downloaded = false, error = null,
} = {}) {
  // Every parameter of the technique that was in use (the schema knows which
  // those are), not only the three pathways' first ones.
  const knobs = knobSummary(options);
  if (options.clip_ipl !== undefined && options.clip_ipl !== null) {
    knobs.push(`clip ${options.clip_ipl} ${options.keep_above ? 'above' : 'below'}`);
  }
  // What to do next depends on whose failure it was: the settings' (Settings left it
  // unbuilt, and the Render panel marks them), every fallback's too,
  // or nobody's settings at all: then what to do depends on the cause (troubleNext): a cell
  // the restarted server forgot and could not be loaded again wants a reload, the network
  // a check of the connection, a gateway's timeout a faster render (2.203.0).
  let next;
  if (exhausted) {
    next = `${exhaustedNote(`c${record.id}`, failure, record.summary)}.`;
  } else if (failure) {
    next = 'the Render panel marks the settings to change, with ways to fix them'
      + (failure.fits ? ` (Outline detail ${failure.fits} µm or coarser fits).` : '.');
  } else if (downloaded) {
    // Built, and kept on the server: only the download is left to do.
    next = 'ask for it again (Apply, or ↻ on its row).';
  } else {
    next = `nothing in its settings caused this: ${troubleNext(error)}`;
  }
  $('render-error-title').textContent = downloaded ? 'Download failed.' : 'Render failed.';
  $('render-error-text').textContent =
    `c${record.id} with ${techniqueLabel(options)}`
    + (knobs.length ? ` (${knobs.join(', ')})` : '')
    // A reason that is sentences ends with its own period.
    + ` — ${String(reason).replace(/\.$/, '')}. The cell is not shown: ${next}`;
  const banner = $('render-error');
  banner.dataset.key = record.key;
  banner.hidden = false;
  // Apply asks again for a cell whose draw failed, its settings unchanged or not.
  record.drawFailed = true;
}

/**
 * Say, for a while, that the app changed a setting away from its default.
 *
 * Top-right over the viewport, clear of the failure banner: the change is
 * the app's, not the user's, so it is shown rather than left for them to
 * find in the Render panel -- but it is not an error, so it goes by itself.
 */
let noticeTimer = 0;
function showRenderNotice(headline, detail, { action = null, ms = 15000 } = {}) {
  const box = $('render-notice');
  $('render-notice-title').textContent = headline;
  $('render-notice-text').textContent = detail;
  // One button at most, for undoing what the notice says the app did.
  const button = $('render-notice-action');
  button.hidden = !action;
  button.textContent = action?.label ?? '';
  button.onclick = action ? () => {
    clearTimeout(noticeTimer);
    box.hidden = true;
    action.run();
  } : null;
  box.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { box.hidden = true; }, ms);
}

/** A cell rendering successfully clears its own failure banner. */
function clearRenderError(record) {
  record.drawFailed = false;
  const banner = $('render-error');
  if (!banner.hidden && banner.dataset.key === record.key) banner.hidden = true;
}

// -- boot ------------------------------------------------------------------
async function boot() {
  // The status line first, so its history hears everything the page says.
  initStatusBar();
  // A page the browser showed from its own copy, of a build the server has since
  // replaced, reloads itself before anything is drawn.
  if (await reloadIfStale()) return;
  // The render controls are built first, from the schema; the browser's
  // startup default (or DEFAULT_RENDER) is the one source of truth for what a
  // fresh browser starts with (a restored session overwrites this below).
  buildRenderPanel();
  writeControls(startupRender() || DEFAULT_RENDER);
  keepStartupRender();
  renderer = new Renderer3D($('viewport'), {
    onPick: async (pick) => {
      pickedRing(pick);
      // The readout names what the pointer is nearest (hoverReadout); a click still
      // names its cell in the list, and leaves the readout to the pointer.
      // A flattened cell's point has a depth, not an annotation: the click writes it.
      if (hovered && !pick.copied && !flatFor(state.neurons.get(pick.key))) {
        if (pick.key) selectNeuron(pick.key);
      } else {
        await showPick(pick);
      }
    },
  });
  errorMap = new RenderErrorMap({
    renderer, host: $('viewport'),
    // Each measurement a line of the render queue: the 3D view is not up to date until it is painted.
    measure: async (record, options, { signal, onStatus }) => {
      const task = lazyTask(record, { verb: 'Measuring', noun: 'error map', suffix: 'error map' });
      task.stage('asking the server');
      let result = 'failed';
      // Stop ends it too (cellbuilds.js), as well as the error map's own stop.
      const own = new AbortController();
      const relay = () => own.abort(signal?.reason);
      if (signal?.aborted) relay();
      signal?.addEventListener('abort', relay, { once: true });
      const untrack = cellBuilds.track(own);
      try {
        const answer = await api.deviationJob(record.source, record.id, options, {
          signal: own.signal, alive: () => state.neurons.has(record.key),
          onStatus: (job) => { task.job(job); onStatus?.(job); },
        });
        result = 'drawn';
        return answer;
      } catch (error) {
        if (error?.aborted) {
          result = 'skipped';
          // Stop, not the map's own stop or an unload: the map says so (rendererror.js).
          if (own.signal.reason === STOPPED && !signal?.aborted) error.pageStop = true;
        }
        throw error;
      } finally {
        untrack();
        signal?.removeEventListener('abort', relay);
        task.end(result);
      }
    },
    draw: drawErrorSurface,
    skeleton: (record) => askSkeleton(record),
    // The Section view's annotations: the cell's nodes, and its traced outlines when it has any.
    annotations: async (record) => ({
      nodes: await askNodes(record),
      outlines: hasClosedCurves(record) ? await askOutlines(record) : [],
    }),
    locate: (record, info) => renderer.flyTo(renderer.toWorld([info.x, info.y, info.z], record.source)),
    onChange: () => renderNeuronListWhenIdle(),
    storage: (() => { try { return localStorage; } catch { return null; } })(),
    help: (node, text) => setHelp(node, text),
    label: (record) => `c${record.id}`,
  });
  renderer.onContextMenu = contextMenuFor;
  renderer.onHover = hoverReadout;
  // A click picks what the readout names under the pointer (render3d.js `candidatesAt`).
  renderer.pickCells = hoverCells;
  renderer.onCopyLocation = () => copyPickField('location');   // the i key
  renderer.onPivotRequest = pivotAt;
  renderer.onPivotChange = pivotChanged;
  renderer.onSelectRequest = onSelectRequest;
  renderer.onSelectionChange = onSelectionChange;
  renderer.onMarkerChange = onMarkerChange;
  renderer.onStepZ = (direction, opts) => stepAlongZ(direction, opts).catch(fail);
  shifts = new ShiftController({
    renderer,
    state,
    api,
    nodesFor,
    outlinesFor,
    cachedNodes: (record) => nodesCache.get(record.key),
    cachedOutlines: (record) => outlinesCache.get(record.key),
    fail,
    volumeTag: volumeAbbrev,
    hasTransforms: (record) => volumeHasTransforms(record.source),
    defaultCorrection: (record) => volumeDefaultCorrection(record.source),
    // The cell panel lists the Correction log's pulls at the Settings tab's ratio.
    pullRatio: () => savedRatio(browserStore('localStorage')),
    hooks: {
      applyDisplay, debounced, setRegistration, renderNeuronList, look: lookAt, selectLocation,
    },
    dom: {
      viewport: $('viewport'),
      chip: $('shift-chip'),
      text: $('shift-chip-text'),
      steps: $('shift-chip-steps'),
      prev: $('shift-prev'),
      next: $('shift-next'),
      range: $('shift-range'),
      off: $('shift-off'),
    },
  });
  // Slice mode takes [ ] PageUp PageDown Home End, and Up/Down with nothing selected.
  renderer.onSliceStep = (event) => shifts.onKey(event);
  // Manual moves (2026-10-19): a person's own corrections after Viking's, sent with
  // every load of the cell, by the registration setting they were made under.
  setMovesProvider((source, id) => {
    const record = [...state.neurons.values()].find((r) => r.id === Number(id)
      && (r.source === source || volumeAbbrev(r.source) === source));
    return movesBody(record?.manualMoves);
  });
  moves = new MoveController({
    renderer,
    state,
    nodesFor,
    adjacencyFor,
    cachedNodes: (record) => nodesCache.get(record.key),
    shiftPair: (record) => {
      const layer = shifts?.layerOf(record);
      return layer && !layer.empty ? layer.pair : null;
    },
    activeSlot: () => activeSlotNow({ arrows: true }) || 'primary',
    hooks: {
      persist: () => { persist(); renderNeuronListWhenIdle(); },
      reload: reloadWithMoves,
      prepare: (record) => api.gridJob(record.source, record.id, normalizeRender(record.render)),
      renderNeuronList,
      status: (text) => { statusEl.textContent = text; statusEl.className = 'status'; },
      flare: (text) => flareStatus(text),
      // Why a cell's annotations cannot be moved here, or '' (2.118.0): a cell traced from
      // another source's segmentation has no section correction to move them after.
      unmovable: (record) => (volumeProvides(record.source, 'manual_moves') ? ''
        : `c${record.id} was traced from ${tracedSourceName(record.source) || 'another source'}: `
          + 'its outlines are drawn where that source has them, and cannot be moved here'),
      fail,
      fly: flyToAnnotation,
      flattened: (record) => flatFor(record),
    },
    dom: { panel: $('move-panel') },
  });
  renderer.onMoveKey = (event) => moves.onKey(event);
  // ⌘/Ctrl-click on a ring in move mode adds it to what a step moves, or takes it out.
  renderer.onAdditiveClick = (ring) => moves.active && moves.toggleMember(ring.key, ring.locationId);
  // Every finished camera move (drag, wheel, roll, single-axis, keys) is an
  // undo step of its own.
  renderer.controls.addEventListener('end', () => pushHistoryNow());
  compare = new CompareView($('compare-grid'), {
    onStatus: (message, kind) => {
      const el = $('compare-status');
      el.textContent = message;
      el.className = kind === 'error' ? 'muted error' : 'muted';
    },
    // What the server can do (MeshLab techniques are offered where it can run
    // them), and the cell the picker names before the first Compare.
    caps: renderCtx,
    cell: () => state.neurons.get($('compare-cell').value) || null,
    // The two bridges between a pane's options and the 3D render panel's controls.
    mainSettings: () => readControls(),
    sendToMain: sendPaneToMain,
    onContextMenu: contextMenuForPane,
    volumeInfo: (source) => state.volumes.find((v) => v.name === source) || null,
    // The server's estimate on the panel's chip, and a layer too fine for its cell
    // built at the finest Voxel size that fits, as in the 3D render.
    estimates,
    fitPixel: fitPixelForPane,
    // The pivot's label goes from under the pointer: its hover help with it.
    onPivotOff: () => hideHelp(),
    // One level of options for both render panels.
    level: { get: () => panelLevel, set: (n) => setPanelLevel(n) },
    // Every loaded cell, any volume: a layer may show another than the compared one (2.89.0).
    cells: () => [...state.neurons.values()],
    // What its Render list keeps for a cell, offered to the layers that show it (2.148.0).
    savedRenders: (record) => savedForLayer(cellRenderChoices(state.neurons.get(record.key) ?? record).choices),
  });
  compare.setPaneCount(4);
  keepCompareSettings();
  keepCompareInBrowser();
  display = new DisplayPanel({
    renderer, api, state,
    flatParams: (source) => flatParams(source),
    // Set by hand: kept for the volume the Volume menu names (2.124.0), once it took.
    onFlatten: async (on) => {
      await setIplFlat(on);
      if (iplFlat === !!on) rememberVolumeDisplay(state.source, { ipl_flatten: !!on });
    },
    hasBoundary: (source) => volumeHasBoundary(source),
    onChange: () => persist(),
    onStatus: (message, kind) => {
      statusEl.textContent = message;
      statusEl.className = `status ${kind || ''}`;
      // Held for its 4 s, as a flare is: written bare, a refused placement ("… not placed: a scale
      // must not be 0") was put under "ready" by the next request to end, before it could be read.
      holdStatusLine();
    },
    // A volume placed by hand (2.89.0): kept as this person's, drawn everywhere.
    onPlacement: (source, placement) => setPlacementChoice(source, placement),
    placementFrom: (source) => placementOf(source).from,
    // Only a Reviewer on the volume in Viking or a site admin places it (2.92.0).
    mayPlace: (source) => mayPlaceVolume(source),
  });
  viewCube = new ViewCube($('viewport'), renderer, {
    onHome: resetViewNow,
    onTurned: () => display.readCamera(),
  });
  renderer.onFrame = () => viewCube.update();
  showViewCube($('show-viewcube').checked);
  network = new NetworkView($('cy'));
  network.onSelect = (data) => {
    if (!data.neuronId) return;
    pickStructure(data.source || network.source || state.source, data.neuronId);
  };
  network.onHover = (text) => { $('net-hover').textContent = text; };
  connectivity = new ConnectivityView({
    api,
    lookup: $,
    records: () => [...state.neurons.values()],
    pick: pickStructure,
    fail,
    defaultSource: () => selectedRecord()?.source || state.source,
    volumeName,
  });
  bindConnectivityQueryPanel();
  settings = new SettingsPanel({
    root: $('settings-panel'),
    api,
    assets: pageAssets(import.meta.url),
    // A reload the tab asks for brings the session back without asking, as a redeploy's does.
    beforeReload: () => { session.saveNow(state, renderer, uiFlags()); session.restoreNextLoad(); },
    stopSaving: () => {
      session.stopSaving();
      // Render compare kept in the browser goes with the saved sessions (2.98.0).
      clearInterval(compareKeep.timer);
      compareKeep.keeper.forget();
    },
    // The Correction log's rows: an annotation of a cell this tab has is selected in the
    // 3D view; one of a cell it has not goes to the Structure ID box, with its volume.
    annotations: {
      loaded: (source, id) => state.neurons.has(keyOf(source, id)),
      select: async (source, id, locationId) => {
        const record = state.neurons.get(keyOf(source, id));
        if (!record) return false;
        activateView('render');
        return selectLocation(record, locationId);
      },
      load: (source, id) => { activateView('render'); pickStructure(source, id); },
      // Volume Query's Load (2.183.0): the cell itself, loaded into the 3D render.
      open: async (source, id) => { activateView('render'); await loadCells([{ source, id: Number(id) }]); },
      viking: (source) => Boolean(state.volumes.find((v) => v.name === source)?.viking_name),
      openInViking: (source, id, locationId) =>
        openLocationInViking(state.neurons.get(keyOf(source, id)) || { source, id }, locationId),
      volumeName: volumeLongName,
    },
    onRatioChange: () => renderNeuronList(),
    // Render speeds (2.97.0): "Use the render panel's" takes the 3D render's options, and a
    // change reaches the More menus here at once.
    renderOptions: () => readControls(),
    onSpeedsChange: (table) => { setSpeedTable(table); updatePanelHeader(); },
    // The render panel's note on settings that will not build says what Apply will do.
    onExpertChange: () => updateMethodControls(),
    onIplMethodChange: () => iplMethodChanged(),
    // The Volumes card: the list this page has, and the IPL measured once between it and Stratification.
    volumes: () => state.volumes,
    // A Reviewer changed a volume's defaults: ask for the list again, and show the
    // new Flip Z on the volume in view where this browser has not set it by hand.
    onVolumesChange: async (source, keys) => {
      state.volumes = await api.volumes();
      advancedFind?.refresh();
      refreshVolumeNotes();
      if (source === state.source && keys.includes('flip_z')) applyVolumeDisplay(source, ['flip_z']);
      if (keys.includes('placement')) applyPlacements();
      // A grid saved on its flattened IPL (the volume-alignment plan's stage 3) moves the same.
      if (keys.includes('flatten') || keys.includes('flatten_grid')) await volumeFlattenChanged(source);
    },
    // Volume alignment's bare-bones view (2.113.0): a 3D view of its own, many volumes' cells,
    // laid flat (2.124.0) by the page's IPL depth method where a volume warps.
    makeAlignView: (container, options) => new AlignView(container, {
      ...options, api, iplMethod: () => currentIplMethod(),
    }),
    iplThickness: (source, { ask = true } = {}) => (ask || iplThickness.has(source) ? askIplThickness(source) : null),
    // The account the server stamped the page with (no longer shown in a title bar).
    account: { user: stampedUser() },
    layout: layoutTier,
    cellList: () => cellsPanel,
    panels: panelWindows,
  });
  // A Settings section in a window of its own before this tab reloaded goes back into it now.
  if (panelWindows.awaits('settings-')) settings.prepare().catch(() => {});
  // Advanced Find (2.190.0; Settings → Volume Query from 2.183.0): every cell of the volumes chosen,
  // found by any of its measures or by how near it lies to a cell named.
  advancedFind = new VolumeQueryPanel({
    api, volumes: () => state.volumes || [], storage: globalThis.localStorage ?? null,
    load: (cells) => { activateView('render'); return loadCells(cells.map(({ source, id }) => ({ source, id: Number(id) }))); },
    focused: () => { const r = selectedRecord(); return r ? { source: r.source, id: r.id } : null; },
    sendToMosaic: (source, ids, note) => sendCellsToMosaic(source, ids, note),
  });
  $('advanced-find').replaceChildren(...advancedFind.build());

  // The person's named renders and saved Looks, kept on the server under their sign-in
  // (2.119.0): this browser's copy is brought in step while the page starts, and again when
  // the tab is looked at, so a render saved on another computer is here too.
  serverCopy.start();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') serverCopy.refresh();
  });
  // Another tab of this browser saved, renamed or deleted one (2.142.0): the menus here follow at
  // once, not at their next redraw.
  window.addEventListener('storage', (event) => {
    if (isCopyKey(event.key)) renderNeuronListWhenIdle();
  });

  try {
    const volumes = await api.volumes();
    state.volumes = volumes;
    advancedFind?.refresh();
    const select = $('volume');
    // Label is the display name; the value stays the wire identifier, which
    // is what every API path and cache key uses.
    // Viking's volumes, then those from other sources this account may open
    // (webKnossos: the server lists them only to their readers).
    select.replaceChildren(...volumes
      .filter((v) => v.is_odata || isTracedVolume(v))
      .map((v) => new Option(v.display_name, v.name)));
    refreshVolumeNotes();
    syncFind();
    if (!lastPick) clearPositionField(state.source);
    // The saved session may name a volume this account can no longer open --
    // a grant withdrawn in Viking, or a link from someone with more access.
    // Falling back to the first volume we do have beats a picker showing a
    // volume that 403s on every request.
    if (!volumes.some((v) => v.name === state.source)) {
      const fallback = volumes.find((v) => v.is_odata) || volumes[0];
      if (fallback) setSource(fallback.name);
    }
    select.value = state.source;
    // The volume's own Flatten IPL (2.124.0): no cell is drawn yet, so nothing is drawn again.
    iplFlat = volumeFlattenWanted(state.source);
    // Flatten IPL is off in a volume with no boundary markers, now that the list says which.
    display?.syncFlatten(iplFlat);
    if (iplFlat) updateFlatNote();
    // Each volume where its placement puts it: this person's, else the volume's own.
    applyPlacements();
  } catch (error) {
    fail(error);
  }

  bindEvents();
  subscribe(onStateChange);

  // The shared libraries first: a restored cell may wear a material, and a
  // saved colormap may be a gradient, that only exist there.
  await loadLibraries();
  bindEditors();

  // A window opened for what someone sent (2.98.0): that, and nothing of the person's own
  // session, which their other windows and their next visit keep.
  const received = receivedRequest();
  bindInbox();
  if (received) {
    await openReceived(received);
  } else {
    // Cells come back only when asked for: the list first, then Restore or
    // Discard -- except on the reload the redeploy banner offered.
    const auto = session.takeRestoreNextLoad();
    const saved = session.load();
    if (saved && saved.neurons.length) {
      if (auto) await restoreSession(saved, { automatic: true });
      else offerSavedSession(saved);
    } else if (saved) {
      // A saved session with no cells is a tab its user cleared: it comes back
      // empty, never filled with the cells other people have open (2026-10-09).
      applyUiFlags(saved.ui);
      settleVolumeDisplay(saved);
      display?.syncTwoD();   // no cells, no camera restored: the box follows the default view
    } else {
      // The volume the page opened on shows its own Flip Z.
      settleVolumeDisplay(null);
      // No session at all (a first visit, or storage unavailable): the shared
      // list is offered, never pulled in unasked -- the redeploy reload included.
      await offerServerCells();
    }
    // Render compare is kept from now on unless a Restore is still on offer: until then what was
    // kept waits for it (2.98.0; armed by Restore, Discard, or a cell chosen in Render compare).
    if (!(saved && saved.neurons.length && !auto)) compareKeep.armed = true;
    // The tab the page was on, whether or not its cells are back yet (2.98.0): Restore then
    // fills it, Render compare's panes included.
    if (saved?.view && saved.view !== 'render' && state.view !== saved.view) activateView(saved.view);
  }

  // After the restore: a link someone followed on purpose outranks whatever
  // this browser happened to be looking at last.
  await applyOpenLink(openLinkRequest());

  // A reload the Settings tab asked for comes back to it, saying what it did.
  if (settings?.hasNote()) activateView('settings');

  // What others sent this person since their last visit, offered once the page has started.
  if (!received) checkInbox();

  // Nothing emits a state change on an empty boot, so state the scope once.
  updateScopeNote();
  updateMethodControls();
  // The opening state is the floor of the undo history.
  pushHistoryNow();
  // The render options were left in a window the browser would not reopen: flared, as
  // an answer of no with nothing else to show for it.
  if (dockNote) flareStatus(dockNote);
  dockNote = '';
  await watchForRedeploy();
}

// -- shared libraries and their editors -------------------------------------
let materialsPanel = null;

async function loadLibraries() {
  const [materials, gradients] = await Promise.allSettled([
    api.library('materials'), api.library('gradients'),
  ]);
  if (materials.status === 'fulfilled') setMaterialLibrary(materials.value.entries || []);
  else console.warn('material library unavailable:', materials.reason);
  if (gradients.status === 'fulfilled') setGradientLibrary(gradients.value.entries || []);
  else console.warn('gradient library unavailable:', gradients.reason);
  display?.refreshColormapMenu();
}

/** The cells a material edit previews on and applies to. */
function materialTargets() {
  const selected = selectedRecords();
  return selected.length ? selected : [...state.neurons.values()];
}

/** Give cells a finish by library name; it persists with the cell. */
function applyMaterialTo(records, name) {
  const resolved = resolveMaterialName(name);
  for (const record of records) {
    setDisplay(record.key, { material: resolved });
    renderer.setCellMaterial(record.key, resolved);
  }
  persist();
  renderNeuronList();
}

function bindEditors() {
  materialsPanel = bindMaterialsPanel({
    api,
    targets: materialTargets,
    allRecords: () => [...state.neurons.values()],
    groups: () => applyGroups(),
    preview: (records, spec) => {
      for (const record of records) renderer.setCellMaterial(record.key, spec);
    },
    applyTo: applyMaterialTo,
    onLibraryChanged: () => renderNeuronList(),
  });
  bindGradientsPanel({
    api,
    renderer,
    colorbar: display.colorbar,
    currentMap: () => display.currentMap(),
    useMap: (name) => display.useMap(name),
    onLibraryChanged: () => display.refreshColormapMenu(),
  });
}

// -- session ---------------------------------------------------------------
function applyUiFlags(ui) {
  if (!ui) return;
  const set = (id, value) => {
    // A session saved by an older build can name a control that no longer
    // exists; skipping is right, throwing would abort the whole restore.
    const el = $(id);
    if (value === undefined || !el) return;
    el.checked = !!value;
  };
  set('show-axes', ui.show_axes);
  set('show-viewcube', ui.show_viewcube);
  set('ortho', ui.ortho);
  renderer.setAxesVisible($('show-axes').checked);
  showViewCube($('show-viewcube').checked);
  renderer.setOrthographic($('ortho').checked);
  if (ui.controls) writeControls(ui.controls);
  // Fire and forget: the context meshes are a server round trip, and nothing
  // later in a restore depends on them having arrived.
  if (ui.display && display) display.restore(ui.display);
}

/**
 * A saved session's volume and panel flags: everything but its cells.
 * `seed`: it is this browser's own session, not a workspace someone sent.
 */
function applySessionShell(saved, { seed = true } = {}) {
  // Volume first: applyUiFlags fires the context-sheet fetches for
  // state.source without waiting, so with the old order the INL request
  // left for the default volume and only the GCL saw the saved one.
  if (saved.source) switchVolume(saved.source, { quiet: true });
  applyUiFlags(saved.ui);
  // A workspace sets Flatten IPL itself (its page field), before its cells.
  settleVolumeDisplay(saved, { seed, flatten: seed });
}

// -- what a page load would bring back ---------------------------------------
// Nothing is loaded behind the user's back (James Anderson, 2026-09-24: "it
// would be nice to see the list first so I can cancel before they appear").
// A page load lists the cells it would bring back -- this browser's saved
// session or, with none, the cells already open on this server -- and waits
// for Restore or Discard.  Until then the saved list stays in the browser.

/** "Inferior Monkey c21768, c1178; RC1 c606", by volume. */
function describeCells(entries) {
  const byVolume = new Map();
  for (const e of entries) {
    if (!byVolume.has(e.source)) byVolume.set(e.source, []);
    byVolume.get(e.source).push(e.id);
  }
  return [...byVolume].map(([source, ids]) => `${volumeName(source)} c${ids.join(', c')}`).join('; ');
}

/** The list as the banner shows it (the first few), and in full for its tooltip. */
function cellList(entries, max = 8) {
  const full = describeCells(entries);
  const shown = entries.length <= max ? full
    : `${describeCells(entries.slice(0, max))} and ${entries.length - max} more`;
  return { shown, full };
}

function offerCells({ text, full, yes, no, onYes, onNo }) {
  const banner = $('restore-banner');
  const yesBtn = $('restore-yes');
  const noBtn = $('restore-no');
  $('restore-text').textContent = text;
  $('restore-text').title = full;
  yesBtn.textContent = yes;
  noBtn.textContent = no;
  const close = () => {
    banner.hidden = true;
    yesBtn.onclick = null;
    noBtn.onclick = null;
  };
  yesBtn.onclick = async () => {
    close();
    try { await onYes(); } catch (error) { fail(error); }
  };
  noBtn.onclick = () => { close(); onNo?.(); };
  banner.hidden = false;
}

/** This browser's saved session: its volume and panels now, its cells if asked. */
function offerSavedSession(saved) {
  applySessionShell(saved);
  // The saved camera comes back only with Restore: until then the 2D box
  // follows the view that is there (Restore sets it again from the saved view).
  display?.syncTwoD();
  session.setPending(saved.neurons);
  const when = saved.saved_at ? new Date(saved.saved_at).toLocaleString() : 'earlier';
  const n = saved.neurons.length;
  const { shown, full } = cellList(saved.neurons);
  offerCells({
    text: `${n} cell${n === 1 ? '' : 's'} from your last visit (${when}): ${shown}.`,
    full,
    yes: 'Restore',
    no: 'Discard',
    onYes: async () => {
      session.setPending(null);
      await restoreSession(saved);
      pushHistoryNow();
    },
    onNo: () => {
      session.setPending(null);
      persist();
      // Render compare as it was kept goes with the cells (2.98.0).
      compareKeep.armed = true;
      compareKeep.keeper.clear(compareKeepSlots()).catch(() => {});
      statusEl.textContent = `Discarded ${n} saved cell${n === 1 ? '' : 's'}`;
      statusEl.className = 'status';
    },
  });
}

/** No saved session: the cells open on this server, shared by everyone using it. */
async function offerServerCells() {
  let summaries;
  try {
    summaries = await api.loaded();
  } catch (error) {
    fail(error);
    return;
  }
  if (!summaries.length) return;
  const n = summaries.length;
  const { shown, full } = cellList(summaries);
  offerCells({
    text: `No saved session in this browser. ${n} cell${n === 1 ? ' is' : 's are'} open on this `
      + `server, shared by everyone using it: ${shown}.`,
    full,
    yes: 'Show them',
    no: 'Start empty',
    // Through the same loader as a typed list: each cell takes its attached
    // render or the one its annotations can show, and the load strip tracks
    // them with a Stop.
    onYes: async () => {
      await loadCells(summaries.map(({ source, id }) => ({ source, id })));
      pushHistoryNow();
    },
  });
}

/**
 * Put the researcher back where they were.
 *
 * The server keeps nothing per user and forgets its loaded neurons on restart,
 * so every neuron is re-requested here.  That is close to free after a
 * redeploy: the annotations are still in the on-disk OData cache, so a load
 * that took ~14s from Viking takes ~0.1s now.
 */
/**
 * Put a saved session back: its cells, their looks, the view.  `workspace`: a file
 * opened (Files → Open…); `automatic`: the reload the page asked for itself (a new
 * version, a reset in Settings).  Otherwise it is a person's Restore, which Settings →
 * Rendering can make build each cell with default renders, quick to build (2.86.0):
 * `restoreRenderChoice` decides, and the session is saved with what was built.
 */
async function restoreSession(saved, { workspace = false, automatic = false } = {}) {
  restoring = true;
  const failures = [];
  const renders = restoreRenderChoice(restoreMode(), { workspace, automatic });
  const base = renders === 'saved' ? null : normalizeRender(startupRender() ?? DEFAULT_RENDER);
  let changed = 0;   // cells restored with other render settings than the session saved
  try {
    // A workspace's Flip Z is the sender's, not a choice made in this browser.
    applySessionShell(saved, { seed: !workspace });
    // The saved view was saved in the scene as it was then: when the volume's
    // Flip Z (settled just above) mirrors it now, the view moves with it.
    const savedCamera = cameraUnderFlip(saved.camera, saved.ui?.display?.flip_z, renderer.flipZ);
    // The saved view goes up before the cells, so they come in where they will
    // be seen and a drag turns the view while they do.  A fresh page's camera
    // sits on its own target at the origin, where a turn has nothing to turn
    // about: in Orthographic view, which draws on both sides of the camera's
    // plane, the cells showed from there and zoomed and panned, but would not
    // rotate until the last one was in (2026-10-20).  With no saved view, the
    // first thing to land frames it, as a first load's does.
    const placed = renderer.restoreCamera(savedCamera) ? renderer.cameraState() : null;
    const framing = placed || display?.holdLimits ? null : { done: false };

    // Side by side, as loadMany does: a restore of thirty cells is thirty
    // Viking round trips (or cache reads) and thirty mesh jobs.  The list is
    // put back in the saved order afterwards, whatever order they finished.
    // Cells this restore added to the list, until each is drawn: what Stop drops.
    const started = new Set();
    loadsUnderway.add(started);
    const strip = loadStrip().begin(saved.neurons.length, {
      verb: 'Restoring', onStop: () => stopLoad(started),
      waiting: saved.neurons.map((n) => ({ id: n.id, key: keyOf(n.source, n.id) })),
    });
    await inParallel(saved.neurons, LOAD_CONCURRENCY, async (entry) => {
      const key = keyOf(entry.source, entry.id);
      const cell = strip.cell(entry.id, key);
      const listed = state.neurons.has(key);
      let ok = false;
      let dropped = false;
      try {
        const detail = await api.load({
          id: entry.id,
          source: entry.source,
          include_synapses: true,
          section_corrections: savedCorrection(entry.corrections),
          live_registration: entry.registration,
          check_fresh: false,
          manual_moves: movesBody(entry.manualMoves),
        }, readingFrom(entry.source, cell, strip));
        if (strip.stopped) {
          dropped = true;
          if (!listed) api.unload(entry.source, entry.id).catch(() => {});
          return;
        }
        cell.name(detail.summary?.label);
        // A session saved before the annotation-aware seeding can carry a
        // disc-only technique for a cell partly or wholly traced as closed
        // curves -- the stored voxel-on-c1 state that re-broke on every
        // restore. Re-seed exactly those; a stored Hybrid or Closed-curve
        // choice (possibly hand-tuned) is the user's and is kept, and so is a
        // disc technique saved on a cell that was traced then (2.77.0).
        // A technique the app no longer offers (2.57.0) loads as the one it is read as.
        // A cell drawn with other settings than it asked for keeps them while its
        // annotations are the ones they drew (2.59.0).
        // With default renders (Settings → Rendering) nothing of the saved settings is
        // kept, not even a fallback: the cell starts as a new load of it would ('start'),
        // or from the defaults even when it has a render of its own ('defaults').
        const kept = renders === 'saved' ? savedFallback(entry, detail.summary) : { render: null, fallback: null };
        const retired = kept.render ? retiredNote(kept.render) : '';
        if (retired) statusEl.textContent = `c${entry.id}: ${retired}`;
        let render = kept.render && keptHybrid(normalizeRender(kept.render), detail.summary);
        if (renders !== 'saved') {
          // A Remembered render may be on its way from the server (personalsync.js).
          if (renders === 'start') await serverCopy.ready();
          render = (renders === 'start' ? startingRender(detail, base)
            : renderForAnnotations(detail.summary, base)).render;
          if (!entry.render || effectiveSignature(normalizeRender(entry.render)) !== effectiveSignature(render)) {
            changed += 1;
          }
        }
        const method = (render && render.method) || 'cylinder';
        if (renders === 'saved' && seedsSavedRender(entry, method)) {
          const seeded = renderForAnnotations(detail.summary, render);
          if (seeded.note) {
            render = seeded.render;
            statusEl.textContent = `c${entry.id}: ${seeded.note}`;
          }
        }
        // Before materials were per cell the Display panel held one name for
        // everything; a cell restored without its own inherits that one.
        const legacy = display?.legacyMaterial;
        const entryDisplay = entry.display && !entry.display.material && legacy
          ? { ...entry.display, material: resolveMaterialName(legacy) }
          : entry.display;
        const record = upsertNeuron(detail, {
          render, display: entryDisplay,
        });
        // Not when the settings were read another way just above.
        if (kept.fallback && render
            && effectiveSignature(render) === effectiveSignature(normalizeRender(kept.render))) {
          record.fallback = kept.fallback;
        }
        record.corrections = savedCorrection(entry.corrections);
        record.correctionMode = entry.correctionMode;
        record.registration = entry.registration;
        record.manualMoves = entry.manualMoves ?? null;
        record.color = entry.color ?? record.color;
        record.visible = entry.visible !== false;
        record.opacity = entry.opacity ?? record.opacity;
        if (!listed) started.add(key);
        await addToScene(record, { frame: false, progress: cell, framing, load: started });
        if (strip.stopped && !state.neurons.has(key)) {
          dropped = true;
          return;
        }
        ok = true;
      } catch (error) {
        if (strip.stopped) {
          dropped = true;
        } else {
          // One unavailable neuron must not cost the whole session.
          console.warn(`could not restore c${entry.id}:`, error);
          failures.push(entry.id);
        }
      } finally {
        started.delete(key);
        cell.done(ok, { stopped: dropped });
      }
    }, { stopped: () => strip.stopped });
    strip.end();
    loadsUnderway.delete(started);
    checkFreshness(saved.neurons.map((n) => state.neurons.get(keyOf(n.source, n.id))));
    const ordered = saved.neurons
      .map((n) => keyOf(n.source, n.id)).filter((k) => state.neurons.has(k));
    const entries = ordered.map((k) => [k, state.neurons.get(k)]);
    for (const [k] of entries) state.neurons.delete(k);
    for (const [k, r] of entries) state.neurons.set(k, r);

    if (saved.selected && state.neurons.has(saved.selected)) {
      state.selected = saved.selected;
    }
    const record = selectedRecord();
    if (record) {
      writeControls(record.render);
      focusSeen = state.selected;     // the panel has this cell's settings: a tick keeps them
    }

    // Again after the meshes, which can now say whether the saved view sees
    // them; falls back to framing the scene when there is no usable camera.
    // Not over a view the person moved while the cells came in.
    if (viewUntouched(placed ?? framing?.camera)) {
      if (!renderer.restoreCamera(savedCamera)) renderer.resetView();
    }
    // A saved view near the cells can still look at none of them (one saved
    // while its only cell had failed to build): framed, unless Held.
    if (!display?.holdLimits && renderer.seesAnything() === false) renderer.resetView();
    // The 2D box was set from the saved view when the restore began; the
    // camera is decided now, so the box can be judged against it.
    display?.syncTwoD();
    // Render compare as it was, from this browser (2.98.0): not for a workspace opened.
    if (!workspace) await restoreKeptCompare(saved);
    if (saved.view && saved.view !== 'render') activateView(saved.view);
    // A session or workspace saved in GraphApp (2.28.0 to 2.154.0, which took it out) with a
    // cell isolated there: the cells shown as they were before isolating, as leaving it did.
    const isolation = saved.ui?.graph?.saved;
    if (Array.isArray(isolation)) {
      for (const [key, shown] of isolation) if (state.neurons.has(key)) setVisible(key, !!shown);
    }

    renderNeuronList();
    populateTableSelect();
    updateScopeNote();

    const when = saved.saved_at ? new Date(saved.saved_at).toLocaleString() : 'earlier';
    statusEl.textContent = strip.stopped
      ? `Stopped: restored ${ordered.length} of ${saved.neurons.length} neurons from ${when}`
      : failures.length
        ? `Restored ${saved.neurons.length - failures.length} of ${saved.neurons.length}`
          + ` neurons from ${when} (c${failures.join(', c')} unavailable)`
        : `Restored ${saved.neurons.length} neuron(s) from ${when}`;
    if (renders !== 'saved' && changed) {
      statusEl.textContent += `; ${changed} with default renders (Settings → Rendering)`;
    }
    statusEl.className = failures.length && !strip.stopped ? 'status error' : 'status';
  } finally {
    restoring = false;
  }
  // Over the view, the list folds to its rail once the cells are back: they are what to see.
  cellsPanel?.restored(state.neurons.size);
  persist();
}

// -- redeploy detection ----------------------------------------------------
// Polled rather than pushed: an SSE stream would hold the single uvicorn
// worker open per tab, and a mesh build already blocks that worker for
// seconds at a time.
const BUILD_POLL_MS = 20000;
let knownBuild = null;
// The page reloaded itself for the server's build and still came back old (reloadIfStale).
let staleAfterReload = false;

/**
 * A page the browser showed from its own copy (a tab it restored, Back) runs
 * that copy's code, and the watch below compares the server's answers only with
 * each other, so a page that STARTED old never offered a reload: a restored tab
 * had no GraphApp the day after 2.28.0 (2026-10-22).  Such a page asks the
 * server which build it serves and reloads itself once when it is another
 * (settings.staleStart); if the reload comes back old too, the banner says so.
 * A page the server just sent asks nothing.  True while it is reloading.
 */
async function reloadIfStale() {
  if (!fromBrowserCache(performance.getEntriesByType?.('navigation')?.[0])) return false;
  let server;
  try {
    server = await api.build();
  } catch {
    return false;     // the watch takes over once the server answers
  }
  let tried = null;
  try { tried = sessionStorage.getItem(STALE_RELOAD_KEY); } catch { /* blocked */ }
  const what = staleStart({ page: pageAssets(import.meta.url), server, fromCache: true, tried });
  if (what === 'reload') {
    try {
      sessionStorage.setItem(STALE_RELOAD_KEY, server.assets);
    } catch {
      // Nowhere to note the reload, so nothing would stop a second: say it instead.
      staleAfterReload = true;
      return false;
    }
    window.location.reload();
    return true;
  }
  staleAfterReload = what === 'banner';
  return false;
}

async function watchForRedeploy() {
  // A first answer that fails (the server mid-restart, a dropped link) must not
  // leave this tab unwatched for good: the poll starts anyway, and the first
  // answer it gets is the one later ones are compared with (checkBuild).
  try {
    knownBuild = await api.build();
    updateMethodControls();
    const page = pageAssets(import.meta.url);
    if (staleAfterReload && page && page !== knownBuild.assets) {
      $('update-text').textContent = `This page is an older version (${page}) than the server's `
        + `(${knownBuild.assets}), and reloading did not replace it. Reload; if it stays, clear cached `
        + 'files in Settings.';
      $('update-banner').hidden = false;
    }
  } catch (error) {
    console.warn('build check unavailable:', error);
  }
  setInterval(checkBuild, BUILD_POLL_MS);
  // A background tab's timers are throttled to once a minute, and a tab the
  // browser has put to sleep runs none at all; check the moment it is
  // looked at again, so the banner is there when the user is.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkBuild();
  });
  window.addEventListener('focus', () => checkBuild());
}

async function checkBuild() {
  let current;
  try {
    current = await api.build();
  } catch {
    // A redeploy restarts the service, so a failed poll during one is normal.
    return;
  }
  if (!knownBuild) {
    // The start-up check failed: this is the first answer, so there is nothing yet to differ from.
    knownBuild = current;
    updateMethodControls();     // whether MeshLab is on this server is part of it
    return;
  }
  const codeChanged = current.version !== knownBuild.version
    || current.assets !== knownBuild.assets;
  const restarted = current.instance !== knownBuild.instance;
  if (!codeChanged && !restarted) return;

  // Save before announcing: the user may hit Reload immediately.  Any reload
  // of this tab from now on restores without asking, as the banner says.
  session.saveNow(state, renderer, uiFlags());
  session.restoreNextLoad();
  knownBuild = current;
  // The surfaces kept for Undo are keyed on the cell, its copy and stamp, not on the server's
  // geometry version: after a redeploy (or a restart) a cell loaded again must be asked for.
  // So are its outlines, annotations and skeleton, which the new code may make otherwise.
  meshCache.clear();
  keptExtras.clear();
  $('update-text').textContent = codeChanged
    ? `A new version (${current.version}) has been deployed. Your session will be restored.`
    : 'The server restarted. Its cells are loaded again as the page asks for them; reload if anything '
      + 'looks out of step (your session will be restored).';
  $('update-banner').hidden = false;
}

function bindEvents() {
  $('volume').addEventListener('change', (e) => switchVolume(e.target.value));
  // Flip Z set by hand is kept for the volume the Volume menu names.
  $('opt-flipz').addEventListener('change', (e) => rememberVolumeDisplay(state.source, { flip_z: e.target.checked }));

  $('load-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await loadFromSpec($('neuron-id').value);
  });

  $('search-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const label = $('search-label').value.trim();
    // Nothing typed: every label in the volume (2.118.0).
    if (!label) { await listLabels(); return; }
    await runFind(label);
  });
  // Emptying the box closes the results: by hand, with the box's own clear
  // button (Chrome, Safari), or with Esc in it; so does the ✕ above the table.
  $('search-label').addEventListener('input', (e) => {
    if (!e.target.value.trim()) clearFind();
  });
  $('search-label').addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    if (!e.target.value && $('search-found').hidden && $('search-none').hidden && $('label-found').hidden) return;
    // Esc here belongs to Find, not to the 3D view's selection or pivot.
    e.preventDefault();
    e.stopPropagation();
    closeFind();
  });
  $('search-clear').addEventListener('click', () => {
    closeFind();
    $('search-label').focus();
  });
  $('label-clear').addEventListener('click', () => {
    closeFind();
    $('search-label').focus();
  });
  $('label-reread').addEventListener('click', () => listLabels({ full: true }));
  $('label-csv').addEventListener('click', downloadLabelsCsv);
  for (const th of $('label-results').querySelectorAll('th[data-key]')) {
    th.addEventListener('click', () => {
      labelView.sort = nextSort(labelView.sort, th.dataset.key);
      drawLabelRows();
    });
  }
  $('search-label-filter').addEventListener('change', (e) => {
    searchView.label = e.target.value === '' ? null : e.target.value;
    drawSearchRows();
  });
  for (const th of $('search-results').querySelectorAll('th[data-key]')) {
    th.addEventListener('click', () => {
      searchView.sort = nextSort(searchView.sort, th.dataset.key);
      drawSearchRows();
    });
  }
  $('search-pick-all').addEventListener('change', (e) => {
    for (const r of withLabel(searchResults, searchView.label)) {
      if (e.target.checked) searchView.picked.add(r.id); else searchView.picked.delete(r.id);
    }
    drawSearchRows();
  });
  $('search-csv').addEventListener('click', downloadSearchCsv);
  $('search-add-all').addEventListener('click', () =>
    addSearchResults(shownMatches()));
  $('search-add-selected').addEventListener('click', () =>
    addSearchResults(pickedSearchRows()));
  $('refresh-all').addEventListener('click', refreshAllCells);
  $('check-viking').addEventListener('click', () => { checkViking().catch(fail); });
  checkVikingTitle();
  // The minute check, and at once when the tab is shown again after a minute or more.
  scheduleVikingPoll();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') pollViking().catch((error) => console.warn('minute check skipped:', error));
  });

  $('import-file').addEventListener('change', async (e) => {
    const [file] = e.target.files;
    if (!file) return;
    try {
      // Three kinds of file arrive here: a neuron export (annotation data),
      // a workspace document, and a plain-text structure list in the Viking
      // ExportPortal's format (IDs, ranges, and labels). A workspace is
      // opened as one -- cells, settings and, when captured, the viewport --
      // instead of erroring at the server.
      const body = await file.text();
      const { kind, doc } = importKind(body);
      if (kind === 'workspace') {
        await openWorkspace(doc, file.name);
      } else if (kind === 'structures') {
        // Not a JSON object: a structure list, in the same grammar the ID box
        // understands, loaded against the currently selected volume.  A list
        // of the one ID, `1178`, is JSON too -- a number -- and is this.
        await loadFromSpec(body);
      } else {
        const detail = await api.importFile(file);
        const record = upsertNeuron(detail, { render: readControls() });
        switchVolume(record.source);
        await addToScene(record);
      }
    } catch (error) { fail(error); }
    e.target.value = '';
  });

  // Editing any render control (all 26 of them, through the form's one delegated
  // listener) re-states what Apply would affect, but never rebuilds on its own.
  fillTechniques();

  $('rp-technique').addEventListener('change', () => applyPanelTechnique());
  $('rp-outlines').addEventListener('click', (event) => {
    const button = event.target.closest('[data-outlines]');
    if (button) pickOutlineWay(button.dataset.outlines);
  });
  $('rp-remember').addEventListener('click', () => rememberRenders(selectedRecords()));
  $('rp-reset').addEventListener('click', () => resetRenders(selectedRecords()));
  $('rp-accurate').addEventListener('click', () => setMostAccurate());
  fillSpeedTiers();
  // Each kind of cell's speeds as a site admin set them (2.97.0): asked once, not waited for.
  loadSpeedTable();
  // The button's own window asks before a heavy build: the panel may be in a window of its own.
  // Apply changes to… this cell, all cells, selected cells, visible cells (2.192.0).
  for (const [kind, button] of Object.entries(APPLY_BUTTONS)) {
    $(button).addEventListener('click',
      (event) => applyRenderTo(applyGroups()[kind], { askIn: event.currentTarget }));
  }
  $('defaults-selected').addEventListener('click',
    () => applyDefaultsTo(selectedRecords()));
  $('defaults-all').addEventListener('click',
    () => applyDefaultsTo([...state.neurons.values()]));
  $('save-tech-defaults').addEventListener('click', saveTechniqueDefaults);
  $('forget-tech-defaults').addEventListener('click', forgetTechniqueDefaults);
  $('set-startup-render').addEventListener('click', setStartupRender);
  $('clear-startup-render').addEventListener('click', clearStartupRender);
  $('attach-render').addEventListener('click', () => attachRenderTo(selectedRecords()));
  $('detach-render').addEventListener('click', () => detachRenderFrom(selectedRecords()));
  // The More menu: opens on its button, closes after any choice or on a click
  // anywhere else, so it behaves like a native dropdown -- in whichever window
  // the render options are (renderdock.js).
  const defaultsMenu = $('defaults-menu');
  const menuButton = $('defaults-menu-btn');
  const outside = (e) => {
    if (!defaultsMenu.contains(e.target) && !menuButton.contains(e.target)) setMenuOpen(false);
  };
  let menuDoc = null;
  const setMenuOpen = (open) => {
    menuDoc?.removeEventListener('pointerdown', outside, true);
    menuDoc = null;
    defaultsMenu.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
    if (!open) return;
    // Above the button, inside the window. Fixed positioning, because the panel
    // scrolls and would clip a popup inside it.
    const view = defaultsMenu.ownerDocument.defaultView;
    const anchor = menuButton.getBoundingClientRect();
    const width = defaultsMenu.getBoundingClientRect().width;
    defaultsMenu.style.right = '';
    defaultsMenu.style.left = `${Math.max(4, Math.min(anchor.left, view.innerWidth - width - 4))}px`;
    defaultsMenu.style.bottom = `${view.innerHeight - anchor.top + 4}px`;
    menuDoc = defaultsMenu.ownerDocument;
    menuDoc.addEventListener('pointerdown', outside, true);
  };
  menuButton.addEventListener('click', (e) => {
    e.stopPropagation();
    setMenuOpen(defaultsMenu.hidden);
  });
  defaultsMenu.addEventListener('click', (e) => {
    if (e.target.closest('button')) setMenuOpen(false);
  });
  $('render-notice-dismiss').addEventListener('click', () => {
    clearTimeout(noticeTimer);
    $('render-notice').hidden = true;
  });
  $('render-error-dismiss').addEventListener('click', () => {
    $('render-error').hidden = true;
  });

  // Rebuild re-fetches every neuron under its own settings -- it discards the
  // client mesh cache rather than unifying styles.
  $('rebuild').addEventListener('click', async () => {
    meshCache.clear();
    for (const record of state.neurons.values()) {
      renderer.removeAll(record.key);
      await addToScene(record, { frame: false });
    }
  });

  // The button turns into Stop all the moment Compare starts, so the second
  // click of a double click (or a held Enter) would land on it and stop what
  // it just started: clicks this soon after a Compare are ignored.
  let compareStartedAt = 0;
  $('compare-build').addEventListener('click', async () => {
    // While any pane has work queued or running the button reads Stop all.
    if (compare.running) {
      if (Date.now() - compareStartedAt > COMPARE_DOUBLE_CLICK_MS) compare.stopAll();
      return;
    }
    const record = state.neurons.get($('compare-cell').value);
    if (!record) {
      setCompareStatus(COMPARE_NO_CELL);
      return;
    }
    compareStartedAt = Date.now();
    await compare.build(record);
  });
  compare.onRunningChange = (running) => {
    const button = $('compare-build');
    button.textContent = running ? 'Stop all' : 'Compare';
    button.classList.toggle('is-stop', running);
  };
  $('compare-panes').addEventListener('change', (e) => {
    const before = compare.panes.length;
    compare.setPaneCount(Number(e.target.value));
    const message = paneCountMessage(before, compare.panes.length);
    if (message) setCompareStatus(message);
  });
  // Switching cells makes every pane's content — the Difference numbers
  // especially — describe the wrong cell until the next build. Say so.
  $('compare-cell').addEventListener('change', () => {
    compare.markStale($('compare-cell').value);
    setCompareStatus('Cell changed — press Compare to rebuild every pane.');
  });
  $('compare-sync').addEventListener('change', (e) => {
    compare.setSync(e.target.checked);
  });
  // A saved Render compare (2.84.0): everything the tab holds, and Open… to read it back; on the
  // server since 2.98.0, in the same windows as a workspace (a file on this computer is a
  // button inside them).
  $('compare-save').addEventListener('click', () => showSaveDialog('compare'));
  $('compare-open').addEventListener('click', () => showOpenDialog('compare'));
  $('compare-open-file').addEventListener('change', singleFlight(async (e) => {
    const [file] = e.target.files;
    e.target.value = '';
    if (file) await openCompareFile(file);
  }));
  // The report: a PDF of what the panes hold (reportdialog.js), made on the server.
  const reportDialog = new ReportDialog($('compare-report-dialog'), {
    compare,
    onStatus: (text, kind) => setCompareStatus(text, kind),
    volumeName,
  });
  $('compare-report').addEventListener('click', () => reportDialog.open());
  // A Difference of two layers (2.173.0) adds a pane: the Panes dropdown follows.
  compare.onPaneCount = (count) => { $('compare-panes').value = String(count); };
  // The same rendering under several registrations (registrationdialog.js): set up, then Compare.
  const registrationDialog = new RegistrationDialog($('compare-registrations-dialog'), {
    compare,
    onSetUp: () => { $('compare-panes').value = String(compare.panes.length); },
    onCompare: () => { if (!compare.running) $('compare-build').click(); },
  });
  $('compare-registrations').addEventListener('click', () => registrationDialog.open());

  $('show-axes').addEventListener('change', (e) => {
    renderer.setAxesVisible(e.target.checked);
    persist();
  });
  $('show-viewcube').addEventListener('change', (e) => {
    showViewCube(e.target.checked);
    persist();
  });
  // The page's alone, like the pivot itself: not in the session.  Ticked, a click on
  // the view says where; unticked, turns are about the middle of the picture again.
  $('pivot-toggle').addEventListener('change', (e) => {
    if (e.target.checked) renderer.armPivot(true);
    else renderer.clearPivot('off');
  });
  // Mark damaged sections: the page's alone (not in the session), so off at every load,
  // even where a browser would put a ticked box back after a reload.
  $('ctx-damaged').checked = false;
  $('ctx-damaged').addEventListener('change', (e) => setDamaged(e.target.checked));
  $('pivot-chip').addEventListener('click', () => {
    hideHelp();
    renderer.clearPivot('off');
  });
  $('ortho').addEventListener('change', (e) => {
    renderer.setOrthographic(e.target.checked);
    persist();
  });
  for (const button of document.querySelectorAll('[data-viewpoint]')) {
    button.addEventListener('click', () => lookAt(button.dataset.viewpoint));
  }

  $('reset-view').addEventListener('click', resetViewNow);

  $('undo-btn').addEventListener('click', () => undoHistory());
  $('redo-btn').addEventListener('click', () => redoHistory());
  window.addEventListener('keydown', (e) => {
    if (!(e.metaKey || e.ctrlKey)) return;
    // Never steal the shortcut from a field the user is typing in -- but a
    // checkbox, a slider or a dropdown that has the focus edits no text, and
    // is where the focus is left after the control just used.
    if (isTypingTarget(document.activeElement)) return;
    // A held key repeats: one step per press, not a pile-up of half-applied ones.
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); undoHistory(); }
    else if ((key === 'z' && e.shiftKey) || key === 'y') {
      e.preventDefault();
      redoHistory();
    }
  });

  $('select-all').addEventListener('click', () => { selectAll(); renderNeuronList(); });
  $('select-none').addEventListener('click', () => { clearSelection(); renderNeuronList(); });
  $('clear-all').addEventListener('click', clearAllCells);
  initSidebarResizer();
  initPickReadout();
  bindOverlayWindows();
  initCellList();
  initSidePanels();
  initCellPick();
  initFullscreen();
  initToolRows();
  bindFoldingPanels();
  installColorPicker({ palette: PALETTE });
  installSelectPicker();

  // The camera is not part of the state store, so save it when a gesture ends
  // rather than on every damped frame.  The session only, not persist(): the
  // gesture's undo step was taken as it ended (above), and persist's second one,
  // 350 ms on, caught the next drag halfway when it began that soon after (a
  // view cube turn and then a drag on the cube, 2026-10-20).
  renderer.controls.addEventListener('end', () => {
    if (!restoring) session.save(state, renderer, uiFlags());
  });

  window.addEventListener('beforeunload', () => session.saveNow(state, renderer, uiFlags()));

  tabStrip = new TabStrip(document.querySelector('.tabs'));
  tierReady = true;
  window.addEventListener('resize', () => showTier());
  for (const tab of document.querySelectorAll('.tab')) {
    tab.addEventListener('click', async (event) => {
      // A tab clicked with the pointer does not keep the focus: the browser drew its own
      // ring round it later, at a key press or a return from another window, and only
      // then (2026-10-22).  Enter or Space (detail 0) keeps it, for the keyboard ring.
      if (event.detail > 0) tab.blur();
      activateView(tab.dataset.view);
    });
  }

  $('net-refresh').addEventListener('click', buildNetwork);
  $('net-source').addEventListener('change', buildNetwork);
  $('net-layout').addEventListener('change', (e) => network.relayout(e.target.value));
  // Weight and naming are drawn from the kept answer: no second request.
  $('net-minweight').addEventListener('change', drawNetwork);
  $('net-labels').addEventListener('change', drawNetwork);

  $('strata-refresh').addEventListener('click', () => drawStratification());
  bindStrataPanels();
  bindStrataExports();
  $('table-neuron').addEventListener('change', drawTable);
  $('table-cellonly').addEventListener('change', drawTable);
  $('table-filter').addEventListener('input', filterTable);
  bindUpdateBanner();
  bindAnnotationMenu();
  bindHelp();
  bindDialogForms();
  bindSaveDialogs();
}

/**
 * Enter in a dialog presses its primary button.  The dialogs are
 * `<form method="dialog">`, and the only submit button in each used to be
 * Cancel (the primary action is a plain button so it can check its input
 * first), so Enter in the Save name, New folder or number fields submitted
 * the form through its default button and closed the dialog as Cancel.  Cancel
 * is a plain button now, and Enter is handled here: a text box that has a
 * button of its own beside it (`data-enter`: New folder -> Create) presses that.
 */
function bindDialogForms() {
  const primaries = {
    'save-dialog': 'save-confirm', 'open-dialog': 'open-confirm',
    'strata-pdf-dialog': 'strata-pdf-create',
  };
  for (const [dialogId, primaryId] of Object.entries(primaries)) {
    const dialog = $(dialogId);
    const form = dialog.querySelector('form');
    // No submit is ever the answer: nothing in a form here is submitted.
    form.addEventListener('submit', (event) => event.preventDefault());
    for (const cancel of dialog.querySelectorAll('[data-dialog-cancel]')) {
      cancel.addEventListener('click', () => dialog.close('cancel'));
    }
    form.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing || event.defaultPrevented) return;
      const target = event.target;
      // Enter on a button presses that button; in a select it opens the list.
      if (!(target instanceof HTMLInputElement) || ['checkbox', 'radio', 'button'].includes(target.type)) return;
      event.preventDefault();
      // A held key repeats: one press of Enter is one press of the button.
      if (event.repeat) return;
      const button = $(target.dataset.enter || primaryId);
      if (button && !button.disabled) button.click();
    });
  }
}

// -- annotations context menu ----------------------------------------------
let contextRow = null;

function bindAnnotationMenu() {
  const menu = $('context-menu');
  const table = $('node-table');

  table.addEventListener('contextmenu', (event) => {
    const tr = event.target.closest('tbody tr');
    if (!tr || !tr.dataset.xyz) return;
    event.preventDefault();
    contextRow?.classList.remove('ctx-target');
    contextRow = tr;
    tr.classList.add('ctx-target');
    // Placed after unhiding so the measured size is real, and nudged back
    // inside the viewport when opened near an edge.
    menu.hidden = false;
    const { offsetWidth: w, offsetHeight: h } = menu;
    menu.style.left = `${Math.min(event.clientX, window.innerWidth - w - 8)}px`;
    menu.style.top = `${Math.min(event.clientY, window.innerHeight - h - 8)}px`;
  });

  const close = () => {
    menu.hidden = true;
    contextRow?.classList.remove('ctx-target');
    contextRow = null;
  };
  document.addEventListener('click', (event) => {
    if (!menu.hidden && !menu.contains(event.target)) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  window.addEventListener('resize', close);
  table.addEventListener('scroll', close, true);

  $('ctx-show-location').addEventListener('click', async () => {
    const tr = contextRow;
    close();
    if (tr) await showAnnotationOnRender(tr);
  });
}

/**
 * Jump to the 3D view and fly the camera to one annotation.
 *
 * The cell has to be visible and meshed for the flight to land on anything, so
 * both are ensured first -- silently flying to a hidden neuron would look like
 * the feature had done nothing.
 */
async function showAnnotationOnRender(tr) {
  const point = tr.dataset.xyz.split(',').map(Number);
  const key = tr.dataset.neuronKey;
  const record = key ? state.neurons.get(key) : null;
  if (!point.every(Number.isFinite)) return;

  activateView('render');

  if (record && !record.visible) setVisible(record.key, true);
  if (record && !renderer.meshes.has(record.key)) await addToScene(record, { frame: false });

  const radius = Number(tr.dataset.radius) || 0.5;
  statusEl.textContent = `Flying to annotation ${tr.dataset.annotationId}…`;
  statusEl.className = 'status';
  // Close enough to read the annotation, far enough to keep its neighborhood
  // in frame; the radius sets the scale so a thick soma and a fine dendrite
  // both end up usefully framed.
  await renderer.flyTo(renderer.toWorld(point, record?.source || state.source),
    { duration: 1500, distance: Math.max(radius * 14, 3) });

  showPick({ point: { x: point[0], y: point[1], z: point[2] }, key, copied: false });
  statusEl.textContent = `Annotation ${tr.dataset.annotationId} — press m to reset the view`;
  persist();
}

/**
 * Show a pixel size in the Voxel box without touching the other controls: any
 * size, named in its list or not (a refitted 0.063 um, a saved 0.01).
 */
function setPixelSize(um) {
  renderForm.writeField('pixel_size_um', um);
}

/**
 * The render a cell's annotations can actually show, seeded from `base`.
 *
 * Discs plus traced outlines -- blood vessels, but any mixed cell -- get
 * the Hybrid method, the only one that shows every annotation (RC2 c1:
 * 15,834 curves + 5,922 discs spanning 661 x 731 x 1206 um; disc-only
 * pathways ground past every limit on it). Curve-only structures get the
 * closed-curve volume, which a disc pathway would render as nothing.
 * Vessels rasterize at 1 um (they thread the volume) and sweep their disc
 * half as adaptive tubes -- the voxel pathway's cluster fields over that
 * extent measured 11+ minutes where the tube sweep takes seconds; other
 * structures rasterize at 0.25 um and keep `base`'s pathway.
 *
 * Returns { render, note }; `note` is '' when the base render already fits.
 */
function renderForAnnotations(summary, base) {
  const s = summary || {};
  const curves = s.n_curve_annotations || 0;
  const discs = s.n_disc_annotations || 0;
  if (!curves) return { render: base, note: '' };
  const rasterUm = curvePixelFor(s);
  if (discs > 0) {
    return {
      render: normalizeRender({
        ...base, method: 'hybrid', pixel_size_um: rasterUm, pathway: hybridPathwayFor(s),
      }),
      note: `mixed annotations (${discs.toLocaleString()} discs, `
        + `${curves.toLocaleString()} outlines) — using the Hybrid technique`,
    };
  }
  return {
    render: normalizeRender({
      ...base, method: 'closedcurve', pathway: 'original', pixel_size_um: rasterUm,
    }),
    note: 'traced as closed curves — rendering as a closed-curve volume',
  };
}

// How many cells load side by side. Each is a Viking round trip (seconds,
// uncached) followed by a mesh job the server queues on its own workers, so
// the client only needs enough in flight to keep both busy.
const LOAD_CONCURRENCY = 6;

/**
 * Run `fn` over `items`, at most `limit` at a time, in order of start.  Once
 * `stopped()` is true no further item starts; those running finish.
 */
async function inParallel(items, limit, fn, { stopped = null } = {}) {
  const queue = [...items.entries()];
  const workers = Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length && !stopped?.()) {
      const [index, item] = queue.shift();
      await fn(item, index);
    }
  });
  await Promise.all(workers);
}

let loadProgress = null;
/** The render queue over the viewport, made on first use. */
function loadStrip() {
  loadProgress ??= new LoadProgress($('load-progress'), {
    onStopAll: () => stopEverything(), onActive: () => showStopButtons(),
  });
  return loadProgress;
}

/**
 * Stop (2.169.0): the render queue's and the render options' Stop.  Every build and
 * measurement this tab has under way ends, each load and batch starts no further cell, and
 * the server is told to let go of everything this tab holds, so the builds end there too
 * (each in about a second, at its next step; one another tab or person still waits on goes
 * on for them).  Until then the queue's Stop stopped the loads only, and a rebuild after a
 * settings change, Apply to all or an error map had no Stop at all.  A cell whose new
 * surface was building keeps its settings and no surface, as its line says.
 */
let stopping = false;
function stopEverything() {
  if (stopping) return;
  stopping = true;
  try {
    stopEpoch += 1;
    const pending = [...cellBuilds.byKey.keys()];
    const ended = cellBuilds.stopAll();
    loadProgress?.stop();
    renderNeuronListWhenIdle();
    const unbuilt = pending.map((key) => state.neurons.get(key))
      .filter((r) => r && !renderer.meshes.has(r.key) && !r.surfaceDeferred);
    const note = unbuilt.length
      ? `; ${describeCells(unbuilt)}: settings kept, no surface built (apply them again to build it)`
      : '';
    statusEl.textContent = `Stopped ${ended || 'every'} build${ended === 1 ? '' : 's'}${note}`;
    statusEl.className = 'status';
    api.releasePage(PAGE_ID).then((n) => {
      if (n) console.info(`the server let go of ${n} build(s) of this tab`);
    });
    holdStatusLine();
  } finally {
    stopping = false;
    showStopButtons();
  }
}

/** The render options' Stop shows whenever the queue's does: while anything builds or waits. */
function showStopButtons() {
  const busy = cellBuilds.count > 0 || !!loadProgress?.active;
  const button = $('rp-stop');
  if (button) button.hidden = !busy;
  loadProgress?.showStop(busy);
}

/** Load a set of structure IDs of the current volume (see loadCells). */
async function loadMany(ids) {
  const source = state.source;
  await loadCells(ids.map((id) => ({ source, id })));
}

/** `render` with Hybrid's pathway the cell's own: the one field, a vessel's discs as tubes. */
function keptHybrid(render, summary) {
  return render.method === 'hybrid' ? { ...render, pathway: hybridPathwayFor(summary) } : render;
}

/**
 * What a cell that is new to the list starts with: the render it has attached
 * on the server, else the panel's `base` seeded for what its annotations can
 * render (renderForAnnotations).  An attached render, and any setting applied
 * afterward, still win.  `note` says why when the start differs from `base`.
 */
function startingRender(detail, base) {
  // Remembered for the cell (the render options' Remember, 2.56.0), on the server under the
  // person's sign-in since 2.125.0; this browser's copy is read here (personalsync.js).
  let kept = null;
  try {
    kept = rememberedFor(window.localStorage, detail.summary.source, detail.summary.id, { raw: true });
  } catch { /* storage blocked: nothing kept */ }
  // A technique the app no longer offers (2.57.0) loads as the one it is read as, and says so.
  const retired = (render) => (retiredNote(render) ? ` (${retiredNote(render)})` : '');
  if (kept) {
    return {
      render: keptHybrid(normalizeRender(kept), detail.summary),
      note: `loaded with the render remembered for it${retired(kept)}`,
    };
  }
  if (detail.attached_render) {
    return {
      render: keptHybrid(normalizeRender(detail.attached_render), detail.summary),
      note: `loaded with its attached render${retired(detail.attached_render)}`,
    };
  }
  return renderForAnnotations(detail.summary, base);
}

/**
 * Load cells, `LOAD_CONCURRENCY` at a time, each `{ source, id }` in its own
 * volume: a typed list is all one volume, the cells open on the server (Show
 * them) can be several.  The server queues the meshes on its own workers, so
 * a handful in flight keeps both it and Viking busy without blocking other
 * users.  Failures are collected and reported at the end rather than stopping
 * the run -- one bad id in a pasted range should not cost the other nine.
 *
 * A cell that is already in the list keeps its render and display settings:
 * typing its ID again, or a range that includes it, must not throw away what
 * was tuned for it and rebuild its surface under the panel's settings.
 */
async function loadCells(entries) {
  const render = readControls();
  // A cell new to the list: opaque, its annotations on in a turn of its hue (2.103.0).
  const cellDisplay = firstLoadDisplay(displayTemplate());
  const failures = [];
  const total = entries.length;
  let loaded = 0;
  let done = 0;
  const first = state.neurons.size === 0;

  const progress = (note) => {
    if (total > 1) {
      statusEl.textContent = `Loading ${done} of ${total}${note ? ` — ${note}` : '…'}`;
      statusEl.className = 'status';
    } else if (note) {
      statusEl.textContent = note;
      statusEl.className = 'status';
    }
  };
  progress('');
  // Cells this load added to the list, until each is drawn: what Stop drops.
  const started = new Set();
  loadsUnderway.add(started);
  const strip = loadStrip().begin(total, {
    onStop: () => stopLoad(started), waiting: entries.map(({ source, id }) => ({ id, key: keyOf(source, id) })),
  });
  // The load's one early framing, on its first cloud of waiting points or its
  // first surface, whichever lands first: only for a load that will frame the
  // scene at its end anyway.
  const framing = first && !display?.holdLimits ? { done: false } : null;

  await inParallel(entries, LOAD_CONCURRENCY, async ({ source, id }) => {
    const key = keyOf(source, id);
    const cell = strip.cell(id, key);
    const listed = state.neurons.has(key);
    let ok = false;
    let dropped = false;
    try {
      // Synapses always come along with the cell; whether they are drawn is
      // the per-cell Show synapses toggle, which starts off on a fresh load.
      const detail = await api.load({ id, source, include_synapses: true, check_fresh: false },
        readingFrom(source, cell, strip));
      if (strip.stopped) {
        // Stopped while the annotations were on their way: never listed.
        dropped = true;
        if (!listed) api.unload(source, id).catch(() => {});
        return;
      }
      cell.name(detail.summary?.label);
      let settings = {};
      if (!listed) {
        // A Remembered render may be on its way from the server (personalsync.js).
        await serverCopy.ready();
        const start = startingRender(detail, render);
        settings = { render: start.render, display: cellDisplay };
        if (start.note) progress(`c${id}: ${start.note}`);
      }
      const record = upsertNeuron(detail, settings);
      if (!listed) started.add(key);
      await addToScene(record, { frame: false, progress: cell, framing, load: started });
      if (strip.stopped && !state.neurons.has(key)) {
        dropped = true;
        return;
      }
      loaded += 1;
      ok = true;
    } catch (error) {
      if (strip.stopped) {
        dropped = true;
      } else {
        failures.push({ source, id });
        console.warn(`could not load c${id}:`, error);
      }
    } finally {
      started.delete(key);
      done += 1;
      cell.done(ok, { stopped: dropped });
      progress('');
    }
  }, { stopped: () => strip.stopped });
  strip.end();
  loadsUnderway.delete(started);
  checkFreshness(entries.map(({ source, id }) => state.neurons.get(keyOf(source, id))));

  // Frame once at the end rather than after each, or a batch load walks the
  // camera around while it runs.  "Hold" in the Display panel means the user
  // has chosen a framing and does not want loading to move it; so has someone
  // who turned, panned or zoomed the view after the load's first framing.
  if (first && loaded && !display?.holdLimits && viewUntouched(framing?.camera)) renderer.resetView();
  // Not under a dropdown, slider or box someone is using in the cell panel
  // while the load ran: the events during the load waited for them, and so does this.
  renderNeuronListWhenIdle();
  persist();

  // Which cells, and in which volume when it is not just one.
  const unavailable = () => (new Set(failures.map((f) => f.source)).size === 1
    ? `c${failures.map((f) => f.id).join(', c')} unavailable in ${volumeName(failures[0].source)}`
    : `${describeCells(failures)} unavailable`);
  if (strip.stopped) {
    statusEl.textContent = `Stopped: loaded ${loaded} of ${total} cells`
      + (failures.length ? `; ${unavailable()}` : '');
    statusEl.className = 'status';
  } else if (!failures.length) {
    statusEl.textContent = loaded === 1
      ? `Loaded c${entries[0].id}` : `Loaded ${loaded} cells`;
    statusEl.className = 'status';
  } else {
    statusEl.textContent = `Loaded ${loaded} of ${total}; ${unavailable()}`;
    statusEl.className = 'status error';
  }
}

/**
 * Load whatever a structure specification names: IDs, ranges, and labels.
 *
 * The grammar is the Viking Data Export portal's, so the same strings work
 * typed here or posted as a .txt file (and the same files work in both
 * tools). Pure-numeric input parses locally; label terms go to the server,
 * which resolves them against the current volume's parent-structure labels
 * case-insensitively. Every term and every unreadable token is reported by
 * name -- input is never silently dropped.
 */
async function loadFromSpec(text) {
  const local = parseStructureSpec(text);
  if (!local.numericIds.length && !local.labels.length && !local.invalid.length) return;

  let ids = local.numericIds;
  let invalid = local.invalid;
  const notes = [];

  if (local.labels.length) {
    let resolved;
    try {
      resolved = await api.resolveStructures(state.source, text);
    } catch (error) { fail(error); return; }
    ids = resolved.ids;
    invalid = resolved.invalid;
    for (const l of resolved.labels) {
      if (l.error) notes.push(`"${l.term}": ${l.error}`);
      else if (!l.ids.length) notes.push(`"${l.term}" matched nothing`);
      else {
        const shown = l.samples.slice(0, 3).join(', ');
        notes.push(`"${l.term}" matched ${l.ids.length}${shown ? ` (${shown}${l.samples.length > 3 ? ', …' : ''})` : ''}`);
      }
    }
  }
  for (const bad of invalid) notes.push(`"${bad.text}": ${bad.reason}`);

  if (!ids.length) {
    statusEl.textContent = notes.length
      ? `Nothing to load — ${notes.join('; ')}` : 'Nothing to load';
    statusEl.className = 'status error';
    return;
  }
  await loadMany(ids);
  // loadMany wrote the outcome; the per-term report rides along after it.
  if (notes.length) statusEl.textContent += ` — ${notes.join('; ')}`;
}

// -- state -----------------------------------------------------------------
let analysesFor = null;   // analysesSignature() of what the Analyses tab shows
let analysesRun = 0;      // the latest renderAnalyses; an older one stands down
// Filled only for its cards in windows of their own while the tab was hidden (2.110.0): the
// tab makes them all again when it is shown.
let analysesPartial = false;
// The Analyses tab's cards by fold name, `{ node, fold }`, for its index (2.108.0).
const analysisCards = new Map();
let openCompareWhenMade = false;   // Compare groups was asked for before Loaded cells made it
let stopFollowing = null;          // ends followCard's hold on the card the index went to
let tableFor = null;      // tableSignature() of what the Annotations table shows
let tableRun = 0;

/**
 * What the Analyses tab is built from: the focused cell, and the data of every
 * loaded cell (its "Loaded cells" card measures them all).  It was the focused
 * cell alone, so loading a second cell, unloading one, or changing the
 * Registration of the open one left the cards of before.
 */
function analysesSignature() {
  const cells = [...state.neurons.values()].map((r) => `${r.key}@${dataKey(r)}`).join(',');
  return `${state.selected ?? ''}#${cells}`;
}

/** What the Annotations table is drawn from: the cell it names, its data and the filter on cells. */
function tableSignature() {
  const key = $('table-neuron').value || state.selected || '';
  const record = key ? state.neurons.get(key) : null;
  return `${key}|${record ? dataKey(record) : ''}|${$('table-cellonly').checked}`;
}

/**
 * Whether the Analyses cards are to be made again: for the tab while it is shown, or for a
 * card in a window of its own (2.110.0), which is on screen whatever tab is.
 */
function analysesWanted() {
  if (state.view === 'stats') return analysesPartial || analysesSignature() !== analysesFor;
  return !!panelWindows?.outIds('an-').length && analysesSignature() !== analysesFor;
}

/** Redraw what the open tab shows when what it was drawn from has changed. */
function refreshOpenView() {
  if (analysesWanted()) renderAnalyses();
  if (state.view === 'table' && tableSignature() !== tableFor) drawTable();
}

// The focused cell as of the last event.  The render panel is an editor (see
// readControls): taking another cell's settings discards its edits, which is
// right when the focus moves to that cell and wrong for a tick of a box, Select
// all or Select none, which leave the focus where it was.
let focusSeen = null;

function onStateChange(event) {
  if (event === 'neurons' || event === 'selection' || event === 'style') {
    drawCellRail();
    drawCellPick();
    // Apply changes to…: the counts follow a tick, an eye, the open cell, a load.
    updateApplyButtons();
  }
  const focusMoved = state.selected !== focusSeen;
  focusSeen = state.selected;
  if (event === 'neurons' || event === 'selection') {
    renderNeuronListWhenIdle();
    populateTableSelect();
    // The compare tab's cell picker must list every loaded cell even when a
    // cell loads while that tab is already open — it used to refresh only on
    // tab entry, so a fresh load was invisible until you left and came back.
    fillCompareCells();
    // The connectivity query and the network build both take the loaded
    // cells of one volume.
    if (event === 'neurons') {
      shifts?.updateChip();
      connectivity?.loadedChanged();
      fillNetworkSources();
      display?.refreshVolumeOffsets();
    }
    // Focusing a neuron loads its own settings into the panel, so the panel
    // describes the neuron being looked at rather than the last one rendered.
    // A load moves the focus too, to the first cell loaded (state.js addNeuron):
    // until 2.151.0 the panel kept the settings it seeded that cell from, so a
    // traced cell built as Hybrid read Voxel remesh, warning included.
    if ((event === 'selection' || event === 'neurons') && focusMoved) {
      const record = selectedRecord();
      if (record) writeControls(record.render);
    }
    updateScopeNote();
    // The cards issue several requests, so only refresh them when the tab is
    // visible and what they were built from has changed.  A batch load fires
    // an event per cell: wait for it to settle.
    if (event === 'neurons') debounced('open-view', refreshOpenView, 400);
    else refreshOpenView();
  }
  if (event === 'style') {
    for (const record of state.neurons.values()) {
      renderer.setStyle(record.key, {
        color: record.color, opacity: record.opacity, visible: record.visible,
      });
      // The points standing in for a surface still building are under a key of
      // their own: a cell hidden mid-build left them on screen (2026-12-12).
      renderer.setStyle(waitingKey(record), { visible: record.visible });
      // Features whose color follows the cell's follow it here; explicit
      // overrides keep their own color.
      const d = normalizeDisplay(record.display);
      renderer.setWireframeStyle(record.key, {
        color: d.wireframeColor || record.color, opacity: d.wireframeOpacity,
      });
      // Turned with the cell's color when its annotations take a turn of its hue.
      renderer.setDiscStyle(record.key, {
        color: discColorOf(record, d), opacity: d.discOpacity,
      });
      renderer.setAnnoWireStyle(record.key, {
        color: d.annoWireColor || record.color, opacity: d.annoWireOpacity,
      });
      renderer.setSkeletonStyle(record.key, {
        color: d.skeletonColor || record.color, opacity: d.skeletonOpacity,
        through: d.skeletonThrough === true,
      });
      shifts?.restyle(record);
    }
    shifts?.updateChip();
  }
  if (event === 'display') {
    for (const record of state.neurons.values()) {
      const d = normalizeDisplay(record.display);
      renderer.setSkeletonStyle(record.key, {
        color: d.skeletonColor || record.color,
        opacity: d.skeletonOpacity,
        through: d.skeletonThrough === true,
      });
      renderer.setSurface(record.key, d.showSurface);
      renderer.setWireframe(record.key, d.showWireframe);
      renderer.setZHide(record.key, zHideOf(record, d));
      // A surface left unbuilt while hidden is built now that it, or its wireframe, shows.
      if (record.surfaceDeferred && wantsSurface(d)) {
        record.surfaceDeferred = false;
        addToScene(record, { frame: false }).catch(fail);
      }
      for (const entry of record.synapseCounts) {
        const t = typeSettings(record.display, entry.local_name);
        renderer.setSynapseStyle(record.key, {
          type: entry.local_name,
          color: t.color || SYNAPSE_COLORS[entry.local_name] || rgbCss(entry.color),
          opacity: t.opacity,
          visible: t.show,
        });
      }
    }
  }
  if (event !== 'selection') persist();
  // Selection is not persisted (it is transient), but it IS undoable.
  else scheduleHistoryPush();
}

/** Display settings a newly loaded cell should start from. */
function displayTemplate() {
  const openKey = [...expandedCells][0] || state.selected;
  const source = openKey ? state.neurons.get(openKey) : null;
  // Styling is inherited from the open cell, but synapse markers always start
  // hidden on a fresh load -- only opening a saved workspace shows them.
  return source ? { ...source.display, showSynapses: false } : undefined;
}

/** `bare` drops the hedging word, for places that already show a ≈ sign. */
function humanSeconds(s, { bare = false } = {}) {
  const about = bare ? '' : 'about ';
  if (s < 1) return bare ? 'under 1 s' : 'under a second';
  if (s < 60) return `${about}${Math.round(s)} s`;
  const m = Math.floor(s / 60);
  const r = Math.round(s - m * 60);
  return r ? `${about}${m} min ${r} s` : `${about}${m} min`;
}

/** What the form needs to know about this server: whether it can run MeshLab. */
const renderCtx = () => ({ meshlabOff: knownBuild !== null && knownBuild.meshlab === false });

/** Gray out controls the chosen method ignores, and estimate the cost. */
function updateMethodControls() {
  const options = readControls();
  // Which controls show, grey out (with the reason in their help) or disable is
  // the schema's, applied by the form: see `show` and `inert` in render_schema.py.
  renderForm.refresh(options, renderCtx());
  // Then which of those the panel's level shows.
  applyPanelLevel(options);
  gateTechniques();

  // Cost: a compact chip, with the reasoning behind it on hover rather than
  // occupying a paragraph of the toolbar.
  const targets = selectedRecords();
  // Settings that will not build as set for these cells, marked before Apply.
  const notes = updateConflicts(targets, options);
  const chip = $('cost-chip');
  if (!chip) return;
  if (!targets.length) { chip.hidden = true; return; }
  // The outline methods: the server's own estimate, one number for the chip.
  if (CURVE_METHODS.has(options.method) && showEstimateChip(chip, targets, options)) return;
  const total = targets.reduce((sum, r) => sum + estimateBuildSeconds(r, options), 0);
  const slowest = targets.reduce((a, r) =>
    Math.max(a, estimateBuildSeconds(r, options)), 0);
  const heavy = total > LONG_WAIT_S;
  chip.hidden = false;
  chip.classList.toggle('warn', heavy);
  chip.classList.remove('over');
  chip.textContent = `${heavy ? '⚠' : '≈'} ${humanSeconds(total, { bare: true })}`;

  const cells = targets.length === 1 ? `c${targets[0].id}` : `${targets.length} cells`;
  let help = `Rebuilding ${cells} with this method takes ${humanSeconds(total)} on the server.`;
  if (heavy) {
    if (options.pathway === 'voxel2' && options.method === 'cylinder') {
      help += ` Voxel remesh contours the whole cell as one field at dendrite `
        + `resolution. A coarser Detail µm (0.1 µm) cuts it 4–5×.`;
    } else if (options.method === 'cylinder') {
      const alt = targets.reduce((sum, r) =>
        sum + estimateBuildSeconds(r, { ...options, method: 'curvemesh' }), 0);
      help += ` Cylinder (Line3) fits a tangent frame per annotation, roughly `
        + `25x the work of Tube — the same cells take ${humanSeconds(alt)} as Tube. `
        + `Smoothing is not the expensive part.`;
    } else if (CURVE_METHODS.has(options.method)) {
      help += ` Halving Outline detail multiplies the grid about eightfold; `
        + `0.10 µm is four times lighter than 0.05 µm.`;
    }
    if (slowest > 120) help += ' The browser waits the whole time.';
  }
  if (notes.length) help += `\n\n${notes.join('\n')}`;
  chip.dataset.help = help;
  chip.title = '';
}

// The render panel's row for settings that will not build as set (conflictpanel.js).
let conflictPanel = null;

/**
 * Mark the render settings that will not build as set for the selected cells
 * and list what to change (renderconflicts.js): under any technique, a selected
 * cell whose build with these very settings failed (addToScene's
 * `renderFailure`); and from the server's estimates, the outline methods' Voxel
 * size and the Fine voxel and Face cap of a whole-cell field.  An answer not yet
 * in is asked for once typing stops, and the panel is drawn again when it comes.
 * Returns the field notes for the chip's hover (an automatic Fine voxel the Face
 * cap holds coarser).
 */
function updateConflicts(targets, options) {
  if (!conflictPanel) return [];
  const o = normalizeRender(options);
  const signature = effectiveSignature(o);
  const failures = targets.map((r) => (r.renderFailure?.signature === signature ? r.renderFailure : null));
  const estimated = CURVE_METHODS.has(o.method) || buildsField(o);
  if (!targets.length || !(estimated || failures.some(Boolean))) {
    conflictPanel.show(null);
    return [];
  }
  const held = targets.map((r) => (estimated ? estimates.peek(r, o) : null));
  if (estimated && held.some((e) => e === undefined)) {
    const wanted = estimateFor(targets, o);
    estimates.soon('conflicts', targets, o, () => {
      if (estimateFor(selectedRecords(), readControls()) === wanted) updateMethodControls();
    });
  }
  const entries = targets.map((r, i) => ({
    name: `c${r.id}`, estimate: held[i] || undefined, failure: failures[i], summary: r.summary,
  })).filter((x) => x.estimate || x.failure);
  conflictPanel.show(renderConflicts(entries, o, { expert: isExpert() }));
  return fieldNotes(entries.filter((x) => x.estimate), o);
}

// The chip's next look at an interim answer.
let chipRetry = 0;

/** One string for "these cells with these settings", to tell an answer that is still wanted. */
const estimateFor = (records, options) =>
  records.map((r) => `${r.key}|${r.loadGen ?? ''}`).join(';') + JSON.stringify(estimateQuery(options));

/**
 * The cost chip from the server's estimate, for an outline method: what the
 * selected cells would cost at this Voxel size, amber when it is a long wait or
 * a large share of the memory, red when a size is past a limit (with the
 * finest that fits).  The answers are asked for once typing stops; until they
 * are in the chip says so.  False when the server cannot say (no outlines and no
 * discs, an older server), and the rough estimate stands.
 */
function showEstimateChip(chip, targets, options) {
  const held = targets.map((r) => estimates.peek(r, options));
  const wanted = estimateFor(targets, options);
  const redraw = () => {
    if (estimateFor(selectedRecords(), readControls()) === wanted) updateMethodControls();
  };
  // An interim answer (the server is still making a cell's reference raster) is
  // held a moment and asked again; the chip is drawn again when it has gone.
  if (held.some((e) => interim(e))) {
    clearTimeout(chipRetry);
    chipRetry = setTimeout(redraw, estimates.interimMs + 100);
  }
  if (held.some((e) => e === undefined || e?.pending)) {
    if (held.some((e) => e === undefined)) estimates.soon('chip', targets, options, redraw);
    chip.hidden = false;
    chip.textContent = '≈ …';
    chip.classList.remove('warn', 'over');
    chip.dataset.help = 'Asking the server what building the selected cells at this Outline detail would '
      + 'cost (it answers in about a second, a few the first time for a cell never built with outlines).';
    chip.title = '';
    return true;
  }
  const shown = estimateChip(targets.map((r, i) => ({ name: `c${r.id}`, estimate: held[i] })));
  if (!shown) return false;
  chip.hidden = false;
  chip.textContent = shown.text;
  chip.classList.toggle('warn', shown.level === 'warn');
  chip.classList.toggle('over', shown.level === 'over');
  chip.dataset.help = shown.help;
  chip.title = '';
  return true;
}

// -- the Voxel size that fits --------------------------------------------------
// A Closed curve or Hybrid build too fine for its cell is built at the finest
// Voxel size that fits that cell (the server's estimate, before anything is
// built), so cells of different sizes can end up at different sizes; a notice
// names each cell and its size.  The server's refusal after rasterizing stays
// as the backstop (addToScene).

// The cells given a coarser size lately, for one notice that names them all.
const coarsened = [];
// A note this old belongs to an earlier batch and leaves the notice.
const COARSENED_KEEP_MS = 20000;

/** Say that `record` is built at `to` µm instead of `from`, and why. */
function noteCoarsened(record, from, to, why) {
  const now = Date.now();
  for (let i = coarsened.length - 1; i >= 0; i -= 1) {
    if (now - coarsened[i].at > COARSENED_KEEP_MS || coarsened[i].key === record.key) coarsened.splice(i, 1);
  }
  coarsened.push({ key: record.key, name: `c${record.id}`, from, to, why, at: now });
  const notice = coarsenedNotice(coarsened);
  showRenderNotice(notice.headline, notice.detail);
  syncPixelControl();
}

/**
 * When every selected outline cell is built at one Voxel size, the control
 * shows it; cells at different sizes leave the control as it is (the notice
 * and the chip name each one's).
 */
function syncPixelControl() {
  if (!CURVE_METHODS.has(readControls().method)) return;
  const sizes = new Set(selectedRecords()
    .map((r) => normalizeRender(r.render))
    .filter((o) => CURVE_METHODS.has(o.method))
    .map((o) => o.pixel_size_um));
  if (sizes.size === 1) setPixelSize([...sizes][0]);
  updateScopeNote();
}

/**
 * Hold `record`'s outline build to the server's estimate: when its Voxel size
 * is past a limit, set the finest that fits on the cell and say so.  The size
 * the app seeds a cell with (0.25 µm, 1 µm for vessels) and anything coarser is
 * not asked about: those were chosen to fit, the server's refusal backs them,
 * and a load would otherwise wait on an estimate for every traced cell.
 * Answers the size set, or null when the build goes ahead as asked.
 */
async function fitPixelFor(record, options, current = () => true) {
  if (!CURVE_METHODS.has(options.method)) return null;
  if (options.pixel_size_um >= curvePixelFor(record.summary)) return null;
  const estimate = await estimates.settled(record, options);
  // The estimate took a while: written only if the draw that asked is still the
  // cell's newest and the cell still holds the options it was for (a size applied
  // meanwhile is the person's).
  const now = state.neurons.get(record.key);
  const fits = fitStillWanted(estimate, options, now?.render, current());
  if (!fits) return null;
  setRenderOptions(record.key, { ...now.render, pixel_size_um: fits });
  noteCoarsened(record, options.pixel_size_um, fits, mainReason(estimate));
  return fits;
}

/**
 * The same for a Render compare layer, whose options are its own (the cell's
 * render is not touched): `{ pixel, why }` when it is too fine, else null.
 */
async function fitPixelForPane(record, options) {
  if (!CURVE_METHODS.has(options.method)) return null;
  if (options.pixel_size_um >= curvePixelFor(record.summary)) return null;
  const estimate = await estimates.settled(record, options);
  const fits = fittedPixel(estimate, options);
  return fits ? { pixel: fits, why: mainReason(estimate) } : null;
}

// -- settings that draw the cell ---------------------------------------------------
// A cell its settings cannot build is built with the next settings that may draw
// it (renderfallback.js), unless Settings → Rendering says to leave it unbuilt.  The cell
// keeps the first that does until its annotations change (state.upsertNeuron), a
// notice names it with a button to build the cell as set after all, and the
// cell's row is marked.

// The cells drawn with other settings lately, for one notice that names them all.
const fellBack = [];

/**
 * Build `record` with the settings after `asked`, which failed as `failure`
 * says, one after another through `obtain` (addToScene's), and keep the first
 * that draws the cell.  Answers `{ got }` for that one, `{}` when none drew it
 * (the cell has `asked` back), or null once the draw is retired.  A failure that
 * is not the settings' (the network went) gives `asked` back and is thrown.
 */
async function fallBack(record, asked, failure, obtain, current, progress) {
  const what = failurePhrase(failure, asked);
  for (const candidate of fallbacks(asked, record.summary, failure)) {
    if (!current()) return null;
    statusEl.textContent = `c${record.id}: ${what}; trying ${candidate.text}…`;
    statusEl.className = 'status busy';
    progress?.stage(`trying ${candidate.text}`);
    setRenderOptions(record.key, candidate.options);
    let got;
    try {
      got = await obtain(normalizeRender(record.render));
    } catch (error) {
      if (error?.aborted) return null;
      if (failureOf({ error })) continue;
      setRenderOptions(record.key, asked);
      throw error;
    }
    if (!got) return null;
    if (got.mesh.n_faces) {
      record.fallback = {
        // A cell already drawn with other settings still asks for its own.
        asked: record.fallback?.asked ?? asked,
        failure, used: got.options, text: candidate.text, detail: candidate.detail,
        // Kept until these annotations change, across a save and reload too (2.59.0).
        data: annotationsMark(record.summary),
      };
      record.renderFailure = null;
      noteFellBack(record);
      // The panel describes the cell being looked at: what it is drawn with now.
      if (state.selected === record.key) writeControls(got.options);
      renderNeuronListWhenIdle();
      return { got };
    }
  }
  setRenderOptions(record.key, asked);
  return {};
}

/** Why a cell is drawn with other settings, in a sentence. */
function fallbackWhy(record) {
  const { failure, asked } = record.fallback;
  const makeup = failure.kind === 'empty' ? makeupText(record.summary) : '';
  return `${failurePhrase(failure, asked)}${makeup ? ` (${makeup})` : ''}`;
}

/** Say which cells are drawn with other settings than asked, and offer them as set. */
function noteFellBack(record) {
  const now = Date.now();
  for (let i = fellBack.length - 1; i >= 0; i -= 1) {
    if (now - fellBack[i].at > COARSENED_KEEP_MS || fellBack[i].key === record.key) fellBack.splice(i, 1);
  }
  fellBack.push({ key: record.key, at: now });
  const listed = fellBack.map((x) => state.neurons.get(x.key)).filter((r) => r?.fallback);
  if (!listed.length) return;
  const keeps = ' until its annotations change; Settings → Rendering can leave such a cell unbuilt instead.';
  const [one] = listed;
  showRenderNotice(
    listed.length === 1 ? `c${one.id} is drawn with ${one.fallback.text}`
      : `${listed.length} cells are drawn with other settings`,
    listed.length === 1 ? `: ${fallbackWhy(one)}. The cell keeps these settings${keeps}`
      : `: ${listed.map((r) => `c${r.id} with ${r.fallback.text} (${fallbackWhy(r)})`).join('; ')}. `
        + `Each keeps its settings${keeps}`,
    { ms: 30000, action: { label: 'Build as I set it', run: () => buildAsSet(listed) } });
}

/**
 * "Build as I set it": the cells' own settings again, built as set this once,
 * so a cell they cannot build is left failed and the Render panel marks them.
 */
async function buildAsSet(records) {
  for (const record of records) {
    if (!state.neurons.has(record.key) || !record.fallback) continue;
    const { asked } = record.fallback;
    record.fallback = null;
    setRenderOptions(record.key, asked);
    if (state.selected === record.key) writeControls(asked);
    record.verbatimOnce = true;
    renderer.removeMesh(record.key);
    await addToScene(record, { frame: false });
  }
  renderNeuronListWhenIdle();
  updateScopeNote();
  persist();
}

// -- render settings -------------------------------------------------------
// The controls themselves are built from the render schema by renderform.js,
// with the ids they always had, into the panel's steps (2.56.0: the schema's
// PANEL_LAYOUT; each shows from its level up, renderpanel.js).
let renderForm = null;
// How many options the panel shows: Simple, Standard, Advanced or Expert (renderpanel.js).
let panelLevel = 0;

function buildRenderPanel() {
  panelLevel = loadLevel(window.localStorage);
  // The chip's reasoning is long (cell by cell for an outline method): it opens on
  // a deliberate two-second hover, not on a pass across the panel.
  $('cost-chip').dataset.helpDelay = '2000';
  const body = $('rp-body');
  renderForm = buildRenderForm({
    mounts: Object.fromEntries(STEPS.map(([step]) => [
      step, { parent: body.querySelector(`[data-mount="${step}"]`) }])),
    slots: STEP_KEYS,
    ids: 'legacy',
    // Editing any control re-states what Apply would affect, but never
    // rebuilds on its own.
    onInput: () => { updateScopeNote(); syncQuickTechnique(); },
  });
  // Each option's level, named on its tag when it shows below it (a setting away
  // from the technique's default).
  for (const [key, level] of Object.entries(LEVEL_OF)) {
    const el = renderForm.el(key);
    if (el) el.dataset.levelName = LEVELS[level];
  }
  conflictPanel = new ConflictPanel({
    form: renderForm,
    mount: $('rp-conflicts'),
    technique: $('rp-technique').closest('.field'),
    // A suggestion goes into the controls as if typed; Apply builds it.
    onPick: (set) => {
      writeControls({ ...readControls(), ...set });
      updateScopeNote();
    },
  });
  for (const button of $('rp-levels').querySelectorAll('[data-level-pick]')) {
    button.addEventListener('click', () => setPanelLevel(Number(button.dataset.levelPick)));
  }
  // The render queue's Stop, in the options' header too (it goes into their window with them).
  $('rp-stop')?.addEventListener('click', () => stopEverything());
  renderDock = new RenderDock({
    panel: $('panel-render'),
    home: $('sp-render'),
    popButton: $('rp-pop'),
    closeButton: $('rp-close'),
    // One panel over the cell list at a time: the render options put Display & context away
    // (docked beside the list, both show).
    // A window closed by the person: put away over the list, back in the column when docked.
    reopen: () => !!sidePanels?.docked,
    onShow: () => { if (!sidePanels?.docked) setDisplayOpen(false); },
    onChange: () => {
      if (renderForm) updatePanelHeader();
      sidePanels?.sync();
    },
    onBlocked: (why) => {
      if (why === 'restore') {
        // Nobody clicked: the window the options were left in is not opened by script
        // unless the site may open pop-ups.  They are beside the list meanwhile, and
        // the start-up says so once it is done (boot), or its own lines would take it.
        dockNote = 'The browser would not reopen the render options\' window by itself: ⧉ on the '
          + 'left column\'s bar opens it, and allowing pop-ups for this site brings it back on its own';
        return;
      }
      statusEl.textContent = 'The browser would not open a window: allow pop-ups for this site, '
        + 'or open the render options in the left column';
      statusEl.className = 'status error';
    },
  });
}

/**
 * How many options the render panels show: one level for the 3D render panel and
 * Render compare's options panel (2.59.0), picked in either, kept in the browser.
 */
function setPanelLevel(level) {
  panelLevel = clampLevel(level);
  storeLevel(window.localStorage, panelLevel);
  updateMethodControls();
  compare?.levelChanged();
}

/**
 * Show the panel's options for its level: those of the level and below, and any
 * set away from the technique's default whatever its level (tagged with the
 * level that holds it).  A step with nothing to show folds away; the foot says
 * what the levels above would add.
 */
function applyPanelLevel(options) {
  // The sizes a list names from a level up (Outline detail's 0.0125 µm at Expert).
  renderForm.setLevel(panelLevel);
  const plan = levelPlan(options, panelLevel,
    techniqueDefaults(options.method, options.pathway), renderCtx());
  for (const [key, field] of Object.entries(plan.fields)) {
    const el = renderForm.el(key);
    if (!el) continue;
    el.hidden = !field.shown;
    el.classList.toggle('raised', field.raised);
  }
  for (const section of $('rp-body').querySelectorAll('.rp-step[data-step]')) {
    const { step } = section.dataset;
    // The technique's own picker is always there.
    if (step in plan.steps && step !== 'technique') section.hidden = !plan.steps[step];
  }
  const more = moreText(plan.more, panelLevel);
  const note = $('rp-more');
  note.hidden = !more;
  note.textContent = more ? `${more}.` : '';
  for (const button of $('rp-levels').querySelectorAll('[data-level-pick]')) {
    button.setAttribute('aria-checked', String(Number(button.dataset.levelPick) === panelLevel));
  }
  // Expert's Most accurate button, which follows what the panel says (renderpanel.js).
  const accurate = $('rp-accurate');
  const state = mostAccurateButton(panelLevel, renderCtx(), options);
  accurate.hidden = state.hidden;
  accurate.disabled = state.disabled;
  accurate.textContent = state.label;
  accurate.dataset.help = state.help;
  // The More menu's render speeds for the ticked cells' kind (2.97.0): the one the panel is set to ticked.
  const kinds = speedKinds();
  const head = $('speed-tiers')?.querySelector('.menu-head');
  if (head) {
    head.textContent = kinds.common ? `Render speed · ${speedKindLabel(kinds.common).toLowerCase()}`
      : kinds.focus ? 'Render speed · each cell’s kind' : 'Render speed';
    helpOn(head, kinds.common ? `Fast, Recommended and Best as set for cells with ${speedKindLabel(kinds.common)
      .toLowerCase()} (Settings → Render speeds)` : kinds.focus ? 'The ticked cells were annotated differently: '
      + 'Apply builds each with the speed set for its own kind (Settings → Render speeds)' : '');
  }
  for (const entry of speedTierEntries(renderCtx(), options, kinds.focus)) {
    const button = $('speed-tiers')?.querySelector(`[data-speed="${entry.id}"]`);
    if (!button) continue;
    button.textContent = entry.label;
    button.disabled = entry.disabled;
    button.dataset.help = entry.help;
  }
}

/**
 * The kind of cell the render speeds are read for (2.97.0): `common`, the kind every ticked
 * cell is, else null; `focus`, the first ticked cell's (the panel shows its speed, and Apply
 * gives each cell its own kind's).  Both null with no cell ticked: the tiers' own.
 */
function speedKinds() {
  const records = selectedRecords();
  return {
    common: commonSpeedKind(records.map((r) => r.summary)),
    focus: records.length ? speedKindOf(records[0].summary) : null,
  };
}

/** Read the render speeds a site admin set per kind of cell (2.97.0); the tiers' own until it answers. */
async function loadSpeedTable() {
  try {
    const answer = await api.renderSpeeds();
    setSpeedTable(answer?.table ?? null);
    updatePanelHeader();
  } catch {
    // An older server, or none: the tiers' own for every kind.
  }
}

/** The More menu's render speeds (2.79.0), fastest first, from the render schema. */
function fillSpeedTiers() {
  const group = $('speed-tiers');
  const head = document.createElement('span');
  head.className = 'menu-head';
  head.textContent = 'Render speed';
  group.replaceChildren(head, ...SPEED_TIERS.map((tier) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.speed = tier.id;
    button.textContent = tier.label;
    button.dataset.help = tier.help;
    button.addEventListener('click', () => setSpeedTier(tier.id));
    return button;
  }));
}

/**
 * Set every render option to one of the render speeds (render_schema.py
 * SPEED_TIERS): written into the controls as if typed, the view's options kept;
 * Apply builds it, as with Most accurate.
 */
function setSpeedTier(id) {
  const kinds = speedKinds();
  writeControls(speedTierRender(id, readControls(), kinds.focus));
  updateScopeNote();
  const tier = SPEED_TIERS.find((t) => t.id === id);
  statusEl.textContent = `The render options are set to ${tier.label}`
    + (kinds.common ? ` for ${speedKindLabel(kinds.common).toLowerCase()}`
      : kinds.focus ? `; Apply builds each cell with ${tier.label} for its own kind` : '')
    + ': Apply builds it';
  statusEl.className = 'status';
}

/**
 * Set every render option to the most accurate render the app builds
 * (render_schema.py MOST_ACCURATE): written into the controls as if typed, the
 * view's options kept; Apply builds it, as with any other change to the panel.
 */
function setMostAccurate() {
  writeControls(mostAccurateRender(readControls()));
  updateScopeNote();
  statusEl.textContent = 'The render options are set to the most accurate render '
    + '(Screened Poisson, Fit α 32, no Face cap): Apply builds it';
  statusEl.className = 'status';
}

/** The render a cell loads with when nothing is kept for it: attached, else the startup default seeded for its annotations. */
function cellDefaultRender(record) {
  if (record.attached) return normalizeRender(record.attached);
  const base = normalizeRender(startupRender() ?? DEFAULT_RENDER);
  return normalizeRender(renderForAnnotations(record.summary, base).render);
}

/** `{ custom, changes, remembered }` for a cell's render against its default. */
function cellCustom(record) {
  const own = customRender(record.render, cellDefaultRender(record));
  let remembered = false;
  try { remembered = rememberedFor(window.localStorage, record.source, record.id) !== null; } catch { /* none */ }
  return { ...own, remembered };
}

/** The panel's title, ◆, annotation note and per-cell buttons, for the ticked cells. */
function updatePanelHeader() {
  const chosen = selectedRecords();
  const one = chosen.length === 1 ? chosen[0] : null;
  const title = chosen.length > 1 ? `Render · ${chosen.length} cells`
    : panelTitle(one ? { id: one.id, volume: volumeAbbrev(one.source) } : null);
  $('rp-title').textContent = title;
  renderDock?.setTitle(title);
  const mark = $('rp-custom');
  const own = one && !one.fallback ? cellCustom(one) : null;
  mark.hidden = !own?.custom;
  helpOn(mark, own?.custom ? customText(own, own.remembered) : '');
  // The annotations step: what the cell was traced with, and what the technique
  // makes of traced outlines.
  const options = readControls();
  const note = one
    ? annotationNote(one.summary, options, techniqueLabel(options), { tracedFrom: tracedSourceName(one.source) })
    : { text: '', warn: '' };
  $('rp-annotations').textContent = note.text;
  $('rp-annotations-warn').textContent = note.warn;
  $('rp-annotations-warn').hidden = !note.warn;
  showOutlineChoice(one, options);
  $('rp-body').querySelector('[data-step="annotations"]').hidden = !note.text;
  const cells = one ? `c${one.id}` : `${chosen.length} cells`;
  const rememberBtn = $('rp-remember');
  rememberBtn.disabled = !chosen.length;
  rememberBtn.textContent = chosen.length ? `Remember for ${cells}` : 'Remember';
  rememberBtn.dataset.help = 'Load the ticked cells with the render they are drawn with now, every time '
    + `they are loaded ${serverCopy.on ? 'on any computer you sign in on' : 'in this browser'}: before a render `
    + 'attached on the server and the startup default. Apply first to remember what the panel says. ◆ marks '
    + 'a cell whose render is its own; Reset to default forgets it.';
  const resetBtn = $('rp-reset');
  resetBtn.disabled = !chosen.length;
  resetBtn.dataset.help = 'Forget the render remembered for the ticked cells and rebuild each '
    + 'with its default: the render attached to it on the server if there is one, else the '
    + 'startup default (Voxel remesh unless you set one), seeded for its annotations.';
}

/**
 * The Annotations step's choice for a cell with traced outlines (the render audit's
 * §1e): drawn as outlines or as discs, the one the panel's technique draws them as
 * marked.  Each says, on hover, the technique it sets (renderpanel.js outlineChoice).
 */
function showOutlineChoice(record, options) {
  const box = $('rp-outlines');
  const choice = record ? outlineChoice(record.summary, options, startupRender()) : null;
  box.hidden = !choice;
  if (!choice) return;
  for (const button of box.querySelectorAll('[data-outlines]')) {
    const way = button.dataset.outlines;
    const on = way === choice.drawn;
    button.setAttribute('aria-checked', String(on));
    const named = techniqueFor(on ? matchPreset(normalizeRender(options))?.id : choice.other);
    const label = named ? named.short || named.label : techniqueLabel(options);
    button.dataset.help = on
      ? `${label} draws c${record.id}'s traced outlines ${way === 'outlines'
        ? 'as outlines: each one as traced, in its section' : 'as discs, each of its stored radius'}.`
      : `Set the render options to ${label}, which draws them ${way === 'outlines'
        ? 'as outlines, each as traced in its section, at the Outline detail a load gives this cell'
        : 'as discs, each of its stored radius'}. Apply builds it.`;
  }
}

/** The Annotations step's choice pressed: the technique it names, set as the picker sets one. */
function pickOutlineWay(way) {
  const one = selectedRecords().length === 1 ? selectedRecords()[0] : null;
  const choice = one ? outlineChoice(one.summary, readControls(), startupRender()) : null;
  if (!choice || way === choice.drawn) return;
  $('rp-technique').value = choice.other;
  applyPanelTechnique();
  updatePanelHeader();
}

/** Remember each cell's current render (renderpanel.js), under the person's sign-in (personalsync.js). */
function rememberRenders(records) {
  if (!records.length) return;
  const renders = records.map((record) => [record.source, record.id, record.render]);
  // One change for all of them: one write to the server.
  const kept = serverCopy.change('cell-renders', (store) => renders
    .map(([source, id, render]) => rememberRender(store, source, id, render)).every(Boolean));
  if (!kept) {
    statusEl.textContent = 'Could not remember: this browser will not keep site data '
      + '(a private window, or storage turned off)';
    statusEl.className = 'status error';
    return;
  }
  statusEl.textContent = `${describeCells(records)} will load with ${records.length === 1 ? 'its' : 'their'} `
    + `current render ${serverCopy.on ? 'on any computer you sign in on' : 'in this browser'}`;
  statusEl.className = 'status';
  // Held: a request still in flight (the cell's skeleton) wrote "skeleton…" and then "ready"
  // over it within milliseconds (check_app remembered on the 2.195.0 tree, 2026-12-18).
  holdStatusLine();
  renderNeuronListWhenIdle();
  updateScopeNote();
}

/** Forget what is remembered for the cells and rebuild each with its default. */
async function resetRenders(records) {
  if (!records.length) return;
  const cells = records.map((record) => [record.source, record.id]);
  // Forgotten on the server too; `some`: a change to send when any cell had one.
  serverCopy.change('cell-renders', (store) => cells
    .map(([source, id]) => forgetRender(store, source, id)).some(Boolean));
  // One Apply per default: cells of one kind share one, traced cells get their own.
  const groups = new Map();
  for (const record of records) {
    const base = cellDefaultRender(record);
    const key = effectiveSignature(base);
    if (!groups.has(key)) groups.set(key, { base, records: [] });
    groups.get(key).records.push(record);
  }
  for (const { base, records: group } of groups.values()) {
    writeControls(base);
    await applyRenderTo(group);
  }
  renderNeuronListWhenIdle();
  updateScopeNote();
}

// The sidebar panel is an editor, not the live setting.  It seeds newly loaded
// neurons and is applied to existing ones on demand, which is what lets several
// neurons be on screen at once under different methods, and stops an idle
// fiddle with a slider from silently triggering a multi-second rebuild.
function readControls() {
  return renderForm.read();
}

function writeControls(options) {
  const o = normalizeRender(options);
  renderForm.write(o);
  // Which fields show or grey out, and what a rebuild would cost, follow the
  // options written: Clear startup default and the Defaults buttons left both stale.
  updateMethodControls();
  // Selecting a cell writes its settings here, so the render options' picker has to
  // follow or it would name a technique the selected cell is not using.
  if ($('rp-technique')?.options.length) syncQuickTechnique();
}

/** The cells each of "Apply changes to…" acts on (2.192.0): this cell, all, selected, visible. */
function applyGroups() {
  const focused = state.selected ? state.neurons.get(state.selected) : null;
  return {
    this: focused ? [focused] : [],
    all: [...state.neurons.values()],
    selected: selectedRecords(),
    visible: visibleRecords(),
  };
}

/** Each Apply button names how many cells it builds and is greyed out with none (renderpanel.js). */
function updateApplyButtons() {
  const groups = applyGroups();
  for (const [kind, button] of Object.entries(APPLY_BUTTONS)) {
    const el = $(button);
    if (!el) continue;
    const plan = applyButton(kind, groups[kind]);
    el.textContent = plan.text;
    el.disabled = plan.disabled;
    helpNow(el, plan.now);
  }
  paintCellApply(groups);
  // Materials' own "Apply changes to…" (2.198.0): the same groups, giving a finish.
  for (const [kind, button] of Object.entries(MATERIAL_APPLY_BUTTONS)) {
    const el = $(button);
    if (!el) continue;
    const plan = applyButton(kind, groups[kind], (cells) => `Give ${cells} this material`);
    el.textContent = plan.text;
    el.disabled = plan.disabled;
    helpNow(el, plan.now);
  }
}

/** A copy button's title: what "Apply this cell's visualization to…" gives the other cells of a group. */
function copyTitle(record, choice) {
  if (choice.disabled) return choice.none;
  const n = choice.keys.length;
  return `Copy c${record?.id}'s appearance to the ${n === 1 ? 'other cell' : `${n} other cells`} of this group: `
    + 'what is shown, colors, finish and opacity; each keeps its own render technique and options';
}

/**
 * The open cell panel's all, selected and visible buttons (its Material row and "Apply this cell's
 * visualization to…", 2.198.0), kept to the groups: an eye or a sel box changed does not rebuild
 * the list, so they are painted again here.
 */
function paintCellApply(groups = applyGroups()) {
  const list = document.getElementById('neuron-list');
  if (!list) return;
  for (const button of list.querySelectorAll('.cell-material-actions button[data-apply]')) {
    const plan = applyButton(button.dataset.apply, groups[button.dataset.apply], (cells) => `Give ${cells} this finish`);
    button.disabled = plan.disabled;
    helpOn(button, plan.title);
  }
  for (const row of list.querySelectorAll('.panel-actions-row')) {
    const key = row.closest('.neuron-item')?.dataset.key;
    if (!key) continue;
    const choices = copyChoices({ key, keys: [...state.neurons.keys()],
      selected: groups.selected.map((r) => r.key), visible: groups.visible.map((r) => r.key) });
    for (const choice of choices) {
      const button = row.querySelector(`button[data-apply="${choice.scope}"]`);
      if (!button) continue;
      button.textContent = choice.text;
      button.disabled = choice.disabled;
      helpOn(button, copyTitle(state.neurons.get(key), choice));
    }
  }
}

/** Explain what the Apply buttons will do right now. */
function updateScopeNote() {
  // The cost chip names the selected cells, so it follows the selection, ticked or not.
  updateMethodControls();
  updatePanelHeader();
  const note = $('render-scope');
  const applySelected = $('apply-selected');
  if (!note || !applySelected) return;
  const chosen = selectedRecords();
  updateApplyButtons();

  if (!chosen.length) {
    note.textContent = 'nothing selected';
    note.dataset.help = 'These settings seed the next cell you load. '
      + 'Tick cells in the Loaded list to apply them to existing ones.';
    note.classList.remove('pending');
    return;
  }
  const wanted = readControls();
  const differing = chosen.filter(
    (r) => effectiveSignature({ ...r.render, color_by_strata: wanted.color_by_strata })
        !== effectiveSignature(wanted));
  note.textContent = differing.length === 0
    ? (chosen.length === 1 ? `matches c${chosen[0].id}` : `matches all ${chosen.length}`)
    : `${differing.length} of ${chosen.length} differ`;
  note.dataset.help = differing.length === 0
    ? 'The controls match what the selected cells are already rendered with.'
    : `${differing.length} of the ${chosen.length} selected cells are rendered with `
      + 'different settings. Apply rebuilds them.';
  note.classList.toggle('pending', differing.length > 0);
}

// -- per-technique defaults --------------------------------------------------
// Every technique has its own best parameters, so "Defaults" must never
// switch the technique itself (it used to jump everything back to Voxel
// remesh, discarding whichever pathway was being tuned). The recommended
// values ship in DEFAULT_RENDER; "Save technique defaults" overlays the
// user's own tuning for the current technique, kept in this browser.
function techniqueLabel(options) {
  const match = matchPreset(options);
  return match ? match.label : `${options.method}/${options.pathway}`;
}

function saveTechniqueDefaults() {
  const options = readControls();
  const all = loadTechDefaults();
  all[techKey(options.method, options.pathway)] =
    Object.fromEntries(TECH_KNOBS.map((k) => [k, options[k]]));
  if (!storeTechDefaults(all)) {
    statusEl.textContent = 'Could not save: this browser will not keep site data '
      + '(a private window, or storage turned off)';
    statusEl.className = 'status error';
    return;
  }
  statusEl.textContent = `Saved as your defaults for ${techniqueLabel(options)}`;
  statusEl.className = 'status';
}

// The startup default: what this browser's controls open with, and what
// newly loaded cells therefore inherit. Per browser, like technique
// defaults; a render attached to a specific cell on the server still wins.
const STARTUP_RENDER_KEY = 'sbfsem:startup-render';

function startupRender() {
  try { return JSON.parse(localStorage.getItem(STARTUP_RENDER_KEY)); }
  catch { return null; }
}

/**
 * A startup default saved under a technique the app no longer offers (2.57.0)
 * opens as the one it is read as: kept so, and said once.
 */
function keepStartupRender() {
  const saved = startupRender();
  const note = saved ? retiredNote(saved) : '';
  if (!note) return;
  try { localStorage.setItem(STARTUP_RENDER_KEY, JSON.stringify(normalizeRender(saved))); } catch { /* said below */ }
  statusEl.textContent = `This browser's startup default: ${note}`;
  statusEl.className = 'status';
}

function setStartupRender() {
  const options = readControls();
  try {
    localStorage.setItem(STARTUP_RENDER_KEY, JSON.stringify(options));
  } catch {
    statusEl.textContent = 'Could not save: this browser will not keep site data '
      + '(a private window, or storage turned off)';
    statusEl.className = 'status error';
    return;
  }
  statusEl.textContent = `${techniqueLabel(options)} is now this browser's startup default`;
  statusEl.className = 'status';
}

function clearStartupRender() {
  try { localStorage.removeItem(STARTUP_RENDER_KEY); } catch { /* nothing was kept there */ }
  writeControls(DEFAULT_RENDER);
  updateScopeNote();
  statusEl.textContent = 'Startup default cleared — back to the app default';
  statusEl.className = 'status';
}

/** Save each record's own current render onto its cell, server-side. */
async function attachRenderTo(records) {
  if (!records.length) {
    statusEl.textContent = 'Select at least one cell to attach a render to';
    statusEl.className = 'status error';
    return;
  }
  let done = 0;
  const failed = [];
  for (const record of records) {
    try {
      await api.attachRender(record.source, record.id, normalizeRender(record.render));
      record.attached = normalizeRender(record.render);
      done += 1;
    } catch (error) {
      failed.push(record);
      fail(error);
    }
  }
  if (failed.length) {
    // Said after fail(): its message is the reason, this one is the count.
    statusEl.textContent = `Attached the render to ${done} of ${records.length} cell(s); `
      + `${describeCells(failed)} failed — ${statusEl.textContent}`;
    statusEl.className = 'status error';
    return;
  }
  statusEl.textContent = `Attached the current render to ${done} cell(s) on the server`;
  statusEl.className = 'status';
  renderNeuronListWhenIdle();
  updateScopeNote();
}

async function detachRenderFrom(records) {
  if (!records.length) {
    statusEl.textContent = 'Select at least one cell to remove an attached render from';
    statusEl.className = 'status error';
    return;
  }
  let removed = 0;
  const failed = [];
  for (const record of records) {
    try {
      const r = await api.detachRender(record.source, record.id);
      record.attached = null;
      if (r.removed) removed += 1;
    } catch (error) {
      failed.push(record);
      fail(error);
    }
  }
  if (failed.length) {
    statusEl.textContent = `Could not remove the attached render from ${describeCells(failed)}`
      + ` (${removed} of ${records.length} removed) — ${statusEl.textContent}`;
    statusEl.className = 'status error';
    return;
  }
  statusEl.textContent = removed
    ? `Removed the attached render from ${removed} cell(s)`
    : 'No attached render to remove';
  statusEl.className = 'status';
  renderNeuronListWhenIdle();
  updateScopeNote();
}

function forgetTechniqueDefaults() {
  const options = readControls();
  const all = loadTechDefaults();
  delete all[techKey(options.method, options.pathway)];
  const kept = storeTechDefaults(all);
  writeControls(techniqueDefaults(options.method, options.pathway));
  statusEl.textContent = kept
    ? `${techniqueLabel(options)} is back to the recommended defaults`
    : `${techniqueLabel(options)} shows the recommended defaults, but this browser will `
      + 'not keep site data: your saved tuning comes back on the next visit';
  statusEl.className = kept ? 'status' : 'status error';
}

/**
 * Reset cells to the current technique's default rendering.
 *
 * The technique itself (method + pathway) is kept: each technique has its
 * own best parameters, and "Defaults" resets to those — the user's saved
 * tuning if any, the recommended values otherwise.  The toolbar controls
 * are set first, so what the toolbar shows is exactly what was applied.
 * Depth coloring is preserved the same way Apply preserves it: it lives in
 * each cell's own panel.
 */
async function applyDefaultsTo(records) {
  const { method, pathway } = readControls();
  writeControls(techniqueDefaults(method, pathway));
  await applyRenderTo(records, { fitPixel: true });
}

/**
 * Rebuild `records` under the render options.  With `fitPixel` (the Defaults
 * buttons, which ask for a technique "at its best"), each cell's outline raster is fitted to it by curvePixelSeed,
 * and a notice says so.
 *
 * Depth shading is deliberately left alone: it moved into each cell's own
 * panel, so applying the mesh settings must not silently switch it off for
 * every cell that had it on.
 */
async function applyRenderTo(records, { fitPixel = false, askIn = null } = {}) {
  if (!records.length) {
    statusEl.textContent = 'Select one or more cells first';
    statusEl.className = 'status error';
    return;
  }
  const options = readControls();
  // readControls clamps out-of-range typed values to what the server accepts;
  // write the result back so the boxes show what is actually being rendered.
  writeControls(options);
  if (!fitPixel && !(await heavyBuildsAgreed(records, options, askIn))) {
    statusEl.textContent = 'Not built: nothing was changed';
    statusEl.className = 'status';
    return;
  }
  const fitted = new Map();
  // A render speed is each cell's own kind's (2.97.0); Fast keeps a blood vessel at the
  // app's 1 µm (renderpanel.js speedTierPixel).
  const match = speedTierMatch(options, speedKinds().focus);
  const speed = match?.id ?? null;
  const changed = records.filter((r) => {
    const own = speedTierForCell(options, r.summary, match?.kind);
    const seeded = (fitPixel ? curvePixelSeed(r, own) : null) ?? speedTierPixel(own, r.summary);
    if (seeded) fitted.set(r, seeded);
    const asked = setRenderOptions(r.key, {
      ...keptHybrid(own, r.summary), ...(seeded ? { pixel_size_um: seeded } : {}),
      color_by_strata: r.render.color_by_strata,
    });
    // Settings asked for anew: what the cell fell back from is no longer what it asks.
    if (asked) r.fallback = null;
    // The same settings again are a retry of a draw that failed (the banner says to press Apply).
    return asked || !!r.drawFailed;
  });
  if (fitted.size) {
    const sizes = [...new Set(fitted.values())];
    // One size for every fitted cell: the panel shows what was rendered.
    if (sizes.length === 1) setPixelSize(sizes[0]);
    const cells = [...fitted.keys()].map((r) => `c${r.id}`).join(', ');
    const tier = !fitPixel && SPEED_TIERS.find((t) => t.id === speed);
    showRenderNotice(`Outline detail set to ${sizes.join(' / ')} µm`, tier
      ? ` for ${cells}, instead of ${tier.label}'s ${options.pixel_size_um} µm: a blood`
        + ` vessel is rasterized at ${sizes.join(' / ')} µm, so ${tier.label} stays quick.`
      : ` for ${cells}, instead of the ${options.pixel_size_um} µm default:`
        + ` cells traced with outlines are rasterized coarser under`
        + ` ${techniqueLabel(options)}, or they run past the server's voxel limit.`);
  }
  if (!changed.length) {
    statusEl.textContent = 'Those cells already use these settings';
    statusEl.className = 'status';
    updateScopeNote();
    return;
  }
  // The outline builds' estimates, asked for side by side before the builds
  // queue one after another (each build is held to its own; addToScene).
  const outlined = changed.filter((r) => {
    const o = normalizeRender(r.render);
    return CURVE_METHODS.has(o.method) && o.pixel_size_um < curvePixelFor(r.summary);
  });
  if (outlined.length) {
    statusEl.textContent = `Estimating ${outlined.length} outline build(s)…`;
    await Promise.all(outlined.map((r) => estimates.get(r, normalizeRender(r.render))));
  }
  statusEl.textContent = `Rebuilding ${changed.length} cell(s)…`;
  const failed = [];
  const hidden = [];
  // One after another, the rest listed in the render queue as waiting.
  const run = changed.length > 1
    ? loadStrip().begin(changed.length, { verb: 'Rebuilding', first: 'asking the server', waiting: waitingTasks(changed) })
    : null;
  const epoch = stopEpoch;
  try {
    for (const record of changed) {
      // Stop pressed: the cells not started are left as they are, set and not built.
      if (stopEpoch !== epoch) break;
      renderer.removeMesh(record.key);
      const result = run ? await drawAsTask(run, record, { frame: false }) : await addToScene(record, { frame: false });
      if (result === 'failed') failed.push(record);
      if (result === 'hidden') hidden.push(record);
    }
  } finally {
    run?.end();
  }
  renderNeuronListWhenIdle();
  updateScopeNote();
  persist();
  // Stopped: the status line says what Stop did (stopEverything), not "rebuilt".
  if (stopEpoch !== epoch) return;
  if (failed.length) {
    // addToScene said why on the banner over the render; do not say "rebuilt" over it.
    statusEl.textContent = `Rebuilt ${changed.length - failed.length} of ${changed.length} `
      + `cell(s); ${describeCells(failed)} failed — see the message over the render`;
    statusEl.className = 'status error';
    return;
  }
  // A cell whose surface and wireframe are hidden is set, not built (the render audit's §2c).
  const later = hidden.length
    ? `${describeCells(hidden)}: surface hidden, built when it or its wireframe is shown (keys 3 to 5, or Display)` : '';
  statusEl.textContent = hidden.length === changed.length ? `Set ${later}`
    : `Rebuilt ${changed.length - hidden.length} cell(s)${later ? `; ${later}` : ''}`;
  // Held from the busy line: the layers fetched ahead (skeleton, annotations) can still be
  // arriving, and each wrote its "skeleton…" and "ready" over this (a cold server, 2.158.0).
  // "Rebuilt" too since 2.198.0: it was lost the same way (check_app namedrenders, 2.196.0).
  holdStatusLine();
}

/**
 * Whether Apply may build `records` under the panel's `options`: true unless an
 * outline build among those it would change needs more than half the server's
 * memory for builds (renderestimate.js heavyEntries) and the person, asked in the
 * window `askIn` sits in with what the server is building now (/api/health),
 * says no (2.71.0, for Outline detail's 0.0125 µm at Expert).
 */
async function heavyBuildsAgreed(records, options, askIn) {
  const focus = speedKinds().focus;
  const planned = records.map((r) => {
    const own = speedTierForCell(options, r.summary, focus);
    return {
      r, o: normalizeRender({
        ...keptHybrid(own, r.summary), color_by_strata: r.render.color_by_strata,
        ...(speedTierPixel(own, r.summary) ? { pixel_size_um: speedTierPixel(own, r.summary) } : {}),
      }),
    };
  }).filter(({ r, o }) => CURVE_METHODS.has(o.method)
    && (effectiveSignature(r.render) !== effectiveSignature(o) || !!r.drawFailed));
  if (!planned.length) return true;
  statusEl.textContent = `Estimating ${planned.length} outline build(s)…`;
  const answers = await Promise.all(planned.map(({ r, o }) => estimates.settled(r, o)));
  const entries = planned.map(({ r }, i) => ({ name: `c${r.id}`, estimate: answers[i] }));
  if (!heavyEntries(entries).length) return true;
  let load = null;
  try {
    load = (await api.health())?.builds ?? null;
  } catch {
    // The question says the server did not say.
  }
  const view = askIn?.ownerDocument?.defaultView ?? window;
  return view.confirm(heavyBuildQuestion(entries, load));
}

// -- scene -----------------------------------------------------------------

/**
 * Whether Settings → Rendering says to leave a cell unbuilt when its settings cannot build
 * it ("expert render mode" until 2.86.0): render settings are built exactly as set, and a
 * cell they cannot build is left failed with the settings marked, instead of built with
 * settings that work.
 */
function isExpert() {
  if (settings) return settings.expert;
  try { return expertRender(window.localStorage); } catch { return false; }
}

/** How a person's Restore builds the session's cells (Settings → Rendering): 'off', 'own' or 'all'. */
function restoreMode() {
  if (settings) return settings.restoreMode;
  try { return restoreDefaults(window.localStorage); } catch { return 'off'; }
}

/**
 * How IPL depth is measured (Settings): `normal`, along the layers' normals (the
 * default), or `column`, straight along Z as MATLAB did.  One choice for the
 * whole page: the Stratification tab, its files, Color by IPL depth, Clip IPL
 * and a clipped export all measure the same way.
 */
function currentIplMethod() {
  if (settings) return settings.iplMethod;
  try { return iplMethod(window.localStorage); } catch { return iplMethod(null); }
}

/** The method's words, as the Settings tab names it. */
function iplMethodWords(method = currentIplMethod()) {
  return IPL_METHOD_CHOICES.find(([value]) => value === method)?.[1] ?? method;
}

/**
 * The IPL depth method was switched: what it measured is measured again, the
 * Stratification chart (now, or when its tab is next shown) and every cell
 * drawn with Color by IPL depth or Clip IPL.
 */
async function iplMethodChanged() {
  strataFor = null;
  if (state.view === 'strata') drawStratification();
  const depthDrawn = [...state.neurons.values()].filter((r) => (
    drawsIplDepth(normalizeRender(r.render)) || flatFor(r) === 'warp'));
  // The flattened sheets lie where the method puts them too.
  const sheets = iplFlat ? display?.flattenChanged() : null;
  await rebuildEach(depthDrawn);
  await sheets;
  if (depthDrawn.length) {
    statusEl.textContent = `IPL depth ${iplMethodWords()}: redrew ${describeCells(depthDrawn)}`;
    statusEl.className = 'status';
  }
  if (iplFlat) updateFlatNote();
}

/**
 * Flatten IPL turned on or off (the Display panel, or `why` when the page turned it
 * on or off itself, as a volume is set).  Every cell is drawn again,
 * flattened where its volume has IPL boundary markers, the context sheets with
 * them, and the view framed again unless Held: the cells' Z moves by tens of µm.
 * Turning it on lets go of the selection and the markers, drawn in section
 * coordinates; it waits while annotations are being moved.
 */
async function setIplFlat(on, { why = '' } = {}) {
  on = !!on;
  if (on && moves?.active) {
    display?.syncFlatten(iplFlat);
    flareStatus('Leave move mode (Esc) before flattening the IPL');
    return;
  }
  if (on === iplFlat) { display?.syncFlatten(iplFlat); return; }
  iplFlat = on;
  // What the readout named was in the other frame.
  hovered = null;
  lastPick = null;
  showPickShift(null);
  $('pick-text').textContent = on ? 'Click a flattened cell: its depth from the INL shows here'
    : 'Point at a cell: the nearest annotation shows here';
  clearPositionField(state.source);
  $('pick-location').textContent = 'Location ID —';
  display?.syncFlatten(iplFlat);
  if (on) renderer.clearSelection();
  renderer.clearPivot('flatten');
  // The sheets come beside the cells, and are waited for before the page says it is done.
  const sheets = display?.flattenChanged();
  const records = [...state.neurons.values()];
  statusEl.textContent = `${on ? 'Flattening' : 'Unflattening'} the IPL: drawing ${describeCells(records)}…`;
  statusEl.className = 'status busy';
  await rebuildEach(records);
  await sheets;
  if (records.length && !display?.holdLimits) renderer.resetView();
  await updateFlatNote();
  const skipped = records.filter((r) => on && !volumeHasBoundary(r.source));
  // Flared, so the busy line's "ready" does not take it straight away.
  flareStatus((why || (on ? (flattenWayOf(state.source) === 'tilt'
    ? 'IPL flattened: the volume turned so its IPL is level (tilt; Display panel)'
    : 'IPL flattened: Z is depth from the INL, scaled 1:1 (Display panel)')
    : 'IPL no longer flattened: cells drawn in their volumes\' own Z'))
    + (skipped.length ? `; ${describeCells(skipped)} not flattened (no IPL boundary markers)` : ''));
}

/** A volume's IPL thickness (`/ipl-thickness`), asked once per volume. */
function askIplThickness(source) {
  if (!iplThickness.has(source)) {
    iplThickness.set(source, api.iplThickness(source).catch((error) => {
      iplThickness.delete(source);
      throw error;
    }));
  }
  return iplThickness.get(source);
}

/**
 * `source|way` -> the µm its flattened cells report (`ipl_flatten_um`): a warp's thickness,
 * or where a tilt puts the GCL's plane.
 */
const flatThicknessOf = new Map();
const flatKey = (source, way) => `${source}|${way}`;

/**
 * The flattened view's lines, as the Display panel's note carries them (and a
 * Snapshot's caption did, until 2.192.0): what Z is, and each flattened volume's
 * thickness.  [] when the view is not flattened.
 */
function flatLines({ short = false } = {}) {
  if (!iplFlat) return [];
  const sources = [...new Set([...state.neurons.values()].map((r) => r.source))];
  if (!sources.length) sources.push(state.source);
  const lines = [];
  const ways = new Set(sources.filter((s) => volumeHasBoundary(s)).map((s) => flattenWayOf(s)));
  if (!ways.size || ways.has('warp')) {
    lines.push(short
      ? 'Z = depth from the INL x the median IPL thickness along the normals, 1:1.'
      : `Flattened IPL: Z = depth from the INL (measured ${iplMethodWords()}) `
        + 'x the volume\'s median IPL thickness along the normals; X/Y:Z 1:1.');
  }
  if (ways.has('tilt')) {
    lines.push(short
      ? 'Tilt: the volume turned, rigid, so its IPL\'s fitted plane is level, the INL\'s at Z = 0.'
      : 'Flattened IPL by tilt: the volume turned, rigid, so the plane fitted through its INL and GCL '
        + 'markers is level, the INL\'s plane at Z = 0; shapes and lengths kept.');
  }
  for (const source of sources) {
    const name = volumeLongName(source);
    if (!volumeHasBoundary(source)) {
      lines.push(`${name}: not flattened (no IPL boundary markers).`);
      continue;
    }
    const way = flattenWayOf(source);
    const t = flatThicknessOf.get(flatKey(source, way));
    if (way === 'tilt') {
      const deg = state.volumes.find((v) => v.name === source)?.ipl_tilt_deg;
      lines.push(`${name}: tilted${deg != null ? ` ${deg.toFixed(2)}°` : ''}; INL plane at Z = 0`
        + `${t != null ? `, GCL plane at Z = ${t.toFixed(2)} µm` : ''}.`);
    } else {
      lines.push(t == null ? `${name}: …` : `${name}: INL at Z = 0, GCL at Z = ${t.toFixed(2)} µm.`);
    }
    // The grid its site admin put on the flat sheets (the volume-alignment plan's stage 3).
    const grid = gridInForce(state.volumes.find((v) => v.name === source), way);
    if (grid) {
      lines.push(short ? `${name}: a ${grid.nx} × ${grid.ny} grid moves cells up or down (the drawing only).`
        : `${name}: a ${grid.nx} × ${grid.ny} grid its site admin set moves the sheets, and the cells between `
          + 'them, up or down where the markers lay them wrong; the drawing only, IPL depth is measured as before.');
    }
  }
  return lines;
}

/** What the note under Flatten IPL adds to `flatLines`: what a flattened cell does not draw. */
const FLAT_HIDDEN = 'Rings, markers and arrows are not drawn while flattened (they sit in sections).';

/** The Display panel's note under Flatten IPL, once each shown volume's thickness is known. */
async function updateFlatNote() {
  const note = () => (iplFlat ? [...flatLines({ short: true }), FLAT_HIDDEN] : []);
  display?.setFlattenNote(note());
  if (!iplFlat) return;
  const sources = new Set([...state.neurons.values()].map((r) => r.source));
  if (!sources.size) sources.add(state.source);
  for (const source of sources) {
    const key = flatKey(source, 'warp');
    if (!volumeHasBoundary(source) || flattenWayOf(source) !== 'warp' || flatThicknessOf.has(key)) continue;
    try {
      const t = await askIplThickness(source);
      if (t?.normal_um?.median != null) flatThicknessOf.set(key, t.normal_um.median);
    } catch { /* the note says … for it */ }
  }
  display?.setFlattenNote(note());
}

/**
 * A cell's surface drawn again as it is (`mesh`), painted by its error map (`rgba`, four
 * numbers a vertex; filled or as its wireframe, lit or flat, as the error `look` says) or plain
 * (null), with the cell's own surface, wireframe, Z range, finish, opacity and visibility, and
 * the camera where it was: the error map's `draw`.
 */
function drawErrorSurface(record, mesh, rgba, look = null) {
  const d = normalizeDisplay(record.display);
  const camera = renderer.cameraState();
  renderer.setMesh(record.key, mesh, rgba
    ? { vertexColors: rgba, opacity: record.opacity, material: materialSpec(lookFinish(look, d.material)) }
    : { color: record.color, opacity: record.opacity, material: materialSpec(d.material) });
  const parts = rgba ? surfaceParts(look, { surface: d.showSurface, wire: d.showWireframe })
    : { surface: d.showSurface, wire: d.showWireframe };
  renderer.setSurface(record.key, parts.surface);
  renderer.setWireframe(record.key, parts.wire);
  renderer.setZHide(record.key, zHideOf(record, d));
  renderer.setWireframeStyle(record.key, {
    color: d.wireframeColor || record.color, opacity: d.wireframeOpacity,
  });
  renderer.setStyle(record.key, { visible: record.visible });
  renderer.restoreCamera(camera);
}

/** Why the server would measure another surface than the one drawn, or '' when it measures this one. */
function errorMapBlocked(record, options) {
  if (flatFor(record)) return 'Not while the view is flattened on the IPL (Display): the server measures the cell as it lies.';
  if (drawsIplDepth(options)) {
    return 'Not while the surface is cut or colored on the IPL (Clip IPL, Color by IPL depth): the server measures '
      + 'the whole surface. Turn those off to see its error map.';
  }
  return '';
}

/**
 * Build (or fetch from this tab's cache) a cell's surface and put it, its
 * extras and its styling on screen.  Answers `'drawn'`, `'failed'` (the error
 * is on screen) or `'skipped'` (the cell went, was loaded again, or a newer
 * draw of it took over), so a caller that reports "rebuilt N cells" can count.
 * `extrasEarly` asks for the extras' data once the server has taken the build, beside
 * it, rather than once the surface is drawn (`fetchExtrasEarly`); they are drawn with
 * the surface either way.
 *
 * A build that fails because of its settings (renderfallback.failureOf) is built
 * again with the next settings that may draw the cell, and the cell keeps the
 * first that does (`fallBack`), unless Settings leaves such a cell unbuilt or the cell is
 * to be built as set once ("Build as I set it"): then it is left failed, and the
 * Render panel marks its settings.
 */
async function addToScene(record, options = {}) {
  if (options.progress) return drawToScene(record, options);
  // A draw no load or batch tracks (a setting changed, Undo, Update from Viking) is a
  // line of the render queue of its own once the server is asked; one this tab's cache
  // answers says nothing.
  const task = lazyTask(record);
  let result = 'failed';
  try {
    result = await drawToScene(record, { ...options, progress: task });
    return result;
  } finally {
    task.end(result);
  }
}

/**
 * A render queue handle that opens its line only when it is first told a stage other
 * than 'drawing' (loadprogress.js): `stage`, `job`, `name` as a run's cell has them, and
 * `end(result)` with addToScene's answer.  `verb`, `suffix` and `first` as `begin` takes them.
 */
function lazyTask(record, { verb = 'Rebuilding', noun = 'cell', suffix = '', first = 'asking the server' } = {}) {
  let run = null;
  let cell = null;
  const open = () => {
    if (!cell) {
      run = loadStrip().begin(1, { verb, noun, suffix, first });
      cell = run.cell(record.id, record.key);
      cell.name(record.summary?.label);
    }
    return cell;
  };
  return {
    name() {},
    stage(text) { if (cell || text !== 'drawing') open().stage(text); },
    job(job) { open().job(job); },
    end(result) {
      if (!cell) return;
      cell.done(result !== 'failed', { gone: result === 'skipped' });
      run.end();
    },
  };
}

/**
 * Draw `record` as a task of `run` (a load, a restore, a batch of rebuilds): its line
 * starts now and ends with the draw, however it ends.  Answers addToScene's answer.
 */
async function drawAsTask(run, record, options = {}) {
  const cell = run.cell(record.id, record.key);
  cell.name(record.summary?.label);
  let result = 'failed';
  try {
    result = await addToScene(record, { ...options, progress: cell });
    return result;
  } finally {
    cell.done(result !== 'failed', { gone: result === 'skipped' });
  }
}

/** `records` as a run's waiting tasks (loadprogress.js `begin`). */
const waitingTasks = (records) => records.map((r) => ({ id: r.id, key: r.key, label: r.summary?.label }));

async function drawToScene(record, {
  frame = true, progress = null, framing = null, extrasEarly = false, load = null,
} = {}) {
  // A batch that took its cells before one was unloaded (Apply to all, Copy to)
  // reaches that cell with nothing left to draw it into: its load generation is
  // 0 and so is the one it would compare with, so nothing below would stand down.
  if (!state.neurons.has(record.key)) return 'skipped';
  const verbatim = isExpert() || !!record.verbatimOnce;
  record.verbatimOnce = false;
  let options = normalizeRender(record.render);
  // The load this draw belongs to.  If the cell is loaded again meanwhile
  // (a Registration checkbox, Update from Viking), that load draws it, and
  // this draw stands down rather than land its old surface last.
  const gen = loadGeneration(record.key);
  const sameLoad = () => loadGeneration(record.key) === gen;
  // And the newest draw of it: Apply pressed again while this build is still
  // running starts another, which retires this one -- the older build used to
  // be able to land last.
  const drawn = draws.begin(record.key);
  // And the server's build of it: the older draw's is let go of now, not at its next poll
  // (cellbuilds.js); Stop ends this one.
  const build = cellBuilds.begin(record.key);
  // A draw no load asked for (a rebuild): the cell is no longer a load's to drop on Stop.
  if (!load) for (const cells of loadsUnderway) cells.delete(record.key);
  const current = () => sameLoad() && draws.current(record.key, drawn) && !build.signal.aborted;
  let early = null;
  let waiting = null;
  // Once the server has taken the build, which it runs in a process of its own:
  // asked beside the estimate or the build's start, the outlines (0.5 s of the
  // service's Python on c1178) held up a Hybrid's estimate from 0.17 to 1.05 s
  // and its start from 0.15 to 1.2 s (production, 2026-10-20).  Not by a draw
  // already retired: its requests would name the copy that replaced it.
  const askExtras = () => {
    if (extrasEarly && !early && current()) early = fetchExtrasEarly(record);
  };

  /**
   * The surface left unbuilt while hidden (obtain's `deferred`): what the cell shows is
   * drawn as with a surface, and the surface is built once it or its wireframe shows
   * (onStateChange).  A surface of other settings or another load is taken off, so it
   * never shows in its place.  Answers 'hidden'.
   */
  const deferSurface = async () => {
    record.surfaceDeferred = true;
    renderer.removeMesh(record.key);
    renderer.removePoints(waitingKey(record));
    // An error said about the settings before does not hold for these, which are not built.
    clearRenderError(record);
    record.renderFailure = null;
    await refreshExtras(record, { early });
    if (!current()) return 'skipped';
    fetchLayersAhead(record);
    renderer.setStyle(record.key, { visible: record.visible });
    // Framed as a build that drew no surface is, on what it left shown.
    if (record.visible && !restoring && !display?.holdLimits && renderer.seesAnything() === false
        && renderer.showsCell(record.key)) {
      renderer.resetView();
      if (framing) {
        framing.done = true;
        framing.camera = renderer.cameraState();
      }
    }
    persist();
    return 'hidden';
  };

  /**
   * The surface for `asked` (this tab's cache, else the server) as
   * `{ mesh, options, fetched }`, or null once this draw is retired.  Throws
   * what the build threw.  `options` are what was built: an outline raster too
   * fine for the cell is built at the finest size that fits it (the server's
   * estimate), unless the cell is built as set.
   */
  const obtain = async (asked) => {
    let opts = asked;
    // A surface cut or colored by IPL depth is the page's depth method's (never the cell's
    // option), and so is one drawn on the flattened IPL, the view's.
    const depthMethod = currentIplMethod();
    const flat = flatFor(record);
    const grid = flat ? gridTokenOf(record.source) : '';
    let cacheKey = meshCacheKey(record, effectiveSignature(withIplMethod(opts, depthMethod, flat, grid)));
    let mesh = meshCache.get(cacheKey);
    // Neither the surface nor its wireframe shows (keys 1 and 2, or Display): it is not
    // estimated, built or downloaded until one does (the render audit's §2c).  One this
    // tab holds costs nothing, and is drawn hidden as before.
    if (!mesh && !wantsSurface((state.neurons.get(record.key) ?? record).display)) return { deferred: true, options: opts };
    if (!mesh && !verbatim && CURVE_METHODS.has(opts.method)) {
      // Held to the server's estimate before anything is built: a Voxel size too
      // fine for this cell is built at the finest that fits it, and a notice says so.
      progress?.stage('estimating the build');
      if (await fitPixelFor(record, opts, current)) {
        if (!current()) return null;
        opts = normalizeRender(state.neurons.get(record.key).render);
        cacheKey = meshCacheKey(record, effectiveSignature(withIplMethod(opts, depthMethod, flat, grid)));
        mesh = meshCache.get(cacheKey);
      }
      if (!current()) return null;
    }
    if (mesh) return { mesh, options: opts, fetched: false };
    waiting ??= showWaitingPoints(record, current, framing);
    progress?.stage('queued on the server');
    mesh = await api.mesh(record.source, record.id, withIplMethod(opts, depthMethod, flat, grid), {
      alive: current, signal: build.signal, page: PAGE_ID, order: drawn,
      onSubmitted: askExtras,
      onStatus: progress ? (job) => progress.job(job) : undefined,
    });
    // The cell may have been unloaded while the server built this mesh --
    // easy to hit when a long build has the single worker queued up.
    // Adding the mesh now would strand a ghost in the scene with no row
    // left to remove it (seen 2026-08-31: a Temporal cell's mesh survived
    // its own ✕ and was mistaken for RC2's c1).  Or loaded again, and this
    // mesh is of the copy before.  Either way it is neither drawn nor kept.
    if (!current()) return null;
    meshCache.set(cacheKey, mesh);
    // The cell was loaded as other data since its earlier surfaces were built.
    dropOtherCopies(meshCache, record);
    return { mesh, options: opts, fetched: true };
  };

  try {
    let got = null;
    let failure = null;
    let thrown = null;
    try {
      got = await obtain(options);
      if (!got) return 'skipped';
      if (got.deferred) return await deferSurface();
      record.surfaceDeferred = false;
      if (!got.mesh.n_faces) failure = failureOf({ empty: true });
    } catch (error) {
      if (error?.aborted) return 'skipped';
      failure = failureOf({ error });
      // Not the settings' (the network, a restart): said below, as it always was.
      if (!failure) throw error;
      thrown = error;
    }
    let exhausted = false;
    if (failure && !verbatim) {
      const failed = got?.options ?? options;
      const fell = await fallBack(record, failed, failure, obtain, current, progress);
      if (!fell) return 'skipped';
      if (fell.got) {
        got = fell.got;
        failure = null;
        thrown = null;
      } else {
        exhausted = true;
        options = failed;
      }
    }
    if (failure) {
      // What the Render panel marks while the controls hold these very settings.
      record.renderFailure = {
        ...failure, signature: effectiveSignature(got?.options ?? options), exhausted,
      };
      updateMethodControls();
    }
    if (thrown) {
      fail(thrown);
      showRenderError(record, options,
        thrown instanceof ApiError ? thrown.detail : String(thrown.message || thrown),
        { failure, exhausted, error: thrown });
      return 'failed';
    }
    options = got.options;
    const { mesh, fetched } = got;
    progress?.stage('drawing');
    if (!mesh.n_faces) {
      // Disc techniques draw nothing from annotations no link joins; Closed curve
      // smooths away anything narrower than about two voxels (renderfallback.js).
      statusEl.textContent =
        `c${record.id} produced no mesh with the "${options.method}" method`;
      statusEl.className = 'status error';
      const makeup = makeupText(record.summary);
      showRenderError(record, options, 'the build produced an empty mesh'
        + (makeup ? ` from ${makeup}` : '')
        + (options.method === 'closedcurve' && !exhausted
          ? ' (everything in it is one section thick or narrower than about two voxels)'
          : ''), { failure, exhausted });
    } else {
      clearRenderError(record);
      record.renderFailure = null;
    }
    // A Fine voxel that was typed and came out coarser (the whole-cell grid's
    // floor or one of its budgets): the mesh says which it used, and why.
    const fine = fetched ? fineVoxelNotice(`c${record.id}`, mesh, options) : null;
    if (fine) showRenderNotice(fine.headline, fine.detail);
    const d0 = normalizeDisplay(record.display);
    renderer.setMesh(record.key, mesh, {
      color: record.color, opacity: record.opacity, material: materialSpec(d0.material),
    });
    // The thickness a flattened surface was scaled by (a tilt's: where its GCL plane lies), and
    // how it was laid flat, for the readout, the files and the note.
    record.flatThickness = mesh.ipl_flatten_um ?? null;
    record.flatBy = mesh.ipl_flatten_by ?? (record.flatThickness != null ? 'warp' : null);
    record.flatTilt = mesh.ipl_flatten_tilt_deg ?? null;
    record.flatGrid = mesh.ipl_flatten_grid ?? null;
    if (record.flatThickness != null) flatThicknessOf.set(flatKey(record.source, record.flatBy), record.flatThickness);
    // Whichever draw puts the surface on screen ends the waiting points, the
    // one that made them or not: a draw that hit this tab's cache has none of
    // its own, and the retired build before it left its points for this draw to
    // clear.
    renderer.removePoints(waitingKey(record));
    renderer.setSurface(record.key, d0.showSurface);
    renderer.setWireframe(record.key, d0.showWireframe);
    // removeAll forgets a cell's Z range; its display settings hold it.
    renderer.setZHide(record.key, zHideOf(record, d0));
    // setMesh builds the wire child at the cell color and full opacity;
    // restore the panel's own wireframe styling on every rebuild.
    renderer.setWireframeStyle(record.key, {
      color: d0.wireframeColor || record.color, opacity: d0.wireframeOpacity,
    });
    // The load's one early framing (showWaitingPoints) when this surface is the
    // first thing of it on screen: one from a cache comes inside the waiting
    // points' delay, so no cloud framed the view before it.  Until something
    // does, a fresh page's camera sits on its own target at the origin, where a
    // drag has nothing to turn about.
    if (framing && !framing.done) {
      framing.done = true;
      renderer.resetView();
      framing.camera = renderer.cameraState();
    }
    askExtras();  // a surface this tab had: asked now, side by side
    await refreshExtras(record, { early });
    // What the show presets draw and this draw did not ask for (the skeleton, mostly),
    // asked for while nothing else is, so a preset draws at once (2.126.0).
    fetchLayersAhead(record);
    // After refreshExtras, so the freshly built synapse and skeleton objects
    // inherit the neuron's visibility rather than defaulting to shown.
    renderer.setStyle(record.key, { visible: record.visible });
    // The error map (2.82.0): a cell that shows one paints this surface from its map, or measures it.
    if (mesh.n_faces && current()) {
      const blocked = errorMapBlocked(record, options);
      const flat = flatFor(record);
      errorMap?.surfaceDrawn(record, mesh, withIplMethod(options, currentIplMethod(), flat,
        flat ? gridTokenOf(record.source) : ''), {
        measurable: !blocked, reason: blocked,
      });
    }
    // A surface landing in a view that shows nothing of any cell frames it, as
    // Reset view would: a fresh page's camera at the origin, a load into a list
    // that already held a row (only a first load framed), a cell whose first build
    // came back empty and was then built (Temporal c162392, 2026-10-21: built, in
    // the scene, out of sight until Reset view).  A view that shows anything stays
    // where it is, so does one Held (Display), and a restore decides its own.
    // A build that made no surface is framed the same way on what it left shown
    // (the cell's rings, nodes or skeleton, which Reset view's bounds hold), and
    // nothing moves when it left nothing: built empty, a cell loaded beside another
    // stayed off screen with only those drawn.
    if (record.visible && !restoring && !display?.holdLimits && renderer.seesAnything() === false
        && (mesh.n_faces || renderer.showsCell(record.key))) {
      renderer.resetView();
      if (framing) {
        framing.done = true;
        framing.camera = renderer.cameraState();
      }
    }
    // Directly, not via requestAnimationFrame: rAF never fires in a hidden
    // document, so a neuron loaded in a background tab would never be framed.
    // Suppressed when re-rendering an existing neuron or restoring a session,
    // either of which would otherwise throw away the user's camera.
    if (frame && renderer.meshes.size === 1 && !display?.holdLimits) renderer.resetView();
    persist();
    return mesh.n_faces ? 'drawn' : 'failed';
  } catch (error) {
    // The user unloaded the cell mid-build, or a newer draw took over: their
    // own action, not an error.
    if (error?.aborted) return 'skipped';
    fail(error);
    showRenderError(record, options, error instanceof ApiError ? error.detail : String(error.message || error),
      { downloaded: error instanceof DownloadFailedError, error });
    return 'failed';
  } finally {
    build.end();
    if (draws.current(record.key, drawn)) {
      // The newest draw of the cell ends however it ends, and no later draw is
      // left to clear the points, so it clears them whether it made them or
      // not (a cache hit after a retired build makes none).
      waiting?.stop();
      renderer.removePoints(waitingKey(record));
    } else {
      // A newer draw of this cell is under way (or the cell is gone, and
      // forgetDrawn has cleared them): the points are that draw's cue now.
      waiting?.stop({ keepPoints: true });
    }
  }
}

/**
 * The renderer's key for a cell's waiting points.  One per cell, not per draw:
 * whichever draw of the cell is the newest owns them, so a draw that puts a
 * surface on screen, and `forgetDrawn`, clear them by this key.
 */
const waitingKey = (record) => `${record.key}|waiting`;

// How long a build may take before its cell's annotations stand in for it.
// A surface the server has cached comes back well inside this, so a cached
// cell never flashes points first.
const WAITING_POINTS_DELAY_MS = 600;

/**
 * While a cell's surface is being built, its annotations as points in the
 * cell's color, so the viewport shows where the cell is and roughly its
 * shape instead of nothing (decision 1 of the load-progress plan,
 * 2026-10-07).  Only for a cell with no surface on screen yet -- a rebuild
 * keeps showing the old surface -- and gone the moment the build ends,
 * however it ends.  The node list fetched here is the one picking uses, so
 * the request is not wasted.
 */
function showWaitingPoints(record, current, framing = null) {
  const key = waitingKey(record);
  let stopped = false;
  const timer = setTimeout(async () => {
    if (stopped || !record.visible || renderer.meshes.has(record.key)) return;
    try {
      const nodes = await nodesFor(record);
      if (stopped || !current() || renderer.meshes.has(record.key)) return;
      const rgb = hexToUnitRgb(record.color);
      const xyz = [];
      const colors = [];
      for (const n of nodes) {
        if (!n.xyz_um) continue;
        xyz.push(n.xyz_um[0], n.xyz_um[1], n.xyz_um[2]);
        colors.push(rgb[0], rgb[1], rgb[2]);
      }
      renderer.setPoints(key, xyz, colors, { size: 2 });
      // Hidden while its annotations were on their way: drawn, but not shown.
      if (!record.visible) renderer.setStyle(key, { visible: false });
      // A first load frames only at its end; its first cloud is framed now,
      // with whatever has landed, so it is on screen.  Once per load, so the
      // camera does not swing per cell.
      if (framing && !framing.done) {
        framing.done = true;
        renderer.framePoints(key);
        framing.camera = renderer.cameraState();
      }
    } catch (error) {
      console.warn(`no waiting points for c${record.id}:`, error);
    }
  }, WAITING_POINTS_DELAY_MS);
  return {
    stop({ keepPoints = false } = {}) {
      stopped = true;
      clearTimeout(timer);
      if (!keepPoints) renderer.removePoints(key);
    },
  };
}

/**
 * Is the camera still where a load put it (`framing.camera`, or the saved view
 * a restore put up)?  Yes too when the load put up nothing, so its end frames
 * the scene as it always has.  A view the person moved while the cells came in
 * is theirs, and the load's end leaves it there.
 */
function viewUntouched(reference) {
  return !reference || sameCamera(renderer.cameraState(), reference);
}

/** '#rrggbb' as three 0-1 numbers; mid gray for anything else. */
function hexToUnitRgb(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || ''));
  return m ? [1, 2, 3].map((i) => parseInt(m[i], 16) / 255) : [0.6, 0.6, 0.6];
}

const nodesCache = new Map();
// key -> the `/nodes` request of the cell's current load, which every asker shares
// (the waiting points, a pick, a draw's extras), answered or not: see askNodes.
const nodesAsked = new Map();
// key -> Location ID -> the IDs it is linked to (the cell's own annotations).
const edgesCache = new Map();
// key -> closed-curve outlines ([] for a cell traced only as discs).
const outlinesCache = new Map();
// key -> { params, wire }: the last annotation wireframe fetched, so a display
// change elsewhere on the cell does not fetch it again.
const annoWireCache = new Map();

/**
 * A cell's `name` extra ('nodes', 'outlines', 'skeleton') for the copy the tab holds now:
 * the one kept from an earlier load at the same state (a Registration switch back to a
 * setting already drawn, the Undo of an unload, an Update that found nothing changed),
 * else `send()`'s, kept when no load of the cell can have changed it (appcore `keptRequest`).
 */
function askKept(record, name, send) {
  return keptRequest(keptExtras, name, {
    live: () => state.neurons.get(record.key) ?? null,
    loads: () => loadsOf(record.source, record.id),
    send,
  });
}

/**
 * The cell's soma, thick and thin annotations (2.129.0; cellparts.js), kept per threshold
 * (`askKept`): `thickUm` null is the cell's own.
 */
function askParts(record, thickUm) {
  return askKept(record, `parts|${thickUm ?? 'auto'}`,
    () => api.parts(record.source, record.id, thickUm === null ? {} : { thick_um: thickUm }));
}

/** A cell's closed-curve outlines, kept or asked for (`askKept`). */
function askOutlines(record) {
  return askKept(record, 'outlines', () => api.closedCurves(record.source, record.id));
}

/** A cell's skeleton, kept or asked for (`askKept`). */
function askSkeleton(record) {
  return askKept(record, 'skeleton', () => api.skeleton(record.source, record.id));
}

/**
 * One synapse type's markers at a size and shape, kept or asked for (`askKept`).  They
 * were asked for again on every redraw of the cell before 2.60.0: a color, an opacity or
 * another layer's toggle waited on the server for markers the tab already had.
 */
function askSynapseMesh(record, type, opts) {
  const flat = flatParams(record.source);
  const name = `synapses|${type}|${opts.radius_um}|${opts.shape}|${JSON.stringify(flat)}`;
  return askKept(record, name, () => api.synapseMesh(record.source, record.id, type, { ...opts, flat }));
}

/** The annotation wireframe's request, from a cell's display settings. */
function annoWireParams(display) {
  return {
    gain: display.annoWireGain,
    fit: display.annoWireFit,
    size_tolerance: display.annoWireTolerance,
    break_ratio: display.annoWireBreak,
    lines: display.annoWireLines,
    ring_spacing_um: display.annoWireSpacing,
  };
}

/**
 * Whether a volume's cells are section outlines traced from its source's
 * segmentation (webKnossos, 2.99.0) rather than annotations people drew in Viking.
 * `volume` is an entry of `state.volumes`, or a volume's name.
 */
function isTracedVolume(volume) {
  const entry = typeof volume === 'string' ? state.volumes?.find((v) => v.name === volume) : volume;
  return entry?.surface === 'segmentation';
}

/** The name of the source whose segmentation `source`'s cells were traced from ('webKnossos'), else ''. */
function tracedSourceName(source) {
  const entry = state.volumes?.find((v) => v.name === source);
  if (!isTracedVolume(entry)) return '';
  return { webknossos: 'webKnossos' }[entry.kind] ?? entry.kind;
}

/** Whether a cell has closed-curve annotations to draw as outlines. */
function hasClosedCurves(record) {
  const s = record.summary;
  if (!s) return true;  // unknown: ask, the endpoint answers [] cheaply
  return Boolean(s.has_geometry) || (s.n_curve_annotations || 0) > 0;
}

/** Reset view, as its button and the view cube's house do (an undo step of its own). */
function resetViewNow() {
  renderer.resetView();
  display.readCamera();
  pushHistoryNow();
}

/** Show or hide the view cube, in the 3D render and in Render compare; the 3D render's
 * overlay row and notices make room for it. */
function showViewCube(on) {
  viewCube?.setVisible(on);
  compare?.setViewCube(on);
  $('view-render').classList.toggle('with-viewcube', !!on);
}

/** Turn the view to a named viewpoint, as the toolbar's buttons do (an undo step of its own). */
function lookAt(name) {
  renderer.setViewpoint(name);
  display.readCamera();
  pushHistoryNow();
}

/** A cell's closed-curve outlines ([] for one traced only as discs), fetched once. */
async function outlinesFor(record) {
  let outlines = outlinesCache.get(record.key);
  if (!outlines) {
    outlines = hasClosedCurves(record) ? await askOutlines(record) : [];
    outlinesCache.set(record.key, outlines);
  }
  return outlines;
}

/**
 * Send the requests `refreshExtras` will make for `record`, now, while its surface
 * builds: the annotations, the outlines, the skeleton and the annotation wireframe
 * its display draws (`extrasWanted`) and the caches do not hold.  A manual move's
 * Apply used to ask for them one after another once the moved copy's surface was
 * drawn: 1.1 to 1.3 s more per Apply of Inferior c1178 on production (2026-10-20),
 * where a 4.6 to 7.3 s build hides all of them.  A Registration switch and Update
 * from Viking draw a new copy the same way.  Answers the pending requests, for
 * `refreshExtras`'s `early`.  The copy each request names is the one the tab holds
 * now (api.js `withCopy`), the copy this draw is of.
 */
function fetchExtrasEarly(record) {
  const display = normalizeDisplay(record.display);
  const wanted = extrasWanted(display, normalizeShiftDisplay(record.display),
    { hasCurves: hasClosedCurves(record) });
  const params = annoWireParams(display);
  const caches = extraCaches();
  return startExtras(wanted, {
    nodes: () => askNodes(record),
    outlines: () => askOutlines(record),
    skeleton: () => askSkeleton(record),
    wire: async () => ({
      sig: JSON.stringify(params), data: await api.annotationWire(record.source, record.id, params),
    }),
  }, (name) => caches[name].has(record.key));
}

// -- the show presets' layers, fetched ahead (2.126.0) --------------------------------
// Keys 1 to 5 switch every cell's surface, annotations and skeleton (showpresets.js).
// The annotations were fetched with a cell's first draw since 2.103.0 (they are on); the
// skeleton was fetched the first time it was shown: 0.7 s for Inferior c1178 on this Mac,
// where drawing it from data in hand took 13 ms.  So once a cell is drawn its skeleton,
// and its annotations and outlines when its draw did not want them, are asked for, one
// cell at a time, a second after the last draw, and kept as the draw keeps them.  Not
// the annotation wireframe (1.9 MB for c1178, 4.6 MB for RPC1 c2628, 0.1 to 2.5 s of the
// server's) or the synapse markers (1.4 MB for c1178's postsynapses, per size and shape):
// the presets do not show them.  Not on the flattened IPL, whose skeleton is its own.
const aheadQueue = [];
let aheadTimer = null;
let aheadRunning = false;
const AHEAD_DELAY_MS = 1000;

function fetchLayersAhead(record) {
  if (!aheadQueue.includes(record.key)) aheadQueue.push(record.key);
  clearTimeout(aheadTimer);
  aheadTimer = setTimeout(runLayersAhead, AHEAD_DELAY_MS);
}

async function runLayersAhead() {
  if (aheadRunning) return;
  aheadRunning = true;
  try {
    while (aheadQueue.length) {
      const key = aheadQueue.shift();
      const record = state.neurons.get(key);
      if (!record || flatFor(record) || loadsOf(record.source, record.id).running) continue;
      const gen = loadGeneration(key);
      const caches = extraCaches();
      const pending = startExtras({ nodes: true, outlines: hasClosedCurves(record), skeleton: true }, {
        nodes: () => askNodes(record),
        outlines: () => askOutlines(record),
        skeleton: () => askSkeleton(record),
      }, (name) => caches[name].has(key));
      await adoptExtras(pending, caches, key, () => loadGeneration(key) !== gen);
    }
  } finally {
    aheadRunning = false;
  }
}

/**
 * Show a preset on every loaded cell (showpresets.js, 2.126.0): its surface, its
 * annotations and its skeleton as the preset says, everything else as it was.  One Undo
 * step; drawn from the layers fetched ahead.
 */
async function applyShowPreset(preset) {
  const records = [...state.neurons.values()];
  if (!records.length) {
    flareStatus('Load a cell first: keys 1 to 5 choose what the loaded cells show');
    return;
  }
  const changes = presetChanges(preset);
  const redraw = [];
  // An undo step of its own, as Reset view's: a change still in the merge window is
  // one before it, and presses in quick succession are a step each, not one drag.
  pushHistoryNow();
  for (const record of records) {
    const { changed, refetch } = setDisplay(record.key, changes);
    if (!changed) continue;
    renderer.setSurface(record.key, changes.showSurface);
    if (refetch) redraw.push(record);
  }
  persist();
  pushHistoryNow();
  statusEl.textContent = presetStatus(preset, records.length);
  statusEl.className = 'status';
  await Promise.all(redraw.map((record) => refreshExtrasFor(record)));
  renderNeuronListWhenIdle();
}

/** The right-click menu's Show submenu: the presets, the one every cell shows ticked. */
function showPresetItems() {
  const now = presetShown([...state.neurons.values()].map((r) => normalizeDisplay(r.display)));
  return SHOW_PRESETS.map((p) => [`${now === p ? '✓ ' : ''}${p.label} (${p.key})`, () => applyShowPreset(p)]);
}

/** The caches a cell's extras are drawn from, by the names `extrasWanted` gives them. */
function extraCaches() {
  return { nodes: nodesCache, outlines: outlinesCache, skeleton: skeletonCache, wire: annoWireCache };
}

/**
 * Draw a cell's extras (rings, Position shift layer, annotation wireframe, skeleton,
 * the manual moves' arrows, synapses) as its display asks, fetching what the caches
 * do not hold.  `early` is what `fetchExtrasEarly` asked for as the draw began: it is
 * waited for and put in the caches first, so everything below draws from them.
 */
async function refreshExtras(record, { early = null } = {}) {
  const display = normalizeDisplay(record.display);
  // Same races as the mesh in addToScene: every await below can resolve
  // after the cell's ✕ (drawing then would leave orphans) or after the cell
  // was loaded again (what came back is of the copy before).  Nothing fetched
  // then is drawn or kept.
  const gen = loadGeneration(record.key);
  const gone = () => loadGeneration(record.key) !== gen;
  if (early && !(await adoptExtras(early, extraCaches(), record.key, gone))) return;
  // On the flattened IPL, what is drawn in section coordinates is not drawn.
  const flat = flatFor(record);

  if (display.showDiscs && !flat) {
    try {
      // Cached: stroke changes rebuild the rings from the same annotations.
      let nodes = nodesCache.get(record.key);
      if (!nodes) {
        nodes = await askNodes(record);
        if (gone()) return;
        nodesCache.set(record.key, nodes);
      }
      // A closed curve is drawn as its traced outline, not as the circle
      // its stored radius would make.
      let outlines = outlinesCache.get(record.key);
      if (!outlines) {
        outlines = hasClosedCurves(record) ? await askOutlines(record) : [];
        if (gone()) return;
        outlinesCache.set(record.key, outlines);
      }
      if (gone()) return;
      // Color by part (2.129.0): each annotation, ring or outline, in its part's color.
      // Drawn in the annotations' own color when the parts cannot be had.
      let byPart = null;
      if (display.discParts) {
        const parts = await askParts(record, thickAsked(display)).catch((error) => { fail(error); return null; });
        if (gone()) return;
        if (parts) byPart = partColors(parts);
      }
      renderer.setDiscs(record.key, nodes, {
        color: discColorOf(record, display),
        opacity: display.discOpacity,
        stroke: display.discStroke,
        depth: display.discDepth,
        flat: display.discFlat === true,
        through: display.discThrough !== false,
        outlines,
        ringColors: byPart,
        outlineColors: byPart,
      });
    } catch (error) { fail(error); }
  } else {
    renderer.removeDiscs(record.key);
  }

  // The Position shift layer: drawn from the same cached annotations, so it costs
  // a request only the first time they are needed.
  if (flat) shifts?.remove(record);
  else await shifts?.refresh(record, { gone });
  if (gone()) return;

  await refreshDamaged(record, gone);
  if (gone()) return;

  if (display.showAnnoWire && !flat) {
    try {
      const params = annoWireParams(display);
      const sig = JSON.stringify(params);
      let wire = annoWireCache.get(record.key);
      if (wire?.sig !== sig) {
        const fetched = await api.annotationWire(record.source, record.id, params);
        if (gone()) return;
        wire = { sig, data: fetched };
        annoWireCache.set(record.key, wire);
      }
      if (gone()) return;
      renderer.setAnnoWire(record.key, wire.data, {
        color: display.annoWireColor || record.color,
        opacity: display.annoWireOpacity,
        through: display.annoWireThrough !== false,
      });
    } catch (error) { fail(error); }
  } else {
    renderer.removeAnnoWire(record.key);
  }

  if (display.showSkeleton) {
    try {
      // Cached: changing the skeleton's width rebuilds its geometry, and
      // re-fetching identical centerline data to do that would be waste.
      let skeleton;
      if (flat) {
        // On the flattened IPL: the server's flattening, kept by the depth method.
        const method = currentIplMethod();
        const kept = flatSkeletonCache.get(record.key);
        skeleton = kept?.method === method ? kept.data : null;
        if (!skeleton) {
          skeleton = await api.skeleton(record.source, record.id, flatParams(record.source));
          if (gone()) return;
          flatSkeletonCache.set(record.key, { method, data: skeleton });
        }
      } else {
        skeleton = skeletonCache.get(record.key);
        if (!skeleton) {
          skeleton = await askSkeleton(record);
          if (gone()) return;
          skeletonCache.set(record.key, skeleton);
        }
      }
      if (gone()) return;
      renderer.setSkeleton(record.key, skeleton, {
        color: display.skeletonColor || record.color,
        width: display.skeletonWidth,
        opacity: display.skeletonOpacity,
        through: display.skeletonThrough === true,
      });
    } catch (error) { fail(error); }
  } else {
    renderer.removeSkeleton(record.key);
  }
  // The cell's manual moves, an arrow each, the chosen rings ahead of theirs and the
  // skeleton bent to the moves not yet applied (so after the skeleton is drawn).
  moves?.update();

  if (display.showSynapses && record.synapseCounts.length) {
    try {
      // Each type is fetched at its own size and shape, so one type can be a
      // large sphere while another is a fine oval.
      const meshes = await Promise.all(synapseTypeEntries(record).map(async (entry) => {
        const t = typeSettings(display, entry.local_name);
        return {
          type: entry.local_name,
          mesh: t.show
            ? await askSynapseMesh(record, entry.local_name, { radius_um: t.size, shape: t.shape })
            : null,
          // The Viking color for the type, unless overridden.
          color: t.color || SYNAPSE_COLORS[entry.local_name] || rgbCss(entry.color),
          opacity: t.opacity,
          visible: t.show,
        };
      }));
      if (gone()) return;
      renderer.setSynapses(record.key, meshes.filter((m) => m.mesh));
    } catch (error) { fail(error); }
  } else {
    renderer.removeSynapses(record.key);
  }
}

const rgbCss = (rgb) => `rgb(${rgb.map((v) => Math.round(v * 255)).join(',')})`;

// -- the pick readout --------------------------------------------------------
// The upper-left readout names the picked point in microns and in Viking's
// pixel/section space -- with the downsample the view corresponds to, so the
// four numbers paste straight into Viking's Commands → Goto Location -- and
// the Location ID of the nearest annotation, for Annotation → Goto Location
// ID.  A left click on either Viking field copies it; a right click opens it
// for typing or pasting, and Enter takes the view there.

/** An annotation farther than this from the picked point is not "the one". */
const NEAR_ANNOTATION_UM = 5;
/** Up to this many loaded cells have their annotations fetched for a typed point. */
const NEAR_FETCH_CELLS = 12;

let lastPick = null;

function pickScale(record) {
  const source = record?.source ?? state.source;
  return record?.volume?.volume_scale
    ?? state.volumes.find((v) => v.name === source)?.volume_scale ?? [1, 1, 1];
}

/** Micron point -> Viking pixel X, Y and section Z (the inverse of Transforms.scale). */
function vikingFromUm(point, scale) {
  return [point.x / (scale[0] / 1000), point.y / (scale[1] / 1000), point.z / (scale[2] / 1000)]
    .map((v) => Math.round(v));
}

function umFromViking(xyz, scale) {
  return {
    x: (xyz[0] * scale[0]) / 1000, y: (xyz[1] * scale[1]) / 1000, z: (xyz[2] * scale[2]) / 1000,
  };
}

/** Viking's downsample: image pixels per screen pixel, at the view's zoom there. */
function downsampleAt(point, scale, source) {
  // `point` is in the volume's frame; the zoom is read where it is drawn.
  return renderer.umPerPixelAt(renderer.toWorld(point, source)) / (scale[0] / 1000);
}

function formatDownsample(d) {
  if (!Number.isFinite(d) || d <= 0) return '1';
  if (d >= 10) return String(Math.round(d));
  return String(Math.round(d * 10) / 10);
}

/** The position field for `pick`: Viking's, or that of the source its cell was traced from (positionField). */
function positionOf(pick) {
  return positionField(pick.viking, {
    traced: tracedSourceName(pick.source ?? state.source), downsample: formatDownsample(pick.downsample),
  });
}

/** What the position field copies: "X Y Z downsample" for Viking, "X, Y, Z" for webKnossos. */
function vikingText(pick) {
  return positionOf(pick).copy;
}

/** Write `pick` into the position field, the Location ID field shown only where Viking numbers one. */
function writePositionField(pick) {
  $('pick-viking').textContent = positionOf(pick).label;
  syncPickFields(pick.source ?? state.source);
}

/** The position field with no point: "Viking —", or the name of the source a volume was traced from. */
function clearPositionField(source, note = '') {
  $('pick-viking').textContent = `${tracedSourceName(source) || 'Viking'} —${note}`;
  syncPickFields(source);
}

/**
 * The readout's two copyable fields follow the volume the point is in (2.121.0, the
 * user's request of 2026-12-16): for a cell traced from another source (webKnossos)
 * the position is named for that source and says how to use it there, and there is
 * no Location ID field, since its outlines' numbers are this server's alone (the
 * order they were traced in) and no program can look them up.
 */
function syncPickFields(source) {
  const traced = tracedSourceName(source);
  const position = $('pick-viking');
  position.dataset.vikingTitle ??= position.dataset.help;
  helpOn(position, traced
    ? `Where the point is in ${traced}: X, Y and Z in voxels of the dataset's finest resolution, as `
      + `${traced}'s Position box shows them. Click: copy “X, Y, Z” to paste there. Right-click: type or `
      + `paste a ${traced} position, Enter takes the view there.`
    : position.dataset.vikingTitle);
  const input = $('pick-input');
  const editing = !input.hidden && input.dataset.kind === 'location';
  $('pick-location').hidden = Boolean(traced) || editing;
  $('pick-location-sep').hidden = Boolean(traced);
}

/**
 * Where Viking has an annotation that is drawn here at `at` (um): the section
 * correction (`shift_um`) and a manual move (`manual_shift_um`, X, Y and Z) taken
 * back, so the Viking numbers name Viking's own place and section.
 */
function vikingPoint(node, at) {
  const s = node?.shift_um;
  const h = node?.manual_shift_um;
  return {
    x: at.x - (s?.[0] ?? 0) - (h?.[0] ?? 0),
    y: at.y - (s?.[1] ?? 0) - (h?.[1] ?? 0),
    z: at.z - (h?.[2] ?? 0),
  };
}

/** Distance from a point to each annotation's disc; the nearest wins. */
function nearestNode(nodes, point) {
  let best = null;
  for (const n of nodes) {
    const [x, y, z] = n.xyz_um;
    const dxy = Math.max(Math.hypot(x - point.x, y - point.y) - n.radius_um, 0);
    const d = Math.hypot(dxy, z - point.z);
    if (!best || d < best.d) best = { node: n, d };
  }
  return best;
}

/**
 * The cell's annotations from the server, one request for each load of it
 * (`appcore.sharedRequest`): the waiting points asked for them again 0.6 s into a
 * Registration switch, while the answer to the switch's own request waited for the
 * surface to be drawn before it went into the cache.
 */
function askNodes(record) {
  return sharedRequest(nodesAsked, record.key, loadGeneration(record.key),
    () => askKept(record, 'nodes', () => api.nodes(record.source, record.id)));
}

/** Display → Mark damaged sections ticked or not (the box, or a workspace that opens with it). */
function setDamaged(on) {
  damagedOn = !!on;
  $('ctx-damaged').checked = damagedOn;
  for (const record of state.neurons.values()) refreshDamaged(record);
  compare?.setDamaged(damagedOn);
}

/**
 * Display → Mark damaged sections for one cell: its rings and its Registration line,
 * asked of the server once per load of the cell while the box is ticked; taken away
 * when it is not, or on the flattened IPL (the rings are in section coordinates).
 * `gone` is the caller's "the cell was let go or loaded again" (refreshExtras').
 */
async function refreshDamaged(record, gone = null) {
  const gen = loadGeneration(record.key);
  const stale = gone || (() => loadGeneration(record.key) !== gen);
  if (!damagedOn || flatFor(record)) {
    renderer.removeDamaged(record.key);
    showDamagedRows(record);
    return;
  }
  let answer = damagedCache.get(record.key);
  if (!answer) {
    showDamagedRows(record);
    try {
      answer = await sharedRequest(damagedAsked, record.key, gen,
        () => api.damagedSections(record.source, record.id));
    } catch (error) {
      if (stale()) return;
      console.warn(`c${record.id} ${record.source}: damaged sections not asked:`, error);
      showDamagedRows(record, `Damaged sections could not be asked for: ${error?.detail || error?.message || error}`);
      return;
    }
    if (stale()) return;
    damagedCache.set(record.key, answer);
    // Unticked (or flattened) while it was asked: kept for the next time, not drawn.
    if (!damagedOn || flatFor(record)) return;
  }
  if (renderer.damaged.get(record.key)?.userData.from !== answer) {
    renderer.setDamaged(record.key, answer.marks || []);
    const drawn = renderer.damaged.get(record.key);
    if (drawn) drawn.userData.from = answer;
  }
  showDamagedRows(record);
}

/**
 * The Registration section's damaged-sections line of `record`, where its panel is
 * open: what the server said, or `failure`; hidden while the box is unticked.
 */
function showDamagedRows(record, failure = null) {
  for (const row of document.querySelectorAll('.damaged-row')) {
    if (row.dataset.damagedFor === record.key) fillDamagedRow(row, record, failure);
  }
}

/** One damaged-sections line (showDamagedRows), in the page or not yet. */
function fillDamagedRow(row, record, failure = null) {
  row.hidden = !damagedOn;
  row.replaceChildren();
  if (damagedOn) {
    const swatch = document.createElement('span');
    swatch.className = 'damaged-swatch';
    swatch.style.borderColor = DAMAGED_COLOR;
    swatch.setAttribute('aria-hidden', 'true');
    const said = failure ? { text: failure, lines: [] } : damagedText(damagedCache.get(record.key) || null);
    const text = document.createElement('span');
    text.className = 'damaged-text';
    text.textContent = said.text;
    row.append(swatch, text);
    const help = [
      'Display → Mark damaged sections. A damaged section is one the volume\'s slice-to-volume '
        + 'registration was built without (Viking\'s list). Viking\'s section correction gives each '
        + 'its own shift, fitted against the sections either side, and corrects no other section '
        + 'from it, so what an annotation there shows is less sure.',
      'A solid magenta ring is an annotation on one; a dashed ring is a link that skips over it, '
        + 'where no annotation is.',
      ...(said.lines.length ? ['', ...said.lines] : []),
    ];
    setHelp(row, help.join('\n'));
  }
}

async function nodesFor(record) {
  let nodes = nodesCache.get(record.key);
  if (!nodes) {
    // A fetch for a load of the cell that has since been replaced (a manual move
    // applied, a Registration switch) answers with the old copy's annotations:
    // they are not kept, and the current load's are fetched in their place.
    const gen = loadGeneration(record.key);
    nodes = await askNodes(record);
    if (loadGeneration(record.key) !== gen) {
      const now = state.neurons.get(record.key);
      return now ? nodesFor(now) : nodes;
    }
    nodesCache.set(record.key, nodes);
  }
  return nodes;
}

/** The downsample follows the view: recompute it for the point on show. */
function refreshDownsample() {
  if (!lastPick) return;
  lastPick.downsample = downsampleAt(lastPick.point, lastPick.scale, lastPick.source);
  writePositionField(lastPick);
}

/**
 * A readout field written as groups, a space apart: its text is the same, but
 * on a narrow view (the CSS's fold) it wraps between the groups before it
 * breaks one, so "µm 34.78, 186.23, 104.40" stays on one line.
 */
function writeGroups(el, ...groups) {
  el.replaceChildren(...groups.flatMap((text, i) => {
    const span = document.createElement('span');
    span.className = 'pick-group';
    span.textContent = text;
    return i ? [' ', span] : [span];
  }));
}

/** The Location ID field: the ID, then the volume it is numbered in. */
function writeLocationField(field, id, source) {
  writeGroups(field, `Location ID ${id}`, `(${volumeLongName(source)})`);
}

/**
 * How far the section correction or the current transforms moved the annotation
 * under the readout, beside its Location ID: "shift 0.14 µm (+0.12, -0.08)".
 * `node` is the annotation (or null to hide the field).
 */
function showPickShift(node, record) {
  const field = $('pick-shift');
  const sep = $('pick-shift-sep');
  if (!field || !sep) return;
  const layer = node && record ? shifts?.layerOf(record) : null;
  const text = node ? pickShiftText(node, layer && !layer.empty ? layer.pair : null) : null;
  field.hidden = !text;
  sep.hidden = !text;
  if (!text) return;
  field.textContent = text.text;
  helpOn(field, text.title);
}

async function showPick({ point, key, copied }) {
  // The c key copies what the readout shows -- a typed location included --
  // not the renderer's last clicked point.
  if (copied && (lastPick || !point)) { copyPickField('viking'); return; }
  const record = key ? state.neurons.get(key) : null;
  if (record && flatFor(record)) {
    // A point on the flattened IPL has no place in Viking's sections: its Z is depth.
    lastPick = null;
    showPickShift(null);
    const t = record.flatThickness;
    writeGroups($('pick-text'), `${volumeLongName(record.source)} c${record.id}`,
      `µm ${point.x.toFixed(2)}, ${point.y.toFixed(2)}`,
      record.flatBy === 'tilt'
        ? `Z ${point.z.toFixed(2)} µm from the INL plane${t != null ? ` (GCL plane at ${t.toFixed(2)})` : ''}, tilted`
        : `depth ${point.z.toFixed(2)} µm from the INL${t != null ? ` (GCL at ${t.toFixed(2)})` : ''}`);
    clearPositionField(record.source, ' (the IPL is flattened)');
    $('pick-location').textContent = 'Location ID —';
    if (key) selectNeuron(key);
    return;
  }
  const scale = pickScale(record);
  const source = record?.source || state.source;
  const pick = {
    point: { x: point.x, y: point.y, z: point.z }, key, scale, source,
    viking: vikingFromUm(point, scale), downsample: downsampleAt(point, scale, source),
    locationId: null,
  };
  lastPick = pick;
  // The error map's Section view, when open on this cell, goes to the section clicked.
  if (key) errorMap?.pickedAt(key, point);
  showPickShift(null);
  // Structure and Location IDs are numbered per volume -- RC2's c74420 is a
  // ganglion cell, Inferior Monkey's is a child structure of c19698 -- so an
  // ID shown without its volume sent someone to look it up in the wrong one.
  const at = `µm ${point.x.toFixed(2)}, ${point.y.toFixed(2)}, ${point.z.toFixed(2)}`;
  if (record) writeGroups($('pick-text'), `${volumeLongName(record.source)} c${record.id}`, at);
  else $('pick-text').textContent = at;
  writePositionField(pick);
  $('pick-location').textContent = 'Location ID …';
  if (copied) copyPickField('viking');   // the c key
  if (key) selectNeuron(key);

  // The nearest annotation: this cell's, or for a typed point whichever
  // loaded cell of this volume comes closest (their annotations are fetched
  // once and cached; past a dozen cells only the cached ones are searched).
  let best = null;
  let owner = null;
  try {
    if (record) {
      best = nearestNode(await nodesFor(record), point);
      owner = record;
    } else {
      const candidates = [...state.neurons.values()].filter((r) => r.source === state.source);
      const fetchAll = candidates.length <= NEAR_FETCH_CELLS;
      const lists = await Promise.all(candidates.map(async (r) => (
        fetchAll ? nodesFor(r) : (nodesCache.get(r.key) ?? null)
      )));
      candidates.forEach((r, i) => {
        const b = lists[i] ? nearestNode(lists[i], point) : null;
        if (b && (!best || b.d < best.d)) { best = b; owner = r; }
      });
    }
  } catch (error) { fail(error); }
  if (lastPick !== pick) return;        // a newer pick took over meanwhile
  const field = $('pick-location');
  if (best && best.d < NEAR_ANNOTATION_UM) {
    pick.locationId = best.node.id;
    pick.locationSource = owner.source;
    showPickShift(best.node, owner);
    // Section corrections moved this annotation from where Viking stores it;
    // the Viking numbers name Viking's place, so they take the move back.
    if (best.node.shift_um || best.node.manual_shift_um) {
      pick.viking = vikingFromUm(vikingPoint(best.node, point), scale);
      writePositionField(pick);
    }
    writeLocationField(field, best.node.id, owner.source);
    helpOn(field, `Annotation ${best.node.id} of c${owner.id} in ${volumeLongName(owner.source)}, `
      + `${best.d.toFixed(2)} µm from the picked point. `
      + 'Click: copy the ID for Viking → Annotation → Goto Location ID. '
      + 'Right-click: type or paste a Location ID, Enter takes the view there.');
  } else {
    field.textContent = 'Location ID —';
    helpOn(field, 'No loaded annotation within 5 µm of this point. '
      + 'Right-click: type or paste a Location ID, Enter takes the view there.');
  }
}

/**
 * The readout follows the pointer (asked for 2026-10-22): over the 3D render
 * it names the annotation nearest the pointer (`Renderer3D.nearestAnnotation`,
 * hoverpick.js), its cell, Viking X Y Z and Location ID, and nothing is drawn to
 * show which -- selecting is for that.  It is written again only when that
 * annotation changes, so what a click wrote (a selection, a synapse) stays until
 * the pointer reaches another.  The pointer leaving the view leaves the readout as
 * it was, so its fields can be clicked to copy; `c` copies it with the pointer on
 * the view.  A cell's annotations are fetched the first time the pointer is over
 * the view with the cell shown, once for each load of it.
 */
let hovered = null;                 // { key, node } the readout names from the pointer
const hoverAsked = new Map();       // key -> the load of the cell a fetch was sent for

function hoverReadout(clientX, clientY) {
  const found = renderer.nearestAnnotation(clientX, clientY, hoverCells());
  if (!found || (hovered?.key === found.key && hovered.node === found.node)) return;
  const record = state.neurons.get(found.key);
  if (!record) return;
  hovered = { key: found.key, node: found.node };
  showNearestAnnotation(record, found.node);
}

/**
 * Every shown cell whose annotations the page has, as `nearestAnnotation` takes
 * them; a cell's are fetched the first time they are wanted, once for each load.
 */
function hoverCells() {
  const cells = [];
  for (const record of state.neurons.values()) {
    // A flattened cell is drawn on IPL depth, its annotations in sections: none is nearest.
    if (!record.visible || flatFor(record)) continue;
    const nodes = nodesCache.get(record.key);
    if (nodes) {
      cells.push({ key: record.key, nodes, source: record.source });
      continue;
    }
    const gen = loadGeneration(record.key);
    if (hoverAsked.get(record.key) === gen) continue;
    hoverAsked.set(record.key, gen);
    // A fetch that fails is not sent again for this load: the pointer moves every frame.
    nodesFor(record).then(() => {
      hoverAsked.delete(record.key);
      renderer.hoverAgain?.();
    }).catch(() => {});
  }
  return cells;
}

/**
 * Put the point every turn pivots about where the pointer is (P, an armed click,
 * the right-click menu): the middle of the annotation the readout names there, so
 * a process turns about its own axis, or the point drawn there (pivot.js
 * `pivotPlace`).  Nothing there: the status line says so, and a click is still
 * waited for if one was.
 */
function pivotAt(clientX, clientY) {
  const place = pivotAtPointer(renderer, clientX, clientY, hoverCells(), $('viewport').clientHeight);
  if (!place) {
    flareStatus(renderer.pivotArmed ? 'Click on a cell: turns will pivot about that point (P or Esc to stop)'
      : 'Point at a cell and press P: turns will pivot about that point');
    return;
  }
  renderer.setPivot(place.point, { key: place.key });
}

/** The Pivot box, the label under the view cube and the status line follow the pivot. */
function pivotChanged({ on, armed, reason }) {
  const box = $('pivot-toggle');
  box.checked = on || armed;
  box.indeterminate = armed;
  $('pivot-chip').hidden = !on;
  if (!on) hideHelp();
  if (armed) flareStatus('Click the point to turn about (P or Esc to stop)');
  else if (on) flareStatus('Rotating about the ringed point — P, Esc or the label turns it off');
  else if (PIVOT_ENDED[reason]) flareStatus(`Rotating about the middle of the view again: ${PIVOT_ENDED[reason]}`);
  else flareStatus('Rotating about the middle of the view again');
}

/** Write an annotation into the readout as the one nearest the pointer. */
function showNearestAnnotation(record, node) {
  const [x, y, z] = node.xyz_um;
  const point = { x, y, z };
  const scale = pickScale(record);
  // The Viking numbers are Viking's place: the annotation's correction and manual
  // move taken back, as for a selected annotation.
  const pick = {
    point, key: record.key, scale, source: record.source,
    viking: vikingFromUm(vikingPoint(node, point), scale), downsample: downsampleAt(point, scale, record.source),
    locationId: node.id, locationSource: record.source,
  };
  lastPick = pick;
  errorMap?.pickedAt(record.key, point);
  writeGroups($('pick-text'), `${volumeLongName(record.source)} c${record.id}`,
    `µm ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`);
  writePositionField(pick);
  const field = $('pick-location');
  writeLocationField(field, node.id, record.source);
  helpOn(field, `The annotation nearest the pointer, ${node.id} of c${record.id} in `
    + `${volumeLongName(record.source)}, section ${node.z_section}. `
    + 'Click: copy the ID for Viking → Annotation → Goto Location ID. '
    + 'Right-click: type or paste a Location ID, Enter takes the view there.');
  showPickShift(node, record);
}

/** Put a Viking field on the clipboard and say so. */
function copyPickField(kind) {
  const noIds = kind === 'location' ? tracedSourceName(lastPick?.locationSource ?? lastPick?.source) : '';
  if (noIds) {
    statusEl.textContent = `${noIds} has no Location IDs: copy the position (click it, or c) and paste it `
      + `into ${noIds}'s Position box`;
    statusEl.className = 'status';
    return;
  }
  if (kind === 'viking') refreshDownsample();
  const text = kind === 'viking'
    ? (lastPick ? vikingText(lastPick) : '')
    : (lastPick?.locationId ? String(lastPick.locationId) : '');
  if (!text) {
    statusEl.textContent = kind === 'viking'
      ? 'Point at a cell first' : 'No annotation near the pointer';
    statusEl.className = 'status error';
    return;
  }
  // Clipboard access is denied in some contexts (insecure origin, no user
  // gesture); the text stays on screen either way.
  try { navigator.clipboard?.writeText(text).catch(() => {}); } catch { /* shown anyway */ }
  const button = $(kind === 'viking' ? 'pick-viking' : 'pick-location');
  button.classList.add('copied');
  setTimeout(() => button.classList.remove('copied'), 1200);
  // Name the volume: the number means nothing in any other.
  const source = (kind !== 'viking' && lastPick?.locationSource)
    || state.neurons.get(lastPick?.key)?.source || lastPick?.source || state.source;
  const where = volumeLongName(source);
  const traced = kind === 'viking' ? tracedSourceName(source) : '';
  statusEl.textContent = traced
    ? `Copied “${text}” — in ${traced}, paste it into the Position box of ${where}`
    : `Copied “${text}” — in Viking, open ${where} and paste ${kind === 'viking'
      ? 'via Commands → Goto Location' : 'via Annotation → Goto Location ID'}`;
  statusEl.className = 'status';
}

function openPickInput(kind) {
  const input = $('pick-input');
  const button = $(kind === 'viking' ? 'pick-viking' : 'pick-location');
  input.dataset.kind = kind;
  // What is typed is a place in the volume selected now (gotoViking and
  // gotoLocationId both read it that way), so only a pick made in that volume is
  // offered for editing: another volume's numbers would be sent to the wrong place.
  const here = lastPick && (lastPick.locationSource ?? lastPick.source) === state.source
    ? lastPick : null;
  input.value = kind === 'viking'
    ? (here ? vikingText(here) : '')
    : (here?.locationId ? String(here.locationId) : '');
  input.placeholder = kind === 'viking'
    ? positionField([], { traced: tracedSourceName(state.source) }).placeholder : 'Location ID';
  button.hidden = true;
  input.hidden = false;
  input.focus();
  input.select();
}

function closePickInput() {
  const input = $('pick-input');
  const kind = input.dataset.kind;
  input.hidden = true;
  if (kind) $(kind === 'viking' ? 'pick-viking' : 'pick-location').hidden = false;
  syncPickFields(lastPick?.source ?? state.source);
}

/**
 * Take the view to a Viking location typed as "X Y Z" or "X Y Z downsample" (commas are fine
 * too), or in a volume traced from another source to its position "X, Y, Z" (no downsample).
 */
async function gotoViking(text) {
  const traced = tracedSourceName(state.source);
  const parts = text.split(/[\s,;]+/).filter(Boolean).map(Number);
  if (parts.length < 3 || parts.slice(0, 3).some((v) => !Number.isFinite(v))) {
    throw new Error(traced ? `Enter a ${traced} position as X, Y, Z`
      : 'Enter a Viking location as X Y Z or X Y Z downsample');
  }
  // The numbers are Viking's for the volume selected now, which is also where the
  // view flies and where the readout puts them; the last pick's cell may be in another.
  const scale = pickScale(null);
  const point = umFromViking(parts, scale);
  const down = !traced && parts.length > 3 && Number.isFinite(parts[3]) && parts[3] > 0 ? parts[3] : null;
  const umpp = down ? (down * scale[0]) / 1000 : null;
  const distance = umpp
    ? renderer.distanceForUmPerPixel(umpp)
    : renderer.camera.position.distanceTo(renderer.controls.target);
  await renderer.flyTo(renderer.toWorld(point, state.source), { distance });
  if (umpp) renderer.setOrthoUmPerPixel(umpp);
  persist();
  await showPick({ point, key: null });
  statusEl.textContent = `View moved to ${traced || 'Viking'} ${parts.slice(0, 3).map(Math.round).join(traced ? ', ' : ' ')}`
    + (down ? ` at downsample ${formatDownsample(down)}` : '');
  statusEl.className = 'status';
}

/**
 * Take the view to a Viking Location ID: a loaded cell's annotation, or Viking's answer.
 * One of a loaded cell is selected as well, drawn yellow as a triple click on its ring
 * draws it (2026-10-20: Viking's "Show in SBFSEM-tools" and a typed Location ID only
 * moved the view, and the annotation was not marked); one of a cell not loaded is
 * selected once its cell is loaded from the status line's button.
 */
async function gotoLocationId(text) {
  const id = Number.parseInt(String(text).trim(), 10);
  if (!Number.isFinite(id) || id <= 0) throw new Error('Enter a Viking Location ID (a positive integer)');
  const source = state.source;
  let hit = null;
  // Only this volume's cells: Location IDs repeat across volumes, and a
  // same-numbered annotation in another one is a different place entirely.
  for (const r of state.neurons.values()) {
    if (r.source !== source) continue;
    const node = nodesCache.get(r.key)?.find((n) => n.id === id);
    if (node) { hit = { record: r, xyz: node.xyz_um, cell: r.id, loaded: true }; break; }
  }
  if (!hit) {
    const found = await api.locate(source, id);
    const record = state.neurons.get(keyOf(source, found.structure_id)) ?? null;
    hit = { record, xyz: found.xyz_um, cell: found.structure_id, loaded: !!record };
  }
  const distance = renderer.camera.position.distanceTo(renderer.controls.target);
  await renderer.flyTo(renderer.toWorld(hit.xyz, source), { distance });
  persist();
  // Selected, the readout names it as it does any selection (showAnnotationReadout).
  if (hit.record && await selectLocation(hit.record, id)) return;
  const point = { x: hit.xyz[0], y: hit.xyz[1], z: hit.xyz[2] };
  await showPick({ point, key: hit.record?.key ?? null });
  if (lastPick) {
    lastPick.locationId = id;
    lastPick.locationSource = source;
    writeLocationField($('pick-location'), id, source);
  }
  statusEl.replaceChildren(document.createTextNode(
    `Location ${id} is on c${hit.cell}${hit.loaded ? '' : ' (not loaded) '}`));
  if (!hit.loaded) {
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'undo-btn';
    load.textContent = `Load c${hit.cell}`;
    load.addEventListener('click', async () => {
      await loadMany([hit.cell]);
      const record = state.neurons.get(keyOf(source, hit.cell));
      if (record) await selectLocation(record, id);
    });
    statusEl.append(load);
  }
  statusEl.className = 'status';
}

/**
 * Select annotation `locationId` of the loaded cell `record`: drawn yellow, the arrow keys'
 * reference, named by the readout.  False when the cell has no such annotation (or went).
 */
async function selectLocation(record, locationId) {
  const node = (await nodesFor(record)).find((n) => n.id === locationId);
  if (!node || state.neurons.get(record.key) !== record) return false;
  renderer.select(annotationCandidate(record, node));
  activeMarker = renderer.selection;
  return true;
}

/**
 * A Completeness or Synapse check row's annotation in the 3D view (2.136.0), flown to as the
 * Skeleton check's are: one of the cell's own is selected as a click selects it; a synapse's,
 * not among them, is ringed where the row puts it.  False when the cell went.
 */
async function showRowAnnotation(record, row) {
  if (state.neurons.get(record.key) !== record) return false;
  const xyz = [row.X_um, row.Y_um, row.Z_um];
  if (!(await selectLocation(record, row.LocationID))) {
    renderer.select({
      kind: 'nodes', key: record.key, point: xyz, links: [],
      nodes: [{ id: row.LocationID, xyz_um: xyz, radius_um: 0.5 }],
      locationId: row.LocationID, section: row.Section,
      label: row.SynapseID != null ? `Synapse ${row.SynapseID} at Location ${row.LocationID}`
        : `Location ${row.LocationID}`,
    });
    activeMarker = renderer.selection;
  }
  await renderer.flyTo(renderer.toWorld(xyz, record.source), { distance: 6 });
  return true;
}

// -- Open in Viking ----------------------------------------------------------
// The reverse of Viking's "view in SBFSEM tools".  The browser goes to the
// identity server's launch page (by way of our /open-in-viking, which speaks
// its volume names), which hands viking://open to the operating system.  It
// goes in a tab of its own, reused from one launch to the next: a browser
// with no session there is shown their sign-in page, and that must not
// replace the render the user is looking at.  Once the link has gone to
// Viking the tab closes itself (viking-launch.html), and this one is in front.
//
// Two programs can take the link: the signed Viking (viking://) and the unsigned
// "Viking Test" that installs beside it (viking-test://).  A page cannot ask which
// are installed; the launch tab sees which one takes the focus and keeps that
// (vikingclient.js).  A machine with only one is sent there without a question
// (the signed link is tried first and the test build behind it); with both known,
// the first click of a session asks, and the answer holds for the session.

const VIKING_LAUNCH_TAB = 'sbfsem-open-in-viking';

/** Where the pointer last went down: where the question about the client appears
 * when no menu is open (the skeleton check's rows have none). */
let lastPointerAt = { x: Math.round(window.innerWidth / 2), y: Math.round(window.innerHeight / 3) };
window.addEventListener('pointerdown', (event) => {
  lastPointerAt = { x: event.clientX, y: event.clientY };
}, true);

/** localStorage and sessionStorage, or null where the browser refuses them. */
function browserStore(kind) {
  try { return window[kind] ?? null; } catch { return null; }
}

/**
 * Is this browser running on Windows?  Viking is a Windows program, so on
 * anything else the viking:// hand-off has nothing to hand to and fails in
 * silence -- there is no error to catch, which is why this is asked before the
 * launch rather than after it.  `userAgentData.platform` is exact where it
 * exists (Chromium); elsewhere the user-agent string is all there is, and
 * Android ("Linux; Android") must not read as Windows Phone's "Windows".
 */
function onWindows() {
  const data = navigator.userAgentData;
  if (data && typeof data.platform === 'string' && data.platform) {
    return /^windows$/i.test(data.platform);
  }
  const text = `${navigator.platform || ''} ${navigator.userAgent || ''}`;
  return /Win(dows NT|dows|32|64|CE)/i.test(text) && !/Windows Phone/i.test(text);
}

/** What this browser is running on, for the tooltip on the refusal. */
function platformName() {
  const text = `${navigator.platform || ''} ${navigator.userAgent || ''}`;
  if (/Mac|Darwin/i.test(text)) return 'macOS';
  if (/Android/i.test(text)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(text)) return 'iOS';
  if (/Linux|X11/i.test(text)) return 'Linux';
  return navigator.userAgentData?.platform || navigator.platform || 'this platform';
}

/** The place to open for a cell: the annotation at `worldPoint`, else the point, else the soma. */
async function vikingPlaceFor(record, worldPoint) {
  const nodes = await nodesFor(record);
  if (!worldPoint) {
    // From the cell list there is no point; the largest annotation is the soma.
    const soma = nodes.reduce((a, n) => (!a || n.radius_um > a.radius_um ? n : a), null);
    return soma ? { location: String(soma.id), text: `Location ${soma.id}` } : null;
  }
  const [x, y, z] = renderer.toVolume(worldPoint, record.source);
  const point = { x, y, z };
  const best = nearestNode(nodes, point);
  if (best && best.d < NEAR_ANNOTATION_UM) {
    return { location: String(best.node.id), text: `Location ${best.node.id}` };
  }
  const scale = pickScale(record);
  const xyz = vikingFromUm(point, scale);
  const down = formatDownsample(downsampleAt(point, scale, record.source));
  return { location: [...xyz, down].join(','), text: `${xyz.join(' ')}` };
}

/** Viking at one annotation of the cell's volume (the skeleton check's rows, the right-click menu's list). */
function openLocationInViking(record, locationId, options = {}) {
  return openInViking(record, null,
    { location: String(locationId), text: `Location ${locationId}` }, options);
}

/**
 * Open the place in Viking: in the program the launches say is installed, or
 * the one the person picked this session.  `forceAsk` is the person asking to
 * choose ("Choose Viking client…").
 */
async function openInViking(record, worldPoint, known = null, { forceAsk = false } = {}) {
  // Nothing on a Mac or on Linux: no tab, no launch page, no silent failure.
  // The launch page repeats this check for anyone who opens its URL directly.
  if (!onWindows()) {
    // The status line's tooltip is its own text (a MutationObserver keeps them
    // equal), so the platform this was decided on goes to the console instead.
    console.info(`Open in Viking: ${platformName()} is not Windows; nothing was opened`);
    flareStatus('Viking client can only be run on Windows.');
    return;
  }
  const plan = planFromStores({
    local: browserStore('localStorage'), session: browserStore('sessionStorage'), forceAsk,
  });
  if (plan.ask) {
    // The tab is opened by the click on the answer, which is the gesture that allows it.
    askVikingClient((picked) => launchInViking(record, worldPoint, known, picked));
    return;
  }
  return launchInViking(record, worldPoint, known, plan);
}

/**
 * The question, put once per session when both programs are known and on request:
 * a small menu where the click was.  The answer is kept for the session, so the
 * next click opens there without asking.
 */
function askVikingClient(launch) {
  hideContextMenu();
  const menu = document.createElement('div');
  menu.id = 'ctx-menu';
  menu.className = 'ctx-menu';
  const title = document.createElement('div');
  title.className = 'ctx-title';
  title.textContent = 'Open in which Viking?';
  menu.append(title);
  const memory = readMemory(browserStore('localStorage'));
  for (const id of CLIENT_IDS) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'ctx-item';
    el.textContent = CLIENTS[id].name;
    helpOn(el, id === 'test'
      ? 'The unsigned test build that installs beside Viking (its link is viking-test://)'
      : 'The signed client (its link is viking://)');
    el.addEventListener('click', () => {
      hideContextMenu();
      writeChoice(browserStore('sessionStorage'), id);
      launch(planForPick(memory, id));
    });
    menu.append(el);
  }
  const note = document.createElement('div');
  note.className = 'ctx-note';
  note.textContent = 'Asked once per session.';
  menu.append(note);
  placeContextMenu(menu, lastPointerAt.x, lastPointerAt.y);
}

async function launchInViking(record, worldPoint, known, { first, fallback }) {
  // Opened before anything is awaited: a tab opened after a fetch has lost
  // the click that allows it, and the popup blocker eats it.
  const tab = window.open('', VIKING_LAUNCH_TAB);
  try {
    const place = known || await vikingPlaceFor(record, worldPoint);
    const url = api.openInVikingUrl(record.source, place?.location, { client: first, then: fallback });
    const where = `${volumeLongName(record.source)}${place ? ` at ${place.text}` : ''}`;
    const program = clientName(first);
    if (tab) {
      tab.location.href = url;
      statusEl.textContent = `Opening ${where} in ${program} — the browser may ask before it starts ${program}`;
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.target = VIKING_LAUNCH_TAB;
      link.textContent = `Open ${where} in ${program}`;
      statusEl.replaceChildren(document.createTextNode('The browser blocked the new tab: '), link);
    }
    statusEl.className = 'status';
  } catch (error) {
    tab?.close();
    fail(error);
  }
}

function initPickReadout() {
  const viking = $('pick-viking');
  const location = $('pick-location');
  const input = $('pick-input');
  if (!viking || !location || !input) return;
  viking.addEventListener('click', () => copyPickField('viking'));
  location.addEventListener('click', () => copyPickField('location'));
  viking.addEventListener('contextmenu', (e) => { e.preventDefault(); openPickInput('viking'); });
  location.addEventListener('contextmenu', (e) => { e.preventDefault(); openPickInput('location'); });
  input.addEventListener('keydown', async (e) => {
    e.stopPropagation();                // the viewport's z/Z/m keys stay out
    if (e.key === 'Escape') { closePickInput(); return; }
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const kind = input.dataset.kind;
    const text = input.value;
    closePickInput();
    try {
      if (kind === 'viking') await gotoViking(text);
      else await gotoLocationId(text);
    } catch (error) { fail(error); }
  });
  input.addEventListener('blur', () => setTimeout(closePickInput, 0));
  // Zooming changes the downsample the readout should paste; refresh it once
  // per frame while the camera moves.
  let pending = false;
  renderer.controls.addEventListener('change', () => {
    if (pending || !lastPick) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; refreshDownsample(); });
  });
  initHintToggle();
}

/**
 * The "?" the navigation hint folds into on a narrow viewport.  The CSS
 * decides when it shows (a container query on the overlay); this only opens
 * and closes the hint.
 */
function initHintToggle() {
  const toggle = $('hint-toggle');
  const hint = $('nav-hint');
  if (!toggle || !hint) return;
  // Since 2.90.0 the "?" shows at every width and the hint starts folded into it below the
  // Spacious size tier (the layout audit's D3); opened or folded, it stays so.
  const fold = new Fold(hint, { name: 'nav-hint', button: toggle, open: 'spacious' });
  toggle.addEventListener('click', (e) => {
    // The keys the hint lists are the canvas's: a mouse click on the "?" must
    // not leave them dead until the next click on the render.  A keyboard
    // activation (detail 0) moves on to the ✕ that replaces the "?" (2.159.0).
    if (e.detail > 0) renderer.webgl.domElement.focus();
    else if (fold.isOpen) $('hint-close')?.focus();
  });
  // 2.159.0: the "?" shows only while the hint is folded (CSS); the open hint folds with its ✕.
  $('hint-close')?.addEventListener('click', (e) => {
    fold.set(false);
    if (e.detail > 0) renderer.webgl.domElement.focus();
    else toggle.focus();
  });
}

// -- sidebar ---------------------------------------------------------------
// -- loaded list -----------------------------------------------------------
// Rows are rebuilt only when the list's *structure* changes -- which cells
// exist, which are expanded, which sections a panel shows. Never on a slider
// move: rebuilding replaces the <input> the pointer is holding, which is what
// made the sliders stop after the first step.

/** Which rows are expanded. Pure UI, so it lives outside `state`. */
const expandedCells = new Set();

/** Last selection box clicked, for shift-click ranges. */
let selectionAnchor = null;

/**
 * Which sections inside a cell are open, keyed `cellKey:section`.
 *
 * Separate from `expandedCells` so opening a cell restores the sections you
 * left open in it rather than resetting to a wall of controls.
 */
const openSections = new Set();

/**
 * Every section starts shut (a closed one still says what is inside it), and
 * one the user opened stays open.  There was a default-open list naming an
 * 'appearance' section that the panel has not had since it was split into
 * Surface and Wireframe, so it opened nothing.
 */
function sectionOpen(key, id) {
  return openSections.has(`${key}:${id}`);
}

function toggleSection(key, id) {
  const tag = `${key}:${id}`;
  if (!openSections.delete(tag)) openSections.add(tag);
}

/**
 * A collapsible section inside a cell panel.
 *
 * `summary` is shown next to the heading so a shut section still says what is
 * inside it -- otherwise collapsing turns the panel into a row of unlabeled
 * triangles.
 */
function section(parent, record, id, title, summary, build) {
  const open = sectionOpen(record.key, id);
  const wrap = document.createElement('div');
  wrap.className = `cell-section${open ? ' open' : ''}`;

  const head = document.createElement('button');
  head.type = 'button';
  head.className = 'section-head';
  head.setAttribute('aria-expanded', String(open));

  const chev = document.createElement('span');
  chev.className = 'sec-chev';
  chev.textContent = open ? '▼︎' : '▶︎';

  const name = document.createElement('span');
  name.className = 'sec-name';
  name.textContent = title;

  const note = document.createElement('span');
  note.className = 'sec-summary';
  note.textContent = summary;

  head.append(chev, name, note);
  head.addEventListener('click', (event) => {
    event.stopPropagation();
    toggleSection(record.key, id);
    renderNeuronList();
  });
  wrap.append(head);

  if (open) {
    const body = document.createElement('div');
    body.className = 'section-body';
    build(body);
    wrap.append(body);
  }
  parent.append(wrap);
  return wrap;
}

/** Open eye / struck-through eye, at 12px. */
function eyeIcon(open) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const outline = document.createElementNS(ns, 'path');
  outline.setAttribute('d', 'M1.6 12S5.2 5 12 5s10.4 7 10.4 7-3.6 7-10.4 7S1.6 12 1.6 12z');
  svg.append(outline);
  const pupil = document.createElementNS(ns, 'circle');
  pupil.setAttribute('cx', '12'); pupil.setAttribute('cy', '12');
  pupil.setAttribute('r', '3');
  svg.append(pupil);
  if (!open) {
    const slash = document.createElementNS(ns, 'line');
    slash.setAttribute('x1', '3'); slash.setAttribute('y1', '21');
    slash.setAttribute('x2', '21'); slash.setAttribute('y2', '3');
    svg.append(slash);
  }
  return svg;
}

/**
 * Unloading is undoable for a short while.
 *
 * The alternative to making a destructive control safe is spacing it away from
 * the controls next to it, which only lowers the odds. Reloading is cheap --
 * the annotations are cached -- but the cell's color and per-type synapse
 * settings are not recoverable any other way, so they are what this keeps.
 */
const UNDO_MS = 12000;
let undoTimer = null;

function offerUndo(snapshot) {
  clearTimeout(undoTimer);
  statusEl.replaceChildren(
    document.createTextNode(`Unloaded c${snapshot.id} `),
  );
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'undo-btn';
  button.textContent = 'Undo';
  button.addEventListener('click', async () => {
    clearTimeout(undoTimer);
    releaseStatusLine();
    await restoreUnloaded(snapshot);
  });
  statusEl.append(button);
  statusEl.className = 'status';
  // A request begun before the ✕ and ending after the offer was put up (work still in
  // flight for the other cells) said "ready" over it within milliseconds, before anyone
  // could press Undo: 17 ms in check_app's undo section, which pressed the toolbar's
  // Undo instead and so passed (2.106.1).  Hold the line for as long as Undo is offered;
  // set before the timer below, so it ends first.
  holdStatusLine(UNDO_MS);
  undoTimer = setTimeout(() => {
    if (statusEl.contains(button)) {
      statusEl.textContent = 'ready';
      statusEl.className = 'status';
    }
  }, UNDO_MS);
}

async function restoreUnloaded(snap) {
  statusEl.textContent = `Restoring c${snap.id}…`;
  statusEl.className = 'status';
  try {
    const detail = await api.load({
      id: snap.id, source: snap.source, include_synapses: true,
      section_corrections: savedCorrection(snap.corrections), live_registration: snap.registration,
      manual_moves: movesBody(snap.manualMoves),
    });
    const record = upsertNeuron(detail, { render: snap.render, display: snap.display });
    record.corrections = savedCorrection(snap.corrections);
    record.correctionMode = snap.correctionMode;
    record.registration = snap.registration;
    record.manualMoves = snap.manualMoves ?? null;
    record.color = snap.color;
    record.opacity = snap.opacity;
    record.visible = snap.visible;
    setSelected(record.key, snap.wasSelected);
    await addToScene(record, { frame: false });
    renderNeuronListWhenIdle();
    persist();
    statusEl.textContent = `Restored c${snap.id}`;
  } catch (error) { fail(error); }
}

function renderNeuronList() {
  const list = $('neuron-list');
  list.replaceChildren();
  $('loaded-count').textContent = state.neurons.size;

  for (const record of state.neurons.values()) {
    list.append(neuronRow(record));
  }
  updateSelectionUi();
  // The error map's legend shows the selected cell's numbers (2.82.0).
  errorMap?.setFocus(state.selected ?? null);
}

/**
 * Whether the keyboard focus is on a control in the list that a rebuild would
 * pull out from under the user: a dropdown (open, or just chosen from), a slider
 * or a box being typed in.  A checkbox or a button is not one: pressing it is
 * what asked for the rebuild.
 */
function editingInList() {
  const el = document.activeElement;
  if (!el || !$('neuron-list').contains(el)) return false;
  if (el instanceof HTMLSelectElement) return true;
  return el instanceof HTMLInputElement
    && !['checkbox', 'radio', 'button', 'submit'].includes(el.type);
}

let listRetry = 0;
/**
 * `renderNeuronList` for the changes nobody at the list asked for -- a load
 * finishing, Viking's freshness answer, a cell arriving from another path.
 * Replacing the list replaces the cell panel's dropdowns, sliders and boxes:
 * an open dropdown vanished under the pointer (native or the in-page list), a
 * slider drag was dropped.  So while one of them has the focus the rebuild waits
 * and tries again shortly; a rebuild a user's own change asked for calls
 * `renderNeuronList` directly and is never held back.
 */
function renderNeuronListWhenIdle() {
  clearTimeout(listRetry);
  if (editingInList()) {
    listRetry = setTimeout(renderNeuronListWhenIdle, 400);
    return;
  }
  renderNeuronList();
}

function neuronRow(record) {
  const li = document.createElement('li');
  const expanded = expandedCells.has(record.key);
  li.dataset.key = record.key;
  li.className = 'neuron-item'
    + (isSelected(record.key) ? ' selected' : '')
    + (state.selected === record.key ? ' primary' : '')
    + (expanded ? ' expanded' : '');

  const head = document.createElement('div');
  head.className = 'neuron-head';

  // Two separate boxes, because they answer different questions: which cells
  // an action applies to, and which cells are drawn.
  const select = document.createElement('input');
  select.type = 'checkbox';
  select.className = 'sel';
  select.checked = isSelected(record.key);
  helpOn(select, 'Selected: Apply and the other many-cell actions act on it');
  select.setAttribute('aria-label', `Select c${record.id}`);
  select.addEventListener('click', (event) => {
    event.stopPropagation();
    if (event.shiftKey && selectionAnchor && selectionAnchor !== record.key) {
      selectRange(selectionAnchor, record.key);
    } else {
      setSelected(record.key, select.checked);
    }
    selectionAnchor = record.key;
  });

  const visible = document.createElement('button');
  visible.type = 'button';
  visible.setAttribute('aria-label', `Show c${record.id} in the render`);
  // A checkbox redrew itself; a button has to be told. `setVisible` emits a
  // style event that repaints the scene but deliberately does not rebuild the
  // list, so the icon is updated in place here instead.
  const paintEye = () => {
    visible.className = `vis${record.visible ? '' : ' off'}`;
    visible.title = record.visible ? 'Hide in the render' : 'Show in the render';
    visible.setAttribute('aria-pressed', String(record.visible));
    visible.replaceChildren(eyeIcon(record.visible));
  };
  paintEye();
  visible.addEventListener('click', (event) => {
    event.stopPropagation();
    setVisible(record.key, !record.visible);
    paintEye();
  });

  const swatch = document.createElement('span');
  swatch.className = 'row-dot';
  swatch.style.background = record.color;

  const chevron = document.createElement('span');
  chevron.className = 'chev';
  // U+FE0E keeps the triangles text glyphs; bare they can render as emoji.
  chevron.textContent = expanded ? '▼︎' : '▶︎';

  const name = document.createElement('div');
  name.className = 'neuron-name';
  name.innerHTML = `<b>c${record.id}</b>`;

  // A shut row is one line, the volume a two-letter tag; an open row grows a
  // second line that spells the volume out and names the technique.
  const vol = document.createElement('span');
  vol.className = 'neuron-vol';
  vol.textContent = volumeAbbrev(record.source);
  helpOn(vol, `${volumeLongName(record.source)} — ${techniqueLabel(record.render)}`
    + (record.render.color_by_strata ? ', colored by IPL depth' : '')
    + (record.summary.label ? ` — ${record.summary.label}` : ''));

  // Edited in Viking since it was loaded: the row says so, and the circular
  // arrow re-fetches it. The arrow is always there, so any cell can be
  // refreshed on demand; it lights up when the server reports a change.
  const stale = !!record.freshness?.stale;
  if (stale) li.classList.add('stale');
  const refresh = document.createElement('button');
  refresh.className = 'icon-btn refresh';
  refresh.textContent = '↻';
  helpOn(refresh, stale ? freshnessNote(record) : `Refresh c${record.id} from Viking`);
  refresh.setAttribute('aria-label', `Refresh c${record.id} from Viking`);
  refresh.addEventListener('click', async (event) => {
    event.stopPropagation();
    await updateCell(record);
  });

  const remove = document.createElement('button');
  remove.className = 'icon-btn unload';
  remove.textContent = '✕';
  remove.title = `Unload c${record.id}`;
  remove.setAttribute('aria-label', `Unload c${record.id}`);
  remove.addEventListener('click', async (event) => {
    event.stopPropagation();
    await unloadCell(record);
  });

  // Select sits with the unload button on the right, separated from it by a
  // spacer so the two are not neighbors under a hurried pointer.
  const gap = document.createElement('span');
  gap.className = 'row-gap';
  if (stale) {
    const dot = document.createElement('span');
    dot.className = 'stale-dot';
    helpOn(dot, 'Edited in Viking since it was loaded');
    name.querySelector('b').append(dot);
  }
  // Drawn with other settings than asked, because those built nothing or failed.
  if (record.fallback) {
    const mark = document.createElement('span');
    mark.className = 'fallback-mark';
    mark.textContent = 'auto';
    helpOn(mark, `Drawn with ${record.fallback.text}: ${fallbackWhy(record)}. `
      + 'It keeps these settings until its annotations change.');
    name.querySelector('b').append(mark);
  } else {
    // A render of its own: away from its default, remembered or not (renderpanel.js).
    const own = cellCustom(record);
    if (own.custom) {
      const mark = document.createElement('span');
      mark.className = 'custom-mark';
      mark.textContent = '◆';
      helpOn(mark, customText(own, own.remembered));
      name.querySelector('b').append(mark);
    }
  }
  head.append(chevron, visible, swatch, name, vol, refresh, select, gap, remove);
  if (expanded) {
    // An open row's second line is the cell's look (2026-10-19): the visualization it
    // shows, to change with one pick, save, or manage.  What the line said before --
    // the volume, the technique, the label -- is the volume tag's hover.
    const sub = document.createElement('div');
    sub.className = 'neuron-sub vis-row';
    // Beside it, the cell's render (2.114.0): its default, the remembered one, and those
    // saved for it under names (rendermenu.js).  The two wrap onto lines of their own
    // when the list is narrow.
    const pair = (text, select) => {
      const span = document.createElement('span');
      span.className = 'vis-pair';
      const label = document.createElement('span');
      label.className = 'vis-label';
      label.textContent = text;
      span.append(label, select);
      return span;
    };
    sub.append(pair('Look', visualizationSelect(record, visualizationContext())),
      pair('Render', renderSelect(record, renderMenuContext())));
    helpOn(sub, `${volumeLongName(record.source)} · ${techniqueLabel(record.render)}`
      + (record.summary.label ? ` · ${record.summary.label}` : ''));
    head.append(sub);
  }

  // Clicking the row only opens or closes it -- it never changes the
  // selection, so the cells an Apply will target survive opening the cell the
  // settings are coming from. The checkboxes and the unload button opt out.
  // The RenderApp menu lives on the list rows too -- that is where the
  // original app put it, and where the reflex reaches for it first.
  head.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    event.stopPropagation();
    contextMenuFor({
      key: record.key, clientX: event.clientX, clientY: event.clientY,
    });
  });

  head.addEventListener('click', (event) => {
    if (event.target.closest('.sel, .vis, .icon-btn')) return;
    const wasExpanded = expandedCells.has(record.key);
    // One open cell at a time: the panels are tall, and hunting for the Apply
    // buttons under three expanded cells is its own problem.
    expandedCells.clear();
    if (!wasExpanded) expandedCells.add(record.key);
    selectNeuron(record.key);
    renderNeuronList();
  });

  li.append(head);
  if (expanded) li.append(cellPanel(record));
  return li;
}

/**
 * Selection count and the buttons that need cells.  (The label of Apply to
 * selected is updateScopeNote's alone: two writers gave it different words.)
 */
function updateSelectionUi() {
  const n = state.selection.size;
  const total = state.neurons.size;
  const count = $('selection-count');
  const stale = [...state.neurons.values()].filter((r) => r.freshness?.stale).length;
  if (count) {
    // One centered line under the buttons; a second only when Viking moved on.
    const lines = [total === 0 ? 'No cells loaded'
      : n === 0 ? `${total} loaded, none selected`
      : `${n} of ${total} selected`];
    if (stale) lines.push(`${stale} edited in Viking`);
    count.replaceChildren(...lines.flatMap((line, i) => (
      i ? [document.createElement('br'), document.createTextNode(line)]
        : [document.createTextNode(line)])));
  }
  // Check Viking follows the line's last row, while there are cells to ask about.
  $('check-viking-wrap').hidden = total === 0;
  for (const id of ['select-all', 'select-none', 'refresh-all', 'check-viking', 'clear-all']) {
    const b = $(id);
    if (b) b.disabled = total === 0;
  }
  // The Apply buttons' counts follow the list: a tick, an eye, a cell loaded or cleared.
  updateApplyButtons();
}

// -- applying changes ------------------------------------------------------
/** Rebuild one cell's mesh and extras under its current settings. */
async function rebuildOne(record) {
  renderer.removeMesh(record.key);
  await addToScene(record, { frame: false });
}

/** Rebuild `records` one after another; Stop pressed meanwhile starts no further one. */
async function rebuildEach(records) {
  const epoch = stopEpoch;
  for (const record of records) {
    if (stopEpoch !== epoch) return;
    await rebuildOne(record);
  }
}

/**
 * Change one cell's display settings.
 *
 * Color and opacity are a material update and take effect at once.  Anything
 * needing new geometry from the server is fetched as soon as it changes; the
 * sliders debounce (`debounced`), so dragging one does not fire a request per
 * step.
 */
async function applyDisplay(record, changes) {
  const { changed, refetch } = setDisplay(record.key, changes);
  if (!changed) return;
  persist();
  if ('showMoves' in changes) moves?.update();
  if (!refetch) return;
  // The Position shift layer alone: rebuilt from the cached annotations, without
  // fetching the synapses and the rest again.
  if (onlyShiftKeys(changes)) {
    await shifts.refresh(record);
    return;
  }
  await refreshExtrasFor(record);
}

async function refreshExtrasFor(record) {
  await refreshExtras(record);
  renderer.setStyle(record.key, { visible: record.visible });
}

/**
 * Debounce per (cell, reason).
 *
 * A slider emits an `input` event per pixel of travel; each one that reaches
 * the server is a mesh rebuild. Coalescing them means the request goes out
 * once the user stops moving, and the pointer keeps its grip on the control
 * because nothing rebuilds the DOM underneath it.
 */
const SETTLE_MS = 300;
const timers = new Map();
function debounced(key, fn, ms = SETTLE_MS) {
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(() => { timers.delete(key); fn(); }, ms));
}

/**
 * This browser's copy of the person's named renders and saved Looks, kept in step with the
 * server's under their sign-in (personalsync.js, 2.119.0).  The menus change them through it.
 */
const serverCopy = new ServerCopy({
  storage: browserStore('localStorage'),
  onChange: () => {
    renderNeuronListWhenIdle();
    compare?.savedRendersChanged?.();
  },
  onError: (text) => flareStatus(text),
});

/** What the Visualizations menus act through (vismenu.js). */
function visualizationContext() {
  return {
    apply: (record, vis) => applyVisualization(record, vis),
    applyTo: (record, vis, plan, choice) => applyLookTo(record, vis, plan, choice),
    keepRender: (record, vis) => keepLookRender(record, vis),
    renderChanged: (record) => lookBefore?.key === record.key && lookBefore.changed,
    records: () => [...state.neurons.values()],
    // The rows' boxes: the cells Apply acts on (state.selection).
    selected: () => selectedRecords().map((r) => r.key),
    visible: () => visibleRecords().map((r) => r.key),
    // A render of its own: other than its default, as the cell list marks it.
    ownRender: (key) => { const r = state.neurons.get(key); return !!r && cellCustom(r).custom; },
    lookChanges: (key, vis) => lookChangesRender(key, vis),
    status: (text) => { statusEl.textContent = text; statusEl.className = 'status'; },
    flare: (text) => flareStatus(text),
    hasBoundary: (source) => volumeHasBoundary(source),
    // Where a volume is placed now, which a saved look keeps (2.89.0), where this person
    // may place it (2.92.0).
    placement: (source) => (mayPlaceVolume(source) ? placementOf(source).placement : null),
    changed: () => renderNeuronList(),
    keep: (kind, fn) => serverCopy.change(kind, fn),
    where: () => serverCopy.where(),
    fail,
  };
}

/** The Render dropdown's choices for a cell: its default, remembered and named renders (namedrenders.js). */
function cellRenderChoices(record) {
  const store = browserStore('localStorage');
  let remembered = null;
  try { remembered = rememberedFor(store, record.source, record.id); } catch { /* none */ }
  return renderChoices({
    render: record.render,
    base: cellDefaultRender(record),
    remembered,
    named: namedRenders(store, record.source, record.id),
    defaultTitle: record.attached
      ? 'The render attached to this cell on the server'
      : 'This browser\'s startup default (Voxel remesh unless you set one), seeded for the cell\'s annotations',
  });
}

/**
 * Draw one cell with a render from its Render list.  The render options panel is the
 * ticked cells' editor: it shows what was built, and goes back to what it had when
 * the cell is not one of them.
 */
async function applyCellRender(record, choice) {
  const live = state.neurons.get(record.key) ?? record;
  const before = readControls();
  writeControls(choice.options);
  await applyRenderTo([live]);
  if (!selectedRecords().includes(live)) writeControls(before);
  else updatePanelHeader();
  renderNeuronListWhenIdle();
}

/** What the Render menus act through (rendermenu.js). */
function renderMenuContext() {
  return {
    choices: (record) => cellRenderChoices(state.neurons.get(record.key) ?? record),
    apply: (record, choice) => applyCellRender(record, choice),
    save: (record, name) => {
      const render = (state.neurons.get(record.key) ?? record).render;
      return serverCopy.change('named-renders', (store) => saveNamed(store, record.source, record.id, name, render));
    },
    rename: (record, from, to) => serverCopy.change('named-renders',
      (store) => renameNamed(store, record.source, record.id, from, to)),
    remove: (record, name) => serverCopy.change('named-renders',
      (store) => deleteNamed(store, record.source, record.id, name)),
    where: () => serverCopy.where(),
    status: (text) => { statusEl.textContent = text; statusEl.className = 'status'; },
    flare: (text) => flareStatus(text),
    changed: () => {
      renderNeuronList();
      compare?.savedRendersChanged?.();
    },
  };
}

/**
 * Set a cell's look from a visualization (visualizations.js), keeping its color and Z range.
 * `appearanceOnly` (2.165.0) leaves its render (technique and options) as it is, or sets it to
 * `render` when given: what is shown, colors, finish and opacity are the look's.  Returns the
 * cell and whether its surface has to be built again (its render changed as the build reads it).
 */
function setLook(record, vis, { appearanceOnly = false, render: own = null } = {}) {
  const live = state.neurons.get(record.key) ?? record;
  const look = visualizationLook(vis, live, { hasBoundary: volumeHasBoundary });
  setDisplay(live.key, look.display);
  let build = false;
  if (!appearanceOnly) {
    // The render as given, even where the build would read it the same: the cell then shows the
    // visualization by name.  Hybrid is the cell's own: one surface, a vessel's discs as tubes.
    const render = keptHybrid(look.render, live.summary);
    build = setRenderOptions(live.key, render);
    if (!build) live.render = normalizeRender(render);
  } else if (own) {
    build = setRenderOptions(live.key, own);
  }
  live.opacity = look.opacity;
  renderer.setStyle(live.key, { opacity: look.opacity });
  return { live, build };
}

/**
 * Draw a cell's new appearance without building its surface again: its finish, its opacity
 * and the layers drawn over it (annotations, skeleton, synapses), from what is cached.
 */
async function redrawAppearance(record) {
  const d = normalizeDisplay(record.display);
  renderer.setCellMaterial(record.key, resolveMaterialName(d.material));
  renderer.setStyle(record.key, { opacity: record.opacity });
  await refreshExtrasFor(record);
}

/** Draw a cell after its look changed: built again only when its render changed. */
async function drawLook(live, build) {
  if (build || !renderer.meshes.has(live.key)) await rebuildOne(live);
  else await redrawAppearance(live);
}

/**
 * The render the cell a look was last chosen for had before it (key and render): the
 * offer's Appearance only puts it back, so that cell keeps its render as the rest do.
 */
let lookBefore = null;

/**
 * A visualization's view settings (Golgi's light background and 2D), set by ticking
 * Display's boxes as a person would, so each does what its box does (2D turns the
 * camera to look straight down Z).
 */
function applyScene(vis) {
  const scene = normalizeScene(vis?.scene);
  if (!scene) return;
  for (const [key, id] of [['invert', 'opt-invert'], ['two_d', 'opt-2d']]) {
    const box = $(id);
    if (scene[key] === undefined || !box || box.checked === scene[key]) continue;
    box.checked = scene[key];
    box.dispatchEvent(new Event('change'));
  }
}

/**
 * A look that places its cell's volume (2.89.0): each of `sources` placed as it says, kept as
 * this person's.  Words for the status line ('' when the look places nothing).
 */
function applyLookPlacement(vis, sources) {
  const placement = lookPlacement(vis?.placement);
  if (!placement) return '';
  const named = [...new Set(sources)].filter(Boolean);
  const placed = named.filter((source) => setPlacementChoice(source, placement));
  // A volume this person may not place stays where it is; said only where that is not the look's.
  const left = named.filter((source) => !placed.includes(source)
    && !samePlacement(placementOf(source).placement, placement));
  return (placed.length ? `; ${placed.map(volumeAbbrev).join(', ')} ${placed.length > 1 ? 'are' : 'is'} `
    + `${placementText(placement)}, as the look places it` : '')
    + (left.length ? `; the look’s placement of ${left.map(volumeAbbrev).join(', ')} is left out: `
      + `${PLACE_RIGHT_TEXT.charAt(0).toLowerCase()}${PLACE_RIGHT_TEXT.slice(1)}` : '');
}

/** Give one cell a visualization's look, and draw it so. */
async function applyVisualization(record, vis) {
  dismissApplyAll();
  const before = (state.neurons.get(record.key) ?? record).render;
  const { live, build } = setLook(record, vis);
  lookBefore = { key: live.key, render: before, changed: build };
  applyScene(vis);
  const placed = applyLookPlacement(vis, [live.source]);
  renderNeuronList();
  persist();
  statusEl.textContent = `Drawing c${live.id} as "${vis.name}"…`;
  statusEl.className = 'status';
  await drawLook(live, build);
  statusEl.textContent = `c${live.id} is drawn as "${vis.name}"${placed}${vis.retired ? `: ${vis.retired}` : ''}`;
}

/**
 * The look just chosen for `record` with its own render back (2.167.0): the offer's Keep its
 * render, from the Look dropdown or the right-click menu.  The appearance stays the look's.
 */
async function keepLookRender(record, vis) {
  const back = lookBefore?.key === record.key ? lookBefore : null;
  lookBefore = null;
  const live = state.neurons.get(record.key);
  if (!back || !live) return;
  const build = setRenderOptions(live.key, back.render);
  renderNeuronList();
  persist();
  statusEl.textContent = `Drawing c${live.id} in its own render…`;
  statusEl.className = 'status';
  await drawLook(live, build);
  statusEl.textContent = `c${live.id} is drawn with "${vis.name}"'s appearance, in its own render`;
}

/** Whether `vis`'s render would change how cell `key` is built (its technique or options, as the build reads them). */
function lookChangesRender(key, vis) {
  const live = state.neurons.get(key);
  if (!live) return false;
  const look = visualizationLook(vis, live, { hasBoundary: volumeHasBoundary });
  const render = normalizeRender(keptHybrid(look.render, live.summary));
  return effectiveSignature(live.render) !== effectiveSignature(render);
}

/**
 * Give more cells the look just chosen for `record` (the offer's four choices, 2.167.0): the
 * cells in `plan.whole` take the whole look, those in `plan.appearance` its appearance alone,
 * each keeping its render (`record` going back to the render it had).  Only cells whose render
 * changed are built again.
 */
async function applyLookTo(record, vis, { whole = [], appearance = [] }, choice = null) {
  const back = lookBefore?.key === record.key ? lookBefore : null;
  lookBefore = null;
  const wholeKeys = new Set(whole);
  const chosen = new Set([...whole, ...appearance]);
  const records = [...state.neurons.values()].filter((r) => chosen.has(r.key));
  const build = new Set();
  for (const r of records) {
    const appearanceOnly = !wholeKeys.has(r.key);
    const own = appearanceOnly && back?.key === r.key ? back.render : null;
    if (setLook(r, vis, { appearanceOnly, render: own }).build) build.add(r.key);
  }
  applyScene(vis);
  const placed = applyLookPlacement(vis, records.map((r) => r.source));
  renderNeuronList();
  persist();
  const n = records.length;
  const kept = records.length - wholeKeys.size;
  const what = !wholeKeys.size ? `"${vis.name}"'s appearance` : `"${vis.name}"`;
  statusEl.textContent = `Drawing ${n} cells with ${what}…`;
  statusEl.className = 'status';
  for (const r of records) {
    const live = state.neurons.get(r.key);
    if (live) await drawLook(live, build.has(live.key));
  }
  const which = choice?.scope === 'selected' ? ' selected' : '';
  statusEl.textContent = !wholeKeys.size
    ? `${n}${which} cells are drawn with ${what}, each in its own render${placed}`
    : `${n}${which} cells are drawn as "${vis.name}"`
      + `${kept ? `, ${kept} of them in their own render` : ''}${placed}${vis.retired ? `: ${vis.retired}` : ''}`;
}

/** Copy one cell's display and color settings onto the given cells. */
/**
 * The cell panel's choice of how the annotations' color goes with an applied look, per
 * cell while the page is open: `{ on, deg, touched }`.  Until it is changed it follows the
 * cell's own annotations (a turn of its hue, and how far).
 */
const applyHues = new Map();
function applyHueFor(record, display) {
  let hue = applyHues.get(record.key);
  if (!hue?.touched) {
    hue = { on: display.discHue !== null, deg: display.discHue ?? DEFAULT_DISC_HUE, touched: false };
    applyHues.set(record.key, hue);
  }
  return hue;
}

/**
 * Copy `source`'s look to `targets`.  `hue` (2.103.0) says how the annotations' color
 * goes: a number gives each target's annotations its own surface color turned by that
 * many degrees; null gives every target the color `source`'s annotations are drawn in
 * now; left out, the display goes as it is.
 */
async function copyCellTo(source, targets, { hue = undefined } = {}) {
  const others = targets.filter((r) => r && r.key !== source.key);
  if (!others.length) {
    statusEl.textContent = 'No other cells to copy to';
    statusEl.className = 'status';
    return;
  }
  const from = normalizeDisplay(source.display);
  // Each target keeps its own render (technique and options): only those whose IPL-depth
  // coloring changed are built again, the rest redrawn from what they have (2.165.0).
  const build = new Set();
  let annotationColor = {};
  if (typeof hue === 'number') annotationColor = { discHue: hue };
  else if (hue === null && from.discHue !== null) annotationColor = { discHue: null, discColor: discColorOf(source, from) };
  for (const target of others) {
    // A Z range belongs to the cell it was cut on, not to a look being copied.
    const own = normalizeDisplay(target.display);
    setDisplay(target.key, { ...source.display, ...annotationColor, zMin: own.zMin, zMax: own.zMax });
    // Depth shading is a mesh property, so it travels with the display
    // settings rather than being left behind -- except into a volume with no
    // IPL boundary markers, where it cannot be built.
    if (setRenderOptions(target.key, {
      ...target.render,
      color_by_strata: !!source.render.color_by_strata && volumeHasBoundary(target.source),
    })) build.add(target.key);
    target.opacity = source.opacity;
    renderer.setStyle(target.key, { opacity: source.opacity });
  }
  renderNeuronList();
  persist();
  statusEl.textContent = `Applying c${source.id}'s settings to ${others.length} cell(s)…`;
  const rebuilt = others.filter((t) => build.has(t.key) || !renderer.meshes.has(t.key));
  await Promise.all(others.filter((t) => !rebuilt.includes(t)).map((t) => redrawAppearance(t)));
  const run = rebuilt.length > 1
    ? loadStrip().begin(rebuilt.length, { verb: 'Rebuilding', first: 'asking the server', waiting: waitingTasks(rebuilt) })
    : null;
  const epoch = stopEpoch;
  try {
    for (const target of rebuilt) {
      if (stopEpoch !== epoch) break;
      if (!run) {
        await rebuildOne(target);
        continue;
      }
      renderer.removeMesh(target.key);
      await drawAsTask(run, target, { frame: false });
    }
  } finally {
    run?.end();
  }
  if (stopEpoch !== epoch) return;
  statusEl.textContent = `Applied c${source.id}'s settings to ${others.length} cell(s)`;
}

// -- per-cell display panel -------------------------------------------------
function field(parent, labelText, control) {
  const label = document.createElement('label');
  label.textContent = labelText;
  parent.append(label, control);
  return control;
}

/**
 * A slider paired with a number box, both driving the same value.
 *
 * The slider is for reaching, the box is for precision. `onSettle` runs once
 * the value stops changing; `onLive` runs on every step for changes that are
 * free to apply (a material color or opacity).
 */
function slider(parent, labelText, { min, max, step, value, unit = '',
                                     decimals = 2, onLive, onSettle, key,
                                     boxStep = step }) {
  // Label and number box on one line, the track full width beneath. Laying the
  // track beside the box collapses it to a few pixels in a 300px sidebar,
  // which is unusable however correct the values are.
  const wrap = document.createElement('div');
  wrap.className = 'slider-field';

  const top = document.createElement('div');
  top.className = 'slider-label';
  const caption = document.createElement('span');
  caption.textContent = labelText;

  const box = document.createElement('input');
  box.type = 'number';
  box.className = 'numbox';
  // `boxStep`: a typed value may be finer than the track's notches.
  box.min = String(min); box.max = String(max); box.step = String(boxStep);
  box.value = Number(value).toFixed(decimals);
  box.setAttribute('aria-label', `${labelText} value`);

  top.append(caption, box);
  if (unit) {
    const u = document.createElement('span');
    u.className = 'unit';
    u.textContent = unit;
    top.append(u);
  }

  const range = document.createElement('input');
  range.type = 'range';
  range.min = String(min); range.max = String(max); range.step = String(step);
  range.value = String(value);
  range.setAttribute('aria-label', labelText);

  const clamp = (v) => Math.min(max, Math.max(min, v));
  const push = (v, live) => {
    if (live && onLive) onLive(v);
    if (onSettle) debounced(key, () => onSettle(v));
  };

  range.addEventListener('input', () => {
    const v = Number(range.value);
    box.value = v.toFixed(decimals);
    push(v, true);
  });
  // `change`, not `input`: committing per keystroke would fire on the "0" of
  // "0.05" and snap the value away under the cursor.
  box.addEventListener('change', () => {
    // An emptied box is no number: Number('') is 0, which the clamp would turn
    // into the slider's minimum, so the box is read as text first and put back
    // to the slider's value when it does not hold one.
    const typed = box.value.trim() === '' ? NaN : Number(box.value);
    if (!Number.isFinite(typed)) { box.value = Number(range.value).toFixed(decimals); return; }
    const v = clamp(typed);
    box.value = v.toFixed(decimals);
    range.value = String(v);
    push(v, true);
  });

  wrap.append(top, range);
  parent.append(wrap);
  return wrap;
}

async function unloadCell(record) {
  // Captured before the record goes: color and per-type synapse settings
  // exist nowhere else, so without this an accidental click loses real work.
  const snapshot = {
    id: record.id, source: record.source, color: record.color,
    opacity: record.opacity, visible: record.visible,
    render: { ...record.render },
    display: JSON.parse(JSON.stringify(record.display)),
    corrections: record.corrections,
    correctionMode: record.correctionMode,
    registration: record.registration,
    manualMoves: record.manualMoves ?? null,
    wasSelected: isSelected(record.key),
  };
  try {
    try {
      await api.unload(record.source, record.id);
    } catch (error) {
      // 404: the server no longer holds the cell (a restart empties its
      // table). The user is removing the row either way -- the row must go.
      if (!(error instanceof ApiError && error.status === 404)) throw error;
    }
    forgetCell(record);
    persist();
    offerUndo(snapshot);
  } catch (error) { fail(error); }
}

/**
 * Unload every loaded cell at once.  Undo restores them: the history step
 * pushed first holds every cell with its color, settings and selection.
 */
async function clearAllCells() {
  const records = [...state.neurons.values()];
  if (!records.length) return;
  pushHistoryNow();
  statusEl.textContent = `Unloading ${records.length} cell${records.length === 1 ? '' : 's'}…`;
  statusEl.className = 'status busy';
  const failed = [];
  // One history step for all of them, made once the last is let go.
  historyHeld = true;
  try {
    for (const record of records) {
      try {
        try {
          await api.unload(record.source, record.id);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 404)) throw error;
        }
        forgetCell(record);
      } catch (error) {
        console.error(error);
        failed.push({ record, error });
      }
    }
  } finally {
    historyHeld = false;
  }
  persist();
  renderNeuronList();
  const removed = records.length - failed.length;
  statusEl.textContent = failed.length
    ? `Unloaded ${removed} of ${records.length} cells — ${failed.map((f) => `c${f.record.id}`).join(', ')} `
      + `could not be (${failed[0].error instanceof ApiError ? failed[0].error.detail : failed[0].error.message})`
    : `Unloaded ${removed} cell${removed === 1 ? '' : 's'} — Undo brings them back`;
  statusEl.className = failed.length ? 'status error' : 'status';
}

/**
 * Everything this tab holds for a cell: drawn, cached, listed.  The one place
 * a cell is let go of -- the ✕, Unload all, undo, a stopped load and Open... --
 * so a cache added for a cell is added here once, not in hand-copied lists
 * that disagreed (the Skeleton check survived three of them, the client's
 * meshes survived all but one, and a cell loaded again under another
 * Registration setting was handed the surface drawn for the first).
 */
function forgetCell(record) {
  // Its surfaces stay in the mesh cache (bounded; see MeshCache): Undo of the
  // unload draws the cell again from them instead of downloading them again.
  forgetDrawn(record, { keepSurfaces: true });
  draws.forget(record.key);
  cellBuilds.cancel(record.key);
  expandedCells.delete(record.key);
  forgetSkeletonCheck(record.key);
  metricsCache.delete(record.key);
  removeNeuron(record.key);
}

/**
 * Drop a cell a stopped load never drew, as its ✕ would but with no undo
 * step.  The tab lets go first, so the cell's mesh poll finds it gone and
 * cancels the job on the server (api.mesh's `alive`); the server's copy is
 * unloaded after, in the background.
 */
function discardCell(record) {
  forgetCell(record);
  api.unload(record.source, record.id).catch(() => {});
}

/**
 * What a load of a cell traced from a segmentation shows while the server reads it
 * from its source for the first time (a job, 2.102.0): the job's stage on the
 * cell's line of the render queue ("reading and tracing blocks 3,200 of 11,348 · 45 s"),
 * and Stop stopping it.  Nothing for a Viking volume, whose load is one request.
 * The blocks counted move the line's bar from fetching to queued (loadprogress.js
 * `PHASE`, 2.103.0); until there are blocks to count, it shimmers.
 */
function readingFrom(source, cell, strip) {
  const traced = tracedSourceName(source);
  if (!traced) return {};
  return {
    onStatus: (job) => {
      const reading = job?.status === 'running' && !job.downloading && !job.reconnecting;
      // Until the server has the cell's blocks to count, the seconds alone.
      const text = reading && !job.progress?.stage
        ? `reading${job.seconds >= 1 ? ` · ${Math.round(job.seconds)} s` : ''}` : stageText(job);
      const { done = 0, total = 0 } = job?.progress ?? {};
      const share = reading && total > 0 ? Math.min(1, Math.max(0, done / total)) : null;
      cell.stage(reading ? `${traced}: ${text}` : text,
        share == null ? undefined : PHASE.fetch + (PHASE.queued - PHASE.fetch) * share);
    },
    alive: () => !strip.stopped,
  };
}

/**
 * What a load's Stop does to the cells it has started: one with a surface on
 * screen stays; one still fetching or building is dropped.  `started` holds
 * the keys of cells the load added that were not in the list before it.
 */
function stopLoad(started) {
  for (const key of started) {
    const record = state.neurons.get(key);
    if (record && !renderer.meshes.has(key) && !record.surfaceDeferred) discardCell(record);
  }
  renderNeuronList();
  persist();
}

// The cell panel's width is a CSS variable; the handle between it and the
// viewport drags it, 300px is the floor, and the choice is kept per browser.
// Until it is dragged, and after a double-click, it is the tier's default
// (app.css `--list-default-w`: 350px, 300px at Compact; layout.js LIST_DEFAULT_PX).
const SIDEBAR_WIDTH_KEY = 'sbfsem:sidebar-width';
const SIDEBAR_MIN_PX = 300;

function applySidebarWidth(px) {
  const w = Math.round(Math.max(SIDEBAR_MIN_PX, Math.min(px, window.innerWidth * 0.6)));
  document.documentElement.style.setProperty('--sidebar-w', `${w}px`);
  return w;
}

function initSidebarResizer() {
  const handle = $('sidebar-resizer');
  if (!handle) return;
  try {
    // A width a person dragged to is theirs, the old default of 300 included.
    const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
    if (saved) applySidebarWidth(saved);
  } catch { /* storage blocked: default width */ }
  handle.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    handle.classList.add('dragging');
    handle.setPointerCapture(event.pointerId);
    let width = 0;
    const move = (ev) => { width = applySidebarWidth(ev.clientX); };
    const stop = () => {
      handle.classList.remove('dragging');
      // All three come off together: with `once` on the two end events,
      // whichever did not fire stayed on the handle, one more every drag.
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', stop);
      handle.removeEventListener('pointercancel', stop);
      if (width) {
        try { localStorage.setItem(SIDEBAR_WIDTH_KEY, String(width)); } catch { /* fine */ }
      }
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', stop);
    handle.addEventListener('pointercancel', stop);
  });
  handle.addEventListener('dblclick', () => {
    document.documentElement.style.removeProperty('--sidebar-w');
    try { localStorage.removeItem(SIDEBAR_WIDTH_KEY); } catch { /* fine */ }
  });
}

// -- the status line, the cell list, full screen ------------------------------
// The title bar went in 2.86.0 (the layout audit's D1), and the bar along the bottom that
// took its status line went in 2.118.0 (the user's request of 2026-12-16): the status line,
// what it said before, the panels in windows of their own, the size tier and Full screen
// are the first line of the see-through list at the top of the view, over the render
// queue.  ◀ and ▶ hide and show the cell list at every size, and full screen is the
// browser's alone: the page is laid out the same in it, for its size.

/** The user the server stamped the page with, or null (login off, or a page not served by shell()). */
function stampedUser() {
  const user = $('whoami')?.dataset.user || '';
  return user && !user.startsWith('__') ? user : null;
}

function initStatusBar() {
  panelWindows = new PanelWindows({
    taskbar: $('taskbar'),
    onBlocked: (title, why) => flareStatus(why === 'restore'
      ? `${title} was in a window of its own: the browser did not open it again, so it is back in the page (allow pop-ups for this site to keep it there)`
      : `The browser did not open a window for ${title}: allow pop-ups for this site`),
  });
  statusBar = new StatusBar({
    status: statusEl,
    historyButton: $('status-history'),
    historyList: $('status-log'),
    tierButton: $('tier-chip'),
    root: $('activity'),
    onTier: () => { activateView('settings'); settings?.showLayout(); },
  });
  showTier();
  keepActivityBelowControls();
}

/**
 * The row of controls along the top of each tab that the status list hangs below (2.127.0).
 * At the top of the view it lay over them and took their clicks: Render compare's +, ▾ and
 * shift in the first pane's head, the Annotations tab's filter and cell picker, the Analyses
 * tab's Cell box.  Over the 3D render, the readout and the marker table, which wrap and grow
 * with what is picked and selected.  A tab not named keeps it at the top: Settings' Fold all
 * and Open all are at the sides; Connectivity's query bar is under it, but below the query
 * are the results' Metric, Scale and Order, which it would cover instead.
 */
const ACTIVITY_BELOW = {
  compare: '.compare-head',
  table: '.table-tools',
  stats: '.analyses-head',
};

/**
 * Keep `--activity-top` on `.views` at how far down the shown tab's row reaches (0 while it
 * is not shown), and over the 3D render `--activity-bottom` and `--activity-left` at its
 * bottom-left corner (activityCorner).
 */
function keepActivityBelowControls() {
  const views = document.querySelector('.views');
  if (!views || typeof ResizeObserver === 'undefined') return;
  const tools = $('render-tools');
  const viewport = $('viewport');
  const column = $('side-panels');
  // Never moved while a pointer is down: a panel open over the list folds at a press off it,
  // and the list moving left with it took a press on the queue's Stop from under the pointer
  // (check_app stopvisible).  It moves once the press has become its click.
  let held = false;
  let missed = false;
  const place = () => {
    if (held) { missed = true; return; }
    const view = views.querySelector(':scope > .view.active');
    const name = view?.id.replace(/^view-/, '');
    const selector = ACTIVITY_BELOW[name];
    const row = selector ? view.querySelector(selector) : null;
    const shown = row && row.ownerDocument === document && row.getClientRects().length;
    const box = views.getBoundingClientRect();
    const bottom = shown ? row.getBoundingClientRect().bottom - box.top : 0;
    views.style.setProperty('--activity-top', `${Math.max(0, Math.round(bottom))}px`);
    if (name !== 'render') return;
    const corner = activityCorner({
      views: box, viewport: viewport?.getBoundingClientRect(),
      tools: tools?.getClientRects().length ? tools.getBoundingClientRect() : null,
      column: column && !column.hidden && column.getClientRects().length ? column.getBoundingClientRect() : null,
    });
    views.style.setProperty('--activity-bottom', `${corner.bottom}px`);
    views.style.setProperty('--activity-left', `${corner.left}px`);
  };
  const observer = new ResizeObserver(place);
  // A tab shown or hidden changes its view's size; a row that wraps changes its own.
  for (const view of views.querySelectorAll(':scope > .view')) observer.observe(view);
  for (const [name, selector] of Object.entries(ACTIVITY_BELOW)) {
    const row = document.querySelector(`#view-${name} ${selector}`);
    if (row) observer.observe(row);
  }
  // The render's toolbar wraps to two rows in a narrow window; the docked column comes and
  // goes, and is resized by its divider and the list's grip.
  for (const el of [tools, viewport, column]) if (el) observer.observe(el);
  if (column) {
    new MutationObserver(place).observe(column, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] });
    new MutationObserver(place).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }
  window.addEventListener('resize', place);
  window.addEventListener('pointerdown', () => { held = true; }, true);
  const release = () => {
    if (!held) return;
    // After the click the press makes, which is dispatched after pointerup.
    setTimeout(() => { held = false; if (missed) { missed = false; place(); } }, 0);
  };
  window.addEventListener('pointerup', release, true);
  window.addEventListener('pointercancel', release, true);
  window.addEventListener('blur', release);   // a press let go outside the window
  place();
}

/**
 * Let `drawer` move into a window of its own (2.109.0, the layout audit's stage 5: every
 * drawer may): its ⧉ and ↩, titled by the drawer and its tab, and taken back into its window
 * if it was in one when this tab last reloaded.
 */
function poppable(drawer) {
  if (!panelWindows) return drawer;
  const title = drawer.section.querySelector('.drawer-title')?.textContent.trim() || drawer.name;
  const view = drawer.section.closest('.view')?.id.replace(/^view-/, '');
  const tab = view && view !== 'render'
    ? document.querySelector(`.tab[data-view="${view}"]`)?.firstChild?.textContent.trim() : '';
  return panelWindows.attach(drawer, tab ? `${title} · ${tab}` : title);
}

/** The tier's chip: its name, and on hover what the page measured. */
function showTier() {
  if (!statusBar) return;
  const now = layoutTier.info();
  statusBar.showTier(TIER_LABELS[now.tier], `Laid out for ${tierText(now.choice, now.tier)}: `
    + `${windowSizeText(now.width, now.height, now.ratio)}. Click for Settings → Layout`);
}

/**
 * The cell list (celllist.js): beside the view (docked) or over it, folding to a rail of the
 * cells (Overlay, 2.106.0, the layout audit's R3; Auto: over the view at Compact).  ◀ beside
 * the Volume box hides or folds it, ▶ brings it back (2.90.0, the user's design), and the pin
 * between them chooses the mode.  Load is one line, ▸ opening Find and Files.
 */
function initCellList() {
  // A phone-wide window keeps the list above the view under Auto (celllist.js `modeFor`).
  const phone = window.matchMedia('(max-width: 480px)');
  cellsPanel = new CellList({
    tier: layoutTier.tier,
    phone: phone.matches,
    eyeIcon,
    onChip: (key) => {
      // A chip opens its cell's panel in the list, as a click on its row does.
      expandedCells.clear();
      expandedCells.add(key);
      selectNeuron(key);
      renderNeuronList();
      requestAnimationFrame(() => $('neuron-list').querySelector(`.neuron-item[data-key="${CSS.escape(key)}"]`)
        ?.scrollIntoView({ block: 'nearest' }));
    },
    onEye: (key) => {
      const record = state.neurons.get(key);
      if (!record) return;
      setVisible(key, !record.visible);
      renderNeuronListWhenIdle();
    },
    onMenu: (key, event) => contextMenuFor({ key, clientX: event.clientX, clientY: event.clientY }),
    onChange: () => {
      tabStrip?.fit();
      settings?.drawCellList();
      sidePanels?.place();
    },
  });
  phone.addEventListener('change', (event) => cellsPanel.setPhone(event.matches));
  drawCellRail();
  // The list over the view starts under the tab row, whatever its height.
  const tabs = document.querySelector('.tabs');
  if (tabs && 'ResizeObserver' in window) {
    new ResizeObserver(() => document.documentElement.style.setProperty('--tabrow-h', `${tabs.offsetHeight}px`))
      .observe(tabs);
  }
  const more = $('load-more');
  new Fold(more.closest('.load-panel'), { name: 'load-more', button: more, open: 'spacious' });
}

/** The rail's chips, from the loaded cells (drawn only while the list is over the view). */
function drawCellRail() {
  cellsPanel?.setChips(railChips(state.neurons.values(), {
    selected: state.selected,
    colorOf: (r) => r.color,
    volumeOf: (r) => volumeLongName(r.source),
  }));
}

/**
 * The list's quick picks (2.166.0, cellpick.js): folded under More in the list's heading.
 * Each pick changes either the eyes (Shown) or the boxes (Selected), as the switch beside
 * them says, and never both; Isolate is also each cell's right-click menu (`isolateCell`).
 */
let cellPick = null;

function initCellPick() {
  const box = $('cell-pick');
  const toggle = $('cell-pick-toggle');
  if (!box || !toggle) return;
  cellPick = { ...keptPick(localStorage), box, toggle };
  const keep = () => keepPick(localStorage, cellPick);
  const show = () => {
    box.hidden = !cellPick.open;
    toggle.setAttribute('aria-expanded', String(cellPick.open));
    toggle.innerHTML = `More&nbsp;${cellPick.open ? '&#9662;' : '&#9656;'}&#xFE0E;`;
  };
  toggle.addEventListener('click', () => {
    cellPick.open = !cellPick.open;
    keep();
    show();
    drawCellPick();
  });
  for (const button of box.querySelectorAll('.cell-pick-target button')) {
    button.addEventListener('click', () => {
      cellPick.target = button.dataset.target;
      keep();
      drawCellPick();
    });
  }
  const records = () => [...state.neurons.values()];
  const keys = () => [...state.neurons.keys()];
  const on = () => onKeys(records(), cellPick.target, state.selection);
  $('pick-all').addEventListener('click', () => applyCellPick(cellPick.target, new Set(keys())));
  $('pick-none').addEventListener('click', () => applyCellPick(cellPick.target, new Set()));
  $('pick-invert').addEventListener('click', () => applyCellPick(cellPick.target, inverted(keys(), on())));
  $('pick-isolate').addEventListener('click', () => {
    if (state.selected) isolateCell(state.selected, cellPick.target);
  });
  for (const group of box.querySelectorAll('.cell-pick-how')) {
    const by = group.dataset.by;
    for (const button of group.querySelectorAll('button')) {
      button.addEventListener('click', () => {
        const picked = by === 'volume'
          ? pickedKeys(records(), { volume: $('pick-volume').value || null })
          : pickedKeys(records(), { pattern: $('pick-label').value });
        if (!picked.size) {
          flareStatus(by === 'volume' ? 'No loaded cell is in that volume'
            : `No loaded cell's label matches "${$('pick-label').value.trim()}"`);
          return;
        }
        applyCellPick(cellPick.target, applied(on(), picked, button.dataset.how));
      });
    }
  }
  // Enter in the label box is Only.
  $('pick-label').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    box.querySelector('.cell-pick-how[data-by="label"] [data-how="only"]').click();
  });
  $('pick-label').addEventListener('input', () => drawCellPick());
  show();
  drawCellPick();
}

/** The picks' switch, the volumes of the loaded cells, and the words that follow the target. */
function drawCellPick() {
  if (!cellPick || cellPick.box.hidden) return;
  const { box, target } = cellPick;
  for (const button of box.querySelectorAll('.cell-pick-target button')) {
    button.setAttribute('aria-pressed', String(button.dataset.target === target));
  }
  const records = [...state.neurons.values()];
  const none = records.length === 0;
  const select = $('pick-volume');
  const was = select.value;
  const volumes = volumesOf(records);
  select.replaceChildren(...volumes.map(({ source, count }) => {
    const option = document.createElement('option');
    option.value = source;
    option.textContent = `${volumeLongName(source)} (${count})`;
    return option;
  }));
  if (volumes.some((v) => v.source === was)) select.value = was;
  const verb = target === 'shown' ? 'Show' : 'Select';
  const focus = selectedRecord();
  const say = (id, text, title) => {
    const b = $(id);
    b.textContent = text;
    helpOn(b, title);
    b.disabled = none;
  };
  say('pick-all', 'All', `${verb} every cell`);
  say('pick-none', 'None', target === 'shown' ? 'Hide every cell' : 'Select no cell');
  say('pick-invert', 'Invert', target === 'shown'
    ? 'Show the hidden cells and hide the shown ones'
    : 'Select the cells not selected, and not the ones that are');
  say('pick-isolate', focus ? `Isolate c${focus.id}` : 'Isolate',
    focus ? `${verb} only c${focus.id} (${volumeLongName(focus.source)}), the cell open in the list; `
      + `every other cell not. Also in each cell's right-click menu` : 'Open a cell in the list first');
  $('pick-isolate').disabled = !focus;
  const volumeWords = select.value ? `of ${volumeLongName(select.value)}` : 'of the volume';
  const label = $('pick-label').value.trim();
  const labelWords = label ? `labeled "${label}"` : 'whose label matches';
  for (const group of box.querySelectorAll('.cell-pick-how')) {
    const what = group.dataset.by === 'volume' ? volumeWords : labelWords;
    for (const button of group.querySelectorAll('button')) {
      helpOn(button, pickTitle(what, button.dataset.how, target));
      button.disabled = none || (group.dataset.by === 'label' && !label);
    }
  }
  select.disabled = none;
}

/** Make `next` the cells on for `target` ('shown' or 'selected'), touching only those that change. */
function applyCellPick(target, next) {
  const records = [...state.neurons.values()];
  const all = records.map((r) => r.key);
  const before = onKeys(records, target, state.selection);
  const changed = changes(all, before, next);
  if (changed.length) {
    if (target === 'shown') setShownKeys(next);
    else setSelection(next);
    persist();
    renderNeuronList();
  }
  statusEl.textContent = `${pickText(target, next.size, all.length)}`
    + (changed.length ? '' : ' (no change)');
  statusEl.className = 'status';
  holdStatusLine();
}

/** One cell on for `target`, every other off: the picks' Isolate and the right-click menu's. */
function isolateCell(key, target) {
  if (!state.neurons.has(key)) return;
  applyCellPick(target, isolated([...state.neurons.keys()], key));
}

/**
 * The toolbars that stay one row (2.90.0, toolrow.js; the layout audit's R5): what does
 * not fit goes into a ⋯ menu at the row's end, the least used first (each item's data-fold).
 */
const toolRows = {};

function initToolRows() {
  const rows = [
    ['render', 'render-tools', "More of the 3D render's tools"],
    ['compare', 'compare-tools', "More of Render compare's tools"],
    ['network', 'net-tools', "More of the network's tools"],
    ['strata', 'strata-tools', "More of the chart's tools"],
    ['matrix', 'cx-matrix-tools', "More of the matrix's controls"],
  ];
  for (const [key, id, label] of rows) {
    const row = document.getElementById(id);
    if (row) toolRows[key] = new ToolRow(row, { label });
  }
}

/**
 * The panels that fold to a line (2.90.0, drawer.js; the layout audit's R4): Render
 * compare's Position shift, the Network's link types, Connectivity's
 * Intermediate nodes and Paths.  Each starts open at the Spacious size tier only, and a
 * person's own choice is kept.
 */
let foldingPanels = null;

function bindFoldingPanels() {
  const drawer = (name) => poppable(new Drawer(document.querySelector(`[data-drawer="${name}"]`)));
  foldingPanels = {
    shift: drawer('compare-shift'),
    legend: drawer('net-legend'),
    nodes: drawer('cx-nodes'),
    paths: drawer('cx-paths'),
  };

  // Render compare's Position shift: the pair it draws and what the strip's chip says.
  const shiftHost = $('compare-shifts');
  const shiftSummary = () => {
    const pair = shiftHost.querySelector('select')?.selectedOptions[0]?.textContent.trim();
    const chip = shiftHost.querySelector('.status-chip:not([hidden])')?.textContent.trim();
    foldingPanels.shift.summary([pair, chip].filter(Boolean).join(' · '));
  };
  new MutationObserver(shiftSummary).observe(shiftHost, { childList: true, subtree: true, characterData: true });
  shiftHost.addEventListener('change', shiftSummary);

  // Connectivity: a click on a cell of the matrix or the node table lists its paths, so
  // the Paths panel opens to show them (not kept: folded, it starts folded next time).
  for (const id of ['cx-matrix', 'cx-nodes']) {
    $(id).addEventListener('click', () => queueMicrotask(() => {
      if (!$('cx-clear').hidden && !foldingPanels.paths.isOpen) foldingPanels.paths.set(true, { keep: false });
    }));
  }

  // Analyses: every card folds to its title; these fold or open them all.
  $('analyses-fold-all').addEventListener('click', () => setAllIn($('analysis-cards'), false));
  $('analyses-open-all').addEventListener('click', () => setAllIn($('analysis-cards'), true));
  $('settings-fold-all').addEventListener('click', () => setAllIn($('settings-panel'), false));
  $('settings-open-all').addEventListener('click', () => setAllIn($('settings-panel'), true));
  $('settings-reset-layout').addEventListener('click', () => settings?.resetLayout());
}


let fullscreenNoticeShown = false;
let fullscreenNotice = '';   // the line said on entering full screen, taken back on leaving it

function initFullscreen() {
  const button = $('fullscreen-btn');
  button?.addEventListener('click', () => toggleFullscreen());
  renderer.onToggleFullscreen = () => toggleFullscreen();
  watchFullscreen((on) => {
    document.body.classList.toggle('fullscreen', on);
    if (button) {
      button.textContent = on ? 'Exit full screen' : 'Full screen';
      button.setAttribute('aria-pressed', String(on));
      helpOn(button, on
        ? `Back to the browser window (f, or the browser's ${browserShortcut()})`
        : `Fill the screen with the page (f, or the browser's ${browserShortcut()}): it is laid out for the `
          + 'screen as for any window of that size, and the cell list stays shown or hidden as it was');
    }
    if (on && !fullscreenNoticeShown) {
      fullscreenNoticeShown = true;
      fullscreenNotice = `Full screen — f or ${browserShortcut()} leaves`;
      statusEl.textContent = fullscreenNotice;
      statusEl.className = 'status';
    }
    // Left on the status line after full screen ended, it told a person in a window how
    // to leave full screen (the user's screenshot of 2026-12-15).
    if (!on && fullscreenNotice && statusEl.textContent === fullscreenNotice) {
      statusEl.textContent = 'ready';
      statusEl.className = 'status';
    }
  });
}

/**
 * Drop everything drawn from a cell's old positions, so the next draw asks again.
 * Its surfaces too, unless the cell is merely unloaded (`keepSurfaces`): their
 * keys say which copy of the cell they are of, so they stay for an Undo to find.
 * Its outlines, annotations and skeleton stay in `keptExtras`, by the state they
 * are of, for a later load at that state; the next draw asks for them there first.
 */
function forgetDrawn(record, { keepSurfaces = false, keepDrawn = false } = {}) {
  if (!keepSurfaces) dropWithPrefix(meshCache, `${record.key}|`);
  skeletonCache.delete(record.key);
  flatSkeletonCache.delete(record.key);
  nodesCache.delete(record.key);
  nodesAsked.delete(record.key);
  edgesCache.delete(record.key);
  outlinesCache.delete(record.key);
  annoWireCache.delete(record.key);
  damagedCache.delete(record.key);
  damagedAsked.delete(record.key);
  // `keepDrawn`: what is on screen stays until the next draw replaces it, piece by
  // piece (the manual moves' Apply: the cell never leaves the screen while it builds).
  if (keepDrawn) {
    errorMap?.cancel(record.key);
    return;
  }
  errorMap?.forget(record.key);
  renderer.removeAll(record.key);
  // The points a build shows while it waits live under a key of their own, which
  // removeAll does not know: a cell let go of mid-build left them on screen.
  renderer.removePoints(waitingKey(record));
}

/**
 * Where one cell's annotations are drawn: Viking's current section transforms
 * (`registration`, on or off) and Viking's section correction (`corrections`:
 * 'off' or 'neighbor', the residual field).  The server moves the annotations when it loads the cell,
 * so this loads it again (from its cache, not Viking) with both settings and
 * redraws everything; the setting not being changed is passed as it is.
 */
/**
 * One cell's loads, one at a time and in the order they were asked for, so
 * the server ends with the settings of the last one.
 */
const loadQueues = new Map();
function loadInOrder(key, body) {
  const prior = loadQueues.get(key) ?? Promise.resolve();
  const next = prior.catch(() => {}).then(() => api.load(body));
  loadQueues.set(key, next);
  const settle = () => { if (loadQueues.get(key) === next) loadQueues.delete(key); };
  next.then(settle, settle);
  return next;
}

/**
 * Load a cell again under its own settings and with its manual moves (the move
 * panel's Apply, the Manual moves list), and draw it from the copy the server
 * moved; the markers on it go where its annotations now are.  The surfaces
 * already built stay cached (their key holds the moves they were built with), so
 * undoing a move draws the surface from before at once.  Resolves the new record,
 * or null when the cell went or was loaded again meanwhile.
 */
async function reloadWithMoves(record) {
  const live = state.neurons.get(record.key) ?? record;
  const detail = await loadInOrder(record.key, {
    id: live.id, source: live.source, include_synapses: true, check_fresh: false,
    section_corrections: live.corrections, live_registration: live.registration,
  });
  if (!state.neurons.has(record.key)) {
    api.unload(record.source, record.id).catch(() => {});
    return null;
  }
  const fresh = upsertNeuron(detail, { select: false });
  // Drawing the cell again lets go of the selection and the markers on it: they
  // come back, where its moved annotations are now.  The cell stays drawn as it was
  // while the moved copy builds (its surface, rings and skeleton each replaced as
  // the new one comes), rather than leaving the screen for the build.
  const kept = {
    primary: renderer.selection, above: renderer.markers.above, below: renderer.markers.below,
    slices: { ...renderer.slices },
  };
  forgetDrawn(fresh, { keepSurfaces: true, keepDrawn: true });
  // The moved copy's rings, outlines and skeleton are asked for beside its surface's
  // build, and drawn with the surface (the user's choice, 2026-10-20: the screen never
  // shows two copies at once; the moves' preview stands in until then).
  await addToScene(fresh, { frame: false, extrasEarly: true });
  if (loadGeneration(record.key) !== fresh.loadGen) return null;
  await remarkMoved(fresh, kept);
  renderNeuronListWhenIdle();
  persist();
  return fresh;
}

/**
 * Put back the selection and markers `kept` from before `record` was drawn again,
 * those on it where its annotations are drawn now, the arrow keys' marker with them.
 */
async function remarkMoved(record, kept) {
  const nodes = await nodesFor(record);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const moved = (item) => {
    if (!item || item.kind !== 'annotation' || item.key !== record.key) return item;
    const node = byId.get(item.locationId);
    const next = node ? { ...item, point: [...node.xyz_um], zUm: node.xyz_um[2], section: node.z_section } : item;
    if (activeMarker === item) activeMarker = next;
    return next;
  };
  const primary = moved(kept.primary);
  if (primary && renderer.selection !== primary) renderer.select(primary, { keepMarkers: true });
  for (const slot of ['above', 'below']) {
    const next = moved(kept[slot]);
    if (next && renderer.markers[slot] !== next) renderer.setMarker(slot, next, { pulse: false });
  }
  // A z-slice is read again, where the annotations on its section are drawn now.
  for (const slot of SLOTS) {
    const slice = kept.slices?.[slot];
    if (!slice || !renderer.slotItem(slot)) continue;
    if (!renderer.slices[slot] || slice.items.some((c) => c.key === record.key)) retakeSlice(slot, slice).catch(fail);
  }
}

/** Select one of `record`'s annotations by its Location ID and bring it into view (the Manual moves list). */
async function flyToAnnotation(record, locationId) {
  const nodes = await nodesFor(record);
  const node = nodes.find((n) => n.id === locationId);
  if (!node) {
    flareStatus(`Annotation ${locationId} is no longer in c${record.id}`);
    return;
  }
  renderer.select({
    kind: 'annotation', key: record.key, locationId, point: [...node.xyz_um],
    zUm: node.xyz_um[2], section: node.z_section, radius: node.radius_um,
  });
  activeMarker = renderer.selection;
  const distance = renderer.camera.position.distanceTo(renderer.controls.target);
  await renderer.flyTo(renderer.toWorld(node.xyz_um, record.source), { distance });
}

async function setRegistration(record, changes) {
  // The control that asked for this: while it still has the focus the list is its own to rebuild.
  const origin = document.activeElement;
  const live = state.neurons.get(record.key) ?? record;
  const before = { registration: live.registration, corrections: live.corrections };
  const want = { ...before, ...changes };
  // Kept on the cell at once: a second click before this load returns builds
  // on this one's choice, not on the settings from before it.
  live.registration = want.registration;
  live.corrections = want.corrections;
  // A mode, or 'off'; true and false are how a cell saved before the modes says it.
  const correcting = 'corrections' in changes && correctionSetting(changes.corrections) !== 'off';
  const modeName = MODE_LABELS.neighbor.toLowerCase();
  const turning = 'registration' in changes
    ? `${changes.registration ? 'Applying' : 'Removing'} Viking's current section transforms`
    : correcting ? `Applying Viking's section correction (${modeName})`
      : "Removing Viking's section correction";
  statusEl.textContent = `${turning} for c${record.id}…`;
  statusEl.className = 'status';
  try {
    const detail = await loadInOrder(record.key, {
      id: record.id, source: record.source, include_synapses: true,
      live_registration: want.registration, section_corrections: want.corrections,
    });
    // Unloaded while this load was under way: the row is gone, and so is the
    // choice.  The server holds a copy nobody will ask for again.
    if (!state.neurons.has(record.key)) {
      api.unload(record.source, record.id).catch(() => {});
      return;
    }
    // The record carries the latest choice over (upsertNeuron), which may be
    // a later click's; that click's load follows this one and draws last.
    // The cell's tick is the user's: this is not a request to select it.
    const fresh = upsertNeuron(detail, { select: false });
    forgetDrawn(fresh);
    // The new copy's rings, outlines and skeleton are asked for while its surface
    // builds, as an Apply's are: one after another once it was drawn, they came
    // 0.5 to 2.0 s after it (production, 2026-10-20).
    await addToScene(fresh, { frame: false, extrasEarly: true });
    // Loaded again meanwhile: the newer load draws and reports.
    if (loadGeneration(record.key) !== fresh.loadGen) return;
    // The box ticked or the mode chosen is already in the record, so a list
    // that waits for the focus to leave a dropdown shows what was chosen.  The dropdown
    // that asked for this load is the one still focused: it is rebuilt now, or its section
    // would keep the numbers of the mode it was changed from; any other one is waited for.
    if (document.activeElement === origin) renderNeuronList();
    else renderNeuronListWhenIdle();
    persist();
    const lr = detail.summary?.live_registration;
    const sc = detail.summary?.section_correction;
    if ('registration' in changes) {
      if (changes.registration && !lr?.applied) {
        flareStatus(`c${record.id}: drawn at the stored positions — ${lr?.note || 'no answer'}`);
      } else {
        statusEl.textContent = changes.registration
          ? `c${record.id}: ${lr.n_moved.toLocaleString('en-US')} annotations where Viking's `
            + `current transforms put them, at most ${lr.max_um.toFixed(2)} µm from their stored position`
          : `c${record.id}: drawn at Viking's stored positions`;
      }
    } else if (correcting && !sc?.applied) {
      flareStatus(`c${record.id}: no section correction applied — ${sc?.note || 'no answer'}`);
    } else {
      statusEl.textContent = correcting
        ? `c${record.id}: ${sc.n_moved.toLocaleString('en-US')} annotations moved by Viking's `
          + `section correction (${modeName}), at most ${sc.max_um.toFixed(2)} µm`
        : `c${record.id}: Viking's section correction removed`;
    }
  } catch (error) {
    // Not loaded: the cell is as it was, so its checkboxes go back too
    // (unless a later click has changed them since).
    const now = state.neurons.get(record.key);
    if (now && now.registration === want.registration && now.corrections === want.corrections) {
      now.registration = before.registration;
      now.corrections = before.corrections;
      renderNeuronList();
    }
    fail(error);
  }
}

/**
 * Re-fetch a cell from Viking, bypassing every cache, and redraw it.  Resolves
 * true when it was redrawn, false when the cell was unloaded meanwhile; a
 * failure throws (updateCell and Refresh all each say it their own way).
 */
async function refetchCell(record) {
  // The choices as the cell holds them now: `record` may be a copy from
  // before a Registration click.
  const now = state.neurons.get(record.key) ?? record;
  const detail = await loadInOrder(record.key, {
    id: record.id, source: record.source,
    include_synapses: true, refresh: true,
    section_corrections: now.corrections, live_registration: now.registration,
  });
  // Unloaded while Viking was asked: do not bring the row back.
  if (!state.neurons.has(record.key)) {
    api.unload(record.source, record.id).catch(() => {});
    return false;
  }
  // The whole point of Update is fresh data: fold the new summary and
  // synapse counts back into the record instead of discarding them, and draw
  // the record that holds them (upsertNeuron makes a new one; `record` is the
  // one from before).  Freshly fetched: nothing newer can exist in Viking at
  // this moment.  Updating is not a request to select the cell.
  const fresh = upsertNeuron(
    { ...detail, freshness: { stale: false, loaded: detail.summary?.data_stamp, live: null } },
    { select: false });
  forgetDrawn(fresh);
  await addToScene(fresh, { frame: false, extrasEarly: true });
  renderNeuronListWhenIdle();
  return true;
}

async function updateCell(record) {
  statusEl.textContent = `Updating c${record.id} from Viking…`;
  statusEl.className = 'status';
  try {
    if (await refetchCell(record)) statusEl.textContent = `c${record.id} updated`;
  } catch (error) { fail(error); }
}

/** The most cells the freshness route takes in one request (routes.FreshnessBatchBody). */
const FRESHNESS_BATCH = 500;

/**
 * Whether Viking has edited these cells since they were fetched, in one
 * request per volume (Viking's StructureFreshnessBatch), after a batch load
 * rather than one live query per cell during it.  Best effort and in the
 * background: the dots and the "edited in Viking" count appear when it
 * answers, and a failure leaves the cells unmarked, as an unreachable Viking
 * always has.  `quiet` (the minute check) asks without the status line's
 * "checking…" and "ready".
 */
async function checkFreshness(records, { quiet = false } = {}) {
  const cells = records.filter(Boolean);
  if (!cells.length) return null;
  // What it found, for Check Viking's status line and the minute check's notice.
  const found = { asked: cells.length, answered: new Set(), changed: false, error: null };
  vikingPoll.inFlight += 1;
  try {
    // The route answers at most FRESHNESS_BATCH cells; a larger session asks in pieces.
    for (let from = 0; from < cells.length; from += FRESHNESS_BATCH) {
      const ask = quiet ? api.freshnessPoll : api.freshnessBatch;
      const { cells: answers } = await ask(
        cells.slice(from, from + FRESHNESS_BATCH).map((r) => ({ source: r.source, id: r.id })));
      for (const answer of answers || []) {
        const record = state.neurons.get(keyOf(answer.source, answer.id));
        if (record && answer.freshness) {
          if (JSON.stringify(record.freshness) !== JSON.stringify(answer.freshness)) found.changed = true;
          record.freshness = answer.freshness;
          found.answered.add(record.key);
        }
      }
    }
    // Only when an answer differs from what the cell held: the minute check (2.158.0)
    // must not redraw the list every minute, whose cost chip asks for its estimate and
    // writes "ready" over whatever the status line was saying.
    if (found.changed) renderNeuronListWhenIdle();
  } catch (error) {
    console.warn('freshness check skipped:', error);
    found.error = error;
  } finally {
    // Any check, answered or failed, puts the minute check's next ask a minute away.
    vikingPoll.inFlight -= 1;
    vikingPoll.last = Date.now();
  }
  return found;
}

/**
 * The minute check (2.158.0, the user's choice of 2026-12-16): a visible tab with
 * cells asks Viking every minute whether any was edited since it was fetched, the
 * batch Check Viking sends, quietly.  A hidden tab asks nothing; shown again it asks
 * at once if a minute has passed (appcore.js vikingPollDue).  A cell it finds newly
 * edited is marked as after a load and named on the status line once; a failure says
 * nothing and is asked again a minute later.  `intervalMs` and `tickMs` are read at
 * each tick, so the browser check can shorten them (window.sbfsem.vikingPoll).
 */
const vikingPoll = { intervalMs: VIKING_POLL_MS, tickMs: 10_000, last: Date.now(), inFlight: 0, timer: 0, asks: 0 };

async function pollViking() {
  const records = [...state.neurons.values()];
  // A load under way asks Viking itself once its cells are drawn (loadCells' checkFreshness),
  // which puts the next minute a minute after it: asked now too, a cell listed but still
  // building was asked about twice, 3 ms apart, when the page had been open a minute.
  if (!vikingPollDue({
    visible: document.visibilityState === 'visible', cells: records.length, last: vikingPoll.last,
    now: Date.now(), inFlight: vikingPoll.inFlight > 0 || loadsUnderway.size > 0, interval: vikingPoll.intervalMs,
  })) return;
  vikingPoll.asks += 1;
  const before = new Set(records.filter((r) => r.freshness?.stale).map((r) => r.key));
  const found = await checkFreshness(records, { quiet: true });
  if (!found || found.error) return;
  const now = records.filter((r) => state.neurons.get(r.key) === r && found.answered.has(r.key)
    && r.freshness?.stale && !before.has(r.key));
  if (!now.length) return;
  const at = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  statusEl.textContent = vikingNoticeText(now.map((r) => r.id), at);
  statusEl.className = 'status';
  holdStatusLine(8000);
}

function scheduleVikingPoll() {
  clearTimeout(vikingPoll.timer);
  vikingPoll.timer = setTimeout(() => {
    pollViking().catch((error) => console.warn('minute check skipped:', error)).finally(scheduleVikingPoll);
  }, vikingPoll.tickMs);
}

/**
 * The cell list's Check Viking (2.153.0): whether Viking has edited any loaded cell
 * since it was fetched, asked now, in one request per volume.  It fetches nothing again
 * and builds nothing: an edited cell gets its dot, its ↻ says what changed, and the
 * list's count says how many.  The page also asks by itself when cells load and, since
 * 2.158.0, every minute while the tab is shown (pollViking).
 */
async function checkViking() {
  const records = [...state.neurons.values()];
  if (!records.length) return;
  const button = $('check-viking');
  button.disabled = true;
  statusEl.textContent = `Asking Viking whether ${records.length === 1 ? 'c' + records[0].id
    : `the ${records.length} loaded cells`} changed…`;
  statusEl.className = 'status';
  try {
    const found = await checkFreshness(records);
    const at = new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const still = records.filter((r) => state.neurons.get(r.key) === r);
    const said = vikingCheckText({
      asked: still.length,
      edited: still.filter((r) => found?.answered.has(r.key) && r.freshness?.stale).map((r) => r.id),
      unanswered: still.filter((r) => !found?.answered.has(r.key)).map((r) => r.id),
      error: found?.error ? (found.error instanceof ApiError ? found.error.detail : found.error.message) : null,
      at,
    });
    // Its answer is held from the busy tracker's "ready", long enough to read a list of cells.
    statusEl.textContent = said.text;
    statusEl.className = said.error ? 'status error' : 'status';
    holdStatusLine(8000);
    if (!found?.error) button.dataset.checked = at;
  } finally {
    button.disabled = !state.neurons.size;
    checkVikingTitle();
  }
}

/** Check Viking's hover: what it does, and when it last asked. */
function checkVikingTitle() {
  const button = $('check-viking');
  if (!button) return;
  const last = button.dataset.checked ? ` Last asked at ${button.dataset.checked}.` : '';
  helpOn(button, 'Ask Viking now whether any loaded cell was edited since it was fetched: one request '
    + 'per volume, nothing fetched again or rebuilt. An edited cell gets a dot and its ↻ says what '
    + 'changed; ↻ above the list fetches every cell again. The page also asks by itself when cells '
    + `load and every minute while this tab is shown.${last}`);
}

/** What changed in Viking, for the refresh button's tooltip. */
function freshnessNote(record) {
  const f = record.freshness;
  const counts = Number.isFinite(f.live_count) && Number.isFinite(f.loaded_count)
    && f.live_count !== f.loaded_count
    ? `; ${f.loaded_count.toLocaleString()} annotations loaded, ${f.live_count.toLocaleString()} now`
    : '';
  if (f.children_stale) {
    return `c${record.id}'s synapses or other child structures were edited in Viking `
      + 'after this data was fetched; its own annotations, and so its surface, did not change — refresh';
  }
  return `c${record.id} was edited in Viking (${humanStamp(f.live)}) after this data was `
    + `fetched (${humanStamp(f.loaded)})${counts} — refresh`;
}

/** Re-fetch every loaded cell from Viking, stale ones first. */
async function refreshAllCells() {
  const records = [...state.neurons.values()]
    .sort((a, b) => Number(!!b.freshness?.stale) - Number(!!a.freshness?.stale));
  if (!records.length) return;
  const staleCount = records.filter((r) => r.freshness?.stale).length;
  let done = 0;
  const failed = [];
  const button = $('refresh-all');
  button.disabled = true;
  try {
    await inParallel(records, LOAD_CONCURRENCY, async (record) => {
      if (!state.neurons.has(record.key)) return;
      try {
        if (await refetchCell(record)) done += 1;
      } catch (error) {
        console.error(error);
        failed.push({ record, error });
      }
      statusEl.textContent = `Refreshed ${done} of ${records.length} from Viking…`;
      statusEl.className = 'status';
    });
    // The count is of the cells that were refreshed; the ones that were not are
    // named with the first reason, instead of the last progress line saying all
    // went well.
    statusEl.textContent = `Refreshed ${done} cell(s) from Viking`
      + (staleCount ? ` (${staleCount} had been edited)` : '')
      + (failed.length
        ? ` — ${failed.length} failed: ${failed.map((f) => `c${f.record.id}`).join(', ')} `
          + `(${failed[0].error instanceof ApiError ? failed[0].error.detail : failed[0].error.message})`
        : '');
    statusEl.className = failed.length ? 'status error' : 'status';
  } finally {
    button.disabled = false;
    renderNeuronListWhenIdle();
  }
}

function humanStamp(value) {
  if (!value) return 'unknown time';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString();
}

// -- context menu on rendered cells ---------------------------------------
// The RenderApp right-click menu, ported: right-click a cell in the 3D view
// (a click, not a pan drag) and act on that cell directly.

function hideContextMenu() {
  const menu = document.getElementById('ctx-menu');
  if (!menu) return;
  menu.remove();
  // A chooser row may have been lighting up a candidate that was not chosen.
  renderer?.preview(null);
}

/**
 * The right-click menu.  Opened on the render it comes with `candidates`, what
 * the right click found under the pointer (render3d.js `contextCandidatesAt`:
 * annotations, a skeleton branch, a synapse type, the cells' surfaces, nearest
 * first); opened from a cell's row in the list it comes with a `key` and nothing
 * else.  The menu is about the first of the candidates until a row of its list
 * says otherwise, and `chosen` is the row that did.
 */
function contextMenuFor({
  key, point = null, clientX, clientY, candidates = [], chosen = null, pane = false, paneIndex = null, at = null,
}) {
  hideContextMenu();
  // A panel this menu opened last time; not in hideContextMenu, which every
  // click outside the menu calls -- including the clicks inside that panel.
  closeAnnotators();
  const rows = candidates.filter((c) => state.neurons.has(c.key));
  const context = rows.find((c) => sameCandidate(c, chosen)) ?? rows[0] ?? null;
  if (context) {
    key = context.key;
    point = renderer.toWorld(context.point, state.neurons.get(context.key).source);
  }
  const record = key ? state.neurons.get(key) : null;
  // Off every cell there is still one thing to offer: a cell hidden past its
  // last annotation has nothing left to right-click.
  const cut = record ? [] : [...state.neurons.values()].filter(hasZHide);
  if (!record && !cut.length && !renderer.selection) return;

  const menu = document.createElement('div');
  menu.id = 'ctx-menu';
  menu.className = 'ctx-menu';
  const title = document.createElement('div');
  title.className = 'ctx-title';
  title.textContent = record
    ? (context ? contextTitle(context, namingOf(record.key)) : `c${record.id}`)
    : (cut.length ? 'Hidden by Z' : 'Selection');
  menu.append(title);
  // More than one thing under the pointer: the choice, above the menu's own
  // items, which all stay.  A row selects what the render's selection can hold
  // (an annotation, a branch, a synapse type) and makes the menu about it;
  // the surface and the rest only make it about their cell.
  if (record && offersChoice(rows)) {
    // (In a Render compare pane the render's selection is not the pane's, so a row
    // only makes the menu about it.)
    menu.append(...underThePointer(rows, context, (row) => {
      if (!pane && SELECTABLE_KINDS.has(row.kind)) choose(row);
      // The menu again, about the row, where it was (it moves only as far as a taller
      // one must), and the render's keys -- the arrows step the markers -- still work.
      const was = document.getElementById('ctx-menu')?.getBoundingClientRect();
      contextMenuFor({
        key, point, clientX, clientY, candidates, chosen: row, pane, paneIndex,
        at: was ? { x: was.left, y: was.top } : null,
      });
      if (!pane) renderer.webgl.domElement.focus();
    }, { light: !pane }));
  }

  const item = (label, run, { checked = false } = {}) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'ctx-item';
    el.textContent = (checked ? '✓ ' : '') + label;
    el.addEventListener('click', async () => {
      hideContextMenu();
      await run();
    });
    menu.append(el);
    return el;
  };
  const submenu = (label, entries) => {
    const holder = document.createElement('div');
    holder.className = 'ctx-item ctx-parent';
    holder.textContent = `${label} ▸`;
    const sub = document.createElement('div');
    sub.className = 'ctx-sub';
    for (const [subLabel, run] of entries) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'ctx-item';
      el.textContent = subLabel;
      el.addEventListener('click', async () => {
        hideContextMenu();
        await run();
      });
      sub.append(el);
    }
    // A submenu low in the window rises just enough to stay on screen: the
    // last ones (the exports) otherwise open past its bottom edge.  One that
    // would open past the right edge (the menu is against it: the list of what is
    // under the pointer makes it wide) opens to the left of its item instead.
    holder.addEventListener('mouseenter', () => {
      sub.style.top = '';
      sub.style.left = '';
      sub.style.right = '';
      const box = sub.getBoundingClientRect();
      const over = box.bottom - (window.innerHeight - 8);
      if (over > 0) sub.style.top = `${-4 - over}px`;
      if (box.right > window.innerWidth - 8) {
        sub.style.left = 'auto';
        sub.style.right = 'calc(100% - 4px)';
      }
    });
    holder.append(sub);
    menu.append(holder);
  };

  // Turn about the point right-clicked, or about the middle again (P does both).  In a
  // Render compare pane, that pane's (with Sync cameras every pane's: compare.js).
  const pivotItem = () => {
    const view = pane ? compare?.panes[paneIndex]?.renderer : renderer;
    if (!view) return;
    if (view.pivotPoint()) {
      helpOn(item('Rotate about the middle of the view again (P)', () => view.clearPivot('off')), 'Turns pivot about the middle of the picture again, as they did before a point was chosen');
    } else if (record) {
      helpOn(item('Rotate about this point (P)', () => (pane ? compare.pivotAt(paneIndex, clientX, clientY)
        : pivotAt(clientX, clientY))), 'Every turn pivots about this point from now on, so it stays where it is on the screen '
        + '(the middle of the annotation here, so a process turns about its own axis)');
    }
  };


  // Off every cell -- the surface hidden, only rings under the pointer -- the
  // markers still say which cell they are on.
  const marked = !record && renderer.selection?.kind === 'annotation'
    ? state.neurons.get(renderer.selection.key) : null;
  const deselect = () => {
    if (!renderer.selection) return;
    const withMarkers = renderer.markers.above || renderer.markers.below;
    helpOn(item('Deselect', () => renderer.clearSelection()), `${describeCandidate(renderer.selection)}${withMarkers ? ' and its red and blue markers' : ''}`
      + ' — also Esc (the markers first), or a click on empty space');
  };
  // Moving the chosen annotation by hand (2026-10-19): the one the arrow keys act on.
  const moveItem = () => {
    const t = moves?.target();
    if (!t || !volumeProvides(t.record.source, 'manual_moves')) return;
    if (moves.active) {
      if (moves.hasSet()) {
        helpOn(item(`Move annotation ${t.item.locationId} alone (Esc)`, () => moves.clearPicks()), 'Let go of the annotations added or taken out by hand, and of Its section or Sections');
      }
      helpOn(item(moves.dragOn ? 'Drag off: a drag turns the view (d)' : 'Drag to move (d)', () => moves.toggleDrag()), 'On, a drag over the view moves what the arrows move in the screen\'s plane (Xp, Yp; Zp held)');
      helpOn(item('Straighten these (s)', () => moves.straighten()), 'Move what the arrows move toward the panel\'s Target (a smooth curve through its neighbors along the skeleton, '
        + 'the straight line through them, or a drawn guide), in X and Y on each one\'s own section; Esc puts it back');
      helpOn(item('Draw a guide to line them up (g)', () => moves.drawGuide()), 'Draw an arrow or a curve over the view, then put what the arrows move on it: centers or an edge');
      helpOn(item('Keep moves, next set (Enter)', () => moves.keep()), 'Keep these moves and start a new set; nothing is built until Done');
      helpOn(item('Done: re-render (⇧Enter, Esc)', () => moves.stop()), 'Leave move mode and draw the surface again, once, with every move kept');
      return;
    }
    helpOn(item(`Move annotation ${t.item.locationId} by hand… (g)`, () => moves.start()), `Move the ${SLOT_NAMES[t.slot]} annotation further than Viking's correction did: ←/→ along X, Y, Z, `
      + 'the viewport\'s axes or its own shift; kept with the cell under its Registration setting, '
      + 'never written to Viking');
  };
  if (!record) {
    if (marked) zLevelItems(item, marked, ` c${marked.id}`);
    for (const r of cut) item(`Restore full render of c${r.id}`, () => restoreZ(r));
    if (!pane) zSliceItems(item, context);
    moveItem();
    deselect();
    pivotItem();
    placeContextMenu(menu, at?.x ?? clientX, at?.y ?? clientY);
    return;
  }

  item('Update', () => updateCell(record));
  item('Remove', () => unloadCell(record));
  // Only this cell shown, or only this cell selected (2.166.0; 'Enabled' 2.170.0, 'Selected' since 2.199.0): two things, never tied.
  if (!pane && state.neurons.size > 1) {
    submenu('Isolate', [
      [`Show only c${record.id}`, () => isolateCell(record.key, 'shown')],
      [`Select only c${record.id}`, () => isolateCell(record.key, 'selected')],
    ]);
  }
  // The lab's marks (2.213.0): Advanced Find's Confidence is learned from them, shared by the volume's readers.
  if (!pane) {
    const markCell = async (mark, word) => {
      try {
        const done = await api.setCellMark(record.source, record.id, mark);
        statusEl.textContent = `c${record.id} of ${done.volume} ${mark ? `marked ${word}` : 'no longer marked'}, for everyone `
          + 'who may read it: Advanced Find learns its Confidence from these marks.';
        statusEl.className = 'status';
        advancedFind?.noteMark?.(record.source, record.id, done.mark);
      } catch (error) {
        statusEl.textContent = `c${record.id} was not marked: ${error.message}`;
        statusEl.className = 'status error';
      }
    };
    submenu('Mark', [
      ['Complete: a whole cell', () => markCell('complete', 'Complete')],
      ['Incomplete: not a whole cell', () => markCell('incomplete', 'Incomplete')],
      ['Not one cell: a merge or a fragment', () => markCell('not_one_cell', 'Not one cell')],
      ['Clear the mark', () => markCell(null, '')],
    ]);
  }
  item('Change Color', () => {
    const input = document.createElement('input');
    input.type = 'color';
    input.value = record.color;
    input.style.position = 'fixed';
    input.style.left = `${clientX}px`;
    input.style.top = `${clientY}px`;
    input.style.opacity = '0';
    document.body.append(input);
    input.addEventListener('input', () => {
      setColor(record.key, input.value);
      renderNeuronList();
    });
    input.addEventListener('change', () => input.remove());
    input.click();
  });
  // The cell's look at one pick (2026-10-19), then a button to give it to every cell.
  submenu('Visualizations', visualizationItems(record, visualizationContext(), { x: clientX, y: clientY }));
  // Its default, remembered and named renders, as the open row's Render list (2.114.0).
  submenu('Renders', renderItems(record, renderMenuContext()));
  // The render this cell is drawn with, into the Render settings panel (2.185.0): the selected
  // cells' editor, so Apply then draws them with it.  Focus and the boxes stay as they are.
  // Not in a Render compare pane, whose layers have options panels of their own.
  if (!pane) {
    const put = item('Load render settings', () => {
      const live = state.neurons.get(record.key) ?? record;
      const render = normalizeRender(live.render);
      writeControls(render);
      updateScopeNote();
      // Open as the left column's Render settings opens it, or bring its window to the front.
      if (renderDock?.popped) renderDock.popOut();
      else if (renderDock && !renderDock.shown) renderDock.dock();
      statusEl.textContent = loadRenderNote({
        cell: `c${live.id}`,
        technique: techniqueLabel(render),
        enabled: selectedRecords().map((r) => `c${r.id}`),
        fallback: live.fallback?.text ?? '',
      });
      statusEl.className = 'status';
    });
    helpOn(put, `Put the render c${record.id} is drawn with now (its technique and every option) into `
      + 'Render settings and open them; Apply then draws the selected cells with it');
  }
  // What every cell shows of its surface, annotations and skeleton, as keys 1 to 5 (2.126.0).
  submenu('Show, every cell', showPresetItems());
  submenu('Change Transparency', [1, 0.75, 0.5, 0.25, 0.1].map((v) => [
    `${Math.round(v * 100)}%`, () => {
      record.opacity = v;
      renderer.setStyle(record.key, { opacity: v });
      persist();
      renderNeuronList();
    },
  ]));
  const strata = item('Color by strata', async () => {
    setRenderOptions(record.key, {
      ...record.render, color_by_strata: !record.render.color_by_strata,
    });
    persist();
    await rebuildOne(record);
    renderNeuronList();
  }, { checked: !!record.render.color_by_strata });
  // Depth shading reads the volume's IPL boundary markers, and a volume that
  // has none answers the build with an error: the cell panel's checkbox is
  // disabled there, and so is this.
  if (!volumeHasBoundary(record.source)) {
    strata.disabled = true;
    helpOn(strata, `${volumeLongName(record.source)} has no IPL boundary markers`);
  }
  // Hide the cell above or below the annotation a triple click selected: two
  // clipping planes, so it is instant and nothing is re-rendered or exported
  // differently.  The level can come from another cell of the same volume.
  zLevelItems(item, record);
  if (hasZHide(record)) item('Restore full render', () => restoreZ(record));
  if (!pane) zSliceItems(item, context);
  moveItem();
  deselect();
  pivotItem();
  item('Show Last Modified', async () => {
    try {
      const row = await api.lastModified(record.source, record.id);
      const when = row.last_modified
        ? new Date(row.last_modified).toLocaleString() : 'unknown time';
      const who = row.username ? ` by ${row.username}` : '';
      statusEl.textContent = `c${record.id} last modified ${when}${who}`;
      statusEl.className = 'status';
      if (row.xyz_um) {
        await renderer.flyTo(renderer.toWorld(row.xyz_um, record.source), { duration: 1500, distance: 6 });
      }
    } catch (error) { fail(error); }
  });
  // Live from Viking, so only for volumes it serves (not the bundled demo).
  if (state.volumes.find((v) => v.name === record.source)?.is_odata) {
    const who = item('Return list of annotators', () => showAnnotators(record, {
      api,
      volumeName: volumeLongName,
      place: (el) => placeContextMenu(el, clientX, clientY),
    }));
    helpOn(who, 'Who annotated this cell and its synapses, with each one’s share — '
      + 'and what Viking’s one-username-per-annotation record cannot say');
  }
  // The annotation the menu is about -- a row of the list, the ring under the pointer,
  // or the one the readout names on the surface there -- frozen at the right click.
  const exact = context?.kind === 'annotation' ? context : context?.annotation ?? null;
  // Copied as the Markers table copies it (asked for 2026-10-30): the Location ID, and
  // Viking's X Y Z with the downsample (the correction and any manual move taken back).
  // One row of two buttons: two rows put the menu's foot past a 620 px window.
  if (exact) {
    const where = volumeLongName(record.source);
    const row = document.createElement('div');
    row.className = 'ctx-row';
    const label = document.createElement('span');
    label.textContent = 'Copy';
    row.append(label);
    const copy = (text, aria, title, run) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'ctx-item';
      el.textContent = text;
      helpOn(el, title);
      el.setAttribute('aria-label', aria);
      el.addEventListener('click', () => {
        hideContextMenu();
        run();
      });
      row.append(el);
    };
    // A cell traced from webKnossos has no Location ID anyone can look up: its place only.
    const traced = tracedSourceName(record.source);
    if (!traced) {
      copy(`Location ID ${exact.locationId}`, `Copy Location ID ${exact.locationId}`,
        `Copy ${exact.locationId}, a Location ID of ${where}, for Viking → Annotation → Goto Location ID (also i)`,
        () => copyForViking(String(exact.locationId), `annotation ${exact.locationId}'s Location ID`, 'location',
          record.source));
    }
    copy(traced ? 'X, Y, Z' : 'X Y Z', traced ? 'Copy X, Y, Z' : 'Copy X Y Z', traced
      ? `Copy this place in ${where} as ${traced}'s X, Y, Z, for its Position box (also c)`
      : `Copy annotation ${exact.locationId}'s place in ${where} as Viking's X Y Z and `
        + 'downsample, for Viking → Commands → Goto Location (also c)', () => copyVikingPlace(record, exact));
    menu.append(row);
  }
  // Only for volumes the identity server knows; the bundled demo is not one.
  if (state.volumes.find((v) => v.name === record.source)?.viking_name) {
    // An annotation that is the menu's own is where Viking goes, exactly; else the
    // annotation nearest the point.
    const go = (options = {}) => (exact
      ? openLocationInViking(record, exact.locationId, options)
      : openInViking(record, point, null, options));
    const open = item('Open in Viking', () => go());
    helpOn(open, (exact
      ? `Opens this volume in Viking at annotation ${exact.locationId}`
      : point
        ? 'Opens this volume in Viking at the annotation under the pointer (within 5 µm), else at the point itself'
        : 'Opens this volume in Viking at the cell’s largest annotation')
      + '. If the unsigned Viking Test is installed too, the first open of a session asks which.');
    // Windows only, like the launch itself: the way to pick Viking Test while
    // only the signed Viking has answered so far, or to change the pick.
    if (onWindows()) {
      item('Choose Viking client…', () => go({ forceAsk: true })).title =
        'Open in Viking or in Viking Test (the unsigned build that installs beside it); '
        + 'the choice holds for this session';
    }
  }
  // These act on the cell the menu was opened on: it is made the focused cell
  // first (the Analyses and Annotations tabs describe the focused cell, which
  // was whichever one the list last showed), not whatever was focused before.
  submenu('Analysis', [
    ['Connectivity (Graffinity)', () => showViewFor(record, 'connectivity')],
    ['Stratification', () => showViewFor(record, 'strata')],
    ['Annotations table', () => showViewFor(record, 'table')],
    ['Analyses', () => showViewFor(record, 'stats')],
  ]);
  submenu('Export', [
    ['Wavefront OBJ (.obj)', () => exportCell(record, 'obj')],
    ['STL (.stl)', () => exportCell(record, 'stl')],
    ['PLY (.ply)', () => exportCell(record, 'ply')],
    ['glTF binary (.glb)', () => exportCell(record, 'glb')],
    ['COLLADA (.dae)', () => exportCell(record, 'dae')],
    ['SWC skeleton (.swc)', () => exportCell(record, 'swc')],
    ['JSON (.json)', () => exportCell(record, 'json')],
    [`SWC of every loaded ${volumeLongName(record.source)} cell (.zip)`, () => exportLoadedSwc(record.source)],
  ]);
  // The wireframe as real geometry: OBJ/PLY carry the mesh edges as line
  // elements, STL turns each edge into a thin printable rod, and SWC is the
  // centerline skeleton -- the cell's own wireframe.
  submenu('Export wireframe', [
    ['Wavefront OBJ (.obj)', () => exportCell(record, 'obj', { wireframe: true })],
    ['PLY (.ply)', () => exportCell(record, 'ply', { wireframe: true })],
    ['STL rods (.stl)', () => exportCell(record, 'stl', { wireframe: true })],
    ['SWC skeleton (.swc)', () => exportCell(record, 'swc', { wireframe: true })],
    ['CSV edge table (.csv)', () => exportCell(record, 'csv', { wireframe: true })],
    ['TSV edge table (.tsv)', () => exportCell(record, 'tsv', { wireframe: true })],
    ['NumPy segments (.npy)', () => exportCell(record, 'npy', { wireframe: true })],
    ['NumPy arrays (.npz)', () => exportCell(record, 'npz', { wireframe: true })],
    ['HDF5 (.h5)', () => exportCell(record, 'h5', { wireframe: true })],
  ]);
  // The annotation wireframe as drawn: the panel's settings go with the
  // request, so the file holds the rings and lines on screen.
  if (normalizeDisplay(record.display).showAnnoWire) {
    submenu('Export annotation wireframe', [
      ['Wavefront OBJ (.obj)', () => exportAnnoWire(record, 'obj')],
      ['PLY (.ply)', () => exportAnnoWire(record, 'ply')],
      ['STL rods (.stl)', () => exportAnnoWire(record, 'stl')],
      ['CSV edge table (.csv)', () => exportAnnoWire(record, 'csv')],
      ['TSV edge table (.tsv)', () => exportAnnoWire(record, 'tsv')],
      ['NumPy segments (.npy)', () => exportAnnoWire(record, 'npy')],
      ['NumPy arrays (.npz)', () => exportAnnoWire(record, 'npz')],
      ['HDF5 (.h5)', () => exportAnnoWire(record, 'h5')],
    ]);
  }

  placeContextMenu(menu, at?.x ?? clientX, at?.y ?? clientY);
}

/**
 * A right click in a Render compare pane: the compared cell's menu.  A pane draws
 * the one cell as up to four layers, each with its annotations when ticked, under keys
 * of their own (`L3`, `A3`), so whatever the click found, in any layer, is renamed to the
 * cell's, and the cell is listed once however many layers it was found in; nothing
 * under the pointer, no menu.
 */
function contextMenuForPane({ record, candidates = [], clientX, clientY, pane = null }) {
  if (!record || !state.neurons.has(record.key)) return;
  const rows = listCandidates(candidates.map((c) => ({ ...c, key: record.key })));
  if (!rows.length) return;
  contextMenuFor({ key: record.key, clientX, clientY, pane: true, paneIndex: pane, candidates: rows });
}

/**
 * The list at the top of the right-click menu: what is under the pointer, one row
 * each, named as the Select menu names them (volume included).  A row lights
 * its item up as the mouse passes over it, if the render can; the one the menu
 * is about is ticked.  Scrolls when there are many, so the menu's own items and
 * their submenus are never pushed off the screen by it.
 */
function underThePointer(rows, context, onPick, { light = true } = {}) {
  const heading = document.createElement('div');
  heading.className = 'ctx-heading';
  heading.textContent = light && renderer.selection?.kind === 'annotation'
    ? `Under the pointer ${MARKING}` : 'Under the pointer';
  const list = document.createElement('div');
  list.className = 'ctx-candidates';
  list.setAttribute('role', 'group');
  list.setAttribute('aria-label', heading.textContent);
  for (const row of rows) {
    const text = describeCandidate(row);
    const current = sameCandidate(row, context);
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'ctx-item ctx-cand';
    el.textContent = (current ? '✓ ' : '') + text;
    el.title = text;
    if (current) el.setAttribute('aria-current', 'true');
    if (light) {
      el.addEventListener('pointerenter', () => renderer.preview(
        SELECTABLE_KINDS.has(row.kind) ? row : null, previewSlot(row)));
    }
    el.addEventListener('click', () => onPick(row));
    list.append(el);
  }
  if (light) list.addEventListener('pointerleave', () => renderer.preview(null));
  return [heading, list];
}

function placeContextMenu(menu, clientX, clientY) {
  document.body.append(menu);
  // A menu taller than the window: its rows close up first (`.ctx-menu.tight`, 6 px
  // less each), then the list of what is under the pointer gives way: it shrinks (and
  // scrolls) to what is left, down to one row.  The menu's own items never do.  The
  // list stopped at four rows, 96 px, and the items then ran 6 px past the bottom of a
  // 620 px window once they had Rotate about this point (2.34.0); at two, 48 px, 35 px
  // past it once they had the Copy items (2.44.0); at one, 16 px past it once they had
  // Renders (2.114.0), with Choose Viking client… on Windows: Export wireframe was cut off.
  const room = window.innerHeight - 16;
  if (menu.getBoundingClientRect().height > room) menu.classList.add('tight');
  const list = menu.querySelector('.ctx-candidates');
  if (list) {
    const over = menu.getBoundingClientRect().height - room;
    if (over > 0) list.style.maxHeight = `${Math.max(28, list.getBoundingClientRect().height - over)}px`;
  }
  // Keep the menu on screen -- a tall one starts at the top, where its first
  // items are, rather than above the window where they cannot be reached.
  const { left, top } = placeInside({ x: clientX, y: clientY }, menu.getBoundingClientRect(),
    { width: window.innerWidth, height: window.innerHeight });
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;
}

// -- selection (left triple click) and the Z range ----

function hasZHide(record) {
  const d = normalizeDisplay(record.display);
  return d.zMin !== null || d.zMax !== null;
}

/** The selected annotation, when it can set a Z level for `record`. */
function selectedLevel(record) {
  const s = renderer.selection;
  if (!s || s.kind !== 'annotation' || !Number.isFinite(s.zUm)) return null;
  return state.neurons.get(s.key)?.source === record.source ? s : null;
}

/**
 * The Hide above / below items for `record`: above the red marker and below the
 * blue one, the yellow annotation standing in for a marker that is not set, and
 * the slab between them when they are two (markers.js `hideLevels`).  `item` is
 * the context menu's item maker; `whose` names the cell when the menu was not
 * opened on it.
 */
function zLevelItems(item, record, whose = '') {
  const level = selectedLevel(record);
  if (!level) return;
  const inVolume = (m) => (m && Number.isFinite(m.zUm)
    && state.neurons.get(m.key)?.source === record.source ? m : null);
  const { upper, lower, both } = hideLevels(level,
    { above: inVolume(renderer.markers.above), below: inVolume(renderer.markers.below) });
  const cell = whose ? `c${record.id}` : 'this cell';
  // With no marker set the yellow annotation is simply "annotation N", as it always was.
  const name = (m) => `${both ? SLOT_NAMES[slotOfItem(m)] : 'annotation'} ${m.locationId} (section ${m.section})`;
  if (both) {
    const dz = Math.abs(upper.zUm - lower.zUm);
    helpOn(item(`Hide${whose} above ${SLOT_NAMES[slotOfItem(upper)]} and below ${SLOT_NAMES[slotOfItem(lower)]} `
      + `(keep ${dz.toFixed(2)} µm)`, () => hideOutside(record, upper, lower)), `Shows only the slab of ${cell} between annotation ${lower.locationId} and annotation ${upper.locationId}; `
      + 'nothing is re-rendered, and Restore full render brings it back');
  }
  helpOn(item(`Hide${whose} above ${name(upper)}`, () => hideFrom(record, upper, 'above')), `Hides ${cell} above the ${SLOT_NAMES[slotOfItem(upper)]} annotation (the top of the upright view: `
    + 'higher sections unless Flip Z is on); the rest stays as rendered');
  helpOn(item(`Hide${whose} below ${name(lower)}`, () => hideFrom(record, lower, 'below')), `Hides ${cell} below the ${SLOT_NAMES[slotOfItem(lower)]} annotation; with Hide above, leaves a slab`);
}

/** Show only the slab between two markers: one Z range, both ends at once. */
async function hideOutside(record, upper, lower) {
  const lo = Math.min(upper.zUm, lower.zUm);
  const hi = Math.max(upper.zUm, lower.zUm);
  await applyDisplay(record, { zMin: lo, zMax: hi });
  statusEl.textContent = `c${record.id} shown between annotations ${lower.locationId} and ${upper.locationId}: `
    + `${lo.toFixed(2)} to ${hi.toFixed(2)} µm in Z (${(hi - lo).toFixed(2)} µm)`;
  statusEl.className = 'status';
  renderNeuronList();
}

/**
 * "Above" is toward the top of the upright view, which is higher Z unless
 * Flip Z is on.  The range is stored in the volume's own microns, so the same
 * annotations stay hidden if Flip Z is switched afterwards.
 */
async function hideFrom(record, level, side) {
  const higher = (side === 'above') !== renderer.flipZ;
  await applyDisplay(record, higher ? { zMax: level.zUm } : { zMin: level.zUm });
  const d = normalizeDisplay(record.display);
  const part = d.zMin !== null && d.zMax !== null
    ? `shown between ${Math.min(d.zMin, d.zMax).toFixed(2)} and ${Math.max(d.zMin, d.zMax).toFixed(2)} µm in Z`
    : `hidden ${side} annotation ${level.locationId} (section ${level.section})`;
  statusEl.textContent = `c${record.id} ${part}`;
  statusEl.className = 'status';
  renderNeuronList();
}

async function restoreZ(record) {
  await applyDisplay(record, { zMin: null, zMax: null });
  statusEl.textContent = `c${record.id} restored to its full render`;
  statusEl.className = 'status';
  renderNeuronList();
}

/** What a candidate is, for the chooser and the status line.  An ID always
 * travels with its volume (ground rule 11). */
function describeCandidate(c) {
  return nameCandidate(c, namingOf(c.key));
}

/** How a cell is named in the words about it: `c1178` and its volume's name. */
function namingOf(key) {
  const record = state.neurons.get(key);
  return {
    cell: record ? `c${record.id}` : key,
    volume: record ? volumeLongName(record.source) : '',
  };
}

/** What the menus say an annotation row does while an annotation is selected. */
const MARKING = '(annotations: red above the yellow, blue below)';

/**
 * Where choosing `c` puts it while an annotation is selected (markers.js
 * `placeChoice`): an annotation of the same volume above the yellow one becomes
 * the red marker, one below the blue marker (2026-10-16; there was one light blue
 * "second" marker since 2026-09-22), one on the yellow's own section becomes the
 * yellow.  Null when `c` simply becomes the selection.
 */
function markerChoice(c) {
  const first = renderer.selection;
  if (!first || first.kind !== 'annotation' || c?.kind !== 'annotation') return null;
  if (state.neurons.get(first.key)?.source !== state.neurons.get(c.key)?.source) return null;
  return placeChoice(first, renderer.markers, c, renderer.flipZ);
}

/** The slot a menu row would be drawn in while the mouse is over it. */
function previewSlot(c) {
  const choice = markerChoice(c);
  return choice?.action === 'set' || choice?.action === 'activate' ? choice.slot : 'primary';
}

/** The slot an item is in: 'primary' (the yellow), 'above' (red), 'below' (blue), or null. */
function slotOfItem(item) {
  if (item && item === renderer.selection) return 'primary';
  if (item && item === renderer.markers.above) return 'above';
  if (item && item === renderer.markers.below) return 'below';
  return null;
}

/** Put a chosen candidate where it goes: the selection, or a marker. */
function choose(chosen) {
  const candidate = withOutline(chosen);
  const choice = markerChoice(candidate);
  if (!choice) { renderer.select(candidate); return; }
  const first = renderer.selection;
  if (choice.action === 'same') {
    renderer.pulse('primary');
    yellowActive();
    statusEl.textContent = `Annotation ${first.locationId} is the yellow one — ↑/↓ add a red marker above `
      + 'it or a blue one below';
    statusEl.className = 'status';
    return;
  }
  if (choice.action === 'activate') {
    markerMoved(choice.slot);
    renderer.pulse(choice.slot);
    statusEl.textContent = `Annotation ${candidate.locationId} is already the ${SLOT_NAMES[choice.slot]} marker`
      + ' — ↑/↓ step it';
    statusEl.className = 'status';
    return;
  }
  if (choice.action === 'anchor') {
    // On the yellow's own section: the reference moves within the section, and
    // the red and blue markers are still above and below it.
    renderer.select(candidate, { keepMarkers: true });
    statusEl.textContent = `Annotation ${candidate.locationId} is the yellow one now (it is on section `
      + `${candidate.section}, the yellow one's)`;
    statusEl.className = 'status';
    return;
  }
  renderer.setMarker(choice.slot, candidate);
  markerMoved(choice.slot);
  const record = state.neurons.get(candidate.key);
  if (record) showStepped(choice.slot, first, candidate, record);
}

/** One candidate is selected outright; several are offered in a chooser whose
 * rows light the item up as the mouse passes over them. */
function onSelectRequest({ candidates: under, clientX, clientY }) {
  hideContextMenu();
  // The rings about as near as the nearest one, not its neighbors a few pixels off.  A
  // flattened cell has no annotation to choose: its Z is depth, not a section.
  const unflat = iplFlat ? under.filter((c) => !flatFor(state.neurons.get(c.key))) : under;
  const candidates = choosable(unflat);
  if (!candidates.length) {
    renderer.clearSelection();
    statusEl.textContent = under.length && !unflat.length
      ? 'No annotation can be chosen on the flattened IPL: its Z is depth, not a section (Display → Flatten IPL)'
      : 'Nothing selectable there';
    statusEl.className = 'status';
    return;
  }
  if (candidates.length === 1) { choose(candidates[0]); return; }

  const menu = document.createElement('div');
  menu.id = 'ctx-menu';
  menu.className = 'ctx-menu';
  const title = document.createElement('div');
  title.className = 'ctx-title';
  title.textContent = renderer.selection?.kind === 'annotation' ? `Select ${MARKING}` : 'Select';
  menu.append(title);
  for (const candidate of candidates) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'ctx-item';
    el.textContent = describeCandidate(candidate);
    el.addEventListener('pointerenter', () => renderer.preview(candidate, previewSlot(candidate)));
    el.addEventListener('click', () => {
      hideContextMenu();
      choose(candidate);
      // The row that had the focus is gone; the render's keys work again.
      renderer.webgl.domElement.focus();
    });
    menu.append(el);
  }
  menu.addEventListener('pointerleave', () => renderer.preview(null));
  placeContextMenu(menu, clientX, clientY);
}

function onSelectionChange(selection) {
  renderMarkerTable();
  focusShifts();
  outlineLater('primary');
  if (!selection) {
    activeMarker = null;
    statusEl.textContent = 'Selection cleared';
    statusEl.className = 'status';
    return;
  }
  // Short: the status line is one line wide.  What to do next is in the
  // right-click menu (Hide above / Hide below / Deselect) and the guide.
  statusEl.textContent = `Selected: ${describeCandidate(selection)} — `
    + (selection.kind === 'annotation' ? '↑/↓ mark above (red) or below (blue) in Z · ' : '') + 'Esc deselects';
  statusEl.className = 'status';
  // A skeleton-check problem names its anchor annotation the same way.
  if (selection.locationId) showAnnotationReadout(selection).catch(fail);
  // A Position shift slice follows the annotation to its section.
  shifts?.follow(selection);
}

// -- the red and blue markers, and the table of the three ---------------------

/** The marker moved or chosen last: the one the arrow keys move (markers.js `activeSlot`).
 *  The yellow itself when it was chosen or clicked last: the arrows then start a marker from it. */
let activeMarker = null;

/** The marker the arrows (`arrows`) or Esc act on: Esc never takes the yellow before a marker. */
function activeSlotNow({ arrows = false } = {}) {
  const m = renderer.markers;
  if (arrows && activeMarker && activeMarker === renderer.selection) return activeSlot(m, 'primary');
  return activeSlot(m, activeMarker && activeMarker === m.above ? 'above'
    : activeMarker && activeMarker === m.below ? 'below' : null);
}

/**
 * A left click landed on an annotation ring: on the yellow, the next arrow starts a marker
 * from it; on the red or the blue one, the arrows move that one.  Every click of a triple
 * click is such a click, which the choice at the third then confirms.
 */
function pickedRing({ key, locationId }) {
  if (locationId == null) return;
  const hit = (item) => item?.kind === 'annotation' && item.key === key && item.locationId === locationId;
  const took = (slot) => {
    if (slot === 'primary') yellowActive();
    else activeMarker = renderer.markers[slot];
    showArrowTarget({ say: true });
  };
  if (hit(renderer.selection)) { took('primary'); return; }
  for (const slot of ['above', 'below']) {
    if (hit(renderer.markers[slot])) { took(slot); return; }
  }
  // Another ring of a z-slice: its slot's (2026-10-20).
  const ring = { kind: 'annotation', key, locationId };
  if (inSlice(renderer.slices.primary, ring)) { took('primary'); return; }
  for (const slot of ['above', 'below']) {
    if (inSlice(renderer.slices[slot], ring)) { took(slot); return; }
  }
}

/** The yellow was chosen or clicked again: the next arrow starts a marker from it. */
function yellowActive() {
  const first = renderer.selection;
  if (first?.kind !== 'annotation') return;
  activeMarker = first;
  shifts?.follow(first);
  showArrowTarget();
}

/** The slot ↑/↓ act on next: a marker's, or 'primary' when they start one from the yellow; null with none. */
function arrowSlot() {
  if (renderer?.selection?.kind !== 'annotation') return null;
  return activeSlotNow({ arrows: true }) || 'primary';
}

/**
 * Show what ↑/↓ act on next (2.87.0): its row of the marker table is outlined, and its dot
 * on the table's folded line (2.93.0: the table starts folded at Compact), and with
 * `say` the status line says it, as after a click on a chosen ring.  Which one the arrows
 * moved was seen only by pressing one: a click meant for the yellow that named a ring
 * beside it left the red marker in charge, and ↓ walked it back onto the yellow.
 */
function showArrowTarget({ say = false } = {}) {
  const slot = arrowSlot();
  for (const mark of document.querySelectorAll('#marker-table tr.mk-row, #marker-table .mk-fold-dot')) {
    mark.classList.toggle('mk-keys', mark.dataset.slot === slot);
  }
  if (!say || !slot) return;
  const item = renderer.slotItem(slot);
  if (slot === 'primary') {
    statusEl.textContent = `Yellow annotation ${item.locationId}: ↑ starts a red marker above it, `
      + '↓ a blue one below (in place of one there)';
  } else {
    const other = slot === 'above' ? 'below' : 'above';
    statusEl.textContent = `${slot === 'above' ? 'Red' : 'Blue'} marker ${item.locationId}: ↑/↓ step it`
      + (renderer.markers[other] ? '' : ` · click the yellow ring, then ${other === 'below' ? '↓' : '↑'}, `
        + `for a ${SLOT_NAMES[other]} one`);
  }
  statusEl.className = 'status';
}

/** The renderer added, moved or removed a marker (or Flip Z swapped the two). */
function onMarkerChange(slot) {
  renderMarkerTable();
  focusShifts();
  if (slot === 'above' || slot === 'below') outlineLater(slot);
}

/**
 * The Position shift layer draws the chosen annotations' own arrows in their
 * markers' colors -- the yellow selection, the red marker above it, the blue
 * below -- and dims the rest (2026-10-19: "I don't know which arrow is the
 * movement of this annotation").
 */
function focusShifts() {
  if (!shifts || !renderer) return;
  const items = [];
  for (const slot of ['primary', 'above', 'below']) {
    const item = renderer.slotItem(slot);
    if (item?.kind === 'annotation' && item.locationId != null) {
      items.push({ slot, key: item.key, locationId: item.locationId });
    }
  }
  shifts.focus(items);
  // A chosen annotation's manual move is drawn in its marker's color, and the move
  // panel follows the marker the arrows act on.
  moves?.update();
}

/**
 * A marker was chosen or moved: it is the one the arrows move next, a Position
 * shift slice follows it, and the readout over the render names it -- the one
 * chosen last, whichever color (it used to go back to the yellow one, so a triple
 * click on another ring seemed to answer with the wrong Location ID and section).
 * `null`: a marker went, and the slice goes back to the yellow one.
 */
function markerMoved(slot) {
  const item = slot ? renderer.slotItem(slot) : null;
  if (item) activeMarker = item;
  showArrowTarget();
  shifts?.follow(item || renderer.selection);
  const named = item || renderer.selection;
  if (named?.locationId) showAnnotationReadout(named).catch(fail);
}

/** What the table's columns say, for their hover help. */
const MARKER_COLUMNS = [
  ['', 'The marker: yellow is the selected annotation, the reference; red is one above it, blue one '
    + 'below it (the top of the upright view: higher sections unless Flip Z is on). Click the dot to draw '
    + 'it again as when it was chosen and to have ↑ and ↓ act on it; ▲ and ▼ step it to the next annotation '
    + 'up or down along the cell\'s links, as ↑ and ↓ do (Shift with them moves the yellow one). The outlined '
    + 'dot is the one ↑ and ↓ act on next: on the yellow row they start a marker from it, red with ↑ and blue '
    + 'with ↓. A click on a yellow, red or blue ring in the render chooses it the same way.'],
  ['Cell', 'The cell the annotation belongs to.'],
  ['Vol', 'The cell\'s volume, as the cell list tags it (im Inferior Monkey, rc1 RC1, …): a cell or a Location '
    + 'ID is numbered per volume. Hover it for the volume\'s full name.'],
  ['Location ID', 'Viking\'s ID of the annotation, in this volume (an ID means nothing in another). '
    + 'Click: copy it, for Viking → Annotation → Goto Location ID.'],
  ['Viking X Y Z', 'Where Viking has the annotation: X and Y in the volume\'s pixels, Z its section. ↗ shows it in Viking. '
    + '(a section correction is taken back, so this is Viking\'s place). Click: copy it with the downsample '
    + 'the view is at there, for Viking → Commands → Goto Location.'],
  ['Z', 'The section the annotation is on; "×24" when the marker holds every annotation on it (24 of '
    + 'them, of its cell or of every loaded cell: right-click, Select all annotations on z-slice), and the '
    + 'arrows step it a section at a time.'],
  ['ΔZ', 'Sections from the yellow annotation, as Viking counts them: plus above, minus below.'],
  ['ΔZ µm', 'The same in microns: the section thickness times the sections between.'],
  ['Dist µm', 'The straight-line distance from the yellow annotation in the volume, in microns: X, Y and Z '
    + 'together.'],
  ['Shift µm', 'How far Viking\'s section correction (or the pair the Position shift layer draws for the cell) '
    + 'moved the annotation, in X and Y: its true length, never the exaggerated one. With the layer on, the '
    + 'annotation\'s own arrow is drawn in its marker\'s color. Hover a number for X and Y.'],
];

/** Each row's annotation as Viking stores it: the cell, the node, and Viking's numbers for it. */
async function markerFacts(item) {
  const record = state.neurons.get(item.key);
  if (!record) return null;
  return placeFacts(record, await nodesFor(record), item);
}

/** `markerFacts` from the cell's annotations in hand. */
function placeFacts(record, nodes, item) {
  let node = item.locationId != null ? nodes.find((n) => n.id === item.locationId) : null;
  const point = Array.isArray(item.point) ? { x: item.point[0], y: item.point[1], z: item.point[2] } : null;
  // A branch, a wireframe or a synapse type names the annotation nearest its point.
  if (!node && point) {
    const best = nearestNode(nodes, point);
    if (best && best.d < NEAR_ANNOTATION_UM) node = best.node;
  }
  const at = node ? { x: node.xyz_um[0], y: node.xyz_um[1], z: node.xyz_um[2] } : point;
  if (!at) return { record, node: null, viking: null };
  // Viking's place: a section correction and a manual move are taken back, as the readout does.
  const viking = vikingFromUm(vikingPoint(node, at), pickScale(record));
  return { record, node, at, viking };
}

let markerTableToken = 0;

/**
 * The table under the readout: one row for each marker that is set -- red, yellow,
 * blue, top to bottom -- in its marker's color, with its cell, Location ID and
 * Viking place (a click copies either), its section, and the Z and distance from
 * the yellow one.  Shown whenever something is selected (2026-10-16: the Z
 * between the two showed only beside the yellow one's own readout, so mostly
 * while stepping with the arrows).
 */
/** The marker table folds to a line of its markers' dots (2.90.0); made once, kept per browser. */
let markerFold = null;
let markerHead = null;    // the fold's line and ⧉ (2.110.0)

function markerFoldLine(host, slots) {
  if (!markerFold) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'mk-fold';
    helpOn(button, 'Fold or open the marker table. The outlined dot is the marker ↑ and ↓ move next.');
    markerFold = new Fold(host, { name: 'marker-table', button, open: 'regular spacious' });
    // ⧉ (2.110.0): the table in a window of its own.
    const pop = document.createElement('button');
    pop.type = 'button';
    pop.className = 'overlay-pop mk-pop';
    pop.textContent = '⧉';
    helpSign(pop, 'Open the marker table in a window of its own');
    pop.addEventListener('click', (event) => {
      event.stopPropagation();
      popMarkers();
    });
    markerHead = document.createElement('div');
    markerHead.className = 'mk-head';
    markerHead.append(button, pop);
  }
  const button = markerFold.button;
  const caret = document.createElement('span');
  caret.className = 'caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = '▸';
  const dots = slots.map((slot) => {
    const dot = document.createElement('span');
    dot.className = 'mk-fold-dot';
    dot.dataset.slot = slot;   // outlined when ↑/↓ act on it (`showArrowTarget`)
    dot.style.setProperty('--mk', renderer.markerColor(slot));
    dot.textContent = '●';
    return dot;
  });
  button.replaceChildren(caret, document.createTextNode(`Markers ${slots.length}`), ...dots);
  return markerHead;
}

async function renderMarkerTable() {
  const host = $('marker-table');
  if (!host) return;
  const token = ++markerTableToken;
  const rows = markerRows(renderer.selection, renderer.markers);
  if (!rows.length) {
    // In a window of its own it stays, saying how to list one (2.110.0).
    host.hidden = !panelWindows?.isOut('markers');
    host.replaceChildren();
    return;
  }
  const facts = await Promise.all(rows.map((row) => markerFacts(row.item).catch(() => null)));
  if (token !== markerTableToken) return;      // changed again meanwhile: that draw wins

  const cell = (text, className = '') => {
    const td = document.createElement('td');
    if (className) td.className = className;
    td.textContent = text;
    return td;
  };
  const button = (text, className, title, onClick) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = className;
    el.textContent = text;
    (/[\p{L}\p{N}]/u.test(text) ? helpOn : helpSign)(el, title);   // a sign's help is its name too
    el.addEventListener('click', (event) => {
      event.stopPropagation();
      onClick(el);
    });
    return el;
  };
  // Every row a cell traced from one other source (webKnossos): its place is headed with that source's name.
  const tracedNames = new Set(rows.map((row, i) => tracedSourceName(
    facts[i]?.record?.source ?? state.neurons.get(row.item.key)?.source ?? state.source)));
  const tracedAll = tracedNames.size === 1 ? [...tracedNames][0] : '';
  const head = document.createElement('tr');
  for (const [label, help] of MARKER_COLUMNS) {
    const th = document.createElement('th');
    const place = tracedAll && label === 'Viking X Y Z';
    th.textContent = place ? `${tracedAll} X, Y, Z` : label;
    th.dataset.help = place
      ? `Where ${tracedAll} has the annotation: X, Y and Z in voxels of the dataset's finest resolution. `
        + `Click: copy it for ${tracedAll}'s Position box.`
      : help;
    head.append(th);
  }
  head.append(document.createElement('th'));
  const body = document.createElement('tbody');
  rows.forEach(({ slot, item, delta }, i) => {
    const f = facts[i];
    const name = SLOT_NAMES[slot];
    const color = renderer.markerColor(slot);
    const source = f?.record?.source ?? state.neurons.get(item.key)?.source ?? state.source;
    const where = volumeLongName(source);
    const tr = document.createElement('tr');
    tr.className = 'mk-row';
    tr.dataset.slot = slot;
    tr.style.setProperty('--mk', color);

    const lead = document.createElement('td');
    lead.className = 'mk-lead';
    lead.append(button('●', 'mk-dot', `The ${name} marker${slot === 'primary' ? ' (the selection)' : ''}: `
      + 'click to draw it again as when it was chosen, and to have ↑/↓ act on it'
      + (slot === 'primary' ? ' (from the yellow: a red marker above it or a blue one below)' : ''), () => {
      renderer.pulse(slot);
      if (slot !== 'primary') markerMoved(slot);
      else {
        yellowActive();
        if (item.locationId) showAnnotationReadout(item).catch(fail);
      }
    }));
    const steps = item.kind === 'annotation';
    const slice = renderer.slices[slot];
    for (const [arrow, direction, word] of [['▲', 1, 'up'], ['▼', -1, 'down']]) {
      const step = button(arrow, 'mk-step', `Step the ${name} marker ${word} to the next `
        + (slice ? `z-slice with annotations of ${slice.scope === 'cell' ? `c${f?.record?.id ?? ''}`
          : 'the loaded cells'}` : "annotation along the cell's links")
        + ` (${slot === 'primary' ? 'Shift+' : ''}${direction > 0 ? '↑' : '↓'})`, () => {
        stepAlongZ(direction, slot === 'primary' ? { primary: true } : { slot }).catch(fail);
      });
      step.disabled = !steps;
      lead.append(step);
    }
    const grab = button('✥', 'mk-step mk-move', `Move the ${name} annotation by hand (g): ←/→ along an axis, `
      + '1–7 choose the axis, Enter keeps the moves, ⇧Enter or Esc: done, re-render', () => {
      if (slot === 'primary') yellowActive(); else markerMoved(slot);
      moves?.start();
    });
    grab.disabled = !steps;
    lead.append(grab);
    tr.append(lead);

    tr.append(cell(f?.record ? `c${f.record.id}` : '—', 'mk-cell'));
    // Its volume next, before the Location ID (2.196.0, the user's words of 2026-12-17).
    const vol = cell(volumeAbbrev(source), 'mk-vol');
    helpOn(vol, where);
    tr.append(vol);
    helpOn(tr, `${name[0].toUpperCase()}${name.slice(1)}: ${describeCandidate(item)}`);

    const traced = tracedSourceName(source);
    const id = item.locationId ?? f?.node?.id ?? null;
    const idCell = document.createElement('td');
    if (traced) {
      idCell.textContent = '—';
      helpOn(idCell, `${traced} has no Location IDs: copy the place instead`);
    } else if (id != null) {
      idCell.append(button(String(id), 'mk-copy', `Copy ${id}, a Location ID of ${where}, for Viking → `
        + 'Annotation → Goto Location ID' + (item.locationId == null ? ' (the annotation nearest the point)' : ''),
      (el) => copyMarkerField(el, String(id), `the ${name} marker's Location ID`, 'location', source)));
    } else {
      idCell.textContent = '—';
    }
    tr.append(idCell);

    const vikingCell = document.createElement('td');
    if (f?.viking && traced) {
      const place = positionField(f.viking, { traced });
      vikingCell.append(button(place.copy, 'mk-copy', `Copy “${place.copy}”, a place in ${where}, for `
        + `${traced}'s Position box`, (el) => {
        copyMarkerField(el, place.copy, `the ${name} marker's place`, 'viking', source);
      }));
    } else if (f?.viking) {
      vikingCell.append(button(f.viking.join(' '), 'mk-copy', `Copy “${f.viking.join(' ')} downsample”, `
        + `a place in ${where}, for Viking → Commands → Goto Location`, (el) => {
        const at = f.at;
        const ds = formatDownsample(downsampleAt(at, pickScale(f.record), source));
        copyMarkerField(el, `${f.viking.join(' ')} ${ds}`, `the ${name} marker's place`, 'viking', source);
      }));
    } else {
      vikingCell.textContent = '—';
    }
    // Show in Viking (2026-10-20): Viking at this annotation, as the right-click menu's Open in Viking.
    if (id != null && f?.record && state.volumes.find((v) => v.name === source)?.viking_name) {
      const show = button('↗', 'mk-viking', `Show in Viking: the ${name} annotation, ${id}, in ${where} `
        + '(the first open of a session may ask which Viking)', () => openLocationInViking(f.record, id));
      show.setAttribute('aria-label', `Show the ${name} annotation in Viking`);
      vikingCell.append(show);
    }
    tr.append(vikingCell);

    const section = Number.isFinite(item.section) ? item.section : (f?.node?.z_section ?? f?.viking?.[2]);
    const zCell = cell(Number.isFinite(section) ? String(section) + (slice ? ` ×${slice.items.length}` : '') : '—',
      'mk-num');
    if (slice) helpOn(zCell, `${sliceWords(slot, slice)} (${SLICE_SCOPES[slice.scope]}), drawn ${name}`);
    tr.append(zCell);
    tr.append(cell(delta?.dz != null ? signed(delta.dz) : '—', 'mk-num'));
    tr.append(cell(delta ? signed(delta.dzUm, 2) : '—', 'mk-num'));
    tr.append(cell(delta?.distUm != null ? delta.distUm.toFixed(2) : '—', 'mk-num'));
    const shown = f?.record ? shifts?.layerOf(f.record) : null;
    const moved = f?.node ? pickShiftText(f.node, shown && !shown.empty ? shown.pair : null) : null;
    const shiftCell = cell(moved ? moved.length.toFixed(2) : '—', 'mk-num');
    if (moved) helpOn(shiftCell, `${moved.text.replace(/^shift /, '')}: ${moved.title}`);
    tr.append(shiftCell);

    const close = document.createElement('td');
    close.append(button('✕', 'mk-close', slot === 'primary'
      ? 'Deselect (the markers go with it) — also Esc, after the markers'
      : `Remove the ${name} marker — also Esc`, () => {
      if (slot === 'primary') { renderer.clearSelection(); return; }
      renderer.setMarker(slot, null);
      markerMoved(null);
    }));
    tr.append(close);
    body.append(tr);
  });
  const table = document.createElement('table');
  table.className = 'mk-table';
  const thead = document.createElement('thead');
  thead.append(head);
  table.append(thead, body);
  host.replaceChildren(markerFoldLine(host, rows.map(({ slot }) => slot)), table);
  host.hidden = false;
  showArrowTarget();
}

/** Put a marker's Location ID or Viking place on the clipboard, and say so with its volume. */
function copyMarkerField(button, text, what, kind, source) {
  button.classList.add('copied');
  setTimeout(() => button.classList.remove('copied'), 1200);
  copyForViking(text, what, kind, source);
}

/** Put a Location ID (`kind` 'location') or a Viking place ('viking') on the clipboard, and say so with its volume. */
function copyForViking(text, what, kind, source) {
  // Clipboard access is denied in some contexts; the text is on screen either way.
  try { navigator.clipboard?.writeText(text).catch(() => {}); } catch { /* shown anyway */ }
  const traced = tracedSourceName(source);
  statusEl.textContent = traced
    ? `Copied “${text}”, ${what} — in ${traced}, paste it into the Position box of ${volumeLongName(source)}`
    : `Copied “${text}”, ${what} — in Viking, open ${volumeLongName(source)} and paste via `
      + (kind === 'viking' ? 'Commands → Goto Location' : 'Annotation → Goto Location ID');
  statusEl.className = 'status';
}

/**
 * Copy an annotation's place (`item`: `{ key, locationId, point }`) as the Markers
 * table does: Viking's X Y Z, the correction and any manual move taken back, and the
 * downsample.  From the cell's annotations when the page has them, so the copy is
 * made in the click itself (Safari allows the clipboard no later); else once they come.
 */
function copyVikingPlace(record, item) {
  const copy = (facts) => {
    if (!facts?.viking) {
      statusEl.textContent = `No place found for annotation ${item.locationId}`;
      statusEl.className = 'status error';
      return;
    }
    const traced = tracedSourceName(record.source);
    const field = positionField(facts.viking, {
      traced, downsample: formatDownsample(downsampleAt(facts.at, pickScale(record), record.source)),
    });
    // A traced cell's annotation numbers are this server's own: they name nothing there.
    copyForViking(field.copy, traced ? "the annotation's place" : `annotation ${item.locationId}'s place`,
      'viking', record.source);
  };
  const nodes = nodesCache.get(record.key);
  if (nodes) copy(placeFacts(record, nodes, item));
  else markerFacts({ ...item, key: record.key }).then(copy).catch(fail);
}

/**
 * The next annotation up or down Z from `fromId`, along the cell's links.
 *
 * Walks Viking's links breadth first, never back past the starting section,
 * so a process that runs level for a while before it climbs is still
 * followed; the first annotation found beyond the start wins, the nearest
 * section first and then the nearest in XY (the straighter way on at a
 * branch).  Null at the end of what is traced.
 */
function nextAlongZ(fromId, sign, byId, adjacency) {
  const start = byId.get(fromId);
  if (!start) return null;
  const z0 = start.z_section * sign;
  const xy = (n) => Math.hypot(n.xyz_um[0] - start.xyz_um[0], n.xyz_um[1] - start.xyz_um[1]);
  const seen = new Set([fromId]);
  let frontier = [fromId];
  while (frontier.length && seen.size < 50000) {
    const found = [];
    const level = [];
    for (const id of frontier) {
      for (const next of adjacency.get(id) || []) {
        if (seen.has(next)) continue;
        seen.add(next);
        const node = byId.get(next);
        if (!node) continue;
        const z = node.z_section * sign;
        if (z > z0) found.push(node);
        else if (z === z0) level.push(next);
      }
    }
    if (found.length) {
      found.sort((a, b) => (a.z_section - b.z_section) * sign || xy(a) - xy(b));
      return found[0];
    }
    frontier = level;
  }
  return null;
}

async function adjacencyFor(record) {
  let adjacency = edgesCache.get(record.key);
  if (!adjacency) {
    const [nodes, edges] = await Promise.all([nodesFor(record), api.edges(record.source, record.id)]);
    const ids = new Set(nodes.map((n) => n.id));
    adjacency = new Map();
    const link = (a, b) => {
      if (!adjacency.has(a)) adjacency.set(a, []);
      adjacency.get(a).push(b);
    };
    for (const { a, b } of edges) {
      if (a === b || !ids.has(a) || !ids.has(b)) continue;
      link(a, b);
      link(b, a);
    }
    edgesCache.set(record.key, adjacency);
  }
  return adjacency;
}

/** An annotation node as a selection candidate, the shape `candidatesAt` gives. */
function annotationCandidate(record, node) {
  return withOutline({
    kind: 'annotation', key: record.key, px: 0, depth: 0, through: true,
    locationId: node.id, section: node.z_section, zUm: node.xyz_um[2], point: [...node.xyz_um],
    radiusUm: node.radius_um,
  });
}

/** The rows of /outlines that are the traced outline of annotation `locationId`, from `outlines`. */
function outlineRows(outlines, locationId) {
  return (outlines || []).filter((o) => o.location_id === locationId);
}

/** Whether the annotation `item` is a traced outline (a closed curve), as far as the page knows. */
function tracedItem(item) {
  const node = nodesCache.get(item?.key)?.find((n) => n.id === item.locationId);
  return !!node && isOutlineType(node.type_code);
}

/**
 * An annotation candidate with its traced outline (`outlines`, the /outlines rows), when it is
 * a closed curve and the page has its cell's outlines: so a chosen one is drawn as its outline
 * on a cell whose annotations are hidden, not as a circle at its stored radius (2.87.0).
 */
function withOutline(c) {
  if (c?.kind !== 'annotation' || c.outlines || !tracedItem(c)) return c;
  const rows = outlineRows(outlinesCache.get(c.key), c.locationId);
  return rows.length ? { ...c, outlines: rows } : c;
}

/**
 * A chosen traced outline whose cell's outlines the page did not have yet: ask for them, then
 * draw the chosen one again as its outline, if it is still the one in `slot`.
 */
function outlineLater(slot) {
  const item = renderer.slotItem(slot);
  if (item?.kind !== 'annotation' || item.outlines || !tracedItem(item) || outlinesCache.has(item.key)) return;
  const record = state.neurons.get(item.key);
  if (!record) return;
  outlinesFor(record).then((outlines) => {
    if (renderer.slotItem(slot) !== item) return;
    const rows = outlineRows(outlines, item.locationId);
    if (!rows.length) return;
    item.outlines = rows;
    renderer.redrawSlot(slot);
  }).catch(() => {});
}

let stepping = null;

/**
 * Up/Down with an annotation selected, or a row's ▲ and ▼: step a marker to the
 * next annotation above or below along the cell's links.  `primary` (Shift) moves
 * the yellow one; `slot` a given marker (its row's buttons); otherwise the marker
 * moved last, or with none a new one, red above the yellow or blue below it.  "Above" is
 * the top of the upright view, as for Hide above: higher Z unless Flip Z is on.
 * A marker stepped onto the yellow one goes; one stepped past it changes color
 * when the other side is free, and stops when it is not (markers.js).  The camera
 * stays where it is, and each step draws the marker as just chosen.
 */
async function stepAlongZ(direction, { primary = false, slot = null } = {}) {
  if (stepping) return;                 // a held key queues nothing
  const first = renderer.selection;
  if (first?.kind !== 'annotation') return;
  const moving = primary ? 'primary' : (slot && renderer.markers[slot] ? slot : activeSlotNow({ arrows: true }));
  const from = moving === 'primary' ? first : (moving ? renderer.markers[moving] : first);
  const record = state.neurons.get(from.key);
  if (!record) return;
  // A whole z-slice steps a section at a time, not along the links (a new marker from
  // the yellow's z-slice is a z-slice too).
  const sliced = renderer.slices[moving || 'primary'];
  if (sliced) {
    stepping = stepSlice(direction, moving, sliced);
    try { await stepping; } finally { stepping = null; }
    return;
  }
  stepping = (async () => {
    const [nodes, adjacency] = await Promise.all([nodesFor(record), adjacencyFor(record)]);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const sign = direction * (renderer.flipZ ? -1 : 1);
    const word = direction > 0 ? 'above' : 'below';
    if (renderer.selection !== first) return;       // deselected meanwhile
    const end = (at) => flareStatus(`No annotation of c${record.id} ${word} Location ${at.locationId} `
      + `(section ${at.section}) along its links — the end of what is traced there`);
    let next = nextAlongZ(from.locationId, sign, byId, adjacency);
    if (!next) { end(from); return; }

    if (moving === 'primary') {
      const candidate = annotationCandidate(record, next);
      const r = stepAnchor(first, renderer.markers, candidate, renderer.flipZ);
      if (r.action === 'refuse') { flareStatus(r.reason); return; }
      const keep = activeMarker;
      renderer.select(candidate, { keepMarkers: true });
      // Markers the move put on the yellow's other side change color; one it landed on goes.
      for (const s2 of ['above', 'below']) {
        if (renderer.markers[s2] !== r.markers[s2]) renderer.setMarker(s2, r.markers[s2], { pulse: false });
      }
      activeMarker = keep && slotOfItem(keep) ? keep : null;
      if (r.merged) {
        statusEl.textContent = `The yellow annotation is on the ${SLOT_NAMES[r.merged]} marker's: `
          + `Location ${next.id}, section ${next.z_section}`;
        statusEl.className = 'status';
      }
      return;
    }

    // A red or blue marker, or a new one from the yellow.
    for (let hops = 0; hops < 64; hops += 1) {
      const candidate = annotationCandidate(record, next);
      if (!moving) {
        const side = sideOf(first, candidate, renderer.flipZ);
        if (side) {
          const replaced = renderer.markers[side];
          renderer.setMarker(side, candidate);
          markerMoved(side);
          showStepped(side, first, candidate, record);
          if (replaced && replaced.locationId !== candidate.locationId) {
            statusEl.textContent += ` (in place of Location ${replaced.locationId})`;
          }
          return;
        }
      } else {
        const r = stepMarker(first, renderer.markers, moving, candidate, renderer.flipZ);
        if (r.action === 'refuse') { flareStatus(r.reason); return; }
        if (r.action === 'merge') {
          renderer.setMarker(moving, null);
          markerMoved(null);
          statusEl.textContent = `The ${SLOT_NAMES[moving]} marker met the yellow annotation `
            + `${first.locationId} and went`;
          statusEl.className = 'status';
          return;
        }
        if (r.action === 'move' || r.action === 'switch') {
          if (r.action === 'switch') renderer.setMarker(r.from, null);
          const to = r.action === 'switch' ? r.to : moving;
          renderer.setMarker(to, candidate);
          markerMoved(to);
          showStepped(to, first, candidate, record, r.action === 'switch' ? r.from : null);
          return;
        }
      }
      // On the yellow's own section but not the yellow: step on past it.
      const past = nextAlongZ(next.id, sign, byId, adjacency);
      if (!past) { end(annotationCandidate(record, next)); return; }
      next = past;
    }
  })();
  try { await stepping; } finally { stepping = null; }
}

/** The status line after a step: "Red marker: Location … — Z 1231 → 1234 · ΔZ +0.21 µm · +3 sec". */
function showStepped(slot, first, candidate, record, was = null) {
  const readout = markerReadoutText(markerReadout(first, candidate));
  const name = SLOT_NAMES[slot];
  statusEl.textContent = `${name[0].toUpperCase()}${name.slice(1)} marker: Location ${candidate.locationId} `
    + `of c${record.id} — ${readout || `section ${candidate.section}`}`
    + (was ? ` (it passed the yellow one: it was ${SLOT_NAMES[was]})` : '');
  statusEl.className = 'status';
}

// -- a whole z-slice with the yellow, red or blue one (2026-10-20) -------------------
// "Select all annotations on z-slice", of the one cell or of every loaded cell of the
// volume: the rest drawn in the slot's color, and the arrows step it a section at a time.

/**
 * The slot the right-click menu's z-slice items act on: the one whose annotation, or
 * z-slice, the menu is about; else the one the arrow keys act on; else the yellow.
 */
function menuSlot(context) {
  if (context?.kind === 'annotation') {
    for (const slot of SLOTS) {
      if (sameAnnotation(renderer.slotItem(slot), context) || inSlice(renderer.slices[slot], context)) return slot;
    }
  }
  return activeSlotNow({ arrows: true }) || 'primary';
}

/**
 * The right-click menu's "Select all annotations on z-slice" items, while an annotation is
 * selected: for one slot (`menuSlot`), its own cell's and every loaded cell's.  The one in
 * force is ticked, and choosing it again puts the slot back to its one annotation.
 */
function zSliceItems(item, context) {
  if (renderer.selection?.kind !== 'annotation') return;
  const slot = menuSlot(context);
  const main = renderer.slotItem(slot);
  if (main?.kind !== 'annotation' || !Number.isFinite(main.section)) return;
  const now = renderer.slices[slot];
  const name = SLOT_NAMES[slot];
  // With a marker set, which of the three it is about.
  const which = renderer.markers.above || renderer.markers.below ? name : '';
  const { cell, volume } = namingOf(main.key);
  for (const scope of ['cell', 'volume']) {
    const on = now?.scope === scope;
    const note = [which, scope === 'cell' ? SLICE_SCOPES.cell : ''].filter(Boolean).join(', ');
    const whose = scope === 'cell' ? cell : `every loaded cell of ${volume}`;
    helpOn(item(`Select all annotations on z-slice ${main.section}${note ? ` (${note})` : ''}`,
      () => (on ? dropSlice(slot) : takeSlice(slot, scope)), { checked: on }), on
      ? `Back to the ${name} annotation ${main.locationId} alone — also Esc`
      : `Every annotation of ${whose} on section ${main.section}, drawn ${name} with annotation `
        + `${main.locationId}; ↑/↓ then step it a section at a time, to the next one with annotations `
        + `of ${whose}, not along the links`);
  }
}

/** The cells a z-slice reads: its own, or every loaded cell of its volume that is shown. */
function sliceRecords(slice) {
  if (slice.scope === 'cell') {
    const own = state.neurons.get(slice.key);
    return own ? [own] : [];
  }
  return [...state.neurons.values()].filter((r) => r.source === slice.source
    && (r.visible !== false || r.key === slice.key));
}

/** Every annotation of a z-slice's cells, as candidates (`annotationCandidate`). */
async function sliceNodes(slice) {
  const records = sliceRecords(slice);
  const lists = await Promise.all(records.map((r) => nodesFor(r).catch(() => [])));
  return records.flatMap((r, i) => lists[i]
    .filter((n) => Number.isFinite(n.z_section) && Array.isArray(n.xyz_um))
    .map((n) => annotationCandidate(r, n)));
}

/** "Red z-slice 1234: 24 annotations of c1178" for the status line. */
function sliceWords(slot, slice) {
  const name = SLOT_NAMES[slot];
  const n = slice.items.length;
  const cells = new Set(slice.items.map((c) => c.key)).size;
  const whose = slice.scope === 'cell' ? namingOf(slice.key).cell
    : `${cells} cell${cells === 1 ? '' : 's'} of ${volumeLongName(slice.source)}`;
  return `${name[0].toUpperCase()}${name.slice(1)} z-slice ${slice.section}: `
    + `${n} annotation${n === 1 ? '' : 's'} of ${whose}`;
}

/** Give `slot` every annotation on its section, of its cell (`scope` 'cell') or of the volume's. */
async function takeSlice(slot, scope) {
  const main = renderer.slotItem(slot);
  const record = main ? state.neurons.get(main.key) : null;
  if (main?.kind !== 'annotation' || !record) return;
  const slice = { scope, key: main.key, source: record.source, section: main.section, items: [] };
  const all = await sliceNodes(slice);
  if (renderer.slotItem(slot) !== main) return;          // chosen or stepped again meanwhile
  slice.items = all.filter((c) => c.section === main.section);
  if (!inSlice(slice, main)) slice.items.push(main);
  renderer.setSlice(slot, slice);
  // The arrows act on it: from the yellow's, a new z-slice above (red) or below (blue).
  if (slot === 'primary') yellowActive(); else markerMoved(slot);
  statusEl.textContent = `${sliceWords(slot, slice)} — ↑/↓ `
    + (slot === 'primary' ? 'mark the next z-slice above (red) or below (blue), Shift+↑/↓ move this one'
      : 'step it a section at a time')
    + ', not along the links';
  statusEl.className = 'status';
}

/** Put `slot` back to its one annotation. */
function dropSlice(slot) {
  const main = renderer.slotItem(slot);
  if (!renderer.slices[slot]) return;
  renderer.setSlice(slot, null);
  statusEl.textContent = `The ${SLOT_NAMES[slot]} one is annotation ${main?.locationId} alone again`;
  statusEl.className = 'status';
}

/** Read a z-slice again for its slot's annotation as it is now (a cell drawn again). */
async function retakeSlice(slot, slice) {
  const main = renderer.slotItem(slot);
  if (!main) return;
  const all = await sliceNodes(slice);
  if (renderer.slotItem(slot) !== main) return;
  const items = all.filter((c) => c.section === main.section);
  if (!items.some((c) => sameAnnotation(c, main))) items.push(main);
  renderer.setSlice(slot, { ...slice, section: main.section, items });
}

/**
 * The arrows on a slot that holds a whole z-slice (`moving` as in `stepAlongZ`: 'primary',
 * a marker's slot, or null for a new marker from the yellow's z-slice): the next section up
 * or down with annotations in its scope, all of them, the one nearest the slot's own
 * annotation (markers.js `leadOf`) carrying its readout.  Slices meet and do not pass
 * (markers.js `sliceStep`): a marker that reaches the yellow's section goes, and the yellow
 * that reaches a marker's takes its annotation.
 */
async function stepSlice(direction, moving, slice) {
  const first = renderer.selection;
  const all = await sliceNodes(slice);
  if (renderer.selection !== first || renderer.slices[moving || 'primary'] !== slice) return;
  const from = renderer.slotItem(moving || 'primary');
  const at = {
    primary: first.section,
    above: renderer.markers.above?.section ?? null,
    below: renderer.markers.below?.section ?? null,
  };
  const sign = direction * (renderer.flipZ ? -1 : 1);
  const r = sliceStep(new Set(all.map((c) => c.section)), at, moving, sign, renderer.flipZ);
  const name = SLOT_NAMES[moving || 'primary'];
  if (r.action === 'end') {
    const whose = slice.scope === 'cell' ? namingOf(slice.key).cell : `any loaded ${volumeLongName(slice.source)} cell`;
    flareStatus(`No annotation of ${whose} ${direction > 0 ? 'above' : 'below'} z-slice ${from.section} `
      + `(the ${name} one) — the end of what is traced there`);
    return;
  }
  const next = { ...slice, section: r.section, items: all.filter((c) => c.section === r.section) };
  const say = (slot, lead) => {
    const record = state.neurons.get(lead.key);
    if (record) showStepped(slot, renderer.selection, lead, record);
    statusEl.textContent += ` · ${next.items.length} on z-slice ${r.section}`;
  };

  if (moving === 'primary') {
    // The yellow's z-slice reached a marker's: it takes that marker's annotation, and the marker goes.
    const lead = r.action === 'merge' ? renderer.markers[r.into] : leadOf(next.items, from);
    const keep = activeMarker;
    renderer.select(lead, { keepMarkers: true, slice: next });
    if (r.action === 'merge') renderer.setMarker(r.into, null, { pulse: false });
    activeMarker = keep && slotOfItem(keep) ? keep : null;
    statusEl.textContent = r.action === 'merge'
      ? `The yellow z-slice met the ${SLOT_NAMES[r.into]} one at section ${r.section}: they are one`
      : `${sliceWords('primary', next)} (Location ${lead.locationId} the yellow one)`;
    statusEl.className = 'status';
    return;
  }
  if (r.action === 'merge') {
    renderer.setMarker(moving, null);
    markerMoved(null);
    statusEl.textContent = `The ${name} z-slice met the yellow one at section ${r.section} and went`;
    statusEl.className = 'status';
    return;
  }
  // A marker's z-slice a section on, or a new one from the yellow's, in place of the one there.
  const lead = leadOf(next.items, from);
  const replaced = moving ? null : renderer.markers[r.slot];
  renderer.setMarker(r.slot, lead, { slice: next });
  markerMoved(r.slot);
  say(r.slot, lead);
  if (replaced && !sameAnnotation(replaced, lead)) {
    statusEl.textContent += ` (in place of Location ${replaced.locationId})`;
  }
}

/** Whether `item` is still the selection or one of its markers. */
const isMarked = (item) => !!item && slotOfItem(item) !== null;

/**
 * The pick readout names the annotation chosen last: the selection, or a marker.
 *
 * Every click of a triple click is an ordinary pick too, so the readout was
 * left on the annotation nearest the clicked surface point -- within 5 um,
 * often a neighbor of the one selected, and unchanged when the choice came
 * from the Select menu or the ring had no surface behind it ("does the
 * Location ID ... show that ID?", 2026-09-19: not reliably).  The position is
 * the annotation's own, as Viking stores it, so the Viking X Y Z and the `c`
 * copy go to it -- with its own correction taken back, not that of a wider disc
 * on the same section that also holds the point.
 */
async function showAnnotationReadout(item) {
  const record = state.neurons.get(item.key);
  if (!record) return;
  const node = (await nodesFor(record)).find((n) => n.id === item.locationId);
  const [x, y, z] = node?.xyz_um || item.point;
  if (!isMarked(item)) return;    // deselected or replaced meanwhile
  await showPick({ point: { x, y, z }, key: item.key });
  if (!isMarked(item) || !lastPick
      || lastPick.point.x !== x || lastPick.point.y !== y || lastPick.point.z !== z) return;
  lastPick.locationId = item.locationId;
  lastPick.locationSource = record.source;
  lastPick.viking = vikingFromUm(vikingPoint(node, { x, y, z }), lastPick.scale);
  writePositionField(lastPick);
  showPickShift(node, record);
  const name = SLOT_NAMES[slotOfItem(item)] ?? 'selected';
  const field = $('pick-location');
  writeLocationField(field, item.locationId, record.source);
  helpOn(field, `The ${name} annotation, ${item.locationId} of c${record.id} in `
    + `${volumeLongName(record.source)}, section ${item.section}. `
    + 'Click: copy the ID for Viking → Annotation → Goto Location ID. '
    + 'Right-click: type or paste a Location ID, Enter takes the view there.');
}

// The app's SWC types every neurite node dendrite (3). The MATLAB exporter's
// 5 (branch point) and 6 (end point) are read by today's SWC tools as custom
// types, and "what are types 5 and 6?" was the question they raised
// (2026-09-17). The API keeps the MATLAB typing unless told otherwise.
const SWC_APP_OPTIONS = { swc_branch_types: false };
const SWC_HINT = 'Skeleton as SWC: 1 soma, 3 dendrite, in microns; the header lists the codes. '
  + 'Add swc_branch_types=true to the link for the MATLAB typing (5 branch points, 6 end points).';

/**
 * Save a file the server builds, and say how it went.  A bare `<a download>`
 * click showed nothing when the server refused (a Closed curve raster over its
 * voxel limit, an empty mesh, a format it cannot write) and saved the error
 * as the file in some browsers; the file is fetched first, so a refusal is
 * read and shown, in the server's words.  Resolves with the download (its
 * `archive` says how many skeletons a bulk archive holds) when the file was
 * saved, and false when it was not.  A bulk archive the server cut short is
 * saved, and says so in the error color: it is a 200 and a zip like a whole one.
 */
async function saveExport(path, filename) {
  statusEl.textContent = `Exporting ${filename}…`;
  statusEl.className = 'status busy';
  try {
    const done = await api.download(path, filename, { label: `exporting ${filename}…` });
    const notice = savedNotice(filename, done.bytes, done.archive);
    statusEl.textContent = notice.text;
    statusEl.className = notice.partial ? 'status error' : 'status';
    return done;
  } catch (error) {
    console.error(error);
    const why = error instanceof ApiError ? error.detail : String(error.message || error);
    const finest = FINEST_PIXEL.exec(why)?.[4];
    statusEl.textContent = `Export of ${filename} failed — ${why}`
      + (finest ? `. Set Outline detail to ${finest} µm or coarser in the Render panel and press Apply.` : '');
    statusEl.className = 'status error';
    return false;
  }
}

/**
 * One archive per way of drawing, each an SWC per loaded cell of a volume and
 * a manifest of what was written.  An archive draws every cell the same way
 * (Registration and section correction are the route's, not per cell), so
 * cells this tab draws differently go in separate archives; and the route takes
 * at most 200 cells, so a larger volume goes in pieces.
 */
async function exportLoadedSwc(source) {
  const records = [...state.neurons.values()].filter((r) => r.source === source);
  const plan = planBulkSwc(records);
  if (!plan.length) return;
  const name = volumeLongName(source);
  const reports = [];
  for (const [i, piece] of plan.entries()) {
    const filename = plan.length > 1 ? `${source}-swc-${i + 1}.zip` : `${source}-swc.zip`;
    statusEl.textContent = `Exporting ${piece.ids.length} skeleton(s) of ${name} as ${filename}`
      + (plan.length > 1 ? ` (archive ${i + 1} of ${plan.length})` : '') + '…';
    statusEl.className = 'status busy';
    const url = api.bulkSwcUrl(source, piece.ids, {
      pattern: 'c{id}', ...SWC_APP_OPTIONS,
      live_registration: piece.registration, section_corrections: piece.corrections,
    });
    const saved = await saveExport(url, filename);
    if (!saved) return;
    reports.push(saved.archive ?? null);
  }
  // One archive keeps the line its own save wrote; several are summed, so a short
  // one is not buried under the next one's "Exporting...".
  const summary = bulkSwcSummary({ name, cells: records.length, archives: plan.length, reports });
  if (summary) {
    statusEl.textContent = summary.text;
    statusEl.className = summary.partial ? 'status error' : 'status';
  }
}

/** The file one cell's export link names, and its name: from the cell as it is now. */
function exportRequest(record, fmt, extra = {}) {
  const live = state.neurons.get(record.key) ?? record;
  // A surface or its wireframe is written as drawn, flattened too; an SWC or the
  // JSON carries the annotations where Viking has them.
  const flat = fmt !== 'swc' && fmt !== 'json' ? flatFor(live) : false;
  let tag = '';
  if (flat === 'tilt') {
    // As the server names it: the angle the volume was turned by, to 0.01°.
    const deg = live.flatBy === 'tilt' ? live.flatTilt : state.volumes.find((v) => v.name === live.source)?.ipl_tilt_deg;
    tag = `-ipl-tilt${deg != null ? `-${Number(Number(deg).toFixed(2))}deg` : ''}`;
  } else if (flat) {
    const t = live.flatBy === 'warp' ? live.flatThickness : flatThicknessOf.get(flatKey(live.source, 'warp'));
    tag = `-ipl-flat${t != null ? `-${Number(t.toFixed(4))}um` : ''}`;
  }
  return {
    url: api.exportUrl(live.source, live.id, fmt,
      { ...exportOptions(live, flat), ...(fmt === 'swc' ? SWC_APP_OPTIONS : {}), ...extra }),
    filename: extra.wireframe ? `c${live.id}-wireframe${tag}.${fmt}` : `c${live.id}${tag}.${fmt}`,
  };
}

function exportCell(record, fmt, extra = {}) {
  const { url, filename } = exportRequest(record, fmt, extra);
  return saveExport(url, filename);
}

function exportAnnoWire(record, fmt) {
  const live = state.neurons.get(record.key) ?? record;
  return saveExport(
    api.annotationWireExportUrl(live.source, live.id, fmt,
      annoWireParams(normalizeDisplay(live.display))),
    `c${live.id}-annotation-wire.${fmt}`);
}

/** The options of the mesh on screen, so exports match it (see exportQuery); `flat`: flattened as drawn. */
function exportOptions(record, flat = false) {
  return exportQuery(record.render, currentIplMethod(), flat);
}

document.addEventListener('pointerdown', (event) => {
  if (!event.target.closest('#ctx-menu')) hideContextMenu();
});
// `m` resets the view wherever the focus is, not only once the canvas has been
// clicked (it said nothing after a load, with the focus on Load: 2026-10-21), and
// `p` sets or lets go of the pivot point (after a click on the Pivot box).  `i` and
// `c` copy what the readout names, with the pointer over the 3D render only (after a
// click on a Skeleton check row they waited for a click in the view: 2026-12-17).  Not
// from a box being typed in, a dropdown (which takes letters to pick an entry), or
// with a modifier (appcore.js `pageKeyToView`); the canvas takes its own keys.
document.addEventListener('keydown', (event) => {
  const pointerInView = state.view === 'render' && !!renderer?.pointerInView;
  if (!pageKeyToView(event, { pointerInView })) return;
  const target = event.target;
  // In Render compare, P goes to the pane under the pointer (a pane's canvas takes its own).
  if (state.view === 'compare' && compare && event.key !== 'm') {
    if (target?.tagName === 'CANVAS' && target.closest?.('.compare-viewport')) return;
    compare.pivotKey();
    event.preventDefault();
    return;
  }
  if (state.view !== 'render' || !renderer || target === renderer.webgl?.domElement) return;
  renderer.handleKey(event);
});
// Keys 1 to 5: the show presets (2.126.0), in the 3D render, not while typing or in a
// list, a menu or a dialog, and not in move mode, whose 1 to 7 choose the axis.
document.addEventListener('keydown', (event) => {
  const preset = presetForKey(event);
  if (!preset || event.repeat || event.defaultPrevented) return;
  const target = event.target;
  if (isTypingTarget(target) || target?.closest?.(KEEPS_ITS_KEYS)) return;
  if (state.view !== 'render' || !renderer || moves?.active) return;
  event.preventDefault();
  applyShowPreset(preset);
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  // One Esc per thing: an open menu first, a click waited for by the Pivot box,
  // then the selection, then the pivot point.  Handled here
  // rather than on the render canvas because choosing from the Select menu
  // leaves the keyboard focus on a button that no longer exists, and Esc
  // then never reached the canvas (2026-09-19: "how does one deselect it?").
  if (document.getElementById('ctx-menu')) { hideContextMenu(); return; }
  // Move mode took this one (an armed box, a drag, the set, or leaving: Renderer3D._key
  // prevents its default).  2.176.0 let it go on to the selection too, so an Esc meant for
  // an armed box also let go of the annotation being moved.
  if (event.defaultPrevented) return;
  if (state.view === 'render' && renderer?.pivotArmed) { renderer.clearPivot('off'); return; }
  // Render compare: its header popover first (compare.js closes it), then every pane's pivot.
  if (state.view === 'compare' && compare?.pivotOn && !compare.popoverOpen
      && !event.target.closest?.('input, textarea, select, [contenteditable], dialog')) {
    compare.clearPivots('off');
    return;
  }
  if (state.view !== 'render' || !renderer) return;
  if (!renderer.selection) {
    if (renderer.pivotPoint() && !event.target.closest?.('input, textarea, select, [contenteditable]')) {
      renderer.clearPivot('off');
    }
    return;
  }
  if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
  // The markers first, the one moved last first; then the selection.  A z-slice
  // goes before its annotation does.
  const slot = activeSlotNow();
  if (slot) {
    if (renderer.slices[slot]) { dropSlice(slot); return; }
    renderer.setMarker(slot, null);
    markerMoved(null);
    return;
  }
  if (renderer.slices.primary) { dropSlice('primary'); return; }
  renderer.clearSelection();
});

function cellPanel(record) {
  const panel = document.createElement('div');
  panel.className = 'cell-panel';
  // Clicks inside the panel must not bubble to the row and collapse it.
  panel.addEventListener('click', (event) => event.stopPropagation());
  const display = normalizeDisplay(record.display);
  const volume = state.volumes.find((v) => v.name === record.source);
  const hasBoundary = volumeHasBoundary(record.source);

  // A tiny helper: every drawable feature opens with its own checkbox, and
  // the customization controls appear only while it is on.
  const showToggle = (body, label, checked, onChange, title) => {
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    const lab = document.createElement('label');
    lab.className = 'check full';
    lab.append(box, document.createTextNode(` ${label}`));
    if (title) setHelp(lab, title);
    body.append(lab);
    box.addEventListener('change', () => onChange(box.checked));
    return box;
  };

  // -- surface ---------------------------------------------------------------
  section(panel, record, 'surface', 'Surface',
    display.showSurface
      ? (record.render.color_by_strata ? 'colored by IPL depth' : 'on') : 'off',
    (body) => {
      showToggle(body, 'Show surface', display.showSurface, (on) => {
        setDisplay(record.key, { showSurface: on });
        renderer.setSurface(record.key, on);
        persist();
        renderNeuronList();
      });
      if (!display.showSurface) return;

      const strata = document.createElement('input');
      strata.type = 'checkbox';
      strata.checked = !!record.render.color_by_strata && hasBoundary;
      strata.disabled = !hasBoundary;
      const strataLabel = document.createElement('label');
      strataLabel.className = `check full${hasBoundary ? '' : ' disabled'}`;
      strataLabel.append(strata, document.createTextNode(' Color by IPL depth'));
      setHelp(strataLabel, hasBoundary
        ? 'Shade each vertex by stratification depth'
        : `${volume ? volume.display_name : record.source} has no IPL boundary markers`);
      body.append(strataLabel);
      strata.addEventListener('change', async () => {
        setRenderOptions(record.key, { ...record.render, color_by_strata: strata.checked });
        persist();
        await rebuildOne(record);
        renderNeuronList();
      });

      if (!strata.checked) {
        const color = document.createElement('input');
        color.type = 'color';
        color.value = record.color;
        color.addEventListener('input', () => {
          setColor(record.key, color.value);
          // This cell's row, which is not always the focused one (the focus
          // moves with a click in the Analyses tab, the open panel does not).
          const dot = $('neuron-list').querySelector(`.neuron-item[data-key="${record.key}"] .row-dot`);
          if (dot) dot.style.background = color.value;
          // Annotations in a turn of this cell's hue turned with it (the 'style' event): their swatch too.
          const rings = $('neuron-list').querySelector(`input[data-disc-color-for="${record.key}"]`);
          if (rings) rings.value = discColorOf(state.neurons.get(record.key) ?? record);
        });
        field(body, 'Color', color);
      }

      slider(body, 'Opacity', {
        key: `${record.key}:opacity`, min: 0.05, max: 1, step: 0.01,
        value: record.opacity, decimals: 2,
        onLive: (v) => {
          record.opacity = v;
          renderer.setStyle(record.key, { opacity: v });
        },
        onSettle: () => persist(),
      });

      // The finish: a name from the shared menu, applied to this cell, with
      // shortcuts to hand it to the selection or to every cell.
      const current = resolveMaterialName(display.material);
      const finish = document.createElement('select');
      finish.replaceChildren(...materialNames().map((n) => {
        const option = new Option(isPresetMaterial(n) ? n : `${n} ★`, n);
        option.title = materialSpec(n).description || '';
        return option;
      }));
      finish.value = current;
      finish.setAttribute('aria-label', 'Material');
      helpOn(finish, materialSpec(current).description || 'Surface finish');
      finish.addEventListener('change', () => {
        applyMaterialTo([record], finish.value);
      });
      const matRow = document.createElement('div');
      matRow.className = 'cell-material';
      const matLabel = document.createElement('span');
      matLabel.textContent = 'Material';
      const matButtons = document.createElement('div');
      matButtons.className = 'cell-material-actions';
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Edit…';
      helpOn(edit, 'Open this material in the editor (Display & context → Materials)');
      edit.addEventListener('click', () => {
        selectNeuron(record.key);
        if ($('panel-display').hidden) sidePanels?.show('display');
        materialsPanel?.edit(finish.value);
      });
      // Apply changes to… all, selected, visible cells (2.198.0, as in Render settings; this cell
      // takes a finish as soon as it is chosen above).
      const groups = applyGroups();
      const toGroups = ['all', 'selected', 'visible'].map((kind) => {
        const plan = applyButton(kind, groups[kind], (cells) => `Give ${cells} this finish`);
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.apply = kind;
        button.textContent = `→ ${kind}`;
        button.disabled = plan.disabled;
        helpOn(button, plan.title);
        button.addEventListener('click', () => applyMaterialTo(applyGroups()[kind], finish.value));
        return button;
      });
      matButtons.append(edit, ...toGroups);
      matRow.append(matLabel, finish, matButtons);
      body.append(matRow);
    });

  // -- wireframe -------------------------------------------------------------
  section(panel, record, 'wireframe', 'Wireframe',
    display.showWireframe ? 'on' : 'off', (body) => {
      showToggle(body, 'Show wireframe', display.showWireframe, (on) => {
        setDisplay(record.key, { showWireframe: on });
        renderer.setWireframe(record.key, on);
        persist();
        renderNeuronList();
      }, 'Draw the triangle edges. Independent of the surface: either, both or neither.');
      if (!display.showWireframe) return;

      const wfColor = document.createElement('input');
      wfColor.type = 'color';
      wfColor.value = display.wireframeColor || record.color;
      wfColor.addEventListener('input', () => {
        setDisplay(record.key, { wireframeColor: wfColor.value });
        renderer.setWireframeStyle(record.key, { color: wfColor.value });
        persist();
        // The button below says whether the color is the cell's: not any more.
        matchCell.textContent = "Match the cell's color";
        matchCell.disabled = false;
      });
      field(body, 'Line color', wfColor);

      const matchCell = document.createElement('button');
      matchCell.type = 'button';
      matchCell.className = 'full';
      matchCell.textContent = display.wireframeColor
        ? "Match the cell's color" : "Matching the cell's color";
      matchCell.disabled = !display.wireframeColor;
      matchCell.addEventListener('click', () => {
        setDisplay(record.key, { wireframeColor: null });
        renderer.setWireframeStyle(record.key, { color: record.color });
        persist();
        renderNeuronList();
      });
      body.append(matchCell);

      slider(body, 'Opacity', {
        key: `${record.key}:wfopacity`, min: 0.05, max: 1, step: 0.01,
        value: display.wireframeOpacity, decimals: 2,
        onLive: (v) => renderer.setWireframeStyle(record.key, { opacity: v }),
        onSettle: (v) => { setDisplay(record.key, { wireframeOpacity: v }); persist(); },
      });
    });

  // -- error map (2.82.0) ------------------------------------------------------
  const errorState = errorMap?.statusOf(record.key) ?? { status: 'off', message: '', result: null };
  const errorSummary = !display.showError ? 'off'
    : errorState.status === 'ready' && errorState.result?.signed
      ? `too big ${Math.round(100 * errorState.result.signed.too_big_share)} % · too small ${
        Math.round(100 * errorState.result.signed.too_small_share)} %`
      : { measuring: 'measuring…', failed: 'failed', unavailable: 'not as drawn', waiting: 'waiting' }[errorState.status]
        ?? 'on';
  section(panel, record, 'error', 'Error map', errorSummary, (body) => {
    showToggle(body, 'Show error map', !!display.showError, (on) => {
      setDisplay(record.key, { showError: on });
      persist();
      errorMap?.setShown(state.neurons.get(record.key) ?? record, on);
      renderNeuronList();
    }, 'Hold this surface to the cell\'s own annotations, as Render compare\'s error layers do: red where '
      + 'the surface is too big (outside the annotations), blue where it is too small (inside them, short of '
      + 'their rims), faint where they agree, and the annotations\' rims colored by how far the surface is '
      + 'from them. The server measures the surface on screen, which can take a while on a large cell. '
      + 'The legend at the bottom left of the view has the scale, the numbers, Hide within and Display, how the error is drawn '
      + '(shared with Render compare).');
    if (!display.showError || errorState.status === 'ready') return;
    const note = document.createElement('p');
    note.className = errorState.status === 'failed' || errorState.status === 'unavailable' ? 'muted error' : 'muted';
    note.textContent = errorState.message || 'Waiting for the surface.';
    body.append(note);
    if (errorState.status === 'failed') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'full';
      retry.textContent = 'Measure again';
      retry.addEventListener('click', () => {
        errorMap?.setShown(record, false);
        errorMap?.setShown(record, true);
      });
      body.append(retry);
    }
  });

  // -- annotations -----------------------------------------------------------
  section(panel, record, 'discs', 'Annotations',
    display.showDiscs
      ? `${display.discStroke.toFixed(2)} µm stroke`
        + (display.discFlat ? ' · flat'
          : display.discDepth > 0 ? ` · ${Math.round(display.discDepth * 1000)} nm deep` : '')
      : 'off',
    (body) => {
      showToggle(body, 'Show annotations', display.showDiscs, async (on) => {
        await applyDisplay(record, { showDiscs: on });
        renderNeuronList();
      }, 'The raw Viking annotations, each drawn flat in its section plane: '
        + 'a disc as a ring at exactly the radius the annotator set, a closed '
        + 'curve as its traced outline.');
      if (!display.showDiscs) return;

      // The rings sit on the annotated rims, which the surface encloses by a
      // hair, and a soma's top and bottom rings lie under its caps: with
      // depth testing an opaque soma shows almost none of them (RC1 c606,
      // "the top of the soma is not being shown", 2026-09-17).
      showToggle(body, 'Through the surface', display.discThrough !== false, (on) => {
        setDisplay(record.key, { discThrough: on });
        renderer.setDiscStyle(record.key, { through: on });
        persist();
        renderNeuronList();
      }, 'Draw every annotation over this cell\'s own surface, whatever of it is in front. '
        + 'Another cell\'s opaque surface in front still hides them. Off, only the rings that '
        + 'poke out of the surface are visible; on an opaque soma that is nearly none of them.');

      // Color by part (2.129.0, the render audit's §1f): the soma, the thick processes and
      // the thin ones, each in a color of its own.  Nothing renders differently by part; it
      // shows what a setting per part would act on.
      showToggle(body, 'Color by part', display.discParts === true, (on) => {
        applyDisplay(record, { discParts: on }).then(renderNeuronList);
      }, 'Draw each annotation in the color of its part of the cell: the soma, the thick '
        + 'processes and the thin ones. The soma is the stack of annotations linked to the widest '
        + 'one, whose centers lie within its radius and that are at least a third as wide, when '
        + 'that widest one is 1.5 µm or more in radius; a cell whose soma lies outside the volume '
        + 'has none. Thick is every other annotation at least Thick from in radius; on its own '
        + 'setting, twice the median radius of the annotations outside the soma (0.55 to 1.10 µm '
        + 'on six cells measured, 11 % to 35 % of their processes). Nothing is rendered '
        + 'differently by part.');
      if (display.discParts) {
        const asked = thickAsked(display);
        const legend = document.createElement('div');
        legend.className = 'parts-legend';
        const note = document.createElement('div');
        note.className = 'note parts-note';
        body.append(legend, note);
        let shown = null;
        const fill = (parts) => {
          shown = parts;
          legend.replaceChildren(...partsLegend(parts).map((row) => {
            const item = document.createElement('span');
            item.className = 'parts-item';
            item.dataset.part = row.name;
            const swatch = document.createElement('i');
            swatch.className = 'parts-swatch';
            swatch.style.background = row.color;
            item.append(swatch, document.createTextNode(` ${row.label} ${row.count.toLocaleString('en-US')}`));
            return item;
          }));
          note.textContent = thickNote(parts, asked);
        };
        askParts(record, asked).then(fill).catch(() => { note.textContent = 'The parts could not be had.'; });
        showToggle(body, 'Thick from: automatic', asked === null, (on) => {
          // Off, the slider starts at the cell's own, so nothing moves until it is dragged.
          const own = shown?.auto_thick_um ?? 1;
          applyDisplay(record, { partsThickUm: on ? null : own }).then(renderNeuronList);
        }, "Twice the median radius of the cell's annotations outside the soma, to 0.05 µm. Off, "
          + 'set where thick begins yourself.');
        if (asked !== null) {
          slider(body, 'Thick from', {
            key: `${record.key}:pthick`, min: THICK_MIN_UM, max: THICK_MAX_UM, step: 0.05, boxStep: 0.01,
            value: asked, unit: 'µm', decimals: 2,
            onSettle: (v) => applyDisplay(record, { partsThickUm: v }).then(renderNeuronList),
          });
        }
      }

      if (!display.discParts) {
        // A color of their own, or the cell's hue turned (2.103.0, asked for 2026-12-15): the
        // turn follows the cell's color, and copied to other cells gives each its own.
        const hueOn = display.discHue !== null;
        const dColor = document.createElement('input');
        dColor.type = 'color';
        dColor.value = discColorOf(record, display);
        dColor.dataset.discColorFor = record.key;
        field(body, 'Color', dColor);
        const hueBox = showToggle(body, 'Hue turned from the surface', hueOn, (on) => {
          // Off, the color on screen stays, as the annotations' own; on, the opposite hue.
          setDisplay(record.key, on ? { discHue: DEFAULT_DISC_HUE } : { discHue: null, discColor: discColorOf(record) });
          renderer.setDiscStyle(record.key, { color: discColorOf(record) });
          persist();
          renderNeuronList();
        }, 'Draw the annotations in the cell\'s own color turned round the color wheel by Hue turn: '
          + '180° is the opposite hue, the most contrast with the surface, 0° the surface\'s own. It '
          + 'follows the cell\'s color when that changes, and copied to other cells (Apply this cell\'s '
          + 'visualization to, below) each cell\'s annotations take the same turn of its own color. A gray '
          + 'cell has no hue to turn, so its annotations are drawn lighter or darker instead. Picking a '
          + 'Color turns it off. A cell loaded for the first time starts with it on, at 180°.');
        dColor.addEventListener('input', () => {
          // A color picked is the annotations' own: the turn goes off.
          setDisplay(record.key, { discColor: dColor.value, discHue: null });
          renderer.setDiscStyle(record.key, { color: dColor.value });
          hueBox.checked = false;
          persist();
        });
        if (hueOn) {
          dColor.addEventListener('change', () => renderNeuronList());
          slider(body, 'Hue turn', {
            key: `${record.key}:dhue`, min: -180, max: 180, step: 5, boxStep: 1,
            value: display.discHue, unit: '°', decimals: 0,
            onLive: (v) => {
              dColor.value = turnHue(record.color, v);
              renderer.setDiscStyle(record.key, { color: dColor.value });
            },
            onSettle: (v) => { setDisplay(record.key, { discHue: v }); persist(); },
          });
        }
      }

      slider(body, 'Opacity', {
        key: `${record.key}:dopacity`, min: 0.05, max: 1, step: 0.01,
        value: display.discOpacity, decimals: 2,
        onLive: (v) => renderer.setDiscStyle(record.key, { opacity: v }),
        onSettle: (v) => { setDisplay(record.key, { discOpacity: v }); persist(); },
      });

      slider(body, 'Stroke', {
        key: `${record.key}:dstroke`, min: 0.02, max: 0.6, step: 0.02,
        value: display.discStroke, unit: 'µm', decimals: 2,
        onSettle: (v) => applyDisplay(record, { discStroke: v }),
      });

      // An annotation is flat, so edge-on -- the XZ and YZ views, where Z
      // levels are read -- it has nothing to show. Depth gives it a height
      // along Z, centered on its section plane, and it is never less than one
      // pixel on the screen (render3d.js `ringLift`): zero is that pixel alone,
      // the default since 2026-10-27, and "flat" the ribbon with no height.
      // Shown in nanometers, the unit sections are counted in (a section is
      // 50 to 90 nm; as 0.07 µm it was read as 0.00007); kept in microns in
      // the state, as every other length is and as saved workspaces have it.
      setHelp(slider(body, 'Depth', {
        key: `${record.key}:ddepth`, min: 0, max: 500, step: 5, boxStep: 1,
        value: Math.round(display.discDepth * 1000), unit: 'nm', decimals: 0,
        onSettle: (v) => applyDisplay(record, { discDepth: Math.round(v) / 1000, discFlat: false })
          .then(renderNeuronList),
      }), 'The total height of each annotation along Z, centered on its '
        + 'section plane: 70 nm is 35 nm above the plane and 35 nm below. At the '
        + 'section thickness, annotations on consecutive sections just touch and a '
        + 'skipped section shows as a gap. Never less than one pixel on the screen, '
        + 'so seen edge-on an annotation stays a hairline at any zoom: 0, the '
        + 'default, is that one pixel alone (a workspace or look saved with 0 '
        + 'before 2026-10-27 now gets it too). "flat" is the ribbon with no '
        + 'height, which disappears when the view is edge-on.');
      const sectionNm = state.volumes.find((v) => v.name === record.source)?.volume_scale?.[2];
      const depthRow = document.createElement('div');
      depthRow.className = 'row editor-row';
      const presetDepth = (label, value, flat, title) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        helpOn(button, title);
        button.disabled = display.discFlat === flat
          && (flat || Math.abs(display.discDepth - value) < 1e-9);
        button.addEventListener('click', async () => {
          await applyDisplay(record, { discDepth: value, discFlat: flat });
          renderNeuronList();
        });
        depthRow.append(button);
      };
      presetDepth('one pixel', 0, false, 'Depth 0, the default: each annotation is one '
        + 'pixel tall on the screen at any zoom, so it stays in view edge-on');
      presetDepth('flat', 0, true, 'Each annotation as a ribbon in its section plane with '
        + 'no height (it disappears when the view is edge-on)');
      if (Number.isFinite(sectionNm) && sectionNm > 0) {
        presetDepth(`one section (${Math.round(sectionNm)} nm)`, sectionNm / 1000, false,
          'Each annotation as tall as the section it was drawn on, so annotations on '
          + 'consecutive sections just touch and a skipped section shows as a gap');
      }
      body.append(depthRow);
    });

  // -- annotation wireframe --------------------------------------------------
  // Asked for 2026-10-14: a wireframe from the annotations themselves, discs
  // and closed curves, averaged along Z by more in a soma (low-frequency
  // swelling) than in a thin dendrite.  The build is the server's
  // (sbfsem.geometry.annotation_wire); these controls are its knobs.
  const help = setHelp;
  section(panel, record, 'annowire', 'Annotation wireframe',
    display.showAnnoWire
      ? (display.annoWireGain > 0 ? `${display.annoWireGain.toFixed(2)} × r` : 'as annotated')
      : 'off',
    (body) => {
      showToggle(body, 'Show annotation wireframe', display.showAnnoWire, async (on) => {
        await applyDisplay(record, { showAnnoWire: on });
        renderNeuronList();
      }, 'A wireframe made from the annotations alone, with no surface: every disc '
        + 'and closed curve as a ring in its section plane, lines along the linked '
        + 'annotations, and each ring averaged with its neighbors in Z over a window '
        + 'that grows with its size.');
      if (!display.showAnnoWire) return;

      showToggle(body, 'Through the surface', display.annoWireThrough !== false, (on) => {
        setDisplay(record.key, { annoWireThrough: on });
        renderer.setAnnoWireStyle(record.key, { through: on });
        persist();
        renderNeuronList();
      }, 'Draw the wireframe over this cell\'s own surface, whatever of it is in front. '
        + 'Another cell\'s opaque surface in front still hides it. Off, the surface hides the '
        + 'lines behind it.');

      const wColor = document.createElement('input');
      wColor.type = 'color';
      wColor.value = display.annoWireColor || record.color;
      wColor.addEventListener('input', () => {
        setDisplay(record.key, { annoWireColor: wColor.value });
        renderer.setAnnoWireStyle(record.key, { color: wColor.value });
        persist();
      });
      field(body, 'Color', wColor);

      slider(body, 'Opacity', {
        key: `${record.key}:awopacity`, min: 0.05, max: 1, step: 0.01,
        value: display.annoWireOpacity, decimals: 2,
        onLive: (v) => renderer.setAnnoWireStyle(record.key, { opacity: v }),
        onSettle: (v) => { setDisplay(record.key, { annoWireOpacity: v }); persist(); },
      });

      help(slider(body, 'Averaging', {
        key: `${record.key}:awgain`, min: 0, max: 2, step: 0.05,
        value: display.annoWireGain, unit: '× r', decimals: 2,
        onSettle: (v) => applyDisplay(record, { annoWireGain: v }).then(renderNeuronList),
      }), 'How far along Z each ring is averaged with its neighbors: the window '
        + "(its sigma) is this multiple of the ring's own radius r. At 0.50 a 9 µm "
        + 'soma ring is fitted over about 4.5 µm of Z and a 0.2 µm dendrite ring '
        + 'over 0.1 µm, a section or two. 0 draws the annotations as traced. The '
        + "first and last rings of a chain (a soma's top and bottom, a dendrite's "
        + 'tip) always stay as annotated; the window narrows toward them.');

      const fit = document.createElement('select');
      fit.append(new Option('Quadratic', 'quadratic'), new Option('Mean', 'mean'));
      fit.value = display.annoWireFit === 'mean' ? 'mean' : 'quadratic';
      fit.addEventListener('change', () => applyDisplay(record, { annoWireFit: fit.value }));
      help(field(body, 'Fit', fit), 'Quadratic fits a curve through the window, so a '
        + "soma's dome or a taper passes through and only faster wobble is removed. "
        + 'Mean is a plain weighted average, which flattens anything curved in the '
        + "window: on Inferior Monkey c1178 it held the soma's equator about a "
        + 'micron inside its annotations.');

      help(slider(body, 'Size tolerance', {
        key: `${record.key}:awtol`, min: 1, max: 4, step: 0.05,
        value: display.annoWireTolerance, unit: '×', decimals: 2,
        onSettle: (v) => applyDisplay(record, { annoWireTolerance: v }),
      }), 'How much a neighbor may differ in radius and still count fully: one this '
        + 'many times larger or smaller weighs 0.61, one twice as far off (1.5 → 2.25) '
        + 'weighs 0.14. 1 turns it off.');

      help(slider(body, 'Break at', {
        key: `${record.key}:awbreak`, min: 1.2, max: 10, step: 0.1,
        value: display.annoWireBreak, unit: '× r', decimals: 1,
        onSettle: (v) => applyDisplay(record, { annoWireBreak: v }),
      }), 'A link between two annotations this many times apart in radius r joins '
        + 'no chain: it is drawn as a tie and nothing is averaged across it, so a soma '
        + 'never averages in the dendrite that leaves it.');

      help(slider(body, 'Lines along', {
        key: `${record.key}:awlines`, min: 0, max: 32, step: 1,
        value: display.annoWireLines, decimals: 0,
        onSettle: (v) => applyDisplay(record, { annoWireLines: Math.round(v) }),
      }), 'Lines drawn along each chain of linked annotations, evenly spaced around '
        + 'its rings (all of a ring\'s points when it has fewer). 0 draws only the rings.');

      help(slider(body, 'Ring spacing', {
        key: `${record.key}:awspacing`, min: 0, max: 5, step: 0.05,
        value: display.annoWireSpacing, unit: 'µm', decimals: 2,
        onSettle: (v) => applyDisplay(record, { annoWireSpacing: v }),
      }), "Draw a chain's rings at least this far apart along it, its first and last "
        + 'always; 0 draws every annotation. The lines along still pass through every '
        + 'ring.');
    });

  // -- skeleton --------------------------------------------------------------
  section(panel, record, 'skeleton', 'Skeleton',
    display.showSkeleton
      ? (display.skeletonWidth > 0 ? `${display.skeletonWidth.toFixed(2)} µm tubes` : 'hairline')
      : 'off',
    (body) => {
      const skeleton = document.createElement('input');
      skeleton.type = 'checkbox';
      skeleton.checked = display.showSkeleton;
      const skeletonLabel = document.createElement('label');
      skeletonLabel.className = 'check full';
      skeletonLabel.append(skeleton, document.createTextNode(' Show skeleton'));
      body.append(skeletonLabel);
      skeleton.addEventListener('change', async () => {
        await applyDisplay(record, { showSkeleton: skeleton.checked });
        renderNeuronList();
      });
      if (!display.showSkeleton) return;

      // An opaque surface hides the skeleton inside it (2.58.0, as the Annotations' own).
      showToggle(body, 'Through the surface', display.skeletonThrough === true, (on) => {
        setDisplay(record.key, { skeletonThrough: on });
        renderer.setSkeletonStyle(record.key, { through: on });
        persist();
        renderNeuronList();
      }, 'Draw the skeleton over this cell\'s own surface, so it shows inside the cell '
        + 'when it is opaque and a click picks it there. Another cell\'s opaque surface in '
        + 'front still hides it. Off, the surface hides the parts of the skeleton it covers.');

      const skColor = document.createElement('input');
      skColor.type = 'color';
      skColor.value = display.skeletonColor || record.color;
      skColor.addEventListener('input', () => {
        setDisplay(record.key, { skeletonColor: skColor.value });
        persist();
        matchCell.textContent = "Match the cell's color";
        matchCell.disabled = false;
      });
      field(body, 'Line color', skColor);

      const matchCell = document.createElement('button');
      matchCell.type = 'button';
      matchCell.className = 'full';
      matchCell.textContent = display.skeletonColor
        ? "Match the cell's color" : "Matching the cell's color";
      matchCell.disabled = !display.skeletonColor;
      matchCell.addEventListener('click', async () => {
        await applyDisplay(record, { skeletonColor: null });
        renderNeuronList();
      });
      body.append(matchCell);

      setHelp(slider(body, 'Line width', {
        key: `${record.key}:skwidth`, min: 0, max: 1.5, step: 0.05,
        value: display.skeletonWidth, unit: 'µm', decimals: 2,
        onSettle: (v) => applyDisplay(record, { skeletonWidth: v }),
      }), 'At width 0 the line is one pixel wide at any zoom. Above 0 the centerline '
        + 'is drawn as tubes, so the width is real 3D thickness in microns.');
      slider(body, 'Line opacity', {
        key: `${record.key}:skopacity`, min: 0.05, max: 1, step: 0.01,
        value: display.skeletonOpacity, decimals: 2,
        onLive: (v) => renderer.setSkeletonStyle(record.key, { opacity: v }),
        onSettle: (v) => applyDisplay(record, { skeletonOpacity: v }),
      });
    });

  // -- synapses --------------------------------------------------------------
  // Only where the cell's source has synapses to give: webKnossos has none (2.118.0).
  const typeEntries = synapseTypeEntries(record);
  const shownTypes = typeEntries.filter(
    (e) => typeSettings(display, e.local_name).show).length;
  if (volumeProvides(record.source, 'synapses')) section(panel, record, 'synapses', 'Synapses',
    !record.synapseCounts.length ? 'none on this cell'
      : display.showSynapses ? `${shownTypes} of ${typeEntries.length} types`
      : 'off',
    (body) => {
      const synapses = document.createElement('input');
      synapses.type = 'checkbox';
      synapses.checked = display.showSynapses;
      synapses.disabled = !record.synapseCounts.length;
      const synLabel = document.createElement('label');
      synLabel.className = `check full${record.synapseCounts.length ? '' : ' disabled'}`;
      synLabel.append(synapses, document.createTextNode(' Show synapses'));
      if (!record.synapseCounts.length) helpOn(synLabel, 'This cell has no synapses');
      body.append(synLabel);
      synapses.addEventListener('change', async () => {
        await applyDisplay(record, { showSynapses: synapses.checked });
        renderNeuronList();
      });

      if (!display.showSynapses || !record.synapseCounts.length) return;
      for (const entry of typeEntries) {
        body.append(synapseTypeRow(record, entry, display));
      }
    });

  section(panel, record, 'skeleton-check', 'Skeleton check', skeletonCheckSummary(record),
    (body) => buildSkeletonCheck(body, record, {
      api, renderer, nodesFor, adjacencyFor, fail,
      rerender: renderNeuronList,
      volumeName: volumeLongName,
      // Only for volumes the identity server knows; the bundled demo is not one.
      openLocationInViking: state.volumes.find((v) => v.name === record.source)?.viking_name
        ? openLocationInViking : null,
    }));

  // Viking's section transforms and correction, and what they move: nothing of the kind
  // for a cell traced from another source's segmentation, which is drawn where that
  // source has it (2.118.0: the user's request of 2026-12-16).
  if (volumeProvides(record.source, 'registration')) {
    section(panel, record, 'registration', 'Registration', registrationSummary(record),
      (body) => buildRegistration(body, record));

    // Asked for 2026-10-15: where each annotation was before the section correction
    // (or the current transforms) and where it is drawn, as arrows, a slice or every
    // section at once.  Draws from the cached annotations; moves no geometry.
    section(panel, record, 'shift', 'Position shift',
      shiftSummary(display, shifts.layerOf(record), shifts.pullsFor(record)),
      (body) => buildShiftPanel(body, record,
        shifts.panelContext(record, { slider, showToggle, field })));
  }

  // A person's own moves of annotations, after Viking's correction (movecontrol.js).
  if (volumeProvides(record.source, 'manual_moves')) {
    section(panel, record, 'moves', 'Manual moves', moves.summary(record),
      (body) => moves.buildSection(body, record, {
        showToggle, apply: (changes) => applyDisplay(record, changes),
      }));
  }

  // -- copy this cell's settings elsewhere ----------------------------------
  const actions = document.createElement('div');
  actions.className = 'panel-actions';

  const actionsTitle = document.createElement('div');
  actionsTitle.className = 'panel-actions-title';
  actionsTitle.textContent = "Apply this cell's visualization to\u2026";

  const actionsRow = document.createElement('div');
  actionsRow.className = 'panel-actions-row';

  // How the annotations' color goes with the look (2.103.0): each cell's own surface hue
  // turned, or this cell's annotation color on every cell.
  const hue = applyHueFor(record, display);
  const hueChoice = () => (hue.on ? hue.deg : null);
  // All cells, selected cells, visible cells, as Render settings' "Apply changes to…" (2.198.0):
  // the other cells of each, given this cell's appearance; each keeps its own render.
  const copies = copyChoices({
    key: record.key, keys: [...state.neurons.keys()],
    selected: selectedRecords().map((r) => r.key), visible: visibleRecords().map((r) => r.key),
  });
  const copyButtons = copies.map((choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.apply = choice.scope;
    button.textContent = choice.text;
    button.disabled = choice.disabled;
    helpOn(button, copyTitle(record, choice));
    button.addEventListener('click', () => {
      const fresh = copyChoices({
        key: record.key, keys: [...state.neurons.keys()],
        selected: selectedRecords().map((r) => r.key), visible: visibleRecords().map((r) => r.key),
      }).find((c) => c.scope === choice.scope);
      copyCellTo(record, [record.key, ...fresh.keys].map((k) => state.neurons.get(k)).filter(Boolean),
        { hue: hueChoice() });
    });
    return button;
  });

  actionsRow.append(...copyButtons);
  const hueRow = document.createElement('div');
  hueRow.className = 'panel-actions-hue';
  const hueCheck = document.createElement('input');
  hueCheck.type = 'checkbox';
  hueCheck.checked = hue.on;
  const hueLabel = document.createElement('label');
  hueLabel.className = 'check';
  hueLabel.append(hueCheck, document.createTextNode(' Annotations: each cell\'s surface hue turned'));
  const hueDeg = document.createElement('input');
  hueDeg.type = 'number';
  hueDeg.className = 'numbox';
  hueDeg.min = '-180';
  hueDeg.max = '180';
  hueDeg.step = '5';
  hueDeg.value = String(hue.deg);
  hueDeg.disabled = !hue.on;
  hueDeg.setAttribute('aria-label', 'Hue turn for the annotations of the cells applied to, degrees');
  const hueUnit = document.createElement('span');
  hueUnit.className = 'unit';
  hueUnit.textContent = '°';
  hueRow.append(hueLabel, hueDeg, hueUnit);
  setHelp(hueRow, 'Ticked, each cell the look is applied to draws its annotations in its own surface color '
    + 'turned round the color wheel by this many degrees (180° is the opposite hue), so every cell keeps '
    + 'its annotations told apart from its surface. Unticked, they all take the annotation color '
    + `c${record.id} draws now. It starts as c${record.id}'s own annotations are set (its Annotations → `
    + 'Hue turned from the surface), and is kept for this cell while the page is open.');
  hueCheck.addEventListener('change', () => {
    hue.on = hueCheck.checked;
    hue.touched = true;
    hueDeg.disabled = !hue.on;
  });
  hueDeg.addEventListener('change', () => {
    const v = Number(hueDeg.value);
    hue.deg = Number.isFinite(v) ? Math.max(-180, Math.min(180, Math.round(v))) : DEFAULT_DISC_HUE;
    hueDeg.value = String(hue.deg);
    hue.touched = true;
  });
  actions.append(actionsTitle, actionsRow, hueRow);
  panel.append(actions);
  return panel;
}

/** The Registration header: where the cell is drawn, and what moved. */
function registrationSummary(record) {
  const lr = record.summary?.live_registration;
  const sc = record.summary?.section_correction;
  // The residual field by name (2.94.0): "+ field" was read as the retired curve fit.
  const what = { curvefit: 'curve fit (retired)', all: 'field + fit (retired)' }[sc?.mode] || 'residual field';
  // A volume whose transforms are not read here: the correction is all there is to say.
  if (!volumeHasTransforms(record.source)) {
    if (sc?.applied) return `${what}, ${(sc.n_moved ?? 0).toLocaleString('en-US')} moved`;
    if (sc?.requested) return `${what} unavailable`;
    return 'stored positions';
  }
  let text;
  if (!lr?.requested) text = 'stored positions';
  else if (!lr.applied) text = 'stored (unavailable)';
  else if (!lr.n_moved) text = 'current';
  else text = `${lr.n_moved.toLocaleString('en-US')} moved, max ${lr.max_um.toFixed(2)} µm`;
  if (sc?.applied) text += ` + ${what}`;
  else if (sc?.requested) text += ` + ${what} unavailable`;
  return text;
}

/**
 * The correction a cell is drawn with: 'off' or 'neighbor', the residual field.  The
 * server's status says what it applied; before any load the cell's own choice does
 * (`correctionSetting`: a choice from before the modes, true, and one of the retired
 * Curve fit and Field + fit are the residual field).
 */
function correctionOf(record) {
  const sc = record.summary?.section_correction;
  if (sc) return sc.requested ? 'neighbor' : 'off';
  return correctionSetting(record.corrections);
}

/**
 * Where one cell is drawn: Viking's current section transforms, and on top of
 * them Viking's section correction, each a switch with a small chip beside it
 * that says what it did ("56 moved", "unavailable").  Nothing stands under them
 * as prose: what each does is the switch's 2 s hover help (with a drawing), and
 * the facts -- the files, the counts, the distances, and for a failure the reason
 * in plain words with the server's own message -- are the chip's.
 *
 * A volume whose transforms are not read here (`has_transforms` false) has no
 * transforms switch; a state saved with it on still loads, at stored positions.
 */
function buildRegistration(body, record) {
  const row = (text, checked, help, figure, chip, onChange) => {
    const wrap = document.createElement('div');
    wrap.className = 'switch-row';
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = checked;
    const label = document.createElement('label');
    label.className = 'check';
    label.append(box, document.createTextNode(` ${text}`));
    setHelp(label, help, figure);
    wrap.append(label);
    if (chip.text) {
      const tag = document.createElement('span');
      tag.className = `status-chip${chip.warn ? ' warn' : ''}`;
      tag.tabIndex = 0;
      tag.textContent = chip.text;
      tag.setAttribute('aria-label', `${chip.text}. ${chip.help}`);
      setHelp(tag, chip.help);
      wrap.append(tag);
    }
    body.append(wrap);
    box.addEventListener('change', () => onChange(box.checked));
    return wrap;
  };

  const lr = record.summary?.live_registration;
  if (volumeHasTransforms(record.source)) {
    row("Viking's current section transforms", !!lr?.requested, REG_HELP.transforms, REG_FIGURES.transforms,
      transformsChip(lr, { stamp: humanStamp }),
      (on) => setRegistration(record, { registration: on })).dataset.reg = 'transforms';
  }

  // One correction is left, the residual field (Viking's service stopped running its curve
  // fit on 2026-10-27), so the switch is all there is: no Correction dropdown.
  const sc = record.summary?.section_correction;
  const current = correctionOf(record);
  row("Viking's section correction", current !== 'off',
    `${REG_HELP.correction}\n\n${correctionForCell(sc)}`, REG_FIGURES.correction,
    correctionChip(sc, { stamp: humanStamp }),
    (on) => setRegistration(record, { corrections: on ? volumeDefaultCorrection(record.source) : 'off' }))
    .dataset.reg = 'correction';

  // While Display → Mark damaged sections is ticked: the damaged sections the cell crosses.
  const damaged = document.createElement('div');
  damaged.className = 'damaged-row';
  damaged.dataset.damagedFor = record.key;
  body.append(damaged);
  fillDamagedRow(damaged, record);
}

/**
 * One entry per local type. Several Viking types can share a local name
 * (every unmapped type is Unknown; adherens variants are Desmosome), and the
 * markers are fetched by local name, so they are one marker set, one row and
 * one checkbox -- two "Unknown" rows toggling the same markers only confused.
 * The Viking names are kept for the tooltip.
 */
function synapseTypeEntries(record) {
  const merged = new Map();
  for (const entry of record.synapseCounts || []) {
    const hit = merged.get(entry.local_name);
    if (hit) {
      hit.count += entry.count;
      if (!hit.vikingNames.includes(entry.viking_name)) hit.vikingNames.push(entry.viking_name);
    } else {
      merged.set(entry.local_name, { ...entry, vikingNames: [entry.viking_name] });
    }
  }
  return [...merged.values()];
}

/** One synapse type's controls: show, shape, size, color, opacity. */
function synapseTypeRow(record, entry, display) {
  const name = entry.local_name;
  const t = typeSettings(display, name);
  const row = document.createElement('div');
  row.className = 'type-row';

  const head = document.createElement('div');
  head.className = 'type-head';

  const show = document.createElement('input');
  show.type = 'checkbox';
  show.checked = t.show;
  show.title = `Show ${name}`;
  show.addEventListener('change', async () => {
    await applyTypeChange(record, name, { show: show.checked });
    renderNeuronList();
  });

  const swatch = document.createElement('span');
  swatch.className = 'type-dot';
  swatch.style.background = t.color || SYNAPSE_COLORS[name] || rgbCss(entry.color);

  const title = document.createElement('span');
  title.className = 'type-name';
  title.textContent = name;
  const vikingNames = entry.vikingNames || [entry.viking_name];
  if (vikingNames.length && !(vikingNames.length === 1 && vikingNames[0] === name)) {
    helpOn(title, `Viking type${vikingNames.length > 1 ? 's' : ''}: ${vikingNames.join(', ')}`);
  }

  const count = document.createElement('span');
  count.className = 'type-count';
  count.textContent = entry.count;
  helpOn(count, `${entry.count} × ${vikingNames.join(' + ')}`);

  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'icon-btn type-reset';
  reset.textContent = '⟲';
  reset.disabled = !hasTypeOverride(display, name);
  helpOn(reset, reset.disabled
    ? `${name} is using the cell defaults`
    : `Reset ${name} to the cell defaults`);
  reset.addEventListener('click', async () => {
    await applyTypeChange(record, name, {}, { clear: true });
    renderNeuronList();
  });

  head.append(show, swatch, title, count, reset);
  row.append(head);
  if (!t.show) return row;

  const grid = document.createElement('div');
  grid.className = 'type-grid';
  row.append(grid);

  const shape = document.createElement('select');
  shape.append(new Option('Circle', 'circle'), new Option('Oval', 'oval'));
  shape.value = t.shape;
  shape.addEventListener('change', async () => {
    const changes = { shape: shape.value };
    if (t.size === DEFAULT_SYNAPSE_SIZE[t.shape]) {
      changes.size = DEFAULT_SYNAPSE_SIZE[shape.value];
    }
    await applyTypeChange(record, name, changes);
    renderNeuronList();
  });
  field(grid, 'Shape', shape);

  const size = slider(grid, 'Size', {
    key: `${record.key}:${name}:size`, min: 0.02, max: 2, step: 0.01,
    value: t.size, unit: 'µm', decimals: 2,
    onSettle: (v) => applyTypeChange(record, name, { size: v }),
  });

  const color = document.createElement('input');
  color.type = 'color';
  color.value = t.color || SYNAPSE_COLORS[name] || rgbCss(entry.color);
  color.addEventListener('input', () => {
    swatch.style.background = color.value;
    applyTypeChange(record, name, { color: color.value });
  });
  field(grid, 'Color', color);

  slider(grid, 'Opacity', {
    key: `${record.key}:${name}:opacity`, min: 0.05, max: 1, step: 0.01,
    value: t.opacity, decimals: 2,
    onLive: (v) => renderer.setSynapseStyle(record.key, { type: name, opacity: v }),
    onSettle: (v) => applyTypeChange(record, name, { opacity: v }),
  });

  if (t.shape === 'oval') {
    setHelp(size, 'Ovals are drawn at each annotation’s true length along its own axis '
      + '(~0.1–0.25 µm). Size sets their thickness.');
  }
  return row;
}

/**
 * Apply one synapse type's overrides.
 *
 * Deliberately does not re-render the list: callers that changed the panel's
 * shape do that themselves. A slider calling this must leave the DOM alone,
 * or the control the pointer is holding is replaced mid-drag.
 */
async function applyTypeChange(record, name, changes, { clear = false } = {}) {
  const next = clear
    ? withTypeOverride(record.display, name, {
      show: undefined, size: undefined, color: undefined,
      opacity: undefined, shape: undefined,
    })
    : withTypeOverride(record.display, name, changes);
  await applyDisplay(record, next);
}


// The last Find: what the table shows and Add all / Add selected act on, and
// the volume it was searched in (cell IDs are numbered per volume, so results
// mean nothing in another). `searchView` is the table's state: the label picked
// in the Label menu (null: every label), the sort, and the ticked rows by ID.
let searchResults = [];
let searchSource = null;
let searchTerm = '';
const searchView = { label: null, sort: { key: 'id', dir: 1 }, picked: new Set() };
// Counts the searches asked; one whose answer arrives after a later search, or
// after the results were cleared, is not shown.
let searchAsked = 0;
// Every label in the volume (Find with nothing typed, 2.118.0): the server's answer and its sort.
let labelAnswer = null;
const labelView = { sort: { key: 'label', dir: 1 } };

/**
 * Forget the Find results: the volume they belong to is no longer the one in
 * use, or the search box was emptied. A search still out is dropped.
 */
function clearFind() {
  searchAsked += 1;
  searchResults = [];
  searchSource = null;
  searchTerm = '';
  searchView.label = null;
  searchView.picked.clear();
  $('search-results-body').replaceChildren();
  $('search-found').hidden = true;
  $('search-none').hidden = true;
  labelAnswer = null;
  $('label-results-body').replaceChildren();
  $('label-found').hidden = true;
}

/** Close Find's results and empty its box: the ✕ above the table, or Esc in the box. */
function closeFind() {
  $('search-label').value = '';
  clearFind();
}

/** The rows the Label menu lets through, in the table's order. */
function shownMatches() {
  return sortMatches(withLabel(searchResults, searchView.label), searchView.sort);
}

function renderSearch(results, source, term = '') {
  searchResults = results;
  searchSource = source;
  searchTerm = term;
  searchView.label = null;
  searchView.picked.clear();
  $('search-none').hidden = results.length > 0;
  $('search-found').hidden = results.length === 0;
  const menu = $('search-label-filter');
  menu.replaceChildren(...labelOptions(results).map(({ value, text }) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    return option;
  }));
  menu.value = '';
  drawSearchRows();
}

/**
 * The table's body: every row shown, not the first sixty -- a label that matches
 * 583 structures is exactly when the table and Add all earn their place.
 */
function drawSearchRows() {
  const source = searchSource;
  const body = $('search-results-body');
  const rows = [];
  for (const result of shownMatches()) {
    const tr = document.createElement('tr');
    const cell = result.parent_id ?? result.id;
    const tickCell = document.createElement('td');
    tickCell.className = 'pick';
    const tick = document.createElement('input');
    tick.type = 'checkbox';
    tick.className = 'pick';
    tick.dataset.id = result.id;
    tick.checked = searchView.picked.has(result.id);
    helpSign(tick, 'Tick for Add selected');
    tick.addEventListener('click', (event) => {
      event.stopPropagation();
      if (tick.checked) searchView.picked.add(result.id); else searchView.picked.delete(result.id);
      updateSearchActions();
    });
    tickCell.append(tick);
    // The tick's cell is the tick's to the row's edge: a near miss ticks, never loads.
    tickCell.addEventListener('click', (event) => {
      event.stopPropagation();
      if (event.target !== tick) tick.click();
    });
    const id = document.createElement('td');
    id.className = 'num';
    id.textContent = result.id;
    const label = document.createElement('td');
    label.className = 'label';
    label.textContent = result.label || '(no label)';
    const type = document.createElement('td');
    type.className = 'type';
    type.textContent = typeText(result);
    tr.append(tickCell, id, label, type);
    if (result.parent_id !== null && result.parent_id !== undefined) tr.classList.add('child');
    // Clicking the row still loads that one cell, as it always did -- in the
    // volume it was found in, which becomes the working volume. A child
    // structure (a synapse labeled "ON BP") loads the cell it belongs to.
    helpOn(tr, result.parent_id !== null && result.parent_id !== undefined
      ? `Click to load c${cell}, the cell ${result.type_name || 'structure'} ${result.id} belongs to (${volumeName(source)})`
      : `Click to load c${cell} on its own (${volumeName(source)})`);
    tr.addEventListener('click', () => {
      switchVolume(source);
      $('neuron-id').value = cell;
      $('load-form').requestSubmit();
    });
    rows.push(tr);
  }
  body.replaceChildren(...rows);
  for (const th of $('search-results').querySelectorAll('th[data-key]')) {
    th.setAttribute('aria-sort', th.dataset.key === searchView.sort.key
      ? (searchView.sort.dir > 0 ? 'ascending' : 'descending') : 'none');
  }
  updateSearchActions();
}

/** The ticked rows among those shown. */
function pickedSearchRows() {
  return withLabel(searchResults, searchView.label).filter((r) => searchView.picked.has(r.id));
}

function updateSearchActions() {
  const shown = withLabel(searchResults, searchView.label);
  const picked = pickedSearchRows().length;
  const loaded = cellsToLoad(shown).filter((id) => state.neurons.has(keyOf(searchSource, id))).length;
  const of = searchView.label === null ? '' : ` of ${searchResults.length}`;
  $('search-count').textContent = `${shown.length}${of} match${shown.length === 1 && !of ? '' : 'es'}`
    + (searchResults.length && searchSource ? ` in ${volumeName(searchSource)}` : '')
    + (loaded ? `, ${loaded} loaded` : '');
  const cells = cellsToLoad(shown).length;
  $('search-add-all').textContent = `Add all (${cells})`;
  helpOn($('search-add-all'), cells === shown.length
    ? 'Load every row shown'
    : `Load every row shown: ${cells} cells, a child structure's row loading the cell it belongs to`);
  $('search-add-all').disabled = shown.length === 0;
  $('search-add-selected').textContent = picked ? `Add selected (${picked})` : 'Add selected';
  $('search-add-selected').disabled = picked === 0;
  $('search-csv').disabled = shown.length === 0;
  const all = $('search-pick-all');
  all.checked = shown.length > 0 && picked === shown.length;
  all.indeterminate = picked > 0 && picked < shown.length;
}

/** The rows shown as a .csv, each ID with its volume. */
function downloadSearchCsv() {
  const volume = volumeName(searchSource ?? state.source);
  const text = matchesCsv(shownMatches(), volume);
  const href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = csvFilename(volume, searchTerm, searchView.label);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

/**
 * Find `label` in the volume in view: Viking's match, any label that contains it and
 * ignoring case, or with `only` that label alone, as the label list counted it.  Results belong
 * to the volume they were searched in: the one asked, not whichever is selected when they
 * arrive.  Only the last search asked is shown: an earlier one answered late, or one asked
 * before the results were closed, is dropped.
 */
async function runFind(label, { only = false } = {}) {
  const source = state.source;
  const asked = ++searchAsked;
  try {
    const answer = await api.search(source, label);
    if (state.source !== source || asked !== searchAsked) return;
    // A label picked from the list keeps to that one spelling, which is what its row
    // counted.  Viking's `Label eq` would not do: it ignores case and trailing spaces, as
    // SQL Server does, and misses a label with a space before it (" AC (NGS)").
    const results = only ? answer.filter((row) => row.label === label) : answer;
    labelAnswer = null;
    $('label-found').hidden = true;
    renderSearch(results, source, label);
  } catch (error) { fail(error); }
}

/**
 * Every label in the volume in view (Find with nothing typed, 2.118.0): the server keeps
 * the list and reads only what changed in Viking since it last looked; `full` (Read all
 * again) has it read whole.
 */
async function listLabels({ full = false } = {}) {
  const source = state.source;
  if (!volumeProvides(source, 'labels')) return;
  const asked = ++searchAsked;
  const reread = $('label-reread');
  reread.disabled = true;
  try {
    const answer = await api.labels(source, full);
    if (state.source !== source || asked !== searchAsked) return;
    searchResults = [];
    $('search-found').hidden = true;
    $('search-none').hidden = true;
    labelAnswer = answer;
    $('label-found').hidden = false;
    drawLabelRows();
    statusEl.textContent = `${volumeName(source)}: ${answer.labels.length.toLocaleString('en-US')} labels`;
    statusEl.className = 'status';
  } catch (error) {
    fail(error);
  } finally {
    reread.disabled = false;
  }
}

/** The label list's rows, head and foot, from `labelAnswer` in `labelView.sort`'s order. */
function drawLabelRows() {
  const answer = labelAnswer;
  if (!answer) return;
  const source = answer.source;
  const rows = sortLabels(answer.labels, labelView.sort);
  $('label-results-body').replaceChildren(...rows.map((row) => {
    const tr = document.createElement('tr');
    const label = document.createElement('td');
    label.className = 'label';
    label.textContent = row.label;
    const types = typesText(row);
    if (types) {
      const kinds = document.createElement('div');
      kinds.className = 'types';
      kinds.textContent = types;
      label.append(kinds);
    }
    const structures = document.createElement('td');
    structures.className = 'num';
    structures.textContent = row.structures.toLocaleString('en-US');
    const cells = document.createElement('td');
    cells.className = 'num';
    cells.textContent = row.cells.toLocaleString('en-US');
    tr.append(label, structures, cells);
    helpOn(tr, `Click to find the ${row.structures.toLocaleString('en-US')} structure${row.structures === 1 ? '' : 's'} `
      + `labeled exactly "${row.label}" (${volumeName(source)})`);
    tr.addEventListener('click', () => {
      $('search-label').value = row.label;
      runFind(row.label, { only: true });
    });
    return tr;
  }));
  for (const th of $('label-results').querySelectorAll('th[data-key]')) {
    const on = th.dataset.key === labelView.sort.key;
    th.setAttribute('aria-sort', on ? (labelView.sort.dir < 0 ? 'descending' : 'ascending') : 'none');
  }
  const n = answer.labels.length;
  $('label-count').textContent = `${n.toLocaleString('en-US')} label${n === 1 ? '' : 's'} in ${volumeName(source)}`;
  helpOn($('label-count'), `${answer.n_structures.toLocaleString('en-US')} labeled structures; a blank label is left out`);
  $('label-read').textContent = labelsReadText(answer);
  helpOn($('label-read'), answer.note || '');
  $('label-csv').disabled = n === 0;
}

/** Every label as a .csv, with its volume. */
function downloadLabelsCsv() {
  if (!labelAnswer) return;
  const volume = volumeName(labelAnswer.source);
  const text = labelsCsv(sortLabels(labelAnswer.labels, labelView.sort), volume);
  const href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = `${volume.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'volume'}-labels.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

/**
 * Find asks Viking for labels: in a volume whose source has none (webKnossos), the box
 * says so and does not ask (2.118.0).
 */
function syncFind() {
  const has = volumeProvides(state.source, 'labels');
  const box = $('search-label');
  box.disabled = !has;
  // A term typed for another volume would hide the reason the box is off.
  if (!has) box.value = '';
  $('search-form').querySelector('button[type="submit"]').disabled = !has;
  box.placeholder = has ? 'Search by label…'
    : `${tracedSourceName(state.source) || 'This source'} has no labels`;
  helpOn(box, has
    ? 'Find structures by label, any label that contains the term, ignoring case. With nothing typed, '
      + 'Find lists every label in the volume. Empty the box, or press Esc in it, to close the results'
    : `${volumeName(state.source)}'s cells come from ${tracedSourceName(state.source) || 'another source'}, `
      + 'which gives them no labels to search');
}

/** Load the cells of a set of Find rows, skipping cells already loaded. */
async function addSearchResults(rows) {
  // The volume the search was made in, not the one selected now.
  const source = searchSource ?? state.source;
  const fresh = cellsToLoad(rows).filter((id) => !state.neurons.has(keyOf(source, id)));
  if (!fresh.length) {
    statusEl.textContent = 'Those cells are already loaded';
    statusEl.className = 'status';
    return;
  }
  await loadCells(fresh.map((id) => ({ source, id })));
  updateSearchActions();
}

// -- views -----------------------------------------------------------------
/** `cell`: the record a right-click asked this tab for, when it was not the tab itself that was clicked. */
function activateView(view, { cell = null } = {}) {
  state.view = view;
  persist();
  markTabs();
  for (const panel of document.querySelectorAll('.view')) {
    panel.classList.toggle('active', panel.id === `view-${view}`);
  }
  // The docked column is the 3D render's: away from it, it folds; back on it, as it was (2.196.0).
  // After the view is shown, so the readout's clearance measures the 3D view.
  sidePanels?.setAway(view !== 'render');
  if (view === 'stats' && analysesWanted()) renderAnalyses();
  if (view === 'compare') fillCompareCells();
  if (view === 'network') { fillNetworkSources(); network.fit(); }
  if (view === 'connectivity') connectivity.loadedChanged(cell?.source ?? null);
  if (view === 'strata' && strataSignature(strataRecords(cell)) !== strataFor) {
    drawStratification({ cell });
  }
  if (view === 'table' && tableSignature() !== tableFor) drawTable();
  if (view === 'advfind') advancedFind?.refresh();
  if (view === 'settings') settings?.show();
  else settings?.hide();
}

/**
 * Make `record` the focused cell and show a tab: what the right-click Analysis items do.
 * Each tab is brought to the cell that was clicked, not to the one it showed
 * last: the table's select, the Connectivity volume, and a Stratification chart
 * that has the cells loaded and visible now.
 */
function showViewFor(record, view) {
  selectNeuron(record.key);
  if (view === 'table') {
    // The table names its cell in its own select, which keeps the cell last
    // picked there.
    populateTableSelect();
    $('table-neuron').value = record.key;
  }
  activateView(view, { cell: record });
}

/** The tab row: the tab of the view shown lit. */
function markTabs() {
  for (const tab of document.querySelectorAll('.tab')) {
    const active = tab.dataset.view === state.view;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  }
  tabStrip?.fit();
}

// -- the technique pickers ----------------------------------------------------
// One list covering the method/pathway pairs anyone actually renders with,
// shared with every Render compare pane and `sbfsem-measure` (RENDER_PRESETS,
// from the schema), grouped by family (2.56.0).  The render options' picker shows
// it and sets the panel to it, for Apply (the toolbar's own picker, which applied a
// technique to the ticked cells at once, was taken out in 2.192.0 at the user's word).
// Method and Pathway themselves are the panel's, from Advanced up.
const TECHNIQUE_PICKERS = ['rp-technique'];

function fillTechniques() {
  for (const id of TECHNIQUE_PICKERS) {
    const select = $(id);
    const groups = techniqueGroups().map(([label, presets]) => {
      const group = document.createElement('optgroup');
      group.label = label;
      group.append(...presets.map((p) => new Option(p.label, p.id)));
      return group;
    });
    // A combination the list does not name (hand-tuned in the panel) still
    // needs somewhere to sit, or the box would misreport what is rendered.
    select.replaceChildren(...groups, new Option('Custom…', 'custom'));
  }
  gateTechniques();
  syncQuickTechnique();
}

/** A technique that needs MeshLab is offered only where the server has it. */
function gateTechniques() {
  compare?.refreshCaps();
  const meshlabOff = knownBuild !== null && knownBuild.meshlab === false;
  for (const id of TECHNIQUE_PICKERS) {
    const select = $(id);
    if (!select) continue;
    for (const option of select.options) {
      const preset = RENDER_PRESETS.find((p) => p.id === option.value);
      const off = !!preset?.requires && meshlabOff;
      option.disabled = off;
      option.title = off ? RENDER_REQUIRES[preset.requires] : '';
    }
  }
}

/** Point the pickers at whatever the panel currently says. */
function syncQuickTechnique() {
  const match = matchPreset({
    method: $('render-method').value,
    pathway: $('pathway').value,
    meshlab: $('meshlab-mode').value,
  });
  for (const id of TECHNIQUE_PICKERS) {
    const picker = $(id);
    if (!picker) continue;
    picker.value = match ? match.id : 'custom';
  }
  // The picker's hover movie (one piece of a cell under each technique) marks this one.
  const label = $('rp-technique')?.closest('.rp-technique');
  if (label) {
    label.dataset.helpValue = match ? match.id : '';
    label.dataset.helpTechnique = match ? match.id : '';
  }
}

/** The preset a picker's value names, or null (Custom…). */
const techniqueFor = (id) => RENDER_PRESETS.find((t) => t.id === id) ?? null;

/**
 * The render options' own picker: the panel set to the technique at its best,
 * for Apply.  The outline raster is fitted to the ticked cell here, where the
 * panel shows it before anything builds.
 */
function applyPanelTechnique() {
  const technique = techniqueFor($('rp-technique').value);
  if (!technique) { syncQuickTechnique(); return; }
  const defaults = presetOptions(technique);
  const seeded = curvePixelSeed(selectedRecords()[0], defaults);
  writeControls(seeded ? { ...defaults, pixel_size_um: seeded } : defaults);
  updateScopeNote();
  if (seeded) {
    showRenderNotice(`Outline detail set to ${seeded} µm`,
      ` instead of the ${defaults.pixel_size_um} µm default: a cell traced`
      + ` with outlines is rasterized at ${seeded} µm under ${technique.label},`
      + ' or it can run past the server\'s voxel limit.');
  }
  statusEl.textContent = `${technique.label} set in the render options — Apply builds it`;
  statusEl.className = 'status';
}

// -- Display & context in the page ------------------------------------------------
// Shown or hidden in the left column (sidepanels.js): over the cell list, one panel at a
// time, or docked beside it.  Its toolbar buttons (2.61.0) went in 2.192.0; the column's
// bar opens it.
function setDisplayOpen(open) {
  // In a window of its own (2.110.0): opening it brings the window to the front.
  if (panelWindows?.isOut('display')) {
    if (open) panelWindows.front('display');
    return;
  }
  const panel = $('panel-display');
  if (panel.hidden === !open) return;
  // Over the cell list, one at a time; docked beside it, both (sidepanels.js).
  if (open && !sidePanels?.docked) renderDock?.hide();
  panel.hidden = !open;
  if (open) {
    // Seed the typed fields from what is actually on screen.
    display.readCamera();
    display.readLimits();
  }
  sidePanels?.sync();
}

/**
 * Display & context and the render options in the left column (2.187.0, the user's design):
 * the bar at the foot of the cell list, a half's name opening its panel over the list (one
 * at a time, folded by a press off it), its ⧉ a window of its own, ⇥ docking both in a
 * column beside the list (see-through over the render at Compact).
 */
function initSidePanels() {
  const displayPanel = () => document.getElementById('panel-display');
  sidePanels = new SidePanels({
    tier: layoutTier.tier,
    root: $('side-panels'),
    slots: { display: $('sp-display'), render: $('sp-render') },
    divider: $('sp-divider'),
    bar: $('side-bar'),
    halves: { display: $('bar-display'), render: $('bar-render') },
    pops: { display: $('bar-pop-display'), render: $('bar-pop-render') },
    dockButton: $('side-dock'),
    layout: document.querySelector('.layout'),
    sidebar: $('sidebar'),
    content: document.querySelector('.layout > .content'),
    views: document.querySelector('.layout > .content > .views'),
    viewport: $('viewport'),
    keep: $('volume-panel'),
    scroller: $('sidebar-top'),
    head: { bar: $('sp-head'), label: $('sp-head-label'), button: $('sp-collapse') },
    outline: {
      svg: $('sp-outline'),
      paths: { display: $('sp-path-display'), render: $('sp-path-render') },
      gradients: { display: $('sp-grad-display'), render: $('sp-grad-render') },
    },
    panels: {
      display: {
        shown: () => !!displayPanel() && !displayPanel().hidden,
        out: () => !!panelWindows?.isOut('display'),
        open: () => setDisplayOpen(true),
        close: () => setDisplayOpen(false),
        pop: () => popDisplay(),
      },
      render: {
        shown: () => !!renderDock?.shown,
        out: () => !!renderDock?.popped,
        open: () => renderDock.dock(),
        close: () => renderDock.hide(),
        pop: () => renderDock.popOut(),
      },
    },
    // A half pressed on another tab, docked: back to the 3D render, where the column is.
    onAwayPress: () => activateView('render'),
  });
  sidePanels.setAway(state.view !== 'render');
  // Over the list they start folded, whatever a page before left open there; docked, both show.
  // The render options' window refused as the page loaded (`dockNote`) leaves them open over the
  // list instead, as before, kept as in their window for the next page.
  if (sidePanels.docked) sidePanels.setDocked(true);
  else if (!dockNote) sidePanels.collapse();
  sidePanels.sync();
}

// -- the 3D render's own panels in windows of their own (2.110.0) ----------------
// Display & context (its ⧉ on the left column's bar), the readout (its ⧉ at its end) and
// the marker table (⧉ on its line) move into windows as the drawers do (popout.js), and a
// reload of the page takes each back into its window.  The readout follows the pointer
// there, and the marker table lists the markers there; both keep the view's dark box.
// The readout's and the marker table's ⧉ go into the window with them, so the status
// line gives each a button while it is out.  Display & context's ⧉ stays on the bar,
// outlined while the panel is out, and brings the window to the front (sidepanels.js);
// the status line has no button for it.

/** Display & context in a window of its own, or its window brought to the front. */
function popDisplay(restoring = false) {
  if (panelWindows.front('display')) return true;
  const panel = $('panel-display');
  const wasOpen = !panel.hidden;
  return panelWindows.popOut({
    id: 'display', title: 'Display & context · 3D render', node: panel, restoring, listed: false,
    // Shown in its window; closed in the page's slot until it is there.
    onMount: () => { panel.hidden = false; },
    onChange: (out) => {
      panel.hidden = true;
      sidePanels?.sync();
      if (out) {
        display.readCamera();
        display.readLimits();
        return;
      }
      // Back as it was: open over the cell list if it was, the render options then put away;
      // docked, back in the column.
      if (wasOpen || sidePanels?.docked) setDisplayOpen(true);
    },
  });
}

/** The readout of the annotation nearest the pointer in a window of its own. */
function popReadout(restoring = false) {
  if (panelWindows.front('readout')) return true;
  return panelWindows.popOut({ id: 'readout', title: 'Readout · 3D render', node: $('pick-readout'), restoring });
}

/** The marker table in a window of its own; it says so there while nothing is selected. */
function popMarkers(restoring = false) {
  if (panelWindows.front('markers')) return true;
  const table = $('marker-table');
  return panelWindows.popOut({
    id: 'markers', title: 'Markers · 3D render', node: table, restoring,
    // In its window it stays shown with nothing selected, and says how to list a marker (app.css).
    onMount: () => { table.hidden = false; },
    onChange: (out) => { if (!out) renderMarkerTable().catch(() => {}); },
  });
}

function bindOverlayWindows() {
  $('pick-pop').addEventListener('click', (event) => {
    event.stopPropagation();
    popReadout();
  });
  // Out when this tab last reloaded: back into their windows.
  panelWindows.claim('display', popDisplay);
  panelWindows.claim('readout', popReadout);
  panelWindows.claim('markers', popMarkers);
  // An Analyses card waits in its window, saying so, until the cells are read and the
  // card is made again for the cell the tab describes (renderAnalyses, adoptPoppedCards).
  for (const name of panelWindows.waitingIds('an-')) panelWindows.claim(name, (restoring) => popCard(name, restoring));
}


/**
 * A Render compare pane's options into the 3D render panel's controls: the geometry
 * options only (Clip IPL stays as it is), and nothing is applied or rebuilt.
 */
function sendPaneToMain(options, name) {
  writeControls({ ...readControls(), ...options });
  updateMethodControls();
  updateScopeNote();
  setCompareStatus(`${name} is in the 3D render panel — press Apply there to use it.`);
}

const COMPARE_NO_CELL = 'Load a cell first, then press Compare.';
const COMPARE_DOUBLE_CLICK_MS = 700;

/** The compare tab's status line, with the red error look reset by every
 * message that is not one (the class used to stay on). */
/**
 * Render compare's settings, kept in this browser for each signed-in user (comparesettings.js,
 * 2.66.0): put back once the server says who is signed in, unless the view was changed
 * meanwhile, then kept a moment after every change and when the page closes.  Where the
 * server cannot say who it is, or the browser keeps nothing, they last as long as the page.
 */
// -- Render compare kept in the browser (2.98.0, comparekeep.js) ---------------------------
// Everything it holds, renders included, written to IndexedDB a few seconds after it changes and
// when the page is hidden or left; Restore puts it back without building anything.
const compareKeep = { keeper: new CompareKeeper(), armed: false, timer: null };

/** This tab's slot, and the last kept by any tab, which a new tab's Restore reads (not from a window
 *  opened for what someone sent). */
function compareKeepSlots() {
  return [`tab:${session.tabSlot()}`, ...(session.ownSlotItem() ? [] : ['last'])];
}

function keepCompareNow() {
  if (!compare || !compareKeep.keeper.available) return;
  // Before Restore or Discard is chosen, only a cell chosen in Render compare starts it again.
  if (!compareKeep.armed && !compare.record) return;
  compareKeep.armed = true;
  let held;
  try { held = compare.savedState(); } catch { return; }
  compareKeep.keeper.keep(held, compareKeepSlots()).catch((error) => {
    console.warn('Render compare not kept in the browser:', error);
  });
}

function keepCompareInBrowser() {
  if (!compareKeep.keeper.available) return;
  // The document is compared before anything is written: a pane untouched costs a walk of a few kilobytes.
  compareKeep.timer = setInterval(() => {
    if (document.visibilityState === 'visible') keepCompareNow();
  }, 3000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') keepCompareNow();
  });
  window.addEventListener('pagehide', keepCompareNow);
}

/** On Restore: Render compare as this tab, or the last tab, kept it, when its cell is among the cells
 *  restored.  Its renders come back as they were; past the limit kept, its panes come back unbuilt. */
async function restoreKeptCompare(saved) {
  let kept = null;
  try { kept = await compareKeep.keeper.load(compareKeepSlots()); } catch { kept = null; }
  compareKeep.armed = true;
  const cell = kept?.state?.cell;
  if (!cell || !saved.neurons.some((n) => n.source === cell.source && n.id === cell.id)) return;
  const opened = await openCompareState(kept.state, 'Render compare as you left it', kept.saved_at, { kept: true });
  if (opened && kept.light) {
    setCompareStatus(`${$('compare-status').textContent} Its renders were too large to keep in this browser `
      + '(over 300 MB): press Compare to build them again.');
  }
}

async function keepCompareSettings() {
  const view = compare;
  const untouched = JSON.stringify(view.settings());
  let user;
  try {
    ({ user } = await api.adminWhoami());
  } catch {
    return;
  }
  const store = browserStore('localStorage');
  if (!store) return;
  if (!view.record && JSON.stringify(view.settings()) === untouched) {
    const saved = readCompareSettings(store, user);
    if (saved && view.applySettings(saved)) {
      $('compare-panes').value = String(view.panes.length);
      $('compare-sync').checked = view.syncEnabled;
    }
  }
  // Refused (full, or a private window): kept as long as the page.
  view.onSettings = (settings) => writeCompareSettings(store, user, settings);
  window.addEventListener('pagehide', () => view.flushSettings());
}

/**
 * Render compare's Save… on the server (2.98.0): everything it holds, encoded as the file is
 * (comparefile.js), sent to the folder chosen in the Save window.  Errors are the window's.
 */
async function saveCompareToServer(folder, name) {
  const held = compare.savedState();
  const counts = savedCounts(held);
  const building = compare.running;
  setCompareStatus(`Saving ${countsText(counts)}…`);
  const bytes = await encodeCompareFile(compareDocument(held, { build: pageAssets(import.meta.url) }));
  setCompareStatus(`Sending ${sizeText(bytes.length)} to the server…`);
  let written;
  try {
    written = await api.storeWriteBytes(folder, name, bytes);
  } catch (error) {
    setCompareStatus(`Not saved: ${error?.detail || error?.message || error}`, 'error');
    throw error;
  }
  setCompareStatus(`Saved ${folder}/${written.name} on the server (${sizeText(written.bytes)}): ${countsText(counts)}`
    + `${building ? '; the layers still being built were saved with their settings, not their renders' : ''}.`);
}

/**
 * Render compare's Save… as a file on this computer (the Save window's Download a copy since
 * 2.98.0): everything it holds (CompareView.savedState) (comparefile.js).  Where the browser has a Save dialog (Chrome, Edge) it is asked first, while
 * the click still counts as one; elsewhere the file is downloaded under the name it suggests.
 */
async function saveCompare() {
  const held = compare.savedState();
  const counts = savedCounts(held);
  const name = compareFileName(held.cell, compare.panes.length, new Date(), volumeAbbrev);
  const building = compare.running;
  let result;
  try {
    result = await saveCompareFile({
      name,
      picker: typeof window.showSaveFilePicker === 'function' ? window.showSaveFilePicker.bind(window) : null,
      storage: browserStore('localStorage'),
      encode: () => {
        setCompareStatus(`Saving ${countsText(counts)}…`);
        return encodeCompareFile(compareDocument(held, { build: pageAssets(import.meta.url) }));
      },
      download: downloadCompareFile,
    });
  } catch (error) {
    setCompareStatus(`Not saved: ${error?.message || error}`, 'error');
    return;
  }
  if (!result.saved) {
    setCompareStatus('Not saved.');
    return;
  }
  const where = result.how === 'download' ? ' to your downloads' : '';
  let text = `Saved ${result.name}${where} (${sizeText(result.bytes.length)}): ${countsText(counts)}`
    + `${building ? '; the layers still being built were saved with their settings, not their renders' : ''}.`;
  if (result.refused) {
    text += ` The browser would not write where you picked: ${result.refused}. Save… downloads from now on in this browser.`;
  }
  setCompareStatus(text);
}

/** A file handed to the browser's downloads, as a click on `<a download>` would. */
function downloadCompareFile(blob, name) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}

/**
 * Render compare's Open…: a file Save… wrote, put back.  The cell is loaded first when it is not
 * (in its own volume), and the picker names it; then every pane, its renders and maps come back
 * (CompareView.openSaved) without anything being built.
 */
async function openCompareFile(file) {
  return openCompareBytes(await file.arrayBuffer(), file.name);
}

/** A saved Render compare's bytes put back (a file on this computer, the server's, or one someone sent);
 *  `label` names it in the status line.  Resolves true once the panes are back. */
async function openCompareBytes(buffer, label) {
  const file = { name: label };
  setCompareStatus(`Opening ${file.name}…`);
  let doc;
  try {
    doc = await decodeCompareFile(buffer);
  } catch (error) {
    setCompareStatus(`${file.name} could not be opened: ${error?.message || error}.`, 'error');
    return false;
  }
  return openCompareState(doc.state, label, doc.saved_at);
}

/** A saved Render compare's state put back (`CompareView.savedState`, from a file or kept in the
 *  browser): the cells it shows loaded first when they are not.  Resolves true once it is back.
 *  `kept`: the copy this browser kept, whose placements were this person's when it was kept and are
 *  kept apart (`sbfsem:volume-placement`): the page's own are drawn, never the copy's, which would
 *  undo a Reset or a move made while it was coming back (2.109.1). */
async function openCompareState(held, label, savedAt, { kept = false } = {}) {
  const file = { name: label };
  const doc = { saved_at: savedAt };
  const cell = held.cell;
  let record = null;
  if (cell) {
    const key = keyOf(cell.source, cell.id);
    if (!state.neurons.has(key)) {
      setCompareStatus(`Opening ${file.name}: loading c${cell.id} · ${volumeAbbrev(cell.source)}…`);
      await loadCells([{ source: cell.source, id: cell.id }]);
    }
    record = state.neurons.get(key) || null;
    if (!record) {
      setCompareStatus(`${file.name} could not be opened: c${cell.id} · ${volumeName(cell.source)} `
        + 'could not be loaded (see the status line under the cell list).', 'error');
      return false;
    }
    fillCompareCells();
    $('compare-cell').value = key;
  }
  // The other cells its layers show (2.89.0), each in its own volume, loaded when they are not.
  const others = otherCellsOf(held).filter((c) => !state.neurons.has(keyOf(c.source, c.id)));
  if (others.length) {
    setCompareStatus(`Opening ${file.name}: loading ${others.map((c) => `c${c.id} · ${volumeAbbrev(c.source)}`).join(', ')}…`);
    await loadCells(others);
  }
  let result;
  try {
    result = await compare.openSaved(held, record);
  } catch (error) {
    console.warn('open failed', error);
    setCompareStatus(`${file.name} could not be opened: ${error?.message || error}.`, 'error');
    return false;
  }
  // Each volume where the file placed it, kept as this person's from now on, where they may
  // place it (2.92.0).
  // One they may not place goes back, in the panes too, to where this person sees it; said
  // only where that is not the file's.
  const unplaced = [];
  for (const [source, placement] of Object.entries(result.placements ?? {})) {
    if (kept) { drawPlacement(source); continue; }
    if (setPlacementChoice(source, placement)) continue;
    drawPlacement(source);
    if (!samePlacement(placementOf(source).placement, placement)) unplaced.push(volumeAbbrev(source));
  }
  $('compare-panes').value = String(compare.panes.length);
  $('compare-sync').checked = compare.syncEnabled;
  const saved = new Date(doc.saved_at);
  const when = Number.isNaN(saved.getTime()) ? '' : `, saved ${saved.toLocaleString()}`;
  const what = cell ? `c${cell.id} · ${volumeAbbrev(cell.source)}, ` : '';
  let text = `Opened ${file.name}: ${what}${countsText(savedCounts(held))}${when}.`;
  let kind;
  if (cell && !result.current && savedCounts(held).surfaces) {
    text += ` c${cell.id}'s annotations, or the registration it is loaded under, changed since: the renders are `
      + 'shown as saved and marked out of date, and Compare builds them again.';
  }
  if (result.missing.length) {
    text += ` Not put back: ${result.missing.join('; ')}.`;
    kind = 'error';
  }
  if (unplaced.length) {
    text += ` Its placement of ${unplaced.join(', ')} is left out: ${PLACE_RIGHT_TEXT.charAt(0).toLowerCase()}`
      + `${PLACE_RIGHT_TEXT.slice(1)}.`;
  }
  setCompareStatus(text, kind);
  return true;
}

/** The cells a saved Render compare's layers show besides the compared one (2.89.0), each once. */
function otherCellsOf(held) {
  const out = [];
  for (const pane of held.panes ?? []) {
    for (const layer of pane?.layers ?? []) {
      const c = layer?.cell;
      if (c && c.source && Number.isInteger(c.id) && !out.some((o) => o.source === c.source && o.id === c.id)) {
        out.push({ source: c.source, id: c.id });
      }
    }
  }
  return out;
}

function setCompareStatus(message, kind) {
  const el = $('compare-status');
  el.textContent = message;
  el.className = kind === 'error' ? 'muted error' : 'muted';
}

/** The compare tab's cell picker: every loaded cell, keeping the choice. */
function fillCompareCells() {
  const select = $('compare-cell');
  const keep = select.value;
  // Named with the volume as well: IDs are numbered per volume (ground rule 11).
  const entries = [...state.neurons.values()].map(
    (r) => [`c${r.id} · ${volumeAbbrev(r.source)}`, r.key]);
  // Rebuilt only when the list changed: replacing the options under an open
  // dropdown closes it, and this runs on every selection event.
  if (!sameOptions(select.options, entries)) {
    select.replaceChildren(...entries.map(([label, key]) => new Option(label, key)));
    if ([...state.neurons.keys()].includes(keep)) select.value = keep;
    else if (state.selected && state.neurons.has(state.selected)) select.value = state.selected;
  }
  if (!state.neurons.size) setCompareStatus(COMPARE_NO_CELL);
  else if ($('compare-status').textContent === COMPARE_NO_CELL) setCompareStatus('');
  // The compared cell was unloaded or loaded again: what the panes show is
  // of the old one until the next Compare.
  compare?.markStale(select.value);
  // Each layer's Cell list follows the cells loaded.
  compare?.cellsChanged?.();
}

// -- the network tab ---------------------------------------------------------
// One network per volume. Cells in different volumes cannot be connected, and
// an ID names a different cell in each, so the build takes the loaded cells
// of the volume picked here and the request carries that volume (rule 11).

// Link types the user has unticked in the legend; kept across rebuilds.
const networkHidden = new Set();

/** The Volume select on the tab: every volume with a loaded cell. */
function fillNetworkSources() {
  const select = $('net-source');
  if (!select) return;
  const sources = [...new Set([...state.neurons.values()].map((r) => r.source))];
  const preferred = select.value || selectedRecord()?.source || state.source;
  setOptions(select, (sources.length ? sources : [preferred]).map((source) => [volumeName(source), source]));
  select.value = sources.includes(preferred) ? preferred : (sources[0] ?? preferred);
}

async function buildNetwork() {
  fillNetworkSources();
  const source = $('net-source').value;
  const records = [...state.neurons.values()].filter((r) => r.source === source);
  if (!records.length) {
    $('net-summary').textContent = `No cells loaded in ${volumeName(source)}.`;
    return;
  }
  try {
    const data = await api.network(source, records.map((r) => r.id));
    network.setElements(data.elements, source);
    renderNetworkLegend();
    drawNetwork();
  } catch (error) { fail(error); }
}

/**
 * The coupling graph on the Network tab (2.112.0, the Gap-junction coupling card's
 * Draw in Network): `source`'s loaded cells with every link type but the gap
 * junctions left out of the legend, which a person can tick back in.
 */
async function showCouplingNetwork(source) {
  activateView('network');
  fillNetworkSources();
  $('net-source').value = source;
  await buildNetwork();
  const types = network.types().map((t) => t.type);
  if (!types.length) return;
  networkHidden.clear();
  for (const type of types) if (type !== 'GapJunction') networkHidden.add(type);
  renderNetworkLegend();
  drawNetwork();
}

/** Redraw the kept answer with the current names, weight and hidden types. */
function drawNetwork() {
  if (!network.elements.length) return;
  const present = network.types().map((t) => t.type);
  const enabled = new Set(present.filter((t) => !networkHidden.has(t)));
  const counts = network.render({
    layout: $('net-layout').value,
    minWeight: Number($('net-minweight').value) || 1,
    labels: $('net-labels').value,
    enabledTypes: enabled,
  });
  $('net-summary').textContent =
    `${counts.nodes} neurons, ${counts.edges} connections (of ${counts.totalEdges}) in ${volumeName(network.source)}`;
}

/**
 * The legend: every link type in the answer with its color, its synapse
 * count and a checkbox. Undirected kinds are marked, because Viking's
 * source and target for them are arbitrary and they are drawn without an
 * arrowhead. The legend is what the colors mean; the checkboxes are how to
 * leave adherens junctions out of a synaptic network.
 */
function renderNetworkLegend() {
  const legend = $('net-legend');
  const types = network.types();
  legend.replaceChildren();
  legend.hidden = !types.length;
  if (!types.length) return;
  // Folded (2.90.0), its line counts the types and those left out; what they mean is its ⓘ.
  const summarize = () => {
    const left = types.filter((t) => networkHidden.has(t.type)).length;
    foldingPanels?.legend.summary(`${types.length} type${types.length === 1 ? '' : 's'}`
      + (left ? ` · ${left} left out` : ''));
  };
  summarize();
  for (const t of types) {
    const label = document.createElement('label');
    label.className = `check net-type${t.directed ? '' : ' undirected'}`;
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = !networkHidden.has(t.type);
    box.addEventListener('change', () => {
      if (box.checked) networkHidden.delete(t.type); else networkHidden.add(t.type);
      summarize();
      drawNetwork();
    });
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = t.directed
      ? t.color
      : `repeating-linear-gradient(90deg, ${t.color} 0 4px, transparent 4px 7px)`;
    const name = document.createElement('span');
    name.textContent = t.type;
    const count = document.createElement('span');
    count.className = 'muted';
    count.textContent = ` ${t.synapses}`;
    helpOn(count, `${t.synapses} synapse${t.synapses === 1 ? '' : 's'} of this type on ${t.edges} connection${t.edges === 1 ? '' : 's'}`);
    helpOn(label, t.directed
      ? `${t.type}: directed, drawn with an arrow from pre to post`
      : `${t.type}: undirected, drawn dashed without an arrow`);
    label.append(box, swatch, name, count);
    legend.append(label);
  }
}

let strataFor = null;   // strataSignature() of the cells the Stratification chart shows
let strataRun = 0;      // the latest drawStratification; an older one stands down

/** The cells the chart is for: those shown, and the one a right-click asked for even if it is hidden. */
function strataRecords(asked = null) {
  const records = visibleRecords();
  const extra = asked ? state.neurons.get(asked.key) : null;
  return extra && !records.includes(extra) ? [...records, extra] : records;
}

/** What the Stratification chart is drawn from: those cells and their data. */
function strataSignature(records) {
  return records.map((r) => `${r.key}@${dataKey(r)}`).join(',');
}

/**
 * Chart the stratification of every shown cell (and `cell`, when a right-click
 * named one).  The Stratification tab draws on opening when the cells or their
 * data are not the ones it was drawn for, the way the Analyses and Annotations
 * tabs do: it drew once and kept that chart, so a right-click Analysis >
 * Stratification on a cell loaded after it changed nothing.
 */
async function drawStratification({ cell = null } = {}) {
  const records = strataRecords(cell);
  const run = ++strataRun;
  strataFor = strataSignature(records);
  if (!records.length) return;
  const opts = {
    num_bins: Number($('strata-bins').value),
    include_soma: $('strata-soma').checked,
    omit_outliers: $('strata-outliers').checked,
    ipl_method: currentIplMethod(),
  };
  const series = [];
  const stats = [];
  let failed = false;
  for (const record of records) {
    try {
      const result = await api.stratification(record.source, record.id, opts);
      // Computed again while this one was on its way: that draw is the one to show.
      if (run !== strataRun) return;
      series.push({
        label: cellLabel(record),
        color: record.color,
        centers: result.centers,
        counts: result.counts,
        mode: result.mode,
      });
      stats.push({ record, result });
    } catch (error) {
      if (run !== strataRun) return;
      failed = true;
      fail(error);
    }
  }
  // Drawn again when this tab is next shown, rather than left looking complete.
  if (failed) strataFor = null;
  strataDrawn = { series, records: stats.map((s) => s.record), opts };
  strataMethodHelp = strataMethodWords(opts.ipl_method);
  drawStrataChart({ force: true });
  renderStrataStats(stats);
  showStrataMethod(records, opts.ipl_method, run);
}

/** Each volume's IPL thickness (GET /api/volumes/{source}/ipl-thickness), asked once per volume. */
const iplThickness = new Map();

/** The depth axis' hover help: how the chart's depths were measured, and each volume's IPL. */
let strataMethodHelp = '';

const strataMethodWords = (method) => 'Depth in the IPL: 0 % at the INL border, 100 % at the GCL border.\n\n'
  + `IPL depth measured ${iplMethodWords(method)} (Settings).`;

/**
 * On hovering the depth axis: how the chart's depths were measured (the Settings tab's
 * choice), and for each volume of the cells shown, how thick its IPL is along the
 * layers' normals and along Z, and where it is thinnest.  It was a panel under the
 * chart, How depth is measured, which took a line of a small screen.
 */
async function showStrataMethod(records, method, run) {
  const lines = [strataMethodWords(method)];
  const sources = [...new Set(records.map((r) => r.source))].filter((src) => volumeHasBoundary(src));
  for (const source of sources) askIplThickness(source).catch(() => {});
  for (const source of sources) {
    let t;
    try { t = await askIplThickness(source); } catch { continue; }
    if (run !== strataRun) return;
    lines.push(iplThicknessText(volumeLongName(source), t));
    // Kept for the next redraw, and put on the axis as it is drawn now.
    strataMethodHelp = lines.join('\n\n');
    const axis = $('strata-chart').querySelector('.strata-axis');
    if (axis) axis.dataset.help = strataMethodHelp;
  }
}

/** One volume's IPL thickness in a line: the normals' median and range, Z's excess, the thinnest place. */
function iplThicknessText(name, t) {
  const n = t.normal_um;
  if (n?.median == null) return `${name}: no column has a marker of each layer nearby.`;
  const excess = (t.column_over_normal.median - 1) * 100;
  const where = t.thinnest
    ? `; thinnest ${t.thinnest.thickness_um.toFixed(1)} µm at X ${t.thinnest.x_um.toFixed(0)}, `
      + `Y ${t.thinnest.y_um.toFixed(0)} µm` : '';
  return `${name} IPL: ${n.median.toFixed(1)} µm thick along the normals (median; `
    + `${n.p5.toFixed(1)} to ${n.p95.toFixed(1)} µm for 90 % of it${where}); `
    + `along Z it reads ${excess.toFixed(1)} % thicker at the median, up to `
    + `${((t.column_over_normal.max - 1) * 100).toFixed(0)} %.`;
}

// -- the Stratification chart's gridlines and its files ----------------------------------
// The tick step is the page's choice (kept in this browser, 20 % by default) and
// redraws the chart without asking the server again; the PDF and the workbook are
// made on the server from the cells and settings the chart was drawn with
// (sbfsem/export/stratification.py), so they show what is on screen.

const STRATA_TICKS_KEY = 'sbfsem:strata-ticks';
const STRATA_PDF_KEY = 'sbfsem:strata-pdf';
/** Annotation rows on one PDF page (stratification.annotation_rows_per_page, letter). */
const STRATA_ROWS_PER_PAGE = 56;
/** The most annotation rows the PDF writes (stratification.PDF_MAX_ANNOTATION_ROWS). */
const STRATA_PDF_MAX_ROWS = 20000;
/** What the chart was last drawn from: `{ series, records, opts }`. */
let strataDrawn = null;

/** The gridline step typed in the box, 1 to 100 %; the default for anything else. */
function strataTickPct() {
  const value = Number($('strata-ticks').value);
  return Number.isFinite(value) && value >= 1 && value <= 100 ? value : STRATA_TICK_PCT;
}

function storedJSON(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

function storeValue(key, value) {
  try { localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value)); }
  catch { /* not kept: this page still uses it */ }
}

/** The cells and settings the chart was drawn with, as the export routes take them. */
function strataExportBody() {
  const records = (strataDrawn?.records || []).filter((r) => state.neurons.has(r.key));
  if (!records.length) return null;
  return {
    cells: records.map((r) => ({
      source: r.source, id: r.id, copy_tag: r.summary?.copy_tag ?? null, label: cellLabel(r),
      color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : '#4c78a8',
    })),
    ...strataDrawn.opts,
    tick_pct: strataTickPct(),
  };
}

async function exportStrata(format, extra = {}) {
  const body = strataExportBody();
  if (!body) {
    statusEl.textContent = 'Compute the Stratification chart first';
    statusEl.className = 'status error';
    return false;
  }
  try {
    const { filename } = await api.stratificationExport(format, { ...body, ...extra });
    statusEl.textContent = `Saved ${filename}`;
    statusEl.className = 'status';
    return true;
  } catch (error) {
    fail(error);
    return false;
  }
}

function bindStrataExports() {
  const ticks = $('strata-ticks');
  const stored = Number(storedJSON(STRATA_TICKS_KEY));
  ticks.value = String(Number.isFinite(stored) && stored >= 1 && stored <= 100 ? stored : STRATA_TICK_PCT);
  ticks.addEventListener('change', () => {
    ticks.value = String(strataTickPct());
    storeValue(STRATA_TICKS_KEY, ticks.value);
    drawStrataChart({ force: true });
  });
  $('strata-xlsx').addEventListener('click', () => exportStrata('xlsx'));

  const dialog = $('strata-pdf-dialog');
  const stats = $('strata-pdf-stats');
  const every = $('strata-pdf-annotations');
  $('strata-pdf').addEventListener('click', () => {
    const body = strataExportBody();
    if (!body) {
      exportStrata('pdf');
      return;
    }
    const chosen = storedJSON(STRATA_PDF_KEY) || {};
    const records = strataDrawn.records.filter((r) => state.neurons.has(r.key));
    const rows = records.reduce((sum, r) => sum + (r.summary?.n_nodes || 0), 0);
    const pages = records.reduce(
      (sum, r) => sum + Math.max(1, Math.ceil((r.summary?.n_nodes || 0) / STRATA_ROWS_PER_PAGE)), 0);
    const tooMany = rows > STRATA_PDF_MAX_ROWS;
    stats.checked = chosen.statistics ?? true;
    every.checked = !tooMany && (chosen.annotations ?? false);
    every.disabled = tooMany;
    const blocks = Math.ceil(records.length / 5);
    $('strata-pdf-stats-pages').textContent = blocks > 1 ? `(about ${1 + blocks} pages)` : '(1 or 2 pages)';
    $('strata-pdf-annotation-pages').textContent = tooMany
      ? `(${rows.toLocaleString('en-US')} annotations, more than a PDF takes: Data .xlsx has them all)`
      : `(about ${pages.toLocaleString('en-US')} page${pages === 1 ? '' : 's'})`;
    $('strata-pdf-error').hidden = true;
    dialog.showModal();
  });
  $('strata-pdf-create').addEventListener('click', async () => {
    const choice = { statistics: stats.checked, annotations: every.checked };
    storeValue(STRATA_PDF_KEY, choice);
    const button = $('strata-pdf-create');
    button.disabled = true;
    try {
      if (await exportStrata('pdf', choice)) dialog.close('done');
      else {
        $('strata-pdf-error').textContent = statusEl.textContent;
        $('strata-pdf-error').hidden = false;
      }
    } finally {
      button.disabled = false;
    }
  });
}

/** A count prints as a whole number: `fmt` gives a count the precision of a measurement ("2202.0", "0.000"). */
function fmtCount(value) {
  return Number.isFinite(value) ? Math.round(value).toLocaleString('en-US') : fmt(value);
}

/**
 * The statistics under the chart: a row per cell (2.85.0).  They were a card per
 * statistic per cell, 7 for each cell, which took up to 542 px and left the chart
 * none (1190 x 620, the user's screenshot of 2026-12-15).
 */
function renderStrataStats(entries) {
  $('strata-stats-rows').replaceChildren(...entries.map(({ record, result }) => {
    const row = document.createElement('tr');
    const name = document.createElement('td');
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = record.color;
    name.append(swatch, cellLabel(record));
    name.title = `${volumeLongName(record.source)} c${record.id}`;
    row.append(name);
    for (const [key, value, format] of [
      ['n', result.stats.n, fmtCount],
      ['median', result.stats.median, fmt],
      ['mean', result.stats.mean, fmt],
      ['SEM', result.stats.sem, fmt],
      ['mode', result.mode, fmt],
      ['outliers', result.n_omitted_outlier, fmtCount],
      ['outside surfaces', result.n_omitted_nan, fmtCount],
    ]) {
      const cell = document.createElement('td');
      cell.dataset.stat = key;
      cell.textContent = format(value);
      row.append(cell);
    }
    return row;
  }));
  const modes = entries.map(({ record, result }) => [cellLabel(record), result.mode]);
  // A line too long for the window ends in …: the hover has them all, a cell a line.
  const line = strataPanels?.stats.head.querySelector('.drawer-summary');
  if (line) {
    line.dataset.help = ['Mode of each cell: the IPL depth at the center of its fullest bin '
      + '(0 is the INL border, 1 the GCL border).', '',
    ...modes.map(([label, mode]) => `${label}  ${fmt(mode)}`)].join('\n');
  }
  strataPanels?.stats.summary(modeLine(modes, fmt));
}

/** The Stratification tab's folding panel (drawer.js): the statistics. */
let strataPanels = null;
let strataChartSize = '';   // "width x height" the chart was last drawn at

function bindStrataPanels() {
  const panel = (name) => poppable(new Drawer(document.querySelector(`[data-drawer="${name}"]`)));
  strataPanels = { stats: panel('strata-stats') };
  strataPanels.stats.summary(modeLine([]));
  // The chart follows its box: the window, the cell list's width, a panel opened or folded.
  let queued = false;
  new ResizeObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; drawStrataChart(); });
  }).observe(document.querySelector('#view-strata .chart-wrap'));
}

/**
 * The chart at the size of its box, from the last answer (2.85.0).  It kept a
 * 720 : 340 shape at the full width before: taller than the room on a wide window,
 * so it scrolled even at 2560 x 1300.  Nothing while the tab is hidden (no box);
 * the observer draws it when the tab is shown.  `force`: draw even at the same size
 * (new data, new ticks).
 */
function drawStrataChart({ force = false } = {}) {
  if (!strataDrawn) return;
  const box = $('strata-chart');
  const width = Math.floor(box.clientWidth);
  const height = Math.floor(box.clientHeight);
  if (width < 80 || height < 60) return;
  const size = `${width}x${height}`;
  if (!force && size === strataChartSize) return;
  strataChartSize = size;
  stratificationChart(box, strataDrawn.series, {
    tickPct: strataTickPct(), width, height, depthHelp: strataMethodHelp,
  });
}

/**
 * The Connectivity query as a panel that folds to one line (2.85.0, drawer.js): the
 * volume, the direction, the path length, the anchors and the last answer.  It folds
 * once a query has answered, giving its two or three rows to the matrix.
 */
function bindConnectivityQueryPanel() {
  const drawer = poppable(new Drawer(document.querySelector('[data-drawer="cx-query"]')));
  const chosen = (id) => $(id).selectedOptions[0]?.textContent.trim() ?? '';
  const update = () => drawer.summary(querySummary({
    volume: chosen('cx-source'),
    direction: $('cx-direction').value,
    hops: Number($('cx-hops').value),
    shorter: $('cx-shorter').checked,
    anchors: $('cx-anchor-note').textContent.trim() || chosen('cx-anchor-mode'),
    status: $('cx-status').textContent.trim(),
  }));
  $('cx-form').addEventListener('change', update);
  const watch = new MutationObserver(update);
  for (const id of ['cx-status', 'cx-anchor-note', 'cx-source']) {
    watch.observe($(id), { childList: true, characterData: true, subtree: true });
  }
  connectivity.onRan = () => drawer.set(false);
  update();
}

/**
 * Give a select these `[label, value]` options, rebuilding only when they are not
 * the ones it has: replacing the options under an open dropdown closes it, and
 * the pickers on the other tabs are refilled on every selection event.
 */
function setOptions(select, entries) {
  if (sameOptions(select.options, entries)) return;
  select.replaceChildren(...entries.map(([label, value]) => new Option(label, value)));
}

function populateTableSelect() {
  const select = $('table-neuron');
  const previous = select.value;
  // Named with the volume as well: IDs are numbered per volume (ground rule 11).
  setOptions(select, [...state.neurons.values()].map(
    (r) => [`c${r.id} · ${volumeAbbrev(r.source)} ${r.summary.label || ''}`.trim(), r.key]));
  if ([...state.neurons.keys()].includes(previous)) select.value = previous;
  else if (state.selected) select.value = state.selected;
}

async function drawTable() {
  const run = ++tableRun;
  const key = $('table-neuron').value || state.selected;
  const record = key ? state.neurons.get(key) : null;
  const table = $('node-table');
  tableFor = tableSignature();
  if (!record) {
    table.tHead.replaceChildren();
    table.tBodies[0].replaceChildren();
    $('table-count').textContent = '';
    return;
  }
  try {
    const nodes = await api.nodes(record.source, record.id, $('table-cellonly').checked);
    // Another cell, or the same one drawn at other positions, was asked for
    // while these were on their way: that draw is the one to show.
    if (run !== tableRun) return;
    // x, y and z are where the cell is drawn (the current transforms and the section
    // correction applied, when the cell has them on).  When either moved an
    // annotation, the position Viking stored for it and the distance between the two
    // are beside it: the table of a corrected cell shows both ends of the move.
    const moved = nodes.some((n) => n.shift_um || n.live_shift_um);
    const columns = ['id', 'parent_id', 'z_section', 'x', 'y', 'z', 'radius_um',
      'off_edge', 'terminal', 'unique', ...(moved ? ['x_stored', 'y_stored', 'moved_um'] : [])];
    const headings = row('th', columns.map(headerLabel));
    columns.forEach((key, k) => explain(headings.cells[k], NODE_COLUMN_HELP[key]));
    table.tHead.replaceChildren(headings);
    table.tBodies[0].replaceChildren(...nodes.map((n) => {
      const [sx, sy] = stagePositions(n).stored;
      const tr = row('td', [
        n.id, n.parent_id, n.z_section,
        n.xyz_um[0].toFixed(3), n.xyz_um[1].toFixed(3), n.xyz_um[2].toFixed(3),
        n.radius_um.toFixed(4), n.off_edge ? '✓' : '', n.terminal ? '✓' : '', n.unique ? '✓' : '',
        ...(moved ? [sx.toFixed(3), sy.toFixed(3),
          Math.hypot(n.xyz_um[0] - sx, n.xyz_um[1] - sy).toFixed(4)] : []),
      ]);
      // Carried on the row so the context menu needs no second lookup.
      tr.dataset.xyz = n.xyz_um.join(',');
      tr.dataset.annotationId = n.id;
      tr.dataset.neuronKey = record.key;
      tr.dataset.radius = n.radius_um;
      return tr;
    }));
    $('table-count').textContent = `${nodes.length} annotations`;
    filterTable();
  } catch (error) {
    // Drawn again when this tab is next shown, rather than left looking current.
    if (run === tableRun) tableFor = null;
    fail(error);
  }
}

function filterTable() {
  const needle = $('table-filter').value.trim();
  let shown = 0;
  for (const tr of $('node-table').tBodies[0].rows) {
    const match = !needle || tr.cells[0].textContent.includes(needle);
    tr.hidden = !match;
    if (match) shown += 1;
  }
  if (needle) $('table-count').textContent = `${shown} matching annotations`;
}

/** What each heading of the Annotations table says on hover. */
const NODE_COLUMN_HELP = {
  id: 'The annotation\'s Location ID in Viking.',
  parent_id: 'The Structure ID it belongs to: the cell itself, or one of its synapses or other child structures.',
  z_section: 'The section it was drawn on, by number.',
  x: 'Its center in X, in µm, where the 3D render draws it.',
  y: 'Its center in Y, in µm, where the 3D render draws it.',
  z: 'Its depth in µm: the section number times the thickness of a section.',
  radius_um: 'Its radius in µm, as Viking stores it. A traced outline has one too.',
  off_edge: 'Ticked when tagged Off Edge in Viking: the process leaves the volume here.',
  terminal: 'Ticked when tagged Terminal in Viking: the process really ends here.',
  unique: 'Ticked on the one annotation that stands for a synapse when synapses are counted or placed, the one nearest '
    + 'its middle section. The cell\'s own annotations never have it.',
  x_stored: 'Its center in X as Viking\'s database stores it, in µm, before the volume\'s current registration and '
    + 'section correction.',
  y_stored: 'Its center in Y as Viking\'s database stores it, in µm, before the volume\'s current registration and '
    + 'section correction.',
  moved_um: 'How far, in µm, it is drawn from where Viking\'s database stores it.',
};

const headerLabel = (key) => key.replace(/_/g, ' ');

function row(cell, values) {
  const tr = document.createElement('tr');
  for (const value of values) {
    const td = document.createElement(cell);
    td.textContent = value;
    tr.append(td);
  }
  return tr;
}

async function renderAnalyses() {
  // A render for the cell before this one may still be waiting on the server
  // when the next starts; it stands down at its next step instead of
  // appending its cards under the new cell's.
  const run = ++analysesRun;
  const superseded = () => run !== analysesRun;
  const container = $('analysis-cards');
  const record = selectedRecord();
  analysesFor = analysesSignature();
  // The tab hidden, made for its cards in windows (2.110.0): only those are filled.
  const partial = state.view !== 'stats';
  analysesPartial = partial;
  const wanted = (node) => !partial || !!panelWindows?.isOut(node.dataset.card);
  stopFollowing?.();
  container.replaceChildren();
  analysisCards.clear();
  drawAnalysesHead(record);
  if (!record) {
    container.innerHTML = '<p class="empty">Load a neuron to run analyses.</p>';
    adoptPoppedCards();
    return;
  }

  // Every card is made at once, under its group's heading (2.108.0, analysesindex.js),
  // so the index can open and go to one still waiting its turn.  They fill one after
  // another, as before; until its turn a card says it waits for the ones above.
  const where = `c${record.id} (${volumeName(record.source)})`;
  const headings = groupHeadings({
    focused: { id: record.id, volume: volumeName(record.source) },
    count: state.neurons.size,
    sameVolume: [...state.neurons.values()].filter((r) => r.source === record.source).length,
  });
  const wide = (node) => { node.classList.add('wide'); return node; };
  const queued = (node) => { node.classList.add('queued'); return node; };
  const start = (node) => node.classList.remove('queued');
  const morphology = queued(card(`Morphology — c${record.id}`, { name: 'an-morphology' }));
  const diameter = queued(card(`Dendrite diameter — c${record.id}`, { name: 'an-diameter' }));
  const branchCard = queued(wide(card(`Branches and field shape — ${where}`,
    { name: 'an-branches', open: 'spacious' })));
  const links = queued(wide(card(`Linked neurons — ${where}`, { name: 'an-links', open: 'spacious' })));
  const distances = queued(wide(card(`Synapse distance — ${where}`, { name: 'an-distance', open: 'spacious' })));
  const densityCard = queued(wide(card(`Synapse density and direction — ${where}`,
    { name: 'an-density', open: 'spacious' })));
  const composition = queued(wide(card(`Input composition — ${where}`,
    { name: 'an-composition', open: 'spacious' })));
  const reciprocal = queued(wide(card(`Reciprocal synapses — ${where}`,
    { name: 'an-reciprocal', open: 'spacious' })));
  // How the tips end and what the synapses attach to, and the synapses to check
  // (2.136.0; the analysis plan's D4 and D2).
  const completenessCard = queued(wide(card(`Completeness — ${where}`, { name: 'an-completeness' })));
  const synapseCheckCard = queued(wide(card(`Synapse check — ${where}`, { name: 'an-synapsecheck' })));
  // Every loaded cell side by side, whatever volume it came from: the table
  // for "dendritic length per cell, compared across volumes".
  const all = state.neurons.size > 1
    ? queued(wide(card(`Loaded cells — ${state.neurons.size}`, { name: 'an-loaded' }))) : null;
  const network = queued(wide(card(`Network of the loaded cells — ${volumeName(record.source)}`,
    { name: 'an-network', open: 'spacious' })));
  const byType = queued(wide(card(`Connectivity by type — ${volumeName(record.source)}`,
    { name: 'an-types', open: 'spacious' })));
  const couplingCard = queued(wide(card(`Gap-junction coupling — ${volumeName(record.source)}`,
    { name: 'an-coupling', open: 'spacious' })));
  const motifsCard = queued(wide(card(`Motifs — ${volumeName(record.source)}`,
    { name: 'an-motifs', open: 'spacious' })));
  const mosaicCard = queued(wide(card(`Mosaic — ${volumeName(record.source)}`,
    { name: 'an-mosaic', open: 'spacious' })));
  container.append(
    groupHeading(headings.cell, 'cell'), summaryCard(record), exportCard(record), morphology, diameter,
    branchCard, links, distances, densityCard, composition, reciprocal, completenessCard, synapseCheckCard,
    groupHeading(headings.loaded, 'loaded'), ...(all ? [all] : []), network, byType, couplingCard, motifsCard,
    mosaicCard,
  );
  adoptPoppedCards();

  try {
    await fillAnalyses();
  } catch (error) {
    // The cards below the one that failed are never filled: say so, not that they wait.
    if (!superseded()) for (const node of container.querySelectorAll('.card.queued')) node.classList.replace('queued', 'stalled');
    throw error;
  }

  async function fillAnalyses() {
    const fillMorphology = async () => {
      const m = await cellMetrics(record);
      if (superseded()) return;
      morphology.replaceChildren(morphology.firstElementChild);
      morphology.append(kvTable(METRIC_ROWS.map(({ label, help, cell }) => [label, cell(m), help])));
      if (m.axon?.length) {
        const note = document.createElement('p');
        note.className = 'muted';
        note.textContent = `The axon (from Location ${m.axon.join(', ')} on, set on the Branches card) `
          + 'is left out of the field, the soma\'s processes and the branching.';
        morphology.append(note);
      }
      morphology.append(howComputed());
    };
    if (wanted(morphology)) {
      start(morphology);
      try { await fillMorphology(); } catch (error) { if (!superseded()) fail(error); }
    }
    if (superseded()) return;

    if (all && wanted(all)) {
      start(all);
      fillLoadedCellsCard(all).catch((error) => { if (!superseded()) fail(error); });
    }

    if (wanted(diameter)) {
      start(diameter);
      try {
        const result = await api.dendriteDiameter(record.source, record.id);
        if (superseded()) return;
        const holder = document.createElement('div');
        diameter.append(holder);
        barChart(holder, result.rows, {
          xKey: 'distance', yKey: 'mean', binWidth: result.bin_width_um,
          xLabel: 'Distance from soma (µm)', yLabel: 'Mean diameter (µm)', color: record.color,
          xHelp: `Straight distance in 3-D from the soma to each annotation, in steps of ${result.bin_width_um} µm.`,
          yHelp: 'The mean diameter of the annotations at that distance. Those wider than 80 % of the cell\'s widest are '
            + 'left out as soma.',
        });
      } catch (error) { if (!superseded()) fail(error); }
    }
    if (superseded()) return;

    // Segments between branch points, their orders, Sholl, the soma and its
    // primary dendrites, and the shape of the dendritic and synapse fields, with
    // the axon left out where a person says it starts (2.95.0; the analysis
    // plan's A3, A7 and A8).
    // The Synapse density card (below) is filled again when the axon changes here.
    const densityOptions = {
      api, volumeName, iplMethod: currentIplMethod,
      // Directions from the partners' somas need the partners loaded.
      loadPartners: (ids) => loadCells(ids.map((id) => ({ source: record.source, id }))),
    };
    if (wanted(branchCard)) {
      start(branchCard);
      await fillBranchesCard(branchCard, record, {
        api, volumeName,
        chosenLocation: () => {
          const chosen = renderer.selection;
          return chosen?.kind === 'annotation' && chosen.key === record.key ? chosen.locationId : null;
        },
        // The Morphology card's field and branching, and the density card, leave the same axon out.
        onAxonChange: () => {
          metricsCache.delete(record.key);
          fillMorphology().catch((error) => { if (!superseded()) fail(error); });
          if (densityCard.isConnected && !densityCard.classList.contains('queued')) {
            fillDensityCard(densityCard, record, densityOptions)
              .catch((error) => { if (!superseded()) fail(error); });
          }
        },
      });
    }
    if (superseded()) return;

    // getAllLinkedNeurons: every synapse, its partner, its position — the
    // table the lab exports from MATLAB, with the volume named in the file.
    if (wanted(links)) {
      start(links);
      await fillLinkedNeuronsCard(links, record, {
        api, pick: pickStructure, volumeName, iplMethod: currentIplMethod(),
        vikingOf: ([x, y, z]) => vikingFromUm({ x, y, z }, pickScale(record)),
        // ↻ Viking is the row's Update first: the synapses as Viking has them now.
        updateCell: async () => {
          await refetchCell(record);
          return state.neurons.get(record.key) ?? record;
        },
      });
    }
    if (superseded()) return;

    // How far each synapse is from the soma, the first branch point or a chosen
    // annotation, by synapse type and partner (2026-12-10, a paper revision).
    if (wanted(distances)) {
      start(distances);
      await fillSynapseDistanceCard(distances, record, {
        api, volumeName, iplMethod: currentIplMethod,
        // The annotation chosen in the 3D view (the red marker), if it is on this cell.
        chosenLocation: () => {
          const chosen = renderer.selection;
          return chosen?.kind === 'annotation' && chosen.key === record.key ? chosen.locationId : null;
        },
      });
    }
    if (superseded()) return;

    // Synapses per µm of dendrite, by group, path distance and IPL depth, the
    // top-down maps, and each synapse's direction from a soma with the Rayleigh
    // test (2.97.0; the analysis plan's A2 and A6).
    if (wanted(densityCard)) {
      start(densityCard);
      await fillDensityCard(densityCard, record, densityOptions);
    }
    if (superseded()) return;

    // What the cell's inputs and outputs connect to, in counts and shares, by
    // partner class, label, cell, type or IPL stratum (2.91.0, the literature
    // review's most reported number), with every loaded cell side by side.
    const loadedCells = () => [...state.neurons.values()]
      .map((r) => ({ source: r.source, id: r.id, label: r.label || '' }));
    if (wanted(composition)) {
      start(composition);
      await fillCompositionCard(composition, record, {
        api, volumeName, pick: pickStructure, loadedCells, iplMethod: currentIplMethod,
      });
    }
    if (superseded()) return;

    // The library's reciprocal synapses (MATLAB's ReciprocalSynapses) and the
    // Network tab's network in numbers, with MATLAB's Pajek file (2.91.0).
    if (wanted(reciprocal)) {
      start(reciprocal);
      await fillReciprocalCard(reciprocal, record, { api, volumeName, pick: pickStructure });
    }
    if (superseded()) return;
    const selectHere = (row) => showRowAnnotation(record, row);
    if (wanted(completenessCard)) {
      start(completenessCard);
      try {
        await fillCompletenessCard(completenessCard, record, { api, volumeName, select: selectHere });
      } catch (error) { if (!superseded()) fail(error); }
    }
    if (superseded()) return;
    if (wanted(synapseCheckCard)) {
      start(synapseCheckCard);
      try {
        await fillSynapseCheckCard(synapseCheckCard, record, { api, volumeName, select: selectHere });
      } catch (error) { if (!superseded()) fail(error); }
    }
    if (superseded()) return;
    if (wanted(network)) {
      start(network);
      await fillNetworkNumbersCard(network, record, { api, volumeName, loadedCells, pick: pickStructure });
    }
    if (superseded()) return;

    // Type x type connectivity, convergence and divergence, and the partners the
    // loaded cells share (2.107.0; the analysis plan's B1 to B3).
    if (wanted(byType)) {
      start(byType);
      await fillTypeConnectivityCard(byType, record, { api, volumeName, loadedCells, pick: pickStructure });
    }
    if (superseded()) return;

    // Gap-junction coupling among the loaded cells, by type, and the coupled
    // clusters (2.112.0; the analysis plan's B6).
    if (wanted(couplingCard)) {
      start(couplingCard);
      await fillCouplingCard(couplingCard, record, {
        api, volumeName, loadedCells, pick: pickStructure, showNetwork: showCouplingNetwork,
      });
    }
    if (superseded()) return;

    // Motifs among the loaded cells against random networks, feed-forward triads,
    // reciprocal pairs and each output synapse's partners (2.115.0; the plan's B4).
    if (wanted(motifsCard)) {
      start(motifsCard);
      await fillMotifsCard(motifsCard, record, { api, volumeName, loadedCells, pick: pickStructure });
    }
    if (superseded()) return;

    // How one type tiles the retina: density, nearest neighbors and regularity against
    // random points, Voronoi domains, the edge-corrected profile and coverage (2.128.0;
    // the plan's C1).
    if (wanted(mosaicCard)) {
      start(mosaicCard);
      await fillMosaicCard(mosaicCard, record, { api, volumeName, loadedCells, pick: pickStructure });
    }
  }
}

/**
 * Advanced Find's Send to Mosaic (2.190.0): the cells become the Mosaic card's for their volume, and
 * the Analyses tab opens on that card for a cell of the volume: the focused cell when it is of that
 * volume, else another loaded one, else the first cell sent, loaded now.
 */
async function sendCellsToMosaic(source, ids, note) {
  sendToMosaic(globalThis.localStorage ?? null, source, ids, note);
  const of = (r) => r && r.source === source;
  let record = of(selectedRecord()) ? selectedRecord() : [...state.neurons.values()].find(of);
  if (!record) {
    activateView('render');
    await loadCells([{ source, id: Number(ids[0]) }]);
    record = state.neurons.get(keyOf(source, Number(ids[0])));
    if (!record) return;
  }
  selectNeuron(record.key);
  activateView('stats');
  // The card is made again with the cells sent, and the tab brought to it.
  renderAnalyses();
  goToAnalysis('an-mosaic');
}

/**
 * Bring `target` to the top of the cards, and keep it there while the cards above it
 * fill and grow, until the person scrolls, touches or clicks the cards, or 30 seconds
 * pass (2.108.0).  Without it the last card, asked for while the ones above were still
 * filling, was pushed back out of view by them.
 */
function followCard(target) {
  stopFollowing?.();
  const scroller = $('analysis-cards');
  const align = () => { if (target.isConnected) target.scrollIntoView({ block: 'start' }); };
  const observer = new ResizeObserver(align);
  for (const node of scroller.children) observer.observe(node);
  const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    for (const type of inputs) scroller.removeEventListener(type, stop);
    if (stopFollowing === stop) stopFollowing = null;
  };
  for (const type of inputs) scroller.addEventListener(type, stop, { passive: true });
  const timer = setTimeout(stop, 30_000);
  stopFollowing = stop;
  align();
}

/** A heading over one of the Analyses tab's two groups of cards (2.108.0). */
function groupHeading({ title, note, help }, group) {
  const box = document.createElement('div');
  box.className = 'cards-group';
  box.dataset.group = group;
  const h = document.createElement('h2');
  // The words alone, not the heading's whole width, answer the pointer.
  const words = document.createElement('span');
  words.textContent = title;
  if (help) explain(words, help);
  h.append(words);
  box.append(h);
  if (note) {
    const p = document.createElement('p');
    p.className = 'muted';
    p.textContent = note;
    box.append(p);
  }
  return box;
}

/** The Analyses tab's Cell box and index (2.108.0), for the cells loaded now. */
function drawAnalysesHead(record) {
  fillAnalysesHead({ select: $('analyses-cell'), nav: $('analyses-index') }, {
    // A record's label is its summary's (what the summary card and the list show).
    records: [...state.neurons.values()].map((r) => ({
      key: r.key, id: r.id, source: r.source, label: r.label || r.summary?.label || '',
    })),
    key: record?.key ?? null,
    volumeName,
    onPick: (key) => { if (state.neurons.has(key)) selectNeuron(key); },
    onGo: goToAnalysis,
  });
}

/**
 * An index button (2.108.0): open card `name` and bring it into view, even while it
 * waits for the cards above.  Compare groups opens its drawer in Loaded cells too, or
 * has it opened once the card has made it.
 */
function goToAnalysis(name) {
  const entry = ANALYSES.find((a) => a.name === name);
  // A card in a window of its own (2.110.0): its window comes to the front.
  if (entry && panelWindows?.front(entry.within ?? name)) return;
  const host = entry && analysisCards.get(entry.within ?? name);
  if (!host) return;
  host.fold.set(true);
  let target = host.node;
  if (name === 'an-compare') {
    const drawer = host.node.querySelector('details.compare-groups');
    if (drawer) {
      drawer.open = true;
      target = drawer;
    } else {
      openCompareWhenMade = true;
    }
  }
  followCard(target);
  host.node.classList.remove('arrived');
  void host.node.offsetWidth;   // restart the outline's fade on a second press
  host.node.classList.add('arrived');
  clearTimeout(host.arrivedTimer);
  host.arrivedTimer = setTimeout(() => host.node.classList.remove('arrived'), 1600);
}

// -- morphometrics ---------------------------------------------------------
// Every number on the Morphology card, with the definition it is computed by
// (asked for on 2026-09-17: "I get a little nervous not knowing how numbers
// are calculated"). The same list feeds the tooltips, the details block and
// the loaded-cells table, so the three cannot drift apart.

const um = (v) => `${fmt(v)} µm`;
const AXON_OUT = ' Where you set the axon\'s start on the Branches card, the axon is left out.';
const METRIC_ROWS = [
  { key: 'field_area_um2', label: 'Dendritic field area', csv: 'field_area_um2',
    cell: (m) => `${fmt(m.field_area_um2)} µm²`,
    help: `Area of the convex hull around every cell-body annotation, projected onto the section (XY) plane. Synapse annotations are not part of it.${AXON_OUT}` },
  { key: 'equivalent_diameter_um', label: 'Equivalent diameter', csv: 'equivalent_diameter_um',
    cell: (m) => um(m.equivalent_diameter_um),
    help: 'Diameter of the circle with the same area as the dendritic field hull: 2·√(area/π).' },
  { key: 'perimeter_um', label: 'Field perimeter', csv: 'field_perimeter_um',
    cell: (m) => um(m.perimeter_um),
    help: 'Perimeter of that convex hull.' },
  { key: 'field_elongation', label: 'Field elongation', csv: 'field_elongation',
    cell: (m) => fmt(m.field_elongation),
    help: 'The ellipse with the dendritic field hull\'s area moments: its major diameter over its minor (1 is round). The Branches card gives both diameters.' },
  { key: 'surface_area_um2', label: 'Surface area', csv: 'surface_area_um2',
    cell: (m) => `${fmt(m.surface_area_um2)} µm²`,
    help: 'Each cell-body annotation contributes the side of a disc of its radius, one section thick (2·π·r·Δz), summed. The MATLAB surfaceArea figure; it is not the area of the rendered mesh.' },
  { key: 'total_length_um', label: 'Total cable length', csv: 'total_length_um',
    cell: (m) => um(m.total_length_um),
    help: 'Length of the traced centerline: the straight-line distance between every pair of linked cell-body annotations, summed in 3-D. This is the skeleton the SWC export writes; nothing is smoothed or resampled.' },
  { key: 'rim_corrected_length_um', label: 'Cable length from the rims', csv: 'rim_corrected_length_um',
    cell: (m) => `${um(m.rim_corrected_length_um)} (−${um(m.spoke_length_um)})`,
    help: 'Total cable length minus the spokes. A thin process is linked to the CENTER of the wide profile it leaves, so its first link runs inside that profile; this counts only the part of each such link outside the profile — clipped exactly against its traced outline, or its radius for a circle. A link is a spoke when one end is at least 3× as wide as the other. Reported beside the uncorrected length, never instead of it; with stored radii as the rims (all an SWC allows) the correction is smaller, and the Skeleton check shows both.' },
  { key: 'dendritic_length_um', label: 'Dendritic length', csv: 'dendritic_length_um',
    cell: (m) => um(m.dendritic_length_um),
    help: 'Total cable length minus the links that run between two soma annotations. A soma annotation is one whose radius is at least 80% of the cell\'s largest, the rule the SWC export and the diameter profile use.' },
  { key: 'dendritic_length_xy_um', label: 'Dendritic length, in plane', csv: 'dendritic_length_xy_um',
    cell: (m) => um(m.dendritic_length_xy_um),
    help: 'Dendritic length measured in the section plane only. Section-to-section registration jitter adds Z steps that are not real cable, so this is the conservative figure for comparing cells across volumes.' },
  { key: 'longest_path_um', label: 'Longest path from soma', csv: 'longest_path_um',
    cell: (m) => um(m.longest_path_um),
    help: 'The longest route along the skeleton from the soma annotation to any annotation, using the 3-D link lengths.' },
  { key: 'n_branch_points', label: 'Branch points / tips', csv: 'n_branch_points',
    cell: (m) => `${m.n_branch_points} / ${m.n_tips}`,
    help: 'Branch points are annotations linked to more than two others; tips are annotations linked to exactly one other, the soma excluded.' },
  { key: 'soma_major_um', label: 'Soma', csv: 'soma_major_um',
    cell: (m) => (m.soma_major_um == null ? '—' : `${fmt(m.soma_major_um)} × ${fmt(m.soma_minor_um)} µm`),
    help: 'The largest cell-body annotation: its traced outline\'s major and minor diameters (of the ellipse with the same area moments), or twice its radius for a circle.' },
  { key: 'soma_volume_um3', label: 'Soma volume', csv: 'soma_volume_um3',
    cell: (m) => (m.soma_volume_um3 == null ? '—' : `${fmt(m.soma_volume_um3)} µm³`),
    help: 'The stack of annotations linked to the largest whose centers lie within its radius in XY and that are at least a third as wide: each section\'s area (a traced outline\'s, or its circle\'s) times the section thickness.' },
  { key: 'n_primary_dendrites', label: 'Primary dendrites', csv: 'n_primary_dendrites',
    cell: (m) => (m.n_primary_dendrites == null ? '—'
      : `${m.n_primary_dendrites} · ${fmt(m.primary_diameter_um)} µm across`),
    help: `Processes leaving the soma (one shorter than 1.5 µm in all is a stub, not counted), and the median of their diameters 0.5 to 1.5 µm past the soma (Patterson et al. 2019).${AXON_OUT}` },
  { key: 'n_segments', label: 'Segments', csv: 'n_segments',
    cell: (m) => (m.n_segments == null ? '—' : String(m.n_segments)),
    help: `The skeleton between the soma, branch points and tips, in the soma's shortest-path tree (a loop in Viking is broken; unlinked fragments are in none).${AXON_OUT}` },
  { key: 'max_branch_order', label: 'Branch order (max)', csv: 'max_branch_order',
    cell: (m) => (m.max_branch_order == null ? '—' : `${m.max_branch_order} · Strahler ${m.max_strahler}`),
    help: 'Centrifugal order counts from the soma: 1 for a primary dendrite\'s first segment, one more past each branch point. Strahler counts from the tips: 1 at a tip; a segment ending at a branch takes its children\'s highest, plus 1 when two or more share it.' },
  { key: 'sholl_peak', label: 'Sholl peak', csv: 'sholl_peak',
    cell: (m) => (m.sholl_peak ? `${m.sholl_peak} at ${fmt(m.sholl_critical_radius_um)} µm` : '—'),
    help: `The most crossings of circles in the section plane 5 µm apart around the soma, and the radius where it is first reached. The Branches card draws the curve, and counts spheres or another step.${AXON_OUT}` },
  { key: 'input_density_per_um', label: 'Synapses per 100 µm', csv: 'inputs_per_um_dendrite',
    cell: (m) => (m.input_density_per_um == null ? '—'
      : `${fmt(m.input_density_per_um * 100)} in · ${fmt(m.output_density_per_um * 100)} out`),
    help: `Inputs and outputs placed on a dendrite (each on its nearest link), per 100 µm of dendritic cable: every link but the soma's own and the part of a process's first link inside the soma. The Synapse density card splits them by partner, type or depth and by distance from the soma.${AXON_OUT}` },
  { key: 'n_components', label: 'Fragments', csv: 'n_fragments',
    cell: (m) => String(m.n_components),
    help: 'Connected pieces of the annotation graph. More than one means Viking holds parts of this cell that are not linked to the rest: the lengths count every piece, but paths from the soma cannot reach them.' },
  { key: 'ie_ratio', label: 'I:E ratio', csv: 'ie_ratio',
    cell: (m) => fmt(m.ie_ratio),
    help: 'Conventional postsynapses (ConvPost) divided by ribbon postsynapses (RibbonPost), counted as synapse structures on this cell. Gap junctions, adherens, presynaptic sites and every other type play no part. Blank when the cell has no ribbon inputs. A postsynapse is ribbon or conventional by its Viking tags, in any order; one with no such tag takes the type of the structure it is linked to (see Untagged PSDs), and one with neither is left out rather than assumed conventional.' },
  { key: 'inhibitory_fraction', label: 'Inhibitory fraction', csv: 'inhibitory_fraction',
    cell: (m) => fmt(m.inhibitory_fraction),
    help: 'ConvPost / (ConvPost + RibbonPost): what the MATLAB ieRatio actually computed under the name "ratio".' },
  { key: 'n_excitatory', label: 'Excitatory / inhibitory', csv: 'n_ribbon_post',
    cell: (m) => `${m.n_excitatory} / ${m.n_inhibitory}`,
    help: 'The two counts the ratios are made from: RibbonPost synapses and ConvPost synapses on this cell.' },
  { key: 'n_untagged', label: 'Untagged PSDs', csv: 'n_untagged_psd',
    cell: (m) => (m.n_inferred ? `${m.n_untagged} · ${m.n_inferred} inferred` : String(m.n_untagged ?? 0)),
    help: 'Postsynapses whose Viking tags say neither ribbon nor conventional. "Inferred" ones took the type of the structure they are linked to (a ribbon makes RibbonPost, a conventional synapse ConvPost) and are in the counts above; the rest are in neither count. Their tags are still missing in Viking: the Linked neurons card on the Analyses tab lists them with a Location ID each.' },
  { key: 'unfinished_branches', label: 'Unfinished branches', csv: 'n_unfinished_branches',
    cell: (m) => String(m.unfinished_branches),
    help: 'Cell-body annotations with at most one link that the annotator did not tag Terminal in Viking. Off Edge ends count, since the branch continues beyond what was traced; a stranded single annotation counts too. Synapse annotations never do.' },
];

/** Extra columns the loaded-cells table and its .csv carry beyond METRIC_ROWS. */
const METRIC_CSV_EXTRA = [
  ['volume', (m) => m.volume], ['cell', (m) => m.id], ['label', (m) => m.label],
  ['n_tips', (m) => m.n_tips], ['n_conv_post', (m) => m.n_inhibitory],
  ['n_inferred_psd', (m) => m.n_inferred],
  ['n_annotations', (m) => m.n_annotations], ['soma_radius_um', (m) => m.soma_radius_um],
  ['extent_x_um', (m) => m.extent_um[0]], ['extent_y_um', (m) => m.extent_um[1]],
  ['extent_z_um', (m) => m.extent_um[2]],
  ['soma_minor_um', (m) => m.soma_minor_um], ['primary_diameter_um', (m) => m.primary_diameter_um],
  ['max_strahler', (m) => m.max_strahler], ['sholl_critical_radius_um', (m) => m.sholl_critical_radius_um],
  ['outputs_per_um_dendrite', (m) => m.output_density_per_um],
  ['dendritic_cable_um', (m) => m.dendritic_cable_um],
  ['axon_starts', (m) => (m.axon?.length ? m.axon.join(' ') : '')],
  // The group typed for Compare groups (2.104.0).
  ['group', (m) => m.my_group ?? ''],
];

/**
 * What Compare groups can compare, one number per cell each, named as the .csv
 * names its column (units in the name): `[name, label, the metrics' key]`.
 */
const COMPARE_MEASURES = [
  ['field_area_um2', 'Dendritic field area (µm²)'],
  ['equivalent_diameter_um', 'Equivalent diameter (µm)'],
  ['field_perimeter_um', 'Field perimeter (µm)', 'perimeter_um'],
  ['field_elongation', 'Field elongation'],
  ['surface_area_um2', 'Surface area (µm²)'],
  ['total_length_um', 'Total cable length (µm)'],
  ['rim_corrected_length_um', 'Cable length from the rims (µm)'],
  ['dendritic_length_um', 'Dendritic length (µm)'],
  ['dendritic_length_xy_um', 'Dendritic length, in plane (µm)'],
  ['longest_path_um', 'Longest path from soma (µm)'],
  ['n_branch_points', 'Branch points'],
  ['n_tips', 'Tips'],
  ['soma_major_um', 'Soma, major diameter (µm)'],
  ['soma_minor_um', 'Soma, minor diameter (µm)'],
  ['soma_volume_um3', 'Soma volume (µm³)'],
  ['n_primary_dendrites', 'Primary dendrites'],
  ['primary_diameter_um', 'Primary dendrite diameter (µm)'],
  ['n_segments', 'Segments'],
  ['max_branch_order', 'Branch order (max)'],
  ['max_strahler', 'Strahler order (max)'],
  ['sholl_peak', 'Sholl peak (crossings)'],
  ['sholl_critical_radius_um', 'Sholl critical radius (µm)'],
  ['inputs_per_um_dendrite', 'Inputs per µm of dendrite', 'input_density_per_um'],
  ['outputs_per_um_dendrite', 'Outputs per µm of dendrite', 'output_density_per_um'],
  ['ie_ratio', 'I:E ratio'],
  ['inhibitory_fraction', 'Inhibitory fraction'],
  ['n_ribbon_post', 'Ribbon inputs', 'n_excitatory'],
  ['n_conv_post', 'Conventional inputs', 'n_inhibitory'],
  ['n_fragments', 'Fragments', 'n_components'],
  ['n_unfinished_branches', 'Unfinished branches', 'unfinished_branches'],
].map(([name, label, key = name]) => ({
  name, label, get: (m) => m[key],
  help: METRIC_ROWS.find((r) => r.key === key || r.csv === name)?.help,
}));

const metricsCache = new Map();  // key -> { stamp, metrics }

/**
 * Every Morphology number for one cell, fetched once per copy of its data: the
 * annotations' stamp and the server's copy for this tab's Registration and
 * correction choices (dataKey).  The stamp alone is the same for every copy, so
 * c1178's cable length stayed 1072.9 µm after the curve fit that makes it
 * 895.6.
 */
async function cellMetrics(record) {
  // Where the person said the axon starts (the Branches card) changes the field.
  let axon = [];
  try { axon = readAxon(localStorage, record.source, record.id); } catch { /* no storage */ }
  const stamp = `${dataKey(record)}|axon:${axonParam(axon)}`;
  const hit = metricsCache.get(record.key);
  if (hit && hit.stamp === stamp) return hit.metrics;
  const axonQuery = axon.length ? { axon: axonParam(axon) } : {};
  const [hull, area, ie, open, morph, branched] = await Promise.all([
    api.hull(record.source, record.id, axonQuery),
    api.surfaceArea(record.source, record.id),
    api.ieRatio(record.source, record.id),
    api.openEnded(record.source, record.id),
    api.morphometrics(record.source, record.id),
    // Only the summary: a cell whose skeleton cannot be cut leaves these rows blank.
    api.branches(record.source, record.id, { ...axonQuery, figures: false, tables: false })
      .catch(() => null),
  ]);
  const metrics = {
    ...morph,
    ...morphologyNumbers(branched),
    axon,
    id: record.id,
    source: record.source,
    volume: volumeName(record.source),
    label: record.summary?.label || morph.label || '',
    field_area_um2: hull.area_um2,
    equivalent_diameter_um: hull.equivalent_diameter_um,
    perimeter_um: hull.perimeter_um,
    field_elongation: hull.elongation,
    surface_area_um2: area.values[0],
    ie_ratio: ie.ratio,
    inhibitory_fraction: ie.inhibitory_fraction,
    n_excitatory: ie.n_excitatory,
    n_inhibitory: ie.n_inhibitory,
    n_untagged: ie.n_untagged,
    n_inferred: ie.n_inferred,
    unfinished_branches: open.extra.location_ids.length,
  };
  metricsCache.set(record.key, { stamp, metrics });
  return metrics;
}

/** The definitions behind the Morphology card, readable without hovering. */
function howComputed() {
  const details = document.createElement('details');
  details.className = 'how';
  const summary = document.createElement('summary');
  summary.textContent = 'How these are computed';
  details.append(summary);
  for (const { label, help } of METRIC_ROWS) {
    const p = document.createElement('p');
    const b = document.createElement('b');
    b.textContent = `${label}. `;
    p.append(b, document.createTextNode(help));
    details.append(p);
  }
  const note = document.createElement('p');
  note.textContent = 'All lengths follow the annotation centerline as traced: a broad process '
    + 'annotated with large overlapping discs across sections zigzags between their centers, '
    + 'and the in-plane figure is the one least affected.';
  details.append(note);
  const angles = document.createElement('p');
  angles.textContent = 'Directions are not corrected by any of this. A branch is linked to the '
    + 'CENTER of the profile it leaves, so it starts there and departs on a bearing no real '
    + 'process takes; the length from the rims fixes the length only. Do not read branch angles, '
    + 'tortuosity near a junction, or the direction a process leaves a junction off these '
    + 'skeletons without allowing for that. The Skeleton check in a cell’s panel gives the floor '
    + 'under the cable length: the shortest path that still passes through every annotation.';
  details.append(angles);
  return details;
}

const csvCell = (v) => {
  if (v === null || v === undefined || Number.isNaN(v)) return '';
  const text = typeof v === 'number' ? (Number.isInteger(v) ? String(v) : v.toFixed(3)) : String(v);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** The loaded-cells table: one row per cell, every volume, with a .csv. */
async function fillLoadedCellsCard(node) {
  const records = [...state.neurons.values()];
  const status = document.createElement('p');
  status.className = 'muted';
  status.textContent = `Measuring ${records.length} cells…`;
  node.append(status);
  const rows = [];
  const failures = [];
  await inParallel(records, LOAD_CONCURRENCY, async (record) => {
    try { rows.push(await cellMetrics(record)); } catch (error) { failures.push(`c${record.id}`); }
  });
  status.remove();
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'muted error';
    p.textContent = `No cell could be measured (${failures.join(', ')})`;
    node.append(p);
    return;
  }

  // The group typed on each row, kept in this browser per volume and cell, for Compare groups.
  let store = null;
  try { store = localStorage; } catch { /* blocked */ }
  let compare = null;
  const columns = [
    { key: 'volume', label: 'Volume' },
    { key: 'id', label: 'Cell', numeric: true },
    { key: 'label', label: 'Label' },
    { key: 'my_group', label: 'Group',
      help: 'A group of your own for Compare groups (below): type the same name on the cells that belong together. Kept in this browser, per volume and cell.' },
    ...METRIC_ROWS
      .filter((r) => r.key !== 'n_excitatory')
      .map((r) => ({ key: r.key, label: r.label, numeric: true, help: r.help, cell: r.cell })),
  ];
  const tools = document.createElement('div');
  tools.className = 'card-tools';
  const note = document.createElement('span');
  note.className = 'muted';
  const volumes = new Set(rows.map((r) => r.source)).size;
  note.textContent = `${rows.length} cells from ${volumes} volume${volumes === 1 ? '' : 's'}`
    + (failures.length ? ` · not measured: ${failures.join(', ')}` : '');
  explain(note, 'Click a heading to sort by it; hover one for its definition.');
  const csvBtn = document.createElement('button');
  csvBtn.type = 'button';
  csvBtn.textContent = 'Download .csv';
  helpOn(csvBtn, 'Every column of this table plus tips, annotation count, soma radius and extent, one row per cell');
  csvBtn.addEventListener('click', () => {
    const header = [...METRIC_CSV_EXTRA.slice(0, 3).map(([k]) => k),
      ...METRIC_ROWS.map((r) => r.csv), ...METRIC_CSV_EXTRA.slice(3).map(([k]) => k)];
    const line = (m) => [
      ...METRIC_CSV_EXTRA.slice(0, 3).map(([, f]) => csvCell(f(m))),
      ...METRIC_ROWS.map((r) => csvCell(m[r.key])),
      ...METRIC_CSV_EXTRA.slice(3).map(([, f]) => csvCell(f(m))),
    ].join(',');
    const text = [header.join(','), ...rows.map(line)].join('\n') + '\n';
    const blob = new Blob([text], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'loaded-cells-morphometrics.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  // A row per cell, or a row per group of Compare groups' Group by (2.117.0; the plan's C2).
  const knownMeasure = (name) => COMPARE_MEASURES.some((m) => m.name === name) || SHARE_MEASURE.test(name);
  const rowsBy = document.createElement('label');
  rowsBy.className = 'field';
  rowsBy.textContent = 'Rows ';
  const rowsPick = document.createElement('select');
  for (const [key, label, help] of ROWS_BY) {
    const option = document.createElement('option');
    option.value = key;
    option.textContent = label;
    option.title = help;
    rowsPick.append(option);
  }
  rowsPick.value = readGroupSettings(store, knownMeasure).rows;
  rowsPick.addEventListener('change', () => {
    writeGroupSettings(store, { ...readGroupSettings(store, knownMeasure), rows: rowsPick.value });
    drawGroups();
  });
  helpOn(rowsBy, 'A row per loaded cell, or a row per group of Compare groups\' Group by (below): each '
    + 'measure\'s mean ± SD over the group\'s cells, n and the CV on hover. Compare groups\' Summary .xlsx '
    + 'has every number of every group.');
  rowsBy.append(rowsPick);
  tools.append(csvBtn, rowsBy, note);
  node.append(tools);

  const scroll = document.createElement('div');
  scroll.className = 'report-scroll';
  const groupsHost = document.createElement('div');
  groupsHost.className = 'report-scroll loaded-groups';
  groupsHost.hidden = true;
  const labelMapFor = (source) => loadLabelMap(store, source);
  let groupsRun = 0;
  // The table a row per group: the drawer's grouping, each metric's mean ± SD.
  const drawGroups = async () => {
    const mine = ++groupsRun;
    const settings = readGroupSettings(store, knownMeasure);
    const byGroups = settings.rows === 'groups';
    scroll.hidden = byGroups;
    groupsHost.hidden = !byGroups;
    if (!byGroups) return;
    groupsHost.replaceChildren();
    if (settings.groupBy === 'class') {
      try {
        await resolveClasses(rows, { api, labelMapFor });
      } catch (error) {
        if (mine !== groupsRun) return;
        const p = document.createElement('p');
        p.className = 'error';
        p.textContent = `The cells' classes could not be read: ${error?.detail || error?.message || String(error)}`;
        groupsHost.append(p);
        return;
      }
      if (mine !== groupsRun) return;
    }
    const assigned = assignGroups(rows, settings.groupBy, readCellGroups(store));
    const metricColumns = columns.filter((c) => c.numeric && c.key !== 'id');
    const groupRows = groupTable(assigned, metricColumns);
    const caption = document.createElement('p');
    caption.className = 'muted';
    const by = { mine: 'the Group column', label: 'label', volume: 'volume', class: 'class' }[settings.groupBy];
    caption.textContent = `${groupRows.length} group${groupRows.length === 1 ? '' : 's'} by ${by} `
      + '(Compare groups\' Group by, below) · mean ± SD over each group\'s cells; hover a number for n and the CV'
      + (assigned.left.length ? ` · ${assigned.left.length} cell${assigned.left.length === 1 ? '' : 's'} in no group` : '');
    groupsHost.append(caption);
    if (!groupRows.length) return;
    const grid = document.createElement('table');
    grid.className = 'report metrics';
    const head = document.createElement('tr');
    for (const [label, help] of [['Group'], ['Cells'], ['Volumes'],
      ...metricColumns.map((c) => [c.label, c.help])]) {
      const th = document.createElement('th');
      th.textContent = label;
      if (help) th.dataset.help = help;
      head.append(th);
    }
    const thead = document.createElement('thead');
    thead.append(head);
    const body = document.createElement('tbody');
    for (const g of groupRows) {
      const tr = document.createElement('tr');
      for (const text of [g.name, String(g.cells), g.volumes]) {
        const td = document.createElement('td');
        td.className = 'text';
        td.textContent = text;
        tr.append(td);
      }
      for (const c of metricColumns) {
        const td = document.createElement('td');
        td.textContent = groupCellText(g.stats[c.key]);
        td.title = groupCellTitle(g.stats[c.key], g.cells);
        tr.append(td);
      }
      body.append(tr);
    }
    grid.append(thead, body);
    groupsHost.append(grid);
  };
  const table = document.createElement('table');
  table.className = 'report metrics';
  const sort = { key: null, dir: 1 };
  const tbody = document.createElement('tbody');
  const draw = () => {
    mark();
    const typed = readCellGroups(store);
    for (const m of rows) m.my_group = typed[`${m.source}:${m.id}`] ?? '';
    const shown = sort.key ? sortRows(rows, columns.find((c) => c.key === sort.key), sort.dir) : rows;
    tbody.replaceChildren();
    for (const m of shown) {
      const tr = document.createElement('tr');
      for (const c of columns) {
        const td = document.createElement('td');
        if (c.key === 'id') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cx-id';
          btn.textContent = `c${m.id}`;
          helpOn(btn, `Select c${m.id} (${m.volume})`);
          btn.addEventListener('click', () => {
            // A row of a cell unloaded since (the table is of the cells loaded when it
            // was drawn) names nothing to focus: focusing it left the tabs describing no cell.
            const key = keyOf(m.source, m.id);
            if (state.neurons.has(key)) selectNeuron(key);
          });
          td.append(btn);
        } else if (c.key === 'my_group') {
          const input = document.createElement('input');
          input.type = 'text';
          input.size = 10;
          input.value = m.my_group;
          input.maxLength = 200;
          input.setAttribute('aria-label', `Group of c${m.id} (${m.volume})`);
          input.addEventListener('change', () => {
            setCellGroup(store, m.source, m.id, input.value);
            m.my_group = input.value.trim();
            compare?.redraw();
            drawGroups();
          });
          td.className = 'text';
          td.append(input);
        } else if (c.cell) {
          td.textContent = c.cell(m);
        } else {
          td.textContent = m[c.key] ?? '';
          td.className = 'text';
        }
        tr.append(td);
      }
      tbody.append(tr);
    }
  };
  const { head, mark } = sortableHead(columns, sort, draw);
  const thead = document.createElement('thead');
  thead.append(head);
  table.append(thead, tbody);
  draw();
  scroll.append(table);
  node.append(scroll, groupsHost);
  drawGroups();

  // The loaded cells in groups, each measure tested between them, the cell the unit
  // (2.104.0; the analysis plan's A4).
  const drawer = document.createElement('details');
  drawer.className = 'compare-groups';
  const title = document.createElement('summary');
  title.textContent = 'Compare groups';
  explain(title, 'Put the loaded cells in groups (typed in the Group column, or by label, volume or class) '
    + 'and test each measure between them: Mann–Whitney U, Welch\'s t, Kolmogorov–Smirnov and '
    + 'Kruskal–Wallis, with effect sizes, bootstrapped intervals and Holm\'s correction; or download '
    + 'every measure per group');
  drawer.append(title);
  node.append(drawer);
  compare = fillCompareGroups(drawer, rows, { api, measures: COMPARE_MEASURES, storage: store, labelMapFor,
    onSettings: () => drawGroups() });
  // The index's Compare groups, pressed before this card had made its drawer (2.108.0).
  if (openCompareWhenMade) {
    openCompareWhenMade = false;
    drawer.open = true;
    followCard(drawer);
  }
}

/**
 * The server's display name of a volume ("Cped"), the wire name when the list is
 * not loaded yet: for pickers, tables and the .csv, where a short stable name
 * is wanted.  `volumeLongName` spells a volume out where there is room for it.
 */
function volumeName(source) {
  return state.volumes?.find((v) => v.name === source)?.display_name || source;
}

/**
 * Make `source` the working volume: the state, the Volume select, and what
 * belongs to one volume only -- the Display panel's boundary sheets and
 * vasculature, and the Find results.  The one place a volume is switched (the
 * select, an open link, Undo, a restored session, Import): five copies of it
 * had drifted, and a link or an undo left the old volume's sheets on screen.
 * Answers whether the volume changed.
 */
// -- Display settings kept per volume (volumedisplay.js) --------------------------
// Flip Z: the volume table's default (on for RC2) until it is set by hand on
// the volume, then what was set, in this browser.  The Volume menu decides.

/** Each Volume menu entry's hover says its volume's note (Settings → Volumes), if it has one. */
function refreshVolumeNotes() {
  for (const option of $('volume')?.options || []) {
    const note = state.volumes.find((v) => v.name === option.value)?.note;
    option.title = note || '';
  }
}

/** Show `source`'s own Flip Z (only `keys` of what is kept per volume). */
function applyVolumeDisplay(source, keys = null) {
  if (!display || !source) return;
  const want = effectiveDisplay(state.volumes, readChoices(browserStore('localStorage')), source);
  if (keys) for (const key of Object.keys(want)) if (!keys.includes(key)) delete want[key];
  display.applyPerVolume(want);
}

// -- placements (2.89.0, placement.js) ------------------------------------------
// A volume's placement in the world frame: this person's, set by hand in the Volumes
// group (kept in this browser, every tab), else the volume's own for everyone
// (/api/volumes), else the identity.  The 3D render and Render compare's
// panes draw the same one; nothing is built again.

/**
 * Whether this person may place `source` (2.92.0): `/api/volumes` says so per volume, by
 * the right that changes its settings (Review on it in Viking, or a site admin).
 */
function mayPlaceVolume(source) {
  return mayPlace(state.volumes, source);
}

/** What `source` is drawn with: `{ placement, from }` (placement.js effectivePlacement). */
function placementOf(source) {
  return effectivePlacement(state.volumes, readPlacementChoices(browserStore('localStorage')), source);
}

/** Draw `source` where its placement puts it, in the 3D render and Render compare. */
function drawPlacement(source) {
  const { placement } = placementOf(source);
  renderer.setPlacement(source, placement);
  compare?.setPlacement?.(source, placement);
}

/** Every volume the page knows (or this browser placed) where its placement puts it. */
function applyPlacements() {
  const sources = new Set([
    ...(state.volumes || []).map((v) => v.name),
    ...Object.keys(readPlacementChoices(browserStore('localStorage'))),
    ...renderer.placements.keys(),
  ]);
  for (const source of sources) drawPlacement(source);
  display?.refreshPlacements();
}

/**
 * `source` placed by hand (the Volumes group, a restore, an opened Render compare or a
 * Visualization): kept as this person's for the volume.  Null forgets theirs, and the
 * volume's own placement is drawn again.  False, and nothing kept, for a volume this person
 * may not place (2.92.0); forgetting is always allowed.
 */
function setPlacementChoice(source, placement) {
  if (!source) return false;
  if (placement !== null && !mayPlaceVolume(source)) return false;
  const store = browserStore('localStorage');
  const kept = writePlacementChoices(store, rememberPlacement(readPlacementChoices(store), source, placement));
  if (!kept && placement !== null) {
    // Private windows and a full quota refuse: drawn for this page anyway.
    renderer.setPlacement(source, placement);
    compare?.setPlacement?.(source, placement);
  } else {
    drawPlacement(source);
  }
  display?.refreshScaledChip();
  return true;
}

/** Flip Z set by hand (or by an undo) on `source`: kept for that volume. */
function rememberVolumeDisplay(source, values) {
  const store = browserStore('localStorage');
  writeChoices(store, remember(readChoices(store), source, values));
}

/**
 * After a page load put back its saved panels: the volume's Flip Z where the
 * saved session was not kept per volume (saved by an older build, or none at
 * all).  This browser's own older session keeps a Flip Z it had on, as the
 * choice for the volume it was saved on; a workspace someone sent does not.
 */
function settleVolumeDisplay(saved, { seed = true, flatten = true } = {}) {
  // The volume's own Flatten IPL (2.124.0), which no saved session holds: set before the
  // cells come back (synchronously, as setIplFlat sets it first), so each is built once.
  if (flatten) applyVolumeFlatten(state.source).catch(fail);
  const shown = saved?.ui?.display;
  const keys = unsettledKeys(shown);
  if (!keys.length) return;
  if (seed && saved?.source) {
    const store = browserStore('localStorage');
    const before = readChoices(store);
    const after = seedFromSession(before, saved.source, shown);
    if (JSON.stringify(after) !== JSON.stringify(before)) writeChoices(store, after);
  }
  applyVolumeDisplay(state.source, keys);
}

function switchVolume(source, { quiet = false } = {}) {
  if (!source || source === state.source) return false;
  // Flip Z is kept per volume: the one switched to shows its own.  Before
  // setSource, whose change event saves the session with the panel as it is
  // then.  `quiet`: a restore or an undo, which save what they end with
  // themselves, Flip Z included (the snapshot they put back says it).
  if (!quiet) applyVolumeDisplay(source);
  if (quiet) state.source = source;
  else setSource(source);
  $('volume').value = source;
  // Boundary sheets and vasculature belong to one volume.
  display?.volumeChanged();
  // Flatten IPL is kept per volume too (2.124.0); a restore settles it itself, and an undo,
  // whose snapshot does not hold it, leaves it as it is.
  if (!quiet) applyVolumeFlatten(source).catch(fail);
  clearFind();
  syncFind();
  if (!lastPick) clearPositionField(source);
  return true;
}

/**
 * Put a structure in the Structure ID box together with its volume (ground
 * rule 11: an ID means nothing without the volume it was numbered in).
 */
function pickStructure(source, id) {
  switchVolume(source);
  $('neuron-id').value = id;
  $('neuron-id').focus();
  statusEl.textContent = `c${id} (${volumeName(source)}) is in the Structure ID box — Load to add it`;
  statusEl.className = 'status';
}

function summaryCard(record) {
  const node = card(`c${record.id} — ${record.summary.label || 'unlabeled'}`, { name: 'an-summary' });
  node.append(kvTable([
    ['Volume', volumeLongName(record.source)],
    ['Annotations', record.summary.n_nodes],
    ['Edges', record.summary.n_edges],
    ['Synapse structures', record.summary.n_synapses],
    ['Soma radius', record.summary.soma_radius_um ? `${fmt(record.summary.soma_radius_um)} µm` : '—'],
    ['Closed curves', record.summary.has_geometry ? 'yes' : 'no'],
  ]));
  if (record.synapseCounts.length) {
    // One row per Viking type, named as the volume names it when this tool
    // has no name of its own ("Unknown 2 (PeriGJAdherens)" read as if the
    // type were unknown -- Crystal, 2026-09-17).
    node.append(kvTable(record.synapseCounts.map((s) => {
      const label = s.local_name === 'Unknown' && s.viking_name ? s.viking_name : s.local_name;
      let value = s.viking_name && s.viking_name !== label
        ? `${s.count} (${s.viking_name})` : String(s.count);
      let help = s.local_name === 'Unknown'
        ? `Viking type "${s.viking_name}". This tool has no name of its own for it, so on the render it is grouped under Unknown.`
        : `Viking type "${s.viking_name}"; this tool's name for it is ${s.local_name}.`;
      // Postsynapses whose tags do not say what they are (Crystal, 2026-09-22).
      if (s.local_name === 'UntaggedPost') {
        help = 'Postsynapses whose Viking tags say neither ribbon nor conventional, and whose linked '
          + 'structure does not say either. They are counted as neither; the Linked neurons card '
          + 'lists them with a Location ID each.';
      } else if (s.inferred) {
        value += ` · ${s.inferred} inferred`;
        help += ` ${s.inferred} of them have no tag that says so in Viking; their type was taken from the structure they are linked to.`;
      } else if (s.assumed) {
        value += ` · ${s.assumed} assumed`;
        help += ` ${s.assumed} of them have no tag that says so in Viking and were assumed conventional.`;
      }
      return [label, value, help];
    })));
  }
  return node;
}

// The mesh and skeleton formats of the Analyses export card; the right-click
// Export menu offers the same ones.
const EXPORT_FORMATS = ['swc', 'json', 'dae', 'stl', 'obj', 'ply', 'glb'];

function exportCard(record) {
  const node = card('Export', { name: 'an-export' });
  const actions = document.createElement('div');
  actions.className = 'actions';
  for (const fmtName of EXPORT_FORMATS) {
    const link = document.createElement('a');
    // The neuron's own settings, not the panel's: an export should match
    // what is on screen, pathway and all.  Worked out again when the link is
    // used (and kept current for "copy link"): the card is built once per
    // cell, and its Registration or render may change under it.
    const refresh = () => { link.href = exportRequest(record, fmtName).url; };
    refresh();
    link.addEventListener('pointerenter', refresh);
    link.addEventListener('focus', refresh);
    link.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      exportCell(record, fmtName);
    });
    if (fmtName === 'swc') helpOn(link, SWC_HINT);
    link.textContent = `.${fmtName}`;
    link.className = 'muted';
    link.download = exportRequest(record, fmtName).filename;
    actions.append(link);
  }
  node.append(actions);
  node.append(neuronExportRow(record), snapshotRow(record));
  return node;
}

/** NEURON: the cell as .hoc, and its synapses by section (2.136.0; the analysis plan's D5). */
function neuronExportRow(record) {
  const row = document.createElement('div');
  row.className = 'actions';
  const label = document.createElement('span');
  label.className = 'muted';
  label.textContent = 'NEURON:';
  row.append(label);
  const failed = document.createElement('p');
  failed.className = 'error';
  failed.hidden = true;
  for (const [name, text, help, filename] of [
    ['hoc', '.hoc', 'A section per segment between branch points (axon[i] past where the Branches card says '
      + 'the axon starts), each annotation a 3-D point with its diameter, in µm', `c${record.id}-${record.source}.hoc`],
    ['synapses.csv', 'synapses by section .csv', 'Each synapse\'s section and position along it, 0 to 1, '
      + 'for a point process', `c${record.id}-${record.source}-hoc-synapses.csv`],
  ]) {
    const link = document.createElement('a');
    link.className = 'muted';
    link.href = '#';
    link.textContent = text;
    helpOn(link, help);
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      let axon = [];
      try { axon = readAxon(localStorage, record.source, record.id); } catch { /* no storage */ }
      try {
        await api.hocFile(record.source, record.id, name, { axon: axonParam(axon) }, filename);
      } catch (error) {
        failed.textContent = `${text}: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    row.append(link);
  }
  const holder = document.createElement('div');
  holder.append(row, failed);
  return holder;
}

/** A data snapshot: this cell, or every loaded cell, in one zip (2.136.0; D6). */
function snapshotRow(record) {
  const row = document.createElement('div');
  row.className = 'actions';
  const label = document.createElement('span');
  label.className = 'muted';
  label.textContent = 'Data snapshot:';
  row.append(label);
  const failed = document.createElement('p');
  failed.className = 'error';
  failed.hidden = true;
  const drawn = (r) => ({ source: r.source, id: r.id, settings: { render: normalizeRender(r.render), color: r.color } });
  for (const [text, help, every] of [
    ['this cell .zip', 'Its annotations, links, synapses and partners as Viking has them now, the build and '
      + 'its settings, with a manifest of every file\'s SHA-256: to deposit behind a figure', false],
    ['every loaded cell .zip', 'The same for every loaded cell, from any volume', true],
  ]) {
    if (every && state.neurons.size < 2) continue;
    const link = document.createElement('a');
    link.className = 'muted';
    link.href = '#';
    link.textContent = every ? `every loaded cell (${state.neurons.size}) .zip` : text;
    helpOn(link, help);
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      failed.hidden = true;
      const cells = snapshotCells(every ? [...state.neurons.values()].map(drawn) : [], drawn(record));
      const name = cells.length === 1 ? `${record.source}-c${record.id}-snapshot.zip` : `${cells.length}-cells-snapshot.zip`;
      try {
        await api.snapshot(cells, '', name);
      } catch (error) {
        failed.textContent = `Snapshot: ${error?.detail || error?.message || String(error)}`;
        failed.hidden = false;
      }
    });
    row.append(link);
  }
  const holder = document.createElement('div');
  holder.append(row, failed);
  return holder;
}

/**
 * A card of the Analyses tab.  With `fold` ({ name, open }) it folds to its title
 * (2.90.0, drawer.js foldCard), kept per browser by `name`; `open` is when it starts open.
 */
function card(title, fold = null) {
  const node = document.createElement('div');
  node.className = 'card';
  const h = document.createElement('h3');
  h.textContent = title;
  node.append(h);
  if (fold) {
    node.dataset.card = fold.name;
    node.dataset.title = title;
    analysisCards.set(fold.name, { node, fold: foldCard(node, fold) });
    addCardPop(node, fold.name);
  }
  return node;
}

// -- Analyses cards in windows of their own (2.110.0) -----------------------------
// A card's ⧉ moves the whole card into a window; a stand-in keeps its place on the tab,
// with ⧉ (to the front) and ↩.  The cards are made again for each cell the tab describes:
// a card in a window is replaced there by the one made for the new cell (`adoptPoppedCards`),
// or by a note while there is none (no cell, or Loaded cells with one), and it is filled
// even while the tab is hidden, as it is on screen (analysesWanted).

/** The ⧉ at the end of a card's title. */
function addCardPop(node, name) {
  if (!panelWindows) return;
  const head = node.firstElementChild;
  head.classList.add('card-head');
  const pop = document.createElement('button');
  pop.type = 'button';
  pop.className = 'card-pop icon-btn';
  pop.textContent = '⧉';
  helpOn(pop, 'Open this card in a window of its own: it follows the cell the Analyses tab describes');
  pop.setAttribute('aria-label', 'Open this card in a window of its own');
  pop.addEventListener('click', () => popCard(name));
  head.append(pop);
}

/** What a card's window is called: the analysis's name and the tab's. */
const analysisWindowTitle = (name) => `${ANALYSES.find((a) => a.name === name)?.label ?? name} · Analyses`;

/** Card `name` in a window of its own, or its window brought to the front. */
function popCard(name, restoring = false) {
  if (panelWindows.front(name)) return true;
  const made = analysisCards.get(name);
  return panelWindows.popOut({
    id: name, title: analysisWindowTitle(name), restoring,
    node: made?.node ?? analysisNote(name),
    standIn: made ? cardStandIn(made.node, name) : null,
  });
}

/** A card's place on the tab while it is in a window: its title, ⧉ and ↩. */
function cardStandIn(node, name) {
  const stand = document.createElement('div');
  stand.className = 'card card-out';
  if (node.classList.contains('wide')) stand.classList.add('wide');
  stand.dataset.cardOut = name;
  const h = document.createElement('h3');
  h.textContent = node.dataset.title || analysisWindowTitle(name);
  const line = document.createElement('div');
  line.className = 'card-out-line';
  const note = document.createElement('span');
  note.className = 'muted';
  note.textContent = 'In a window of its own';
  const front = document.createElement('button');
  front.type = 'button';
  front.textContent = '⧉ Show';
  helpOn(front, 'Bring its window to the front');
  front.addEventListener('click', () => panelWindows.front(name));
  const back = document.createElement('button');
  back.type = 'button';
  back.textContent = '↩ Back here';
  helpOn(back, 'Put the card back on the tab and close its window');
  back.addEventListener('click', () => panelWindows.back(name));
  line.append(note, front, back);
  stand.append(h, line);
  return stand;
}

/** What a card's window shows while the tab has no such card: why, from the index. */
function analysisNote(name) {
  const entry = indexEntries(state.neurons.size).find((e) => e.name === name);
  const node = document.createElement('div');
  node.className = 'card card-note';
  const h = document.createElement('h3');
  h.textContent = entry?.label ?? name;
  const p = document.createElement('p');
  p.textContent = !entry || entry.ready
    ? 'Waiting for the cells: the card is made for the cell the Analyses tab describes.'
    : `${entry.why}: the card is made for the cell the Analyses tab describes.`;
  node.append(h, p);
  return node;
}

/** The cards just made, put in the windows of those that are out (or a note where none was made). */
function adoptPoppedCards() {
  if (!panelWindows) return;
  for (const name of panelWindows.outIds('an-')) {
    const made = analysisCards.get(name);
    if (made) panelWindows.swap(name, made.node, { standIn: cardStandIn(made.node, name) });
    else panelWindows.swap(name, analysisNote(name));
  }
}

/** Key/value rows; a third element is the definition, shown on hover. */
function kvTable(rows) {
  const table = document.createElement('table');
  const body = document.createElement('tbody');
  for (const [key, value, help] of rows) {
    const tr = document.createElement('tr');
    const th = document.createElement('td');
    th.textContent = key;
    const td = document.createElement('td');
    td.textContent = value;
    if (help) {
      th.dataset.help = help;
      td.dataset.help = help;
      th.className = 'help';
    }
    tr.append(th, td);
    body.append(tr);
  }
  table.append(body);
  return table;
}

function fmt(value) {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (typeof value !== 'number') return String(value);
  return Math.abs(value) >= 100 ? value.toFixed(1) : value.toPrecision(4);
}

// -- saving to the server --------------------------------------------------
// What gets written is the workspace, not the neuron data: which cells, in
// what colors, with which per-type synapse settings and where the camera was.
// The annotations themselves are already on the server, so storing them again
// would be megabytes to say something the volume and id already say.

function currentDocument() {
  const snap = session.snapshot(state, renderer, uiFlags());
  // The viewport is opt-in: a document saved without one opens framing the
  // cells instead of jumping to a stored camera.
  if (!$('save-camera').checked) snap.camera = null;
  // Not Hold: it is the page's, and opened elsewhere it left new cells off screen.
  return {
    kind: 'sbfsem-workspace',
    version: WORKSPACE_VERSION,
    ...session.withoutPageState(snap),
    // What the browser's own session leaves off at every load, but someone saved (2.77.0).
    page: workspacePageField({ flatten: iplFlat, damaged: damagedOn, iplMethod: currentIplMethod() }),
  };
}

function describeDocument() {
  const n = state.neurons.size;
  if (!n) return 'Nothing is loaded — there is no workspace to save yet.';
  const names = [...state.neurons.values()].slice(0, 4).map((r) => `c${r.id}`);
  const more = n > names.length ? `, +${n - names.length} more` : '';
  const camera = $('save-camera').checked ? ' and the viewport' : '';
  return `Saves ${n} cell${n === 1 ? '' : 's'} (${names.join(', ')}${more}), every render `
    + `and display setting${camera}. The annotations are not copied — they are `
    + 'already on the server.';
}

function dialogError(id, error) {
  const el = $(id);
  if (!error) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false;
  el.textContent = error instanceof ApiError ? error.detail : String(error.message || error);
}

// The two windows' file browsers (2.98.0, filebrowser.js): folders that nest, one sortable
// table, workspaces and Render compares together.  What Save writes is `saveKind`: a workspace
// from the toolbar's Save, a Render compare from its own Save….
const fileDialogs = { saveKind: 'workspace', openKind: 'workspace', saveBrowser: null, openBrowser: null };

function fileBrowsers() {
  if (fileDialogs.saveBrowser) return fileDialogs;
  const storage = browserStore('localStorage');
  fileDialogs.saveBrowser = new FileBrowser({
    dialog: $('save-dialog'), prefix: 'save', api, storage,
    // A document of the kind being saved is "save over this one".
    onPick: (row) => {
      if (row.kind === fileDialogs.saveKind) $('save-name').value = row.name;
      markSavePick();
    },
    onOpen: (row) => {
      if (row.kind !== fileDialogs.saveKind) return;
      $('save-name').value = row.name;
      $('save-confirm').click();
    },
    onError: (error) => dialogError('save-error', error),
    onPath: () => markSavePick(),
  });
  fileDialogs.openBrowser = new FileBrowser({
    dialog: $('open-dialog'), prefix: 'open', api, storage,
    onPick: (row) => pickDocument(row),
    onOpen: (row) => openPicked(row),
    onError: (error) => dialogError('open-error', error),
    onPath: () => updateOpenControls(),
  });
  return fileDialogs;
}

/** Highlight the document the current name would overwrite, if any. */
function markSavePick() {
  const name = $('save-name').value.trim();
  const kind = fileDialogs.saveKind;
  for (const tr of $('save-file-list').children) {
    tr.classList.toggle('active', !!tr.dataset.name && tr.dataset.name === name && tr.dataset.kind === kind);
  }
  updateSaveButton();
}

function updateSaveButton() {
  const browser = fileDialogs.saveBrowser;
  const name = $('save-name').value.trim();
  const exists = !!browser && browser.names(fileDialogs.saveKind).includes(name);
  const button = $('save-confirm');
  button.textContent = exists ? 'Overwrite' : 'Save';
  helpOn(button, exists ? `Replace the existing ${browser.path}/${name}` : '');
}

/** What a Render compare Save would hold now, said before it is saved. */
function describeCompare() {
  const held = compare.savedState();
  const what = held.cell ? `c${held.cell.id} · ${volumeAbbrev(held.cell.source)}: ` : '';
  return `Saves ${what}${countsText(savedCounts(held))}, on the server for everyone, in the folder above. `
    + `Up to ${fileSizeText(256 * 1024 * 1024)}; the renders and error maps make up most of it.`
    + `${compare.running ? ' The layers still being built are saved with their settings, not their renders.' : ''}`;
}

/** Save on server, of a workspace (the toolbar's Save) or of Render compare (its Save…). */
async function showSaveDialog(kind = 'workspace') {
  const { saveBrowser } = fileBrowsers();
  fileDialogs.saveKind = kind;
  dialogError('save-error', null);
  const isCompare = kind === 'compare';
  $('save-title').textContent = isCompare ? 'Save Render compare on the server' : 'Save on the server';
  $('save-camera-row').hidden = isCompare;
  $('save-download').hidden = !isCompare;
  $('save-summary').textContent = isCompare ? describeCompare() : describeDocument();
  $('save-name').value = isCompare
    ? safeName(compareFileName(compare.savedState().cell, compare.panes.length, new Date(), volumeAbbrev)
      .replace(/\.sbfcompare$/, ''), 'compare')
    : defaultDocumentName();
  saveBrowser.applySize();
  $('save-dialog').showModal();
  await saveBrowser.show();
  markSavePick();
}

/** Open from server; from Render compare (`compare`) it also offers a file on this computer. */
async function showOpenDialog(kind = 'workspace') {
  const { openBrowser } = fileBrowsers();
  fileDialogs.openKind = kind;
  dialogError('open-error', null);
  $('open-title').textContent = kind === 'compare' ? 'Open a Render compare from the server' : 'Open from the server';
  $('open-from-file').hidden = kind !== 'compare';
  $('open-send').hidden = true;
  openBrowser.picked = null;
  updateOpenControls();
  openBrowser.applySize();
  $('open-dialog').showModal();
  await openBrowser.show();
}

/** Select a document in the Open dialog and say what is in it. */
async function pickDocument(row) {
  const browser = fileDialogs.openBrowser;
  $('open-send').hidden = true;
  updateOpenControls();
  const details = $('open-details');
  const by = row.by ? `, made by ${row.by}` : '';
  if (row.kind === 'compare') {
    details.textContent = `A Render compare (${fileSizeText(row.bytes)}${by}, `
      + `${new Date(row.created).toLocaleString()}). Open puts every pane back in Render compare as it was saved, `
      + 'its renders, error maps and Differences included, loading the cell first if it is not.';
    return;
  }
  details.textContent = 'Reading…';
  try {
    const doc = await api.storeRead(browser.path, row.name);
    if (browser.picked !== row) return; // the user moved on
    const cells = Array.isArray(doc.neurons) ? doc.neurons : [];
    const names = cells.slice(0, 6).map((n) => `c${n.id}`);
    const more = cells.length > names.length ? `, +${cells.length - names.length} more` : '';
    const volume = state.volumes.find((v) => v.name === doc.source)?.display_name
      || doc.source || 'an unknown volume';
    const when = doc.saved_at ? new Date(doc.saved_at).toLocaleString() : 'an unknown date';
    details.textContent = `A workspace: ${cells.length} cell${cells.length === 1 ? '' : 's'}`
      + `${names.length ? ` (${names.join(', ')}${more})` : ''} in ${volume}, saved ${when}${by}. `
      + (doc.camera
        ? 'Opens at its captured viewport.'
        : 'No viewport captured — opens framing the cells.');
  } catch (error) {
    details.textContent = '';
    dialogError('open-error', error);
  }
}

function updateOpenControls() {
  const picked = fileDialogs.openBrowser?.picked ?? null;
  $('open-confirm').disabled = !picked;
  $('open-send-show').disabled = !picked;
  if (!picked) {
    $('open-details').textContent = 'Select a document to see what is in it.';
    $('open-send').hidden = true;
  }
}

/** The names the Send panel offers as the last one is typed, each after the ones typed before. */
let sendPeople = [];
function offerSendNames() {
  const box = $('open-send-to');
  const parts = box.value.split(',');
  const typed = parts.slice(0, -1).map((p) => p.trim()).filter(Boolean);
  const last = (parts.at(-1) || '').trim().toLowerCase();
  const taken = new Set(typed.map((t) => t.toLowerCase()));
  const options = sendPeople
    .filter((p) => !taken.has(p.toLowerCase()) && p.toLowerCase().startsWith(last))
    .slice(0, 40)
    .map((p) => new Option([...typed, p].join(', ')));
  $('open-send-people').replaceChildren(...options);
}

async function showSendPanel() {
  const picked = fileDialogs.openBrowser?.picked;
  if (!picked) return;
  $('open-send-what').textContent = `${picked.name} (${KIND_WORDS[picked.kind]})`;
  $('open-send').hidden = false;
  $('open-send-to').focus();
  try {
    const { people } = await api.inboxPeople();
    sendPeople = Array.isArray(people) ? people : [];
    offerSendNames();
  } catch { /* names are typed instead */ }
}

const sendPicked = singleFlight(async () => {
  const browser = fileDialogs.openBrowser;
  const picked = browser?.picked;
  if (!picked) return;
  const to = $('open-send-to').value.split(',').map((t) => t.trim()).filter(Boolean);
  if (!to.length) { dialogError('open-error', new Error('Name at least one person to send it to')); return; }
  dialogError('open-error', null);
  try {
    const out = await api.inboxSend({ path: browser.path, name: picked.name, kind: picked.kind, to,
      note: $('open-send-note').value.trim() });
    $('open-send').hidden = true;
    $('open-send-to').value = '';
    $('open-send-note').value = '';
    $('open-details').textContent = `Sent ${picked.name} to ${out.sent.join(', ')}. Each is offered it at their `
      + 'next visit, in a window of its own; what you save over it from now on does not change what they get.';
  } catch (error) { dialogError('open-error', error); }
});

function bindSaveDialogs() {
  const saveDlg = $('save-dialog');

  $('save-store').addEventListener('click', () => showSaveDialog('workspace'));
  $('save-name').addEventListener('input', markSavePick);
  $('save-camera').addEventListener('change', () => {
    $('save-summary').textContent = describeDocument();
  });

  // Once at a time too: the second of two Enters is answered "already exists",
  // which would sit in the dialog beside a folder that was created.
  $('save-create-folder').addEventListener('click', singleFlight(async () => {
    const box = $('save-new-folder');
    const name = box.value.trim();
    // With the box empty the button once did nothing at all, which read as a button that
    // does not work (2.154.0): it now says where the name goes and puts the cursor there.
    if (!name) {
      box.focus();
      dialogError('save-error', new Error('Type the new folder\'s name in the box beside New folder, '
        + 'then press Enter or New folder'));
      return;
    }
    const problem = nameProblem(name, 'Folder name');
    if (problem) { dialogError('save-error', new Error(problem)); return; }
    try {
      await fileBrowsers().saveBrowser.mkdir(name);
      $('save-new-folder').value = '';
      dialogError('save-error', null);
    } catch (error) { dialogError('save-error', error); }
  }));

  // One write at a time: the dialog stays open until the server answers, so a
  // double Enter or a double click started a second write of the same document
  // (the server answered one of the two with a 500).
  const confirmSave = $('save-confirm');
  confirmSave.addEventListener('click', singleFlight(async () => {
    const folder = fileBrowsers().saveBrowser.path;
    const name = $('save-name').value.trim();
    if (!folder) {
      dialogError('save-error', new Error('Saves are kept in folders: open one above, or make one with New folder'));
      return;
    }
    const problem = nameProblem(name);
    if (problem) { dialogError('save-error', new Error(problem)); return; }
    confirmSave.disabled = true;
    try {
      if (fileDialogs.saveKind === 'compare') {
        await saveCompareToServer(folder, name);
      } else {
        const written = await api.storeWrite(folder, name, currentDocument());
        statusEl.textContent = `Saved ${folder}/${written.name} (${fileSizeText(written.bytes)})`;
        statusEl.className = 'status';
      }
      saveDlg.close();
    } catch (error) {
      dialogError('save-error', error);
    } finally {
      confirmSave.disabled = false;
    }
  }));
  $('save-download').addEventListener('click', singleFlight(async () => {
    saveDlg.close();
    await saveCompare();
  }));

  $('save-open').addEventListener('click', () => showOpenDialog('workspace'));
  $('open-confirm').addEventListener('click', () => {
    const picked = fileDialogs.openBrowser?.picked;
    if (picked) openPicked(picked);
  });
  $('open-from-file').addEventListener('click', () => {
    $('open-dialog').close();
    $('compare-open-file').click();
  });
  $('open-send-show').addEventListener('click', showSendPanel);
  $('open-send-cancel').addEventListener('click', () => { $('open-send').hidden = true; });
  $('open-send-to').addEventListener('input', offerSendNames);
  $('open-send-go').addEventListener('click', sendPicked);
}

function defaultDocumentName() {
  const now = new Date();
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    + `-${String(now.getDate()).padStart(2, '0')}`;
  const first = [...state.neurons.values()][0];
  return first ? `c${first.id} ${stamp}` : stamp;
}

function emptyRow(text) {
  const li = document.createElement('li');
  li.className = 'empty';
  li.textContent = text;
  return li;
}

/**
 * Replace everything on screen with a workspace document.
 *
 * Shared by Open… (a document from the server) and Import… (a workspace JSON
 * from disk): the workspace opens as it was saved rather than merging into
 * whatever happened to be loaded.
 */
async function openWorkspace(doc, label) {
  // Looked at before anything is torn down: a file that is not a workspace
  // (or a document damaged on the server) must leave what is on screen alone.
  const problem = workspaceProblem(doc);
  if (problem) {
    fail(new Error(`${label} ${problem}`));
    return;
  }
  const page = workspacePage(doc.page);
  // Flattening is refused while annotations are being moved; the document waits
  // too, rather than open half as it was saved.
  if (page.flatten && moves?.active) {
    fail(new Error(`${label} opens with the IPL flattened: leave move mode (Esc), then open it again`));
    return;
  }
  const replaced = [...state.neurons.values()];
  // Their surfaces and extras stay in the tab's caches (bounded, least recently used
  // out; 2.77.0): each is keyed by its cell, copy, annotations and render options, so
  // a cell the document names again at the same state is drawn without a download.
  for (const record of replaced) forgetCell(record);
  // The cells the document does not bring back are let go of on the server as
  // well, as their ✕ would; the ones it names are loaded again just below.
  const kept = new Set(doc.neurons.map((n) => keyOf(n.source, n.id)));
  for (const record of replaced) {
    if (!kept.has(record.key)) api.unload(record.source, record.id).catch(() => {});
  }
  // Before the cells, so each is built flattened or not once.  With no cells
  // listed, these draw nothing yet.
  if (page.flatten !== undefined) await setIplFlat(page.flatten);
  if (page.damaged !== undefined) setDamaged(page.damaged);
  // A document saved before 2.30.2 can carry Hold; this page's own stays as it is.
  await restoreSession(session.withoutPageState(doc), { workspace: true });
  // The method is this browser's Settings choice; a flattened view measured the
  // other way is named, not changed.
  const method = page.flatten && page.iplMethod && page.iplMethod !== currentIplMethod()
    ? `; saved with IPL depth measured ${iplMethodWords(page.iplMethod)}, shown here `
      + `${iplMethodWords()} (Settings)`
    : '';
  statusEl.textContent = `Opened ${label}${method}`;
  statusEl.className = 'status';
}

// Once at a time: Enter or a double click on Open, while the document is being
// read, used to replace the cells twice over.  Only the read is guarded: the
// workspace's cells then load for as long as they take, and another Open during
// that is a real request, not a repeat of the first.
const readPicked = singleFlight((path, row) => (row.kind === 'compare'
  ? api.storeReadBytes(path, row.name) : api.storeRead(path, row.name)));
async function openPicked(row) {
  const path = fileDialogs.openBrowser.path;
  const label = `${path}/${row.name}`;
  try {
    const doc = await readPicked(path, row);
    if (!doc) return;
    $('open-dialog').close();
    if (row.kind === 'compare') {
      activateView('compare');
      await openCompareBytes(doc, label);
    } else {
      await openWorkspace(doc, label);
    }
  } catch (error) { fail(error); }
}

// -- what others sent (2.98.0, api/inbox.py) ----------------------------------
// Offered at the top once a page has started, each in a window of its own, so that opening it
// never takes the place of what Restore brings back.

/** The item this window was opened for (`/?received=<id>`), or null. */
function receivedRequest() {
  const id = new URLSearchParams(window.location.search).get('received');
  return id && /^[0-9a-f]{32}$/.test(id) ? id : null;
}

const inboxOffer = { items: [], at: 0 };

async function checkInbox() {
  let got;
  try { got = await api.inbox(); } catch { return; }
  inboxOffer.items = (got?.items ?? []).filter((item) => !item.opened);
  inboxOffer.at = 0;
  drawInboxBanner();
}

function drawInboxBanner() {
  const n = inboxOffer.items.length;
  if (inboxOffer.at >= n) inboxOffer.at = 0;
  const item = inboxOffer.items[inboxOffer.at];
  $('inbox-banner').hidden = !item;
  if (!item) return;
  const what = item.kind === 'compare' ? 'a Render compare' : 'a workspace';
  const sent = new Date(item.sent);
  const when = Number.isNaN(sent.getTime()) ? '' : ` on ${sent.toLocaleString()}`;
  $('inbox-text').textContent = `${item.sender} sent you ${what}, “${item.name}”${when}`
    + `${item.note ? `: “${item.note}”` : '.'}${n > 1 ? ` (${inboxOffer.at + 1} of ${n})` : ''}`;
  $('inbox-next').hidden = n < 2;
}

function takeInboxItem() {
  const [item] = inboxOffer.items.splice(inboxOffer.at, 1);
  drawInboxBanner();
  return item;
}

function bindInbox() {
  $('inbox-open').addEventListener('click', () => {
    const item = inboxOffer.items[inboxOffer.at];
    if (!item) return;
    // A window of its own, sharing nothing of this tab's sessionStorage (noopener).
    window.open(`${window.location.pathname}?received=${encodeURIComponent(item.id)}`, '_blank', 'noopener');
    takeInboxItem();
  });
  $('inbox-next').addEventListener('click', () => {
    inboxOffer.at = (inboxOffer.at + 1) % Math.max(1, inboxOffer.items.length);
    drawInboxBanner();
  });
  $('inbox-later').addEventListener('click', () => { $('inbox-banner').hidden = true; });
  $('inbox-dismiss').addEventListener('click', () => {
    const item = takeInboxItem();
    if (item) api.inboxDismiss(item.id).catch(fail);
  });
}

/** This window was opened for what someone sent: open it, or after a reload, this window's own slot. */
async function openReceived(id) {
  const again = session.ownSlotItem() === id;
  session.keepOwnSlotOnly(id);
  const own = again ? session.loadOwn() : null;
  if (own && own.neurons.length) {
    await restoreSession(own, { automatic: true });
    return;
  }
  settleVolumeDisplay(null);
  let item;
  try {
    item = ((await api.inbox())?.items ?? []).find((i) => i.id === id);
  } catch { item = null; }
  if (!item) {
    fail(new Error('What was sent to this window is no longer waiting: it was dismissed, or it was sent to '
      + 'another account than the one signed in here'));
    return;
  }
  const label = `“${item.name}” from ${item.sender}`;
  document.title = `${item.name} · from ${item.sender}`;
  try {
    const response = await api.inboxFile(id);
    api.inboxOpened(id).catch(() => {});
    if (item.kind === 'compare') {
      activateView('compare');
      await openCompareBytes(await response.arrayBuffer(), label);
    } else {
      await openWorkspace(await response.json(), label);
    }
  } catch (error) { fail(error); }
}

function bindUpdateBanner() {
  $('update-reload').addEventListener('click', () => {
    session.saveNow(state, renderer, uiFlags());
    session.restoreNextLoad();
    window.location.reload();
  });
  $('update-dismiss').addEventListener('click', () => {
    $('update-banner').hidden = true;
  });
}

// Exposed deliberately: it lets a user inspect or script the scene from the
// browser console, and it is how the render state is debugged.
window.sbfsem = {
  get renderer() { return renderer; },
  /** What the render options' controls say, completed and clamped (the placements audit, 2.192.0). */
  readRender: () => readControls(),
  /** What Display & context holds, as a saved view keeps it (the same audit). */
  readDisplay: () => display?.snapshot() ?? null,
  /** This tab's builds under way, one per cell, and its id to the server (2.169.0), for the browser check. */
  builds: () => ({ count: cellBuilds.count, keys: [...cellBuilds.byKey.keys()], page: PAGE_ID }),
  /** The minute check of the cells against Viking (2.158.0): its timing, for the browser check. */
  vikingPoll,
  /** Settings → Volume alignment (2.113.0): its panel, and its view's renderer once opened. */
  get alignment() { return settings?.alignment ?? null; },
  // The Save and Open windows' file browsers (2.98.0), for the browser checks.
  saveBrowser: () => fileBrowsers().saveBrowser,
  openBrowser: () => fileBrowsers().openBrowser,
  get shifts() { return shifts; },
  get moves() { return moves; },
  get compare() { return compare; },
  /** The copy of the person's named renders and saved Looks kept on the server (2.119.0). */
  serverCopy,
  /** The 3D render's error map (2.82.0). */
  get errorMap() { return errorMap; },
  get network() { return network; },
  /** Display → Mark damaged sections: whether it is on, and the answers held, by cell key. */
  damaged() { return { on: damagedOn, answers: Object.fromEntries(damagedCache) }; },
  state,
  api,
  history() {
    return {
      undo: undoStack.map((e) => e.snap.camera?.position?.map((v) => +v.toFixed(1))),
      redo: redoStack.map((e) => e.snap.camera?.position?.map((v) => +v.toFixed(1))),
    };
  },
  /** How many entries each per-cell cache holds, for finding one that is not emptied. */
  cacheInfo() {
    return {
      meshes: meshCache.size, meshNumbers: meshCache.weight,
      keptExtras: keptExtras.size, keptExtraNumbers: keptExtras.weight,
      skeletons: skeletonCache.size, nodes: nodesCache.size,
      edges: edgesCache.size, outlines: outlinesCache.size, annotationWires: annoWireCache.size,
      damaged: damagedCache.size,
    };
  },
  sceneInfo() {
    const box = renderer.bounds;
    return {
      visible: [...renderer.meshes.entries()]
        .filter(([, o]) => o.visible).map(([k]) => k),
      hidden: [...renderer.meshes.entries()]
        .filter(([, o]) => !o.visible).map(([k]) => k),
      bounds: box.isEmpty() ? null : { min: box.min.toArray(), max: box.max.toArray() },
      camera: renderer.camera.position.toArray(),
      target: renderer.controls.target.toArray(),
    };
  },
};

// A step of start-up that throws (a link's cell that will not load, a panel that
// fails to build) said nothing: the page just sat there, half wired.
boot().catch((error) => {
  console.error('start-up failed:', error);
  fail(error);
});
