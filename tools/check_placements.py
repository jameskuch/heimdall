"""Scripted browser check: every control of Render settings and Display & context does what it
says wherever its panel is (2.192.0, the user's audit): open over the cell list, docked in the
column beside it, or in a window of its own.

    .venv/bin/python tools/check_placements.py --url http://127.0.0.1:8769
    .venv/bin/python tools/check_placements.py --only over,docked --shots /tmp/placements -v

For each place it

* sets the render options to Expert and, under each of the six techniques, changes every
  control that shows (a size from its list, an option of a dropdown, a box ticked, a number
  stepped) through the control's own events, and asks the page what the options now say
  (`window.sbfsem.readRender`): a pick that does not reach the options, or is not put back, fails;
* flags any control cut off by its panel's edge;
* changes each of Display & context's controls and asks what the display now holds
  (`window.sbfsem.readDisplay`);
* picks, with a real pointer, through the in-page lists (Display → In-page dropdowns, on as on
  Windows): the technique, an Outline detail size (the box must take it: the user's recording
  of 2026-12-17, the box kept 0.25 while the list said 0.05) and a colormap.

It drives a headless Chrome for Testing over the DevTools protocol (check_dropdowns.py), in a
throwaway profile, with a Windows Chrome's agent so the in-page lists are the default; the
panels' windows through their own DevTools pages (check_renderdock.py's `Popup`).  Nothing it
does builds a surface: the options are changed and put back, never applied.
"""

from __future__ import annotations

import argparse
import contextlib
import json
import sys
import time
import urllib.request
from pathlib import Path

from check_dropdowns import Chrome, Report, find_chrome
from check_renderdock import CLEAR, Popup, load
from websockets.sync.client import connect

RENDER_WIN = "window.open('', 'sbfsem-render-options')"
DISPLAY_WIN = "window.open('', 'sbfsem-panel-display')"
PLACES = ('over', 'docked', 'window')

# Every shown render control, under each technique at Expert, changed and put back. `%s` is the
# window the panel is in.
AUDIT_RENDER = """(async () => {
  const W = %s, D = W.document, read = () => window.sbfsem.readRender();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fire = (el, ...types) => types.forEach((t) => el.dispatchEvent(new W.Event(t, { bubbles: true })));
  const same = (a, b) => (typeof a === 'number' || typeof b === 'number')
    ? Math.abs(Number(a) - Number(b)) <= 1e-9 * Math.max(1, Math.abs(Number(b))) : String(a) === String(b);
  D.querySelector('[data-level-pick="3"]')?.click();
  await sleep(150);
  const tech = D.getElementById('rp-technique');
  const start = tech.value;
  const out = { checked: 0, failed: [], clipped: [], techniques: [] };
  const techniques = [...tech.options].filter((o) => o.value !== 'custom' && !o.hidden && !o.disabled);
  for (const t of techniques) {
    tech.value = t.value;
    fire(tech, 'input', 'change');
    await sleep(250);
    out.techniques.push(t.value);
    const shown = () => [...D.querySelectorAll('#rp-body .field[data-key]')]
      .filter((l) => !l.hidden && l.getClientRects().length && !l.closest('.rp-step')?.hidden);
    for (const label of shown()) {
      if (!label.getClientRects().length || label.classList.contains('inert')) continue;
      const key = label.dataset.key;
      const where = `${t.value}:${key}`;
      const rb = D.getElementById('rp-body').getBoundingClientRect();
      for (const e of label.querySelectorAll('input, select, output')) {
        const r = e.getBoundingClientRect();
        if (r.width && (r.right > rb.right + 1 || r.left < rb.left - 1)) out.clipped.push(where);
      }
      const box = label.querySelector('.numchoice input');
      const menu = label.querySelector('select.numchoice-menu');
      const ctl = box || label.querySelector('input, select');
      if (!ctl || ctl.disabled) continue;
      const before = read()[key];
      let want = null, exact = true, undo = null;
      if (menu) {
        const o = [...menu.options].find((x) => x.value !== '' && !x.hidden && Number(x.value) !== Number(before));
        if (!o) continue;
        menu.selectedIndex = o.index;
        fire(menu, 'input', 'change');
        want = Number(o.value);
        if (Number(box.value) !== want) out.failed.push(`${where}: the list says ${o.value}, the box ${box.value}`);
        undo = () => { box.value = String(before); fire(box, 'change'); };
      } else if (ctl.tagName === 'SELECT') {
        const o = [...ctl.options].find((x) => !x.hidden && !x.disabled && x.value !== ctl.value);
        if (!o) continue;
        const old = ctl.value;
        ctl.value = o.value;
        fire(ctl, 'input', 'change');
        want = o.value;
        undo = () => { ctl.value = old; fire(ctl, 'input', 'change'); };
      } else if (ctl.type === 'checkbox') {
        const old = ctl.checked;
        ctl.click();
        want = !old;
        undo = () => { if (ctl.checked !== old) ctl.click(); };
      } else {
        // A number or a slider: one step, its unit the field's own (a percent shows 100 for 1).
        const step = Number(ctl.step) || 1;
        const min = ctl.min === '' ? -Infinity : Number(ctl.min);
        const max = ctl.max === '' ? Infinity : Number(ctl.max);
        const old = ctl.value;
        let v = old === '' ? (Number.isFinite(min) ? min : step) : Number(old) + step;
        if (v > max) v = Number(old) - step;
        if (v < min) v = min;
        ctl.value = String(v);
        fire(ctl, 'input', 'change');
        exact = false;
        undo = () => { ctl.value = old; fire(ctl, 'input', 'change'); };
      }
      await sleep(40);
      const got = read()[key];
      out.checked += 1;
      if (got === undefined) out.failed.push(`${where}: not read`);
      else if (exact && !same(got, want)) out.failed.push(`${where}: set ${want}, read ${got}`);
      else if (!exact && same(got, before)) out.failed.push(`${where}: a step changed nothing (${got})`);
      undo();
      await sleep(40);
      if (!same(read()[key], before)) out.failed.push(`${where}: not put back (${before} -> ${read()[key]})`);
    }
  }
  tech.value = start;
  fire(tech, 'input', 'change');
  await sleep(150);
  return out;
})()"""

# Display & context's own controls (not the material editor's, which has its own checks), changed
# and put back; what the display holds must change with each and come back.
DISPLAY_CONTROLS = ['opt-invert', 'opt-flipz', 'opt-cmap-invert', 'opt-colorbar', 'opt-scalebar',
                    'opt-colormap', 'opt-levels', 'opt-scalebar-um', 'ctx-opacity']
AUDIT_DISPLAY = """(async () => {
  const W = %s, D = W.document, read = () => JSON.stringify(window.sbfsem.readDisplay());
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const fire = (el, ...types) => types.forEach((t) => el.dispatchEvent(new W.Event(t, { bubbles: true })));
  const out = { checked: 0, failed: [], clipped: [] };
  const panel = D.getElementById('panel-display').getBoundingClientRect();
  for (const id of %s) {
    const ctl = D.getElementById(id);
    if (!ctl || !ctl.getClientRects().length) { out.failed.push(`${id}: not shown`); continue; }
    const r = ctl.getBoundingClientRect();
    if (r.right > panel.right + 1 || r.left < panel.left - 1) out.clipped.push(id);
    const before = read();
    let undo;
    if (ctl.type === 'checkbox') {
      const old = ctl.checked; ctl.click(); undo = () => { if (ctl.checked !== old) ctl.click(); };
    } else if (ctl.tagName === 'SELECT') {
      const old = ctl.value;
      ctl.value = [...ctl.options].find((o) => o.value !== old && !o.disabled).value;
      fire(ctl, 'input', 'change');
      undo = () => { ctl.value = old; fire(ctl, 'input', 'change'); };
    } else {
      const old = ctl.value, step = Number(ctl.step) || 1;
      const max = ctl.max === '' ? Infinity : Number(ctl.max);
      ctl.value = String(Number(old) + step > max ? Number(old) - step : Number(old) + step);
      fire(ctl, 'input', 'change');
      undo = () => { ctl.value = old; fire(ctl, 'input', 'change'); };
    }
    await sleep(80);
    out.checked += 1;
    if (read() === before) out.failed.push(`${id}: the display holds the same`);
    undo();
    await sleep(80);
    if (read() !== before) out.failed.push(`${id}: not put back`);
  }
  return out;
})()"""


def js(c: Chrome, expression: str, wait: bool = False):
    return c.ev(expression, wait=wait)


class Doc:
    """Real pointer presses in the page, or in one of its panels' windows."""

    def __init__(self, c: Chrome, popup: Popup | None = None):
        self.c, self.popup = c, popup

    def ev(self, expression: str):
        return self.popup.ev(expression) if self.popup else self.c.ev(expression)

    def press(self, x: float, y: float):
        if self.popup:
            p = self.popup
            p.send('Input.dispatchMouseEvent', type='mouseMoved', x=x, y=y)
            p.send('Input.dispatchMouseEvent', type='mousePressed', x=x, y=y, button='left', buttons=1, clickCount=1)
            p.send('Input.dispatchMouseEvent', type='mouseReleased', x=x, y=y, button='left', buttons=0, clickCount=1)
        else:
            self.c.click(x, y)
        time.sleep(0.25)

    def at(self, expression: str):
        """The middle of the element `expression` finds, scrolled into view; None if there is none."""
        return self.ev(f"""(() => {{ const e = {expression}; if (!e) return null;
            e.scrollIntoView({{ block: 'center', inline: 'nearest' }});
            const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()""")

    def pick(self, select: str, row_text: str) -> dict:
        """Open `select`'s in-page list with a press and press the row whose text starts with `row_text`."""
        xy = self.at(f'document.querySelector({json.dumps(select)})')
        if not xy:
            return {'error': f'no {select}'}
        self.press(*xy)
        opened = self.ev("!!document.querySelector('.sel-pop')")
        if not opened:
            return {'error': 'no in-page list opened'}
        row = self.at(f"""[...document.querySelectorAll('.sel-pop .sel-opt')]
            .find((n) => n.textContent.trim().startsWith({json.dumps(row_text)}))""")
        if not row:
            return {'error': f'no row {row_text}'}
        self.press(*row)
        return {'closed': not self.ev("!!document.querySelector('.sel-pop')")}


def place(c: Chrome, panel: str, where: str) -> Doc | None:
    """Put `panel` ('render' or 'display') in `where`; the page or its window to press in."""
    bar, pop = f'bar-{panel}', f'bar-pop-{panel}'
    win = RENDER_WIN if panel == 'render' else DISPLAY_WIN
    shown = f"!!document.querySelector('#sp-{panel} > #panel-{panel}:not([hidden])')"
    docked = js(c, "document.body.classList.contains('panels-see-through')")
    if where == 'docked' and not docked or where != 'docked' and docked:
        js(c, "document.getElementById('side-dock').click()")
        time.sleep(0.4)
    if where in ('over', 'docked'):
        if not js(c, shown):
            x, y = js(c, f"""(() => {{ const r = document.getElementById('{bar}').getBoundingClientRect();
                return [r.left + r.width / 2, r.top + r.height / 2]; }})()""")
            c.click(x, y)
        return Doc(c) if c.wait_for(shown, 5) else None
    x, y = js(c, f"""(() => {{ const r = document.getElementById('{pop}').getBoundingClientRect();
        return [r.left + r.width / 2, r.top + r.height / 2]; }})()""")
    c.click(x, y)
    moved = c.wait_for(f"""(() => {{ if (document.getElementById('panel-{panel}')) return false; const w = {win};
        return !!w.document.getElementById('panel-{panel}'); }})()""", 15)
    if not moved:
        return None
    page = '/static/render-window.html' if panel == 'render' else '/static/panel-window.html'
    title = 'Render' if panel == 'render' else 'Display'
    return Doc(c, WindowPopup(c, page, title))


class WindowPopup(Popup):
    """`Popup` for either panel's window: found by its page and the start of its title."""

    def __init__(self, c: Chrome, page: str, title: str):
        port = next(a.split('=')[1] for a in c.proc.args if a.startswith('--remote-debugging-port='))
        target = None
        for _ in range(50):
            targets = json.load(urllib.request.urlopen(f'http://127.0.0.1:{port}/json'))
            target = next((t for t in targets if t['type'] == 'page' and t['url'].endswith(page)
                           and t.get('title', '').startswith(title)), None)
            if target:
                break
            time.sleep(0.1)
        if not target:
            raise RuntimeError(f'the {title} window has no DevTools page')
        self._connection = connect(target['webSocketDebuggerUrl'], max_size=2 ** 27)
        self.ws = self._connection.__enter__()
        self._id = 0
        self.send('Emulation.setDeviceMetricsOverride', width=400, height=820, deviceScaleFactor=1,
                  mobile=False, screenWidth=1440, screenHeight=900)


def put_back(c: Chrome, panel: str, doc: Doc | None):
    if doc and doc.popup:
        win = RENDER_WIN if panel == 'render' else DISPLAY_WIN
        doc.popup.detach()
        js(c, f'{win}.close()')
        c.wait_for(f"!!document.getElementById('panel-{panel}')", 10)
    time.sleep(0.3)


def audit(c: Chrome, r: Report, ctx, where: str):
    r.start(f'{where}: every control of Render settings and Display & context')
    # The render options.
    doc = place(c, 'render', where)
    r.check(f'{where}: Render settings is there', doc is not None)
    if doc:
        win = RENDER_WIN if doc.popup else 'window'
        got = js(c, AUDIT_RENDER % win, wait=True)
        r.check(f'{where}: every shown render control under each technique reaches the options and is put back '
                f'({got["checked"]} changes, {len(got["techniques"])} techniques)',
                got['checked'] > 60 and not got['failed'] and len(got['techniques']) == 6, got['failed'][:12])
        r.check(f'{where}: no render control is cut off by the panel', not got['clipped'], got['clipped'][:12])
        # Real presses through the in-page lists.
        picked = doc.pick('#rp-technique', 'Closed curve')
        tech = doc.ev("document.getElementById('rp-technique').value")
        r.check(f'{where}: a press on Technique and on its row picks it', picked.get('closed') and tech == 'closedcurve',
                [picked, tech])
        box = '#rp-body [data-key="pixel_size_um"] .numchoice'
        for size, text in (('0.05', '0.05'), ('0.1', '0.10'), ('0.25', '0.25')):
            picked = doc.pick(f'{box} select', text)
            shown = doc.ev(f"document.querySelector('{box} input').value")
            read = js(c, 'window.sbfsem.readRender().pixel_size_um')
            r.check(f'{where}: Outline detail {text} µm picked from its list fills the box and the options',
                    picked.get('closed') and shown == size and abs(read - float(size)) < 1e-9, [picked, shown, read])
        # The recording's state: the list on one size, the box on another. The list follows the box.
        doc.ev(f"document.querySelector('{box} select').value = '0.05'")
        picked = doc.pick(f'{box} select', '0.05')
        shown = doc.ev(f"document.querySelector('{box} input').value")
        r.check(f'{where}: … even when the list had fallen out of step with the box', shown == '0.05', [picked, shown])
        if ctx.shots:
            (ctx.shots / f'{where}-render.png').write_bytes(doc.popup.shot() if doc.popup else c.shot())
        put_back(c, 'render', doc)
    # Display & context.
    doc = place(c, 'display', where)
    r.check(f'{where}: Display & context is there', doc is not None)
    if doc:
        win = DISPLAY_WIN if doc.popup else 'window'
        got = js(c, AUDIT_DISPLAY % (win, json.dumps(DISPLAY_CONTROLS)), wait=True)
        r.check(f"{where}: each of Display & context's controls changes what the display holds, and back "
                f'({got["checked"]} changes)', got['checked'] == len(DISPLAY_CONTROLS) and not got['failed'],
                got['failed'])
        r.check(f'{where}: none is cut off by the panel', not got['clipped'], got['clipped'])
        start = doc.ev("document.getElementById('opt-colormap').value")
        other = doc.ev("""[...document.getElementById('opt-colormap').options]
            .find((o) => o.value !== document.getElementById('opt-colormap').value && !o.disabled).textContent.trim()""")
        picked = doc.pick('#opt-colormap', other)
        now = doc.ev("document.getElementById('opt-colormap').value")
        r.check(f'{where}: a colormap picked from its in-page list with a press', picked.get('closed') and now != start,
                [picked, start, now])
        doc.ev(f"""(() => {{ const s = document.getElementById('opt-colormap'); s.value = {json.dumps(start)};
            s.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()""")
        if ctx.shots:
            (ctx.shots / f'{where}-display.png').write_bytes(doc.popup.shot() if doc.popup else c.shot())
        put_back(c, 'display', doc)
    with contextlib.suppress(Exception):
        js(c, "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    parser.add_argument('--url', default='http://127.0.0.1:8765', help='the dev server')
    parser.add_argument('--chrome', help="Chrome for Testing, if not in Playwright's cache")
    parser.add_argument('--cell', type=int, default=476)
    parser.add_argument('--source', default='RC1')
    parser.add_argument('--only', help=','.join(PLACES))
    parser.add_argument('--shots', type=Path, help='save screenshots here')
    parser.add_argument('-v', '--verbose', action='store_true')
    ctx = parser.parse_args()
    if ctx.shots:
        ctx.shots.mkdir(parents=True, exist_ok=True)
    r = Report(ctx.verbose)
    c = Chrome(find_chrome(ctx.chrome))
    try:
        # A Windows Chrome: the in-page lists are the default there.
        c.emulate('windows', 1440, 900)
        c.goto(ctx.url.rstrip('/') + '/', stored='page', extra_script=CLEAR)
        load(c, ctx.cell, ctx.source)
        r.check('the in-page lists are on', js(c, "document.getElementById('opt-page-selects').checked"))
        for where in (ctx.only.split(',') if ctx.only else PLACES):
            audit(c, r, ctx, where)
    finally:
        c.close()
    return r.summary()


if __name__ == '__main__':
    sys.exit(main())
