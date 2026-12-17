// The side view under an open Skeleton check row (2.179.0): an unlinked piece, or a
// Terminal mark, seen from the side, the section up the side and X or Y across, so an
// annotator sees at a glance where to link in Viking.  Made after the figure drawn by
// hand for Inferior Monkey c1178 in "Fixing skeleton errors in Viking"
// (docs/viking-skeleton-fixes.md): the cell's nearby annotations and links in gray,
// the row's piece in color, another unlinked piece in blue, the annotations marked
// Terminal or Off Edge filled, the likely link dashed green, the key Location IDs
// named.
//
// Everything is drawn from what the page already holds: the cell's annotations
// (`/nodes`), its links (`/edges`) and the check's rows.  `sideView` decides what is
// shown and where, `sideViewMarkup` writes the SVG; both are pure, so node tests
// them.  `fillSideView` puts it in the page.

import { niceTicks } from './charts.js';

/** Sections shown above and below the likely link (or the mark and its links). */
export const VIEW_PAD_SECTIONS = 12;
/** How far, in X-Y, the walk along links goes from an end of the likely link, µm. */
export const VIEW_REACH_UM = 12;
/** Room left around what the walk reached, in X-Y, µm. */
export const VIEW_MARGIN_UM = 2;
/** The narrowest the in-plane axis is drawn, µm: a lone annotation is not drawn across the whole figure. */
export const VIEW_MIN_SPAN_UM = 6;
/** The thinnest slab looked through, µm, along the axis the figure does not draw. */
export const VIEW_MIN_DEPTH_UM = 8;
/**
 * When the row's piece joins the cell through other unlinked pieces, their links are
 * drawn too, nearest first, while all of them span no more than this many sections.
 */
export const VIEW_CHAIN_SECTIONS = 48;
/** At most this many of the annotations marked Terminal or Off Edge are named, nearest the link first. */
export const VIEW_MARK_LABELS = 6;
/** The figure's own units, when the panel's width is not known; the page scales it to the panel. */
export const VIEW_SIZE = Object.freeze({
  width: 320, height: 240, margin: Object.freeze({ top: 8, right: 8, bottom: 30, left: 40 }),
});

/**
 * The figure laid out at the panel's own width, in CSS pixels, so its labels are drawn
 * at their size and not shrunk with it (the cell list is about 270 px wide at 1440 x
 * 900): from 200 to 480 wide, four fifths as tall, from 180 to 340.
 */
export function viewSize(width) {
  if (!(width > 0)) return VIEW_SIZE;
  const w = Math.min(Math.max(Math.round(width), 200), 480);
  return { width: w, height: Math.min(Math.max(Math.round(w * 0.8), 180), 340), margin: VIEW_SIZE.margin };
}
const FONT = 10;
/** A label's width per character, in the figure's units, at FONT (the mono face). */
const CHAR_W = 6.1;
const DOT_R = 2.6;

/** Whether a row gets the side view: an unlinked piece or a Terminal mark. */
export function hasSideView(problem) {
  return problem?.kind === 'fragment' || problem?.kind === 'terminal';
}

const pairOf = (problem) => {
  const pair = problem?.extra?.candidate_link;
  return Array.isArray(pair) && pair.length === 2 ? [Number(pair[0]), Number(pair[1])] : null;
};

/**
 * The likely links to draw, the row's own first: `[{ from, to, own }]`.  An unlinked
 * piece that joins the cell through others brings their links too, nearest first, as
 * long as all of them together span no more than VIEW_CHAIN_SECTIONS sections (its row
 * says "after …" for the rest).  A Terminal mark with two or more links has none.
 */
export function viewLinks(problem, problems = [], sectionOf = () => null) {
  const own = pairOf(problem);
  if (!own) return [];
  const out = [{ from: own[0], to: own[1], own: true }];
  const first = problem.kind === 'fragment' ? problem.extra?.join_first : null;
  if (!Array.isArray(first) || !first.length) return out;
  const zs = own.map(sectionOf).filter(Number.isFinite);
  // `join_first` runs from the cell outward, so the piece this one hangs on is its last.
  for (const anchor of [...first].reverse()) {
    const row = problems.find((p) => p.kind === 'fragment' && p.anchor_id === anchor);
    const pair = pairOf(row);
    if (!pair) break;
    const more = [...zs, ...pair.map(sectionOf).filter(Number.isFinite)];
    if (Math.max(...more) - Math.min(...more) > VIEW_CHAIN_SECTIONS) break;
    zs.push(...pair.map(sectionOf).filter(Number.isFinite));
    out.push({ from: pair[0], to: pair[1], own: false });
  }
  return out;
}

/**
 * Which piece each unlinked annotation is in, named by its row's anchor: the rows of the
 * unlinked pieces list every annotation of theirs, and the rest is the cell.
 */
export function piecesOf(problems = []) {
  const piece = new Map();
  const rows = new Map();
  for (const p of problems) {
    if (p.kind !== 'fragment') continue;
    rows.set(p.anchor_id, p);
    for (const id of p.location_ids) piece.set(id, p.anchor_id);
  }
  return { pieceOf: (id) => (piece.has(id) ? piece.get(id) : 'cell'), rows };
}

const span = (values) => [Math.min(...values), Math.max(...values)];

/**
 * What the side view of one row shows, and where, in VIEW_SIZE's units.  `nodes` are
 * the cell's annotations as `/nodes` answers them (id, xyz_um, z_section, terminal,
 * off_edge); `adjacency` is a Map from a Location ID to the IDs linked to it.  Answers
 * null for a row with no side view, or one whose annotations the page no longer holds
 * (the cell was updated since the check).
 *
 * What is shown: from the ends of the likely link (or a mark and its links), a walk
 * along links within VIEW_PAD_SECTIONS sections and VIEW_REACH_UM in X-Y of an end; the
 * in-plane axis is X or Y, whichever that walk spreads along more; and every other
 * annotation of the cell inside the same box, with its links, so a branch passing by
 * is seen too.
 */
export function sideView({ problem, problems = [], nodes = [], adjacency = new Map(), size = VIEW_SIZE } = {}) {
  if (!hasSideView(problem)) return null;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const sectionOf = (id) => byId.get(id)?.z_section;
  const links = viewLinks(problem, problems, sectionOf)
    .filter((l) => byId.has(l.from) && byId.has(l.to));
  const focus = new Set([problem.anchor_id]);
  for (const l of links) { focus.add(l.from); focus.add(l.to); }
  // A mark with links: the mark and what it is linked to.
  if (!links.length) for (const id of problem.location_ids || []) focus.add(id);
  const ends = [...focus].map((id) => byId.get(id)).filter(Boolean);
  if (!ends.length || !byId.has(problem.anchor_id)) return null;

  const [z0, z1] = span(ends.map((n) => n.z_section));
  const s0 = z0 - VIEW_PAD_SECTIONS;
  const s1 = z1 + VIEW_PAD_SECTIONS;
  const near = (n) => ends.some((e) => Math.hypot(n.xyz_um[0] - e.xyz_um[0], n.xyz_um[1] - e.xyz_um[1])
    <= VIEW_REACH_UM);
  const walked = new Set(ends.map((n) => n.id));
  const queue = [...walked];
  while (queue.length) {
    const id = queue.pop();
    for (const next of adjacency.get(id) || []) {
      if (walked.has(next)) continue;
      const n = byId.get(next);
      if (!n || n.z_section < s0 || n.z_section > s1 || !near(n)) continue;
      walked.add(next);
      queue.push(next);
    }
  }
  const { pieceOf, rows } = piecesOf(problems);
  const mine = pieceOf(problem.anchor_id);
  // In color: the row's unlinked piece; for a mark on the cell itself, only the mark
  // and what the row names with it (the cell stays gray).
  const own = new Set(problem.location_ids || []);
  const role = (id) => {
    const k = pieceOf(id);
    if (mine !== 'cell') {
      if (k === mine) return 'piece';
      return k === 'cell' ? 'cell' : 'other';
    }
    if (k !== 'cell') return 'other';
    return own.has(id) || id === problem.anchor_id ? 'piece' : 'cell';
  };

  // Across: X or Y, whichever the row's own annotations and the link's ends spread
  // along more (what the walk reached, when they hardly spread; Y on a tie, as drawn
  // by hand).  Deep, the axis looked along: only as thick as they are, and at least
  // VIEW_MIN_DEPTH_UM, so the cell's other branches behind them stay out.
  const core = [...walked].filter((id) => focus.has(id) || role(id) === 'piece').map((id) => byId.get(id));
  const spreads = (list) => [0, 1].map((k) => {
    const [lo, hi] = span(list.map((n) => n.xyz_um[k]));
    return hi - lo;
  });
  let [dx, dy] = spreads(core);
  if (Math.max(dx, dy) < 2 * VIEW_MARGIN_UM) [dx, dy] = spreads([...walked].map((id) => byId.get(id)));
  const axis = dx > dy ? 0 : 1;
  const depth = 1 - axis;
  const grow = ([lo, hi], min = 0) => {
    const mid = (lo + hi) / 2;
    const half = Math.max((hi - lo) / 2 + VIEW_MARGIN_UM, min / 2);
    return [mid - half, mid + half];
  };
  const deep = grow(span(core.map((n) => n.xyz_um[depth])), VIEW_MIN_DEPTH_UM);
  const inDeep = (n) => n.xyz_um[depth] >= deep[0] && n.xyz_um[depth] <= deep[1];
  const kept = [...walked].map((id) => byId.get(id)).filter(inDeep);
  const across = grow(span(kept.map((n) => n.xyz_um[axis])), VIEW_MIN_SPAN_UM);
  const inside = (n) => n.z_section >= s0 && n.z_section <= s1 && inDeep(n)
    && n.xyz_um[axis] >= across[0] && n.xyz_um[axis] <= across[1];
  const shown = new Set(kept.map((n) => n.id));
  for (const n of nodes) if (!shown.has(n.id) && inside(n)) shown.add(n.id);

  const { width, height, margin } = size;
  const plot = { left: margin.left, right: width - margin.right, top: margin.top, bottom: height - margin.bottom };
  const px = (v) => plot.left + ((v - across[0]) / (across[1] - across[0])) * (plot.right - plot.left);
  const py = (s) => plot.bottom - ((s - s0) / (s1 - s0)) * (plot.bottom - plot.top);
  const at = (n) => [px(n.xyz_um[axis]), py(n.z_section)];

  const markOf = (n) => (n.terminal ? 'Terminal' : n.off_edge ? 'Off Edge' : '');
  const dots = [...shown].map((id) => {
    const n = byId.get(id);
    const [cx, cy] = at(n);
    return { id, cx, cy, section: n.z_section, role: role(id), mark: markOf(n), focus: focus.has(id) };
  });
  // The likely links last, so they lie over the cell's own.
  const order = { cell: 0, other: 1, piece: 2 };
  dots.sort((a, b) => order[a.role] - order[b.role] || a.id - b.id);
  const segments = [];
  for (const id of shown) {
    for (const other of adjacency.get(id) || []) {
      if (other <= id || !shown.has(other)) continue;
      const [x1, y1] = at(byId.get(id));
      const [x2, y2] = at(byId.get(other));
      const r = role(id) === role(other) ? role(id) : 'cell';
      segments.push({ a: id, b: other, x1, y1, x2, y2, role: r });
    }
  }
  segments.sort((a, b) => order[a.role] - order[b.role] || a.a - b.a || a.b - b.b);
  // Drawn over the dots, from rim to rim, so even a link one section long shows.
  const joins = links.map((l) => {
    const [ax, ay] = at(byId.get(l.from));
    const [bx, by] = at(byId.get(l.to));
    const length = Math.hypot(bx - ax, by - ay);
    const cut = length > 2 * DOT_R + 2 ? DOT_R / length : 0;
    return { ...l, x1: ax + (bx - ax) * cut, y1: ay + (by - ay) * cut,
      x2: bx - (bx - ax) * cut, y2: by - (by - ay) * cut };
  });
  const rings = [...new Set(links.flatMap((l) => [l.from, l.to]))].map((id) => {
    const [cx, cy] = at(byId.get(id));
    return { id, cx, cy };
  });

  // Named: the ends of the likely links and the row's anchor (or the mark and its links),
  // then the marked annotations nearest them.
  const center = [ends.reduce((s, n) => s + px(n.xyz_um[axis]), 0) / ends.length,
    ends.reduce((s, n) => s + py(n.z_section), 0) / ends.length];
  const marked = dots.filter((d) => d.mark && !focus.has(d.id))
    .sort((a, b) => Math.hypot(a.cx - center[0], a.cy - center[1]) - Math.hypot(b.cx - center[0], b.cy - center[1])
      || a.id - b.id)
    .slice(0, VIEW_MARK_LABELS);
  const wanted = [...dots.filter((d) => focus.has(d.id)).sort((a, b) => a.id - b.id), ...marked];
  const labels = placeLabels(wanted, dots, plot);

  const sectionTicks = niceTicks(s0, s1, 5).filter((s) => Number.isInteger(s) && s >= s0 && s <= s1)
    .map((value) => ({ value, at: py(value) }));
  const acrossTicks = niceTicks(across[0], across[1], 4).map((value) => ({ value, at: px(value) }));

  const pieceIds = (key) => (key === 'cell' ? null : rows.get(key)?.location_ids || []);
  const pieceFacts = (key) => {
    const ids = pieceIds(key);
    if (!ids) return { key, size: null, sections: null };
    const zs = ids.map(sectionOf).filter(Number.isFinite);
    return { key, size: ids.length, sections: zs.length ? span(zs) : null };
  };
  const others = [...new Set(dots.filter((d) => d.role === 'other').map((d) => pieceOf(d.id)))]
    .sort((a, b) => a - b).map(pieceFacts);

  return {
    kind: problem.kind, anchor: problem.anchor_id, size, plot,
    axis: axis ? 'Y' : 'X', depthAxis: depth ? 'Y' : 'X',
    across, deep, sections: [s0, s1],
    dots, segments, joins, rings, labels, reason: problem.extra?.reason || null,
    ticks: { across: acrossTicks, sections: sectionTicks },
    piece: pieceFacts(mine), others,
    hasCell: dots.some((d) => d.role === 'cell'),
  };
}

/** The box a label's text takes, `x` its anchor and `anchor` "start" or "end". */
function labelBox(x, y, text, anchor) {
  const w = text.length * CHAR_W;
  const left = anchor === 'end' ? x - w : x;
  return { left: left - 1.5, right: left + w + 1.5, top: y - FONT * 0.8, bottom: y + FONT * 0.25 };
}

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/**
 * Where each wanted dot's Location ID goes: the first of eight places around it, then
 * of eight a little farther out, that stays in the plot and clear of the labels already
 * placed and of every dot shown.  A `focus` dot (an end of the likely link, the row's
 * own annotation) that finds none tries farther still, with a leader line to its dot,
 * and last may lie over other dots, never over a label; any other label with nowhere to
 * go is left out (its dot still names itself on hover).
 */
export function placeLabels(wanted, dots, plot) {
  const placed = [];
  const dotBoxes = dots.map((d) => ({ id: d.id, left: d.cx - DOT_R, right: d.cx + DOT_R,
    top: d.cy - DOT_R, bottom: d.cy + DOT_R }));
  const around = (gap, rise) => [
    [gap, FONT * 0.3, 'start'], [-gap, FONT * 0.3, 'end'],
    [gap, -rise, 'start'], [gap, FONT * 0.3 + rise + 2, 'start'],
    [-gap, -rise, 'end'], [-gap, FONT * 0.3 + rise + 2, 'end'],
    [-FONT, -rise - 3, 'start'], [-FONT, FONT * 0.3 + rise + 5, 'start'],
  ];
  const near = [...around(DOT_R + 4, FONT * 0.6), ...around(DOT_R + 10, FONT * 1.2)];
  const far = [...around(DOT_R + 18, FONT * 1.8), ...around(DOT_R + 30, FONT * 2.6)];
  const fits = (box) => box.left >= plot.left - 2 && box.right <= plot.right + 2
    && box.top >= plot.top - 6 && box.bottom <= plot.bottom + 2;
  for (const d of wanted) {
    const text = String(d.id);
    const spot = (tries, clearOfDots) => {
      for (const [dx, dy, anchor] of tries) {
        const x = d.cx + dx;
        const y = d.cy + dy;
        const box = labelBox(x, y, text, anchor);
        if (!fits(box) || placed.some((p) => overlaps(p.box, box))) continue;
        if (clearOfDots && dotBoxes.some((b) => b.id !== d.id && overlaps(b, box))) continue;
        return { id: d.id, x, y, anchor, text, role: d.role, box };
      }
      return null;
    };
    let label = spot(near, true);
    if (!label && d.focus) {
      label = spot(far, true);
      if (label) {
        // From the dot's rim to the middle of the label's nearer side.
        const { box } = label;
        const tx = Math.min(Math.max(d.cx, box.left), box.right);
        const ty = Math.min(Math.max(d.cy, box.top), box.bottom);
        const length = Math.hypot(tx - d.cx, ty - d.cy) || 1;
        label.leader = { x1: d.cx + ((tx - d.cx) / length) * (DOT_R + 2.4), y1: d.cy + ((ty - d.cy) / length) * (DOT_R + 2.4),
          x2: tx, y2: ty };
      } else {
        label = spot(near, false);
      }
    }
    if (label) placed.push(label);
  }
  return placed.map(({ box, ...label }) => label);
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const r1 = (v) => Math.round(v * 10) / 10;
const fmt = (v, digits = 1) => Number(v).toLocaleString('en-US', {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
});

const ROLE_NAME = { piece: 'this piece', other: 'another unlinked piece', cell: 'the cell' };

/** One dot's hover text. */
export function dotTitle(dot, model) {
  const whose = dot.role === 'piece' && model.piece.key === 'cell' ? 'the cell' : ROLE_NAME[dot.role];
  return `Location ${dot.id} · section ${dot.section} · ${whose}`
    + (dot.mark ? ` · marked ${dot.mark}` : '');
}

/** The SVG of a side view (`sideView`'s answer); its colors are app.css's. */
export function sideViewMarkup(model) {
  const { width, height } = model.size;
  const { plot } = model;
  const out = [];
  out.push(`<svg class="skel-view" viewBox="0 0 ${width} ${height}" role="img" `
    + `aria-label="${esc(sideViewCaption(model))}" xmlns="http://www.w3.org/2000/svg">`);
  out.push('<g class="grid">');
  for (const t of model.ticks.sections) {
    out.push(`<line x1="${plot.left}" x2="${plot.right}" y1="${r1(t.at)}" y2="${r1(t.at)}"/>`);
  }
  for (const t of model.ticks.across) {
    out.push(`<line x1="${r1(t.at)}" x2="${r1(t.at)}" y1="${plot.top}" y2="${plot.bottom}"/>`);
  }
  out.push('</g><g class="axis">');
  out.push(`<line x1="${plot.left}" x2="${plot.left}" y1="${plot.top}" y2="${plot.bottom}"/>`);
  out.push(`<line x1="${plot.left}" x2="${plot.right}" y1="${plot.bottom}" y2="${plot.bottom}"/>`);
  for (const t of model.ticks.sections) {
    out.push(`<text x="${plot.left - 4}" y="${r1(t.at + 3)}" text-anchor="end">${t.value}</text>`);
  }
  for (const t of model.ticks.across) {
    out.push(`<text x="${r1(t.at)}" y="${plot.bottom + 12}" text-anchor="middle">${esc(fmtTick(t.value))}</text>`);
  }
  out.push(`<text x="${r1((plot.left + plot.right) / 2)}" y="${model.size.height - 3}" `
    + `text-anchor="middle">${model.axis} (µm)</text>`);
  out.push(`<text x="10" y="${r1((plot.top + plot.bottom) / 2)}" text-anchor="middle" `
    + `transform="rotate(-90 10 ${r1((plot.top + plot.bottom) / 2)})">section</text>`);
  out.push('</g><g class="links">');
  for (const s of model.segments) {
    out.push(`<line class="${s.role}" x1="${r1(s.x1)}" y1="${r1(s.y1)}" x2="${r1(s.x2)}" y2="${r1(s.y2)}"/>`);
  }
  out.push('</g><g class="dots">');
  for (const d of model.dots) {
    out.push(`<circle class="${d.role}${d.mark ? ' marked' : ''}" cx="${r1(d.cx)}" cy="${r1(d.cy)}" `
      + `r="${DOT_R}" data-id="${d.id}"><title>${esc(dotTitle(d, model))}</title></circle>`);
  }
  out.push('</g><g class="rings">');
  for (const r of model.rings) {
    out.push(`<circle cx="${r1(r.cx)}" cy="${r1(r.cy)}" r="${DOT_R + 2.4}"/>`);
  }
  out.push('</g>');
  out.push('<g class="joins">');
  for (const j of model.joins) {
    out.push(`<line class="join${j.own ? ' own' : ''}" x1="${r1(j.x1)}" y1="${r1(j.y1)}" `
      + `x2="${r1(j.x2)}" y2="${r1(j.y2)}" data-from="${j.from}" data-to="${j.to}">`
      + `<title>Likely link: ${j.from} to ${j.to}${j.own ? '' : ' (link it first)'}</title></line>`);
  }
  out.push('</g>');
  out.push('<g class="labels">');
  for (const l of model.labels) {
    if (l.leader) {
      out.push(`<line class="leader ${l.role}" x1="${r1(l.leader.x1)}" y1="${r1(l.leader.y1)}" `
        + `x2="${r1(l.leader.x2)}" y2="${r1(l.leader.y2)}"/>`);
    }
    out.push(`<text class="${l.role}" x="${r1(l.x)}" y="${r1(l.y)}" text-anchor="${l.anchor}" `
      + `data-id="${l.id}">${esc(l.text)}</text>`);
  }
  out.push('</g></svg>');
  return out.join('');
}

const fmtTick = (v) => (Number.isInteger(v) ? String(v) : String(Number(v.toPrecision(6))));

/** What the figure is, in words: its alt text and the line under it. */
export function sideViewCaption(model) {
  return `Seen along ${model.depthAxis} (${fmt(model.deep[0])} to ${fmt(model.deep[1])} µm): `
    + `${model.axis} across, sections ${model.sections[0]} to ${model.sections[1]} up`;
}

const pieceText = (facts, mine, reason) => {
  if (facts.key === 'cell') {
    if (!mine) return 'the cell';
    return reason === 'linked' ? 'the mark and the annotations linked to it' : 'the marked end';
  }
  const where = facts.sections ? (facts.sections[0] === facts.sections[1] ? `, section ${facts.sections[0]}`
    : `, sections ${facts.sections[0]} to ${facts.sections[1]}`) : '';
  const what = facts.size === 1 ? `the unlinked annotation ${facts.key}`
    : `the ${facts.size}-annotation piece at ${facts.key}`;
  return (mine ? (facts.size === 1 ? 'this unlinked annotation' : `this piece, ${facts.size} annotations`) : what)
    + where;
};

/** The key under the figure: `[{ role, text }]`, the swatches in its order. */
export function sideViewKey(model) {
  const key = [{ role: 'piece', text: pieceText(model.piece, true, model.reason) }];
  if (model.others.length === 1) key.push({ role: 'other', text: pieceText(model.others[0], false) });
  else if (model.others.length) key.push({ role: 'other', text: `${model.others.length} other unlinked pieces` });
  if (model.hasCell) key.push({ role: 'cell', text: 'the cell' });
  if (model.dots.some((d) => d.mark)) key.push({ role: 'marked', text: 'marked Terminal or Off Edge' });
  if (model.joins.length) key.push({ role: 'join', text: model.joins.length === 1 ? 'the likely link' : 'the likely links' });
  return key;
}

/** Put a side view in `container` (a fresh div): the SVG, its key and its caption. */
export function fillSideView(container, model) {
  const key = sideViewKey(model).map((k) => `<span class="skel-key ${k.role}"><i></i>${esc(k.text)}</span>`)
    .join('');
  container.innerHTML = sideViewMarkup(model)
    + `<p class="skel-view-key">${key}</p><p class="skel-view-caption">${esc(sideViewCaption(model))}</p>`;
}
