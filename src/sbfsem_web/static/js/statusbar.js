// The status line and its history, at the top of the view (2.118.0).
//
// From 2.86.0 (the user's decision D1 of 2026-12-15, docs/context/ui-audit-2026-12-15.md) the
// status line was a 22 px bar along the bottom of the window.  On 2026-12-16 the user asked for
// that bar to be removed and everything it showed moved to the see-through list at the top of
// the view, the render queue's: the list (`#activity`) is now one column, top center over the
// view on every tab, with this line first and the queue (loadprogress.js) under it.
//
//   [▾] status line … [⧉ panels in windows of their own] [Compact] [Full screen]
//
// ▾ lists the last 50 messages with their times: a status line shows one message, and the one
// before it ("c1178: drawn with Hybrid…") is often what a person missed.  The tier says how the
// page is laid out for the window (layout.js); a click opens Settings at Layout.  The tier and
// Full screen show while the line is pointed at or its history open (app.css); the panels'
// buttons are popout.js's.  While the line has nothing to say ("ready") the list is faint
// (`idle`).
//
// The history is pure (`addMessage`), so node tests it (tests/js/test_layout.mjs).

import { helpOn } from './helphover.js';

export const HISTORY_SIZE = 50;

/** Messages that say nothing happened: not kept in the history. */
const IDLE = new Set(['', 'ready', 'working…']);

/**
 * What a message is about, to tell one that only moves on ("c1178: building… 34 %" then
 * "… 61 %") from a new one: the text before its first colon, or its first 24 characters.
 */
export function topicOf(text) {
  const colon = text.indexOf(':');
  return colon > 0 && colon <= 40 ? text.slice(0, colon) : text.slice(0, 24);
}

/**
 * `entries` (oldest first) with `message` added: `{ text, kind, at }`, `kind` the status
 * line's class ('busy', 'error', 'flare' or ''), `at` a Date or ms.  An idle message is
 * left out; one that repeats the last is not added twice; a busy one that moves the last
 * busy one on (same topic) takes its place.  At most `size` are kept.
 */
export function addMessage(entries, message, size = HISTORY_SIZE) {
  const text = String(message.text ?? '').trim();
  if (IDLE.has(text)) return entries;
  const entry = { text, kind: message.kind || '', at: +message.at };
  const last = entries[entries.length - 1];
  if (last && last.text === text) return entries;
  const next = last && last.kind === 'busy' && entry.kind === 'busy' && topicOf(last.text) === topicOf(text)
    ? [...entries.slice(0, -1), entry]
    : [...entries, entry];
  return next.length > size ? next.slice(next.length - size) : next;
}

/** "14:03:21": a message's time, local, as the history lists it. */
export function clockText(at) {
  const d = new Date(at);
  const two = (n) => String(n).padStart(2, '0');
  return `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
}

/** Whether a status text says nothing is happening: the list is faint while it does. */
export function isIdle(text) {
  return IDLE.has(String(text ?? '').trim());
}

/** The status line's kind from its class list: 'error', 'busy', 'flare' or ''. */
export function kindOf(className) {
  const classes = String(className || '').split(/\s+/);
  return ['error', 'flare', 'busy'].find((k) => classes.includes(k)) || '';
}

export class StatusBar {
  /**
   * `status`: the status line (its text is written by app.js as always); `historyButton`
   * ▾ and `historyList` the list it opens; `tierButton` the tier's chip, `onTier()` its
   * click; `root`, the list they are in (`#activity`), marked `idle` while the line has
   * nothing to say and `history-open` while the history shows.  The history follows the
   * status line through a MutationObserver, so every writer of the line is heard without
   * being changed.
   */
  constructor({ status, historyButton, historyList, tierButton, root = null, onTier = () => {} }) {
    Object.assign(this, { status, historyButton, historyList, tierButton, root });
    this.entries = [];
    const hear = () => {
      this.entries = addMessage(this.entries, { text: status.textContent, kind: kindOf(status.className), at: Date.now() });
      if (!historyList.hidden) this.fill();
      historyButton.disabled = !this.entries.length;
      root?.classList.toggle('idle', isIdle(status.textContent) && !kindOf(status.className));
    };
    hear();
    new MutationObserver(hear).observe(status, { childList: true, characterData: true, subtree: true,
      attributes: true, attributeFilter: ['class'] });
    historyButton.disabled = true;
    historyButton.addEventListener('click', () => this.toggle());
    tierButton.addEventListener('click', () => onTier());
    this.onOutside = (event) => {
      if (!historyList.contains(event.target) && !historyButton.contains(event.target)) this.toggle(false);
    };
    this.onKey = (event) => { if (event.key === 'Escape') this.toggle(false); };
  }

  /** Show or hide the history (toggle when `open` is not given). */
  toggle(open = this.historyList.hidden) {
    this.historyList.hidden = !open;
    this.historyButton.setAttribute('aria-expanded', String(open));
    this.root?.classList.toggle('history-open', open);
    if (open) {
      this.fill();
      document.addEventListener('pointerdown', this.onOutside, true);
      document.addEventListener('keydown', this.onKey);
    } else {
      document.removeEventListener('pointerdown', this.onOutside, true);
      document.removeEventListener('keydown', this.onKey);
    }
  }

  /** The history, newest last, as lines. */
  fill() {
    const list = this.historyList;
    list.replaceChildren(...this.entries.map((e) => {
      const line = document.createElement('div');
      line.className = `status-log-line ${e.kind}`.trim();
      const time = document.createElement('time');
      time.dateTime = new Date(e.at).toISOString();
      time.textContent = clockText(e.at);
      line.append(time, ` ${e.text}`);
      return line;
    }));
    list.scrollTop = list.scrollHeight;
  }

  /** The tier's chip: its name, and what was measured on hover. */
  showTier(label, title) {
    this.tierButton.textContent = label;
    helpOn(this.tierButton, title);
  }
}
