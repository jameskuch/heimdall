// The page's size tier (2.86.0; R1 of the layout audit, docs/context/ui-audit-2026-12-15.md).
// What a page can know of a screen is its size in CSS px: `innerWidth` x `innerHeight`,
// which already counts the system's scaling and the browser's zoom, and both of those fire
// `resize`.  `devicePixelRatio` says how sharp a canvas must be, not how much fits; a page
// cannot know the screen's physical size.  The tier is written on <html> as
// `data-density`, for the style sheet and for the panels' defaults (drawer.js: what
// starts folded), and can be chosen by hand in Settings → Your settings → Layout.
//
//   Compact   narrower than 1280 or shorter than 760    (the user's VM: 1190 x 620)
//   Spacious  at least 1800 wide and 1000 tall
//   Regular   everything else
//
// Pure apart from `watchTier`, so node tests it (tests/js/test_layout.mjs).

export const TIER_KEY = 'sbfsem:layout-tier';
export const TIERS = Object.freeze(['compact', 'regular', 'spacious']);
export const TIER_LABELS = Object.freeze({ compact: 'Compact', regular: 'Regular', spacious: 'Spacious' });
/**
 * The cell list's width until a person drags its edge, at Regular and Spacious (CSS px; app.css's
 * `--list-default-w` is the one the page uses, 300 at Compact).  350 since 2.194.0, James's choice
 * of 2026-12-17 over shorter words: the five buttons above the list (Enable all, Enable none, ↻,
 * More, Clear all cells) need 306 px, and the list is 29 px wider than its inside.  The drag's
 * floor stays 300 (app.js `SIDEBAR_MIN_PX`).
 */
export const LIST_DEFAULT_PX = 350;
/** The edges, in CSS px (the user's decision D2 of 2026-12-15). */
export const EDGES = Object.freeze({ compactWidth: 1280, compactHeight: 760, spaciousWidth: 1800, spaciousHeight: 1000 });

/** The tier a window of `width` x `height` CSS px is in. */
export function tierFor(width, height, edges = EDGES) {
  if (!(width > 0) || !(height > 0)) return 'regular';
  if (width < edges.compactWidth || height < edges.compactHeight) return 'compact';
  if (width >= edges.spaciousWidth && height >= edges.spaciousHeight) return 'spacious';
  return 'regular';
}

/** What this browser chose: 'auto' (the default, and anything unknown) or a tier. */
export function chosenTier(store) {
  let value = null;
  try { value = store?.getItem(TIER_KEY) ?? null; } catch { /* storage refused */ }
  return TIERS.includes(value) ? value : 'auto';
}

/** Keep a choice ('auto' is kept as nothing); false when this browser will not keep it. */
export function setChosenTier(store, choice) {
  try {
    if (TIERS.includes(choice)) store.setItem(TIER_KEY, choice);
    else store.removeItem(TIER_KEY);
    return true;
  } catch {
    return false;
  }
}

/** The tier in effect: the one chosen, or the window's. */
export function effectiveTier(choice, width, height) {
  return TIERS.includes(choice) ? choice : tierFor(width, height);
}

/** "1190 × 620 CSS px at 1.68×": what the page measured, for Settings and a bug report. */
export function sizeText(width, height, ratio) {
  const r = Number.isFinite(ratio) && ratio > 0 ? `${Number(ratio.toFixed(2))}×` : '1×';
  return `${Math.round(width)} × ${Math.round(height)} CSS px at ${r}`;
}

/** The tier as Settings and the status bar say it: "Compact (auto)", or "Spacious (chosen)". */
export function tierText(choice, tier) {
  return `${TIER_LABELS[tier]} (${TIERS.includes(choice) ? 'chosen' : 'auto'})`;
}

/**
 * Keep `data-density` on <html> in step with the window and the choice, and call
 * `onChange(tier, info)` whenever the tier changes (and once now).  `info` has the
 * choice, the size and the ratio.  Answers `{ tier, info(), choose(choice) }`.
 */
export function watchTier({ store = globalThis.localStorage, onChange = () => {}, win = globalThis.window } = {}) {
  const root = win.document.documentElement;
  let choice = chosenTier(store);
  let last = null;
  const info = () => ({
    choice, tier: effectiveTier(choice, win.innerWidth, win.innerHeight),
    width: win.innerWidth, height: win.innerHeight, ratio: win.devicePixelRatio || 1,
  });
  const check = (force = false) => {
    const now = info();
    root.dataset.density = now.tier;
    if (!force && now.tier === last) return;
    last = now.tier;
    onChange(now.tier, now);
  };
  win.addEventListener('resize', () => check());
  check(true);
  return {
    get tier() { return last; },
    info,
    /** Choose a tier ('auto' to follow the window); answers whether the browser kept it. */
    choose(next) {
      const kept = setChosenTier(store, next);
      choice = TIERS.includes(next) ? next : 'auto';
      check(true);
      return kept;
    },
  };
}
