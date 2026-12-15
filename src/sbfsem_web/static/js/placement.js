// Where a volume sits in the world frame volumes share (2.89.0, track T1 of the data-sources
// plan): the browser's twin of src/sbfsem/core/placement.py.
//
//   x_world = R · (S · (x − a)) + a + t
//
// with x in the volume's own frame (µm), `a` the anchor (µm, the volume's frame), S =
// diag(s) (1, 1, 1 by default; a negative value mirrors its axis), R the turns `r` about x,
// then y, then z in degrees, about the fixed axes (R = Rz · Ry · Rx), and `t` in µm.  Scale
// comes before the turn, so a scale along a volume's own depth stays along it once turned.
// tests/fixtures/placement_cases.json, written by tests/unit/test_placement.py, holds the two
// to the same numbers (tests/js/test_placement.mjs).
//
// A placement is drawn, never built: the 3D render, GraphApp and Render compare's panes put
// one matrix on each volume's objects (Renderer3D.setPlacement), and every mesh, mesh key and
// measurement stays in the volume's own µm.  Before 2.89.0 the Display panel's volume offsets
// were the translation alone; an offset is a placement with only `t`, drawn exactly as before.
//
// Where a placement comes from, for a volume shown on this page: what this person set by hand
// on it (kept in this browser, every tab), else the volume's own for everyone (`/api/volumes`
// `placement`, set from Settings → Volumes by a Reviewer on it or a site admin), else the
// identity.  A person's own placement counts only on a volume they may place (2.92.0,
// `/api/volumes` `may_place`: Review on it in Viking, or a site admin), the right that sets
// its placement for everyone; anyone else sees each volume where its own placement puts it.
//
// Pure: storage is passed in, so node can test it.

/** The identity: the volume's own frame. */
export const IDENTITY = Object.freeze({
  t: Object.freeze([0, 0, 0]), r: Object.freeze([0, 0, 0]), s: Object.freeze([1, 1, 1]),
  anchor: Object.freeze([0, 0, 0]), method: 'typed', note: '',
});

/** What the server takes (placement.py): µm and degrees by magnitude, the scales' sizes, the note. */
export const LIMITS = Object.freeze({ um: 1e6, deg: 360, minScale: 1e-3, maxScale: 1e3, note: 500 });

/** How a placement was made.  Landmark fits and the retina's standard frame come later. */
export const METHODS = Object.freeze(['typed']);

/** Where this browser keeps the placements a person set by hand, by volume (`{ RC1: {...} }`). */
export const STORE_KEY = 'sbfsem:volume-placement';

const plainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
// -0 is 0: an equal placement compares equal, and none prints as "−0".
const num = (v) => (Object.is(v, -0) ? 0 : v);

function triple(raw, fallback, name, problems) {
  if (raw === undefined || raw === null) return [...fallback];
  if (!Array.isArray(raw) || raw.length !== 3) {
    problems.push(`${name} takes three numbers`);
    return [...fallback];
  }
  const out = raw.map((v) => (typeof v === 'number' && Number.isFinite(v) ? num(v) : NaN));
  if (out.some((v) => Number.isNaN(v))) {
    problems.push(`${name} takes three finite numbers`);
    return [...fallback];
  }
  return out;
}

/**
 * `raw` read as a placement: `{ placement, problems }`.  A part left out is the identity's;
 * each problem is a sentence a person can act on, and `placement` is null when there is one.
 */
export function readPlacement(raw) {
  const problems = [];
  if (!plainObject(raw)) return { placement: null, problems: ['a placement is an object with t, r, s and anchor'] };
  const t = triple(raw.t, IDENTITY.t, 'Move', problems);
  const r = triple(raw.r, IDENTITY.r, 'Turn', problems);
  const s = triple(raw.s, IDENTITY.s, 'Scale', problems);
  const anchor = triple(raw.anchor, IDENTITY.anchor, 'Anchor', problems);
  if ([...t, ...anchor].some((v) => Math.abs(v) > LIMITS.um)) problems.push(`Move and Anchor must be within ±${LIMITS.um.toLocaleString('en-US')} µm`);
  if (r.some((v) => Math.abs(v) > LIMITS.deg)) problems.push(`each turn must be within ±${LIMITS.deg}°`);
  if (s.some((v) => !(Math.abs(v) >= LIMITS.minScale && Math.abs(v) <= LIMITS.maxScale))) {
    problems.push(`each scale must be between ${LIMITS.minScale} and ${LIMITS.maxScale} in size (a negative one mirrors its axis)`);
  }
  const method = raw.method === undefined || raw.method === null ? 'typed' : raw.method;
  if (!METHODS.includes(method)) problems.push(`method takes ${METHODS.join(' or ')}`);
  let note = typeof raw.note === 'string' ? raw.note : '';
  note = note.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
  if (note.length > LIMITS.note) problems.push(`a placement's note may be ${LIMITS.note} characters at most`);
  if (problems.length) return { placement: null, problems };
  return { placement: { t, r, s, anchor, method, note }, problems };
}

/** `raw` as a placement, or null when it is not one this page can use. */
export function normalizePlacement(raw) {
  return readPlacement(raw).placement;
}

/** No translation, no turn, no scale (an anchor or a note alone moves nothing). */
export function isIdentity(p) {
  if (!p) return true;
  return p.t.every((v) => v === 0) && p.r.every((v) => v === 0) && p.s.every((v) => v === 1);
}

/** Only a translation: drawn as the volume offsets of before 2.89.0 were. */
export function isTranslation(p) {
  return !p || (p.r.every((v) => v === 0) && p.s.every((v) => v === 1));
}

/** Any scale other than 1: a view that shows it says so. */
export function isScaled(p) {
  return !!p && p.s.some((v) => v !== 1);
}

/** det(R · S) = sx · sy · sz: negative when the placement mirrors (faces would turn inside out). */
export function determinant(p) {
  return p ? p.s[0] * p.s[1] * p.s[2] : 1;
}

/** R = Rz · Ry · Rx for turns of `rDeg` about x, then y, then z, as rows. */
export function rotationMatrix(rDeg) {
  const [ax, ay, az] = rDeg.map((d) => (d * Math.PI) / 180);
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(ax), Math.sin(ax), Math.cos(ay), Math.sin(ay), Math.cos(az), Math.sin(az)];
  const rx = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const ry = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const rz = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return mul3(rz, mul3(ry, rx));
}

function mul3(a, b) {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i += 1) {
    for (let j = 0; j < 3; j += 1) {
      // Summed in the order numpy's matmul sums a 3 × 3, so the two agree to the last bit or so.
      out[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
    }
  }
  return out;
}

/** R · S as rows: what a direction in the volume's frame becomes in the world's. */
export function linearMatrix(p) {
  const r = rotationMatrix(p.r);
  return r.map((row) => row.map((v, j) => v * p.s[j]));
}

/** (R · S)⁻¹ as rows: a world direction in the volume's frame. */
export function linearInverse(p) {
  // R is orthonormal: (R S)⁻¹ = S⁻¹ Rᵀ.
  const r = rotationMatrix(p.r);
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => r[j][i] / p.s[i]));
}

/** The 4 × 4 matrix as rows (column vectors): T(a + t) · R · S · T(−a), as placement.py makes it. */
export function placementMatrix(p) {
  const place = p || IDENTITY;
  const l = linearMatrix(place);
  const a = place.anchor;
  // t + (a − R S a): exactly t for a translation alone, whatever the anchor.
  const shift = [0, 1, 2].map((i) => place.t[i] + (a[i] - (l[i][0] * a[0] + l[i][1] * a[1] + l[i][2] * a[2])));
  return [[...l[0], shift[0]], [...l[1], shift[1]], [...l[2], shift[2]], [0, 0, 0, 1]];
}

/** A point in the volume's frame (µm) where the placement puts it in the world. */
export function applyPlacement(p, point) {
  if (!p) return [point[0], point[1], point[2]];
  const l = linearMatrix(p);
  const d = [0, 1, 2].map((i) => point[i] - p.anchor[i]);
  return [0, 1, 2].map((i) => l[i][0] * d[0] + l[i][1] * d[1] + l[i][2] * d[2] + p.anchor[i] + p.t[i]);
}

/** A world point back in the volume's frame: `applyPlacement` undone. */
export function invertPlacement(p, point) {
  if (!p) return [point[0], point[1], point[2]];
  const inv = linearInverse(p);
  const d = [0, 1, 2].map((i) => point[i] - p.anchor[i] - p.t[i]);
  return [0, 1, 2].map((i) => inv[i][0] * d[0] + inv[i][1] * d[1] + inv[i][2] * d[2] + p.anchor[i]);
}

/**
 * What three.js composes an object's matrix from (T · R · S): `{ position, rotation, scale }`,
 * `rotation` the 3 × 3 R as rows (Renderer3D makes its quaternion).  `extra` is a further move
 * in the volume's frame (a manual move drawn ahead of its Apply): R · S of it joins the position.
 */
export function composeParts(p, extra = null) {
  const place = p || IDENTITY;
  const m = placementMatrix(place);
  const l = linearMatrix(place);
  const position = [m[0][3], m[1][3], m[2][3]];
  if (extra) {
    for (let i = 0; i < 3; i += 1) position[i] += l[i][0] * extra[0] + l[i][1] * extra[1] + l[i][2] * extra[2];
  }
  return { position, rotation: rotationMatrix(place.r), scale: [...place.s] };
}

/** `p` with the translation `t` (the Display panel's Move, Side by side, Align selected somas). */
export function withTranslation(p, t) {
  const base = p || IDENTITY;
  return { ...base, t: [num(t[0]), num(t[1]), num(t[2])], r: [...base.r], s: [...base.s], anchor: [...base.anchor] };
}

/**
 * The translation that puts `volumePoint` (µm, the volume's frame) on `worldPoint` with
 * `p`'s turn, scale and anchor kept: Align selected somas.
 */
export function translationOnto(p, volumePoint, worldPoint) {
  const base = p || IDENTITY;
  const at = applyPlacement({ ...base, t: [0, 0, 0] }, volumePoint);
  return [0, 1, 2].map((i) => num(worldPoint[i] - at[i]));
}

/** As the server keeps it (`PUT /api/volumes/{source}/settings` `placement`): null for the identity. */
export function keptPlacement(p) {
  if (!p || isIdentity(p)) return null;
  return { t: [...p.t], r: [...p.r], s: [...p.s], anchor: [...p.anchor], method: p.method, note: p.note };
}

/** Two placements that draw the same (the note aside). */
export function samePlacement(a, b) {
  const x = a || IDENTITY;
  const y = b || IDENTITY;
  const same = (u, v) => u.every((value, i) => value === v[i]);
  if (isIdentity(x) && isIdentity(y)) return true;
  return same(x.t, y.t) && same(x.r, y.r) && same(x.s, y.s) && same(x.anchor, y.anchor);
}

// -- words ---------------------------------------------------------------------------------

/** A number as the page shows it: up to four decimals, no trailing zeros, a real minus. */
export function numberText(v) {
  const text = String(Number(Number(v).toFixed(4)));
  return text.startsWith('-') ? `−${text.slice(1)}` : text;
}

/** "×(1, 1, 1.4)" for a placement's scale. */
export function scaleText(s) {
  return `×(${s.map(numberText).join(', ')})`;
}

/**
 * The viewport chip for the volumes shown that are scaled: '' when none is, "scaled ×(1, 1, 1.4)"
 * for one (or for several scaled alike), else one "name ×(…)" each.  `entries` are
 * `{ name, placement }` for the volumes with cells in view.
 */
export function scaledChipText(entries) {
  const scaled = (entries || []).filter((e) => isScaled(e.placement));
  if (!scaled.length) return '';
  const texts = [...new Set(scaled.map((e) => scaleText(e.placement.s)))];
  if (texts.length === 1 && scaled.length === (entries || []).length) return `scaled ${texts[0]}`;
  return `scaled: ${scaled.map((e) => `${e.name} ${scaleText(e.placement.s)}`).join(' · ')}`;
}

/** A placement in a line: "moved (10, 0, 0) µm, turned (0, 0, 30)°, ×(1, 1, 1.4) about (5, 5, 0) µm". */
export function placementText(p) {
  if (!p || isIdentity(p)) return 'its own frame';
  const parts = [];
  const three = (v) => `(${v.map(numberText).join(', ')})`;
  if (p.t.some((v) => v !== 0)) parts.push(`moved ${three(p.t)} µm`);
  if (p.r.some((v) => v !== 0)) parts.push(`turned ${three(p.r)}°`);
  if (isScaled(p)) parts.push(`scaled ${scaleText(p.s)}${determinant(p) < 0 ? ', mirrored' : ''}`);
  const turnsOrScales = p.r.some((v) => v !== 0) || isScaled(p);
  if (turnsOrScales && p.anchor.some((v) => v !== 0)) parts.push(`about ${three(p.anchor)} µm`);
  return parts.join(', ');
}

/**
 * How long a bar `worldUm` long across the screen is in a volume's own µm: the bar runs along
 * `rightWorld` (the screen's right, a unit vector in the scene's frame, Flip Z taken back), and
 * (R · S)⁻¹ takes it into the volume's frame.  `worldUm` itself where the volume is not scaled.
 */
export function nativeLength(p, worldUm, rightWorld) {
  if (!isScaled(p)) return worldUm;
  const inv = linearInverse(p);
  const d = [0, 1, 2].map((i) => inv[i][0] * rightWorld[0] + inv[i][1] * rightWorld[1] + inv[i][2] * rightWorld[2]);
  return worldUm * Math.hypot(d[0], d[1], d[2]);
}

// -- where a placement comes from ------------------------------------------------------------

/** The placements a person set by hand, made safe: `{ source: placement }`, identities kept. */
export function cleanChoices(raw) {
  const out = {};
  if (!plainObject(raw)) return out;
  for (const [source, value] of Object.entries(raw)) {
    const p = normalizePlacement(value);
    if (p) out[source] = p;
  }
  return out;
}

/** The person's placements, from this browser (`{}` with none or no storage). */
export function readChoices(storage) {
  if (!storage) return {};
  try {
    const text = storage.getItem(STORE_KEY);
    return text ? cleanChoices(JSON.parse(text)) : {};
  } catch {
    return {};
  }
}

/** Keep them; false when the browser would not (a private window, the quota). */
export function writeChoices(storage, choices) {
  if (!storage) return false;
  try {
    storage.setItem(STORE_KEY, JSON.stringify(cleanChoices(choices)));
    return true;
  } catch {
    return false;
  }
}

/** `choices` with `placement` set by hand on `source` (null forgets it); a new object. */
export function rememberChoice(choices, source, placement) {
  const out = cleanChoices(choices);
  if (!source) return out;
  const p = placement === null ? null : normalizePlacement(placement);
  if (p) out[source] = p;
  else delete out[source];
  return out;
}

/** A volume's own placement for everyone (`/api/volumes`), or null for the identity. */
export function volumePlacement(volumes, source) {
  const listed = (volumes || []).find((v) => v.name === source)?.placement;
  const p = listed ? normalizePlacement(listed) : null;
  return p && !isIdentity(p) ? p : null;
}

/**
 * Whether this person may place `source` (2.92.0): `/api/volumes` says so per volume
 * (`may_place`, Review on it in Viking or a site admin).  A volume the list does not name,
 * or names without it, may not be placed.
 */
export function mayPlace(volumes, source) {
  return (volumes || []).find((v) => v.name === source)?.may_place === true;
}

/** The words the page gives where a volume may not be placed. */
export const PLACE_RIGHT_TEXT = 'Placing a volume is for its Reviewers in Viking and the site’s admins';

/**
 * What `source` is drawn with: `{ placement, from }`, `from` 'mine' (set by hand in this
 * browser), 'volume' (the volume's own for everyone) or 'identity'.  This person's own
 * counts only where they may place the volume (`mayPlace`).
 */
export function effectivePlacement(volumes, choices, source) {
  const mine = mayPlace(volumes, source) ? cleanChoices(choices)[source] : null;
  if (mine) return { placement: mine, from: 'mine' };
  const own = volumePlacement(volumes, source);
  if (own) return { placement: own, from: 'volume' };
  return { placement: { ...IDENTITY, t: [0, 0, 0], r: [0, 0, 0], s: [1, 1, 1], anchor: [0, 0, 0] }, from: 'identity' };
}

/**
 * A saved scene's placements (`volume_placements`, 2.89.0) as `{ source: placement }`, or,
 * for a session saved before, its volume offsets (`volume_offsets`: `{ source: [x, y, z] }`)
 * as translations.  `{}` for a snapshot that names neither.
 */
export function savedPlacements(display) {
  if (!plainObject(display)) return {};
  if (plainObject(display.volume_placements)) return cleanChoices(display.volume_placements);
  const out = {};
  if (plainObject(display.volume_offsets)) {
    for (const [source, xyz] of Object.entries(display.volume_offsets)) {
      if (Array.isArray(xyz) && xyz.length === 3 && xyz.every((v) => Number.isFinite(Number(v)))) {
        out[source] = withTranslation(IDENTITY, xyz.map(Number));
      }
    }
  }
  return out;
}
