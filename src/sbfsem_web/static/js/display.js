// The Display & context panel: everything RenderApp's "Plot" tab could do.
//
// Camera by typed numbers rather than by dragging (azimuth/elevation in the
// MATLAB `view(az, el)` convention, so a figure angle written in a methods
// section reproduces exactly), axis limits as a real crop, surface finish,
// colormaps with a colorbar, a micron scale bar, and the volume context the
// MATLAB app drew: the fitted INL/GCL boundary sheets and the vasculature.

import { byId } from './windowlookup.js';
import {
  DEFAULT_COLORMAP, bandColors, colormapNames, colormapSample, isCustomGradient,
  isPreviewGradient, resolveColormap,
} from './colormaps.js';
import { RENDER_FIELDS } from './render-schema.js';
import { PER_VOLUME_KEYS } from './volumedisplay.js';
import { privateChipText } from './alignment.js';
import {
  PLACE_RIGHT_TEXT, applyPlacement, isScaled, nativeLength, normalizePlacement, numberText, placementText,
  readPlacement, samePlacement, savedPlacements, scaledChipText, translationOnto, withTranslation,
} from './placement.js';
import { helpNow, helpOn } from './helphover.js';

// Display & context may be in a window of its own (2.110.0): its controls are looked up there too.
const $ = byId;

/** A context request's flattening as one string ('' for none): what a loaded sheet is kept by. */
export function flatTag(flat) {
  if (!flat || !flat.ipl_flatten) return '';
  // The grid the request names (the volume-alignment plan's stage 3), only when it names one.
  const grid = flat.ipl_grid ? `:${flat.ipl_grid}` : '';
  return `flat:${flat.ipl_flatten_by ?? 'warp'}:${flat.ipl_method ?? ''}${grid}`;
}

/**
 * Camera azimuth/elevation in MATLAB's convention.
 *
 * `view(az, el)`: az is measured from the -Y axis, positive counterclockwise
 * about +Z; el is the angle above the XY plane. The MATLAB default 3-D view
 * is (-37.5, 30), and typing that here reproduces it.
 */
export function cameraAngles(renderer) {
  const offset = renderer.camera.position.clone().sub(renderer.controls.target);
  const r = offset.length();
  if (r < 1e-9) return { azimuth: 0, elevation: 0, distance: 0 };
  const elevation = Math.asin(Math.max(-1, Math.min(1, offset.z / r)));
  const azimuth = Math.atan2(-offset.x, -offset.y);
  return {
    azimuth: (azimuth * 180) / Math.PI,
    elevation: (elevation * 180) / Math.PI,
    distance: r,
  };
}

export function setCameraAngles(renderer, { azimuth, elevation, distance }) {
  const current = cameraAngles(renderer);
  const az = ((azimuth ?? current.azimuth) * Math.PI) / 180;
  const el = ((elevation ?? current.elevation) * Math.PI) / 180;
  const r = Math.max(distance ?? current.distance, 1e-6);
  const target = renderer.controls.target;
  renderer.camera.up.set(0, 0, 1);
  renderer.camera.position.set(
    target.x - r * Math.sin(az) * Math.cos(el),
    target.y - r * Math.cos(az) * Math.cos(el),
    target.z + r * Math.sin(el),
  );
  renderer._syncControlsUp();
  renderer.camera.updateProjectionMatrix();
  renderer.controls.update();
}

/**
 * A number box's value, or null when it is blank or not a number.
 *
 * `Number('')` is 0, a value; a blank box means "no value", which is what the
 * fallbacks (keep the current angle, use the scene's extent) are for.
 */
export function readNumber(text) {
  const raw = String(text ?? '').trim();
  if (raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

/** How far from the Z axis the camera may sit and still be "looking down Z" (degrees). */
const TWO_D_TOLERANCE_DEG = 0.5;

/**
 * Whether a view is the 2D view the 2D checkbox makes: orthographic, looking
 * straight along the section axis (from either end).  `offset` is the camera's
 * position relative to its orbit target.
 */
export function isTwoDView(offset, orthographic) {
  if (!orthographic) return false;
  const r = Math.hypot(offset[0], offset[1], offset[2]);
  if (!(r > 0)) return false;
  return Math.abs(offset[2]) / r >= Math.cos((TWO_D_TOLERANCE_DEG * Math.PI) / 180);
}

/** 1, 2 or 5 times a power of ten -- the lengths a scale bar is allowed. */
function niceLength(raw) {
  const power = 10 ** Math.floor(Math.log10(raw));
  for (const step of [1, 2, 5]) {
    if (raw <= step * power) return step * power;
  }
  return 10 * power;
}

/**
 * A micron scale bar over the viewport.
 *
 * Recomputed every frame from the camera, because a perspective view has no
 * single scale: this is the scale in the plane through the orbit target,
 * which is the plane the user is looking at and measuring against.
 */
export class ScaleBar {
  /**
   * `scaled()` lists the volumes in view whose placement scales them (2.89.0): `{ name,
   * placement }` each.  The bar is in the scene's µm; for each of those it says how long it is
   * in that volume's own µm, along the bar.
   */
  constructor(renderer, element, { scaled = () => [] } = {}) {
    this.renderer = renderer;
    this.el = element;
    this.scaled = scaled;
    this.visible = false;
    this.fixedLength = null;
    this._raf = null;
  }

  setVisible(on) {
    this.visible = !!on;
    this.el.hidden = !on;
    if (on) this._loop();
    else if (this._raf) { cancelAnimationFrame(this._raf); this._raf = null; }
  }

  /** null follows the zoom; a number pins the bar to that many microns. */
  setLength(um) {
    this.fixedLength = um && um > 0 ? Number(um) : null;
  }

  _loop = () => {
    if (!this.visible) return;
    this.update();
    this._raf = requestAnimationFrame(this._loop);
  };

  update() {
    const perPixel = this.renderer.micronsPerPixel();
    if (!perPixel || !Number.isFinite(perPixel)) return;
    // Aim for a quarter of the viewport, then round to a legible length.
    const target = perPixel * this.renderer.container.clientWidth * 0.25;
    const microns = this.fixedLength ?? niceLength(target);
    const pixels = microns / perPixel;
    if (!Number.isFinite(pixels) || pixels <= 0) return;
    this.el.style.width = `${Math.round(pixels)}px`;
    const length = (um) => (um >= 1 ? `${+um.toFixed(2)} µm` : `${Math.round(um * 1000)} nm`);
    let label = length(microns);
    const scaled = this.scaled?.() || [];
    if (scaled.length) {
      // A scaled volume's own µm along the bar: the screen's right in the scene's frame.
      const right = this.renderer.viewAxes?.()?.right || [1, 0, 0];
      label += scaled.map((v) => ` · ${v.name} ${length(nativeLength(v.placement, microns, right))}`).join('');
    }
    if (this.el.dataset.label !== label) {
      this.el.dataset.label = label;
      this.el.textContent = label;
      helpOn(this.el, scaled.length
        ? 'The bar in the scene\'s µm, then in the own µm of each volume a placement scales, along the bar'
        : '');
    }
  }
}

/** Past this many levels the bands are too narrow to see and the bar is drawn smooth. */
const COLORBAR_MAX_BANDS = 64;

/**
 * The CSS background of the colorbar for a map as the meshes are colored by it.
 *
 * With Levels at 8 the meshes are painted in 8 flat bands, so the bar is 8 flat
 * blocks: a smooth gradient there misread banded data by up to half the range
 * (129/255 at 4 levels).  Above `COLORBAR_MAX_BANDS` the bands are narrower than
 * a pixel or two and the bar is the smooth sampling it always was.
 */
export function colorbarGradient(map, levels, invert) {
  const rgb = (c) => `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
  const n = Math.max(2, Math.min(256, Math.round(levels) || 256));
  const stops = [];
  if (n <= COLORBAR_MAX_BANDS) {
    bandColors(map, n, invert).forEach((c, i) => {
      // A hard edge: this block ends where the next begins.
      stops.push(`${rgb(c)} ${((i / n) * 100).toFixed(3)}%`, `${rgb(c)} ${(((i + 1) / n) * 100).toFixed(3)}%`);
    });
  } else {
    for (let i = 0; i < COLORBAR_MAX_BANDS; i += 1) {
      const t = i / (COLORBAR_MAX_BANDS - 1);
      stops.push(`${rgb(colormapSample(map, invert ? 1 - t : t))} ${(t * 100).toFixed(1)}%`);
    }
  }
  return `linear-gradient(to right, ${stops.join(',')})`;
}

/** The colormap legend, drawn from the same table the meshes are colored by. */
export class Colorbar {
  constructor(renderer, element) {
    this.renderer = renderer;
    this.el = element;
  }

  setVisible(on) {
    this.el.hidden = !on;
    if (on) this.update();
  }

  update() {
    if (this.el.hidden) return;
    const { map, invert, levels } = this.renderer.colormap;
    const bar = this.el.querySelector('.cbar-gradient');
    if (bar) bar.style.background = colorbarGradient(map, levels, invert);
  }
}

/**
 * Binds the Display & context panel.
 *
 * Everything here is a view concern: nothing re-fetches a neuron, so a
 * material or a colormap change is instant and never invalidates a mesh.
 */
export class DisplayPanel {
  /**
   * `flatParams(source)`: what a context sheet's request adds while the view is
   * flattened on the IPL ({} when it is not); `onFlatten(on)`: Flatten IPL was
   * ticked or unticked (the page owns the choice and draws the cells again);
   * `hasBoundary(source)`: whether a volume has IPL boundary markers.
   */
  /**
   * `onPlacement(source, placement)` (2.89.0): a volume's placement was set here (typed, Side by
   * side, Align selected somas, a restore); the page keeps it as this person's for the volume and
   * draws it everywhere.  Null forgets theirs (the volume's own for everyone again).  Without it
   * the panel places the volume in its own renderer.  `placementFrom(source)` says whose the
   * placement drawn is: 'mine', 'volume' or 'identity'.  `mayPlace(source)` (2.92.0): whether
   * this person may place the volume (Review on it in Viking, or a site admin); one they may
   * not is listed where its own placement puts it, with no boxes.
   */
  constructor({ renderer, api, state, onChange = () => {}, onStatus = () => {},
    flatParams = () => ({}), onFlatten = () => {}, hasBoundary = () => true,
    onPlacement = null, placementFrom = () => 'mine', mayPlace = () => true }) {
    this.renderer = renderer;
    this.api = api;
    this.state = state;
    this.onChange = onChange;
    this.onStatus = onStatus;
    this.flatParams = flatParams;
    this.onFlatten = onFlatten;
    this.hasBoundary = hasBoundary;
    this.onPlacement = onPlacement;
    this.placementFrom = placementFrom;
    this.mayPlace = mayPlace;
    this._openPlacements = new Set();   // volumes whose Turn, Scale and Anchor rows are open
    this.scaleBar = new ScaleBar(renderer, $('scale-bar'), { scaled: () => this.scaledInView() });
    this.colorbar = new Colorbar(renderer, $('colorbar'));
    this.contextLoaded = new Map(); // key -> source it was loaded for
    this.contextFlat = new Map();   // key -> the flattening it was loaded with ('' for none)
    this._contextRun = 0;           // the latest restore() that carried the context sheets
    this.holdLimits = false;
    this._bind();
  }

  _bind() {
    // -- display options --------------------------------------------------
    $('opt-invert').addEventListener('change', (e) => {
      this.renderer.setInverted(e.target.checked);
      this.onChange();
    });
    $('opt-flipz').addEventListener('change', (e) => {
      this.renderer.setFlipZ(e.target.checked);
      this.onChange();
    });
    $('opt-2d').addEventListener('change', (e) => {
      // MATLAB's 2D: look straight down the section axis, orthographic, so
      // what you measure on screen is what the section plane holds.
      if (e.target.checked) {
        // The camera passes through states that are not 2D on the way; the
        // box must not unlatch itself from them.
        this._enteringTwoD = true;
        try {
          $('ortho').checked = true;
          this.renderer.setOrthographic(true);
          this.renderer.setViewpoint('xy1');
        } finally {
          this._enteringTwoD = false;
        }
      }
      this.onChange();
    });
    // The box says what the view is: it lets go when the view leaves 2D
    // (an orbit, another viewpoint, perspective), instead of staying ticked
    // over a view that no longer is.
    this.renderer.controls.addEventListener('change', () => this.syncTwoD());

    // -- colormap ---------------------------------------------------------
    const colormapSelect = $('opt-colormap');
    // The MATLAB RenderApp menu, same names and order, Spectral first as it
    // opened with, then the shared library's gradients (starred).
    this.refreshColormapMenu();
    colormapSelect.value = DEFAULT_COLORMAP;
    const applyColormap = () => {
      this.renderer.setColormap({
        map: colormapSelect.value,
        levels: Number($('opt-levels').value) || 256,
        invert: $('opt-cmap-invert').checked,
      });
      this.colorbar.update();
      this.onChange();
    };
    this._applyColormap = applyColormap;
    colormapSelect.addEventListener('change', applyColormap);
    $('opt-levels').addEventListener('change', applyColormap);
    $('opt-cmap-invert').addEventListener('change', applyColormap);
    $('opt-colorbar').addEventListener('change', (e) => {
      this.colorbar.setVisible(e.target.checked);
      this.onChange();
    });

    // -- scale bar --------------------------------------------------------
    $('opt-scalebar').addEventListener('change', (e) => {
      this.scaleBar.setVisible(e.target.checked);
      this.onChange();
    });
    $('opt-scalebar-um').addEventListener('change', (e) => {
      this.scaleBar.setLength(Number(e.target.value));
      this.scaleBar.update();
      this.onChange();
    });

    // -- context surfaces -------------------------------------------------
    for (const [id, key] of [['ctx-inl', 'INL'], ['ctx-gcl', 'GCL']]) {
      $(id).addEventListener('change', () => this._toggleBoundary(key, $(id)));
    }
    $('ctx-vessels').addEventListener('change', () => this._toggleVessels($('ctx-vessels')));
    // Flatten IPL: one choice for the whole view, its help the schema's.
    const flatten = $('ctx-flatten');
    const help = RENDER_FIELDS.find((f) => f.key === 'ipl_flatten')?.help;
    if (help) $('ctx-flatten-field').dataset.help = help;
    flatten.addEventListener('change', () => this.onFlatten(flatten.checked));
    this.syncFlatten(false);
    $('ctx-opacity').addEventListener('input', (e) => {
      const opacity = Number(e.target.value);
      for (const key of this.contextLoaded.keys()) {
        this.renderer.setContextStyle(key, { opacity });
      }
      this.onChange();
    });

    // -- viewpoint --------------------------------------------------------
    $('cam-apply').addEventListener('click', () => {
      // A blank box keeps that part of the view as it is.
      setCameraAngles(this.renderer, {
        azimuth: readNumber($('cam-az').value) ?? undefined,
        elevation: readNumber($('cam-el').value) ?? undefined,
        distance: readNumber($('cam-dist').value) || undefined,
      });
      this.onChange();
    });
    $('cam-read').addEventListener('click', () => this.readCamera());

    // -- axis limits ------------------------------------------------------
    $('lim-apply').addEventListener('click', () => this._applyLimits());
    $('lim-reset').addEventListener('click', () => {
      this.renderer.setClipBox(null);
      this.holdLimits = false;
      $('lim-hold').checked = false;
      this.readLimits();
      this.onChange();
    });
    $('lim-read').addEventListener('click', () => this.readLimits());
    $('lim-hold').addEventListener('change', (e) => { this.holdLimits = e.target.checked; });

    // -- volume offsets ---------------------------------------------------
    $('vol-arrange')?.addEventListener('click', () => this.arrangeSideBySide());
    $('vol-align')?.addEventListener('click', () => this.alignSelectedSomas());
    $('vol-reset')?.addEventListener('click', () => this.resetVolumeOffsets());
  }

  /**
   * Unticks 2D once the camera is no longer looking down Z in orthographic.
   * The camera's change events call it; so does whoever has just decided the
   * camera after a `restore()` (it cannot judge the box itself: the camera it
   * was saved with is put back later).
   */
  syncTwoD() {
    const box = $('opt-2d');
    if (!box?.checked || this._enteringTwoD) return;
    const offset = this.renderer.camera.position.clone().sub(this.renderer.controls.target);
    if (!isTwoDView([offset.x, offset.y, offset.z], this.renderer.camera.isOrthographicCamera)) {
      box.checked = false;
    }
  }

  // -- volume placements --------------------------------------------------
  // Cells from several volumes share one scene, each in its own frame; a placement
  // (placement.js: Move, Turn, Scale about an Anchor, 2.89.0; Move alone before)
  // puts whole volumes side by side, over one another, or turned and scaled to
  // compare homologous cells across species.  Display only: no mesh is built again
  // and every measurement stays in the volume's own µm.

  _volumeName(source) {
    return this.state.volumes?.find((v) => v.name === source)?.display_name || source;
  }

  /** Volumes with cells in the scene, in load order. */
  _sourcesInScene() {
    const sources = [];
    for (const r of this.state.neurons.values()) {
      if (!sources.includes(r.source)) sources.push(r.source);
    }
    return sources;
  }

  /**
   * Set one volume's placement, through the page when it keeps them.  False where it was not:
   * a placement that does not read, or a volume this person may not place (forgetting theirs
   * is always allowed).
   */
  _setPlacement(source, placement) {
    const p = placement === null ? null : normalizePlacement(placement);
    if (placement !== null && (!p || !this.mayPlace(source))) return false;
    if (this.onPlacement) this.onPlacement(source, p);
    else this.renderer.setPlacement(source, p);
    return true;
  }

  /** The volumes in view whose placement scales them: `{ name, placement }` each. */
  scaledInView() {
    return this._sourcesInScene()
      .map((source) => ({ name: this._volumeName(source), placement: this.renderer.placement(source) }))
      .filter((v) => isScaled(v.placement));
  }

  /** The viewport's chip while a volume in view is scaled: "scaled ×(1, 1, 1.4)". */
  refreshScaledChip() {
    const chip = $('scaled-chip');
    if (!chip) return;
    const entries = this._sourcesInScene()
      .map((source) => ({ name: this._volumeName(source), placement: this.renderer.placement(source) }));
    const text = scaledChipText(entries);
    chip.hidden = !text;
    if (text && chip.dataset.text !== text) {
      chip.dataset.text = text;
      chip.textContent = text;
    }
    // A volume in view drawn with this admin's own placement (Save for me only, 2.188.0).
    const own = $('private-chip');
    if (own) {
      const mine = privateChipText(this.state.volumes, this._sourcesInScene());
      own.hidden = !mine;
      if (own.textContent !== mine) own.textContent = mine;
    }
    if (this.scaleBar.visible) this.scaleBar.update();
  }

  /** What the old name did: the rows of the Volumes group, and the chip. */
  refreshVolumeOffsets() { this.refreshPlacements(); }

  /**
   * One block per volume in the scene: its Move boxes, and its Turn, Scale and Anchor
   * boxes under "Turn and scale" (open by itself where the volume is turned or scaled).
   * A volume this person may not place (2.92.0) is a line saying where it is drawn, with
   * no boxes; Side by side and Align selected somas need every volume in view placeable.
   * The group hides with one volume in its own frame, and when nothing in view is placed
   * and nothing may be.
   */
  refreshPlacements() {
    const host = $('vol-offsets');
    if (!host) return;
    const sources = this._sourcesInScene();
    const placed = sources.some((source) => this.renderer.placements.has(source));
    const mine = sources.filter((source) => this.mayPlace(source));
    const group = $('vol-group');
    if (group) group.hidden = (sources.length < 2 && !placed) || (!mine.length && !placed);
    host.replaceChildren(...sources.map((source) => (this.mayPlace(source)
      ? this._placementBlock(source) : this._fixedLine(source))));
    const all = sources.length > 0 && mine.length === sources.length;
    for (const id of ['vol-arrange', 'vol-align']) {
      const button = $(id);
      if (button) button.hidden = !all;
    }
    const reset = $('vol-reset');
    if (reset) reset.hidden = !mine.length;
    const note = $('vol-right');
    if (note) {
      note.hidden = all;
      note.textContent = all ? '' : `${PLACE_RIGHT_TEXT}: ${mine.length ? 'the others are' : 'each is'} `
        + 'drawn where its own placement puts it.';
    }
    this.refreshScaledChip();
  }

  /** A volume this person may not place: its name, and where its own placement draws it. */
  _fixedLine(source) {
    const name = this._volumeName(source);
    const p = this.renderer.placement(source);
    const from = this.placementFrom(source);
    const block = document.createElement('div');
    block.className = 'vol-block vol-fixed';
    block.dataset.source = source;
    const head = document.createElement('div');
    head.className = 'vol-head';
    const label = document.createElement('span');
    label.className = 'vol-name';
    label.textContent = name;
    const where = document.createElement('span');
    where.className = 'vol-from';
    where.textContent = from === 'volume' ? `everyone’s: ${placementText(p)}` : 'its own frame';
    block.dataset.help = `${name} is drawn ${from === 'volume'
      ? `where its placement for everyone puts it (${placementText(p)}), set in Settings → Volume alignment`
      : 'in its own frame'}. ${PLACE_RIGHT_TEXT}.`;
    head.append(label, where);
    block.append(head);
    return block;
  }

  _placementBlock(source) {
    const name = this._volumeName(source);
    const p = this.renderer.placement(source);
    const from = this.placementFrom(source);
    const block = document.createElement('div');
    block.className = 'vol-block';
    block.dataset.source = source;
    const head = document.createElement('div');
    head.className = 'vol-head';
    const label = document.createElement('span');
    label.className = 'vol-name';
    label.textContent = name;
    helpOn(label, `${source}: ${placementText(p)}`);
    const whose = document.createElement('span');
    whose.className = 'vol-from';
    whose.textContent = from === 'mine' ? 'yours' : from === 'volume' ? 'everyone’s' : '';
    whose.dataset.help = from === 'mine'
      ? `You placed ${name} by hand: this browser keeps your placement for it, in every tab, over the volume’s own.`
      : from === 'volume'
        ? `${name}’s own placement, set for everyone by a site admin in Settings → Volume alignment. Change a box to place it your own way, in this browser.`
        : '';
    head.append(label, whose);
    const turnsOrScales = p.r.some((v) => v !== 0) || isScaled(p) || p.anchor.some((v) => v !== 0);
    const open = this._openPlacements.has(source) || turnsOrScales;
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'vol-more';
    more.textContent = open ? 'Fewer' : 'Turn and scale';
    more.dataset.help = 'Turn and scale this volume about an anchor point, as well as move it: for display, to compare homologous cells (a scale other than 1 is said on the view and its scale bar).';
    more.addEventListener('click', () => {
      if (this._openPlacements.has(source) || turnsOrScales) this._openPlacements.delete(source);
      else this._openPlacements.add(source);
      if (turnsOrScales && open) {
        this.onStatus(`${name} is turned or scaled: its Turn and Scale boxes stay open until they are 0 and 1`);
      }
      this.refreshPlacements();
    });
    head.append(more);
    if (from === 'mine') {
      const back = document.createElement('button');
      back.type = 'button';
      back.className = 'vol-back';
      back.textContent = '↺';
      back.dataset.help = `Forget your placement of ${name}: it goes back to the volume’s own (its own frame, unless one was set for everyone).`;
      back.addEventListener('click', () => {
        this._setPlacement(source, null);
        this.refreshPlacements();
        this.onChange();
        this.onStatus(`${name} is back to its own placement: ${placementText(this.renderer.placement(source))}`);
      });
      head.append(back);
    }
    block.append(head);
    const rows = [['t', 'Move', 'µm', '1', `shift of everything from ${name}, in microns`]];
    if (open) {
      rows.push(
        ['r', 'Turn', '°', '5', `turn of ${name} about its anchor, in degrees: about X, then Y, then Z, the fixed axes`],
        ['s', 'Scale', '×', '0.1', `scale of ${name} along its own axis, about its anchor: 1 is its own size; a negative one mirrors it`],
        ['anchor', 'Anchor', 'µm', '1', `of the point ${name} turns and scales about, in its own frame (µm)`],
      );
    }
    for (const [part, title, unit, step, help] of rows) {
      const row = document.createElement('div');
      row.className = 'vol-row';
      row.dataset.part = part;
      const what = document.createElement('span');
      what.className = 'vol-part';
      what.textContent = `${title} ${unit}`;
      row.append(what);
      ['X', 'Y', 'Z'].forEach((axis, i) => {
        const field = document.createElement('label');
        field.className = 'field';
        field.append(document.createTextNode(`${axis} `));
        const input = document.createElement('input');
        input.type = 'number';
        input.step = step;
        input.dataset.part = part;
        input.dataset.axis = String(i);
        input.value = numberText(p[part][i]).replace('−', '-');
        input.dataset.help = `${axis} ${help}`;
        input.addEventListener('change', () => this._typed(source, part, i, input));
        field.append(input);
        row.append(field);
      });
      if (part === 'anchor') {
        const center = document.createElement('button');
        center.type = 'button';
        center.textContent = 'Center';
        center.dataset.help = `Put the anchor at the middle of ${name}’s cells in this view, so a turn or a scale keeps them where they are.`;
        center.addEventListener('click', () => this._centerAnchor(source));
        row.append(center);
      }
      block.append(row);
    }
    return block;
  }

  /** A typed box: the volume's placement with that one number changed. */
  _typed(source, part, i, input) {
    const now = this.renderer.placement(source);
    const raw = String(input.value).trim();
    const fallback = part === 's' ? 1 : 0;
    const value = raw === '' ? fallback : Number(raw);
    const next = { ...now, [part]: now[part].map((v, j) => (j === i ? value : v)) };
    const { placement, problems } = readPlacement(next);
    if (!placement) {
      this.onStatus(`${this._volumeName(source)} not placed: ${problems.join('; ')}`, 'error');
      input.value = numberText(now[part][i]).replace('−', '-');
      return;
    }
    if (part === 'anchor') {
      // A new anchor leaves the volume where it is: the move takes up what it would shift.
      placement.t = translationOnto(placement, placement.anchor, applyPlacement(now, placement.anchor));
    }
    this._setPlacement(source, placement);
    this.refreshPlacements();
    this.onChange();
  }

  /** The anchor at the middle of the volume's cells, the volume left where it is. */
  _centerAnchor(source) {
    const box = this.renderer.sourceBounds(source);
    if (!box) {
      this.onStatus(`No cell of ${this._volumeName(source)} is drawn to take the middle of`, 'error');
      return;
    }
    const now = this.renderer.placement(source);
    const anchor = [0, 1, 2].map((i) => Math.round(((box.min[i] + box.max[i]) / 2) * 1000) / 1000);
    const next = { ...now, anchor };
    next.t = translationOnto(next, anchor, applyPlacement(now, anchor));
    this._setPlacement(source, next);
    this.refreshPlacements();
    this.onChange();
  }

  /** Line the volumes up along X, centered on the first in Y and Z (each as turned and scaled). */
  arrangeSideBySide() {
    if (!this._mayPlaceAll(this._sourcesInScene())) return;
    const boxes = this._sourcesInScene()
      .map((source) => ({ source, box: this.renderer.placedBounds(source) }))
      .filter((b) => b.box);
    if (boxes.length < 2) {
      this.onStatus('Load cells from two or more volumes first', 'error');
      return;
    }
    const width = Math.max(...boxes.map(({ box }) => box.max[0] - box.min[0]));
    const gap = Math.max(width * 0.15, 5);
    const center = (box, i) => (box.min[i] + box.max[i]) / 2;
    const [first, ...rest] = boxes;
    this._setPlacement(first.source, withTranslation(this.renderer.placement(first.source), [0, 0, 0]));
    let cursor = first.box.max[0];
    for (const { source, box } of rest) {
      const dx = cursor + gap - box.min[0];
      this._setPlacement(source, withTranslation(this.renderer.placement(source), [
        dx, center(first.box, 1) - center(box, 1), center(first.box, 2) - center(box, 2),
      ]));
      cursor = box.max[0] + dx;
    }
    this.refreshPlacements();
    this.renderer.resetView();
    this.onChange();
    this.onStatus(`${boxes.length} volumes side by side along X, ${Math.round(gap)} µm apart; `
      + `${this._volumeName(first.source)} stays where its turn and scale put it`);
  }

  /** Put the soma of each selected cell on the soma of the first selected one. */
  alignSelectedSomas() {
    const selected = [...this.state.neurons.values()]
      .filter((r) => this.state.selection.has(r.key) && r.summary?.soma_xyz_um);
    const bySource = new Map();
    for (const r of selected) if (!bySource.has(r.source)) bySource.set(r.source, r);
    const anchor = selected[0];
    if (!anchor || bySource.size < 2) {
      this.onStatus('Select one cell in each of two or more volumes first', 'error');
      return;
    }
    if (!this._mayPlaceAll([...bySource.keys()].filter((source) => source !== anchor.source))) return;
    const target = this.renderer.toWorld(anchor.summary.soma_xyz_um, anchor.source);
    if (this.renderer.flipZ) target[2] = -target[2];  // back to the unmirrored frame
    const moved = [];
    for (const [source, r] of bySource) {
      if (source === anchor.source) continue;
      const p = this.renderer.placement(source);
      this._setPlacement(source, withTranslation(p, translationOnto(p, r.summary.soma_xyz_um, target)));
      moved.push(`c${r.id} (${this._volumeName(source)})`);
    }
    this.refreshPlacements();
    this.onChange();
    this.onStatus(`Soma of ${moved.join(', ')} moved onto the soma of c${anchor.id} `
      + `(${this._volumeName(anchor.source)})`);
  }

  /** Whether this person may place each of `sources`; the status line says which they may not. */
  _mayPlaceAll(sources) {
    const refused = sources.filter((source) => !this.mayPlace(source));
    if (!refused.length) return true;
    this.onStatus(`${refused.map((source) => this._volumeName(source)).join(', ')} not placed: `
      + `${PLACE_RIGHT_TEXT}`, 'error');
    return false;
  }

  /** Every volume in the scene back to its own placement (its own frame, unless one is set for everyone). */
  resetVolumeOffsets() {
    for (const source of this._sourcesInScene()) this._setPlacement(source, null);
    for (const source of [...this.renderer.placements.keys()]) {
      if (!this.onPlacement) this.renderer.setPlacement(source, null);
    }
    this.refreshPlacements();
    this.onChange();
    this.onStatus('Every volume is back to its own placement');
  }

  /** Copy the live camera into the typed fields. */
  readCamera() {
    const { azimuth, elevation, distance } = cameraAngles(this.renderer);
    $('cam-az').value = azimuth.toFixed(1);
    $('cam-el').value = elevation.toFixed(1);
    $('cam-dist').value = distance.toFixed(1);
  }

  /** Copy the scene's extent (or the active crop) into the typed fields. */
  readLimits() {
    const box = this.renderer.clipBox || this.renderer.sceneBounds();
    if (!box) return;
    const ids = [['lim-x0', 'lim-x1'], ['lim-y0', 'lim-y1'], ['lim-z0', 'lim-z1']];
    ids.forEach(([lo, hi], axis) => {
      $(lo).value = box.min[axis].toFixed(1);
      $(hi).value = box.max[axis].toFixed(1);
    });
  }

  _applyLimits() {
    // A blank limit is the scene's own extent on that side.
    const num = (id, fallback) => readNumber($(id).value) ?? fallback;
    const scene = this.renderer.sceneBounds();
    if (!scene) return;
    const min = [num('lim-x0', scene.min[0]), num('lim-y0', scene.min[1]),
      num('lim-z0', scene.min[2])];
    const max = [num('lim-x1', scene.max[0]), num('lim-y1', scene.max[1]),
      num('lim-z1', scene.max[2])];
    for (let i = 0; i < 3; i += 1) {
      if (max[i] <= min[i]) {
        this.onStatus('Axis limits need max above min', 'error');
        return;
      }
    }
    this.renderer.setClipBox({ min, max });
    this.onChange();
  }

  /** Re-list the Map menu: the MATLAB maps, then the library's gradients. */
  refreshColormapMenu() {
    const select = $('opt-colormap');
    if (!select) return;
    const keep = select.value;
    const names = colormapNames();
    select.replaceChildren(...names.map((name) => new Option(
      name === DEFAULT_COLORMAP ? `${name} (default)`
        : isCustomGradient(name) ? `${name} ★` : name,
      name,
    )));
    select.value = names.includes(keep) ? keep : DEFAULT_COLORMAP;
  }

  /** The name the Map menu shows. */
  currentMap() {
    return $('opt-colormap').value || DEFAULT_COLORMAP;
  }

  /** Select a map in the menu and apply it, as the user choosing it would. */
  useMap(name) {
    const select = $('opt-colormap');
    if (![...select.options].some((o) => o.value === name)) this.refreshColormapMenu();
    select.value = resolveColormap(name);
    this._applyColormap?.();
  }

  async _toggleBoundary(layer, checkbox) {
    const key = `boundary:${layer}`;
    if (!checkbox.checked) {
      this.renderer.setContextStyle(key, { visible: false });
      return;
    }
    if (this._loadedAsShown(key)) {
      this.renderer.setContextStyle(key, { visible: true });
      return;
    }
    // Pinned before the request. A session restore can switch volume while
    // the sheet is in flight, and a sheet fetched for one volume must never be
    // recorded as another's -- that put Inferior Monkey's INL over RC1 cells.
    // The flattening too: the box can be ticked while the sheet is on its way.
    const source = this.state.source;
    const flat = this.flatParams(source);
    checkbox.disabled = true;
    let mesh;
    try {
      mesh = await this.api.boundaryMesh(source, layer, 2, flat);
    } catch (error) {
      checkbox.checked = false;
      this._dropStale(key);
      this.onStatus(error?.detail || `No ${layer} boundary for this volume`, 'error');
      return;
    } finally {
      checkbox.disabled = false;
    }
    if (this.state.source !== source || flatTag(this.flatParams(source)) !== flatTag(flat)) {
      return this._toggleBoundary(layer, checkbox);
    }
    this.renderer.setContextMesh(key, mesh, {
      color: layer === 'INL' ? '#7f8fd6' : '#9b7fd6',
      opacity: Number($('ctx-opacity').value),
      source,
    });
    this.contextLoaded.set(key, source);
    this.contextFlat.set(key, flatTag(flat));
    // Unticked while it was in flight (or undone): loaded, but not shown.
    if (!checkbox.checked) this.renderer.setContextStyle(key, { visible: false });
  }

  async _toggleVessels(checkbox) {
    const key = 'vessels';
    if (!checkbox.checked) {
      this.renderer.setContextStyle(key, { visible: false });
      return;
    }
    if (this._loadedAsShown(key)) {
      this.renderer.setContextStyle(key, { visible: true });
      return;
    }
    const source = this.state.source; // pinned, as in _toggleBoundary
    const flat = this.flatParams(source);
    checkbox.disabled = true;
    this.onStatus('Loading blood vessels…');
    let mesh;
    try {
      mesh = await this.api.vesselMesh(source, flat);
    } catch (error) {
      checkbox.checked = false;
      this._dropStale(key);
      this.onStatus(error?.detail || String(error?.message || error), 'error');
      return;
    } finally {
      checkbox.disabled = false;
    }
    if (this.state.source !== source || flatTag(this.flatParams(source)) !== flatTag(flat)) {
      return this._toggleVessels(checkbox);
    }
    if (!mesh.n_faces) {
      checkbox.checked = false;
      this.onStatus('This volume has no traced blood vessels', 'error');
      return;
    }
    this.renderer.setContextMesh(key, mesh, {
      color: '#c0392b', opacity: Number($('ctx-opacity').value), source,
    });
    this.contextLoaded.set(key, source);
    this.contextFlat.set(key, flatTag(flat));
    // Unticked while it was in flight (or undone): loaded, but not shown.
    if (!checkbox.checked) this.renderer.setContextStyle(key, { visible: false });
    this.onStatus('Blood vessels loaded');
  }

  /** Drop context loaded for a volume the user has left. */
  volumeChanged() {
    for (const [key, source] of [...this.contextLoaded]) {
      if (source === this.state.source) continue;
      this.renderer.removeContextMesh(key);
      this.contextLoaded.delete(key);
      this.contextFlat.delete(key);
      const box = { 'boundary:INL': 'ctx-inl', 'boundary:GCL': 'ctx-gcl', vessels: 'ctx-vessels' }[key];
      if (box && $(box)) $(box).checked = false;
    }
    this.syncFlatten($('ctx-flatten').checked);
  }

  /** Whether the sheet `key` on the renderer is this volume's, flattened as the view is now. */
  /**
   * Its new copy failed: a context mesh kept from before lies as the view was then (another
   * volume, flattened or not), so it is let go rather than left drawn in the wrong frame.
   */
  _dropStale(key) {
    if (!this.contextLoaded.has(key) || this._loadedAsShown(key)) return;
    this.renderer.removeContextMesh(key);
    this.contextLoaded.delete(key);
    this.contextFlat.delete(key);
  }

  _loadedAsShown(key) {
    return this.contextLoaded.get(key) === this.state.source
      && this.contextFlat.get(key) === flatTag(this.flatParams(this.state.source));
  }

  /**
   * The view was flattened or unflattened (or its depth method changed): the sheets
   * shown are fetched again as it now draws them, and the ones hidden are let go,
   * to be fetched so when next ticked.  Answers once the sheets fetched are drawn, so
   * the page says it is done only then (2.109.1: on production the cells were drawn
   * and "IPL no longer flattened" said while the INL and GCL sheets still lay flat).
   */
  flattenChanged() {
    const fetching = [];
    for (const [key, box, toggle] of [
      ['boundary:INL', 'ctx-inl', (el) => this._toggleBoundary('INL', el)],
      ['boundary:GCL', 'ctx-gcl', (el) => this._toggleBoundary('GCL', el)],
      ['vessels', 'ctx-vessels', (el) => this._toggleVessels(el)],
    ]) {
      if (!this.contextLoaded.has(key) || this._loadedAsShown(key)) continue;
      if ($(box)?.checked) {
        // A sheet says its own failure (`onStatus`); it never keeps the cells' redraw from ending.
        fetching.push(Promise.resolve(toggle($(box))).catch((error) => console.error(error)));
      } else {
        this.renderer.removeContextMesh(key);
        this.contextLoaded.delete(key);
        this.contextFlat.delete(key);
      }
    }
    return Promise.all(fetching);
  }

  /**
   * The Flatten IPL box as the page has it: ticked or not, and off (greyed, with the
   * reason) in a volume with no IPL boundary markers unless it is on, so it can
   * always be turned off.
   */
  syncFlatten(on) {
    const box = $('ctx-flatten');
    const field = $('ctx-flatten-field');
    if (!box) return;
    box.checked = !!on;
    const marked = this.hasBoundary(this.state.source);
    box.disabled = !on && !marked;
    field?.classList.toggle('inert', box.disabled);
    if (field) helpNow(field, box.disabled ? 'This volume has no IPL boundary markers' : '');
  }

  /** The lines under Flatten IPL: what Z is and each volume's thickness ([] hides them). */
  setFlattenNote(lines) {
    const note = $('ctx-flatten-note');
    if (!note) return;
    note.textContent = (lines || []).join('\n');
    note.hidden = !(lines && lines.length);
  }

  /** Everything the session should remember about the view. */
  snapshot() {
    // While the gradient editor previews, the renderer wears a private
    // '__preview' map that exists only in this tab; what a session or an undo
    // step should keep is the map the menu names.
    const colormap = { ...this.renderer.colormap };
    if (isPreviewGradient(colormap.map)) colormap.map = this.currentMap();
    return {
      invert: $('opt-invert').checked,
      flip_z: $('opt-flipz').checked,
      two_d: $('opt-2d').checked,
      colormap,
      colorbar: $('opt-colorbar').checked,
      scalebar: $('opt-scalebar').checked,
      scalebar_um: $('opt-scalebar-um').value,
      context: {
        inl: $('ctx-inl').checked,
        gcl: $('ctx-gcl').checked,
        vessels: $('ctx-vessels').checked,
        opacity: Number($('ctx-opacity').value),
      },
      clip_box: this.renderer.clipBox,
      hold_limits: this.holdLimits,
      // Every volume in the scene's placement, its own frame included, so a restore or an
      // undo puts back exactly these (2.89.0; `volume_offsets` before, the moves alone).
      volume_placements: Object.fromEntries(this._sourcesInScene()
        .map((source) => [source, this.renderer.placement(source)])),
      // Flip Z here was set under the per-volume rule (volumedisplay.js), so a
      // restore takes it as it is; a snapshot without this mark is older.
      per_volume: [...PER_VOLUME_KEYS],
    };
  }

  /**
   * Show what is kept per volume (Flip Z) for the volume the Volume menu
   * names, without counting as set by hand.  The caller saves the session.
   */
  applyPerVolume(values) {
    if (typeof values?.flip_z !== 'boolean') return;
    $('opt-flipz').checked = values.flip_z;
    this.renderer.setFlipZ(values.flip_z);
  }

  /**
   * Restore a snapshot; context meshes are re-fetched, not stored.
   *
   * Every field a snapshot carries is APPLIED, off as well as on: undo and
   * redo restore through here, and a restore that only switched things on could
   * not revert a crop, Hold, a volume shift or a context sheet (all four stayed
   * as they were when the earlier state had them off).  A field a snapshot does
   * not carry at all (a session saved before it existed) is left as it is.
   */
  async restore(saved) {
    if (!saved) return;
    const set = (id, value) => { if (value !== undefined && $(id)) $(id).checked = !!value; };
    set('opt-invert', saved.invert);
    set('opt-flipz', saved.flip_z);
    set('opt-2d', saved.two_d);
    this.renderer.setInverted(!!saved.invert);
    this.renderer.setFlipZ(!!saved.flip_z);
    // Sessions from before materials were per cell carry one global name;
    // the app applies it to cells that have none of their own.
    if (saved.material) this.legacyMaterial = saved.material;
    if (saved.colormap) {
      // Older views may name a map the menu no longer has (`stratify`, `jet`).
      const map = resolveColormap(saved.colormap.map);
      this.refreshColormapMenu();
      $('opt-colormap').value = map;
      $('opt-levels').value = saved.colormap.levels ?? 256;
      $('opt-cmap-invert').checked = !!saved.colormap.invert;
      this.renderer.setColormap({ ...saved.colormap, map });
    }
    set('opt-colorbar', saved.colorbar);
    this.colorbar.setVisible(!!saved.colorbar);
    set('opt-scalebar', saved.scalebar);
    if (saved.scalebar_um !== undefined) $('opt-scalebar-um').value = saved.scalebar_um;
    this.scaleBar.setLength(Number(saved.scalebar_um));
    this.scaleBar.setVisible(!!saved.scalebar);
    if (saved.clip_box !== undefined) {
      // No box is no crop: the planes come off and the boxes show the scene
      // again.  Only when the crop differs, so an undo step that has nothing to
      // do with it does not overwrite limits someone is typing.
      const want = saved.clip_box || null;
      if (JSON.stringify(this.renderer.clipBox) !== JSON.stringify(want)) {
        this.renderer.setClipBox(want);
        this.readLimits();
      }
    }
    if (saved.hold_limits !== undefined) {
      this.holdLimits = !!saved.hold_limits;
      $('lim-hold').checked = this.holdLimits;
    }
    // Before the cells arrive: an object placed later reads its volume's
    // placement as it is added.  Each volume the snapshot lists gets its placement
    // as saved (an older session's volume offsets, as moves); one it does not list
    // keeps the placement it has.
    if (saved.volume_placements || saved.volume_offsets) {
      for (const [source, placement] of Object.entries(savedPlacements(saved))) {
        if (!samePlacement(this.renderer.placement(source), placement)) this._setPlacement(source, placement);
      }
      this.refreshPlacements();
    }
    const ctx = saved.context;
    if (ctx) {
      if (ctx.opacity !== undefined) {
        $('ctx-opacity').value = ctx.opacity;
        for (const key of this.contextLoaded.keys()) {
          this.renderer.setContextStyle(key, { opacity: Number(ctx.opacity) });
        }
      }
      // A sheet the snapshot has off is hidden and unticked, loaded or not.
      // All three boxes first, before any request: `snapshot()` (what the
      // session and the undo history save right after a restore starts) reads
      // them, and with a box set only after the sheet before it had loaded the
      // stored session still had the undone sheet on.
      const sheets = [
        ['ctx-inl', (box) => this._toggleBoundary('INL', box), ctx.inl],
        ['ctx-gcl', (box) => this._toggleBoundary('GCL', box), ctx.gcl],
        ['ctx-vessels', (box) => this._toggleVessels(box), ctx.vessels],
      ];
      for (const [id, , on] of sheets) $(id).checked = !!on;
      // A restore that comes after this one has its own boxes: this one stops
      // at its next step rather than set a sheet the later one switched off.
      const mine = ++this._contextRun;
      // The ones to hide go first: that is immediate, where a sheet to show is a request.
      for (const [id, toggle, on] of sheets) {
        if (!on) toggle($(id));
      }
      // Sequential: each is a server request, and the vessels one is the slow.
      for (const [id, toggle, on] of sheets) {
        if (!on) continue;
        if (mine !== this._contextRun) return;
        await toggle($(id));
      }
    }
    // No `syncTwoD()` here.  The 2D box was set from the snapshot above, and
    // the camera it describes is restored by the caller later (a session
    // restore does it seconds on, once the cells are loaded): the camera's own
    // change event unticks the box if the view it restores is not 2D.  Checking
    // now compared the box with the camera of before the restore and unticked
    // a 2D view that was about to be put back.  A caller that decides the camera
    // another way, or decides to leave it (Discard, a session with no cells),
    // calls `syncTwoD()` itself once it has.
  }
}
