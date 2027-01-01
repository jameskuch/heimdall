// Moving an annotation by hand, after Viking's correction (2026-10-19): the main
// window's side of manual moves.  manualmoves.js holds the rules (the store, a step
// along an axis, the list); this holds what is on the page: move mode and its keys,
// the panel over the render (where the annotation is, the viewport's axes, the axis
// and step), the moves drawn as arrows, the not-yet-applied move drawn ahead on the
// chosen ring, applying the moves to the render, and the cell panel's list.
//
// Straighten (2.204.0, James, 2026-12-18: "Build Straighten"): s, or the panel's 〰 Straighten,
// moves what a step moves toward a smooth curve through its neighbors along the skeleton
// (straighten.js), as ordinary moves drawn ahead of the surface; the panel's Intensity redoes it
// from where it began, Esc puts it back, Enter keeps it.  Round 2 (James, 2026-12-18): a Target,
// the smooth curve, the straight line through the stretch's anchors, or a guide drawn over the
// view (g: an arrow or a curve, guidedraw.js), its centers or an edge put on it.
//
// Keep and Done (2.180.0, James: "'accept move' is different from 'exit manual move and
// re-render'"): Enter keeps the set's moves and starts a fresh set, with no build; the
// rings, skeleton and arrows show every move where it is.  Done (Shift+Enter, Esc at the
// end, ✕) leaves move mode and builds the surface once with all of them.
//
// A move is kept on the cell (`record.manualMoves`) under the registration setting it
// was made under, saved with the page's state and its saved sessions, and sent with
// every load of the cell (api.js `setMovesProvider`); the server applies the set of
// the setting it loads after the correction (sbfsem.core.moves).  Nothing is written
// to Viking.  Applying is a load of the cell from the server's copy: no Viking
// request, then the render, the rings, the skeleton and the shift layer are drawn
// again from the moved copy.

import {
  AXES, AXIS_KEYS, LIMIT_HELP, MAX_MOVE_SECTIONS, MAX_MOVE_UM, STEPS, STEP_DEFAULT, atLimit, axisNote, baseTag,
  boxFrom, deleteMoves, dragSet, editPick, heldWords, idsInBox, membersOf, moveCounts, moveRows, movedWords,
  movesOf, normalizeStore, pendingDeltas, resetMoves, setMoves, signedMove, stepSet, tagWords, tiltFromSections,
} from './manualmoves.js';
import { correctedXyz, pairEnds } from './shifts.js';
import { GuideDraw } from './guidedraw.js';
import {
  INTENSITY_DEFAULT, guidePath, movedStore, ontoGuide, straightenSet, straightenWords,
} from './straighten.js';
import { explain, helpOn, helpSign } from './helphover.js';

/** Straighten's targets, in the panel's order, with their words. */
export const GOALS = Object.freeze([
  ['curve', 'Smooth curve', 'Toward a smooth curve through the neighbors along the skeleton: a zigzag goes, '
    + 'the process\'s own curve stays'],
  ['line', 'Straight line', 'Toward the straight line through the stretch\'s two neighbors beyond it: each annotation '
    + 'moves in X and Y, on its own section, to that line; at 100 % the stretch lies on it exactly (Z never changes)'],
  ['guide', 'Guide', 'Onto a guide you draw over the view (g): an arrow or a curve, the annotations\' centers '
    + 'or an edge put on it as you see it'],
]);
/** What of each annotation a guide lines up, with its words. */
export const ALIGN_WORDS = Object.freeze([
  ['center', 'Centers', 'Each annotation\'s center on the guide'],
  ['facing', 'Facing edge', 'The edge of each annotation that faces the guide on it: each stays on its own side'],
  ['left', 'Left edge', 'Each annotation\'s left edge on the guide, left as the guide runs from its first point '
    + 'to its arrowhead: the annotations sit to its right'],
  ['right', 'Right edge', 'Each annotation\'s right edge on the guide (as the guide runs to its arrowhead): '
    + 'the annotations sit to its left'],
]);

const SLOTS = ['primary', 'above', 'below'];
const SLOT_WORDS = { primary: 'yellow', above: 'red', below: 'blue' };
const NEAR = 1e-6;
const SVG = 'http://www.w3.org/2000/svg';

/** The thickness of one section of `record`'s volume, um. */
export function sectionUm(record) {
  const z = record?.volume?.volume_scale?.[2];
  if (!Number.isFinite(z) || z <= 0) return 0.07;
  return z > 1 ? z / 1000 : z;
}

/** The move the server applied to `node` (from `/nodes`): `{ dx, dy, dz }`, zeros for none. */
export function appliedMove(node) {
  const m = node?.manual_shift_um;
  return {
    dx: Array.isArray(m) ? m[0] : 0,
    dy: Array.isArray(m) ? m[1] : 0,
    dz: Number.isFinite(node?.manual_dz) ? node.manual_dz : 0,
  };
}

/**
 * Whose set it is: the yellow selection's annotation, `key#locationId`, or null.  What a step
 * moves belongs to the annotation chosen when it was picked (2.178.0): another annotation
 * chosen, or none, starts it over.
 */
export function ownerOf(item) {
  return item?.kind === 'annotation' && item.locationId != null ? `${item.key}#${item.locationId}` : null;
}

/** Whether two moves are the same, to 0.1 nm. */
export function sameMove(a, b) {
  return Math.abs((a?.dx ?? 0) - (b?.dx ?? 0)) < 1e-4 + NEAR
    && Math.abs((a?.dy ?? 0) - (b?.dy ?? 0)) < 1e-4 + NEAR
    && (a?.dz ?? 0) === (b?.dz ?? 0);
}

/**
 * The moves of `tag` not yet in the cell's nodes (what the last load applied):
 * `[{ id, want, applied }]`, one for each ID whose move differs, including a move
 * deleted since (want null).  `nodes` is the cell's `/nodes`.
 */
export function pendingMoves(store, tag, nodes) {
  // An ID the cell no longer has (deleted in Viking) has nothing to draw and nothing to wait for.
  const set = movesOf(store, tag);
  const out = [];
  for (const node of nodes || []) {
    const applied = appliedMove(node);
    const want = set[String(node.id)] ?? null;
    if (!sameMove(want ?? { dx: 0, dy: 0, dz: 0 }, applied)) out.push({ id: node.id, want, applied });
  }
  return out;
}

/**
 * The arrows of the cell's moves: `[{ id, from, to, slot }]` from where the correction
 * left each annotation to where its move (applied or not) puts it, in the volume's um.
 * `marked` maps a Location ID to its marker slot.
 */
export function moveArrows(store, tag, nodes, thicknessUm, marked = new Map()) {
  const set = movesOf(store, tag);
  const out = [];
  for (const node of nodes || []) {
    const m = set[String(node.id)];
    if (!m) continue;
    const from = correctedXyz(node);
    const to = [from[0] + m.dx, from[1] + m.dy, from[2] + m.dz * thicknessUm];
    out.push({ id: node.id, from, to, slot: marked.get(node.id) ?? null });
  }
  return out;
}

export class MoveController {
  /**
   * `renderer`, `state`; `nodesFor(record)` (fetches and caches the cell's `/nodes`),
   * `cachedNodes(record)`; `shiftPair(record)`: the pair the shift layer draws for the
   * cell, or null; `activeSlot()`: the marker the arrow keys act on; `hooks`:
   * `persist`, `reload(record)` (load the cell again with its moves and redraw it;
   * resolves the new record), `renderNeuronList`, `status(text)`, `flare(text)`,
   * `fail(error)`, `fly(item)` (bring an annotation into view and select it),
   * `prepare(record)` (have the server keep the cell's grid for Apply: `api.gridJob`),
   * `unmovable(record)` (why its annotations cannot be moved, or '': a cell traced from
   * webKnossos, 2.118.0); `dom`: `{ panel }`, the panel's host over the render.
   * `adjacencyFor(record)`: the cell's links, Map(id -> [linked ids]) (app.js), for Straighten.
   */
  constructor({
    renderer, state, nodesFor, cachedNodes, shiftPair = () => null, activeSlot, hooks, dom,
    adjacencyFor = async () => new Map(),
    guideDrawFor = (handlers) => new GuideDraw({ renderer, ...handlers }),
  }) {
    Object.assign(this, {
      renderer, state, nodesFor, cachedNodes, shiftPair, activeSlot, hooks, dom, adjacencyFor, guideDrawFor,
    });
    this.active = false;
    this.axis = 'x';
    this.step = STEP_DEFAULT;
    this.applying = null;
    // What a step moves (manualmoves.js SCOPES): the chosen annotation, its whole section,
    // or the sections `range` (inclusive); and the annotations added or taken out by hand
    // (⌘/Ctrl-click, a box: `editPick`).
    this.scope = 'one';
    this.range = null;
    this.picks = new Map();     // cell key -> { extra, omit }: Sets of Location IDs
    // The yellow selection the set was made for (ownerOf): it was kept per cell before, so a
    // set picked for one annotation moved with the next one chosen (2.178.0).
    this._owner = null;
    // The drag (d, ✥ Drag): on, a plain left drag moves the set in the screen's plane.
    this.dragOn = false;
    this._drag = null;          // a drag under way: { t, tag, ids, base, had, moved, held }
    this._redrawing = 0;        // Applies under way (apply)
    // Straighten: how far toward its target (0 to 1), the target ('curve', 'line', 'guide'), a
    // guide's kind and what it lines up, and a straightening the Intensity can still redo or Esc
    // put back: { t, tag, ids, base, had, result } (from `straighten` or `ontoGuide`), or null.
    this.intensity = INTENSITY_DEFAULT;
    this.goal = 'curve';
    this.guideCurved = false;
    this.align = 'center';
    this._straight = null;
    this._guide = null;         // the GuideDraw, made at the first guide
    this._links = new Map();    // cell key -> [[a, b]]: its links, once fetched
    this._build();
    // The panel's gizmo follows the camera while move mode is on.
    renderer.controls?.addEventListener?.('change', () => { if (this.active) this._drawGizmo(); });
  }

  // -- what is being moved -----------------------------------------------------------------

  /** The annotation the arrows move: `{ slot, item, record }`, or null. */
  target() {
    const slot = this.activeSlot?.() || 'primary';
    for (const s of [slot, 'primary']) {
      const item = this.renderer.slotItem(s);
      if (item?.kind === 'annotation' && item.locationId != null) {
        const record = this.state.neurons.get(item.key);
        if (record) return { slot: s, item, record };
      }
    }
    return null;
  }

  /** The registration setting `record`'s moves are kept under now. */
  tagOf(record) {
    return baseTag(record?.summary?.copy_tag);
  }

  /** The cell's moves, made safe (a saved session can hold anything). */
  storeOf(record) {
    const store = normalizeStore(record?.manualMoves);
    return store;
  }

  // -- move mode ---------------------------------------------------------------------------

  /** Start moving the chosen annotation (the yellow one, or the red or blue marker moved last). */
  async start() {
    const t = this.target();
    if (!t) {
      this.hooks.flare('Select an annotation first (triple click a ring), then Move');
      return false;
    }
    if (!this.tagOf(t.record)) {
      this.hooks.flare(`c${t.record.id} was not loaded from the server with a setting: it cannot be moved`);
      return false;
    }
    const why = this.hooks.unmovable?.(t.record);
    if (why) {
      this.hooks.flare(why);
      return false;
    }
    if (this.hooks.flattened?.(t.record)) {
      this.hooks.flare(`c${t.record.id} is drawn on the flattened IPL: turn Flatten IPL off to move annotations`);
      return false;
    }
    this.active = true;
    this.scope = 'one';
    this.range = null;
    this.picks = new Map();
    this._owner = ownerOf(this.renderer.slotItem('primary'));
    // The server keeps the cell's whole-cell grid from here, so Apply contours again
    // only the blocks its moves touch (asked once, quietly: nothing waits on it).
    this.hooks.prepare?.(t.record);
    await this.nodesFor(t.record).catch((error) => this.hooks.fail(error));
    this._fetchLinks(t.record);
    this.update();
    this.hooks.status(`Moving annotation ${t.item.locationId}: ←/→ move along ${this._axisLabel()} · 1–7 axis `
      + '· ⌘/Ctrl-click or b (a box) picks more · d drags · s straightens · Enter keeps · ⇧Enter or Esc: done, re-render');
    return true;
  }

  /**
   * Leave move mode; the moves not yet in the surface are built into it on the way out, once
   * (Done: re-render).
   */
  async stop({ apply = true } = {}) {
    if (!this.active) return;
    this.renderer.cancelDrag?.();
    this._closeStraighten();
    this.active = false;
    this.renderer.disarmBox?.();
    this.dragOn = false;
    this.renderer.disarmDrag?.();
    this.picks = new Map();
    this.update();
    if (apply) await this.applyPending();
  }

  /**
   * The keyboard, while move mode is on (Renderer3D.onMoveKey): Left and Right move the
   * annotation along the axis (Shift ten steps, Alt a tenth), 1 to 7 choose the axis,
   * b arms a box over the view (again: lets go of it), d turns the drag on or off, s straightens
   * what a step moves (`straighten`), Enter
   * keeps the set's moves and starts a fresh set (no build), Shift+Enter is Done: it leaves
   * and builds the surface once.  Esc lets go of the first of: an armed box, a drag under
   * way (put back), a straightening (put back), the set (back to the chosen one alone); else it
   * is Done too.  `g`
   * starts it with an annotation selected.  True when the key was this one's.
   */
  onKey(event) {
    if (event.metaKey || event.ctrlKey) return false;
    if (!this.active) {
      if (event.key === 'g' && !event.altKey && this.target()) {
        this.start();
        return true;
      }
      return false;
    }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const factor = event.shiftKey ? 10 : event.altKey ? 0.1 : 1;
      this.nudge(event.key === 'ArrowRight' ? 1 : -1, factor);
      return true;
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= AXIS_KEYS.length) {
      this.setAxis(AXIS_KEYS[digit - 1]);
      return true;
    }
    if ((event.key === 'b' || event.key === 'B') && !event.altKey) {
      this.boxSelect();
      return true;
    }
    if ((event.key === 'd' || event.key === 'D') && !event.altKey) {
      if (!event.repeat) this.toggleDrag();
      return true;
    }
    if ((event.key === 's' || event.key === 'S') && !event.altKey) {
      if (!event.repeat) this.straighten();
      return true;
    }
    if ((event.key === 'g' || event.key === 'G') && !event.altKey) {
      if (!event.repeat) this.drawGuide();
      return true;
    }
    // A curve being drawn ends with Enter.
    if (event.key === 'Enter' && this._guide?.active) {
      if (!event.repeat && !this._guide.finish()) this.hooks.flare('A guide needs two points: click another');
      return true;
    }
    if (event.key === 'Enter') {
      if (!event.repeat) {
        if (event.shiftKey) this.stop();
        else this.keep();
      }
      return true;
    }
    if (event.key === 'Escape') {
      if (this.renderer.boxArmed) this.renderer.disarmBox();
      else if (this._guide?.active) this._guide.cancel();
      else if (this._drag) this.renderer.cancelDrag?.();
      else if (this._straight) this.putBackStraighten();
      else if (this.hasSet()) {
        this.clearPicks();
        const t = this.target();
        if (t) this.hooks.status(`Moving annotation ${t.item.locationId} alone · Esc again: done moving`);
      } else this.stop();
      return true;
    }
    return false;
  }

  setAxis(axis) {
    if (!AXIS_KEYS.includes(axis)) return;
    this.axis = axis;
    this.update();
  }

  setStep(step) {
    if (Number.isFinite(step) && step > 0) this.step = step;
    this.update();
  }

  /**
   * What a step moves: 'one', 'section' or 'range'.  A range starts as the sections from
   * the blue marker to the red one when both are on the cell, else the chosen one's.
   */
  setScope(scope) {
    if (!['one', 'section', 'range'].includes(scope)) return;
    this.scope = scope;
    if (scope === 'range' && !this.range) this.range = this.markerRange() ?? this._ownSection();
    this.update();
  }

  /** The sections `from` to `to` (either order) for a 'range'. */
  setRange(from, to) {
    if (!Number.isFinite(from) || !Number.isFinite(to)) return;
    this.range = { from: Math.round(Math.min(from, to)), to: Math.round(Math.max(from, to)) };
    this.scope = 'range';
    this.update();
  }

  /** The sections between the red and the blue marker, when both are annotations of the chosen one's cell. */
  markerRange() {
    const t = this.target();
    const above = this.renderer.slotItem('above');
    const below = this.renderer.slotItem('below');
    const ok = (m) => m?.kind === 'annotation' && m.key === t?.item.key && Number.isFinite(m.section);
    if (!t || !ok(above) || !ok(below)) return null;
    return { from: Math.min(above.section, below.section), to: Math.max(above.section, below.section) };
  }

  _ownSection() {
    const t = this.target();
    const node = t ? this.cachedNodes(t.record)?.find((n) => n.id === t.item.locationId) : null;
    if (!node) return null;
    const s = Number.isFinite(node.manual_dz) ? node.z_section - node.manual_dz : node.z_section;
    return { from: s, to: s };
  }

  /**
   * Add an annotation of the chosen one's cell to what a step moves, or take it out
   * (⌘/Ctrl-click): one its section or run moves comes out too.
   */
  toggleMember(key, locationId) {
    const t = this.target();
    if (!this.active || !t || locationId == null) return false;
    if (key !== t.item.key) {
      this.hooks.flare(`Only annotations of c${t.record.id} move with annotation ${t.item.locationId}`);
      return true;
    }
    if (locationId === t.item.locationId) {
      this.hooks.flare(`Annotation ${locationId} is the one the panel moves: it always moves`);
      return true;
    }
    this._edit(t, [locationId], 'toggle');
    return true;
  }

  /** The cell's hand-picked changes: `{ extra, omit }`, Sets of Location IDs (never null). */
  pickOf(key) {
    return this.picks.get(key) ?? { extra: new Set(), omit: new Set() };
  }

  /** What the scope moves on its own, before anything added or taken out by hand. */
  _scoped(t) {
    const nodes = this.cachedNodes(t.record);
    return nodes ? membersOf(nodes, {
      scope: this.scope, target: t.item.locationId, from: this.range?.from, to: this.range?.to,
    }) : [t.item.locationId];
  }

  /** `ids` added, taken out or toggled (`editPick`), and drawn again; its counts. */
  _edit(t, ids, how) {
    const scoped = this._scoped(t);
    const result = editPick(this.pickOf(t.item.key), ids, { scoped, target: t.item.locationId, how });
    this.picks.set(t.item.key, { extra: result.extra, omit: result.omit });
    this.update();
    return result;
  }

  /** Whether a step moves more than the chosen annotation by choice: a scope, or picks by hand. */
  hasSet() {
    if (this.scope !== 'one') return true;
    for (const pick of this.picks.values()) if (pick.extra.size || pick.omit.size) return true;
    return false;
  }

  /**
   * Back to the chosen annotation alone (Clear, Esc): every annotation added or taken out by
   * hand goes, and the scope is This one again.
   */
  clearPicks() {
    this._closeStraighten();
    this.picks = new Map();
    this.scope = 'one';
    this.range = null;
    this.update();
  }

  /**
   * The set belongs to the yellow selection (ownerOf): when it is let go (a click on empty
   * space) or another annotation is chosen, the set starts over, This one alone.  Not while
   * Apply draws the cell again, which lets go of the selection and puts it back.  The red and
   * blue markers leave it as it is: Sections takes its run from them.
   */
  _followSelection() {
    if (!this.active || this._redrawing) return;
    const owner = ownerOf(this.renderer.slotItem('primary'));
    if (owner === this._owner) return;
    this._owner = owner;
    this.renderer.cancelDrag?.();
    this._closeStraighten();
    this.picks = new Map();
    this.scope = 'one';
    this.range = null;
  }

  /**
   * Arm a box over the view (b, or Box): the next drag draws a rectangle, and every
   * annotation of the chosen one's cell inside it joins what a step moves -- through the
   * surface, as the move set's rings are drawn; an Alt drag takes them out.  Pressed
   * again while armed, it lets go.
   */
  boxSelect() {
    const t = this.active ? this.target() : null;
    if (!t || !this.renderer.armBox) return;
    if (this.renderer.boxArmed) {
      this.renderer.disarmBox();
      return;
    }
    this.renderer.armBox((box) => this._boxed(box), {
      color: this.renderer.markerColor?.(t.slot) ?? null,
      cancel: () => this.update(),
    });
    this.hooks.status(`Drag a box: the annotations of c${t.record.id} in it move too (Alt: take out) · Esc lets go`);
    this.update();
  }

  /**
   * The drag (d, ✥ Drag): while on, a plain left drag over the view moves what a step moves
   * in the screen's plane, Xp and Yp, Zp held (James's choice, 2.178.0): the set follows the
   * pointer in any orientation, and squaring the view to the sections (the view cube) keeps
   * it on them.  A drag with a key held, the right drag and the wheel do what they always do;
   * a click is still a click.  `on` sets it; without, it turns over.
   */
  toggleDrag(on = !this.dragOn) {
    if (!this.active) return;
    const t = this.target();
    if (on && !t) {
      this.hooks.flare('Select an annotation first (triple click a ring), then d drags it');
      return;
    }
    this.dragOn = !!on;
    if (this.dragOn) {
      this.renderer.armDrag?.({
        start: () => this._dragStart(),
        move: (delta) => this._dragMove(delta),
        end: (how) => this._dragEnd(how),
      });
      const tilt = tiltFromSections(this.renderer.viewAxes?.(t.record.source));
      this.hooks.status('Drag on: a drag moves the set in the screen\'s plane, the view stays · '
        + `${tilt !== null && tilt > 0.5 ? `the screen is ${tilt.toFixed(0)}° off the sections: a drag will change `
          + 'sections (the view cube\'s +Z face squares it) · ' : ''}d again turns the view`);
    } else {
      this.renderer.cancelDrag?.();
      this.renderer.disarmDrag?.();
      this.hooks.status('Drag off: a drag turns the view');
    }
    this.update();
  }

  /** A drag begins: where the chosen annotation is (its move included), or null to turn the view. */
  _dragStart() {
    const t = this.active ? this.target() : null;
    const nodes = t ? this.cachedNodes(t.record) : null;
    const tag = t ? this.tagOf(t.record) : null;
    if (!t || !nodes || !tag) return null;
    const anchor = this._positions(t.record, nodes).find((p) => p.id === t.item.locationId)?.xyz;
    if (!anchor) return null;
    this._closeStraighten();
    this._drag = {
      t, tag, ids: this.members(t), base: this.storeOf(t.record), had: t.record.manualMoves, moved: [0, 0, 0], held: '',
    };
    return { anchor, source: t.record.source };
  }

  /** The pointer moved: the set carried by `delta` (um, the volume's frame) from where it began. */
  _dragMove(delta) {
    const d = this._drag;
    if (!d) return;
    const { store, moved, held } = dragSet(d.base, d.tag, d.ids, delta, sectionUm(d.t.record));
    d.moved = moved;
    d.t.record.manualMoves = store;
    this.update();
    // Held at a limit: flared once, and left on the line while it holds (each motion wrote over it,
    // and its end, where this was said, was cut off).  The panel's Moved line has the numbers.
    const tilt = tiltFromSections(this.renderer.viewAxes?.(d.t.record.source));
    const tilted = tilt !== null && tilt > 0.5 ? ` · the screen is ${tilt.toFixed(0)}° off the sections` : '';
    const words = held.length ? heldWords(held, d.t.item.locationId) + tilted : '';
    if (words && words !== d.held) this.hooks.flare(words);
    d.held = words;
    if (words) return;
    const n = d.ids.length;
    this.hooks.status(`Dragging ${n === 1 ? `annotation ${d.t.item.locationId}` : `${n} annotations`}: `
      + `ΔX ${signedMove(moved[0])}  ΔY ${signedMove(moved[1])} µm · ΔZ ${signedMove(moved[2], 0)} section`
      + `${Math.abs(moved[2]) === 1 ? '' : 's'}${tilted} · Esc puts it back`);
  }

  /** The drag let go (kept, and a step of the page's state) or put back (`cancelled`: Esc, a lost pointer). */
  _dragEnd({ cancelled = false } = {}) {
    const d = this._drag;
    this._drag = null;
    if (!d) return;
    if (cancelled) {
      d.t.record.manualMoves = d.had;
      this.update();
      this.hooks.status('Drag put back');
      return;
    }
    if (d.moved.every((v) => v === 0)) return;
    this.hooks.persist();
    this.update();
    if (d.held) { this.hooks.flare(d.held); return; }   // said again, to be read once the hand is off
    const n = d.ids.length;
    this.hooks.status(`Dragged ${n === 1 ? `annotation ${d.t.item.locationId}` : `${n} annotations`} `
      + `ΔX ${signedMove(d.moved[0])}  ΔY ${signedMove(d.moved[1])} µm · ΔZ ${signedMove(d.moved[2], 0)} · `
      + 'Enter keeps · ⇧Enter: done, re-render');
  }

  /** A box let go: what it took, added or taken out. */
  _boxed({ from, to, remove }) {
    const t = this.active ? this.target() : null;
    if (!t) return;
    const nodes = this.cachedNodes(t.record);
    const box = boxFrom(from, to);
    if (!nodes || (box.right - box.left < 3 && box.bottom - box.top < 3)) {
      this.update();
      return;
    }
    const ids = idsInBox(this.renderer.screenPoints?.(t.item.key, this._positions(t.record, nodes)) ?? [], box);
    if (!ids.length) {
      this.hooks.flare(`No annotation of c${t.record.id} in the box`);
      this.update();
      return;
    }
    this._closeStraighten();
    const { added, removed } = this._edit(t, ids, remove ? 'remove' : 'add');
    const n = this.members(t).length;
    const changed = remove ? `${removed} taken out` : `${added} added`;
    this.hooks.status(`Box held ${ids.length}: ${changed}, moving ${n} · ←/→ moves them`);
  }

  /**
   * Each annotation where its move puts it (applied or not), `[{ id, xyz }]` in the volume's um:
   * the moves of `store` (the cell's own by default).
   */
  _positions(record, nodes, store = this.storeOf(record)) {
    const set = movesOf(store, this.tagOf(record));
    const thickness = sectionUm(record);
    return nodes.map((node) => {
      const from = correctedXyz(node);
      const m = set[String(node.id)] ?? { dx: 0, dy: 0, dz: 0 };
      return { id: node.id, xyz: [from[0] + m.dx, from[1] + m.dy, from[2] + m.dz * thickness] };
    });
  }

  /** The cell's links as pairs, fetched once (the hook `adjacencyFor`); resolves them. */
  async _fetchLinks(record) {
    if (this._links.has(record.key)) return this._links.get(record.key);
    try {
      const adjacency = await this.adjacencyFor(record);
      const links = [];
      for (const [a, list] of adjacency || []) for (const b of list) if (a < b) links.push([a, b]);
      this._links.set(record.key, links);
      return links;
    } catch (error) {
      this.hooks.fail(error);
      return null;
    }
  }

  /**
   * Straighten (s, 〰 Straighten): what a step moves, taken toward a smooth curve through its
   * neighbors along the skeleton (straighten.js), each in X and Y on its own section, by
   * `intensity`, toward the Target (`goal`: the curve, the straight line, a drawn guide).  The
   * moves are ordinary moves, drawn ahead of the surface as any is; until something else is done,
   * the Intensity and Target redo it from where it began and Esc puts it back.
   * Pressed again on the same set, it straightens from where the set began.
   */
  async straighten() {
    const t = this.active ? this.target() : null;
    if (!t) return;
    const nodes = this.cachedNodes(t.record);
    const tag = this.tagOf(t.record);
    if (!nodes || !tag) return;
    if (!this._links.has(t.record.key)) {
      this.hooks.status(`Fetching c${t.record.id}'s links…`);
      if (!await this._fetchLinks(t.record)) return;
    }
    const ids = this.members(t);
    const same = this._straight && this._straight.t.item.key === t.item.key
      && this._straight.ids.length === ids.length && this._straight.ids.every((id, i) => id === ids[i]);
    if (!same) {
      this.renderer.cancelDrag?.();
      const guide = this._guide?.guide ?? null;
      this._closeStraighten({ keepGuide: true });
      this._straight = { t, tag, ids, base: this.storeOf(t.record), had: t.record.manualMoves, result: null };
      if (guide && this._guide) this._guide.guide = guide;
    }
    // A guide not drawn yet: draw it first; it straightens when done.
    if (this.goal === 'guide' && !this._guide?.guide) {
      if (!this._guide?.active) this._startGuide(t);
      return;
    }
    this._redoStraighten();
  }

  /**
   * Draw a guide (g): an arrow, two clicks, or a curve, clicks until Enter or a double click,
   * on the view at the chosen annotation's depth; then what a step moves is put on it (the
   * Target becomes Guide).  Pressed while one is shown, it is drawn again.
   */
  async drawGuide() {
    if (!this.active) return;
    const t = this.target();
    if (!t) {
      this.hooks.flare('Select an annotation first (triple click a ring), then g draws a guide for it');
      return;
    }
    this.goal = 'guide';
    if (this._straight) {
      // Drawn again: the annotations back where the straightening began until the new guide is done.
      this._straight.t.record.manualMoves = this._straight.had;
      this._straight.result = null;
      this.hooks.persist();
    }
    this._guide?.clear();
    await this.straighten();
    this.update();
  }

  _startGuide(t) {
    const nodes = this.cachedNodes(t.record);
    const ids = new Set(this.members(t));
    const at = this._positions(t.record, nodes).filter((p) => ids.has(p.id)).map((p) => p.xyz);
    if (!at.length) return;
    const anchor = [0, 1, 2].map((k) => at.reduce((sum, p) => sum + p[k], 0) / at.length);
    if (!this._guide) {
      this._guide = this.guideDrawFor({
        onDone: () => { this._redoStraighten(); this._renderPanel(); },
        onEdit: () => this._redoStraighten(),
        onCancel: () => {
          this.hooks.status('Guide let go of');
          if (this._straight && !this._straight.result) this._closeStraighten();
          this.update();
        },
      });
    }
    this._guide.start({ curved: this.guideCurved, anchor, source: t.record.source });
    this.hooks.status(this.guideCurved
      ? 'Draw the curve: click its points along the stretch, Enter (or a double click) ends it · a drag turns the view · Esc lets go'
      : 'Draw the arrow: click where it starts, then where it ends · a drag turns the view · Esc lets go');
    this._renderPanel();
  }

  /** The straightening let go of (kept as it is) and any guide taken off the view. */
  _closeStraighten({ keepGuide = false } = {}) {
    this._straight = null;
    if (!keepGuide) this._guide?.clear();
  }

  /** The straightening done again from where it began, at the Intensity and Target now. */
  _redoStraighten() {
    const s = this._straight;
    if (!s) return;
    const nodes = this.cachedNodes(s.t.record);
    const links = this._links.get(s.t.record.key) ?? [];
    const positions = new Map(this._positions(s.t.record, nodes, s.base).map((p) => [p.id, p.xyz]));
    const guide = this.goal === 'guide' ? this._guide?.guide : null;
    if (this.goal === 'guide' && !guide) return;
    let store;
    let result;
    let over;
    if (guide) {
      const radii = new Map(nodes.map((n) => [n.id, n.radius_um]));
      result = ontoGuide(positions, radii, s.ids, guidePath(guide.points, guide.curved), guide.right, guide.up,
        this.align, this.intensity);
      ({ store, over } = movedStore(s.base, s.tag, result, { setMoves, maxUm: MAX_MOVE_UM }));
    } else {
      ({ store, result, over } = straightenSet(s.base, s.tag, positions, links, s.ids, this.intensity, {
        setMoves, maxUm: MAX_MOVE_UM, target: this.goal,
      }));
    }
    s.result = result;
    if (over.length) {
      this.hooks.flare(`A manual move is at most ${MAX_MOVE_UM} µm in X and Y: straightening would take `
        + `${over.length} past it`);
      return;
    }
    if (!result.moves.size) {
      if (guide) {
        // The guide stays to be drawn again or moved; nothing moved.
        s.t.record.manualMoves = s.had;
        this.update();
        this.hooks.flare(straightenWords(result, { guide: true }));
        return;
      }
      this._closeStraighten();
      this.hooks.flare(straightenWords(result));
      this.update();
      return;
    }
    s.t.record.manualMoves = store;
    this.hooks.persist();
    this.update();
    this.hooks.status(`${straightenWords(result, { guide: !!guide })} · Intensity ${Math.round(this.intensity * 100)} % · `
      + `${guide ? 'drag a handle to move the guide · ' : ''}Enter keeps · Esc puts it back · ⇧Enter: done, re-render`);
  }

  /** How far toward the target, 0 to 1: the straightening still open is done again. */
  setIntensity(value) {
    if (!Number.isFinite(value)) return;
    this.intensity = Math.min(1, Math.max(0, value));
    if (this._straight) this._redoStraighten();
    else this.update();
  }

  /** What Straighten moves toward (GOALS): the straightening still open is done again toward it. */
  setGoal(goal) {
    if (!GOALS.some(([g]) => g === goal)) return;
    this.goal = goal;
    if (goal !== 'guide') {
      this._guide?.cancel({ quiet: true });
      this._guide?.clear();
    }
    if (this._straight) this.straighten();
    else this.update();
  }

  /** A guide's kind: a curve (true) or an arrow; with a guide shown or being drawn, one of it is drawn now. */
  setGuideCurved(curved) {
    this.guideCurved = !!curved;
    if (this._guide?.shown) this.drawGuide();
    else this._renderPanel();
  }

  /** What a guide lines up (ALIGN_WORDS): the straightening still open is done again. */
  setAlign(align) {
    if (!ALIGN_WORDS.some(([a]) => a === align)) return;
    this.align = align;
    if (this._straight) this._redoStraighten();
    else this._renderPanel();
  }

  /** The straightening put back (Esc): the moves as they were before it. */
  putBackStraighten() {
    const s = this._straight;
    if (!s) return;
    this._closeStraighten();
    s.t.record.manualMoves = s.had;
    this.hooks.persist();
    this.update();
    this.hooks.status('Straightening put back');
  }

  /** The Location IDs a step moves now (manualmoves.js `membersOf`). */
  members(t = this.target()) {
    if (!t) return [];
    const nodes = this.cachedNodes(t.record);
    if (!nodes) return [t.item.locationId];
    const { extra, omit } = this.pickOf(t.item.key);
    return membersOf(nodes, {
      scope: this.scope, target: t.item.locationId, from: this.range?.from, to: this.range?.to,
      extra: [...extra], omit: [...omit],
    });
  }

  _axisLabel() { return AXES.find((a) => a.key === this.axis)?.label ?? this.axis; }

  /** The annotation's own shift, for the Shift axis: the pair the layer draws, else the correction. */
  _shiftOf(record, node) {
    if (!node) return null;
    const pair = this.shiftPair(record) || 'correction';
    try {
      return pairEnds(node, pair).shift;
    } catch {
      return null;
    }
  }

  /**
   * One step of `sign` (+1/-1) times `factor` steps along the axis, for every annotation
   * a step moves (the chosen one, its section, a run of sections): each the same step.
   */
  nudge(sign, factor = 1) {
    const t = this.target();
    if (!t) return;
    const tag = this.tagOf(t.record);
    const nodes = this.cachedNodes(t.record);
    const node = nodes?.find((n) => n.id === t.item.locationId) ?? null;
    const ids = this.members(t);
    const { store, along, over } = stepSet(this.storeOf(t.record), tag, ids, this.axis, sign, this.step * factor, {
      frame: this.renderer.viewAxes?.(t.record.source), shift: this._shiftOf(t.record, node),
    });
    if (!along) {
      this.hooks.flare(this.axis === 'shift'
        ? `Annotation ${t.item.locationId} has no shift to follow: choose another axis`
        : `${this._axisLabel()} points along Z in this view, and an annotation stays on its section: `
          + 'choose another axis (or Z, to put it on another section)');
      return;
    }
    if (over.length) {
      this.hooks.flare(`Held at the limit of a manual move: ${MAX_MOVE_UM} µm in X and Y, ${MAX_MOVE_SECTIONS} sections in Z`
        + (ids.length > 1 ? ` (${over.length} of the ${ids.length} would go past it)` : ''));
      return;
    }
    this._closeStraighten();
    t.record.manualMoves = store;
    this.hooks.persist();
    this.update();
  }

  /**
   * Keep (Enter): the set's moves stay, as every step's already is (kept on the cell and saved
   * with the page at once), and the set starts over, the chosen annotation alone, for the next
   * one.  Nothing is built: the rings, the skeleton and the arrows show the moves where they
   * are, and the surface waits for Done.
   */
  keep() {
    const t = this.target();
    if (!this.active || !t) return;
    this.renderer.cancelDrag?.();
    if (this.renderer.boxArmed) this.renderer.disarmBox?.();
    this._closeStraighten();
    const members = this.members(t).length;
    this.picks = new Map();
    this.scope = 'one';
    this.range = null;
    this.update();
    const behind = this.pendingOf(t.record).length;
    this.hooks.status(`Kept${members > 1 ? ` the ${members} annotations' moves` : ''}: `
      + `${behind ? `c${t.record.id}'s surface is ${behind} move${behind === 1 ? '' : 's'} behind` : `c${t.record.id}'s surface is up to date`}`
      + ' · choose the next annotation, or ⇧Enter / Esc: done, re-render');
  }

  /** Apply every cell's moves that are not in its render yet (Done, the cell panel's Apply, leaving). */
  async applyPending() {
    const records = [...this.state.neurons.values()].filter((r) => this.pendingOf(r).length);
    for (const record of records) await this.apply(record);
  }

  /** The moves of `record` not yet in its render (its nodes say what was applied). */
  pendingOf(record) {
    const nodes = this.cachedNodes(record);
    const tag = this.tagOf(record);
    if (!nodes || !tag) return [];
    return pendingMoves(this.storeOf(record), tag, nodes);
  }

  /** Load the cell again with its moves, and draw it from the moved copy. */
  async apply(record) {
    if (this.applying) await this.applying.catch(() => {});
    const n = this.pendingOf(record).length;
    this.hooks.status(`Applying ${n} manual move${n === 1 ? '' : 's'} to c${record.id}…`);
    // Drawing the cell again lets go of the selection and puts it back: the set stays
    // (_followSelection).  Counted before the reload starts, which may let go at once.
    this._redrawing += 1;
    const run = (async () => {
      const fresh = await this.hooks.reload(record);
      if (!fresh) return;
      await this.nodesFor(fresh).catch(() => {});
      const applied = fresh.summary?.manual_moves;
      this.hooks.status(applied
        ? `c${record.id}: ${applied.n_moved} annotation${applied.n_moved === 1 ? '' : 's'} moved by hand, `
          + `the longest ${applied.max_um.toFixed(2)} µm in X and Y${applied.n_unknown
            ? ` (${applied.n_unknown} no longer in the cell)` : ''}`
        : `c${record.id}: drawn without manual moves`);
    })();
    this.applying = run;
    try {
      await run;
    } catch (error) {
      this.hooks.fail(error);
    } finally {
      this._redrawing -= 1;
      if (this.applying === run) this.applying = null;
      this.update();
    }
  }

  // -- the list's actions ------------------------------------------------------------------

  /**
   * Delete `ids`' moves of `record` under its setting, and apply; in move mode the surface
   * waits for Done, as a step's does.
   */
  async remove(record, ids, { apply = !this.active } = {}) {
    const tag = this.tagOf(record);
    if (!tag || !ids.length) return;
    this._closeStraighten();
    record.manualMoves = deleteMoves(this.storeOf(record), tag, ids);
    this.hooks.persist();
    this.update();
    if (apply) await this.apply(record);
  }

  /** Every move of `record` under its setting goes (the other settings' stay), and apply (as `remove`). */
  async reset(record, { apply = !this.active } = {}) {
    const tag = this.tagOf(record);
    if (!tag) return;
    this._closeStraighten();
    record.manualMoves = resetMoves(this.storeOf(record), tag);
    this.hooks.persist();
    this.update();
    if (apply) await this.apply(record);
  }

  // -- what is drawn -----------------------------------------------------------------------

  /** Draw again: every cell's move arrows, the chosen rings ahead of their moves, the panel. */
  update() {
    this._followSelection();
    const marked = new Map();       // key -> Map(id -> slot)
    for (const slot of SLOTS) {
      const item = this.renderer.slotItem(slot);
      if (item?.kind !== 'annotation' || item.locationId == null) continue;
      if (!marked.has(item.key)) marked.set(item.key, new Map());
      marked.get(item.key).set(item.locationId, slot);
    }
    for (const record of this.state.neurons.values()) this.refresh(record, marked.get(record.key));
    this._drawSet();
    // The chosen rings drawn where their moves put them, until the moves are applied.
    for (const slot of SLOTS) {
      const item = this.renderer.slotItem(slot);
      let nudge = null;
      if (item?.kind === 'annotation' && item.locationId != null) {
        const record = this.state.neurons.get(item.key);
        const node = record ? this.cachedNodes(record)?.find((x) => x.id === item.locationId) : null;
        const want = record ? movesOf(this.storeOf(record), this.tagOf(record))[String(item.locationId)] : null;
        if (node) {
          const had = appliedMove(node);
          const now = want ?? { dx: 0, dy: 0, dz: 0 };
          nudge = [now.dx - had.dx, now.dy - had.dy, (now.dz - had.dz) * sectionUm(record)];
        }
      }
      this.renderer.nudgeHighlight?.(slot, nudge);
    }
    this._renderPanel();
  }

  /**
   * The rings of what a step moves, where their moves put them, while move mode is on and it
   * is more than the chosen annotation (`Renderer3D.setMoveSet`); none otherwise.
   */
  _drawSet() {
    const t = this.active ? this.target() : null;
    for (const key of this.renderer.moveSets?.keys?.() ?? []) {
      if (!t || key !== t.item.key) this.renderer.setMoveSet?.(key, []);
    }
    if (!t) return;
    const ids = this.members(t);
    const nodes = this.cachedNodes(t.record);
    if (!nodes || ids.length < 2) {
      this.renderer.setMoveSet?.(t.item.key, []);
      return;
    }
    const want = new Set(ids);
    const at = new Map(this._positions(t.record, nodes).map((p) => [p.id, p.xyz]));
    const rings = [];
    for (const node of nodes) {
      if (want.has(node.id)) {
        rings.push({ id: node.id, center: at.get(node.id), radius: node.radius_um, section: node.z_section });
      }
    }
    this.renderer.setMoveSet?.(t.item.key, rings);
  }

  /**
   * One cell's move arrows (shown while it has moves, Show moves is on, or move mode is),
   * and its skeleton bent to the moves not yet in the render.
   */
  refresh(record, marked = null) {
    if (this.hooks.flattened?.(record)) {
      // Drawn in section coordinates, which a flattened cell does not have.
      this.renderer.nudgeSkeleton?.(record.key, null);
      this.renderer.nudgeDiscs?.(record.key, null);
      this.renderer.removeMoveArrows?.(record.key);
      return;
    }
    const nodes = this.cachedNodes(record);
    const tag = this.tagOf(record);
    const store = this.storeOf(record);
    const deltas = nodes && tag ? pendingDeltas(pendingMoves(store, tag, nodes), sectionUm(record)) : null;
    // The skeleton and the rings where the moves put them, before the surface is built again.
    this.renderer.nudgeSkeleton?.(record.key, deltas);
    // Not while the cell's annotations are fetched again (Done's build): the rings stay where
    // they are drawn until the moved copy's own replace them.
    if (nodes) this.renderer.nudgeDiscs?.(record.key, deltas, sectionUm(record));
    // The annotation wireframe too: it was left where the annotations were until Done or a
    // reload (James, 2026-12-18).
    if (nodes) this.renderer.nudgeAnnoWire?.(record.key, deltas, nodes, sectionUm(record));
    const show = record.display?.showMoves !== false || this.active;
    if (!nodes || !tag || !show || !Object.keys(movesOf(store, tag)).length) {
      this.renderer.removeMoveArrows?.(record.key);
      if (!nodes && tag && Object.keys(movesOf(store, tag)).length && show) {
        // Moves to draw and no annotations yet: fetch them once, then draw.
        this.nodesFor(record).then(() => this.update(), () => {});
      }
      return;
    }
    const marks = moveArrows(store, tag, nodes, sectionUm(record), marked ?? new Map());
    this.renderer.setMoveArrows?.(record.key, marks, {
      width: record.display?.shiftWidth ?? 2.5,
    });
  }

  // -- the panel over the render -----------------------------------------------------------

  _build() {
    const host = this.dom?.panel;
    if (!host) return;
    host.replaceChildren();
    host.classList.add('move-panel');
    const el = (tag, cls, text) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    };
    const head = el('div', 'mv-head');
    this._title = el('span', 'mv-title');
    const close = el('button', 'mv-close', '✕');
    close.type = 'button';
    helpSign(close, 'Done: leave move mode and draw the surface again with every move kept (Esc)');
    close.addEventListener('click', () => { this.stop(); this._refocus(); });
    head.append(this._title, close);

    this._where = el('div', 'mv-where');
    this._moved = el('div', 'mv-moved');
    explain(this._moved, `How far the annotation has been moved by hand.\n\n${LIMIT_HELP}`);

    const body = el('div', 'mv-body');
    this._gizmo = document.createElementNS(SVG, 'svg');
    this._gizmo.setAttribute('class', 'mv-gizmo');
    this._gizmo.setAttribute('viewBox', '0 0 76 76');
    this._gizmo.setAttribute('aria-label', 'The volume\'s X, Y and Z as the viewport sees them');
    const controls = el('div', 'mv-controls');
    const axes = el('div', 'mv-axes');
    this._axisButtons = new Map();
    AXES.forEach((a, i) => {
      const b = el('button', `mv-axis mv-${a.group}`, a.label);
      b.type = 'button';
      helpOn(b, `${a.help} (key ${i + 1})`);
      b.addEventListener('click', () => { this.setAxis(a.key); this._refocus(); });
      this._axisButtons.set(a.key, b);
      axes.append(b);
    });
    this._note = el('div', 'mv-note');
    const steps = el('div', 'mv-steps');
    const minus = el('button', 'mv-step', '◀ −');
    minus.type = 'button';
    helpSign(minus, `Move one step back along the axis (←; Shift ten steps, Alt a tenth).\n\n${LIMIT_HELP}`);
    minus.addEventListener('click', () => { this.nudge(-1); this._refocus(); });
    const plus = el('button', 'mv-step', '+ ▶');
    plus.type = 'button';
    helpSign(plus, `Move one step along the axis (→; Shift ten steps, Alt a tenth).\n\n${LIMIT_HELP}`);
    plus.addEventListener('click', () => { this.nudge(1); this._refocus(); });
    this._stepSelect = el('select', 'mv-size');
    for (const s of STEPS) this._stepSelect.append(new Option(`${s} µm`, String(s)));
    helpOn(this._stepSelect, `How far a step moves in X and Y. A step in Z is always one section.\n\n${LIMIT_HELP}`);
    this._stepSelect.addEventListener('change', () => { this.setStep(Number(this._stepSelect.value)); this._refocus(); });
    steps.append(minus, this._stepSelect, plus);
    controls.append(axes, this._note, steps);
    body.append(this._gizmo, controls);

    // What a step moves: the chosen annotation, its section, or a run of sections; and the
    // annotations a ⌘/Ctrl-click or a box adds or takes out.
    const scope = el('div', 'mv-scope');
    const scopeLabel = el('span', 'mv-scope-label', 'Move');
    scope.append(scopeLabel);
    this._scopeButtons = new Map();
    for (const [key, text, help] of [
      ['one', 'This one', 'The chosen annotation, and any you add with ⌘-click (Ctrl-click on Windows) or a box (b)'],
      ['section', 'Its section', 'Every annotation of the cell on the chosen one\'s section: a section that is off as a whole'],
      ['range', 'Sections', 'Every annotation of the cell on the sections from and to (both included)'],
    ]) {
      const b = el('button', 'mv-scope-btn', text);
      b.type = 'button';
      helpOn(b, help);
      b.addEventListener('click', () => { this.setScope(key); this._refocus(); });
      this._scopeButtons.set(key, b);
      scope.append(b);
    }
    this._from = el('input', 'mv-sec');
    this._to = el('input', 'mv-sec');
    for (const [box, label] of [[this._from, 'From section'], [this._to, 'To section']]) {
      box.type = 'number';
      box.step = '1';
      box.title = label;
      box.setAttribute('aria-label', label);
      box.addEventListener('change', () => {
        this.setRange(Number(this._from.value), Number(this._to.value));
        this._refocus();
      });
    }
    this._redBlue = el('button', 'mv-scope-btn', 'Red to blue');
    this._redBlue.type = 'button';
    helpOn(this._redBlue, 'The sections from the blue marker to the red one (↑/↓ place them first)');
    this._redBlue.addEventListener('click', () => {
      const r = this.markerRange();
      if (r) this.setRange(r.from, r.to);
      this._refocus();
    });
    this._rangeBox = el('span', 'mv-range');
    this._rangeBox.append(this._from, el('span', '', '–'), this._to, this._redBlue);
    scope.append(this._rangeBox);
    // Any number at once: a box over the view adds every annotation of the cell inside it.
    const picks = el('div', 'mv-picks');
    this._boxButton = el('button', 'mv-scope-btn mv-box', '⬚ Box');
    this._boxButton.type = 'button';
    helpOn(this._boxButton, 'Then drag a box over the view: every annotation of the cell inside it moves too, '
      + 'through the surface; Alt-drag takes them out (b; Esc lets go)');
    this._boxButton.addEventListener('click', () => { this.boxSelect(); this._refocus(); });
    this._clear = el('button', 'mv-scope-btn mv-clear', 'Clear (Esc)');
    this._clear.type = 'button';
    helpOn(this._clear, 'Back to the chosen annotation alone: every annotation added or taken out by '
      + '⌘/Ctrl-click or a box goes, and the scope is This one (Esc). Choosing another annotation, or '
      + 'clicking on empty space, starts a new set too');
    this._clear.addEventListener('click', () => { this.clearPicks(); this._refocus(); });
    this._dragButton = el('button', 'mv-scope-btn mv-drag', '✥ Drag');
    this._dragButton.type = 'button';
    helpOn(this._dragButton, 'On: a drag over the view moves the set in the screen\'s plane (Xp, Yp; Zp held) '
      + 'instead of turning it. Square the view to the sections first (the view cube\'s +Z or −Z face) to keep them on '
      + 'their sections. Esc during a drag puts it back (d)');
    this._dragButton.addEventListener('click', () => { this.toggleDrag(); this._refocus(); });
    this._straightButton = el('button', 'mv-scope-btn mv-straighten-btn', '〰 Straighten');
    this._straightButton.type = 'button';
    helpOn(this._straightButton, 'Move what the arrows move toward the Target: a smooth curve through its neighbors '
      + 'along the skeleton (a zigzag goes, the process\'s own curve stays), the straight line through the stretch\'s '
      + 'neighbors, or a guide you draw (g). Each moves in X and Y on its own section; branch points and the ends at a '
      + 'tip stay put, as do the annotations around the stretch. Pick the stretch first (a box, ⌘-click, Its section, '
      + 'Sections). Then Intensity sets how far, Enter keeps, Esc puts it back (s)');
    this._straightButton.addEventListener('click', () => { this.straighten(); this._refocus(); });
    this._guideButton = el('button', 'mv-scope-btn mv-guide-btn', '↗ Guide');
    this._guideButton.type = 'button';
    helpOn(this._guideButton, 'Draw a guide over the view and put what the arrows move on it: an arrow (two clicks) or '
      + 'a curve (clicks, then Enter or a double click), at the chosen annotation\'s depth; a drag still turns the view. '
      + 'Then drag its handles to move it, and choose Centers or an edge. Esc lets go of a drawing (g)');
    this._guideButton.addEventListener('click', () => { this.drawGuide(); this._refocus(); });
    picks.append(this._boxButton, this._dragButton, this._straightButton, this._guideButton, this._clear);
    // The Target, Intensity and a guide's choices, shown while a straightening is open.
    this._straightRow = el('div', 'mv-straighten');
    const seg = (cls, items, pick) => {
      const box = el('div', `mv-seg ${cls}`);
      box.setAttribute('role', 'group');
      const buttons = items.map(([value, label, help]) => {
        const b = el('button', 'mv-seg-btn', label);
        b.type = 'button';
        helpOn(b, help);
        b.dataset.value = String(value);
        b.addEventListener('click', () => { pick(value); this._refocus(); });
        box.append(b);
        return b;
      });
      return { box, buttons };
    };
    this._goalSeg = seg('mv-goal', GOALS, (g) => this.setGoal(g));
    const intensityLabel = el('label', 'mv-strength-label', 'Intensity');
    this._strength = el('input', 'mv-strength');
    this._strength.type = 'range';
    this._strength.min = '0';
    this._strength.max = '100';
    this._strength.step = '5';
    this._strength.setAttribute('aria-label', 'Straighten intensity, percent');
    helpOn(this._strength, 'How far toward the Target: 0 % moves nothing, 100 % all the way (with Straight line, '
      + 'exactly on it). Done again from where the straightening began');
    this._strengthOut = el('span', 'mv-strength-out');
    this._strength.addEventListener('input', () => this.setIntensity(Number(this._strength.value) / 100));
    this._strength.addEventListener('change', () => this._refocus());
    intensityLabel.append(this._strength);
    this._putBack = el('button', 'mv-scope-btn', 'Put back (Esc)');
    this._putBack.type = 'button';
    helpOn(this._putBack, 'Undo the straightening: the annotations go back where they were before it');
    this._putBack.addEventListener('click', () => { this.putBackStraighten(); this._refocus(); });
    this._guideRow = el('div', 'mv-guide-row');
    this._kindSeg = seg('mv-guide-kind', [
      [false, 'Arrow', 'A straight guide: click its tail, then its head'],
      [true, 'Curve', 'A curved guide: click its points along the stretch, then Enter or a double click'],
    ], (curved) => this.setGuideCurved(curved));
    this._alignSeg = seg('mv-align', ALIGN_WORDS, (a) => this.setAlign(a));
    this._redraw = el('button', 'mv-scope-btn', 'Draw again (g)');
    this._redraw.type = 'button';
    helpOn(this._redraw, 'Draw the guide again: the annotations go back to where the straightening began until it is done');
    this._redraw.addEventListener('click', () => { this.drawGuide(); this._refocus(); });
    this._guideRow.append(this._kindSeg.box, this._alignSeg.box, this._redraw);
    this._straightRow.append(this._goalSeg.box, intensityLabel, this._strengthOut, this._putBack, this._guideRow);
    this._count = el('div', 'mv-count');

    const foot = el('div', 'mv-foot');
    // Keep (Enter): many sets moved and kept, each drawn where it is; Done (⇧Enter, Esc):
    // one build of the surface at the end.
    this._keep = el('button', 'mv-keep', 'Keep moves ⏎');
    this._keep.type = 'button';
    helpOn(this._keep, 'Keep these moves and start a new set (Enter). Nothing is built: the rings, skeleton and '
      + 'arrows show the moves; the surface is drawn again once, at Done');
    this._keep.addEventListener('click', () => { this.keep(); this._refocus(); });
    this._apply = el('button', 'mv-apply primary', 'Done: re-render ⇧⏎');
    this._apply.type = 'button';
    helpOn(this._apply, 'Leave move mode and draw the surface again with every move kept (Shift+Enter, or Esc): '
      + 'the server moves its copy of the cell; Viking is not changed');
    this._apply.addEventListener('click', () => { this.stop(); this._refocus(); });
    this._behind = el('div', 'mv-behind');
    this._undo = el('button', 'mv-undo', 'Undo this move');
    this._undo.type = 'button';
    helpOn(this._undo, 'Put this annotation back where the correction drew it');
    this._undo.addEventListener('click', () => {
      const t = this.target();
      if (t) this.remove(t.record, this.members(t));
      this._refocus();
    });
    this._kept = el('div', 'mv-kept');
    foot.append(this._keep, this._apply, this._undo);
    host.append(head, this._where, this._moved, scope, picks, this._straightRow, this._count, body, foot, this._behind,
      this._kept);
    host.hidden = true;
  }

  _refocus() {
    try { this.renderer.webgl?.domElement?.focus?.({ preventScroll: true }); } catch { /* none */ }
  }

  _renderPanel() {
    const host = this.dom?.panel;
    if (!host) return;
    const t = this.active ? this.target() : null;
    host.hidden = !t;
    if (!t) return;
    const { record, item, slot } = t;
    const tag = this.tagOf(record);
    const nodes = this.cachedNodes(record);
    const node = nodes?.find((n) => n.id === item.locationId) ?? null;
    const store = this.storeOf(record);
    const move = movesOf(store, tag)[String(item.locationId)] ?? { dx: 0, dy: 0, dz: 0 };
    const thickness = sectionUm(record);
    host.style.setProperty('--mv', this.renderer.markerColor?.(slot) ?? '#ffc107');
    this._title.textContent = `Move annotation ${item.locationId} · c${record.id} (${SLOT_WORDS[slot]})`;
    if (node) {
      const from = correctedXyz(node);
      const at = [from[0] + move.dx, from[1] + move.dy, from[2] + move.dz * thickness];
      const viking = Number.isFinite(node.manual_dz) ? node.z_section - node.manual_dz : node.z_section;
      const section = viking + move.dz;
      this._where.textContent = `X ${at[0].toFixed(2)}  Y ${at[1].toFixed(2)}  Z ${at[2].toFixed(2)} µm`
        + ` · section ${section}${move.dz ? ` (Viking ${viking})` : ''}`;
    } else {
      this._where.textContent = 'Loading the annotation…';
    }
    const pending = node && !sameMove(move, appliedMove(node));
    this._moved.textContent = `Moved ${movedWords(move)}${pending ? ' · not yet in the surface' : ''}`;
    this._moved.classList.toggle('pending', !!pending);
    this._moved.classList.toggle('limit', atLimit(move).some(Boolean));
    for (const [key, b] of this._axisButtons) b.classList.toggle('on', key === this.axis);
    for (const [key, b] of this._scopeButtons) b.classList.toggle('on', key === this.scope);
    this._rangeBox.hidden = this.scope !== 'range';
    if (this.range) {
      if (document.activeElement !== this._from) this._from.value = String(this.range.from);
      if (document.activeElement !== this._to) this._to.value = String(this.range.to);
    }
    this._redBlue.disabled = !this.markerRange();
    const members = this.members(t);
    const pick = this.pickOf(item.key);
    const inSet = new Set(members);
    const scoped = new Set(this._scoped(t));
    const added = [...pick.extra].filter((id) => inSet.has(id) && !scoped.has(id)).length;
    const out = [...pick.omit].filter((id) => scoped.has(id)).length;
    const where = this.scope === 'section' ? ` on section ${this._ownSection()?.from ?? '?'}`
      : this.scope === 'range' && this.range ? ` on sections ${this.range.from}–${this.range.to}` : '';
    const byHand = [added ? `${added} added` : '', out ? `${out} taken out` : ''].filter(Boolean).join(', ');
    this._count.textContent = `Moving ${members.length} annotation${members.length === 1 ? '' : 's'}${where}`
      + `${byHand ? ` (${byHand} by hand)` : ''} · ⌘/Ctrl-click or a box (b) adds or takes out`
      + `${this.hasSet() ? ' · Esc: this one alone' : ''}`;
    this._boxButton.classList.toggle('on', !!this.renderer.boxArmed);
    this._dragButton.classList.toggle('on', this.dragOn);
    this._straightButton.classList.toggle('on', !!this._straight);
    const open = !!this._straight || !!this._guide?.shown;
    this._straightRow.hidden = !open;
    this._guideButton.classList.toggle('on', !!this._guide?.shown);
    for (const b of this._goalSeg.buttons) b.classList.toggle('on', b.dataset.value === this.goal);
    for (const b of this._kindSeg.buttons) b.classList.toggle('on', b.dataset.value === String(this.guideCurved));
    for (const b of this._alignSeg.buttons) b.classList.toggle('on', b.dataset.value === this.align);
    this._guideRow.hidden = this.goal !== 'guide';
    if (document.activeElement !== this._strength) this._strength.value = String(Math.round(this.intensity * 100));
    this._strengthOut.textContent = `${Math.round(this.intensity * 100)} %${this._straight?.result
      ? ` · ${this._straight.result.moves.size} straightened` : ''}`;
    this._clear.disabled = !this.hasSet();
    if (document.activeElement !== this._stepSelect) this._stepSelect.value = String(this.step);
    this._note.textContent = `${this._axisLabel()}: ${axisNote(this.axis, this.step, {
      frame: this.renderer.viewAxes?.(record.source), shift: this._shiftOf(record, node),
    })}`;
    // Done always leaves; it builds only what is behind.
    this._apply.disabled = !!this.applying;
    const behind = this.pendingOf(record).length;
    this._behind.textContent = behind
      ? `The surface is ${behind} move${behind === 1 ? '' : 's'} behind: Done draws ${behind === 1 ? 'it' : 'them'} (one build)`
      : this.applying ? 'Drawing the surface again…' : 'The surface is up to date';
    this._behind.classList.toggle('pending', behind > 0);
    const set = movesOf(store, tag);
    this._undo.disabled = !members.some((id) => set[String(id)]);
    this._undo.textContent = members.length > 1 ? `Undo these ${members.length} moves` : 'Undo this move';
    const counts = moveCounts(store, tag);
    this._kept.textContent = `${counts.here} move${counts.here === 1 ? '' : 's'} kept for c${record.id} under `
      + `${tagWords(tag)}. Kept in this page and its saved sessions; never written to Viking.`;
    this._drawGizmo();
  }

  /** The volume's X, Y and Z as the screen sees them, and the axis chosen. */
  _drawGizmo() {
    const svg = this._gizmo;
    if (!svg || this.dom?.panel?.hidden) return;
    // The volume's own axes: a placed volume (2.89.0) may be turned or scaled in the view.
    const frame = this.renderer.viewAxes?.(this.target?.()?.record?.source ?? null);
    svg.replaceChildren();
    if (!frame) return;
    const add = (name, attrs, text) => {
      const e = document.createElementNS(SVG, name);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
      if (text !== undefined) e.textContent = text;
      svg.append(e);
      return e;
    };
    const c = 38;
    const len = 26;
    add('rect', { x: 1, y: 1, width: 74, height: 74, rx: 6, class: 'mv-gz-frame' });
    // The screen's own axes: Xp right, Yp up; Zp out of the screen, a dot.
    add('text', { x: 72, y: 73, 'text-anchor': 'end', class: 'mv-gz-screen' }, 'Xp→');
    add('text', { x: 4, y: 11, class: 'mv-gz-screen' }, '↑Yp');
    const dot = (v) => [v[0] * frame.right[0] + v[1] * frame.right[1] + v[2] * frame.right[2],
      v[0] * frame.up[0] + v[1] * frame.up[1] + v[2] * frame.up[2]];
    const chosen = this.axis;
    for (const [axis, v, cls] of [['x', [1, 0, 0], 'x'], ['y', [0, 1, 0], 'y'], ['z', [0, 0, 1], 'z']]) {
      const [sx, sy] = dot(v);
      const x = c + sx * len;
      const y = c - sy * len;
      add('line', { x1: c, y1: c, x2: x, y2: y, class: `mv-gz-axis mv-gz-${cls}${chosen === axis ? ' on' : ''}` });
      add('text', { x: c + sx * (len + 7), y: c - sy * (len + 7) + 3, 'text-anchor': 'middle',
        class: `mv-gz-label mv-gz-${cls}` }, axis.toUpperCase());
    }
    add('circle', { cx: c, cy: c, r: 2.2, class: 'mv-gz-origin' });
  }

  // -- the cell panel's section ----------------------------------------------------------

  /** The summary beside the section's name: "3 · 1 not applied", or "none". */
  summary(record) {
    const tag = this.tagOf(record);
    const n = Object.keys(movesOf(this.storeOf(record), tag)).length;
    if (!n) return 'none';
    const pending = this.pendingOf(record).length;
    return `${n}${pending ? ` · ${pending} not applied` : ''}`;
  }

  /**
   * The Manual moves section: Show moves, the setting the moves are kept under (and how
   * many the other settings hold), a row a move -- tick to choose, click the Location ID
   * to select it -- and Move, Delete chosen, Reset all, Apply.  `helpers.showToggle` is
   * app.js's checkbox maker; `apply(changes)` sets the cell's display.
   */
  buildSection(body, record, { showToggle, apply }) {
    const tag = this.tagOf(record);
    const store = this.storeOf(record);
    const nodes = this.cachedNodes(record);
    if (!nodes) this.nodesFor(record).then(() => this.hooks.renderNeuronList(), () => {});
    showToggle(body, 'Show moves', record.display?.showMoves !== false,
      (on) => Promise.resolve(apply({ showMoves: on })).then(() => this.update()),
      'An arrow for each annotation moved by hand, from where Viking\'s correction drew it to where '
      + 'it was moved, at true scale. The chosen ones are drawn in their marker\'s color.');
    const counts = moveCounts(store, tag);
    const under = document.createElement('div');
    under.className = 'mv-under';
    under.textContent = tag ? `Under ${tagWords(tag)}` : 'Not loaded with a setting';
    if (counts.elsewhere) {
      under.textContent += `; ${counts.elsewhere} more under ${counts.other.map(([t, n]) => `${tagWords(t)} (${n})`)
        .join(', ')}, applied when the cell is drawn with that setting`;
    }
    body.append(under);

    const rows = moveRows(store, tag, nodes || []);
    const chosen = new Set();
    const actions = document.createElement('div');
    actions.className = 'mv-actions';
    const button = (text, title, onClick, cls = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      helpOn(b, title);
      if (cls) b.className = cls;
      b.addEventListener('click', onClick);
      actions.append(b);
      return b;
    };
    button('Move…', 'Move the selected annotation by hand (also g, with an annotation selected): '
      + '←/→ along an axis, 1–7 choose the axis', () => this.start());
    const del = button('Delete chosen', 'Delete the ticked moves: those annotations go back where the correction drew them',
      () => this.remove(record, [...chosen]));
    const reset = button('Reset all', `Delete every move of c${record.id} under this setting (moves under other settings stay)`,
      () => {
        if (window.confirm(`Delete all ${rows.length} manual move(s) of c${record.id} under ${tagWords(tag)}?`)) {
          this.reset(record);
        }
      });
    const pending = this.pendingOf(record).length;
    const applyButton = button(pending ? `Apply ${pending}` : 'Apply', 'Draw the cell again with its moves',
      () => this.apply(record), pending ? 'primary' : '');
    applyButton.disabled = !pending;
    del.disabled = true;
    reset.disabled = !rows.length;

    if (rows.length) {
      const table = document.createElement('table');
      table.className = 'mv-table';
      const head = document.createElement('tr');
      const all = document.createElement('input');
      all.type = 'checkbox';
      helpSign(all, 'Tick every move');
      const boxes = [];
      let lastTicked = -1;
      const tick = (index, on) => {
        const [box, id] = boxes[index];
        box.checked = on;
        if (on) chosen.add(id); else chosen.delete(id);
      };
      const sync = () => {
        del.disabled = !chosen.size;
        del.textContent = chosen.size ? `Delete ${chosen.size}` : 'Delete chosen';
        all.checked = chosen.size === rows.length;
        all.indeterminate = chosen.size > 0 && chosen.size < rows.length;
      };
      all.addEventListener('change', () => {
        for (const [box, id] of boxes) {
          box.checked = all.checked;
          if (all.checked) chosen.add(id); else chosen.delete(id);
        }
        sync();
      });
      const th0 = document.createElement('th');
      th0.append(all);
      head.append(th0);
      for (const [text, help] of [['ID', 'Viking\'s Location ID. Click: select it and look at it.'],
        ['Sec', 'The section it is drawn on (Viking\'s, when moved in Z, in the tooltip). Click a section: tick every move on it.'],
        ['ΔX', 'X move, µm'], ['ΔY', 'Y move, µm'], ['ΔZ', 'Z move, sections']]) {
        const th = document.createElement('th');
        th.textContent = text;
        helpOn(th, help);
        head.append(th);
      }
      head.append(document.createElement('th'));
      const thead = document.createElement('thead');
      thead.append(head);
      const tbody = document.createElement('tbody');
      for (const row of rows) {
        const tr = document.createElement('tr');
        if (!row.found) tr.className = 'mv-gone';
        const cell = (text, cls = 'mv-num') => {
          const td = document.createElement('td');
          td.className = cls;
          td.textContent = text;
          tr.append(td);
          return td;
        };
        const td0 = document.createElement('td');
        const box = document.createElement('input');
        box.type = 'checkbox';
        const index = boxes.length;
        helpSign(box, 'Tick to choose; Shift-click ticks every row from the last one ticked');
        box.addEventListener('click', (event) => {
          // Shift: the rows between this one and the last one ticked take this one's state.
          if (event.shiftKey && lastTicked >= 0 && lastTicked !== index) {
            const [a, b] = lastTicked < index ? [lastTicked, index] : [index, lastTicked];
            for (let i = a; i <= b; i += 1) tick(i, box.checked);
          } else {
            tick(index, box.checked);
          }
          lastTicked = index;
          sync();
        });
        boxes.push([box, row.id, row.section]);
        td0.append(box);
        tr.append(td0);
        const idCell = document.createElement('td');
        const link = document.createElement('button');
        link.type = 'button';
        link.className = 'mv-id';
        link.textContent = String(row.id);
        helpOn(link, row.found ? `Select annotation ${row.id} and look at it` : 'No longer in the cell (deleted in Viking?)');
        link.disabled = !row.found;
        link.addEventListener('click', () => this.hooks.fly(record, row.id));
        idCell.append(link);
        tr.append(idCell);
        const sec = cell(row.section ?? '—');
        if (row.section !== null) {
          // Every move on this section at once (a section moved as a whole); again: none of them.
          sec.classList.add('mv-secpick');
          helpOn(sec, `Tick every move on section ${row.section}${row.dz && row.vikingSection !== null
            ? ` (Viking's section ${row.vikingSection})` : ''}`);
          sec.addEventListener('click', () => {
            const on = boxes.filter(([, , s]) => s === row.section);
            const all = on.every(([b]) => b.checked);
            boxes.forEach(([, , s], i) => { if (s === row.section) tick(i, !all); });
            sync();
          });
        }
        cell(signedMove(row.dx));
        cell(signedMove(row.dy));
        cell(signedMove(row.dz, 0));
        helpOn(tr, `Annotation ${row.id}: ${row.um.toFixed(3)} µm in X and Y`
          + `${row.dz ? `, ${Math.abs(row.dz)} section${Math.abs(row.dz) === 1 ? '' : 's'} ${row.dz > 0 ? 'up' : 'down'} in Z` : ''}`);
        const x = document.createElement('td');
        const kill = document.createElement('button');
        kill.type = 'button';
        kill.className = 'mv-del';
        kill.textContent = '✕';
        helpSign(kill, `Delete the move of ${row.id}`);
        kill.addEventListener('click', () => this.remove(record, [row.id]));
        x.append(kill);
        tr.append(x);
        tbody.append(tr);
      }
      table.append(thead, tbody);
      const wrap = document.createElement('div');
      wrap.className = 'mv-table-wrap';
      wrap.append(table);
      body.append(wrap);
    }
    body.append(actions);
  }
}
