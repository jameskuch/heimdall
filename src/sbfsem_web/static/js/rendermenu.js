// The Render dropdown in an open cell's row, beside Look, and the right-click menu's
// Renders submenu (2.114.0): a cell's default, the render remembered for it, and the
// renders kept for it under names (namedrenders.js), to draw it with one pick, and to
// save, rename or delete them.  app.js gives what it acts through:
//
//   ctx = { choices(record) (namedrenders.renderChoices), apply(record, choice),
//           save(record, name), rename(record, from, to), remove(record, name),
//           status(text), flare(text), changed(), where() }
//
// Since 2.119.0 the named renders are kept on the server under the person's sign-in
// (personalsync.js); `ctx.where()` says where, in words.

import { MAX_PER_CELL, cleanName } from './namedrenders.js';
import { helpOn } from './helphover.js';

const ACTIONS = Object.freeze({ save: '@save', rename: '@rename', remove: '@delete' });

const WHY = Object.freeze({
  name: 'A render needs a name',
  full: `A cell keeps ${MAX_PER_CELL} renders at most: delete one first`,
  storage: 'This browser would not keep it (a private window, or storage turned off)',
  taken: 'Another of this cell\'s renders has that name',
  missing: 'That render is no longer kept for this cell',
});

/** Ask for a name and keep the render `record` is drawn with now under it. */
export function saveRender(record, ctx) {
  const asked = window.prompt(`Save c${record.id}'s render, as it is drawn now, as:`, '');
  if (asked === null) return false;
  const name = cleanName(asked);
  if (!name) { ctx.flare(WHY.name); return false; }
  const kept = ctx.choices(record).choices
    .find((c) => c.group === 'named' && c.name.toLowerCase() === name.toLowerCase());
  if (kept && !window.confirm(`Replace c${record.id}'s render "${kept.name}" with the one it is drawn with now?`)) {
    return false;
  }
  const done = ctx.save(record, name);
  if (!done.ok) { ctx.flare(WHY[done.why] ?? WHY.storage); return false; }
  ctx.status(`Saved c${record.id}'s render as "${name}" ${ctx.where?.() ?? 'in this browser'}: its Render list offers it`);
  ctx.changed();
  return true;
}

function renameRender(record, choice, ctx) {
  const asked = window.prompt(`Rename c${record.id}'s render "${choice.name}" to:`, choice.name);
  if (asked === null || cleanName(asked) === choice.name) return;
  const done = ctx.rename(record, choice.name, asked);
  if (!done.ok) { ctx.flare(WHY[done.why] ?? WHY.storage); return; }
  ctx.status(`c${record.id}'s render "${choice.name}" is "${cleanName(asked)}" now`);
  ctx.changed();
}

function deleteRender(record, choice, ctx) {
  const from = (ctx.where?.() ?? 'in this browser') === 'in this browser' ? 'this browser' : 'every computer you sign in on';
  if (!window.confirm(`Delete c${record.id}'s render "${choice.name}" from ${from}? The cell stays drawn as it is.`)) return;
  if (!ctx.remove(record, choice.name)) { ctx.flare(WHY.missing); return; }
  ctx.status(`Deleted c${record.id}'s render "${choice.name}"`);
  ctx.changed();
}

/**
 * The dropdown for an open cell's row: the render the cell is drawn with (or
 * "Unsaved render"), its default, the remembered one, those saved under names, and
 * Save this render as…, with Rename and Delete for the named one it is drawn with.
 */
export function renderSelect(record, ctx) {
  const { choices, now, unsaved } = ctx.choices(record);
  const current = choices.find((c) => c.id === now) ?? null;
  const select = document.createElement('select');
  select.className = 'render-select';
  select.setAttribute('aria-label', `c${record.id}'s render`);
  if (!current) {
    const o = new Option('Unsaved render', '');
    o.disabled = true;
    select.append(o);
  }
  const group = (label, items) => {
    if (!items.length) return;
    const g = document.createElement('optgroup');
    g.label = label;
    g.append(...items);
    select.append(g);
  };
  const option = (c) => {
    const o = new Option(c.label, c.id);
    o.title = c.title || '';
    return o;
  };
  group('This cell', choices.filter((c) => c.group === 'cell').map(option));
  group(`Saved for c${record.id}`, choices.filter((c) => c.group === 'named').map(option));
  const more = [new Option('Save this render as…', ACTIONS.save)];
  if (current?.group === 'named') {
    more.push(new Option(`Rename "${current.name}"…`, ACTIONS.rename),
      new Option(`Delete "${current.name}"`, ACTIONS.remove));
  }
  group('More', more);
  select.value = current ? current.id : '';
  helpOn(select, current
    ? `Drawn with ${current.group === 'named' ? `"${current.label}"` : `its ${current.label.toLowerCase()} render`}`
      + `${current.title ? `\n\n${current.title}` : ''}\n\nPick another to draw c${record.id} with it.`
    : `An unsaved render${unsaved?.length ? `: ${unsaved.join(', ')} differ from the default` : ''}.`
      + ' Save this render as… keeps it for this cell under a name.');
  select.addEventListener('click', (event) => event.stopPropagation());
  select.addEventListener('change', async () => {
    const value = select.value;
    select.value = current ? current.id : '';
    if (value === ACTIONS.save) { saveRender(record, ctx); return; }
    if (value === ACTIONS.rename) { renameRender(record, current, ctx); return; }
    if (value === ACTIONS.remove) { deleteRender(record, current, ctx); return; }
    const choice = choices.find((c) => c.id === value);
    if (choice) await ctx.apply(record, choice);
  });
  return select;
}

/** The right-click menu's Renders submenu: `[[label, action]]`. */
export function renderItems(record, ctx) {
  const { choices, now } = ctx.choices(record);
  const items = choices.map((c) => [`${now === c.id ? '✓ ' : ''}${c.label}`, () => ctx.apply(record, c)]);
  items.push(['Save this render as…', () => { saveRender(record, ctx); }]);
  return items;
}
