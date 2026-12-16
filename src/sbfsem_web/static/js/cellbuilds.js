/**
 * One build per cell on this page, the newest wins, and one Stop for all of them (2.169.0).
 *
 * On 2026-12-16 the user changed a cell's render settings several times while it built and
 * found the builds piling up on the server, and pressed Stop and saw the server keep
 * building.  Until then a draw a newer one had retired let go of its job only at its next
 * poll (up to two seconds), and Stop reached only the loads that had one: a rebuild after
 * a settings change, Apply to all or an error map had none, so the Stop a load showed left
 * them running.
 *
 * `begin(key)` starts the build of cell `key` (`source/id`: an ID is numbered per volume)
 * and aborts the one before it at once, so its poll ends and its job is let go of now.
 * `track(controller)` adds other work the 3D view waits on (an error map's measurement), so
 * Stop ends it too.  `stopAll()` aborts every one, and `onChange` hears whenever the
 * number under way changes (the Stop buttons' visibility).
 *
 * The page also names itself to the server (`pageId`, `?page=` on the mesh route), which
 * lets go of the page's earlier builds of a cell by itself when a newer one is asked for,
 * and of all of them on Stop (`DELETE /api/mesh-jobs?page=`), so they end on the server
 * even when the page's own cancel is lost.  Pure: node-tested (tests/js/test_cellbuilds.mjs).
 */

/** Why a build was aborted: `reason` on the AbortSignal. */
export const SUPERSEDED = 'superseded';
export const STOPPED = 'stopped';

/** A page id the server accepts (`^[A-Za-z0-9_-]{1,64}$`): random, one per tab and load. */
export function makePageId(random = Math.random) {
  const id = globalThis.crypto?.randomUUID?.().replace(/-/g, '');
  if (id) return id;
  let s = '';
  for (let i = 0; i < 24; i += 1) s += Math.floor(random() * 36).toString(36);
  return s;
}

export class CellBuilds {
  /** @param {{ onChange?: (count: number) => void }} [options] */
  constructor({ onChange = null } = {}) {
    this.byKey = new Map();     // cell key -> its build's AbortController
    this.others = new Set();    // other work's AbortControllers (error maps)
    this.onChange = onChange;
  }

  /** How many builds and other tracked work are under way. */
  get count() {
    return this.byKey.size + this.others.size;
  }

  _changed() {
    try { this.onChange?.(this.count); } catch (error) { console.error(error); }
  }

  /**
   * A build of cell `key` begins: the one before it is aborted (`SUPERSEDED`).  Answers
   * `{ signal, end() }`; `end` takes this build off the list (a newer one is left alone).
   */
  begin(key) {
    const before = this.byKey.get(key);
    const controller = new AbortController();
    this.byKey.set(key, controller);
    if (before) before.abort(SUPERSEDED);
    this._changed();
    return {
      signal: controller.signal,
      end: () => {
        if (this.byKey.get(key) === controller) {
          this.byKey.delete(key);
          this._changed();
        }
      },
    };
  }

  /** Abort cell `key`'s build, if any (the cell was unloaded).  Answers whether there was one. */
  cancel(key, reason = STOPPED) {
    const controller = this.byKey.get(key);
    if (!controller) return false;
    this.byKey.delete(key);
    controller.abort(reason);
    this._changed();
    return true;
  }

  /** Other work Stop ends (`controller` an AbortController).  Answers the function that untracks it. */
  track(controller) {
    this.others.add(controller);
    this._changed();
    return () => {
      if (this.others.delete(controller)) this._changed();
    };
  }

  /** Abort everything under way.  Answers how many were. */
  stopAll() {
    const all = [...this.byKey.values(), ...this.others];
    this.byKey.clear();
    this.others.clear();
    for (const controller of all) controller.abort(STOPPED);
    if (all.length) this._changed();
    return all.length;
  }
}
