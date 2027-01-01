// The Visualizations menu on the page (asked for 2026-10-19): a dropdown in an open
// cell's row, the same list in the right-click menu with a follow-up "apply to all
// cells", and a small window to delete, share and import them.  The rules are
// visualizations.js; app.js gives this what it acts through:
//
//   ctx = { apply(record, vis), applyTo(record, vis, plan, choice), keepRender(record, vis),
//           renderChanged(record), records(), selected(), ownRender(key), lookChanges(key, vis),
//           status(text), flare(text),
//           hasBoundary(source), fail(error), keep(kind, fn), where() }
//
// Since 2.119.0 the saved ones are kept on the server under the person's sign-in, and this
// browser's store is its copy: a change goes through `ctx.keep('looks', fn)`, which makes it
// on the copy and sends it (personalsync.js); `ctx.where()` says where they are kept.

import {
  BUILT_IN, applyPlan, choiceTargets, fileName, fromCell, fromFile, loadSaved, lookChoices, matching, overrideAsk,
  overrideText, storeSaved, toFile, withSaved, withoutNamed,
} from './visualizations.js';
import { helpOn } from './helphover.js';

/** Make a change on the saved looks: through the server's copy where the page has one. */
function keep(ctx, fn) {
  return ctx.keep ? ctx.keep('looks', fn) : fn(globalThis.localStorage);
}

/** Where the saved looks are kept, in words. */
const keptWhere = (ctx) => ctx.where?.() ?? 'in this browser';
const onServer = (ctx) => keptWhere(ctx) !== 'in this browser';

/** Every visualization offered: the built-in ones, then the person's own. */
export function allVisualizations() {
  return [...BUILT_IN, ...loadSaved()];
}

const ACTIONS = Object.freeze({ save: '@save', manage: '@manage' });

/** Save `text` as a file named `name`, as a download link would. */
function download(text, name) {
  const href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}

/** Ask for a name and keep `record`'s look under it; the saved visualization, or null. */
export function saveLook(record, ctx) {
  const name = window.prompt(`Save c${record.id}'s look as a visualization named:`, '');
  if (!name || !name.trim()) return null;
  const list = loadSaved();
  const replacing = list.some((v) => v.name.toLowerCase() === name.trim().toLowerCase());
  if (replacing && !window.confirm(`Replace the saved visualization "${name.trim()}"?`)) return null;
  // Where the cell's volume is placed now (2.89.0) goes with it, unless it is in its own frame.
  const vis = fromCell(record, name.trim(), { placement: ctx.placement?.(record.source) ?? null });
  if (!keep(ctx, (store) => storeSaved(withSaved(loadSaved(store), vis), store))) {
    ctx.flare('This browser would not keep it (private window, or storage blocked): use Manage → Save to a file');
    return null;
  }
  ctx.status(`Saved "${vis.name}" ${keptWhere(ctx)}: it is in every cell's Look list`);
  return vis;
}

/**
 * The dropdown for an open cell's row: the visualization the cell shows now (or
 * "Custom look"), every visualization to choose, Save this cell's look, and Manage.
 */
export function visualizationSelect(record, ctx) {
  const select = document.createElement('select');
  select.className = 'vis-select';
  select.setAttribute('aria-label', `c${record.id}'s visualization`);
  const list = allVisualizations();
  const now = matching(record, list, { hasBoundary: ctx.hasBoundary });
  const custom = new Option('Custom look', '');
  custom.disabled = true;
  select.append(custom);
  const group = (label, items) => {
    if (!items.length) return;
    const g = document.createElement('optgroup');
    g.label = label;
    for (const vis of items) {
      const o = new Option(vis.name, vis.id);
      o.title = vis.note || '';
      g.append(o);
    }
    select.append(g);
  };
  group('The lab\'s, and emphasis', BUILT_IN);
  group(onServer(ctx) ? 'Yours' : 'Saved in this browser', list.filter((v) => !BUILT_IN.includes(v)));
  const more = document.createElement('optgroup');
  more.label = 'More';
  more.append(new Option('Save this cell\'s look as…', ACTIONS.save), new Option('Manage, share and import…', ACTIONS.manage));
  select.append(more);
  select.value = now ? now.id : '';
  helpOn(select, now
    ? `${now.name}${now.note ? `\n\n${now.note}` : ''}`
    : 'This cell\'s look matches no visualization: Save this cell\'s look keeps it');
  select.addEventListener('click', (event) => event.stopPropagation());
  select.addEventListener('change', async () => {
    const value = select.value;
    select.value = now ? now.id : '';
    if (value === ACTIONS.save) { saveLook(record, ctx); ctx.changed?.(); return; }
    if (value === ACTIONS.manage) { openManager(select, record, ctx); return; }
    const vis = list.find((v) => v.id === value);
    if (!vis) return;
    // Below the dropdown, as the right-click menu's offer is where the menu was (2.167.0).
    const box = select.getBoundingClientRect();
    const drawing = ctx.apply(record, vis);
    offerLook(vis, record, ctx, { x: box.left, y: box.bottom + 4 });
    await drawing;
  });
  return select;
}

/**
 * The right-click menu's Visualizations submenu: `[[label, action]]`, each visualization
 * applied to `record`, then a button to apply it to every cell too, near (`x`, `y`).
 */
export function visualizationItems(record, ctx, { x, y }) {
  const list = allVisualizations();
  const now = matching(record, list, { hasBoundary: ctx.hasBoundary });
  const items = list.map((vis) => [`${now?.id === vis.id ? '✓ ' : ''}${vis.name}`, async () => {
    // Offered at once, while the cell is drawn: applying sets the look before it waits on the build.
    const drawing = ctx.apply(record, vis);
    offerLook(vis, record, ctx, { x, y });
    await drawing;
  }]);
  items.push(['Save this cell\'s look as…', () => { saveLook(record, ctx); ctx.changed?.(); }]);
  return items;
}

let offer = null;

/** Take the "apply to all cells" button away. */
export function dismissApplyAll() {
  if (!offer) return;
  offer.remove();
  offer = null;
}

/**
 * What follows a look chosen for `record` (2.167.0), near (`x`, `y`): with other cells loaded,
 * the look to all of them or to the selected ones, whole (appearance+render) or its appearance
 * alone; and where the look changed `record`'s render, Keep its render (the look's appearance,
 * the cell's own render).  Nothing when there is nothing to offer.
 */
export function offerLook(vis, record, ctx, { x, y }) {
  const choices = lookChoices({ total: ctx.records().length, selected: ctx.selected?.() ?? [],
    visible: ctx.visible?.() ?? [], key: record.key });
  const keep = !!ctx.renderChanged?.(record);
  if (choices.length || keep) offerApplyAll(vis, record, ctx, { x, y }, { choices, keep });
}

/** A box of buttons near (`x`, `y`) that goes with any click elsewhere, or Esc; `onGone` when it does. */
function offerBox(x, y, children, { label = '', onGone = null } = {}) {
  dismissApplyAll();
  const box = document.createElement('div');
  box.className = 'vis-offer';
  box.setAttribute('role', 'dialog');
  if (label) box.setAttribute('aria-label', label);
  box.append(...children);
  document.body.append(box);
  offer = box;
  const rect = box.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(x, window.innerWidth - rect.width - 8))}px`;
  box.style.top = `${Math.max(8, Math.min(y, window.innerHeight - rect.height - 8))}px`;
  const away = (event) => {
    if (box.contains(event.target)) return;
    gone();
  };
  const key = (event) => { if (event.key === 'Escape') gone(); };
  const gone = () => {
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', key, true);
    if (offer === box) { dismissApplyAll(); onGone?.(); }
  };
  box.addEventListener('vis-offer-done', () => {
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', key, true);
  });
  // After the click that chose it has finished.
  setTimeout(() => {
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
  }, 0);
  return box;
}

/** A button for an offer box: `act` runs after the box is gone. */
function offerButton(text, title, className, act, { disabled = false } = {}) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = text;
  helpOn(button, title);
  if (className) button.className = className;
  button.disabled = disabled;
  button.addEventListener('click', async (event) => {
    event.stopPropagation();
    const box = button.closest('.vis-offer');
    box?.dispatchEvent(new Event('vis-offer-done'));
    dismissApplyAll();
    await act();
  });
  return button;
}

/**
 * The look's offer near (`x`, `y`): James's four choices (`choices`, lookChoices), each applying
 * `vis` to all or to the selected cells, whole or its appearance alone (each cell's render kept);
 * and with `keep`, one that gives `record` back its own render.  They go with any click
 * elsewhere, or Esc (asked for: "this disappears if a user clicks anywhere else -- assume they
 * only wanted to apply to the one cell").
 */
export function offerApplyAll(vis, record, ctx, { x, y }, { choices = [], keep = false } = {}) {
  const buttons = [];
  if (choices.length) {
    // "Apply changes to…", as at the foot of Render settings (2.198.0): a row per kind of apply,
    // its cells in the user's order (all, selected, visible).
    const box = document.createElement('fieldset');
    box.className = 'vis-offer-apply';
    const legend = document.createElement('legend');
    legend.textContent = 'Apply changes to\u2026';
    box.append(legend);
    for (const [group, words] of [['render', 'Appearance + render'], ['appearance', 'Appearance only']]) {
      const name = document.createElement('span');
      name.className = 'vis-offer-group';
      name.textContent = words;
      box.append(name);
      for (const choice of choices.filter((c) => c.group === group)) {
        const button = offerButton(choice.text, choice.title, '',
          () => applyChoice(vis, record, ctx, choice, { x, y }), { disabled: choice.disabled });
        button.dataset.choice = choice.id;
        button.setAttribute('aria-label', choice.label);
        if (choice.id === 'all-render') button.classList.add('primary');
        box.append(button);
      }
    }
    buttons.push(box);
  }
  if (keep) {
    const own = offerButton(`Keep c${record.id}'s render`,
      `The look's appearance only on c${record.id}: what is shown, colors, finish and opacity, `
      + 'with the render technique and options it had', 'vis-offer-keep', () => ctx.keepRender(record, vis));
    own.dataset.choice = 'keep';
    buttons.push(own);
  }
  offerBox(x, y, buttons, { label: `Apply "${vis.name}" to more cells` });
}

/**
 * One of the four choices: its cells, and before an appearance+render apply that would change
 * the render of cells given one of their own, the question (asked for, 2026-12-16): Override,
 * or Keep their render (they take the appearance only).  Esc or a click elsewhere applies
 * nothing more.
 */
export async function applyChoice(vis, record, ctx, choice, { x, y }) {
  const keys = ctx.records().map((r) => r.key);
  const targets = choiceTargets(choice, { keys, selected: ctx.selected?.() ?? [], visible: ctx.visible?.() ?? [],
    key: record.key });
  const asked = overrideAsk(choice, targets, {
    key: record.key,
    own: (k) => !!ctx.ownRender?.(k),
    changes: (k) => ctx.lookChanges ? !!ctx.lookChanges(k, vis) : true,
  });
  if (!asked.length) {
    await ctx.applyTo(record, vis, applyPlan(choice, targets), choice);
    return;
  }
  const labels = asked.map((k) => `c${ctx.records().find((r) => r.key === k)?.id ?? k}`);
  const text = document.createElement('div');
  text.className = 'vis-offer-question';
  text.textContent = overrideText(labels);
  const go = (override) => () => ctx.applyTo(record, vis, applyPlan(choice, targets, { asked, override }), choice);
  const yes = offerButton('Override', `Every cell takes "${vis.name}"'s render, theirs too`, 'primary', go(true));
  yes.dataset.choice = 'override';
  const no = offerButton('Keep their render',
    `Those cells take "${vis.name}"'s appearance only and keep their own render; the others take the whole look`,
    '', go(false));
  no.dataset.choice = 'keep-theirs';
  offerBox(x, y, [text, yes, no], { label: 'Override their own render?' });
}

let manager = null;

/**
 * A small window under `anchor`: every visualization with a box to tick; Delete (the
 * saved ones), Save to a file (the ticked ones, or all saved when none is ticked),
 * Import from a file, Close.
 */
export function openManager(anchor, record, ctx) {
  manager?.remove();
  const box = document.createElement('div');
  box.className = 'vis-manager';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-label', 'Manage visualizations');
  const close = () => {
    box.remove();
    if (manager === box) manager = null;
    document.removeEventListener('pointerdown', away, true);
    document.removeEventListener('keydown', key, true);
  };
  const away = (event) => { if (!box.contains(event.target) && event.target !== anchor) close(); };
  const key = (event) => { if (event.key === 'Escape') close(); };
  const draw = () => {
    box.replaceChildren();
    const title = document.createElement('div');
    title.className = 'vis-manager-title';
    title.textContent = 'Visualizations';
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'icon-btn';
    x.textContent = '✕';
    x.title = 'Close';
    x.addEventListener('click', close);
    title.append(x);
    box.append(title);
    const saved = loadSaved();
    const ticked = new Set();
    const list = document.createElement('div');
    list.className = 'vis-manager-list';
    for (const vis of [...BUILT_IN, ...saved]) {
      const row = document.createElement('label');
      row.className = 'vis-manager-row';
      const tick = document.createElement('input');
      tick.type = 'checkbox';
      tick.addEventListener('change', () => {
        if (tick.checked) ticked.add(vis.id); else ticked.delete(vis.id);
        sync();
      });
      const name = document.createElement('span');
      name.textContent = vis.name;
      const kind = document.createElement('span');
      kind.className = 'vis-manager-kind';
      kind.textContent = BUILT_IN.includes(vis) ? 'built in' : (onServer(ctx) ? 'yours' : 'saved here');
      helpOn(row, vis.note || '');
      row.append(tick, name, kind);
      list.append(row);
    }
    box.append(list);
    const actions = document.createElement('div');
    actions.className = 'vis-manager-actions';
    const button = (text, title, fn) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      helpOn(b, title);
      b.addEventListener('click', fn);
      actions.append(b);
      return b;
    };
    const del = button('Delete', `Delete the ticked visualizations you saved (built-in ones stay)${onServer(ctx)
      ? ': from every computer you sign in on' : ''}`, () => {
      const ids = [...ticked].filter((id) => saved.some((v) => v.id === id));
      if (!ids.length) return;
      const gone = saved.filter((v) => ids.includes(v.id)).map((v) => v.name);
      const names = gone.map((name) => `"${name}"`);
      if (!window.confirm(`Delete ${names.join(', ')}${onServer(ctx) ? ' from every computer you sign in on'
        : ' from this browser'}?`)) return;
      keep(ctx, (store) => storeSaved(withoutNamed(loadSaved(store), gone), store));
      ctx.status(`Deleted ${names.length} saved visualization${names.length === 1 ? '' : 's'}`);
      ctx.changed?.();
      draw();
    });
    const save = button('Save to a file', 'Save the ticked visualizations (or, with none ticked, every one you saved) '
      + 'to a file to send to someone, who brings them in with Import', () => {
      const all = [...BUILT_IN, ...saved];
      const chosen = ticked.size ? all.filter((v) => ticked.has(v.id)) : saved;
      if (!chosen.length) {
        ctx.flare('Tick the visualizations to save to a file (you have saved none yet)');
        return;
      }
      download(toFile(chosen), fileName(chosen));
      ctx.status(`Saved ${chosen.length} visualization${chosen.length === 1 ? '' : 's'} to ${fileName(chosen)}`);
    });
    button('Import from a file…', 'Bring in the visualizations of a file someone saved with Save to a file', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        try {
          const { items, skipped } = fromFile(await file.text());
          const kept = keep(ctx, (store) => {
            let next = loadSaved(store);
            for (const vis of items) next = withSaved(next, vis);
            return storeSaved(next, store);
          });
          if (!kept) throw new Error('this browser would not keep them (private window, or storage blocked)');
          ctx.status(`Imported ${items.length} visualization${items.length === 1 ? '' : 's'} from ${file.name}`
            + `${skipped ? ` (${skipped} unreadable, left out)` : ''}; a saved one of the same name was replaced`);
          ctx.changed?.();
          draw();
        } catch (error) {
          ctx.flare(`Not imported: ${error.message}`);
        }
      });
      input.click();
    });
    const apply = button('Apply to this cell', `Apply the ticked visualization to c${record.id}`, async () => {
      const all = [...BUILT_IN, ...saved];
      const vis = all.find((v) => ticked.has(v.id));
      if (!vis) return;
      close();
      await ctx.apply(record, vis);
    });
    const sync = () => {
      const savedTicked = [...ticked].filter((id) => saved.some((v) => v.id === id)).length;
      del.disabled = !savedTicked;
      del.textContent = savedTicked ? `Delete ${savedTicked}` : 'Delete';
      save.textContent = ticked.size ? `Save ${ticked.size} to a file` : 'Save to a file';
      apply.disabled = ticked.size !== 1;
    };
    sync();
    box.append(actions);
    const hint = document.createElement('div');
    hint.className = 'vis-manager-hint';
    hint.textContent = `${onServer(ctx)
      ? 'The looks you save are kept on the server under your sign-in: every computer you sign in on has them.'
      : 'Saved visualizations are kept in this browser.'} To share one with someone else, save it to a file `
      + 'and send the file; they import it.';
    box.append(hint);
  };
  draw();
  document.body.append(box);
  manager = box;
  const at = anchor.getBoundingClientRect();
  const rect = box.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - rect.width - 8))}px`;
  box.style.top = `${Math.max(8, Math.min(at.bottom + 4, window.innerHeight - rect.height - 8))}px`;
  setTimeout(() => {
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', key, true);
  }, 0);
  return box;
}
