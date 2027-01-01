// The hover help: explanations shown only on a deliberate hover, with a drawing
// (helpfigures.js) or a movie of real renders (helpmovies.js) above the words.
// Moved out of app.js in 2.56.0 so the render options' own window
// (renderdock.js) shows the same help, movies included: each window that loads
// this module binds its own document.
//
// The text used to sit permanently under each control, which is accurate and in
// the way.  Anything carrying `data-help` gets a panel after a pause long enough
// that skimming across the toolbar never triggers one.  A control reached with the
// keyboard gets its help after the same pause (2.225.0), until another key or Tab.

import { helpLayouts, pickHelpLayout } from './appcore.js';
import { buildFigure } from './helpfigures.js';
import {
  MOVIE_SHRINK, buildMovie, loadMovies, movieFor, movieManifest, setMovieWidth,
} from './helpmovies.js';

const HELP_DELAY_MS = 900;

/**
 * An explanation on a control of a cell's panel: the same hover help
 * everywhere in it -- after two seconds, beside the sidebar over the render
 * -- instead of a native tooltip here, a standing note there and two timings.
 */
const PANEL_HELP_DELAY_MS = 2000;
export function setHelp(el, text, figure = null) {
  el.dataset.help = text;
  el.dataset.helpDelay = String(PANEL_HELP_DELAY_MS);
  el.dataset.helpSide = 'right';
  // A drawing above the words (helpfigures.js), by name.
  if (figure) el.dataset.helpFigure = figure;
  else delete el.dataset.helpFigure;
  return el;
}

/**
 * Words that used to stand on the page, on what they explain (2.216.0): a dotted
 * underline and the help pointer say there is something to read.  It takes the place of
 * a native tooltip there, or both would show.
 */
export function explain(el, text) {
  el.removeAttribute('title');
  el.dataset.help = text;
  el.classList.add('explained');
  return el;
}

/**
 * The hover help on a control, without `explain`'s underline: the words that were its `title` (2.219.0).
 * '' takes the help off.  A control that shows only a sign needs an `aria-label` of its own: the title
 * was its name for a screen reader.
 */
export function helpOn(el, text) {
  el.removeAttribute?.('title');
  if (text) el.dataset.help = text;
  else delete el.dataset.help;
  return el;
}

/** `helpOn` for a button that shows only a sign (a caret, an arrow): its words are its name too. */
export function helpSign(el, text) {
  el.setAttribute('aria-label', text);
  return helpOn(el, text);
}

/** The same on an Analyses card's title, whose words are in the button that folds it. */
export function explainCard(card, text) {
  const heading = card.firstElementChild;
  explain(heading.querySelector('.card-fold > span:last-child') ?? heading, text);
}

/** A picture made on the server cannot be hovered axis by axis: one help for the whole figure (2.218.0). */
export function explainFigure(img, text) {
  img.dataset.help = text;
  img.classList.add('explained-figure');
  return img;
}

// Each control's own words, as `helpNow` first found them.
const ownWords = new WeakMap();

/**
 * What is true of a control right now (the cells a button would build, why it is greyed
 * out), under its own explanation in the one help panel.  A `title` for it showed the
 * browser's tooltip beside the panel, two at once.  '' leaves the explanation alone.
 */
export function helpNow(el, now) {
  if (!ownWords.has(el)) ownWords.set(el, el.dataset.help ?? '');
  el.dataset.help = [ownWords.get(el), now].filter(Boolean).join('\n\n');
}

// One hover per window that shows help: the page, and the render options'
// own window while it is open (renderdock.js).  Each keeps its timer and panel.
const hovers = new Set();

/** Put away every help shown or waiting, in every window. */
export function hideHelp() {
  for (const hover of hovers) hover.hide();
}

// What a help is placed beside: a cell's panel or the render options, whose
// edge is the place to stand off from, not the control's own (a switch whose words
// wrap ends mid-panel, and its help would cover the panel).
const SIDE_PANELS = '.cell-panel, .render-panel';

// What moves the focus from control to control; any other key uses the one it is on.
const MOVE_KEYS = new Set(['Tab', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock', 'Fn']);

/**
 * Whose help a focused control shows: its own; else that of the words in it (a card's title, in the
 * button that folds it) or in its label; else what holds it, as a hover would find.
 */
export function helpOfFocused(el) {
  if (!el?.closest) return null;
  if (el.dataset?.help) return el;
  const own = el.matches('button, summary, a, label') ? el.querySelector('[data-help]') : null;
  if (own) return own;
  for (const label of el.labels || []) {
    const said = label.dataset.help ? label : label.querySelector('[data-help]');
    if (said) return said;
  }
  return el.closest('[data-help]');
}

const FOCUS_HELP_ID = 'help-of-focused';

class Hover {
  constructor(win) {
    this.win = win;
    this.doc = win.document;
    this.timer = null;
    this.el = null;
    this.stopMovie = null;
    this.moving = false;   // a key that moves the focus is down
    this.focused = null;   // the control whose help the keyboard asked for, waiting or shown
    this.at = null;        // where the pointer last was
  }

  hide() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.stopMovie) { this.stopMovie(); this.stopMovie = null; }
    if (this.el) { this.el.remove(); this.el = null; }
    if (this.focused?.getAttribute('aria-describedby') === FOCUS_HELP_ID) this.focused.removeAttribute('aria-describedby');
    this.focused = null;
  }

  /** The help of a control the keyboard reached, after the same pause as a hover's. */
  armFocus(control) {
    const target = helpOfFocused(control);
    if (!target) return;
    this.hide();
    this.focused = control;
    const delay = Number(target.dataset.helpDelay) || HELP_DELAY_MS;
    this.timer = setTimeout(() => {
      if (!control.isConnected) { this.focused = null; return; }
      // Pushed out of the window, or its words drawn again, by a page still filling in: wait on.
      const at = target.getBoundingClientRect();   // all zero once it is gone from the page
      if (!at.height || at.bottom <= 0 || at.top >= this.win.innerHeight) { this.armFocus(control); return; }
      this.show(target);   // which puts away every help first, this one's claim included
      if (!this.el) return;
      this.focused = control;
      this.el.id = FOCUS_HELP_ID;   // a screen reader's description of the control
      if (!control.hasAttribute('aria-describedby')) control.setAttribute('aria-describedby', FOCUS_HELP_ID);
    }, delay);
  }

  /**
   * Whether the pointer itself moved.  A page that scrolls a focused control into view sends
   * pointer events for what slid under a pointer at rest; they must not take the keyboard's help.
   */
  pointerMoved(event) {
    const moved = !this.at || this.at[0] !== event.clientX || this.at[1] !== event.clientY;
    this.at = [event.clientX, event.clientY];
    return moved;
  }

  show(target) {
    const text = target.dataset.help;
    if (!text) return;
    hideHelp();
    const { doc, win } = this;
    const el = doc.createElement('div');
    this.el = el;
    el.className = 'help-pop';
    el.setAttribute('role', 'tooltip');
    // `data-help-figure` names a drawing (helpfigures.js, built from constants) that
    // goes above the words and across all their columns.
    const figure = target.dataset.helpFigure ? buildFigure(target.dataset.helpFigure, doc) : null;
    // A render option's movie (helpmovies.js): real renders of a cell at a sweep of the
    // option's values, above the words like a figure.
    const spec = target.dataset.helpMovie
      ? movieFor(movieManifest(), target.dataset.helpMovie, target.dataset.helpTechnique) : null;
    const movie = spec ? buildMovie(spec, {
      current: target.dataset.helpValue,
      technique: target.dataset.helpTechnique || null,
      doc,
      reducedMotion: win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    }) : null;
    if (movie) this.stopMovie = movie.stop;
    if (figure || movie) {
      el.classList.add('has-figure');
      el.append(...[movie?.el, figure].filter(Boolean), doc.createTextNode(text));
    } else {
      el.textContent = text;
    }
    // Inside the control's own <dialog> when it has one: a modal dialog is drawn over
    // everything in the body whatever its z-index, and hid the panel (selectpicker.js
    // puts its list there too).
    (target.closest('dialog') ?? doc.body).append(el);

    // A long help (the Pathway one is nearly 3,000 characters) is taller than the
    // window in the ordinary column, and its last paragraphs were cut off: lay it
    // out in more columns until it fits.  Only a window too small even for that
    // gets a panel that scrolls, which then has to take the pointer.
    const limit = win.innerHeight - 16;
    const fit = () => pickHelpLayout(helpLayouts(win.innerWidth), limit, ({ columns, width }) => {
      el.style.width = columns > 1 ? `${width}px` : '';
      el.style.maxWidth = `${width}px`;
      el.style.columnCount = columns > 1 ? String(columns) : '';
      return el.getBoundingClientRect().height;
    });
    let layout = fit();
    // A window too small for the movie and the words (the render options' own
    // window, 400 px wide): the movie drawn smaller.  When even the smallest leaves
    // the words no room, the help keeps the movie and scrolls, and a person moves
    // onto it to read on.  Until 2.143.0 the movie was dropped instead, so the words
    // fitted whole: 13 helps in that window showed no picture (Outline detail, Exact
    // tubes, Tube depth among them); the user chose the picture, 2026-12-16.
    if (!layout.fits && movie) {
      for (const share of MOVIE_SHRINK) {
        setMovieWidth(movie.el, share);
        layout = fit();
        if (layout.fits) break;
      }
    }
    el.classList.toggle('scroll', !layout.fits);
    el.style.maxHeight = layout.fits ? '' : `${limit}px`;

    // Positioned after insertion so the measured size is real, and clamped so a
    // control at the right edge of a full toolbar still shows its panel.
    const anchor = target.getBoundingClientRect();
    const pop = el.getBoundingClientRect();
    let left = Math.max(8, Math.min(anchor.left, win.innerWidth - pop.width - 8));
    // Above the control: these live in the bottom toolbar, so below is off screen.
    let top = anchor.top - pop.height - 8;
    if (top < 8) top = anchor.bottom + 8;
    // And never past the bottom edge, whichever side it landed on.
    top = Math.max(8, Math.min(top, win.innerHeight - pop.height - 8));
    // `data-help-side="right"` (on the control or a panel holding it): beside the
    // panel, over the render, for help on a panel whose own controls sit right above
    // and below it.  "left" for a panel on the right of the window (Render compare's
    // layer options, 2.68.0); either takes the other side when its own has no room.
    const side = target.dataset.helpSide ?? target.closest('[data-help-side]')?.dataset.helpSide;
    const panel = target.closest(SIDE_PANELS)?.getBoundingClientRect();
    const right = Math.max(anchor.right, panel?.right ?? anchor.right);
    const leftEdge = Math.min(anchor.left, panel?.left ?? anchor.left);
    const fitsRight = right + 12 + pop.width <= win.innerWidth - 8;
    const fitsLeft = leftEdge - 12 - pop.width >= 8;
    const beside = side === 'right' ? (fitsRight ? 'right' : fitsLeft ? 'left' : null)
      : side === 'left' ? (fitsLeft ? 'left' : fitsRight ? 'right' : null) : null;
    if (beside) {
      left = beside === 'right' ? right + 12 : leftEdge - 12 - pop.width;
      top = Math.max(8, Math.min(anchor.top, win.innerHeight - pop.height - 8));
    }
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  bind() {
    const { doc, win } = this;
    const arm = (event) => {
      const moved = this.pointerMoved(event);
      if (this.focused && !moved) return;
      const target = event.target.closest?.('[data-help]');
      if (!target) return;
      if (this.focused) this.hide();
      clearTimeout(this.timer);
      // `data-help-delay`: a control that wants a longer, deliberate hover.
      const delay = Number(target.dataset.helpDelay) || HELP_DELAY_MS;
      this.timer = setTimeout(() => this.show(target), delay);
    };
    doc.addEventListener('pointerover', arm);
    doc.addEventListener('pointermove', (event) => this.pointerMoved(event), { passive: true });
    doc.addEventListener('pointerout', (event) => {
      if (this.focused && !this.pointerMoved(event)) return;
      // A panel that scrolls is reached by moving onto it, and left by moving off.
      if (this.el?.contains(event.relatedTarget)) return;
      if (event.target.closest?.('[data-help]') || this.el?.contains(event.target)) this.hide();
    });
    // A pointer that leaves the window, a click, or a scroll all mean the
    // hover is over -- except on the panel itself, when it scrolls.
    doc.addEventListener('pointerdown', (event) => {
      this.moving = false;
      if (!this.el?.contains(event.target)) this.hide();
    });
    win.addEventListener('blur', () => this.hide());
    win.addEventListener('scroll', (event) => {
      // Reaching a control may scroll it into view, and a page still filling in moves it: the
      // keyboard's help waits for the page to rest.  Given up instead, the help of whatever
      // slid under a pointer at rest took its place.
      if (this.focused) {
        if (!this.el?.contains(event.target)) this.armFocus(this.focused);
        return;
      }
      if (!this.el?.contains(event.target)) this.hide();
    }, true);
    doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.hide(); });
    // The keyboard: a focus that a moving key brought.  One that a click or the page itself gave (a
    // dialog's first box) shows nothing, and a key that uses the control puts its help away.
    doc.addEventListener('keydown', (e) => {
      if (MODIFIERS.has(e.key)) return;
      this.moving = MOVE_KEYS.has(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey;
      if (this.focused) this.hide();
    }, true);
    doc.addEventListener('keyup', () => { this.moving = false; }, true);
    doc.addEventListener('focusin', (e) => { if (this.moving) this.armFocus(e.target); });
    // A person scrolling has left the control, though it keeps the focus.
    doc.addEventListener('wheel', (e) => { if (this.focused && !this.el?.contains(e.target)) this.hide(); }, { passive: true });
    doc.addEventListener('focusout', () => { if (this.focused) this.hide(); });
    // A window that closes takes its hover with it.
    win.addEventListener('pagehide', () => { this.hide(); hovers.delete(this); });
  }
}

let moviesAsked = false;

/** Arm the hover help in `win` (the page by default; once per window). */
export function bindHelp(win = window) {
  for (const hover of hovers) if (hover.win === win) return;
  const hover = new Hover(win);
  hovers.add(hover);
  hover.bind();
  // The movies' manifest is small; the movies themselves load when a help shows one.
  if (!moviesAsked) {
    moviesAsked = true;
    setTimeout(() => { loadMovies(); }, 2500);
  }
}
