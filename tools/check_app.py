"""Scripted browser check of the glue in static/js/app.js.

    .venv/bin/python tools/check_app.py                         # the dev server on :8765
    .venv/bin/python tools/check_app.py --url http://127.0.0.1:8783 --cell 943 -v
    .venv/bin/python tools/check_app.py --only waiting,undo

It drives a headless Chrome for Testing over the DevTools protocol (the client and the
report are ``tools/check_dropdowns.py``'s), in a throwaway profile.  It is outside the
pytest gate: it needs a running server that can load cells (``SBFSEM_OFFLINE=1`` and the
cells cached under ``~/.cache/sbfsem`` do: c943, c1178 and c21768 of NeitzInferiorMonkey,
c410 of RC1).  The decisions ``app.js`` makes that need no page are covered by
``tests/js/test_appcore.mjs``, which the gate does run; what needs the page itself --
the order things happen in around a slow build, what a rebuild does to a dropdown that
has the focus, what a key does -- is checked here.  Every section builds on a page of its
own, and a slow build is held back by a gate on ``api.mesh`` rather than waited for.

* ``notice`` -- the /open link's notice reads as a sentence (headline, then note).
* ``waiting`` -- the waiting points of a build that was superseded by a draw from the
  browser's cache are gone when that draw lands, and when the cell is unloaded.
* ``draws`` -- of two builds of one cell in flight, the newest is the one drawn.
* ``undo`` -- Undo of an unload draws the cell from the surfaces the tab kept: no new
  mesh request, and the time it takes.
* ``idle`` -- a load that finishes does not replace the dropdown someone has open.
* ``picker`` -- the Annotations table's cell picker is not replaced by an event that
  changes nothing, labels with repeated spaces included.
* ``save`` -- Enter in the Save dialog saves once, however many times it arrives.
* ``analysis`` -- right-click Analysis > Connectivity acts on the cell clicked.
* ``strata`` -- right-click Analysis > Stratification does too (a cell loaded after the
  chart, a hidden cell), and the tiles print counts as whole numbers.
* ``layout`` -- the tab row on one line with the rest in its » menu, the Stratification chart whole and in
  view at six window sizes in both themes, its statistics folded to a line of medians (kept), the
  Connectivity query folded to its line after Run, and ≡ Cells clear of the Volume label in full screen.
* ``strataexport`` -- the Stratification chart's gridlines every 20 % by default, every 10 % once typed
  (redrawn without asking the server, kept across a reload), and its PDF (the dialog's page estimates
  and choices) and Excel files.
* ``twod`` -- the Display panel's 2D box survives a reload and Restore, and Discard leaves it off.
* ``helpmovie`` -- a render option's hover help plays its movie (helpmovies.js): the shipped
  frames, the value set now marked, the measured numbers, the method's own movie, and a still
  strip with reduced motion.
* ``sheets`` -- Undo of a context sheet reaches the session stored in the browser.
* ``volume`` -- switching volume takes the first volume's boundary sheets off the scene.
* ``hold`` -- Hold in the Display panel keeps a load from reframing the scene, and is the page's alone:
  the session stored in the browser leaves it out, a reload starts with it off before and after Restore,
  and a session stored with it ticked (as builds before 2.30.2 stored one) restores with it off, so a
  cell loaded into a view that shows nothing is framed (Temporal c162392, 2026-10-22).
* ``blind`` -- a surface landing in a view that shows no cell frames it (a load into a list that
  already held a row did not, 2026-10-21); a view that shows a cell, or one Held, stays; ``m``
  resets the view with the focus on the Load button, not only after a click in the canvas; a build
  answered empty (every fallback too) draws the cell as its rings and frames them in a view that showed
  nothing, beside two cells with surfaces, unless Held; Reset view, ``m`` and a viewpoint button on a
  view never framed frame those rings with the two surfaces, and with the surfaces hidden, the rings alone.
* ``orbit`` -- a plain drag turns the view while cells come in: during a Restore of a session saved in
  Orthographic view (a fresh page's camera sat on its own target at the origin until the last cell was in,
  so the cells zoomed and panned but would not turn, 2026-10-20) and during a first load; the end of
  either leaves a view turned meanwhile, and an untouched Restore still ends on the saved view.
* ``keys`` -- Ctrl+Z belongs to a text box, and a held key is one step.
* ``viking`` -- Open in Viking and Viking Test: the launch tab tries the signed Viking and, when
  nothing answers, says so and offers Viking Test on a button (a click is the only way Chrome lets
  the second launch through); what each launch saw is kept; the menu asks which program once per
  session when both have answered, and "Choose Viking client…" asks on request.  It starts no
  program: the launch page's links are stand-ins no program answers (see ``REAL_SCHEMES``), and
  skipped, with the reason, if one ever does.  ``--launch-real-viking`` hands the real links to
  the operating system, which on a Mac with Parallels' shared Windows apps starts Viking in the VM.
* ``voxel`` -- the Outline detail typed into its box (Enter, Escape, a size it cannot read, the
  arrows), the server's estimate on the chip (asked once typing stops), a size past a big cell's
  limits built at the finest that fits it (a small cell beside it keeps its own), the notice, and
  Render compare's pane form and builds (needs --big, RPC1 c2628 by default).
* ``race`` -- a size applied while an estimate was out is not overwritten when it comes back.
* ``fine`` -- a Detail µm the server built coarser than typed is named, with why.
* ``conflicts`` -- before Apply, a typed Detail µm the Face cap holds coarser marks both controls
  black with red text and lists the fixes, the least Face cap first; picking one puts it in the
  controls and clears the marks, and Apply then builds it as typed; a Closed curve size past the
  server's memory marks Outline detail and Join gaps, and the other way sets both; a method that reads
  neither marks nothing.
* ``compareconflicts`` -- the same marks and fixes in a Render compare pane's options panel: a pane's typed
  Detail µm the Face cap holds coarser marks both of its controls black with red text and lists the fixes;
  picking the best (a real click) changes only that layer (the other pane, the 3D render panel and its row are
  untouched, nothing is built), and Compare then builds it as typed; a pane's Closed curve size past the
  server's memory marks Outline detail and Join gaps, and the other way sets both in that layer; a method that reads
  neither marks nothing.
* ``compare`` -- Render compare's pane header: it keeps its height in every state (idle, waiting,
  building, measuring, out of date, stopped, failed) at 900, 1140, 1440 and 1920 px, 3 and 6 panes, 1 and
  4 layers, every layer's annotations on, and through a real build; Tab walks the buttons and then the chips under
  them (several layers), or the chip and then the buttons (one); the popovers of the bottom row end inside a
  window 600 px tall, and are cut short and scroll in one 360 px tall.
* ``comparekeys`` -- the keyboard in that header, with real keys: Space on a layer's annotations box keeps
  the keyboard on it and the editor open; the layer editor stays open under its color picker (a click in it;
  Escape closes the picker only); a button that disables itself (Duplicate at four layers, Remove at one)
  leaves the keyboard in the editor, + puts it on the chip it added, and the tools menu's items leave it on a
  visible control.
* ``comparememory`` -- Render compare's settings come back after a reload (2.66.0): panes, a second layer's
  color and annotations box, a pane's technique, Sync cameras, a shift box and a Z range, kept under the
  signed-in user in ``sbfsem:compare-settings``; the toolbar has no Annotations box, and a layer's editor has one.
* ``comparestate`` -- failed layers, the status line and the cameras: a layer whose failure another layer's
  progress card covered has its banner back when the work ends, and Dismiss gives it to the next failed
  layer; the status line names a banner only when there is one, says what the Panes box did (new panes wait
  for Compare; fewer panes keep what they show) and does not go on saying one pane fills the grid; the orbit
  the user gave the pane in front survives putting the grid back after a Compare that ran while the other
  panes were out of sight.
* ``comparetoolbar`` -- the text under the grid (the panes-ready summary with its running clock, and the
  status line) never resizes the grid or the renders in it: the grid is one height at 480 to 1920 px
  whether the toolbar is idle, running (the clock at 3 s, 41 s, 1 min 05 s and 12 min 05 s), done, noting
  something, or failing with a long message, in both themes; the text has a row of its own under the controls
  where less than 760 px are left beside them (a window narrower than about 1,890 px) and sits beside
  them where 760 are left, the switch to the pixel where the controls end; the controls do not move when the
  text changes; and a text that is cut short has the whole of it on hover.
* ``settings`` -- the Settings tab (settings.js) sits at the far end of the tab row; on a freshly started
  server the page is the build the server serves; an open local server offers its tools and refuses Restart
  (systemd did not start it); clearing surfaces in memory says what it cleared; "Clear cached files and
  reload" sends Clear-Site-Data and comes back to the tab with its note; a reset removes the ticked items,
  the session the page saved after the list was made included, and leaves the rest.
* ``correctionlog`` -- the Settings tab's Correction log (2026-10-20): since Viking's service stopped running
  its curve fit (2026-10-27, 2.42.0), the card says so first; with Inferior Monkey c1178 loaded (the residual
  field), its status says no cell loaded has a curve-fit correction and why, and c1178 is listed as not
  checked, with the reason; the ratio box is kept in the browser and refuses what is not a number; the card
  fits a 480 px window.
* ``shiftpulls`` -- the cell panel's Position shift section (2.23.0): a cell corrected by the residual field
  (every load since 2.42.0) lists no curve-fit pulls and no outlines moved off, and its summary counts none.
* ``viewcube`` -- the view cube in the corner (viewcube.js), with a real mouse: a double-click on a
  face turns the view to that face's toolbar viewpoint exactly, on an edge to the 45 degree view and on a
  corner to the view between three faces; a single click turns nothing; looking at a face, the triangles
  and curved arrows make quarter turns about one pivot, which nine of them do not move; a drag on the
  cube orbits, and one begun straight after a turn is one undo step, not two; the house is
  Reset view; the overlay row makes room for it; Flip Z relabels it; hidden, it stays hidden after a
  reload and Restore.
* ``pivot`` -- the point turns pivot about (2.34.0), on c943 with a real mouse: Reset view then a press
  leaves the pivot where Reset put it; zoomed in with the pointer held over empty space beside a thin
  process (the pivot left well behind it), a 60 px drag keeps the process in the picture; P over a process
  toward the edge sets the pivot on its annotation (box ticked, label under the cube, ring on the point),
  and a plain, Shift, Ctrl and Alt drag, the arrow keys, q, a cube turn, XY1 and a cube drag keep its pixel
  to 1.5 px; zooming in keeps it, out past 4x lets go, as do a pan that takes it off the picture, P, Esc,
  the label, Reset view, hiding its cell and Flatten IPL; Flip Z carries it; the Pivot box waits for a
  click (crosshair) and Esc stops it; the right-click menu sets and clears it; the stored session leaves
  it out and a reload starts without it.
* ``comparecube`` -- the same cube in Render compare's top-right pane: a double-click turns every pane with
  Sync cameras; without Sync every pane turns to the same view about its own pivot, and a drag orbits each
  by the same amount; the house resets each pane; it moves with the pane count and into a maximized pane;
  the 3D render's View cube box hides it too.
* ``comparepivot`` -- the pivot point in Render compare (2.37.0), on c943 in two panes with a real mouse:
  with Sync cameras, P over a thin process in pane 1 puts one pivot on its annotation in both panes (a
  ring in each, the label under the cube in pane 2), and drags in either pane, a Shift-drag, a cube turn,
  XY1 and a cube drag keep its pixel to 1.5 px in each pane; the right-click menu clears and sets it from
  pane 2 for both, and P lets go in both; without Sync each pane keeps its own: Reset view in pane 2 lets
  go of pane 2's alone, P there sets another point, drags, a cube turn, XY1 and a cube drag keep each
  pane's pixel (a drag in pane 1 leaves pane 2's camera alone), P lets go of one pane's, Esc and the
  label of every pane's.
* ``comparereport`` -- Render compare's Report… (reportdialog.js), with real clicks: it lists the panes'
  built layers (a Difference pane is not one) with every pair ticked and the page count the server then
  makes; None and "Differences on screen" pick what they say, and a rendering left out takes its pairs with
  it; Create PDF sends the chosen renderings, pairs, viewpoints, the panes' camera and a picture of every
  pane, follows the job and saves the PDF it names; Stop ends a report on the server (cancelled); a report
  goes on with the dialog closed, the status line following it, and is saved when it is done.
* ``locate`` -- Viking's "Show in SBFSEM-tools" (``/open?...&location=N``) and a Location ID typed into the
  readout took the view to the annotation and left it unmarked (2026-10-20): both select it now, drawn
  yellow, the readout naming it, and it stays selected once the cell has finished drawing; with the cell's
  annotations hidden it is drawn as a ring at its radius.
* ``skelthrough`` -- the Skeleton section's Through the surface (2.58.0), on c943 made opaque: unticked to start
  with and the skeleton depth tested, so where the surface covers it a click names the surface; ticked, the skeleton
  is drawn over the surface, a click there names it, and the setting is saved with the tab's session; Undo unticks
  it and the skeleton is hidden again.
* ``auditbugs`` -- three of the render audit's bugs (2.60.0), on c943: a cell whose first build answers empty is
  drawn with other settings and marked auto, and after a reload and Restore it still is, with the settings it asked
  for kept; Show synapses asks for each shown type once, and the skeleton shown and hidden draws the markers again
  without asking; Import of a workspace from a newer build is refused with a reason and the cell stays.
* ``accurate`` -- the Expert level's Most accurate button (2.68.0), on c943: hidden at Simple, beside Reset to
  default at Expert; from Closed curve with the MeshLab finish a click sets Screened Poisson, Fit α 32, automatic
  Detail, no Face cap and no finish, reads Most accurate ✓ and builds nothing; Apply builds the cell with it; a
  change to an option it sets takes the ✓ off.
* ``blur`` -- Closed curve's Outline blur (2.74.0), on c943: hidden at Advanced and under Screened Poisson, shown
  at Expert after Outline detail at the box with its three choices; Apply with none builds another surface, with
  more triangles than the box's.
* ``narrow`` -- an annotation selected on a narrow window (Inferior Monkey c1178, Location 1557441): at 480 and
  768 px, light and dark, the page does not scroll sideways (106 and 124 px did in 2.23.0, 2026-10-20), the readout
  keeps to its column, wrapping the cell and its µm and the Location ID and its volume onto lines of their own, the
  marker table scrolls in its own box, and the move panel fits under it; at 1440 px the readout is unchanged, the
  hint beside it, each field on one line and the table whole.
* ``registrations`` -- Render compare across registrations (2026-10-20): Registrations… offers the 8 registrations of
  Inferior Monkey c1178 with 6 ticked and the tab's own marked, refuses six as the layers of one pane, fits a 480 px
  window in both themes, and sets up three panes (stored, current transforms, the tab's own) of pane 1's Original;
  Compare builds each from its own copy, named on its chip and in its build's request; an error map is measured
  against its own copy; the report dialog says each rendering's registration, and "Across registrations" ticks their
  three pairs.
* ``download`` -- a finished surface that takes longer to download than a poll's limit (RC1 c9025 on a
  0.7 MB/s link, 2026-10-27): with the page's limits at 2 s and Chrome's network throttled so the surface
  takes about 7 s, it lands from one download that is never cut off and asked for again, the busy line
  says how far it has got, and the busy line is "ready" after it; the network cut part way through a
  second download ends it with "Download failed." saying the surface was built, its triangles and size,
  and not that the build may still be running; back online, Apply draws it.
* ``flatten`` -- Display → Flatten IPL 1:1 (2.33.0), on Inferior Monkey c943 with its rings, skeleton and the INL and
  GCL sheets shown: ticked, the INL sheet lies flat at Z = 0 and the GCL at the volume's median IPL thickness along the
  normals (27.66 µm, the note under the box says so), the surface and skeleton move in Z with their X and Y unchanged to
  the bit, and the rings are not drawn; a click on the surface writes its depth from the INL and no Viking place;
  Export → OBJ asks for ``ipl_flatten=true`` and its ``ipl_method`` and names the file ``-ipl-flat-<µm>um.obj``
  (``api.download`` caught: nothing is fetched or saved); unticked, every Z comes back to the bit and the rings with
  them; ticked by hand it is kept for the volume, so a reload starts it ticked, before
  and after Restore (2.124.0; unticked before), and unticked it is kept off; in Cped the box is greyed.
* ``annodepth`` -- annotations seen edge-on in Orthographic view stay in view by default (2026-10-27), on a dark
  and a light page: with Show annotations ticked, the page's Orthographic box and XZ1 button, the rings and
  outlines add pixels to the picture (each surface hidden for the count) from the least height; "one pixel" is
  the Depth set; "flat" adds none and says flat; "one pixel" puts it back; close in, "one section" and a typed
  200 nm are drawn on the default's triangles in its passes, each taller edge-on than the last, the summary naming
  the depth; a Render compare pane's annotations, thin lines since 2.63.0, are drawn edge-on too.  ``--shots DIR`` writes the 3D view at
  0.012 µm a pixel, rings yellow, default and flat, and at 0.01 µm a pixel at one section and 200 nm.
* ``damaged`` -- Display → Mark damaged sections (2.43.0) on c1178 of NeitzInferiorMonkey: unticked on a fresh
  page, nothing asked and nothing drawn; ticked, the server lists the volume's damaged sections and c1178 crosses
  915 to 935, the hole by links only, with a ring for each annotation and link counted, in its section plane; the
  Registration section says so in a line; Render compare's panes draw the same rings (not the Difference pane);
  unticked, every ring and the line go; after a reload it is off again, before and after Restore, and asks nothing.
* ``dialoghelp`` -- the hover help over an open dialog, with a real mouse: Registrations… and Report… at
  1440 x 900, 1190 x 620 and 480 x 620, three explained controls each, the help on top of the dialog, inside
  the window, and gone when the pointer leaves; no control of the page has the browser's tooltip beside it.
* ``advfindnarrow`` -- Advanced Find at 760 x 620, 480 x 620, 760 x 1100 and 1190 x 620, its groups folded and open: the
  results never over the search, and reached by scrolling.
* ``hovernotes`` -- notes that stood on the page until 2.216.0, each hovered with a real mouse where it went (Analyses
  card titles, headings and group headings; Advanced Find; Settings sections and saved items; Check the skeleton):
  the help says it, no browser tooltip is beside it, and it goes when the pointer leaves.
* ``helpfocus`` -- a control reached with the keyboard shows its hover help, a clicked one does not
* ``nativetitlesadvfind`` -- the same for Advanced Find, its answer and a webKnossos volume included
* ``nativetitlessettings`` -- the same for the Settings tab and Volume alignment, their edit modes included
* ``nativetitlesview`` -- the same for the cell list, Find, the 3D render, its right-click menu and the move panel
* ``nativetitles`` -- the browser's tooltips that became hover help (2.219.0, audit group G), a tab at a time: what is
  left is a value or a dropdown's entry, every button kept a name for a screen reader, and a greyed-out control's help shows.
* ``hoverunexplained`` -- what had no explanation until 2.218.0: no heading of the Branches, Reciprocal synapses or
  Annotations tables and no tab without help, and a real hover over a dozen of the rest, a figure, a chart axis and a
  dialog's title among them.
* ``placement`` -- a volume's placement (2.89.0), on c943 of --source and c410 of --other-source: Display &
  context lists a block per volume; a typed Move moves only that volume's objects (the same surface, nothing built)
  and is kept in the browser as the person's; Turn and scale turns and scales it, the chip says "scaled ×(…)" and
  the scale bar names its native µm; a scale of 0 is refused and the box put back; each drawn vertex is where
  ``toWorld`` says.  Render compare, two panes: the compared cell in one, the other volume's cell in the other, each
  built and drawn where its volume's placement puts it, and a placement typed in Display reaches the panes.  A
  reload keeps the placement; Reset puts every volume back in its own frame.  A volume the page may not place
  (2.92.0, ``may_place`` false) is a line with no boxes.  ``--shots DIR`` writes the two panes.
* ``newestwins`` -- one build per cell, the newest (2.169.0): c1178 of NeitzInferiorMonkey under Screened Poisson
  (about 27 s on a Mac), three Face caps applied 1.5 s apart while it builds; at no time are two of its builds
  running on the server, the first two end there cancelled, and one is built, with the last settings.
* ``stopbuild`` -- Stop mid-build (2.169.0): the same build stopped while its solver runs; the server reports the
  job cancelled within seconds, the page has nothing under way, and (a server on this machine) the build
  processes use no CPU 2 s later.
* ``stopvisible`` -- Stop is shown and takes the click while a build runs (2.169.0): the render queue's and the
  render options' header's, at 1920 x 1080, 1440 x 900, 1190 x 800, an iPad's 1024 x 768 and 820 x 1180, and 768 x 1024, and the
  options' Stop in their own window; each press ends the build.
* ``skeletoncheck`` -- the cell panel's Skeleton check (2.175.0), on ``--skeleton-cell`` (c1178 of
  NeitzInferiorMonkey, whose pieces chain and whose Terminal marks hide breaks): the list's headers match the
  server's answer, the marks' header has no length, an unlinked piece that waits on another says *after N* and
  the one it waits on *link first*, and a click on it lights the piece and the annotation it joins with the
  link drawn, and offers Viking at both ends. It skips, saying so, once the cell has no unlinked pieces (fixed in
  Viking): name another with ``--skeleton-cell``.
* ``skeletonview`` -- the side view under an open Skeleton check row (2.179.0), on ``--skeleton-cell``: the
  piece that waits on another draws both likely links dashed (its own, then the one to make first), names
  both ends of its own, fills the annotations marked Terminal, and fits the panel; ▶ to the next row draws
  that row's; the Terminal mark at the end of the piece it waits on draws its one link; a mark with two links
  draws none; and the colors follow the dark theme. It skips, as ``skeletoncheck`` does, with no unlinked pieces.
* ``copykeys`` -- ``i`` and ``c`` with the keyboard focus off the 3D render (2.181.0), on ``--skeleton-cell``:
  after a real click on a Skeleton check row, the real pointer moved onto the annotation it lit and ``i`` pressed
  puts the Location ID the readout names on the clipboard and says Copied on the status line, and ``c`` puts
  Viking's X Y Z and downsample there; with the focus in the Load box (the pointer still over the view), or the
  pointer off the view, neither copies anything.  The clipboard is a stand-in: the machine's own is untouched.
"""

# ruff: noqa: UP031
# The JavaScript snippets below are filled with `%`: their braces would all need
# doubling in an f-string or `.format`, which buries the script they carry.

from __future__ import annotations

import argparse
import base64
import json
import math
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request
from contextlib import suppress
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_dropdowns import (  # noqa: E402
    ALT,
    CTRL,
    SHIFT,
    Chrome,
    Report,
    cell_selects,
    find_chrome,
    open_cell_panel,
)

# Every document starts with nothing stored, unless the section asked to keep it across a reload.
CLEAR = ("try { if (!sessionStorage.getItem('__keep')) { localStorage.clear(); sessionStorage.clear(); } }"
         " catch (e) {}")

# Installed in every page, after the app has started.  `__hold()` makes every mesh
# request wait at the gate until `__release()`; `__calls` counts the requests made.
HELPERS = r"""
(() => {
  const api = window.sbfsem.api;
  if (api.__orig) return;
  api.__orig = api.mesh;
  api.__calls = [];
  window.__hold = () => {
    let release; const promise = new Promise((resolve) => { release = resolve; });
    window.__gate = { promise, release };
  };
  window.__release = () => { const g = window.__gate; window.__gate = null; if (g) g.release(); };
  api.mesh = async (source, id, opts, extra) => {
    api.__calls.push({ id, tie: opts && opts.tie_um });
    const gate = window.__gate;
    if (gate) await gate.promise;
    const mesh = await api.__orig(source, id, opts, extra);
    return { ...mesh, __tag: opts && opts.tie_um };
  };
  // Which surface each setMesh put on screen, in order.
  window.__landed = [];
  const r = window.sbfsem.renderer;
  const setMesh = r.setMesh.bind(r);
  r.setMesh = (key, mesh, o) => { window.__landed.push([key, mesh.__tag ?? null]); return setMesh(key, mesh, o); };
})();
"""

STATE = "window.sbfsem.state"


def js(c: Chrome, expression: str, wait: bool = False):
    return c.ev(expression, wait=wait)


def row(key: str, inside: str = '') -> str:
    """A JavaScript expression for a cell's row of the list, or something inside it."""
    selector = f'.neuron-item[data-key="{key}"]' + (f' {inside}' if inside else '')
    return f'document.querySelector({json.dumps(selector)})'


def boot(c: Chrome, url: str, path: str = '/', keep: bool = False) -> None:
    """Open the app on a clean page (`keep`: with what the page stored before, as a reload has it)."""
    c.emulate('mac')           # native selects: the in-page list is for Windows and Linux
    with suppress(Exception):
        c.ev("try { sessionStorage.%s('__keep'%s); } catch (e) {}"
             % (('setItem', ", '1'") if keep else ('removeItem', '')))
    c.goto(url.rstrip('/') + path, extra_script=CLEAR)
    js(c, HELPERS)


#: The person's named renders and saved Looks on the server emptied (2.119.0: a check server with no
#: sign-in keeps them for "local" in its saves directory, across runs), and the page's copy with them.
RESET_PERSONAL = """(async () => {
    const got = await (await fetch('/api/personal')).json();
    if (!got.me) return 'browser';
    for (const [kind, item] of Object.entries(got.items)) {
      await fetch('/api/personal/' + kind, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: Array.isArray(item.value) ? [] : {}, rev: item.rev }) });
    }
    await window.sbfsem.serverCopy.settled();
    await window.sbfsem.serverCopy.start();
    return got.me; })()"""


def load(c: Chrome, cell: int, source: str | None = None, mesh: bool = True, seconds: float = 240) -> str:
    """Load a cell through the page's own form; its key, once it is listed (and drawn, if `mesh`)."""
    if source:
        js(c, """(() => { const v = document.getElementById('volume'); v.value = %s;
            v.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(source))
    before = js(c, f'{STATE}.neurons.size')
    js(c, """(() => { document.getElementById('neuron-id').value = '%d';
        document.getElementById('load-form').requestSubmit(); })()""" % cell)
    if not c.wait_for(f'{STATE}.neurons.size > %d' % before, 60):
        raise RuntimeError(f'c{cell} was not listed')
    key = js(c, f'[...{STATE}.neurons.keys()].at(-1)')
    if mesh and not c.wait_for('window.sbfsem.renderer.meshes.has(%s)' % json.dumps(key), seconds):
        raise RuntimeError(f'c{cell} has no mesh')
    c.settle(3)
    return key


def waiting_points(c: Chrome) -> list[str]:
    return js(c, "[...window.sbfsem.renderer.points.keys()].filter((k) => k.endsWith('|waiting'))")


def apply_tie(c: Chrome, tie: float, select: str) -> None:
    """Put `tie` in the panel's Join gaps box and press Apply to selected, for the cell `select`."""
    js(c, """(() => { const s = window.sbfsem.state;
        if (!s.selection.has(%s)) %s.click();
        const box = document.getElementById('tie-um'); box.value = '%s';
        box.dispatchEvent(new Event('input', { bubbles: true }));
        box.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('apply-selected').click(); })()"""
       % (json.dumps(select), row(select, '.sel'), tie))


def menu_item(c: Chrome, key: str, label: str) -> bool:
    """Right-click a cell's row and press an item of its menu."""
    js(c, """(() => { const head = %s;
        const box = head.getBoundingClientRect();
        head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
          clientX: box.left + 40, clientY: box.top + 8 })); })()""" % row(key, '.neuron-head'))
    return bool(js(c, """(() => { const item = [...document.querySelectorAll('#ctx-menu .ctx-item')]
        .find((e) => e.textContent.trim() === %s); if (!item) return false; item.click(); return true; })()"""
                   % json.dumps(label)))


# -- notice ------------------------------------------------------------------------

def notice(c: Chrome, r: Report, ctx):
    r.start('notice: the /open link\'s note')
    boot(c, ctx.url, '/open?volume=NeitzInferiorMonkey&cells=abc&technique=nonsense&location=xyz')
    shown = c.wait_for("!document.getElementById('render-notice').hidden", 10)
    r.check('the notice is shown', shown)
    text = js(c, """(() => { const t = document.getElementById('render-notice-title').textContent;
        const n = document.getElementById('render-notice-text').textContent;
        return { title: t, note: n, together: t + n }; })()""")
    r.check('the headline and the note are not run together',
            text['title'].endswith(':') and text['note'].startswith(' '), text)
    r.check('the note is the link\'s', 'nonsense' in text['together'], text)


# -- waiting points ------------------------------------------------------------------

def waiting(c: Chrome, r: Report, ctx):
    r.start('waiting: the points a slow build leaves')
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    original = js(c, f'{STATE}.neurons.get({json.dumps(key)}).render.tie_um')
    other = original + 3

    def points_while_building() -> bool:
        js(c, '__hold()')
        apply_tie(c, other, key)
        return c.wait_for("window.sbfsem.renderer.points.has(%s)" % json.dumps(key + '|waiting'), 20)

    r.check('a slow build shows the cell\'s annotations as points', points_while_building())
    # The panel back to what is drawn: the cell's surface is in the browser's cache, so this
    # draw lands at once, while the build above is still held at the gate.
    apply_tie(c, original, key)
    landed = c.wait_for('window.sbfsem.renderer.meshes.has(%s)' % json.dumps(key), 10)
    r.check('the cached surface is drawn again', landed)
    time.sleep(0.5)
    left = waiting_points(c)
    r.check('and the points are gone with it', left == [], left)
    js(c, '__release()')
    time.sleep(3.0)
    left = waiting_points(c)
    r.check('and stay gone when the build they were for is given up', left == [], left)

    # A cell unloaded in the middle of such a draw leaves nothing behind either.
    r.check('a second slow build shows the points again', points_while_building())
    apply_tie(c, original, key)
    c.wait_for('window.sbfsem.renderer.meshes.has(%s)' % json.dumps(key), 10)
    js(c, f"{row(key, '.unload')}.click()")
    c.wait_for(f'{STATE}.neurons.size === 0', 10)
    c.settle(2)
    # At once, with the build the points were for still held: nothing is left to take them off later.
    left = waiting_points(c)
    r.check('an unloaded cell has no points on screen', left == [], left)
    js(c, '__release()')
    time.sleep(2.0)
    held = js(c, '[...window.sbfsem.renderer.points.keys()]')
    r.check('nor any other point layer of it', not any(k.startswith(key) for k in held), held)

    # And a cell unloaded while its first build is still waiting.
    boot(c, ctx.url)
    js(c, '__hold()')
    js(c, """(() => { document.getElementById('neuron-id').value = '%d';
        document.getElementById('load-form').requestSubmit(); })()""" % ctx.cell)
    c.wait_for(f'{STATE}.neurons.size === 1', 60)
    key = js(c, f'[...{STATE}.neurons.keys()][0]')
    c.wait_for("window.sbfsem.renderer.points.has(%s)" % json.dumps(key + '|waiting'), 20)
    # Its eye hides the points with the cell, and shows them again (2026-12-12: a
    # restore's cells hidden mid-build left two clouds of points on screen).
    def points_shown():
        return js(c, "window.sbfsem.renderer.points.get(%s)?.visible" % json.dumps(key + '|waiting'))
    js(c, f"{row(key, '.vis')}.click()")
    c.settle(1)
    r.check('a cell hidden during its first build hides its points', points_shown() is False,
            points_shown())
    js(c, f"{row(key, '.vis')}.click()")
    c.settle(1)
    r.check('and shows them again with the cell', points_shown() is True, points_shown())
    js(c, f"{row(key, '.unload')}.click()")
    c.wait_for(f'{STATE}.neurons.size === 0', 10)
    c.settle(2)
    left = waiting_points(c)
    r.check('a cell unloaded during its first build leaves no points', left == [], left)
    js(c, '__release()')
    time.sleep(2.0)
    left = waiting_points(c)
    r.check('and none appear when its build is given up', left == [], left)


# -- draws -----------------------------------------------------------------------------

def draws(c: Chrome, r: Report, ctx):
    r.start('draws: the newest build is the one drawn')
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    base = js(c, f'{STATE}.neurons.get({json.dumps(key)}).render.tie_um')
    first, second = base + 2, base + 4
    js(c, '__hold(); window.__landed.length = 0')
    apply_tie(c, first, key)
    time.sleep(0.5)
    apply_tie(c, second, key)
    time.sleep(0.5)
    js(c, '__release()')
    c.wait_for('window.__landed.length > 0', 240)
    time.sleep(2.0)
    tags = [tag for _, tag in js(c, 'window.__landed')]
    r.check('the surface drawn is the second one', tags and tags[-1] == second, tags)
    r.check('the first build never lands', first not in tags, tags)

    # A cell unloaded while its build runs is not drawn when the build ends.
    js(c, '__hold(); window.__landed.length = 0')
    apply_tie(c, first, key)
    time.sleep(0.5)
    js(c, f"{row(key, '.unload')}.click()")
    c.wait_for(f'{STATE}.neurons.size === 0', 10)
    js(c, '__release()')
    time.sleep(3.0)
    r.check('an unloaded cell is not drawn by the build it left running',
            not js(c, 'window.sbfsem.renderer.meshes.size') and not js(c, 'window.__landed.length'))


# -- undo ---------------------------------------------------------------------------------

def undo(c: Chrome, r: Report, ctx):
    r.start('undo: an unload comes back from the surfaces the tab kept')
    boot(c, ctx.url)
    first = load(c, ctx.cell)
    load(c, ctx.second)
    calls = js(c, 'window.sbfsem.api.__calls.length')
    weight = js(c, "window.sbfsem.cacheInfo().meshes")
    r.check('the tab holds the surfaces it drew', weight >= 2, weight)

    # The ✕'s own Undo, in the status line: offered once the server has let the cell go.
    # This waited a fixed 2 s and pressed the toolbar's Undo whenever no offer was there,
    # which hid two faults (2.106.1).  The offer was there for 17 ms only: a request begun
    # before the ✕ said "ready" over it, so the toolbar's Undo did the work and the check
    # passed.  And right after `draws`, whose last build ran on, the unload took longer than
    # 2 s: the toolbar's Undo then undid the step before the ✕ (the second cell's load) and
    # the ✕ took the first, so Undo of Unload all had no two cells to bring back.  Wait for
    # the offer and press only it.
    offer = ("[...document.querySelectorAll('#status .undo-btn')]"
             ".find((b) => b.textContent.trim() === 'Undo')")

    def back(open_undo: str, wanted: list[str]) -> tuple[float | None, float | None]:
        """Run `open_undo`, wait for its Undo offer, press it; the seconds the unload took
        (None: no offer in 60 s) and the milliseconds until `wanted` were drawn again."""
        # What the status line says meanwhile, printed if no offer is seen.
        js(c, """(() => { const st = document.getElementById('status'); window.__statusSeen = [];
            const t0 = performance.now();
            window.__statusWatch = new MutationObserver(() => window.__statusSeen.push(
              `${Math.round(performance.now() - t0)} ms: ${st.innerHTML.slice(0, 120)}`));
            window.__statusWatch.observe(st, { childList: true, subtree: true, characterData: true }); })()""")
        js(c, open_undo)
        t0 = time.time()
        gone = ' && '.join(f'!{STATE}.neurons.has({json.dumps(k)})' for k in wanted)
        seen = c.wait_for(f'!!({offer}) && {gone}', 60)
        js(c, 'window.__statusWatch.disconnect()')
        if not seen:
            for line in js(c, 'window.__statusSeen')[:12]:
                print(f'       status {line}')
            return None, None
        took = time.time() - t0
        return took, js(c, """(async () => { const t0 = performance.now();
            (%s).click();
            const want = %s;
            for (let i = 0; i < 6000; i += 1) {
              if (want.every((k) => window.sbfsem.renderer.meshes.has(k))) return performance.now() - t0;
              await new Promise((resolve) => setTimeout(resolve, 5));
            }
            return null; })()""" % (offer, json.dumps(wanted)), wait=True)

    took, one = back(f"{row(first, '.unload')}.click()", [first])
    print(f'     the ✕ let the cell go in {took:.1f} s' if took is not None
          else '     the ✕ offered no Undo in 60 s')
    r.check('Undo of a ✕ draws the cell again', one is not None,
            'no Undo offered' if took is None else f'not back in 30 s after {took:.1f} s to unload')
    made = js(c, 'window.sbfsem.api.__calls.length') - calls
    r.check('without asking the server for its surface again', made == 0, f'{made} mesh requests, {one} ms')
    print(f'     Undo of one cell: {one:.0f} ms' if one is not None else '     Undo of one cell: not back')

    # Unload all, then the Undo button (the history step).  Each cell's unload is a request
    # of its own, and a busy server answers them slowly: wait for every one.
    listed = js(c, f'{STATE}.neurons.size')
    js(c, "document.getElementById('clear-all').click()")
    emptied = c.wait_for(f'{STATE}.neurons.size === 0', 60)
    c.settle(2)
    t0 = time.time()
    js(c, "document.getElementById('undo-btn').click()")
    both = c.wait_for(f'{STATE}.neurons.size === 2 && window.sbfsem.renderer.meshes.size === 2', 120)
    elapsed = time.time() - t0
    r.check('Unload all, then Undo, brings both cells back', both,
            f'{listed} listed before, emptied: {emptied}; after Undo '
            f'{js(c, f"{STATE}.neurons.size")} listed, {js(c, "window.sbfsem.renderer.meshes.size")} drawn')
    made = js(c, 'window.sbfsem.api.__calls.length') - calls
    r.check('with no surface asked for again', made == 0, f'{made} mesh requests, {elapsed:.2f} s')
    print(f'     Undo of Unload all (2 cells): {elapsed * 1000:.0f} ms')

    # A busy server: each unload answered a second late, longer than the history's merge
    # window (350 ms).  Each cell Unload all let go was then a step of its own, and one Undo
    # brought back only the last of them (2.106.1).
    js(c, """(() => { const real = window.fetch; window.__fastFetch = real;
        window.fetch = async (input, init) => {
          if ((init?.method || 'GET').toUpperCase() === 'DELETE') {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
          return real(input, init); }; })()""")
    try:
        js(c, "document.getElementById('clear-all').click()")
        emptied = c.wait_for(f'{STATE}.neurons.size === 0', 60)
        c.settle(1)
        js(c, "document.getElementById('undo-btn').click()")
        slow = c.wait_for(f'{STATE}.neurons.size === 2 && window.sbfsem.renderer.meshes.size === 2', 120)
    finally:
        js(c, 'window.fetch = window.__fastFetch')
    r.check('so does one Undo when the server takes a second to let each cell go', slow,
            f'emptied: {emptied}; after Undo {js(c, f"{STATE}.neurons.size")} listed, '
            f'{js(c, "window.sbfsem.renderer.meshes.size")} drawn')

    # Rebuild all renders still empties the tab's surfaces.
    js(c, "document.getElementById('rebuild').click()")
    c.wait_for('window.sbfsem.api.__calls.length > %d' % calls, 60)
    r.check('Rebuild all renders asks for every surface again',
            js(c, 'window.sbfsem.api.__calls.length') - calls >= 1)


# -- idle ---------------------------------------------------------------------------------

def idle(c: Chrome, r: Report, ctx):
    r.start('idle: a load that finishes leaves a dropdown alone')
    boot(c, ctx.url)
    load(c, ctx.cell)
    if not open_cell_panel(c) or not cell_selects(c):
        r.skip('the cell panel has no dropdown', 'this cell offers none')
        return
    js(c, """(() => { const s = document.querySelector('.cell-panel select');
        window.__select = s; s.focus(); })()""")
    stands = "document.contains(window.__select) && document.activeElement === window.__select"
    r.check('a dropdown of the cell panel has the focus', js(c, stands))
    js(c, '__hold()')
    js(c, """(() => { document.getElementById('neuron-id').value = '%d';
        document.getElementById('load-form').requestSubmit(); })()""" % ctx.second)
    c.wait_for(f'{STATE}.neurons.size === 2', 60)
    time.sleep(1.5)
    r.check('while the second cell builds, the list has not been rebuilt under it', js(c, stands))
    js(c, '__release()')
    ok = c.wait_for(f'{STATE}.neurons.size === 2 && window.sbfsem.renderer.meshes.size === 2', 240)
    r.check('the second cell is drawn', ok)
    time.sleep(1.0)
    r.check('when the load finishes, the dropdown is still there, and still has the focus', js(c, stands))
    js(c, 'window.__select.blur()')
    shown = c.wait_for("document.querySelectorAll('.neuron-item').length === 2", 10)
    r.check('and the list catches up once the focus leaves it', shown)


# -- picker ---------------------------------------------------------------------------------

def picker(c: Chrome, r: Report, ctx):
    r.start('picker: the Annotations table\'s cell picker')
    boot(c, ctx.url)
    key = load(c, ctx.cell, mesh=False)
    js(c, f"{STATE}.neurons.get({json.dumps(key)}).summary.label = 'ON  parasol'")
    js(c, "document.getElementById('select-none').click(); document.getElementById('select-all').click()")
    label = js(c, "document.querySelector('#table-neuron option').textContent")
    r.check('the label has its two spaces', label.endswith('ON  parasol'), label)
    js(c, "window.__option = document.querySelector('#table-neuron option')")
    for _ in range(3):
        js(c, "document.getElementById('select-none').click(); document.getElementById('select-all').click()")
    r.check('events that change nothing leave the picker\'s options in place',
            js(c, "document.querySelector('#table-neuron option') === window.__option"))
    # The Render compare tab's cell picker is kept the same way.
    js(c, "window.__option = document.querySelector('#compare-cell option')")
    for _ in range(3):
        js(c, "document.getElementById('select-none').click(); document.getElementById('select-all').click()")
    r.check('and so is the Render compare tab\'s',
            js(c, "!!window.__option && document.querySelector('#compare-cell option') === window.__option"))


# -- save ----------------------------------------------------------------------------------

def save(c: Chrome, r: Report, ctx):
    r.start('save: Enter saves once')
    boot(c, ctx.url)
    load(c, ctx.cell, mesh=False)
    folder = f'check-app-{int(time.time())}'
    js(c, """(() => { window.__puts = 0; const real = window.fetch;
        window.fetch = async (url, init) => {
          if (init && init.method === 'PUT' && ['/api/saves/', '/api/store/file'].some((p) => String(url).includes(p))) {
            window.__puts += 1; await new Promise((resolve) => setTimeout(resolve, 500));
          }
          return real(url, init); }; })()""")
    js(c, "document.getElementById('save-store').click()")
    if not c.wait_for("document.getElementById('save-dialog').open", 10):
        r.check('the Save dialog opens', False)
        return
    try:
        # New folder with its box empty once did nothing at all (2.154.0): it says where the
        # name goes and puts the cursor there.
        js(c, """(() => { document.getElementById('save-new-folder').value = '';
            document.getElementById('save-create-folder').click(); })()""")
        asked = c.wait_for("!document.getElementById('save-error').hidden", 5)
        said = js(c, "document.getElementById('save-error').textContent")
        r.check('New folder with no name says where to type one', asked and 'name' in (said or ''), said)
        r.check('and puts the cursor in that box',
                js(c, "document.activeElement === document.getElementById('save-new-folder')"))
        js(c, """(() => { document.getElementById('save-new-folder').value = %s;
            document.getElementById('save-create-folder').click(); })()""" % json.dumps(folder))
        # A new folder is opened (2.98.0): the window shows what is inside it.
        c.wait_for("document.getElementById('save-dialog').dataset.path === %s" % json.dumps(folder), 10)
        r.check('a folder made with a name is opened, the message gone',
                js(c, "document.getElementById('save-error').hidden") is True)
        time.sleep(0.5)
        js(c, "document.getElementById('save-name').value = 'one'")
        # A press, its key repeat, and another press while the first is still being written.
        js(c, """(() => { const box = document.getElementById('save-name');
            for (const repeat of [false, true, false]) {
              box.dispatchEvent(new KeyboardEvent('keydown',
                { key: 'Enter', bubbles: true, cancelable: true, repeat }));
            } })()""")
        closed = c.wait_for("!document.getElementById('save-dialog').open", 15)
        r.check('the dialog closes when the document is written', closed)
        puts = js(c, 'window.__puts')
        r.check('and the document was written once', puts == 1, f'{puts} writes')
        error = js(c, "document.getElementById('save-error').hidden")
        r.check('with no error left in the dialog', error is True)
        # The same through two clicks on the button.
        js(c, "document.getElementById('save-store').click()")
        c.wait_for("document.getElementById('save-dialog').open", 10)
        time.sleep(0.8)
        js(c, "document.getElementById('save-name').value = 'two'; window.__puts = 0")
        js(c, "const b = document.getElementById('save-confirm'); b.click(); b.click(); b.click();")
        c.wait_for("!document.getElementById('save-dialog').open", 15)
        puts = js(c, 'window.__puts')
        r.check('three clicks on Save in a row write it once', puts == 1, f'{puts} writes')
    finally:
        base = ctx.url.rstrip('/') + '/api/saves/' + folder
        for name in ('one', 'two'):
            _delete(f'{base}/{name}')
        _delete(base)


def workspace(c: Chrome, r: Report, ctx):
    r.start('workspace: Open brings back a chosen technique, Flatten IPL and the damaged marks, from the tab\'s surfaces')
    boot(c, ctx.url)
    home = load(c, ctx.cell)        # discs only, in a volume with IPL boundary markers
    traced = load(c, ctx.traced, source=ctx.traced_source)
    rec = f'{STATE}.neurons.get({json.dumps(traced)})'
    seeded = js(c, f'{rec}.render.method')
    r.check('a cell with traced outlines starts as Hybrid or Closed curve', seeded in ('hybrid', 'closedcurve'),
            seeded)
    # Voxel remesh chosen for both, as the technique picker and Apply to all would.
    js(c, """(() => { const s = document.getElementById('rp-technique'); s.value = 'voxel2';
        s.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('apply-all').click(); })()""")
    chosen = c.wait_for(f"{rec}.render.method === 'cylinder' && {rec}.render.pathway === 'voxel2'", 30)
    c.wait_for("document.getElementById('status').textContent.startsWith('Rebuilt')", 240)
    c.settle(2)
    r.check('Voxel remesh is chosen for it', bool(chosen))

    def box(name: str, on: bool) -> None:
        js(c, """(() => { const b = document.getElementById(%s); b.checked = %s;
            b.dispatchEvent(new Event('change', { bubbles: true })); })()"""
           % (json.dumps(name), 'true' if on else 'false'))
        c.wait_for("!/Flattening|Unflattening|meshing/.test(document.getElementById('status').textContent)", 240)
        c.settle(2)

    box('ctx-flatten', True)
    box('ctx-damaged', True)
    folder = f'check-app-ws-{int(time.time())}'
    try:
        js(c, "document.getElementById('save-store').click()")
        c.wait_for("document.getElementById('save-dialog').open", 10)
        js(c, """(() => { document.getElementById('save-new-folder').value = %s;
            document.getElementById('save-create-folder').click(); })()""" % json.dumps(folder))
        # A new folder is opened (2.98.0): the window shows what is inside it.
        c.wait_for("document.getElementById('save-dialog').dataset.path === %s" % json.dumps(folder), 10)
        time.sleep(0.5)
        js(c, "document.getElementById('save-name').value = 'ws'; document.getElementById('save-confirm').click()")
        c.wait_for("!document.getElementById('save-dialog').open", 15)
        doc = js(c, "fetch('/api/saves/%s/ws').then((r) => r.json())" % folder, wait=True)
        r.check('the document is workspace version 2', doc.get('version') == 2, doc.get('version'))
        r.check('it keeps Flatten IPL, the damaged marks and how IPL depth was measured',
                doc.get('page', {}).get('flatten_ipl') is True and doc['page'].get('damaged_sections') is True
                and isinstance(doc['page'].get('ipl_method'), str), doc.get('page'))
        marks = {n['id']: n.get('traced') for n in doc.get('neurons', [])}
        r.check('and says which cells had traced outlines', marks == {ctx.cell: False, ctx.traced: True}, marks)
        # As a page load has them, then Open (Import… takes the same path), counting the surfaces asked for.
        box('ctx-flatten', False)
        box('ctx-damaged', False)
        js(c, """(() => { window.__meshAsks = 0; const real = window.fetch;
            window.fetch = (url, init) => { if (String(url).includes('/mesh-job')) window.__meshAsks += 1;
              return real(url, init); }; })()""")
        js(c, """(() => { const input = document.getElementById('import-file'); const dt = new DataTransfer();
            dt.items.add(new File([%s], 'ws.json', { type: 'application/json' }));
            input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()"""
           % json.dumps(json.dumps(doc)))
        opened = c.wait_for("document.getElementById('status').textContent.startsWith('Opened ws.json')"
                            f" && {STATE}.neurons.size === 2"
                            f" && window.sbfsem.renderer.meshes.has({json.dumps(home)})"
                            f" && window.sbfsem.renderer.meshes.has({json.dumps(traced)})", 240)
        c.settle(2)
        r.check('the workspace opens', bool(opened), js(c, "document.getElementById('status').textContent"))
        got = js(c, f'[{rec}.render.method, {rec}.render.pathway]')
        r.check('the cell with traced outlines is still Voxel remesh (it came back as Hybrid before 2.77.0)',
                got == ['cylinder', 'voxel2'], got)
        r.check('Flatten IPL is on again', js(c, "document.getElementById('ctx-flatten').checked") is True)
        r.check('and so are the damaged marks', js(c, 'window.sbfsem.damaged().on') is True
                and js(c, "document.getElementById('ctx-damaged').checked") is True)
        asks = js(c, 'window.__meshAsks')
        r.check('both surfaces come from the tab (none asked for: Open kept them, 2.77.0)', asks == 0,
                f'{asks} asked')
    finally:
        base = ctx.url.rstrip('/') + '/api/saves/' + folder
        _delete(f'{base}/ws')
        _delete(base)


def _delete(url: str) -> None:
    # Tidying up: the check has said what it found.
    with suppress(Exception):
        urllib.request.urlopen(urllib.request.Request(url, method='DELETE'), timeout=10).read()


# -- analysis ---------------------------------------------------------------------------------

def analysis(c: Chrome, r: Report, ctx):
    r.start('analysis: right-click Analysis acts on the cell clicked')
    boot(c, ctx.url)
    js(c, '__hold()')
    home = load(c, ctx.cell, mesh=False)
    other = load(c, ctx.other, source=ctx.other_source, mesh=False)
    r.check('cells of two volumes are listed', js(c, f'{STATE}.neurons.size') == 2)

    def view() -> str:
        return js(c, "document.querySelector('.tab.active').dataset.view")

    def go(tab: str):
        js(c, "document.querySelector('.tab[data-view=\"%s\"]').click()" % tab)
        c.settle(2)

    go('connectivity')
    js(c, """(() => { const s = document.getElementById('cx-source'); s.value = %s;
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(ctx.source))
    go('render')
    found = menu_item(c, other, 'Connectivity (Graffinity)')
    r.check('the menu has Analysis > Connectivity', found)
    c.settle(2)
    r.check('the Connectivity tab opens', view() == 'connectivity', view())
    got = js(c, "document.getElementById('cx-source').value")
    r.check('on the volume of the cell clicked, not the one it showed', got == ctx.other_source, got)
    note = js(c, "document.getElementById('cx-anchor-note').textContent")
    r.check('and its anchor note names that cell', f'c{ctx.other}' in note, note)
    go('render')
    menu_item(c, home, 'Connectivity (Graffinity)')
    c.settle(2)
    got = js(c, "document.getElementById('cx-source').value")
    r.check('a right-click on a cell of the first volume goes back to it', got == ctx.source, got)
    js(c, '__release()')


def analysesindex(c: Chrome, r: Report, ctx):
    r.start('analysesindex: the Analyses tab\'s Cell box, index and two groups of cards (2.108.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    home = load(c, ctx.cell, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("document.querySelectorAll('#analyses-index button').length > 0", 60)
    c.settle(2)
    buttons = "[...document.querySelectorAll('#analyses-index button')]"
    off = js(c, f"{buttons}.filter((b) => b.disabled).map((b) => b.dataset.card)")
    r.check('with one cell, the index offers every analysis but Loaded cells and Compare groups',
            off == ['an-loaded', 'an-compare'], off)
    cards = js(c, "[...document.querySelectorAll('#analysis-cards > .card[data-card]')].map((n) => n.dataset.card)")
    entries = js(c, f"{buttons}.filter((b) => !b.disabled).map((b) => b.dataset.card)")
    r.check('every card is on the tab at once, one per button', sorted(cards) == sorted(entries), [cards, entries])
    groups = js(c, "[...document.querySelectorAll('#analysis-cards > .cards-group h2')].map((h) => h.textContent)")
    r.check('two group headings, the first naming the cell with its volume',
            len(groups) == 2 and groups[0].startswith(f'This cell: c{ctx.cell} (') and groups[1] == 'Loaded cells: 1',
            groups)

    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    other = load(c, ctx.other, source=ctx.other_source, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("document.querySelectorAll('#analyses-cell option').length === 2", 60)
    c.settle(2)
    options = js(c, "[...document.querySelectorAll('#analyses-cell option')].map((o) => [o.value, o.textContent])")
    r.check('the Cell box offers both cells, each with its volume',
            [o[0] for o in options] == [home, other] and all(' · ' in o[1] for o in options), options)
    note = js(c, "document.querySelector('#analysis-cards > .cards-group[data-group=\"loaded\"] h2 [data-help]')?.dataset.help || ''")
    r.check('with cells of two volumes, the loaded group says which cards take which', 'from every volume' in note, note)

    # The last card, folded below the first screen: its button opens it and brings it into view.
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-types\"]').click()")
    flagged = js(c, "document.querySelector('#analysis-cards > .card[data-card=\"an-types\"]').classList.contains('arrived')")
    # Pressed while the cards above are still filling: it must stay in view as they grow.
    c.wait_for("!document.querySelector('#analysis-cards .card.queued')", 120)
    c.settle(3)
    seen = js(c, """(() => { const n = document.querySelector('#analysis-cards > .card[data-card="an-types"]');
        const s = document.getElementById('analysis-cards'); const box = s.getBoundingClientRect();
        const r = n.getBoundingClientRect();
        return { open: n.classList.contains('open'), top: Math.round(r.top - box.top),
                 bottom: Math.round(r.bottom - box.top), height: Math.round(box.height),
                 atEnd: s.scrollTop + s.clientHeight >= s.scrollHeight - 2 }; })()""")
    r.check('Connectivity by type\'s button opens the card, outlines it, and brings it to the top of the tab '
            '(or as far as the scroll goes) once the cards above have filled',
            flagged and seen['open'] and seen['top'] >= -2
            and (seen['top'] < 40 or (seen['atEnd'] and seen['top'] < seen['height'])), [flagged, seen])

    # Compare groups is a drawer of Loaded cells: its button opens both.
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-compare\"]').click()")
    opened = c.wait_for("""(() => { const n = document.querySelector('#analysis-cards > .card[data-card="an-loaded"]');
        return n.classList.contains('open') && !!n.querySelector('details.compare-groups')?.open; })()""", 90)
    r.check('Compare groups\' button opens Loaded cells and its drawer', opened)

    # The other cell from the Cell box: the focus moves, in the list too, and the cards follow.
    focused = js(c, f'{STATE}.selected')
    r.check('the Cell box shows the focused cell', js(c, "document.getElementById('analyses-cell').value") == focused,
            focused)
    target, target_id = (home, ctx.cell) if focused == other else (other, ctx.other)
    js(c, """(() => { const s = document.getElementById('analyses-cell'); s.value = %s;
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(target))
    moved = c.wait_for(f"{STATE}.selected === {json.dumps(target)} && document.querySelector("
                       "'#analysis-cards > .cards-group h2')?.textContent.startsWith('This cell: c%d (')" % target_id, 60)
    r.check('choosing the other cell in the Cell box focuses it and the cards describe it', moved,
            js(c, f"[{STATE}.selected, document.querySelector('#analysis-cards > .cards-group h2')?.textContent]"))
    r.check('and the Cell box shows it', js(c, "document.getElementById('analyses-cell').value") == target)
    js(c, '__release()')


def coupling(c: Chrome, r: Report, ctx):
    r.start('coupling: Gap-junction coupling on the Analyses tab and path strength on Connectivity (2.112.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    first, second = ctx.coupled
    load(c, first, source=ctx.coupled_source, mesh=False)
    load(c, second, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("!!document.querySelector('#analyses-index button[data-card=\"an-coupling\"]')", 60)
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-coupling\"]').click()")
    card = "document.querySelector('#analysis-cards > .card[data-card=\"an-coupling\"]')"
    filled = c.wait_for(f"!{card}.classList.contains('queued') && {card}.querySelectorAll('table').length >= 1"
                        f" && !{card}.textContent.includes('Asking Viking')", 240)
    got = js(c, f"""(() => {{ const n = {card};
        const rows = [...n.querySelector('table tbody').rows].map((tr) => [...tr.cells].map((td) => td.textContent));
        const pairs = [...n.querySelectorAll('h4')].find((h) => h.textContent === 'Coupled pairs')
            ?.nextElementSibling?.querySelector('table');
        const pairRows = pairs ? [...pairs.tBodies[0].rows].map((tr) => [...tr.cells].map((td) => td.textContent)) : [];
        return {{ open: n.classList.contains('open'), summary: n.querySelector('p.muted')?.textContent || '',
                  rows, pairRows, links: [...n.querySelectorAll('.actions a')].map((a) => a.textContent),
                  clusters: n.querySelectorAll('.coupling-clusters li').length }}; }})()""")
    r.check('the index opens Gap-junction coupling and it fills: a row per loaded cell',
            filled and got['open'] and sorted(int(x[0][1:]) for x in got['rows']) == sorted(ctx.coupled),
            {k: got[k] for k in ('open', 'summary', 'rows')})
    between = [x for x in got['pairRows'] if {x[0].split()[0], x[2].split()[0]} == {f'c{first}', f'c{second}'}]
    r.check(f'c{first} and c{second} are one coupled pair, both loaded, of one group, with gap junctions',
            len(between) == 1 and 'loaded' in between[0][2] and int(between[0][5]) > 0
            and between[0][1] == between[0][4], between)
    r.check('the summary counts the pairs and clusters, and the clusters are listed',
            'coupled pair' in got['summary'] and 'coupled cluster' in got['summary'] and got['clusters'] >= 1,
            got['summary'])
    r.check('its files: four tables as .csv, the workbook and the Pajek graph',
            got['links'] == ['Cells .csv', 'Pairs .csv', 'Groups .csv', 'Clusters .csv', 'All .xlsx', 'Pajek .net'],
            got['links'])
    # Pairs .csv is written in the page from the rows it was sent: the volume first, the library's columns.
    js(c, "window.__blobs = []; URL.createObjectURL = (b) => { window.__blobs.push(b); return 'blob:check'; }")
    js(c, f"[...{card}.querySelectorAll('.actions a')].find((a) => a.textContent === 'Pairs .csv').click()")
    text = js(c, "window.__blobs.at(-1)?.text()", wait=True) or ''
    r.check('Pairs .csv starts with the volume and the pair\'s columns',
            text.startswith('Volume,CellA,LabelA,GroupA,LoadedA,CellB') and f'\nRC1,{min(first, second)},' in text,
            text[:200])

    # Draw in Network: the Network tab with the gap junctions only.
    js(c, f"[...{card}.querySelectorAll('button')].find((b) => b.textContent === 'Draw in Network').click()")
    drawn = c.wait_for("document.getElementById('view-network').classList.contains('active') && "
                       "document.querySelectorAll('#net-legend .net-type').length > 1", 120)
    legend = js(c, """[...document.querySelectorAll('#net-legend .net-type')].map((l) =>
        [l.querySelector('span:not(.swatch):not(.muted)').textContent, l.querySelector('input').checked])""")
    ticked = [t for t, on in legend if on]
    r.check('Draw in Network shows the Network tab with every link type but the gap junctions left out',
            drawn and ticked == ['GapJunction'] and len(legend) > 1, legend)
    # Put the legend back as a person would find it.
    js(c, """[...document.querySelectorAll('#net-legend .net-type input')].forEach((b) => {
        if (!b.checked) { b.checked = true; b.dispatchEvent(new Event('change', { bubbles: true })); } })""")

    # B5: a one-hop query from the loaded cells, with each hop's input share and the path strength.
    js(c, "document.querySelector('.tab[data-view=\"connectivity\"]').click()")
    c.settle(2)
    js(c, """(() => { const s = document.getElementById('cx-source'); s.value = %s;
        s.dispatchEvent(new Event('change', { bubbles: true }));
        const h = document.getElementById('cx-hops'); h.value = '1'; h.dispatchEvent(new Event('change', { bubbles: true }));
        const m = document.getElementById('cx-anchor-mode'); m.value = 'loaded';
        m.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('cx-shares').checked = true; })()""" % json.dumps(ctx.coupled_source))
    js(c, "document.getElementById('cx-run').click()")
    ran = c.wait_for("document.querySelectorAll('#cx-matrix td.cx-cell').length > 0", 180)
    status = js(c, "document.getElementById('cx-status').textContent")
    r.check('the query answers, every end\'s input fetched', ran and 'not fetched' not in status, status)
    js(c, "document.querySelector('[data-drawer=\"cx-paths\"]:not(.open) .drawer-head')?.click()")
    c.settle(2)
    head = js(c, "[...document.querySelectorAll('#cx-paths table.cx-pathlist > thead > tr > th')].map((t) => t.textContent)")
    shares = js(c, "[...document.querySelectorAll('#cx-paths .cx-shares')].map((t) => t.textContent)")
    r.check('the path list has Strength and Input share, the shares in percents',
            head[-2:] == ['Strength', 'Input share'] and shares and any('%' in t for t in shares), [head, shares[:5]])
    js(c, """(() => { const s = document.getElementById('cx-metric'); s.value = 'strength';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    title = js(c, "document.querySelector('#cx-matrix td.cx-cell[title]')?.title || ''")
    r.check('the matrix shows Path strength, and a cell\'s hover gives it', 'strength' in title, title)
    js(c, "document.getElementById('cx-paths-csv').click()")
    text = js(c, "window.__blobs.at(-1)?.text()", wait=True) or ''
    r.check('Paths .csv has each hop\'s target input and share, and the strength last',
            text.split('\n')[0].endswith('Structures1,TargetInput1,InputShare1,Node1,Label1,Strength'), text[:160])
    js(c, """(() => { const s = document.getElementById('cx-metric'); s.value = 'paths';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    js(c, '__release()')



def groupsummary(c: Chrome, r: Report, ctx):
    r.start('groupsummary: per-type summaries in Loaded cells and a volume\'s retina position (2.117.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    js(c, "localStorage.removeItem('sbfsem:compare-groups'); localStorage.removeItem('sbfsem:cell-groups')")
    first, *rest = ctx.motif_cells
    load(c, first, source=ctx.motif_source, mesh=False)
    for cell in rest:
        load(c, cell, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("!!document.querySelector('#analyses-index button[data-card=\"an-loaded\"]')", 60)
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-loaded\"]').click()")
    card = "document.querySelector('#analysis-cards > .card[data-card=\"an-loaded\"]')"
    drawer = f"{card}?.querySelector('details.compare-groups')"
    made = c.wait_for(f"!!{drawer}?.querySelector('.card-tools select')", 240)
    js(c, f"""(() => {{ const d = {drawer}; d.open = true; const s = d.querySelector('.card-tools select');
        s.value = 'class'; s.dispatchEvent(new Event('change')); }})()""")
    grouped = c.wait_for(f"/AC \\(\\d+\\):/.test({drawer}?.textContent || '')", 60)
    text = js(c, f"[...{drawer}.querySelectorAll('p.muted')].map((p) => p.textContent).find((t) => /\\(\\d+\\):/.test(t)) || ''")
    r.check('Group by class reads each cell\'s class from its label: the AII cells are AC, each with its volume',
            made and grouped and f'c{first} ({ctx.motif_source})' in text and 'AC (' in text, text)
    js(c, f"""(() => {{ const s = [...{card}.querySelectorAll('label.field')].find((l) => l.textContent.startsWith('Rows'))
        .querySelector('select'); s.value = 'groups'; s.dispatchEvent(new Event('change')); }})()""")
    shown = c.wait_for(f"{card}.querySelectorAll('.loaded-groups tbody tr').length >= 1", 30)
    rows = js(c, f"""[...{card}.querySelectorAll('.loaded-groups tbody tr')].map((tr) => [...tr.cells].slice(0, 4)
        .map((td) => [td.textContent, td.title]))""")
    ac = next((row for row in rows if row[0][0] == 'AC'), None)
    r.check('Rows: each group draws a row per class, each number mean ± SD with n and the CV on hover',
            shown and ac is not None and '±' in ac[3][0] and ac[3][1].startswith(f'n = {ac[1][0]} of {ac[1][0]} cells')
            and js(c, f"{card}.querySelector('.report-scroll:not(.loaded-groups)').hidden") is True, rows)
    js(c, "window.__blobs = []; URL.createObjectURL = (b) => { window.__blobs.push(b); return 'blob:check'; }")
    js(c, f"[...{drawer}.querySelectorAll('.actions a')].find((a) => a.textContent === 'By group .csv').click()")
    csv = js(c, "new Promise((ok) => setTimeout(ok, 3000)).then(() => window.__blobs.at(-1)?.text())", wait=True) or ''
    line = next((x for x in csv.splitlines() if x.startswith('AC,')), '')
    r.check('By group .csv is the same groups, from the server', csv.startswith('Group,Cells,Volumes,')
            and line.split(',')[1] == ac[1][0] if ac else False, csv.splitlines()[:3])
    js(c, f"""[...{drawer}.querySelectorAll('label.chip')].find((l) => l.textContent.includes('Composition shares'))
        .querySelector('input').click()""")
    shares = c.wait_for(f"[...{drawer}.querySelectorAll('.compare-measure-line')].some((l) => /Inputs from/.test(l.textContent))", 240)
    r.check('Composition shares adds each class\'s share of inputs and outputs as measures', shares,
            js(c, f"[...{drawer}.querySelectorAll('.compare-measure-line')].map((l) => l.textContent.slice(0, 160))"))
    local = urllib.parse.urlparse(ctx.url).hostname in ('127.0.0.1', 'localhost', '::1')
    if not local:
        r.check('the retina position is set only on a server on this machine', True, ctx.url)
        return
    src = ctx.motif_source
    try:
        js(c, "document.querySelector('.tab[data-view=\"settings\"]').click()")
        c.wait_for(f"!!document.querySelector('.settings-volume-table tr[data-volume={json.dumps(src)}]')", 60)
        # The button shows once the volume settings have come, and only to someone who may change them.
        c.wait_for("""[...document.querySelectorAll('.settings-volumes button')]
            .some((e) => e.textContent === 'Change defaults' && !e.hidden)""", 60)
        js(c, """(() => { const b = [...document.querySelectorAll('.settings-volumes button')]
            .find((e) => e.textContent === 'Change defaults'); b?.click(); })()""")
        box = f"document.querySelector('.settings-volume-table tr[data-volume={json.dumps(src)}] .settings-retina')"
        ready = c.wait_for(f"!!{box}", 15)
        if not ready:
            r.check('Change defaults makes the Retina column an editor', False,
                    js(c, "document.querySelector('.settings-volumes')?.textContent.slice(0, 300)"))
            return
        js(c, f"""(() => {{ const b = {box}; b.querySelector('[data-retina=eccentricity]').value = '31';
            b.querySelector('button[data-setting=retina]').click(); }})()""")
        refused = js(c, f"{box}.querySelector('span.error:not([hidden])')?.textContent || ''")
        r.check('the editor refuses an eccentricity out of range before asking the server', ready and '0 to 30' in refused,
                refused)
        js(c, f"""(() => {{ const b = {box}; b.querySelector('[data-retina=eccentricity]').value = '1.25';
            b.querySelector('[data-retina=quadrant]').value = 'inferior';
            b.querySelector('[data-retina=source]').value = 'check_app';
            b.querySelector('button[data-setting=retina]').click(); }})()""")
        saved = c.wait_for("[...document.querySelectorAll('.settings-volumes p, .settings-volumes span')]"
                           ".some((e) => /Retina position 1.25 mm eccentricity, inferior/.test(e.textContent))", 15)
        swc = js(c, f"fetch('/api/neurons/{src}/{first}/export/swc').then((x) => x.text())", wait=True) or ''
        r.check('Save keeps it for everyone, and the cell\'s SWC names it', saved
                and '# RETINA 1.25 mm eccentricity, inferior (from: check_app)' in swc, swc.splitlines()[:5])
    finally:
        js(c, """fetch('/api/volumes/' + %s + '/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ changes: { retina: null } }) }).then((x) => x.status)""" % json.dumps(src), wait=True)


def motifs(c: Chrome, r: Report, ctx):
    r.start('motifs: the Motifs card on the Analyses tab (2.115.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    js(c, "localStorage.removeItem('sbfsem:motifs')")
    first, *rest = ctx.motif_cells
    load(c, first, source=ctx.motif_source, mesh=False)
    for cell in rest:
        load(c, cell, mesh=False)
    # Count what the card asks of the server: Viking once, then the tables from the page's rows.
    js(c, """window.__asked = []; const f = window.fetch; window.fetch = (u, o) => {
        if (String(u).includes('/connectivity/motifs')) window.__asked.push(String(u)); return f(u, o); }""")
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("!!document.querySelector('#analyses-index button[data-card=\"an-motifs\"]')", 60)
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-motifs\"]').click()")
    card = "document.querySelector('#analysis-cards > .card[data-card=\"an-motifs\"]')"
    state = f"""(() => {{ const n = {card};
        const table = (title) => [...n.querySelectorAll('h4')].find((h) => h.textContent === title)
            ?.nextElementSibling?.querySelector('table');
        const rows = (t) => t ? [...t.tBodies[0].rows].map((tr) => [...tr.cells].map((td) => td.textContent)) : [];
        const motifs = table('Motifs among the loaded cells');
        return {{ open: n.classList.contains('open'), summary: n.querySelector('.card-tools + p')?.textContent || '',
                  readiness: n.querySelector('[data-readiness]')?.dataset.readiness || '',
                  why: n.querySelector('[data-readiness]')?.textContent || '',
                  anyway: [...n.querySelectorAll('button')].some((b) => b.textContent === 'Compare anyway'),
                  motifs: rows(motifs), pictures: motifs ? motifs.querySelectorAll('svg.motif-pic').length : 0,
                  cells: rows(table('Loaded cells')),
                  links: [...n.querySelectorAll('.actions a')].map((a) => a.textContent),
                  asked: window.__asked.slice() }}; }})()"""
    filled = c.wait_for(f"!{card}.classList.contains('queued') && !!{card}.querySelector('[data-readiness]')", 240)
    got = js(c, state)
    r.check('the index opens Motifs and it fills: a row per loaded cell, a picture per motif',
            filled and got['open'] and sorted(int(x[0][1:]) for x in got['cells']) == sorted(ctx.motif_cells)
            and got['motifs'] and got['pictures'] == len(got['motifs']),
            {k: got[k] for k in ('open', 'summary', 'cells', 'pictures')})
    r.check('the first three rows are the pairs: connections, reciprocal and one-way',
            [x[2] for x in got['motifs'][:3]] == ['Connections', 'Reciprocal pairs', 'One-way pairs'], got['motifs'][:3])
    r.check(f'c{first} has too few synapses linked: the comparison is held, with why and Compare anyway',
            got['readiness'] == 'held' and f'c{first} has' in got['why'] and got['anyway']
            and all(x[4] == '—' for x in got['motifs']), [got['readiness'], got['why']])
    js(c, f"[...{card}.querySelectorAll('button')].find((b) => b.textContent === 'Compare anyway').click()")
    forced = c.wait_for(f"{card}.querySelector('[data-readiness]')?.dataset.readiness === 'forced'", 60)
    got = js(c, state)
    r.check('Compare anyway draws the random networks, says the set is not ready, and fills Random',
            forced and 'not reconstructed enough' in got['why'] and '±' in got['motifs'][0][4],
            [got['why'], got['motifs'][:2]])
    js(c, f"""(() => {{ const i = [...{card}.querySelectorAll('.card-tools input')][0]; i.value = '2';
        i.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()""")
    two = c.wait_for(f"{card}.querySelector('.card-tools + p')?.textContent.includes('of 2 synapses or more')", 60)
    got = js(c, state)
    r.check('Synapses ≥ 2 counts again from the rows the page holds: Viking asked once',
            two and sum(u.endswith('/connectivity/motifs') for u in got['asked']) == 1
            and sum(u.endswith('/motifs/tables') for u in got['asked']) == 2
            and js(c, "JSON.parse(localStorage.getItem('sbfsem:motifs')).threshold") == 2,
            [got['summary'], got['asked']])
    r.check('its files: five tables as .csv and the workbook',
            got['links'] == ['Motifs .csv', 'Cells .csv', 'Feed-forward .csv', 'Reciprocal .csv',
                             'Output partners .csv', 'All .xlsx'], got['links'])
    js(c, "window.__blobs = []; URL.createObjectURL = (b) => { window.__blobs.push(b); return 'blob:check'; }")
    js(c, f"[...{card}.querySelectorAll('.actions a')].find((a) => a.textContent === 'Motifs .csv').click()")
    text = js(c, "window.__blobs.at(-1)?.text()", wait=True) or ''
    r.check('Motifs .csv starts with the volume and the motif\'s columns, the census rows after the pairs',
            text.startswith('Volume,Motif,Name,Pattern,Observed,NullMean') and '\nRC1,030T,' in text, text[:200])
    js(c, "localStorage.removeItem('sbfsem:motifs')")
    js(c, '__release()')

def mosaic(c: Chrome, r: Report, ctx):
    r.start('mosaic: the Mosaic card on the Analyses tab (2.128.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    js(c, "localStorage.removeItem('sbfsem:mosaic')")
    first, *rest = ctx.motif_cells
    load(c, first, source=ctx.motif_source, mesh=False)
    for cell in rest:
        load(c, cell, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("!!document.querySelector('#analyses-index button[data-card=\"an-mosaic\"]')", 60)
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-mosaic\"]').click()")
    card = "document.querySelector('#analysis-cards > .card[data-card=\"an-mosaic\"]')"
    status = f"({card}?.querySelector('.mosaic-tools + p')?.textContent || '')"
    run = f"[...{card}.querySelectorAll('.mosaic-tools button')].pop()"
    # The loaded cells (three) run at once: a mosaic, or which of them have no soma here.
    ran = c.wait_for(f"!!{card}?.querySelector('.mosaic-summary') || /at least three cells with a soma/.test({status})", 300)
    r.check('the loaded cells run at once: their mosaic, or which of them have no soma in the volume',
            ran, js(c, status))
    # A label search: the focused cell's own label, exactly, waits for Run.
    js(c, f"""(() => {{ const s = {card}.querySelector('.mosaic-tools select'); s.value = 'label';
        s.dispatchEvent(new Event('change')); }})()""")
    label = js(c, f"{card}.querySelector('.mosaic-tools input[type=text]').value")
    exact = js(c, f"{card}.querySelector('.mosaic-tools input[type=checkbox]').checked")
    r.check('A label search starts from the focused cell\'s label, exactly, and waits for Run',
            bool(label) and exact is True and 'Run finds every cell' in js(c, status), [label, exact, js(c, status)])
    js(c, f"{run}.click()")
    moving = c.wait_for(f"/Loading cells|Random patterns|Measuring|Waiting/.test({status})", 30)
    js(c, f"{run}.click()")
    stopped = c.wait_for(f"{status} === 'Stopped.' && {run}.textContent === 'Run'", 10)
    r.check('Stop stops the run and says so', moving and stopped, js(c, status))
    js(c, f"{run}.click()")
    done = c.wait_for(f"!!{card}.querySelector('.mosaic-summary')", 900)
    got = js(c, f"""(() => {{ const rows = Object.fromEntries([...{card}.querySelectorAll('.mosaic-summary tr')]
        .map((tr) => [tr.cells[0].textContent, tr.cells[1].textContent]));
        return {{ rows, status: {status}, images: {card}.querySelectorAll('.distance-figures img').length,
          cells: {card}.querySelectorAll('.mosaic-results .report-scroll tbody tr').length,
          notes: [...{card}.querySelectorAll('.mosaic-results > p.muted')].map((p) => p.textContent.slice(0, 120)) }}; }})()""")
    rows = got['rows'] if done and got else {}
    density = float(rows.get('Density', '0 per').split()[0]) if rows else 0.0
    nnri = float(rows.get('Regularity index (nearest neighbor)', '0')) if rows else 0.0
    r.check(f'"{label}" in {ctx.motif_source}: a regular mosaic of hundreds of cells per mm², each cell in the table',
            done and 300 < density < 3000 and nnri > 3 and got['images'] == 2
            and got['cells'] == int(rows.get('Cells', '-1')), got)
    r.check('the cells left out are named, with why', any('left out' in n for n in got['notes']) if got else False,
            got['notes'] if got else None)
    js(c, "window.__blobs = []; URL.createObjectURL = (b) => { window.__blobs.push(b); return 'blob:check'; }")
    js(c, f"[...{card}.querySelectorAll('.actions a')].find((a) => a.textContent === 'Cells .csv').click()")
    csv = js(c, "new Promise((ok) => setTimeout(ok, 3000)).then(() => window.__blobs.at(-1)?.text())", wait=True) or ''
    r.check('Cells .csv comes from the finished job: a row per cell, those left out last',
            csv.startswith('Volume,CellID,Label,SomaX_um,SomaY_um') and f'\n{ctx.motif_source},' in csv, csv[:160])
    # Corners that are not x and y are refused before asking the server.
    js(c, f"""(() => {{ const s = {card}.querySelectorAll('.mosaic-tools select')[1]; s.value = 'polygon';
        s.dispatchEvent(new Event('change')); const t = {card}.querySelector('.mosaic-tools textarea');
        t.value = '0, 0\\n10, x\\n10, 10'; t.dispatchEvent(new Event('change')); }})()""")
    js(c, f"{run}.click()")
    refused = c.wait_for(f"/Corner 2/.test({status}) && {card}.querySelector('.mosaic-tools + p').classList.contains('error')", 10)
    r.check('a window\'s corners that are not x and y are refused before asking the server', refused, js(c, status))
    js(c, "localStorage.removeItem('sbfsem:mosaic')")
    js(c, '__release()')



def completeness(c: Chrome, r: Report, ctx):
    r.start('completeness: the Completeness and Synapse check cards, NEURON and the data snapshot (2.136.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    js(c, "localStorage.removeItem('sbfsem:synapse-check')")
    # Two cells, for the snapshot of every loaded cell; the cards are read for the one the tab describes.
    first, second, *_ = ctx.motif_cells
    load(c, first, source=ctx.motif_source, mesh=False)
    load(c, second, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    for name in ('an-completeness', 'an-synapsecheck'):
        c.wait_for(f"!!document.querySelector('#analyses-index button[data-card=\"{name}\"]')", 60)
    card = "document.querySelector('#analysis-cards > .card[data-card=\"an-completeness\"]')"
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-completeness\"]').click()")
    done = c.wait_for(f"!!{card}?.querySelector('table')", 120)
    # The cell the tab describes, from the card's title ("Completeness — c476 …").
    first = int(js(c, f"{card}.querySelector('h3').textContent.match(/c(\\d+)/)[1]"))
    got = js(c, f"""(() => {{ const k = {card}; const tables = [...k.querySelectorAll('table')];
        return {{ text: k.querySelector('p').textContent, tables: tables.map((t) => [...t.querySelectorAll('tr')]
          .map((tr) => [...tr.cells].map((d) => d.textContent))), open: k.querySelectorAll('.completeness-open button').length,
          links: [...k.querySelectorAll('.actions a')].map((a) => a.textContent) }}; }})()""")
    tips = got['tables'][0] if done and got else []
    all_tips = int(tips[-1][1]) if tips else 0
    r.check(f'c{first}: its tips by kind, the three adding up to All, and its open tips listed to select',
            done and all_tips > 0 and sum(int(row[1]) for row in tips[1:4]) == all_tips
            and got['open'] == int(tips[3][1]) and 'tips:' in got['text'], got and {**got, 'tables': got['tables'][:1]})
    att = got['tables'][1] if done and len(got['tables']) > 1 else []
    r.check('the attachment table: synapses with a partner with its soma, without, unlinked, All last',
            bool(att) and att[0][:5] == ['Synapses', 'n', 'Partner with soma', 'Partner without', 'Unlinked']
            and att[-1][0] == 'All' and got['links'] == ['Tips .csv', 'Synapses .csv', 'All .xlsx'], att)
    R = 'window.sbfsem.renderer'
    tip = js(c, f"(() => {{ const b = {card}.querySelector('.completeness-open button'); b.click(); return +b.textContent; }})()")
    picked = c.wait_for(f"{R}.selection?.locationId === {tip}", 20)
    r.check('an open tip\'s ID selects that annotation in the 3D view', picked, [tip, js(c, f'{R}.selection?.locationId')])
    js(c, "window.__blobs = []; URL.createObjectURL = (b) => { window.__blobs.push(b); return 'blob:check'; }")
    js(c, f"[...{card}.querySelectorAll('.actions a')].find((a) => a.textContent === 'Tips .csv').click()")
    c.wait_for("window.__blobs.length > 0", 60)
    csv = js(c, "window.__blobs.at(-1)?.text()", wait=True) or ''
    r.check('Tips .csv: a row per tip, each with its volume', csv.startswith('Volume,CellID,LocationID')
            and csv.count(f'\n{ctx.motif_source},{first},') == all_tips, csv[:160])

    check = "document.querySelector('#analysis-cards > .card[data-card=\"an-synapsecheck\"]')"
    status = f"({check}?.querySelector('.synapse-check-tools + p')?.textContent || '')"
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-synapsecheck\"]').click()")
    ran = c.wait_for(f"/synapses; /.test({status})", 120)
    rows = js(c, f"{check}.querySelectorAll('.synapse-check-results tbody tr').length")
    r.check('the synapse check runs at once with the default thresholds and lists what it finds',
            ran and rows > 0 and 'to look at again' in js(c, status), [js(c, status), rows])
    # How each synapse's type was reached (2.189.0, James's four words of 2026-12-17).
    words = js(c, f"""(() => {{ const t = {check}.querySelector('.synapse-check-results table');
        const heads = [...t.querySelectorAll('thead th')].map((h) => h.textContent.trim());
        const k = heads.indexOf('Label details');
        return {{ k, cells: [...t.querySelectorAll('tbody tr')].map((tr) => tr.children[k]?.textContent) }}; }})()""")
    allowed = {'labelled', 'inferred from pre', 'inferred from post', 'unlabelled'}
    r.check('the synapse check has a Label details column, each row one of the four words',
            words['k'] >= 0 and words['cells'] and set(words['cells']) <= allowed, words)
    links_card = "document.querySelector('#analysis-cards > .card[data-card=\"an-links\"]')"
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-links\"]').click()")
    shown = c.wait_for(f"!!{links_card}?.querySelector('table.report tbody tr')", 90)
    linked = js(c, f"""(() => {{ const t = {links_card}.querySelector('table.report');
        const heads = [...t.querySelectorAll('thead th')].map((h) => h.textContent.replace(/[▲▼↑↓]/g, '').trim());
        const k = heads.indexOf('Label details');
        return {{ k, cells: [...new Set([...t.querySelectorAll('tbody tr')].map((tr) => tr.children[k]?.textContent))] }}; }})()""")
    r.check('the Linked neurons card has a Label details column beside Tagged?, each row one of the four words',
            shown and linked['k'] >= 0 and set(linked['cells']) <= allowed, linked)
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-synapsecheck\"]').click()")
    js(c, f"""(() => {{ const i = {check}.querySelector('.synapse-check-tools input'); i.value = '1';
        i.dispatchEvent(new Event('input')); {check}.querySelector('.synapse-check-tools button').click(); }})()""")
    c.wait_for(f"!/in too few sections/.test({status}) && /synapses; /.test({status})", 60)
    saved = js(c, "JSON.parse(localStorage.getItem('sbfsem:synapse-check') || 'null')")
    r.check('one section asked: none are listed for too few sections, and the threshold is kept in the browser',
            'in too few sections' not in js(c, status) and (saved or {}).get('minSections') == 1, [js(c, status), saved])
    js(c, f"""(() => {{ const i = {check}.querySelector('.synapse-check-tools input'); i.value = '0';
        {check}.querySelector('.synapse-check-tools button').click(); }})()""")
    refused = c.wait_for(f"/must be from 1 to 20/.test({status})", 10)
    r.check('a threshold out of range is refused before asking the server', refused, js(c, status))
    loc = js(c, f"""(() => {{ const b = {check}.querySelector('.synapse-check-results tbody button.cx-id');
        if (!b) return null; b.click(); return +b.textContent; }})()""")
    on = c.wait_for(f"{R}.selection?.locationId === {loc}", 20) if loc else False
    r.check('a listed synapse\'s annotation is selected in the 3D view', on, [loc, js(c, f'{R}.selection?.locationId')])

    export = "document.querySelector('#analysis-cards > .card[data-card=\"an-export\"]')"
    js(c, "document.querySelector('#analyses-index button[data-card=\"an-export\"]').click()")
    c.wait_for(f"!!{export}", 30)
    js(c, "window.__had = window.__blobs.length")
    js(c, f"[...{export}.querySelectorAll('.actions a')].find((a) => a.textContent === '.hoc').click()")
    c.wait_for("window.__blobs.length > window.__had", 60)
    hoc = js(c, "window.__blobs.at(-1)?.text()", wait=True) or ''
    r.check('NEURON .hoc: the soma and a section per segment, each connected', hoc.startswith(f'// c{first} in ')
            and 'create soma' in hoc and hoc.count('\nconnect ') == hoc.count(' {\n  pt3dclear()') - 1, hoc[:240])
    js(c, "window.__had = window.__blobs.length")
    js(c, f"[...{export}.querySelectorAll('.actions a')].find((a) => a.textContent.startsWith('every loaded cell')).click()")
    c.wait_for("window.__blobs.length > window.__had", 120)
    zip_ = js(c, """(async () => { const b = window.__blobs.at(-1);
        return b ? { type: b.type, size: b.size, head: String.fromCharCode(...new Uint8Array(await b.slice(0, 2).arrayBuffer())) } : null; })()""",
              wait=True)
    r.check('a data snapshot of every loaded cell comes back as one zip', bool(zip_) and zip_['head'] == 'PK'
            and zip_['size'] > 10000, zip_)
    js(c, "localStorage.removeItem('sbfsem:synapse-check')")
    js(c, '__release()')

def strata(c: Chrome, r: Report, ctx):
    r.start('strata: the Stratification tab and its statistics')
    boot(c, ctx.url)
    js(c, '__hold()')
    home = load(c, ctx.cell, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"strata\"]').click()")
    c.wait_for("document.querySelectorAll('#strata-stats-rows td').length > 0", 60)
    cells = js(c, """[...document.querySelectorAll('#strata-stats-rows td[data-stat]')].map((d) =>
        [d.dataset.stat, d.textContent])""")
    counts = [t for t in cells if t[0] in ('n', 'outliers', 'outside surfaces')]
    r.check('the table has a column each for n, outliers and outside surfaces', len(counts) == 3, cells)
    whole = all(v.replace(',', '').isdigit() for _, v in counts)
    r.check('and they are whole numbers', whole, counts)
    del home
    other = load(c, ctx.second, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.settle(2)
    menu_item(c, other, 'Stratification')
    c.wait_for("document.getElementById('strata-stats').textContent.includes('c%d')" % ctx.second, 60)
    names = js(c, "document.getElementById('strata-stats').textContent")
    r.check('right-click Stratification on a cell loaded after the chart shows that cell',
            f'c{ctx.second}' in names, names[:200])
    # How depth is measured is the depth axis' hover help (no panel), and the triangle is at the mode.
    c.wait_for("(document.querySelector('.strata-axis')?.dataset.help || '').includes('thick along')", 60)
    axis = js(c, """({ help: document.querySelector('.strata-axis').dataset.help,
        panel: !!document.querySelector('[data-drawer="strata-method"]'),
        marks: [...document.querySelectorAll('.strata-mode')].map((m) => m.dataset.help) })""")
    r.check('the depth axis says on hover how depth is measured, with no panel for it',
            'IPL depth measured' in axis['help'] and not axis['panel'], axis)
    mode = js(c, """[...document.querySelectorAll('#strata-stats-rows tr')].find((t) => t.textContent.includes('c%d'))
        .querySelector('[data-stat=mode]').textContent""" % ctx.second)
    marked = [float(m.split('mode ')[1].split(' %')[0]) for m in axis['marks']]
    r.check('the triangle is at the mode', len(marked) == 1 and abs(marked[0] - float(mode) * 100) < 0.1, [mode, axis['marks']])
    box = js(c, "(() => { const b = document.querySelector('.strata-axis').getBoundingClientRect();"
                " return [b.x + b.width / 2, b.bottom - 8]; })()")
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=box[0], y=box[1])
    shown = c.wait_for("!!document.querySelector('.help-pop')?.textContent.includes('IPL depth measured')", 5)
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=box[0], y=box[1] - 200)
    gone = c.wait_for("!document.querySelector('.help-pop')", 5)
    r.check('the help shows on hovering the axis and goes when the pointer leaves', bool(shown) and bool(gone))
    # A hidden cell is charted when it is the one asked for.
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.settle(2)
    third = load(c, ctx.third, mesh=False)
    js(c, f"{row(third, '.vis')}.click()")
    r.check('a cell can be hidden', js(c, f'{STATE}.neurons.get({json.dumps(third)}).visible') is False)
    menu_item(c, third, 'Stratification')
    c.wait_for("document.getElementById('strata-stats').textContent.includes('c%d')" % ctx.third, 120)
    r.check('even when it is hidden',
            f'c{ctx.third}' in js(c, "document.getElementById('strata-stats').textContent"))
    # Opening the tab by hand charts the shown cells again, as the tab always did.
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.settle(2)
    js(c, "document.querySelector('.tab[data-view=\"strata\"]').click()")
    c.wait_for("!document.getElementById('strata-stats').textContent.includes('c%d')" % ctx.third, 60)
    r.check('and a plain visit leaves the hidden cell out again',
            f'c{ctx.third}' not in js(c, "document.getElementById('strata-stats').textContent"))
    js(c, '__release()')


# -- layout ------------------------------------------------------------------------------------

LAYOUT = """(() => {
  const box = (el) => { if (!el || !el.getClientRects().length) return null;
    const b = el.getBoundingClientRect();
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height }; };
  const svg = document.querySelector('#strata-chart svg');
  return {
    overlay: document.body.classList.contains('cells-overlay'),
    rail: box(document.getElementById('cells-edge')),
    content: box(document.querySelector('.content')),
    tabs: box(document.querySelector('.tabs')),
    tabTops: [...document.querySelectorAll('.tabs .tab, .tabs .tab-link, .tabs .tab-more')].filter((t) => t.getClientRects().length)
      .map((t) => Math.round(t.getBoundingClientRect().top)),
    folded: [...document.querySelectorAll('.tabs .tab-folded')].map((t) => t.dataset.view || t.id),
    guide: (() => { const a = document.getElementById('tutorials-guide');
      return a ? { href: a.getAttribute('href'), target: a.target, inTabs: !!a.closest('.tabs'),
                   shown: a.getClientRects().length > 0, folded: a.classList.contains('tab-folded') } : null; })(),
    more: !document.querySelector('.tab-more').hidden,
    page: document.documentElement.scrollHeight - innerHeight,
    chart: box(svg), chartBox: box(document.getElementById('strata-chart')),
    cellsHide: box(document.getElementById('cells-hide')), cellsShow: box(document.getElementById('cells-show')),
    volume: box(document.querySelector('.volume-panel')), volumeBox: box(document.getElementById('volume')),
    // 2.118.0: no bar along the bottom; the status line heads the see-through list at the top of the view.
    bottomBar: !!document.querySelector('.statusbar'), status: box(document.querySelector('#activity .activity-head')),
    views: box(document.querySelector('.views')), height: innerHeight,
    density: document.documentElement.dataset.density, chip: document.getElementById('tier-chip').textContent,
    topbar: !!document.querySelector('.topbar'), sidebar: box(document.querySelector('.sidebar')),
    viewport: box(document.getElementById('viewport')),
    toolRows: [...document.querySelectorAll('.tool-row')].filter((r) => r.getClientRects().length)
      .map((r) => ({ id: r.id, height: Math.round(r.getBoundingClientRect().height),
        over: r.scrollWidth - r.clientWidth,
        // The tops of the items, but for a line of words that may take a row of its own (Render compare's).
        spread: (() => { const tops = [...r.children].filter((e) => e.getClientRects().length
          && e.dataset.fold !== 'line').map((e) => e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2);
          return Math.round(Math.max(...tops) - Math.min(...tops)); })(),
        line: !!r.querySelector('[data-fold="line"]'),
        folded: [...document.querySelectorAll('.tool-menu')].find((m) => m.getAttribute('aria-label')
          === r.querySelector('.tool-more').getAttribute('aria-label'))?.children.length ?? 0 })),
  };
})()"""

#: 2.90.0: the toolbars that stay one row, by the tab that shows each.
TOOL_ROWS = {'render': 'render-tools', 'compare': 'compare-tools', 'network': 'net-tools',
             'connectivity': 'cx-matrix-tools', 'strata': 'strata-tools'}

# 2.86.0: the tier each audited size is laid out for (layout.js; the user's D2).
TIERS_AT = {(1024, 560): 'compact', (1190, 620): 'compact', (1280, 560): 'compact', (1536, 730): 'compact',
            (1920, 960): 'regular', (2560, 1300): 'spacious'}


def real_click(c: Chrome, expr: str) -> None:
    """A click of the mouse on what `expr` names (a gesture, which window.open needs), once it holds still:
    since 2.118.0 a panel's ↩ is on the status line, after its text.

    It is scrolled into view first: a press off the viewport reaches nothing.  A press that would land on
    something else is said on the output, so a check that fails after it says why."""
    js(c, f"({expr}).scrollIntoView({{ block: 'nearest', inline: 'nearest' }})")
    steady(c, expr, interval=0.15)
    spot = js(c, f"""(() => {{ const el = ({expr});
        const b = el.getBoundingClientRect(); const x = b.left + b.width / 2, y = b.top + b.height / 2;
        const hit = document.elementFromPoint(x, y);
        return {{ x, y, on: !!hit && (hit === el || el.contains(hit)),
                  hit: hit ? hit.tagName + (hit.id ? '#' + hit.id : '') + (hit.className && typeof hit.className
                    === 'string' ? '.' + hit.className.trim().split(/\\s+/).join('.') : '') : null }}; }})()""")
    x, y = spot['x'], spot['y']
    if not spot['on']:
        print(f'  note: a real click on {expr[:90]} lands on {spot["hit"]} at ({x:.0f}, {y:.0f})', flush=True)
    for kind, b in (('mouseMoved', 0), ('mousePressed', 1), ('mouseReleased', 0)):
        c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, clickCount=1)
        time.sleep(0.03)


def steady(c: Chrome, expr: str, timeout: float = 5.0, interval: float = 0.3) -> bool:
    """Wait until what `expr` names stays where it is for `interval` s: `real_click` and `_click_js` measure,
    then click, and a click into a layout still moving misses (Settings' right column moves 15 px left about
    0.1 s after the tab opens, as a site admin's sections show and the page takes a scrollbar, 2.113.0;
    Render compare's layer editor and pane heads as they open and fill)."""
    rect = f"(() => {{ const b = ({expr})?.getBoundingClientRect(); return b ? [b.left, b.top, b.width, b.height] : null; }})()"
    end = time.time() + timeout
    last = js(c, rect)
    while time.time() < end:
        time.sleep(interval)
        now = js(c, rect)
        if now is not None and now == last:
            return True
        last = now
    return False


def real_right_click(c: Chrome, expr: str) -> None:
    """A right click of the mouse on what `expr` names, as `real_click` presses the left button."""
    js(c, f"({expr}).scrollIntoView({{ block: 'nearest', inline: 'nearest' }})")
    steady(c, expr, interval=0.15)
    x, y = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + Math.min(40, b.width / 2), b.top + b.height / 2]; }})()")
    for kind, b in (('mouseMoved', 0), ('mousePressed', 2), ('mouseReleased', 0)):
        c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='right' if b or kind == 'mouseReleased' else 'none',
               buttons=b, clickCount=1)
        time.sleep(0.03)


def real_hover(c: Chrome, expr: str) -> None:
    x, y = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }})()")
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=x, y=y, button='none', buttons=0)
    time.sleep(0.2)


# The cells on for each of the list's two states, and each loaded cell's volume and label.
PICK_STATE = """(() => { const s = window.sbfsem.state; const v = [...s.neurons.values()];
    return { shown: v.filter((r) => r.visible).map((r) => r.key).sort(),
             selected: [...s.selection].sort(),
             cells: v.map((r) => ({ key: r.key, source: r.source, label: r.summary?.label || '' })) }; })()"""


def cellpick(c: Chrome, r: Report, ctx):
    r.start('cellpick: the cell list\'s quick picks on Shown and on Selected, with 60 cells or more (2.166.0; Enabled 2.170.0, Selected 2.199.0)')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    # The picks are the list's, not the render's: every cell after the first is drawn with the first's
    # surface, so 60 cells or more load without building 60 surfaces on the Mac (a label load takes a
    # few cells at a time and waits for their surfaces).
    js(c, """(() => { const api = window.sbfsem.api; const orig = api.mesh; let first = null;
        api.mesh = async (...args) => first ?? (first = await orig(...args)); })()""")
    other = load(c, ctx.cell, source=ctx.source)
    js(c, """(() => { const v = document.getElementById('volume'); v.value = %s;
        v.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('neuron-id').value = %s;
        document.getElementById('load-form').requestSubmit(); })()""" % (json.dumps(ctx.pick_source),
                                                                        json.dumps(ctx.pick_label)))
    # The load goes on a few cells at a time: wait until the list stops growing.
    end, last, still = time.time() + 600, -1, 0
    while time.time() < end and still < 3:
        time.sleep(5)
        size = js(c, f'{STATE}.neurons.size')
        still = still + 1 if size == last else 0
        last = size
    many = js(c, f'{STATE}.neurons.size') >= 61
    c.wait_for("!document.getElementById('status').classList.contains('busy')", 120)
    st = js(c, PICK_STATE)
    n = len(st['cells'])
    r.check(f'a label search loads 60 cells or more beside c{ctx.cell} of another volume', many, n)
    if not many:
        return
    # A known start: every cell shown, every cell selected.
    js(c, f"[...{STATE}.neurons.values()].forEach((x) => {{ x.visible = true; }}); window.sbfsem.state.selection = new Set({STATE}.neurons.keys())")
    js(c, "document.getElementById('select-all').click()")
    all_keys = sorted(x['key'] for x in st['cells'])

    r.check('the picks are folded away until More opens them',
            js(c, "document.getElementById('cell-pick').hidden && document.getElementById('cell-pick-toggle').getAttribute('aria-expanded') === 'false'"))
    real_click(c, "document.getElementById('cell-pick-toggle')")
    opened = c.wait_for("!document.getElementById('cell-pick').hidden", 5)
    words = js(c, """[...document.querySelectorAll('.cell-pick-target button')].map((b) => b.textContent)
        .concat([document.getElementById('select-all').textContent, document.getElementById('select-none').textContent,
                 document.querySelector('.list-header .hdr-sel').textContent])""")
    r.check('the box is called selected: Visible | Selected, Select all, Select none, and "on" over the boxes',
            words == ['Visible', 'Selected', 'Select all', 'Select none', 'on'], words)
    r.check('More opens them, and they change Shown to begin with', opened and js(
        c, "document.querySelector('.cell-pick-target [data-target=shown]').getAttribute('aria-pressed')") == 'true')

    # Shown: invert hides every cell and leaves the boxes alone.
    real_click(c, "document.getElementById('pick-invert')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check('Invert on Shown hides every shown cell, and the boxes stay as they were',
            st['shown'] == [] and st['selected'] == all_keys, {'shown': len(st['shown']), 'selected': len(st['selected'])})
    eyes_off = js(c, "document.querySelectorAll('#neuron-list .vis.off').length")
    r.check('the rows\' eyes say so', eyes_off == n, eyes_off)

    # Selected: invert, by volume.
    real_click(c, "document.querySelector('.cell-pick-target [data-target=selected]')")
    c.settle(1)
    real_click(c, "document.getElementById('pick-invert')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check('Invert on Selected clears every box, and no cell is shown again', st['selected'] == [] and st['shown'] == [],
            {'shown': len(st['shown']), 'selected': len(st['selected'])})
    options = js(c, "[...document.getElementById('pick-volume').options].map((o) => o.value)")
    r.check('the Volume list holds the two volumes of the loaded cells', sorted(options) == sorted({ctx.source, ctx.pick_source}), options)
    js(c, """(() => { const v = document.getElementById('pick-volume'); v.value = %s;
        v.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(ctx.source))
    real_click(c, "document.querySelector('.cell-pick-how[data-by=volume] [data-how=only]')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check(f'Volume {ctx.source}, Only, selects its one cell: the same volume and ID, not an ID of {ctx.pick_source}',
            st['selected'] == [other] and st['shown'] == [], st['selected'])
    js(c, """(() => { const v = document.getElementById('pick-volume'); v.value = %s;
        v.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(ctx.pick_source))
    real_click(c, "document.querySelector('.cell-pick-how[data-by=volume] [data-how=add]')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check(f'Volume {ctx.pick_source}, +, selects its cells too', st['selected'] == all_keys, len(st['selected']))
    selection_count = js(c, "document.getElementById('selection-count').textContent")
    r.check('the count under the list follows', selection_count.startswith(f'{n} of {n} selected'), selection_count)

    # Shown, by label: a term matched anywhere, ignoring case; − takes them away.
    real_click(c, "document.querySelector('.cell-pick-target [data-target=shown]')")
    labels = [x for x in st['cells'] if x['label']]
    term = ctx.pick_label.split()[-1].lower()
    wanted = sorted(x['key'] for x in st['cells'] if term in x['label'].lower())
    js(c, "document.getElementById('pick-label').focus()")
    type_into(c, "document.getElementById('pick-label')", term)
    press_key(c, "document.getElementById('pick-label')", 'Enter')
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check(f'Label "{term}" and Enter shows only the cells whose label contains it, the boxes untouched',
            bool(wanted) and st['shown'] == wanted and st['selected'] == all_keys,
            {'wanted': len(wanted), 'shown': len(st['shown']), 'labeled': len(labels)})
    real_click(c, "document.querySelector('.cell-pick-how[data-by=label] [data-how=remove]')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check('−, on the same term, hides them again', st['shown'] == [], len(st['shown']))
    real_click(c, "document.getElementById('pick-all')")
    c.settle(2)
    r.check('All shows every cell', js(c, PICK_STATE)['shown'] == all_keys)

    # Isolate from a row's right-click menu: Shown and Selected each, never both.
    target = all_keys[5]
    real_right_click(c, row(target, '.neuron-head'))
    menu = c.wait_for("!!document.getElementById('ctx-menu')", 5)
    parent = "[...document.querySelectorAll('#ctx-menu .ctx-parent')].find((e) => e.textContent.startsWith('Isolate'))"
    r.check('a row\'s right-click menu offers Isolate', menu and js(c, f'!!{parent}'))
    if menu and js(c, f'!!{parent}'):
        real_hover(c, parent)
        cid = target.split('/')[-1]
        names = js(c, f"[...{parent}.querySelectorAll('.ctx-item')].map((e) => e.textContent)")
        r.check('the Isolate submenu names both, in the list\'s words: Show only and Select only',
                names == [f'Show only c{cid}', f'Select only c{cid}'], names)
        real_click(c, f"[...{parent}.querySelectorAll('.ctx-item')].find((e) => e.textContent === 'Show only c{cid}')")
        c.settle(2)
        st = js(c, PICK_STATE)
        r.check(f'Isolate → Show only c{cid}: that cell alone is shown, every box as it was',
                st['shown'] == [target] and st['selected'] == all_keys,
                {'shown': st['shown'][:3], 'selected': len(st['selected'])})
    # Isolate from the picks: the cell open in the list, on Selected.
    real_click(c, "document.querySelector('.cell-pick-target [data-target=selected]')")
    js(c, f"{row(other, '.neuron-head')}.click()")
    c.settle(1)
    words = js(c, "document.getElementById('pick-isolate').textContent")
    real_click(c, "document.getElementById('pick-isolate')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check(f'Isolate in the picks names the open cell ({words}) and selects only it; the shown cell stays shown',
            words == f'Isolate c{ctx.cell}' and st['selected'] == [other] and st['shown'] == [target],
            {'selected': st['selected'], 'shown': st['shown']})
    kept = js(c, "JSON.parse(localStorage.getItem('sbfsem:cell-pick') || 'null')")
    r.check('the fold and the switch are kept in the browser', kept == {'open': True, 'target': 'selected'}, kept)

    # Compact (an iPad in landscape): the list over the view; open from its rail, the picks work there too.
    c.emulate('mac', 1180, 750)
    c.settle(3)
    tier = js(c, "document.documentElement.dataset.density")
    if not js(c, "document.body.classList.contains('cells-overlay')"):
        # Headless Chrome may keep the tier it started at; the pin puts the list over the view as Auto does.
        print(f'  note: the tier is {tier} at 1180 x 750; the list is unpinned by its pin', flush=True)
        real_click(c, "document.getElementById('cells-pin')")
    overlay = c.wait_for("document.body.classList.contains('cells-overlay')", 10)
    if overlay and js(c, "document.body.classList.contains('cells-hidden')"):
        real_click(c, "document.getElementById('cells-show')")
        c.settle(2)
    fits = js(c, """(() => { const p = document.getElementById('cell-pick').getBoundingClientRect();
        const s = document.getElementById('sidebar').getBoundingClientRect();
        return !document.getElementById('cell-pick').hidden && p.width > 0 && p.left >= s.left - 1 && p.right <= s.right + 1; })()""")
    r.check('over the view (Compact\'s mode) the list floats, and the open picks fit inside it', overlay and fits,
            {'tier': tier, 'overlay': overlay, 'fits': fits})
    real_click(c, "document.querySelector('.cell-pick-target [data-target=shown]')")
    real_click(c, "document.getElementById('pick-invert')")
    c.settle(2)
    st = js(c, PICK_STATE)
    r.check('over the view, Invert on Shown shows every cell but the one that was shown',
            len(st['shown']) == n - 1 and target not in st['shown'], len(st['shown']))
    real_click(c, "document.getElementById('cells-show')")       # fold to the rail
    c.settle(2)
    off = js(c, "document.querySelectorAll('#cells-rail .rail-chip.off').length")
    r.check('the rail\'s chips follow: one chip off', off == 1, off)
    c.emulate('mac', 1440, 900)


def cell_list_overlay(c: Chrome, r: Report, ctx, docked: dict) -> None:
    """The cell list over the view (2.106.0, the layout audit's R3), at 1190 x 620 with two cells loaded and the
    list pinned beside the view: unpinned it floats; a click in the view, Esc and a tab fold it to the rail; a
    chip opens its cell's panel, its eye hides the cell; Settings' Cell list; docked again at Regular."""
    real_click(c, "document.getElementById('cells-pin')")
    c.settle(3)
    m = js(c, LAYOUT)
    look = js(c, """(() => { const s = getComputedStyle(document.getElementById('sidebar'));
        return { filter: s.backdropFilter, background: s.backgroundColor }; })()""")
    side, rail = m['sidebar'], m['rail']
    r.check('unpinned, the list floats over the view under the tab row, see-through, and the view takes the room',
            m['overlay'] and side is not None and rail is not None and side['left'] == 0
            and abs(side['top'] - m['tabs']['bottom']) <= 1 and 280 <= side['width'] <= 320
            and 70 <= rail['width'] <= 78 and abs(m['content']['left'] - rail['right']) <= 1
            and m['viewport']['width'] > docked['viewport']['width'] + 200
            and 'blur' in look['filter'] and '/ 0.8' in look['background']
            and js(c, "localStorage.getItem('sbfsem:cell-list-mode')") == 'overlay',
            {'sidebar': side, 'rail': rail, 'content': m['content'], 'viewport': m['viewport'], 'look': look})
    view = m['viewport']
    x, y = view['left'] + view['width'] * 0.75, view['top'] + view['height'] * 0.5
    c.click(x, y)
    c.settle(2)
    m = js(c, LAYOUT)
    chips = js(c, """[...document.querySelectorAll('#cells-rail .rail-chip')].map((li) => {
        const name = li.querySelector('.rail-name'); const eye = li.querySelector('.rail-eye');
        const record = window.sbfsem.state.neurons.get(li.dataset.key);
        return { label: name.textContent, whole: name.scrollWidth <= name.clientWidth,
                 color: getComputedStyle(eye).color, cell: record.color, key: li.dataset.key }; })""")
    def hex_rgb(h: str) -> str:
        return 'rgb({}, {}, {})'.format(*(int(h.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)))
    r.check('a click in the view folds it to the rail: a chip per cell, its number whole, its eye in its color, '
            'not kept', m['sidebar'] is None and m['rail'] is not None and len(chips) == 2
            and {ch['label'] for ch in chips} == {f'c{ctx.cell}', f'c{ctx.second}'}
            and all(ch['whole'] and ch['color'] == hex_rgb(ch['cell']) for ch in chips)
            and js(c, "localStorage.getItem('sbfsem:cell-list')") == 'shown', chips)
    real_click(c, "document.getElementById('cells-show')")
    c.settle(1)
    js(c, "document.getElementById('cells-hide').focus()")
    c.key('Escape')
    c.settle(1)
    r.check('▶ opens it; Esc in it folds it again, the keyboard on ▶',
            js(c, "document.body.classList.contains('cells-hidden')") is True
            and js(c, "document.activeElement?.id") == 'cells-show')
    real_click(c, "document.getElementById('cells-show')")
    c.settle(1)
    real_click(c, "document.querySelector('.tab[data-view=\"network\"]')")
    c.settle(2)
    folded_by_tab = js(c, "document.body.classList.contains('cells-hidden')")
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.settle(2)
    real_click(c, "document.getElementById('cells-show')")
    c.settle(1)
    real_click(c, "document.getElementById('cells-show')")
    c.settle(1)
    r.check('a tab folds it, and so does ▶ while it is open', folded_by_tab is True
            and js(c, "document.body.classList.contains('cells-hidden')") is True)
    second = chips[1]['key']
    real_click(c, "document.querySelectorAll('#cells-rail .rail-name')[1]")
    c.settle(2)
    opened = js(c, """({ folded: document.body.classList.contains('cells-hidden'),
        expanded: [...document.querySelectorAll('.neuron-item.expanded')].map((e) => e.dataset.key),
        selected: window.sbfsem.state.selected })""")
    r.check('a chip\'s number opens the list with that cell\'s panel open', opened == {
        'folded': False, 'expanded': [second], 'selected': second}, opened)
    c.click(x, y)
    c.settle(1)
    real_click(c, "document.querySelectorAll('#cells-rail .rail-eye')[1]")
    c.settle(1)
    hidden = js(c, """((key) => ({ visible: window.sbfsem.state.neurons.get(key).visible,
        chip: document.querySelectorAll('#cells-rail .rail-chip')[1].className,
        row: document.querySelector(`.neuron-item[data-key="${CSS.escape(key)}"] .vis`).getAttribute('aria-pressed'),
        folded: document.body.classList.contains('cells-hidden') }))(%s)""" % json.dumps(second))
    real_click(c, "document.querySelectorAll('#cells-rail .rail-eye')[1]")
    c.settle(1)
    r.check('its eye hides the cell, the list\'s row says so too, and the rail stays folded; again shows it',
            hidden == {'visible': False, 'chip': 'rail-chip primary off', 'row': 'false', 'folded': True}
            and js(c, 'window.sbfsem.state.neurons.get(%s).visible' % json.dumps(second)) is True, hidden)
    # The rail's ▴ and ▾ (2.165.0): with every chip in sight, none.  With 60 chips (the two cells' and copies of
    # them) at an iPad's 1180 x 750, ▾ says how many are below; a press shows the next page and ▴ those above.
    more = "[document.getElementById('cells-up').hidden, document.getElementById('cells-down').hidden]"
    none_shown = js(c, more)
    js(c, """(() => {
        const rail = document.getElementById('cells-rail'); const chips = [...rail.children];
        for (let i = 0; i < 58; i++) { const copy = chips[i % chips.length].cloneNode(true);
          copy.classList.add('check-copy'); rail.append(copy); } })()""")
    c.emulate('mac', 1180, 750, scheme='dark')
    c.settle(4)
    seen = js(c, """(() => { const rail = document.getElementById('cells-rail'); const b = rail.getBoundingClientRect();
        const down = document.getElementById('cells-down');
        return { chips: rail.children.length, down: down.hidden ? null : down.textContent,
                 inSight: [...rail.children].filter((li) => { const r = li.getBoundingClientRect();
                   return (r.top + r.bottom) / 2 >= b.top && (r.top + r.bottom) / 2 <= b.bottom; }).length,
                 downBottom: down.getBoundingClientRect().bottom, height: innerHeight }; })()""")
    real_click(c, "document.getElementById('cells-down')")
    c.settle(2)
    paged = js(c, """({ top: document.getElementById('cells-rail').scrollTop,
        up: document.getElementById('cells-up').hidden ? null : document.getElementById('cells-up').textContent,
        folded: document.body.classList.contains('cells-hidden') })""")
    r.check('the rail: no ▴ or ▾ with every chip in sight; with 60 at 1180 x 750, ▾ counts those below, in view, '
            'and a press pages down, ▴ counting those above, the rail still folded',
            none_shown == [True, True] and seen['chips'] == 60 and seen['down'] == f"▾ {60 - seen['inSight']}"
            and 0 < seen['inSight'] < 60 and seen['downBottom'] <= seen['height'] + 1
            and paged['top'] > 0 and (paged['up'] or '').startswith('▴ ') and paged['folded'] is True,
            [none_shown, seen, paged])
    js(c, "document.querySelectorAll('#cells-rail .check-copy').forEach((li) => li.remove())")
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(4)
    r.check('... and with the copies gone, neither', js(c, more) == [True, True], js(c, more))
    # Settings → Layout: the Cell list choice reads the pin's, and Auto gives the choice back to the tier.
    js(c, "document.querySelector('.tab[data-view=\"settings\"]').click()")
    c.settle(2)
    chosen = js(c, "document.getElementById('cell-list-mode').value")
    js(c, """(() => { const s = document.getElementById('cell-list-mode'); s.value = 'auto';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(1)
    r.check('Settings → Layout → Cell list says Over the view, and Auto forgets the choice (over the view at Compact)',
            chosen == 'overlay' and js(c, "localStorage.getItem('sbfsem:cell-list-mode')") is None
            and js(c, "document.body.classList.contains('cells-overlay')") is True,
            [chosen, js(c, "document.getElementById('cell-list-mode-now').textContent")])
    c.emulate('mac', 1440, 900, scheme='dark')
    c.settle(3)
    m = js(c, LAYOUT)
    r.check('at 1440 x 900 (Regular) Auto docks it beside the view, as ◀ left it',
            not m['overlay'] and m['sidebar'] is not None and m['rail'] is None, {k: m[k] for k in ('overlay', 'sidebar')})


def layout(c: Chrome, r: Report, ctx):
    r.start('layout: the tab row on one line, the Stratification chart in view, the folding panels (2.85.0), '
            'the size tiers (2.86.0), the status line at the top of the view (2.118.0), one-row toolbars, more folding panels and the '
            'cell list\'s ◀ and ▶ (2.90.0), the cell list over the view at Compact (2.106.0)')
    boot(c, ctx.url)
    js(c, '__hold()')
    load(c, ctx.cell, mesh=False)
    load(c, ctx.second, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"strata\"]').click()")
    c.wait_for("document.querySelectorAll('#strata-stats-rows tr').length === 2", 90)
    c.settle(3)
    # 2.84.1 at 1190 x 620 (the user's VM, 2026-12-15): the tab row on two lines (76 px), the chart given
    # 0 px under seven statistic cards per cell, and the page itself scrolling.
    for scheme in ('dark', 'light'):
        for width, height in ((1024, 560), (1190, 620), (1280, 560), (1536, 730), (1920, 960), (2560, 1300)):
            c.emulate('mac', width, height, scheme=scheme)
            c.settle(4)
            m = js(c, LAYOUT)
            # A second row would be 30 px down.
            one_row = max(m['tabTops']) - min(m['tabTops']) < 12 and m['tabs']['height'] <= 44
            chart = m['chart']
            in_view = (chart is not None and chart['height'] >= 120 and m['chartBox'] is not None
                       and chart['bottom'] <= m['chartBox']['bottom'] + 0.5 and chart['right'] <= width + 0.5)
            r.check(f'{width} x {height}, {scheme}: the tabs on one row, the chart whole and in view, no page scroll',
                    one_row and in_view and m['page'] <= 0 and 'strata' not in m['folded'],
                    {k: m[k] for k in ('tabs', 'tabTops', 'folded', 'page', 'chart', 'chartBox')})
            # 2.86.0: no title bar; the tier for the size, said on its chip.  2.118.0: no bar along the
            # bottom either: the status line is at the top of the view, and the views reach the window's foot.
            tier = TIERS_AT[(width, height)]
            status, views = m['status'], m['views']
            r.check(f'{width} x {height}, {scheme}: no title bar, no bar along the bottom, the status line at the top '
                    f'of the view, laid out {tier}',
                    not m['topbar'] and not m['bottomBar'] and status is not None and views is not None
                    and views['top'] <= status['top'] <= views['top'] + 60 and status['height'] <= 30
                    and abs(views['bottom'] - m['height']) <= 0.5 and m['density'] == tier
                    and m['chip'] == tier.capitalize(),
                    {k: m[k] for k in ('topbar', 'bottomBar', 'status', 'views', 'height', 'density', 'chip')})
    # 2.90.0: every toolbar one row at every size (the 3D render's was three rows at 1024 px, two up to
    # about 1,900), what does not fit in its ⋯ menu.
    for width, height in ((1024, 560), (1190, 620), (1280, 560), (1536, 730), (1920, 960), (2560, 1300)):
        c.emulate('mac', width, height, scheme='dark')
        rows = {}
        for view, row in TOOL_ROWS.items():
            js(c, "document.querySelector('.tab[data-view=\"%s\"]').click()" % view)
            c.settle(2)
            rows[view] = next((t for t in js(c, LAYOUT)['toolRows'] if t['id'] == row), None)
        # Render compare's progress keeps its own row where 760 px are not left beside the controls (2.6x).
        r.check(f'{width} x {height}: every toolbar\'s controls are one row, nothing cut off', all(
            t is not None and t['spread'] < 8 and t['over'] <= 0 and (t['line'] or t['height'] <= 50)
            for t in rows.values()), rows)
        # 2.200.0: Tutorials / Guide ends the tab row, after Settings (James: "End of the tab row"), or is
        # in its » menu where there is no room; a link to the site in a new tab, not a tab.
        guide = js(c, LAYOUT)['guide']
        r.check(f'{width} x {height}: Tutorials / Guide ends the tab row or is folded into its », and opens the '
                'tutorials site in a new tab', bool(guide) and guide['inTabs'] and guide['target'] == '_blank'
                and guide['href'] == 'https://jameskuch.github.io/heimdall/' and guide['shown'] != guide['folded'],
                guide)
    js(c, "document.querySelector('.tab[data-view=\"strata\"]').click()")
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(4)
    m = js(c, LAYOUT)
    # 2.106.0: at Compact the cell list is over the view, so the tab row has the room: nothing folds.
    r.check('at 1190 x 620 (Compact) the cell list is over the view and the tab row keeps every tab',
            m['overlay'] and m['folded'] == [] and not m['more'] and m['rail'] is not None,
            {k: m[k] for k in ('overlay', 'folded', 'more', 'rail')})
    # Into Compact by a resize, it is folded to its rail; ▶ opens it.  The pin docks it, kept; then (2.90.0)
    # with the list shown, Settings alone folds: at 1190 px until 2.154.0, whose 3D render tab (no longer
    # the pair 3D render | GraphApp) is 91 px instead of 182, so the eight tabs take 801 px of the 864 left
    # there.  At 1104 px they have 778: Settings folds, and with the » the rest take 753.  Back to 1190 after.
    folded_at_resize = js(c, "document.body.classList.contains('cells-hidden')")
    real_click(c, "document.getElementById('cells-show')")
    c.settle(2)
    r.check('come to Compact by a resize, it was folded to its rail; ▶ opens it over the view',
            folded_at_resize is True and js(c, "document.body.classList.contains('cells-hidden')") is False)
    real_click(c, "document.getElementById('cells-pin')")
    c.settle(3)
    c.emulate('mac', 1104, 620, scheme='dark')
    c.settle(4)
    m = js(c, LAYOUT)
    # Since 2.200.0 Tutorials / Guide after Settings takes its room too, and folds right after Settings.
    r.check('the pin docks it beside the view, kept, and at 1104 px the row folds Advanced Find, Settings and '
            'Tutorials / Guide into the » menu, and only them',
            not m['overlay'] and m['sidebar'] is not None and m['more']
            and m['folded'] == ['advfind', 'settings', 'tutorials-guide']
            and js(c, "localStorage.getItem('sbfsem:cell-list-mode')") == 'docked'
            and js(c, "document.getElementById('cells-pin').getAttribute('aria-pressed')") == 'true',
            {k: m[k] for k in ('overlay', 'folded', 'sidebar')})
    js(c, "document.querySelector('.tab-more').click()")
    c.settle(2)
    items = js(c, "[...document.querySelectorAll('.tab-menu [role=menuitem]')].map((b) => b.textContent.trim())")
    r.check('the » menu lists the folded tabs', items == ['Advanced Find', 'Settings', 'Tutorials / Guide ↗'], items)
    link = js(c, """(() => { const a = [...document.querySelectorAll('.tab-menu [role=menuitem]')]
        .find((b) => b.textContent.trim().startsWith('Tutorials'));
        return a && { tag: a.tagName, href: a.getAttribute('href'), target: a.target, rel: a.rel }; })()""")
    r.check('... Tutorials / Guide in it is a link to the site in a new tab, not a tab',
            link == {'tag': 'A', 'href': 'https://jameskuch.github.io/heimdall/', 'target': '_blank', 'rel': 'noopener'},
            link)
    js(c, "[...document.querySelectorAll('.tab-menu button')].find((b) => b.textContent.trim() === 'Settings').click()")
    c.settle(3)
    m = js(c, LAYOUT)
    shown = js(c, "document.querySelector('.tab.active').dataset.view")
    r.check('choosing it shows Settings, in the row, with the tabs on one line',
            shown == 'settings' and 'settings' not in m['folded'] and max(m['tabTops']) - min(m['tabTops']) < 12,
            {'shown': shown, 'folded': m['folded']})
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(4)

    # The statistics start folded below Spacious (D3, 2.86.0), to a line of modes; opened, they take the
    # chart's room; folded again, the fold is kept.
    js(c, "document.querySelector('.tab[data-view=\"strata\"]').click()")
    c.settle(4)
    stats = "document.querySelector('[data-drawer=\"strata-stats\"]')"
    started = js(c, f"{stats}.classList.contains('open')")
    summary = js(c, f"{stats}.querySelector('.drawer-summary').textContent")
    folded_h = js(c, LAYOUT)['chart']['height']
    r.check('at 1190 x 620 (Compact) the statistics start folded, their line naming each cell\'s mode',
            started is False and summary.startswith('modes: ') and f'c{ctx.cell} ' in summary
            and f'c{ctx.second} ' in summary,
            {'open': started, 'summary': summary})
    js(c, f"{stats}.querySelector('.drawer-head').click()")
    c.settle(4)
    open_h = js(c, LAYOUT)['chart']['height']
    js(c, f"{stats}.querySelector('.drawer-head').click()")
    c.settle(4)
    r.check('opened, they take room from the chart; folded again, it has it back and the fold is kept',
            open_h < folded_h - 40 and abs(js(c, LAYOUT)['chart']['height'] - folded_h) < 2
            and js(c, "localStorage.getItem('sbfsem:drawer:strata-stats')") == '0',
            {'folded': folded_h, 'open': open_h})
    # A panel a person has set stays as set when the window moves to Spacious; one they have not opens.
    c.emulate('mac', 2560, 1300, scheme='dark')
    c.settle(3)
    moved = js(c, """({ stats: document.querySelector('[data-drawer="strata-stats"]').classList.contains('open'),
        density: document.documentElement.dataset.density })""")
    r.check('at Spacious the statistics stay folded, as the person left them', moved == {'stats': False, 'density': 'spacious'}, moved)
    js(c, "localStorage.removeItem('sbfsem:drawer:strata-stats')")
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(3)

    # The Connectivity query folds to its line once a query has answered.
    js(c, "document.querySelector('.tab[data-view=\"connectivity\"]').click()")
    c.settle(2)
    js(c, """(() => { const s = document.getElementById('cx-source'); s.value = %s;
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(ctx.source))
    opened = js(c, "document.querySelector('[data-drawer=\"cx-query\"]').classList.contains('open')")
    js(c, "document.getElementById('cx-run').click()")
    folded = c.wait_for("!document.querySelector('[data-drawer=\"cx-query\"]').classList.contains('open')", 90)
    line = js(c, "document.getElementById('cx-summary').textContent")
    r.check('the query starts open and folds after Run, its line naming the volume and the answer',
            opened and folded and line.startswith(js(c, "document.getElementById('cx-source').selectedOptions[0].textContent.trim()"))
            and 'path' in line, line)
    js(c, "document.querySelector('[data-drawer=\"cx-query\"] .drawer-head').click()")
    c.settle(1)
    r.check('a click on its line opens it again',
            js(c, "document.querySelector('[data-drawer=\"cx-query\"]').classList.contains('open')") is True)
    # 2.90.0: Intermediate nodes folds to a strip down the right, Paths to its line, below Spacious; a click
    # on a cell of the matrix opens Paths to list its paths.
    panes = js(c, """(() => { const n = document.querySelector('[data-drawer="cx-nodes"]');
        const p = document.querySelector('[data-drawer="cx-paths"]');
        return { nodes: n.classList.contains('open'), nodesWidth: Math.round(n.getBoundingClientRect().width),
                 paths: p.classList.contains('open'), pathsHeight: Math.round(p.getBoundingClientRect().height),
                 note: document.getElementById('cx-paths-note').textContent }; })()""")
    r.check('at Compact Intermediate nodes is a strip 30 px wide and Paths a line, its count on it',
            panes['nodes'] is False and panes['nodesWidth'] <= 32 and panes['paths'] is False
            and panes['pathsHeight'] <= 32 and 'path' in panes['note'], panes)
    js(c, "document.querySelector('#cx-matrix td.cx-cell[title]')?.click()")
    c.settle(2)
    r.check('a click on a cell of the matrix opens Paths to list it, without keeping that',
            js(c, "document.querySelector('[data-drawer=\"cx-paths\"]').classList.contains('open')") is True
            and js(c, "localStorage.getItem('sbfsem:drawer:cx-paths')") is None,
            js(c, "document.getElementById('cx-paths-title').textContent"))
    js(c, "document.getElementById('cx-clear').click()")

    # The cell list's ◀, right of the Volume box, hides it; a strip down the window's left edge, ▶ at its
    # top, brings it back (2.90.0, the user's design; ≡ Cells in the tab row in 2.86.0).  Kept.
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.settle(2)
    before = js(c, LAYOUT)
    hide, box = before['cellsHide'], before['volumeBox']
    r.check('◀ is on the cell list, right of the Volume box and level with it, the edge strip not shown',
            hide is not None and box is not None and hide['left'] >= box['right'] and hide['right'] <= before['sidebar']['right']
            and abs((hide['top'] + hide['bottom']) / 2 - (box['top'] + box['bottom']) / 2) <= 3
            and before['cellsShow'] is None
            and js(c, "document.getElementById('cells-hide').title") == 'Hide cells panel',
            {'hide': hide, 'volume': box})
    js(c, "document.getElementById('cells-hide').click()")
    c.settle(3)
    hidden = js(c, LAYOUT)
    edge = hidden['cellsShow']
    r.check('pressed, the list goes; ▶ is a strip down the left edge, and the 3D view takes the rest',
            hidden['sidebar'] is None and edge is not None and edge['left'] == 0 and edge['width'] <= 18
            and edge['bottom'] >= hidden['height'] - 1 and edge['top'] <= hidden['tabs']['top'] + 1
            and hidden['viewport']['width'] > before['viewport']['width'] + 250
            and js(c, "document.getElementById('cells-show').title") == 'Expand cells panel'
            and js(c, "document.getElementById('cells-show').getAttribute('aria-expanded')") == 'false'
            and js(c, "document.activeElement?.id") == 'cells-show'
            and js(c, "localStorage.getItem('sbfsem:cell-list')") == 'hidden',
            {'edge': edge, 'before': before['viewport'], 'after': hidden['viewport']})
    real_click(c, "document.getElementById('cells-show')")
    c.settle(2)
    back = js(c, LAYOUT)
    r.check('▶ brings it back, the strip gone and the focus on ◀',
            back['sidebar'] is not None and back['cellsShow'] is None
            and js(c, "document.activeElement?.id") == 'cells-hide'
            and js(c, "localStorage.getItem('sbfsem:cell-list')") == 'shown')
    docked = back   # the pinned list's measures, for the overlay at the section's end

    # 2.90.0: the 3D render's ⋯ holds what does not fit; it opens upward, a button in it acts and closes it.
    # Since 2.192.0 (the panels' buttons, the technique list, Snapshot and Video taken out) the toolbar fits
    # whole at 1190 px beside the list: 900 px makes it fold.
    c.emulate('mac', 900, 620, scheme='dark')
    c.settle(3)
    real_click(c, "document.querySelector('#render-tools .tool-more')")
    c.settle(1)
    menu = js(c, """(() => { const m = [...document.querySelectorAll('.tool-menu')].find((x) => !x.hidden);
        if (!m) return null; const b = m.getBoundingClientRect();
        const t = document.getElementById('render-tools').getBoundingClientRect();
        return { items: [...m.children].map((e) => e.id || e.className), bottom: b.bottom, toolsTop: t.top }; })()""")
    r.check('at 900 x 620 the 3D render\'s ⋯ opens above the toolbar with the viewpoints in it',
            menu is not None and 'view-presets' in ' '.join(menu['items']) and menu['bottom'] <= menu['toolsTop'], menu)
    real_click(c, "document.querySelector('.tool-menu [data-viewpoint=\"xy1\"]')")
    c.settle(1)
    r.check('XY1 in it turns the view and closes the menu',
            js(c, "[...document.querySelectorAll('.tool-menu')].every((m) => m.hidden)") is True)
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(3)
    # The hint starts as its ? below Spacious.
    hint = js(c, """({ open: document.getElementById('nav-hint').classList.contains('open'),
        shown: document.getElementById('nav-hint').getClientRects().length > 0,
        expanded: document.getElementById('hint-toggle').getAttribute('aria-expanded') })""")
    r.check('at Compact the controls hint starts folded into its ?', hint == {'open': False, 'shown': False,
                                                                             'expanded': 'false'}, hint)
    # Analyses and Settings: Fold all and Open all.
    js(c, "document.querySelector('.tab[data-view=\"stats\"]').click()")
    c.wait_for("document.querySelectorAll('#analysis-cards .fold-card').length >= 4", 60)
    js(c, "document.getElementById('analyses-fold-all').click()")
    folded_cards = js(c, """[...document.querySelectorAll('#analysis-cards .fold-card')].map((c) =>
        [c.classList.contains('open'), Math.round(c.getBoundingClientRect().height)])""")
    js(c, "document.getElementById('analyses-open-all').click()")
    opened_cards = js(c, "[...document.querySelectorAll('#analysis-cards .fold-card')].map((c) => c.classList.contains('open'))")
    r.check('Analyses: Fold all folds every card to its title, Open all opens them',
            all(not o and h <= 48 for o, h in folded_cards) and all(opened_cards), [folded_cards, opened_cards])
    js(c, "document.querySelector('.tab[data-view=\"settings\"]').click()")
    c.settle(2)
    js(c, "document.getElementById('settings-open-all').click()")
    all_open = js(c, "[...document.querySelectorAll('#settings-panel .settings-section')].map((s) => s.classList.contains('open'))")
    js(c, "document.getElementById('settings-fold-all').click()")
    all_folded = js(c, "[...document.querySelectorAll('#settings-panel .settings-section')].map((s) => s.classList.contains('open'))")
    r.check('Settings: Open all and Fold all', len(all_open) >= 5 and all(all_open) and not any(all_folded),
            [all_open, all_folded])
    js(c, """Object.keys(localStorage).filter((k) => k.startsWith('sbfsem:drawer:'))
        .forEach((k) => localStorage.removeItem(k))""")
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.settle(2)

    # Full screen is the browser's alone: the cell list stays as it was, the status line stays,
    # and the notice it gives is taken back when it ends.
    # The page takes a window as large as its screen for full screen (fullscreen.js); a resize tells it.
    # The Analyses cards opened above ask the server for a while (more of them since 2.91.0): their
    # "working…" would write over the notice, so they are let finish first.
    c.wait_for("!document.getElementById('status').classList.contains('busy')", 120)
    c.emulate('mac', 1180, 600, scheme='dark')
    c.settle(2)
    c.send('Emulation.setDeviceMetricsOverride', width=1190, height=620, deviceScaleFactor=1, mobile=False,
           screenWidth=1190, screenHeight=620)
    entered = c.wait_for("document.body.classList.contains('fullscreen')", 10)
    r.check('a window as large as its screen is full screen', entered)
    if entered:
        c.settle(3)
        m = js(c, LAYOUT)
        r.check('in full screen the cell list stays, the status line too, and the tabs keep one row',
                m['sidebar'] is not None and m['status'] is not None
                and m['cellsHide'] is not None and max(m['tabTops']) - min(m['tabTops']) < 12,
                {k: m[k] for k in ('sidebar', 'status', 'cellsHide', 'tabTops')})
        r.check('the Full screen button says Exit full screen',
                js(c, "document.getElementById('fullscreen-btn').textContent") == 'Exit full screen')
        notice = js(c, "document.getElementById('status').textContent")
        c.emulate('mac', 1180, 600, scheme='dark')
        c.wait_for("!document.body.classList.contains('fullscreen')", 10)
        c.settle(2)
        status = js(c, "document.getElementById('status').textContent")
        r.check('leaving full screen takes its notice back', notice.startswith('Full screen')
                and not status.startswith('Full screen'), {'in': notice, 'after': status})
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(2)

    # The status line's history: what it said, with times, newest last; a busy line that only moved on
    # replaces the last.
    # One message a moment, as the page says them: what is written over in the same moment is never seen.
    # Written once the page has nothing in flight, and judged by its own lines: on production a card's
    # "reciprocal synapses of c943…" came between them and the last three were not these (2.109.1).
    c.wait_for("!document.getElementById('status').classList.contains('busy')", 120)
    c.settle(1)
    js(c, """(async () => { const s = document.getElementById('status');
        for (const [t, k] of [['c1: building… 10 %', 'status busy'], ['c1: building… 90 %', 'status busy'],
                              ['c1: drawn with Hybrid', 'status'], ['Viking answered 503', 'status error']]) {
          s.className = k; s.textContent = t; await new Promise((r) => setTimeout(r, 60)); } })()""", wait=True)
    c.settle(1)
    js(c, "document.getElementById('status-history').click()")
    c.settle(1)
    log = js(c, """[...document.querySelectorAll('#status-log .status-log-line')]
        .filter((l) => /c1: (building|drawn)|Viking answered 503/.test(l.textContent)).slice(-4).map((l) => ({
        time: l.querySelector('time').textContent, text: l.textContent, cls: l.className }))""")
    r.check('▴ lists what the status line said, with times: the progress once, the error marked',
            len(log) == 3 and log[0]['text'].endswith('c1: building… 90 %') and log[1]['text'].endswith('drawn with Hybrid')
            and 'error' in log[2]['cls'] and all(re.match(r'^\d\d:\d\d:\d\d$', x['time']) for x in log), log)
    js(c, "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))")
    r.check('Escape closes it', js(c, "document.getElementById('status-log').hidden") is True)
    # The tier's chip opens Settings at Layout.
    js(c, "document.getElementById('tier-chip').click()")
    c.settle(2)
    r.check('the tier\'s chip opens Settings at Layout',
            js(c, "document.querySelector('.tab.active').dataset.view") == 'settings'
            and js(c, "document.activeElement?.id") == 'layout-tier')
    # Last, as its eyes ask for surfaces the held builds never give (a busy status line after).
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    c.emulate('mac', 1190, 620, scheme='dark')
    c.settle(3)
    cell_list_overlay(c, r, ctx, docked)
    c.emulate('mac', 1440, 900)
    js(c, '__release()')


# -- strataexport ------------------------------------------------------------------------------

def strataexport(c: Chrome, r: Report, ctx):
    r.start('strataexport: the Stratification chart\'s gridlines, PDF and workbook')
    labels = """[...document.querySelectorAll('#strata-chart text')].map((t) => t.textContent)
        .filter((t) => /^(INL|GCL|\\d+(\\.\\d+)?)$/.test(t))"""
    asked = "performance.getEntriesByType('resource').filter((e) => e.name.includes('/stratification?')).length"
    boot(c, ctx.url)
    js(c, '__hold()')
    load(c, ctx.second, mesh=False)
    js(c, "document.querySelector('.tab[data-view=\"strata\"]').click()")
    c.wait_for("document.querySelectorAll('#strata-stats-rows td').length > 0", 60)
    shown = js(c, labels)
    r.check('the gridlines run INL, 20, 40, 60, 80, GCL by default',
            shown[:6] == ['INL', '20', '40', '60', '80', 'GCL'], shown)
    before = js(c, asked)
    js(c, """(() => { const t = document.getElementById('strata-ticks'); t.value = '10';
        t.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    shown = js(c, labels)
    r.check('ticks every 10 redraws every 10 %', shown[:11] == ['INL'] + [str(v) for v in range(10, 100, 10)]
            + ['GCL'], shown)
    r.check('without asking the server again', js(c, asked) == before, (before, js(c, asked)))

    js(c, """window.__saved = []; HTMLAnchorElement.prototype.click = function () {
        window.__saved.push({ name: this.download, href: this.href }); }""")
    js(c, "document.getElementById('strata-xlsx').click()")
    c.wait_for('window.__saved.length === 1', 30)
    saved = js(c, """(async () => { const s = window.__saved[0]; const b = await (await fetch(s.href)).arrayBuffer();
        return [s.name, b.byteLength, String.fromCharCode(...new Uint8Array(b.slice(0, 2)))]; })()""", wait=True)
    r.check('Data .xlsx saves the workbook', saved[0] == f'stratification-c{ctx.second}.xlsx'
            and saved[2] == 'PK' and saved[1] > 5000, saved)

    js(c, "document.getElementById('strata-pdf').click()")
    c.settle(2)
    dialog = js(c, """({ open: document.getElementById('strata-pdf-dialog').open,
        stats: document.getElementById('strata-pdf-stats').checked,
        every: document.getElementById('strata-pdf-annotations').checked,
        pages: document.getElementById('strata-pdf-annotation-pages').textContent })""")
    r.check('PDF… asks whether to add the data, the statistics ticked, the annotations not',
            dialog['open'] and dialog['stats'] and not dialog['every'] and 'page' in dialog['pages'], dialog)
    js(c, "document.getElementById('strata-pdf-stats').click()")   # the chart alone
    js(c, "document.getElementById('strata-pdf-create').click()")
    c.wait_for('window.__saved.length === 2', 60)
    pdf = js(c, """(async () => { const s = window.__saved[1]; const b = await (await fetch(s.href)).arrayBuffer();
        const t = new TextDecoder('latin1').decode(new Uint8Array(b));
        return [s.name, (t.match(/\\/Type \\/Page\\b/g) || []).length, t.startsWith('%PDF')]; })()""", wait=True)
    r.check('Create PDF saves the chart alone, one page', pdf[0] == f'stratification-c{ctx.second}.pdf'
            and pdf[1] == 1 and pdf[2], pdf)
    r.check('and the dialog closes, keeping the choice',
            not js(c, "document.getElementById('strata-pdf-dialog').open")
            and js(c, "localStorage.getItem('sbfsem:strata-pdf')") == '{"statistics":false,"annotations":false}')

    boot(c, ctx.url, keep=True)
    r.check('the step is kept across a reload', js(c, "document.getElementById('strata-ticks').value") == '10')
    js(c, '__release()')


# -- twod -------------------------------------------------------------------------------------

def twod(c: Chrome, r: Report, ctx):
    r.start('twod: the 2D box across a reload')

    def state() -> dict:
        return js(c, """(() => { const cam = window.sbfsem.renderer.camera;
            return { box: document.getElementById('opt-2d').checked, ortho: !!cam.isOrthographicCamera,
                     z: +Math.abs(cam.position.z - window.sbfsem.renderer.controls.target.z).toFixed(2) }; })()""")

    boot(c, ctx.url)
    load(c, ctx.cell)
    js(c, "document.getElementById('bar-display').click(); document.getElementById('opt-2d').click()")
    c.settle(3)
    saved = state()
    r.check('ticking 2D turns the view: orthographic, along Z', saved['box'] and saved['ortho'], saved)
    time.sleep(1.0)

    # A reload offers the saved cells; the box follows the view that is there until Restore.
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    shown = state()
    r.check('before Restore the box describes the view that is there, not the saved one',
            not shown['box'], shown)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for('window.sbfsem.renderer.meshes.size === 1', 240)
    c.settle(3)
    after = state()
    r.check('after Restore the view is the saved 2D one', after['ortho'] and after['z'] > 0, after)
    r.check('and the box is ticked, as it was saved', after['box'], after)

    # Discard leaves the default view and an unticked box.
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    js(c, "document.getElementById('restore-no').click()")
    c.settle(2)
    discarded = state()
    r.check('Discard leaves the box unticked: the saved camera is not coming back',
            not discarded['box'], discarded)


# -- sheets -----------------------------------------------------------------------------------

def sheets(c: Chrome, r: Report, ctx):
    r.start('sheets: Undo of a context sheet reaches the stored session')
    boot(c, ctx.url)
    load(c, ctx.cell)
    js(c, "document.getElementById('bar-display').click()")
    js(c, """(() => { const b = document.getElementById('ctx-gcl'); b.checked = true;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    if not c.wait_for('window.sbfsem.renderer.context && window.sbfsem.renderer.context.size > 0', 60):
        r.skip('the GCL sheet', 'this volume has no GCL boundary to load')
        return
    time.sleep(1.0)            # past the history's merge window: the tick is a step of its own
    stored = ("(() => { try { return JSON.parse(localStorage.getItem('sbfsem.session.v1'))"
              ".ui.display.context.gcl; } catch (e) { return String(e); } })()")
    # (Ticking a sheet does not save the session by itself; Undo does, as its last step.)
    js(c, "document.getElementById('undo-btn').click()")
    time.sleep(0.6)
    r.check('Undo unticks the box', js(c, "document.getElementById('ctx-gcl').checked") is False)
    r.check('and hides the sheet', js(c, "[...window.sbfsem.renderer.context.values()].every((o) => !o.visible)"))
    r.check('and the stored session no longer has it', js(c, stored) is False, js(c, stored))


# -- volume -----------------------------------------------------------------------------------

def volume(c: Chrome, r: Report, ctx):
    r.start('volume: leaving a volume leaves its sheets behind')
    boot(c, ctx.url)
    js(c, "document.getElementById('bar-display').click()")
    js(c, """(() => { const b = document.getElementById('ctx-inl'); b.checked = true;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    if not c.wait_for('window.sbfsem.renderer.context && window.sbfsem.renderer.context.size > 0', 60):
        r.skip('the INL sheet', 'this volume has no INL boundary to load')
        return
    r.check('the INL sheet of the first volume is on screen', True)
    js(c, """(() => { const v = document.getElementById('volume'); v.value = %s;
        v.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(ctx.other_source))
    c.settle(3)
    r.check('switching volume takes the sheet off the scene',
            js(c, 'window.sbfsem.renderer.context.size') == 0, js(c, 'window.sbfsem.renderer.context.size'))
    r.check('and unticks its box', js(c, "document.getElementById('ctx-inl').checked") is False)


# -- hold -------------------------------------------------------------------------------------

# Run before the app on the document after `__plantHold` is set, once: the stored session is
# rewritten with Hold ticked, as every build before 2.30.2 stored a session whose page had it ticked.
PLANT_HOLD = """try { if (sessionStorage.getItem('__plantHold')) {
  sessionStorage.removeItem('__plantHold'); window.__planted = 0;
  const keys = []; for (let i = 0; i < localStorage.length; i += 1) keys.push(localStorage.key(i));
  for (const k of keys.filter((k) => k && k.startsWith('sbfsem.session.v1'))) {
    const s = JSON.parse(localStorage.getItem(k)); if (!s || !s.ui || !s.ui.display) continue;
    s.ui.display.hold_limits = true; localStorage.setItem(k, JSON.stringify(s)); window.__planted += 1;
  } } } catch (e) {}"""


def hold(c: Chrome, r: Report, ctx):
    r.start('hold: a load leaves a framing the user chose')

    def camera() -> list[float]:
        return js(c, 'window.sbfsem.renderer.camera.position.toArray()')

    def moved(a, b) -> bool:
        return max(abs(x - y) for x, y in zip(a, b, strict=True)) > 1e-3

    # Without Hold, the first cell loaded frames the scene.
    boot(c, ctx.url)
    before = camera()
    load(c, ctx.cell)
    r.check('a first load frames the scene', moved(before, camera()), (before, camera()))
    # With Hold ticked first, it does not: neither at the end of the load nor when the
    # annotation points of a slow build are first framed.  (loadCells once read the
    # settings template where it meant the Display panel, so Hold was never seen.)
    boot(c, ctx.url)
    js(c, """(() => { document.getElementById('bar-display').click();
        const box = document.getElementById('lim-hold'); box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    before = camera()
    js(c, '__hold()')
    js(c, """(() => { document.getElementById('neuron-id').value = '%d';
        document.getElementById('load-form').requestSubmit(); })()""" % ctx.cell)
    c.wait_for(f'{STATE}.neurons.size === 1', 60)
    c.wait_for("[...window.sbfsem.renderer.points.keys()].some((k) => k.endsWith('|waiting'))", 20)
    r.check('the points of a slow build do not move a held camera', not moved(before, camera()),
            (before, camera()))
    js(c, '__release()')
    c.wait_for('window.sbfsem.renderer.meshes.size === 1', 240)
    c.settle(3)
    r.check('and neither does the cell\'s arrival', not moved(before, camera()), (before, camera()))

    # Hold is the page's, not the session's (2.30.2).  Saved with the session, a Hold ticked once came
    # back on every later load and left each new cell off screen until Reset view (Temporal c162392,
    # 2026-10-22).
    box = "document.getElementById('lim-hold').checked"
    sees = 'window.sbfsem.renderer.seesAnything()'
    stored = ("(() => { try { const d = JSON.parse(localStorage.getItem('sbfsem.session.v1')).ui.display;"
              " return 'hold_limits' in d ? d.hold_limits : 'left out'; } catch (e) { return String(e); } })()")
    second = load(c, ctx.second)            # a load under Hold saves the session with it ticked
    time.sleep(1.0)
    r.check('the session stored in the browser leaves Hold out', js(c, stored) == 'left out', js(c, stored))
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    r.check('after a reload Hold is off, before Restore', js(c, box) is False)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for('window.sbfsem.renderer.meshes.size === 2', 240)
    c.settle(3)
    r.check('and after it', js(c, box) is False)

    # A session stored by a build before 2.30.2 with Hold ticked, as the report's browser held it.
    c.emulate('mac')
    js(c, "sessionStorage.setItem('__keep', '1'); sessionStorage.setItem('__plantHold', '1')")
    c.goto(ctx.url.rstrip('/') + '/', extra_script=CLEAR + PLANT_HOLD)
    js(c, HELPERS)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    r.check('a session stored with Hold ticked', (js(c, 'window.__planted') or 0) > 0, js(c, 'window.__planted'))
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for('window.sbfsem.renderer.meshes.size === 2', 240)
    c.settle(3)
    r.check('is restored with Hold off', js(c, box) is False)
    js(c, f"{row(second, '.unload')}.click()")
    c.wait_for(f'!{STATE}.neurons.has({json.dumps(second)})', 20)
    js(c, """(() => { const R = window.sbfsem.renderer; R.camera.position.set(9e5, 9e5, 9e5);
        R.controls.target.set(9e5 + 1, 9e5, 9e5); R.controls.update(); })()""")
    c.settle(1)
    load(c, ctx.second)
    c.settle(2)
    r.check('so a cell loaded into a view that shows nothing is framed', js(c, sees) is True)


# -- blind ------------------------------------------------------------------------------------

def blind(c: Chrome, r: Report, ctx):
    r.start('blind: a surface landing in a view that shows no cell frames it')
    sees = 'window.sbfsem.renderer.seesAnything()'
    camera = 'window.sbfsem.renderer.camera.position.toArray()'
    away = """(() => { const R = window.sbfsem.renderer; R.camera.position.set(9e5, 9e5, 9e5);
        R.controls.target.set(9e5 + 1, 9e5, 9e5); R.controls.update(); })()"""

    def moved(a, b) -> bool:
        return max(abs(x - y) for x, y in zip(a, b, strict=True)) > 1e-3

    boot(c, ctx.url)
    load(c, ctx.cell)
    c.settle(2)
    r.check('a first load frames the scene', js(c, sees) is True)
    js(c, away)
    c.settle(1)
    r.check('looking away, the view shows nothing', js(c, sees) is False)
    second = load(c, ctx.second)
    # Waited for, not read two frames after the mesh landed: under load the framing came later and the step
    # failed on a tree where it passed alone (2.198.0's full run and a run with visualizations, 2026-12-18).
    c.wait_for(sees, 10)
    r.check('a load into a list that already held a row frames a view that showed nothing',
            js(c, sees) is True, js(c, camera))

    # A view that shows a cell stays where it is: the second cell unloaded and loaded again.
    js(c, f"{row(second, '.unload')}.click()")
    c.wait_for(f'!{STATE}.neurons.has({json.dumps(second)})', 20)
    js(c, """(() => { const R = window.sbfsem.renderer;
        R.camera.position.lerp(R.controls.target, 0.3); R.controls.update(); })()""")
    c.settle(1)
    before = js(c, camera)
    load(c, ctx.second)
    c.settle(2)
    r.check('a view that shows a cell is not moved by a load', not moved(before, js(c, camera)),
            (before, js(c, camera)))

    # Held (Display): a view that shows nothing stays so.
    js(c, """(() => { document.getElementById('bar-display').click();
        const box = document.getElementById('lim-hold'); box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    js(c, f"{row(second, '.unload')}.click()")
    c.wait_for(f'!{STATE}.neurons.has({json.dumps(second)})', 20)
    js(c, away)
    c.settle(1)
    load(c, ctx.second)
    c.settle(2)
    r.check('Hold keeps even a view that shows nothing', js(c, sees) is False)
    js(c, """(() => { const box = document.getElementById('lim-hold'); box.checked = false;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('bar-display').click(); })()""")
    c.settle(1)

    # m, with the focus on the Load button rather than in the canvas, a real key.
    js(c, "document.querySelector('#load-form button[type=submit]').focus()")
    c.key('m')
    c.settle(2)
    r.check('m resets the view with the focus on Load', js(c, sees) is True)
    # Not while typing: the ID box takes the letter.
    js(c, away)
    js(c, "(() => { const b = document.getElementById('neuron-id'); b.value = ''; b.focus(); })()")
    c.key('m')
    c.settle(1)
    r.check('m typed into the ID box is a letter, not a reset',
            js(c, sees) is False and js(c, "document.getElementById('neuron-id').value") == 'm',
            js(c, "document.getElementById('neuron-id').value"))
    js(c, "document.getElementById('neuron-id').value = ''")

    # A build that makes no surface (2.30.2): a cell drawn only as its rings, built empty into a view
    # that shows no cell, is framed on them; only a build with faces framed, and the rings stayed out
    # of sight.  The third cell (never built in this page, so the tab has no surface of it) has every
    # build answered empty here, each fallback's too, so the server builds nothing; it takes its rings
    # from the first cell's display.
    def rings(key: str) -> str:
        return f'window.sbfsem.renderer.discs.has({json.dumps(key)})'

    def ring_view(key: str, layer: str = 'discs') -> str:
        """Whether every corner of the box of a cell's rings (or another `layer`) is in view; null without one."""
        return """(() => { const R = window.sbfsem.renderer; const o = R[%s].get(%s); if (!o) return null;
            R.camera.updateMatrixWorld(); o.updateMatrixWorld(true);
            const b = new (R.bounds.constructor)().setFromObject(o); if (b.isEmpty()) return null;
            const corners = [];
            for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
              const p = R.camera.position.clone().set(x, y, z).project(R.camera); corners.push([p.x, p.y, p.z]); }
            return corners.every(([x, y, z]) => Math.abs(x) <= 1 && Math.abs(y) <= 1 && Math.abs(z) < 1); })()""" \
            % (json.dumps(layer), json.dumps(key))
    js(c, """(() => { for (const r of %s.neurons.values()) r.display = { ...r.display, showDiscs: true };
        const api = window.sbfsem.api; if (!api.__beforeEmpty) api.__beforeEmpty = api.mesh;
        window.__empty = new Set([%d]);
        api.mesh = async (source, id, opts, extra) => (window.__empty.has(id)
          ? { n_faces: 0, n_vertices: 0, vertices: new Float32Array(0), faces: new Uint32Array(0) }
          : api.__beforeEmpty(source, id, opts, extra)); })()""" % (STATE, ctx.third))

    def load_empty(previous: str | None) -> str:
        if previous:
            js(c, f"{row(previous, '.unload')}.click()")
            c.wait_for(f'!{STATE}.neurons.has({json.dumps(previous)})', 20)
        # A load takes its display from the open or selected cell: the first, with its rings on.
        js(c, f'{STATE}.selected = [...{STATE}.neurons.keys()][0]')
        js(c, away)
        c.settle(1)
        key = load(c, ctx.third, mesh=False)
        c.wait_for(rings(key), 60)
        c.settle(2)
        return key

    third = load_empty(None)
    r.check('a build answered empty draws no surface, only the cell\'s rings',
            js(c, rings(third)) and not js(c, f'window.sbfsem.renderer.meshes.has({json.dumps(third)})'),
            js(c, 'window.sbfsem.api.__calls.filter((x) => x.id === %d).length' % ctx.third))
    r.check('and frames a view that showed nothing', js(c, sees) is True)
    r.check('on the cell: its rings are in view', js(c, ring_view(third)) is True, js(c, ring_view(third)))

    # Reset view, m and a viewpoint button frame it too (2.30.3): the scene's bounds left a cell drawn
    # only as its rings out whenever another cell had a surface, shown or hidden, so only the load
    # framed it (2.30.2's frameCell) and Reset view framed the other two.
    surfaces = [js(c, f'[...{STATE}.neurons.keys()][0]'), second]

    def framed_all() -> list:
        return [js(c, ring_view(third))] + [js(c, ring_view(key, 'meshes')) for key in surfaces]

    js(c, away)
    c.settle(1)
    js(c, "document.getElementById('reset-view').click()")
    c.settle(1)
    r.check('Reset view frames the cell drawn only as its rings, and the two surfaces beside it',
            all(x is True for x in framed_all()), framed_all())
    js(c, away)
    js(c, "document.querySelector('#load-form button[type=submit]').focus()")
    c.key('m')
    c.settle(1)
    r.check('so does m', all(x is True for x in framed_all()), framed_all())
    # A viewpoint button fits the scene's bounds when the view was never framed (a fresh page's camera).
    js(c, away)
    js(c, 'window.sbfsem.renderer.framed = false')
    js(c, """document.querySelector('[data-viewpoint="xy1"]').click()""")
    c.settle(1)
    r.check('so does a viewpoint button on a view never framed', all(x is True for x in framed_all()),
            framed_all())
    # The two surfaces hidden: the cell left is framed on its rings alone.  The scene fell back on the
    # hidden surfaces' bounds, since no shown surface or skeleton was left.
    for key in surfaces:
        js(c, f"{row(key, '.vis')}.click()")
    c.settle(1)
    js(c, away)
    js(c, "document.getElementById('reset-view').click()")
    c.settle(1)
    alone = js(c, """(() => { const R = window.sbfsem.renderer; const o = R.discs.get(%s); o.updateMatrixWorld(true);
        const b = new (R.bounds.constructor)().setFromObject(o);
        const ratio = R.bounds.getSize(b.min.clone()).length() / b.getSize(b.min.clone()).length();
        return { contains: R.bounds.containsBox(b), ratio, hidden: %s.map((k) => R.meshes.get(k).visible) }; })()"""
               % (json.dumps(third), json.dumps(surfaces)))
    r.check('with the two surfaces hidden, Reset view frames the rings alone',
            js(c, ring_view(third)) is True and alone['contains'] and alone['ratio'] < 1.05
            and alone['hidden'] == [False, False], alone)
    for key in surfaces:
        js(c, f"{row(key, '.vis')}.click()")
    c.settle(1)

    js(c, """(() => { document.getElementById('bar-display').click();
        const box = document.getElementById('lim-hold'); box.checked = true;
        box.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    load_empty(third)
    r.check('Hold keeps a view that shows nothing when a build is empty too', js(c, sees) is False)
    js(c, """(() => { const box = document.getElementById('lim-hold'); box.checked = false;
        box.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('bar-display').click();
        window.__empty.clear(); window.sbfsem.api.mesh = window.sbfsem.api.__beforeEmpty; })()""")


# -- orbit ------------------------------------------------------------------------------------

def orbit(c: Chrome, r: Report, ctx):
    r.start('orbit: a drag turns the view while cells come in')
    view = 'window.sbfsem.renderer.cameraState()'
    gate_shut = "[...window.sbfsem.renderer.points.keys()].some((k) => k.endsWith('|waiting'))"

    def direction() -> list[float]:
        return js(c, 'window.sbfsem.renderer.camera.getWorldDirection('
                     'window.sbfsem.renderer.camera.position.clone()).toArray()')

    def drag() -> tuple[float, float]:
        """A plain left-drag of 120 px across the viewport, with a real mouse: (degrees turned, expected)."""
        box = js(c, "(() => { const b = window.sbfsem.renderer.webgl.domElement.getBoundingClientRect();"
                    " return [b.left, b.top, b.width, b.height]; })()")
        x, y = box[0] + box[2] * 0.35, box[1] + box[3] * 0.55
        before = direction()
        c.press(x, y)
        for i in range(1, 61):
            c.move(x + i * 2, y, buttons=1)
            time.sleep(0.02)
        c.release(x + 120, y)
        time.sleep(1.2)                       # the glide
        after = direction()
        dot = max(-1.0, min(1.0, sum(a * b for a, b in zip(before, after, strict=True))))
        return math.degrees(math.acos(dot)), 120 / box[3] * 360

    def apart(a, b) -> float:
        """How far apart two camera states are, in µm of position or target (inf for one aimed at nothing)."""
        if not a or not b:
            return 0.0 if not a and not b else float('inf')
        return max(abs(x - y) for x, y in zip(a['position'] + a['target'], b['position'] + b['target'], strict=True))

    # A session in Orthographic view, as the user's workspace of 2026-10-20 was.  A fresh page's
    # camera sits on its own target at the origin; the restore put the saved view back only after
    # the last cell, and until then the cells showed, zoomed and panned, but a drag turned nothing.
    boot(c, ctx.url)
    load(c, ctx.cell)
    js(c, "document.getElementById('ortho').click()")
    c.settle(2)
    drag()                                     # a view of the user's own, saved with the session
    time.sleep(1.0)
    saved = js(c, view)
    r.check('the session is saved in Orthographic view', saved and saved['orthographic'], saved)
    # The microns the view's upper half shows.  Restore put the zoom back while the scene was
    # empty (a 10 µm frustum), the cell's bounds then grew it, and the view came back zoomed
    # in by their ratio (8.9x for c943 beside c21768, 2026-10-22); positions alone never told.
    half = ('(() => { const c = window.sbfsem.renderer.camera;'
            ' return c.isOrthographicCamera ? (c.top - c.bottom) / 2 / c.zoom : null; })()')
    scale = js(c, half)

    def same_scale(now) -> bool:
        return now is not None and abs(now / scale - 1) < 1e-6
    stored = "(() => { try { return JSON.parse(localStorage.getItem('sbfsem.session.v1')).camera; } catch (e) { return null; } })()"
    for touch in (True, False):
        boot(c, ctx.url, keep=True)
        c.wait_for("!document.getElementById('restore-banner').hidden", 30)
        saved = js(c, stored)             # a view turned during the first restore is saved with it
        js(c, '__hold()')
        js(c, "document.getElementById('restore-yes').click()")
        c.wait_for(gate_shut, 30)
        c.settle(3)
        during = js(c, view)
        r.check(f"{'' if touch else 'again: '}while the restore waits on its build, the saved view is up",
                apart(during, saved) < 1e-3, (during, saved))
        now = js(c, half)
        r.check(f"{'' if touch else 'again: '}at the saved scale", same_scale(now), f'{now} µm of {scale}')
        if touch:
            turned, expected = drag()
            r.check('a plain drag turns it', abs(turned - expected) < 3,
                    f'{turned:.1f} degrees of {expected:.0f}')
            mine = js(c, view)
        js(c, '__release()')
        c.wait_for('window.sbfsem.renderer.meshes.size === 1', 240)
        c.settle(3)
        end = js(c, view)
        if touch:
            r.check('and the restore\'s end leaves the turned view',
                    apart(end, mine) < 0.5 and apart(end, saved) > 1, f'{apart(end, mine):.3f} µm from it')
        else:
            r.check('untouched, the restore ends on the saved view', apart(end, saved) < 1e-3, (end, saved))
        now = js(c, half)
        r.check(f"{'' if touch else 'again: '}and at the saved scale when the cell is in", same_scale(now),
                f'{now} µm of {scale}')

    # A first load: the waiting points frame the view early, a drag turns it, and the load's
    # framing at its end does not throw the turn away.
    boot(c, ctx.url)
    js(c, '__hold()')
    js(c, """(() => { document.getElementById('neuron-id').value = '%d';
        document.getElementById('load-form').requestSubmit(); })()""" % ctx.cell)
    c.wait_for(gate_shut, 30)
    c.settle(3)
    turned, expected = drag()
    r.check('a first load: a drag turns the view while the build waits', abs(turned - expected) < 3,
            f'{turned:.1f} degrees of {expected:.0f}')
    mine = js(c, view)
    js(c, '__release()')
    c.wait_for('window.sbfsem.renderer.meshes.size === 1', 240)
    c.settle(3)
    end = js(c, view)
    r.check('and the load\'s end leaves the turned view', apart(end, mine) < 0.5, f'{apart(end, mine):.3f} µm from it')


# -- keys -------------------------------------------------------------------------------------

def keys(c: Chrome, r: Report, ctx):
    r.start('keys: Ctrl+Z')
    boot(c, ctx.url)
    load(c, ctx.cell)
    time.sleep(1.0)
    steps = js(c, 'window.sbfsem.history().undo.length')
    r.check('the history has steps to undo', steps >= 2, steps)

    def press(focus: str | None, repeat: bool) -> None:
        # The app asks what has the focus, not where the event was sent.
        js(c, "(%s)" % (f"document.querySelector({json.dumps(focus)}).focus()" if focus
                        else "document.activeElement && document.activeElement.blur()"))
        js(c, """(document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown',
            { key: 'z', ctrlKey: true, bubbles: true, cancelable: true, repeat: %s }))"""
           % ('true' if repeat else 'false'))
        time.sleep(0.6)

    press('#neuron-id', False)
    r.check('in a text box Ctrl+Z is the box\'s', js(c, 'window.sbfsem.history().undo.length') == steps)
    press(None, True)
    r.check('a held key is not a step', js(c, 'window.sbfsem.history().undo.length') == steps)
    press(None, False)
    c.wait_for('window.sbfsem.history().undo.length < %d' % steps, 30)
    r.check('and a press is one', js(c, 'window.sbfsem.history().undo.length') == steps - 1,
            js(c, 'window.sbfsem.history().undo.length'))


# -- viking -----------------------------------------------------------------------------

# Chrome hands every viking:// or viking-test:// launch it lets through to the operating system,
# and on a Mac with Parallels' shared Windows apps that starts Viking in the VM: the run of
# 2026-12-11 14:05 booted it and began a ClickOnce update.  So by default the launch page reads
# its links with a stand-in scheme (STAND_IN + 'viking://...') that no program answers: each
# launch is still a navigation the page asks for (Page.frameRequestedNavigation) and still meets
# Chrome's rule, one launch per input ("Not allowed to launch ... because a user gesture is
# required"), and one Chrome lets through ends there: "Failed to launch ... because the scheme
# does not have a registered handler", with nothing handed on (measured, Chrome for Testing 148).
# Behind that, a guard in every document stops a navigation to the real schemes before Chrome
# sees it, and the profile has no "Always allow" for them, so one that got past both would first
# meet Chrome's "Open Viking?" question, which in headless Chrome nobody answers (why the real
# run seeds the profile).  --launch-real-viking hands the real links over, as before.
REAL_SCHEMES = ('viking', 'viking-test')
STAND_IN = 'x-sbfsem-check-'

# In the launch page, before its own script: `main.dataset.target` and `.thenTarget` read with the
# stand-in schemes; the page's code and the server's links are otherwise as served.
STAND_IN_LINKS = r"""
(() => {
  const swap = (v) => (typeof v === 'string' ? v.replace(/^(viking(?:-test)?):/i, '%s$1:') : v);
  const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'dataset');
  Object.defineProperty(HTMLElement.prototype, 'dataset', { ...own, get() {
    return new Proxy(own.get.call(this), { get: (map, key) => swap(Reflect.get(map, key)) });
  } });
})();
""" % STAND_IN

# In every document of a run that hands nothing over: a navigation to the real schemes is
# cancelled in the page, so Chrome never sees it, and named on the console (REAL_STOPPED).  It
# covers location.replace, location.href and a link's click; not a frame's own first load,
# which the launch page does not use.
REAL_STOPPED = 'check_app stopped a launch of '
REAL_LAUNCH_GUARD = r"""
(() => {
  if (!window.navigation) return;
  navigation.addEventListener('navigate', (event) => {
    if (!/^viking(-test)?:/i.test(event.destination.url)) return;
    event.preventDefault();
    console.error(%s + event.destination.url);
  });
})();
""" % json.dumps(REAL_STOPPED)

# The real links that reached the browser, or the guard, before launch_page cleared the events.
REAL_SEEN: list[str] = []

# The launch tab waits 6 s for the focus to leave before it says nothing answered; the check
# shortens every timer of 5 s or more so a launch page can be walked through in a second.
FAST_WAIT = ("(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) =>"
             " st(f, ms >= 5000 ? ms / 20 : ms, ...a); })();")

# The app's window.open, replaced by a recorder: the launch tab is the page under test in the first
# half and a popup the check cannot see in the second.
SPY_OPEN = r"""
(() => {
  window.__opened = [];
  window.open = (url, name) => {
    const entry = { url, name, href: null };
    window.__opened.push(entry);
    return { location: { set href(v) { entry.href = v; } }, close() { entry.closed = true; } };
  };
})();
"""

# Holds each answer of /api/health until the check opens its gate (`window.__gates[i].open()`), so a
# request can be kept in flight across a click: the busy tracker's "ready" at its end is what wiped
# a flared status message (the freshness check a load starts, 2.12.0 and before).
GATE_HEALTH = r"""
(() => {
  if (window.__gates) return;
  window.__gates = [];
  const plain = window.fetch;
  window.fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    if (!url.startsWith('/api/health')) return plain(input, init);
    let open;
    const gate = new Promise((resolve) => { open = resolve; });
    const entry = { open, done: false };
    window.__gates.push(entry);
    return plain(input, init).then(async (response) => { await gate; entry.done = true; return response; });
  };
})();
"""
HEALTH = "void window.sbfsem.api.health().catch(() => {})"
STATUS = "document.getElementById('status').textContent"

MEMORY = 'sbfsem.vikingClients'
CHOICE = 'sbfsem.vikingChoice'


def quiet(c: Chrome, expression: str):
    """Evaluate without the gesture `Chrome.ev` claims: a page that has been given one launches
    what Chrome would otherwise refuse, and the launch tab's first launch would be a question
    headless Chrome on macOS cannot show, ending all input to the page."""
    done = c.send('Runtime.evaluate', expression=expression, returnByValue=True, userGesture=False)
    if 'exceptionDetails' in done:
        raise RuntimeError(json.dumps(done['exceptionDetails'])[:600])
    return done['result'].get('value')


def quiet_wait(c: Chrome, expression: str, seconds: float = 10.0) -> bool:
    end = time.time() + seconds
    while time.time() < end:
        if quiet(c, expression):
            return True
        time.sleep(0.1)
    return False


def as_given(url: str) -> str:
    """A launched link as the page was given it: its own scheme back in place of the stand-in."""
    return url[len(STAND_IN):] if url.startswith(STAND_IN) else url


def launches(c: Chrome, prefix: str = 'viking') -> list[str]:
    """The external-protocol links the page asked the browser to open, in order, as the page was given them."""
    quiet(c, '0')           # events are read while a command waits for its answer
    return [url for url in (as_given(e['params']['url']) for e in c.events
                            if e.get('method') == 'Page.frameRequestedNavigation') if url.startswith(prefix)]


def console_lines(c: Chrome, has: str) -> list[str]:
    """Chrome's own lines, links as launched (the stand-ins show)."""
    quiet(c, '0')
    return [e['params']['entry'].get('text', '') for e in c.events
            if e.get('method') == 'Log.entryAdded' and has in e['params']['entry'].get('text', '')]


def refusals(c: Chrome) -> list[str]:
    """Chrome's refusals of a launch with no input since the last one."""
    return console_lines(c, 'Not allowed to launch')


def no_program(c: Chrome) -> list[str]:
    """The launches Chrome let through and found no program for (a stand-in's end)."""
    return console_lines(c, 'does not have a registered handler')


def real_links(c: Chrome) -> list[str]:
    """viking:// and viking-test:// links the browser was asked to open, or the guard stopped."""
    quiet(c, '0')
    found = []
    for e in c.events:
        if e.get('method') == 'Page.frameRequestedNavigation':
            if e['params']['url'].split(':', 1)[0].lower() in REAL_SCHEMES:
                found.append(e['params']['url'])
        elif e.get('method') == 'Runtime.consoleAPICalled':
            said = ' '.join(str(a.get('value', '')) for a in e['params'].get('args', []))
            if said.startswith(REAL_STOPPED):
                found.append('stopped: ' + said[len(REAL_STOPPED):])
    return found


def scheme_handlers(schemes) -> dict | None:
    """The program macOS would open each scheme's links with (None: no program), from LaunchServices,
    read only; None where it cannot be asked (not macOS)."""
    if sys.platform != 'darwin':
        return None
    script = ("ObjC.import('AppKit'); function run(argv) { return JSON.stringify(argv.map((s) => {"
              " const app = $.NSWorkspace.sharedWorkspace.URLForApplicationToOpenURL($.NSURL.URLWithString(s + '://'));"
              " return app.isNil() ? null : ObjC.unwrap(app.path); })); }")
    try:
        done = subprocess.run(['osascript', '-l', 'JavaScript', '-e', script, *schemes],
                              capture_output=True, text=True, timeout=30, check=True)
        return dict(zip(schemes, json.loads(done.stdout), strict=True))
    except (OSError, subprocess.SubprocessError, ValueError):
        return None


def memory_of(c: Chrome) -> dict:
    return json.loads(quiet(c, "localStorage.getItem(%s) || '{}'" % json.dumps(MEMORY)))


def head_of(c: Chrome) -> str:
    return quiet(c, "document.getElementById('head') ? document.getElementById('head').textContent : ''")


def visible(c: Chrome, ident: str) -> bool:
    return bool(quiet(c, "(() => { const e = document.getElementById(%s); return !!e && !e.classList.contains('hide')"
                         " && e.getBoundingClientRect().height > 0; })()" % json.dumps(ident)))


def launch_page(c: Chrome, ctx, query: str) -> None:
    """Open the launch tab's page in this tab, as Windows, with its waits shortened.

    The page is reached by a script with no gesture.  Chrome lets through one launch per input,
    whatever the time since the page loaded: the first launch of a fresh browser passes, and
    each later one without a real click since the last is refused ("a user gesture is
    required").  The page cannot tell: no program takes the focus either way.  Unless
    --launch-real-viking, its links are the stand-ins (STAND_IN_LINKS), so the one Chrome lets
    through reaches no program.
    """
    c.emulate('windows')
    c.send('Emulation.setFocusEmulationEnabled', enabled=True)     # a headless page has no focus to lose
    base = ctx.url.rstrip('/')
    c.send('Page.navigate', url=f'{base}/api/build')
    quiet_wait(c, "document.readyState === 'complete'", 20)
    links = '' if ctx.launch_real_viking else STAND_IN_LINKS
    ident = c.send('Page.addScriptToEvaluateOnNewDocument', source=CLEAR + FAST_WAIT + links)['identifier']
    REAL_SEEN.extend(real_links(c))
    c.events.clear()
    target = f'{base}/open-in-viking?volume={ctx.source}&location=769111&page=1&{query}'
    quiet(c, f'location.href = {json.dumps(target)}')
    if not quiet_wait(c, "document.readyState === 'complete' && !!document.getElementById('head')", 20):
        raise RuntimeError('the launch page did not load')
    c.send('Page.removeScriptToEvaluateOnNewDocument', identifier=ident)


def viking(c: Chrome, r: Report, ctx):
    r.start('viking: the launch tab, and Viking Test')
    if ctx.launch_real_viking:
        handlers = scheme_handlers(REAL_SCHEMES) or {}
        print('--launch-real-viking: the launch tab\'s links go to the real programs: '
              + '; '.join(f'{s}:// opens {handlers.get(s) or "no program known"}' for s in REAL_SCHEMES))
        viking_launch_tab(c, r, ctx)
    else:
        stand_ins = [STAND_IN + s for s in REAL_SCHEMES]
        handlers = scheme_handlers(stand_ins)
        if handlers is None:
            print('(not asked which program answers the stand-in links: not macOS; Chrome asks before '
                  'starting one, and no one answers)')
        taken = {s: p for s, p in (handlers or {}).items() if p}
        if taken:       # someone registered the made-up schemes: a launch could start that program
            r.skip("the launch tab's checks", 'a program answers the stand-in links, so a launch could '
                   f'start it: {taken}; --launch-real-viking runs them with the real links')
        else:
            viking_launch_tab(c, r, ctx)
    viking_menu(c, r, ctx)


def viking_launch_tab(c: Chrome, r: Report, ctx):
    # -- the launch tab ----------------------------------------------------------------------
    launch_page(c, ctx, 'client=viking&then=test')
    r.check('the signed link is launched as the page loads', bool(launches(c)), launches(c))
    quiet_wait(c, "document.getElementById('head').textContent.includes('did not open')", 15)
    r.check('nothing answered it: the same message as ever', head_of(c) == 'Viking did not open.', head_of(c))
    r.check('Viking Test is offered, not started: only viking:// was launched',
            [u.split('://')[0] for u in launches(c)] == ['viking'], launches(c))
    r.check('the offer is a button that names it', visible(c, 'other') and
            js(c, "document.getElementById('tryOther').textContent") == 'Open in Viking Test')
    r.check('the installer link is still the signed Viking\'s', visible(c, 'install') and
            'Viking-win-Setup.exe' in js(c, "document.getElementById('installLink').href"))
    memory = memory_of(c)
    r.check('the signed Viking is remembered as not answering',
            memory.get('absent', {}).get('viking', 0) > 0 and memory.get('seen', {}).get('viking') == 0, memory)

    box = quiet(c, "(() => { const b = document.getElementById('tryOther').getBoundingClientRect();"
                   " return [b.left + b.width / 2, b.top + b.height / 2]; })()")
    # The rule this design stands on, in this Chrome: one launch per input, however long the page
    # has been open.  The page's own launch has had it, so a script's launch now is refused (as the
    # page's timer would be), and a click's is not.
    timer = ('' if ctx.launch_real_viking else STAND_IN) + 'viking-test://by-a-timer'
    quiet(c, 'location.replace(%s)' % json.dumps(timer))
    time.sleep(0.2)
    r.check('a launch a script starts with no gesture is refused ("a user gesture is required")',
            len(refusals(c)) == 1 and 'by-a-timer' in refusals(c)[0], refusals(c))
    c.press(box[0], box[1])                                         # a real click: a gesture
    c.release(box[0], box[1])
    time.sleep(0.4)
    # Let through: handed to Viking Test with --launch-real-viking; otherwise Chrome looked for a
    # program for the stand-in and found none.
    r.check('a click on the button launches viking-test:// and Chrome lets it through',
            any(u.startswith('viking-test://open?volumeName=') for u in launches(c))
            and len(refusals(c)) == 1 and (ctx.launch_real_viking or any(
                f"'{STAND_IN}viking-test://open?volumeName=" in line for line in no_program(c))),
            (launches(c), refusals(c), no_program(c)))
    quiet(c, "window.dispatchEvent(new Event('blur'))")             # the program takes the focus
    r.check('and when it answers, the page says it was handed to Viking Test',
            head_of(c) == 'Handed to Viking Test.', head_of(c))
    memory = memory_of(c)
    r.check('Viking Test is remembered as the one that answers',
            memory.get('seen', {}).get('test', 0) > 0 and memory.get('last') == 'test'
            and memory.get('absent', {}).get('test') == 0 and memory.get('absent', {}).get('viking', 0) > 0, memory)

    launch_page(c, ctx, 'client=test')
    r.check('a link for Viking Test is viking-test://, launched as the page loads',
            [u.split('://')[0] for u in launches(c)] == ['viking-test'], launches(c))
    quiet(c, "window.dispatchEvent(new Event('blur'))")
    r.check('handed over: no offer of another program', head_of(c) == 'Handed to Viking Test.'
            and not visible(c, 'other'), head_of(c))
    launch_page(c, ctx, 'client=viking')
    quiet_wait(c, "document.getElementById('head').textContent.includes('did not open')", 15)
    r.check('with no other program to offer, the message stands alone',
            head_of(c) == 'Viking did not open.' and not visible(c, 'other'), head_of(c))
    c.send('Page.navigate', url=f"{ctx.url.rstrip('/')}/open-in-viking?volume={ctx.source}&page=1&client=beta")
    r.check('a program it does not know is refused in words',
            quiet_wait(c, "document.body && document.body.innerText.includes('Unknown Viking client')", 10))
    if not ctx.launch_real_viking:
        real = REAL_SEEN + real_links(c)
        r.check('and no program was started: Chrome was given the stand-ins, never a viking:// or viking-test:// link',
                not real, real)


def viking_menu(c: Chrome, r: Report, ctx):
    # -- the menu ----------------------------------------------------------------------------
    c.emulate('windows')
    c.goto(ctx.url, extra_script=CLEAR + SPY_OPEN)
    key = load(c, ctx.cell)
    js(c, HELPERS)

    def menu_labels() -> list[str]:
        js(c, """(() => { const head = %s; const box = head.getBoundingClientRect();
            head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
              clientX: box.left + 40, clientY: box.top + 8 })); })()""" % row(key, '.neuron-head'))
        return js(c, "[...document.querySelectorAll('#ctx-menu .ctx-item')].map((e) => e.textContent.trim())")

    def close_menu() -> None:
        js(c, "document.getElementById('ctx-menu') && document.getElementById('ctx-menu').remove()")

    def hrefs() -> list[str]:
        return js(c, 'window.__opened.map((o) => o.href)')

    def store(local: dict | None = None, session: str | None = None) -> None:
        js(c, "(() => { localStorage.removeItem(%s); sessionStorage.removeItem(%s); %s %s window.__opened.length = 0; })()"
           % (json.dumps(MEMORY), json.dumps(CHOICE),
              "localStorage.setItem(%s, %s);" % (json.dumps(MEMORY), json.dumps(json.dumps(local))) if local else '',
              "sessionStorage.setItem(%s, %s);" % (json.dumps(CHOICE), json.dumps(session)) if session else ''))

    def seen(*who: str) -> dict:
        now = int(time.time() * 1000)
        return {'seen': {'viking': now if 'viking' in who else 0, 'test': now if 'test' in who else 0},
                'absent': {'viking': 0, 'test': 0}, 'last': who[-1] if who else None}

    def clicked_open_in_viking() -> list[str]:
        menu_item(c, key, 'Open in Viking')
        c.wait_for('window.__opened.length > 0 && window.__opened.at(-1).href', 15) or time.sleep(0.5)
        return hrefs()

    labels = menu_labels()
    r.check('the menu has Open in Viking and, on Windows, Choose Viking client…',
            'Open in Viking' in labels and 'Choose Viking client…' in labels, labels)
    close_menu()

    store()
    got = clicked_open_in_viking()
    r.check('nothing known: the signed Viking first, Viking Test behind it',
            len(got) == 1 and 'client=viking' in got[0] and 'then=test' in got[0], got)

    store(seen('test'))
    got = clicked_open_in_viking()
    r.check('only Viking Test has answered: it is used without asking',
            len(got) == 1 and 'client=test' in got[0] and 'then=viking' in got[0]
            and js(c, 'document.getElementById("ctx-menu") === null'), got)

    store(seen('viking', 'test'))
    menu_item(c, key, 'Open in Viking')
    time.sleep(0.4)
    title = js(c, "(() => { const t = document.querySelector('#ctx-menu .ctx-title'); return t ? t.textContent : null; })()")
    rows = js(c, "[...document.querySelectorAll('#ctx-menu .ctx-item')].map((e) => e.textContent.trim())")
    r.check('both have answered: the first open of the session asks which',
            title == 'Open in which Viking?' and rows == ['Viking', 'Viking Test'] and hrefs() == [], (title, rows, hrefs()))
    js(c, "[...document.querySelectorAll('#ctx-menu .ctx-item')].find((e) => e.textContent.trim() === 'Viking Test').click()")
    c.wait_for('window.__opened.length > 0 && window.__opened[0].href', 15)
    got = hrefs()
    r.check('the answer is used and kept for the session',
            len(got) == 1 and 'client=test' in got[0] and js(c, "sessionStorage.getItem(%s)" % json.dumps(CHOICE)) == 'test', got)
    got = clicked_open_in_viking()
    r.check('the next open of the session does not ask again',
            len(got) == 2 and 'client=test' in got[1] and js(c, 'document.getElementById("ctx-menu") === null'), got)

    store(seen('viking'))
    menu_item(c, key, 'Choose Viking client…')
    time.sleep(0.4)
    r.check('Choose Viking client… asks even when only one has answered',
            js(c, "(() => { const t = document.querySelector('#ctx-menu .ctx-title'); return t && t.textContent; })()")
            == 'Open in which Viking?')
    js(c, "[...document.querySelectorAll('#ctx-menu .ctx-item')].find((e) => e.textContent.trim() === 'Viking Test').click()")
    c.wait_for('window.__opened.length > 0 && window.__opened[0].href', 15)
    got = hrefs()
    r.check('and the pick opens there, with the other behind it',
            len(got) == 1 and 'client=test' in got[0] and 'then=viking' in got[0], got)
    got = clicked_open_in_viking()
    r.check('then the plain item follows the pick', len(got) == 2 and 'client=test' in got[1], got)

    # -- not Windows: nothing changes ------------------------------------------------------------
    c.emulate('mac')
    c.goto(ctx.url, extra_script=CLEAR + SPY_OPEN)
    key = load(c, ctx.cell)
    labels = menu_labels()
    r.check('off Windows there is no client to choose', 'Open in Viking' in labels and 'Choose Viking client…' not in labels, labels)
    close_menu()
    # A request in flight across the click, ending under the flare: its "ready" took the line.
    js(c, GATE_HEALTH)
    js(c, HEALTH)
    c.wait_for('window.__gates.length === 1', 5)
    menu_item(c, key, 'Open in Viking')
    time.sleep(0.3)
    js(c, 'window.__gates[0].open()')
    c.wait_for('window.__gates[0].done', 5)
    time.sleep(0.2)
    r.check('and Open in Viking says it can only be run on Windows, opening nothing',
            js(c, 'window.__opened.length') == 0 and 'can only be run on Windows' in js(c, STATUS),
            js(c, STATUS))
    js(c, HEALTH)
    c.wait_for('window.__gates.length === 2', 5)
    time.sleep(0.2)
    r.check('a request started under the flare does not take the line either',
            'can only be run on Windows' in js(c, STATUS), js(c, STATUS))
    r.check('once the flare has been read (4 s), work still going on takes the line back',
            c.wait_for(f"{STATUS} === 'working…'", 6), js(c, STATUS))
    js(c, 'window.__gates[1].open()')
    r.check('and its end says "ready" as ever', c.wait_for(f"{STATUS} === 'ready'", 5), js(c, STATUS))


# -- Outline detail: typed, estimated, fitted per cell ------------------------------------

# Records every estimate asked for and every mesh requested, and holds back the mesh
# requests of the cells in `__holdIds` (a big cell's build is checked by what was asked
# for, not waited for).
VOXEL_SPY = r"""
(() => {
  const api = window.sbfsem.api;
  if (api.__estimates) return;
  api.__estimates = [];
  api.__meshes = [];
  window.__holdIds = new Set();
  const estimate = api.renderEstimate;
  api.renderEstimate = (source, id, opts, extra) => {
    api.__estimates.push({ id, pixel: opts.pixel_size_um, method: opts.method });
    return estimate(source, id, opts, extra);
  };
  const mesh = api.mesh;
  api.mesh = async (source, id, opts, extra) => {
    api.__meshes.push({ id, pixel: opts.pixel_size_um, method: opts.method, voxel2: opts.voxel2_um,
                        pathway: opts.pathway });
    if (window.__holdIds.has(id)) await new Promise(() => {});
    return mesh(source, id, opts, extra);
  };
})();
"""


def type_into(c: Chrome, target: str, text: str, gap: float = 0.08) -> None:
    """Type `text` into the box `target` (a JavaScript expression), one character at a time, as a
    person does: the box is focused and emptied first, and each character is an input event."""
    js(c, "(() => { const b = %s; b.focus(); b.select(); })()" % target)
    for ch in text:
        c.send('Input.insertText', text=ch)
        time.sleep(gap)


def press_key(c: Chrome, target: str, key: str) -> None:
    """A key on the box `target`, focused first (Enter, Escape, ArrowUp ...)."""
    js(c, "%s.focus()" % target)
    c.key(key)


def select_only(c: Chrome, keys: list[str]) -> None:
    js(c, """(() => { const s = window.sbfsem.state; const want = new Set(%s);
        for (const k of [...s.neurons.keys()]) {
          if (s.selection.has(k) !== want.has(k)) document.querySelector(`.neuron-item[data-key="${k}"] .sel`).click();
        } })()""" % json.dumps(keys))
    c.settle(2)


def set_control(c: Chrome, ident: str, value: str) -> None:
    js(c, """(() => { const s = document.getElementById(%s); s.value = %s;
        s.dispatchEvent(new Event('input', { bubbles: true }));
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (json.dumps(ident), json.dumps(value)))
    c.settle(2)


BOX = "document.getElementById('pixel-size')"
CHIP = "document.getElementById('cost-chip')"


def chip_settled(c: Chrome, seconds: float = 90) -> dict:
    c.wait_for(f"{CHIP}.textContent !== '≈ …'", seconds)
    c.settle(2)
    return js(c, f"({{ text: {CHIP}.textContent, cls: {CHIP}.className, help: {CHIP}.dataset.help }})")


def voxel(c: Chrome, r: Report, ctx):
    r.start('voxel: a size typed into the Voxel box, the estimate beside it, a size that fits each cell')
    boot(c, ctx.url)
    js(c, VOXEL_SPY)
    small = load(c, ctx.cell)
    select_only(c, [small])
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), document.querySelector('[data-level-pick]:last-child').click())")
    set_control(c, 'render-method', 'closedcurve')
    chip = chip_settled(c)
    r.check('the chip shows the server\'s estimate for an outline method',
            ' tri · ' in chip['text'] and 'as the server estimates it' in chip['help'], chip)
    r.check('the list beside the box is a select of the named sizes, the box a text box',
            js(c, f"[{BOX}.tagName, {BOX}.type, document.getElementById('pixel-size-menu').tagName]")
            == ['INPUT', 'text', 'SELECT'])

    # Typing: one estimate for the size typed last, not one a keystroke.
    asked = js(c, 'window.sbfsem.api.__estimates.length')
    type_into(c, BOX, '0.032')
    time.sleep(1.5)
    typed = js(c, 'window.sbfsem.api.__estimates.slice(%d)' % asked)
    r.check('typing a size asks the server once, for the size typed, before Enter',
            [e['pixel'] for e in typed] == [0.032], typed)
    press_key(c, BOX, 'Enter')
    shown = js(c, f"[{BOX}.value, document.getElementById('pixel-size-menu').value]")
    r.check('Enter sets it: the box shows it, the list names none', shown == ['0.032', ''], shown)
    chip = chip_settled(c)
    r.check('the chip follows', '0.032 µm' in chip['help'], chip['help'][:200])

    type_into(c, BOX, 'abc')
    press_key(c, BOX, 'Enter')
    back = js(c, f"[{BOX}.value, {BOX}.classList.contains('invalid')]")
    r.check('a size it cannot read goes back to the one set, marked', back == ['0.032', True], back)
    type_into(c, BOX, '0.07')
    press_key(c, BOX, 'Escape')
    r.check('Escape puts the size back', js(c, f'{BOX}.value') == '0.032', js(c, f'{BOX}.value'))
    type_into(c, BOX, '0.002')
    js(c, f'{BOX}.blur()')
    c.settle(2)
    r.check('leaving the box with a size under the floor goes back too',
            js(c, f'{BOX}.value') == '0.032', js(c, f'{BOX}.value'))
    press_key(c, BOX, 'ArrowUp')
    stepped = js(c, f"[{BOX}.value, document.getElementById('pixel-size-menu').value]")
    r.check('ArrowUp steps to the next named size', stepped == ['0.05', '0.05'], stepped)

    # A big traced cell at a size past its limits: built at the finest that fits it, said so;
    # the small cell beside it keeps the size it was given.
    big = load(c, ctx.big, ctx.big_source)
    js(c, 'window.__holdIds.add(%d)' % ctx.big)
    select_only(c, [small, big])
    set_control(c, 'render-method', 'closedcurve')
    type_into(c, BOX, '0.012')
    press_key(c, BOX, 'Enter')
    chip = chip_settled(c, 180)
    r.check('the chip is red for a size past a cell\'s limit, and says which', 'over' in chip['cls']
            and 'too fine' in chip['text'] and 'Finest size that fits' in chip['help'], chip)
    # Asked with the options the app sends (Join gaps at the viewer's 5 um, which costs memory).
    estimate = js(c, """window.sbfsem.api.renderEstimate('%s', %d, { method: 'closedcurve', pixel_size_um: 0.012,
                  curve_tie_um: 5 })""" % (ctx.big_source, ctx.big), wait=True)
    r.check('the server names the finest size that fits the big cell', estimate['over'] and estimate['finest_um']
            and estimate['finest_um'] > 0.012, {k: estimate.get(k) for k in ('over', 'finest_um', 'binding', 'faces')})
    first = js(c, 'window.sbfsem.api.__meshes.length')
    x, y, *_ = c.center('#apply-selected')
    c.click(x, y)
    c.wait_for('window.sbfsem.api.__meshes.slice(%d).some((m) => m.id === %d)' % (first, ctx.big), 240)
    asked = js(c, 'window.sbfsem.api.__meshes.slice(%d)' % first)
    big_asked = [m['pixel'] for m in asked if m['id'] == ctx.big]
    small_asked = [m['pixel'] for m in asked if m['id'] != ctx.big]
    r.check('the big cell is built at the finest size that fits it', big_asked == [estimate['finest_um']],
            asked)
    r.check('the small cell keeps the size asked for', small_asked == [0.012], asked)
    c.wait_for("!document.getElementById('render-notice').hidden", 10)
    note = js(c, """[document.getElementById('render-notice-title').textContent,
        document.getElementById('render-notice-text').textContent]""")
    r.check('a notice names the cell and its size', ('%g' % estimate['finest_um']) in note[0]
            and f'c{ctx.big}' in note[1] and '0.012 →' in note[1], note)
    r.check('the box keeps the size asked for, the cells being at two sizes',
            js(c, f'{BOX}.value') == '0.012', js(c, f'{BOX}.value'))
    rendered = js(c, """Object.fromEntries([...window.sbfsem.state.neurons.values()].map(
        (n) => [n.id, n.render.pixel_size_um]))""")
    r.check('each cell holds the size it is built at', rendered.get(str(ctx.big)) == estimate['finest_um']
            and rendered.get(str(ctx.cell)) == 0.012, rendered)

    # The big cell alone: one size for every selected cell, so the box shows it.
    boot(c, ctx.url)
    js(c, VOXEL_SPY)
    big = load(c, ctx.big, ctx.big_source)
    js(c, 'window.__holdIds.add(%d)' % ctx.big)
    select_only(c, [big])
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), document.querySelector('[data-level-pick]:last-child').click())")
    set_control(c, 'render-method', 'closedcurve')
    type_into(c, BOX, '0.012')
    press_key(c, BOX, 'Enter')
    chip_settled(c, 180)
    x, y, *_ = c.center('#apply-selected')
    c.click(x, y)
    c.wait_for('window.sbfsem.api.__meshes.some((m) => m.id === %d && m.method === "closedcurve")' % ctx.big, 240)
    c.settle(2)
    r.check('one cell coarsened alone: the box shows the size it is built at',
            js(c, f'{BOX}.value') == ('%g' % estimate['finest_um']), js(c, f'{BOX}.value'))

    # The compare pane's form is the same control, with the same estimate.
    boot(c, ctx.url)
    js(c, VOXEL_SPY)
    small = load(c, ctx.cell)
    js(c, "document.querySelector('.tab[data-view=\"compare\"]').click()")
    c.settle(3)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(small))
    js(c, "window.sbfsem.compare.panes[0].optsButton.click()")
    c.settle(2)
    pane_box = "document.querySelector('#panel-compare-options [data-key=\"pixel_size_um\"] input')"
    js(c, """(() => { const m = document.querySelector('#panel-compare-options [data-key="method"] select');
        m.value = 'closedcurve'; m.dispatchEvent(new Event('input', { bubbles: true }));
        m.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    type_into(c, pane_box, '0.03')
    press_key(c, pane_box, 'Enter')
    pane_chip = "document.querySelector('#panel-compare-options .cost-chip')"
    c.wait_for(f"{pane_chip}.textContent !== '≈ …'", 90)
    c.settle(2)
    got = js(c, f"""({{ box: {pane_box}.value, chip: {pane_chip}.textContent,
        help: {pane_chip}.dataset.help,
        layer: window.sbfsem.compare.panes[0].layers[0].config.options.pixel_size_um }})""")
    r.check('Render compare: a size typed into a pane\'s form is the layer\'s, with the estimate',
            got['box'] == '0.03' and got['layer'] == 0.03 and ' tri · ' in got['chip']
            and '0.03 µm' in got['help'], {k: (v[:120] if isinstance(v, str) else v) for k, v in got.items()})

    # And a layer too fine for its cell is built at the finest size that fits it.
    js(c, "document.querySelector('.tab[data-view=\"render\"]').click()")
    big = load(c, ctx.big, ctx.big_source)
    js(c, 'window.__holdIds.add(%d)' % ctx.big)
    js(c, "document.querySelector('.tab[data-view=\"compare\"]').click()")
    c.settle(2)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(big))
    c.settle(2)
    js(c, "window.sbfsem.compare.panes[0].optsButton.getAttribute('aria-expanded') === 'true'"
          " || window.sbfsem.compare.panes[0].optsButton.click()")
    js(c, """(() => { const m = document.querySelector('#panel-compare-options [data-key="method"] select');
        m.value = 'closedcurve'; m.dispatchEvent(new Event('input', { bubbles: true }));
        m.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    type_into(c, pane_box, '0.012')
    press_key(c, pane_box, 'Enter')
    first = js(c, 'window.sbfsem.api.__meshes.length')
    js(c, "document.getElementById('compare-build').click()")
    c.wait_for('window.sbfsem.api.__meshes.slice(%d).some((m) => m.id === %d && m.method === "closedcurve")'
               % (first, ctx.big), 240)
    asked = [m['pixel'] for m in js(c, 'window.sbfsem.api.__meshes.slice(%d)' % first)
             if m['id'] == ctx.big and m['method'] == 'closedcurve']
    layer = js(c, 'window.sbfsem.compare.panes[0].layers[0].config.options.pixel_size_um')
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('Render compare: a layer too fine for its cell is built at the finest size that fits',
            asked == [estimate['finest_um']] and layer == estimate['finest_um']
            and 'the finest Outline detail that fits' in status, {'asked': asked, 'layer': layer, 'status': status})


def race(c: Chrome, r: Report, ctx):
    r.start('race: a size applied while an estimate was out is not overwritten by its answer')
    boot(c, ctx.url)
    js(c, VOXEL_SPY)
    # The estimate for 0.005 um is held back, and then says "too fine, 0.022 fits".
    js(c, r"""(() => {
      const api = window.sbfsem.api;
      const spied = api.renderEstimate;
      let release;
      window.__estimateGate = new Promise((resolve) => { release = resolve; });
      window.__releaseEstimate = () => release();
      window.__heldEstimates = [];
      api.renderEstimate = async (source, id, opts, extra) => {
        if (opts.pixel_size_um !== 0.005) return spied(source, id, opts, extra);
        window.__heldEstimates.push(id);
        await window.__estimateGate;
        return { applies: true, method: opts.method, pixel_size_um: 0.005, voxels: 1e6, faces: 2e7,
          triangles: 3e7, peak_mb: 1e4, serve_mb: 1e4, server_mb: 2e4, json_mb: 1e3, tab_mb: 2e3,
          seconds: 600, over: ['faces'], finest_um: 0.022, binding: 'faces',
          limits: { voxels: 3e8, faces: 1e7, memory_mb: 9000, json_mb: 500 },
          basis: { kind: 'reference', pixel_um: 0.1 }, approximate: false };
      };
    })()""")
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), document.querySelector('[data-level-pick]:last-child').click())")
    set_control(c, 'render-method', 'closedcurve')
    type_into(c, BOX, '0.005')
    press_key(c, BOX, 'Enter')
    # A disc-traced cell loads under the panel's settings, and its build waits on that estimate.
    key = load(c, ctx.cell, mesh=False)
    held = c.wait_for("window.__heldEstimates.includes(%d)" % ctx.cell, 60)
    r.check('the load asks for the estimate of 0.005 um, which is held', held)
    # Meanwhile the person applies 0.1 um to the cell; it is built and drawn.
    select_only(c, [key])
    set_control(c, 'render-method', 'closedcurve')
    type_into(c, BOX, '0.1')
    press_key(c, BOX, 'Enter')
    x, y, *_ = c.center('#apply-selected')
    c.click(x, y)
    drawn = c.wait_for("window.sbfsem.api.__meshes.some((m) => m.id === %d && m.pixel === 0.1)"
                       " && window.sbfsem.renderer.meshes.has(%s)" % (ctx.cell, json.dumps(key)), 240)
    r.check('the size applied meanwhile is built', drawn)
    js(c, 'window.__releaseEstimate()')
    time.sleep(2.0)
    c.settle(3)
    now = js(c, f'{STATE}.neurons.get({json.dumps(key)}).render.pixel_size_um')
    title = js(c, "document.getElementById('render-notice').hidden ? '' : "
                  "document.getElementById('render-notice-title').textContent")
    r.check('the late answer does not overwrite it, nor announce a size', now == 0.1
            and '0.022' not in title, {'pixel': now, 'notice': title})


def fine(c: Chrome, r: Report, ctx):
    r.start('fine: a Detail µm the server built coarser is named, with why')
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    select_only(c, [key])
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), document.querySelector('[data-level-pick]:last-child').click())")
    set_control(c, 'render-method', 'cylinder')
    set_control(c, 'pathway', 'voxel2')
    set_control(c, 'voxel2-um', '0.01')
    drawn = js(c, 'window.sbfsem.renderer.meshes.size')
    del drawn
    x, y, *_ = c.center('#apply-selected')
    c.click(x, y)
    shown = c.wait_for("!document.getElementById('render-notice').hidden"
                       " && document.getElementById('render-notice-title').textContent.startsWith('Detail built')", 240)
    note = js(c, """[document.getElementById('render-notice-title').textContent,
        document.getElementById('render-notice-text').textContent]""")
    r.check('the notice says which Detail was used and why', shown and '0.01 µm typed' in note[1]
            and ('finest typed voxel' in note[1] or 'raw triangles' in note[1] or 'field evaluations' in note[1]), note)


CONFLICT = "document.getElementById('render-conflict')"
MARKED = "[...document.querySelectorAll('#panel-render .field.conflict')].map((e) => e.dataset.key).sort()"


def conflicts(c: Chrome, r: Report, ctx):
    r.start('conflicts: settings that will not build as set turn black and red, with fixes to pick')
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    select_only(c, [key])
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), document.querySelector('[data-level-pick]:last-child').click())")
    set_control(c, 'render-method', 'cylinder')
    set_control(c, 'pathway', 'voxel2')
    r.check('settings that build as set mark nothing', c.wait_for(f'{CONFLICT}.hidden', 30)
            and js(c, MARKED) == [], js(c, MARKED))
    # c943 (121 um2 of surface) under a Face cap of 20,000 is held to 0.027 um; 0.02 is typed.
    set_control(c, 'voxel2-faces', '20000')
    set_control(c, 'voxel2-um', '0.02')
    shown = c.wait_for(f'!{CONFLICT}.hidden', 60)
    got = js(c, f"""(() => {{
        const style = (el) => {{ const s = getComputedStyle(el); return [s.backgroundColor, s.color]; }};
        const field = document.getElementById('voxel2-um-field');
        return {{ marked: {MARKED}, text: {CONFLICT}.innerText,
          field: style(field), box: style(document.getElementById('voxel2-um')),
          fixes: [...{CONFLICT}.querySelectorAll('.render-conflict-use')].map((b) => [b.textContent, b.classList.contains('best')]),
          invalid: document.getElementById('voxel2-um').getAttribute('aria-invalid') }};
    }})()""")
    r.check('a typed Detail µm the Face cap holds coarser marks both', shown
            and got['marked'] == ['voxel2_faces', 'voxel2_um'] and got['invalid'] == 'true', got)
    r.check('black, with red text: the field and its box', got['field'] == ['rgb(0, 0, 0)', 'rgb(255, 0, 0)']
            and got['box'] == ['rgb(0, 0, 0)', 'rgb(255, 0, 0)'], got)
    r.check('the row says why and lists the fixes, the least Face cap first', f'coarser for c{ctx.cell}' in got['text']
            and got['fixes'] and got['fixes'][0][0].startswith('Face cap ') and got['fixes'][0][1]
            and any(f[0] == 'Face cap 0 (keep every triangle)' for f in got['fixes'])
            and got['fixes'][-1][0].startswith('Detail '), got['fixes'])
    x, y, *_ = c.center('#render-conflict .render-conflict-use.best')
    c.click(x, y)
    cleared = c.wait_for(f'{CONFLICT}.hidden', 60)
    now = js(c, f"[document.getElementById('voxel2-faces').value, document.getElementById('voxel2-um').value, {MARKED}]")
    cap = int(got['fixes'][0][0].removeprefix('Face cap ').replace(',', ''))
    r.check('picking the best fix puts it in the controls and clears the marks; nothing is built yet',
            cleared and now[0] == str(cap) and now[1] == '0.02' and now[2] == [], now)
    meshes = js(c, 'window.sbfsem.renderer.meshes.size')
    x, y, *_ = c.center('#apply-selected')
    c.click(x, y)
    c.wait_for("document.getElementById('status').textContent.startsWith('Rebuilt')", 240)
    c.settle(2)
    note = js(c, "document.getElementById('render-notice').hidden ? '' : "
                 "document.getElementById('render-notice-title').textContent")
    r.check('Apply builds it as typed: no Detail notice', not note.startswith('Detail built')
            and js(c, 'window.sbfsem.renderer.meshes.size') == meshes, note)

    # Closed curve past the server's memory, with Join gaps on: an estimate held to it.
    js(c, r"""(() => {
      const api = window.sbfsem.api;
      const real = api.renderEstimate;
      api.renderEstimate = async (source, id, opts, extra) => {
        if (opts.method !== 'closedcurve' || opts.pixel_size_um !== 0.006) return real(source, id, opts, extra);
        return { applies: true, method: 'closedcurve', pixel_size_um: 0.006, voxels: 1e7, faces: 8e6,
          triangles: 1.5e7, peak_mb: 9000, serve_mb: 4500, server_mb: 13500, json_mb: 540, tab_mb: 900,
          seconds: 240, over: ['memory', 'page'], finest_um: 0.011, binding: 'memory',
          alternatives: [{ off: 'joins', set: { curve_tie_um: 0 }, finest_um: 0.009, fits: false }],
          limits: { voxels: 3e8, faces: 1e7, memory_mb: 9000, json_mb: 500 },
          basis: { kind: 'built', pixel_um: 0.1 }, approximate: false };
      };
    })()""")
    set_control(c, 'render-method', 'closedcurve')
    type_into(c, BOX, '0.006')
    press_key(c, BOX, 'Enter')
    shown = c.wait_for(f'!{CONFLICT}.hidden', 60)
    got = js(c, f"({{ marked: {MARKED}, fixes: [...{CONFLICT}.querySelectorAll('.render-conflict-use')].map((b) => b.textContent) }})")
    r.check('Closed curve too fine: Outline detail and Join gaps are marked, the finest size first',
            shown and got['marked'] == ['curve_tie_um', 'pixel_size_um']
            and got['fixes'] == ['Outline detail 0.011 µm', 'Join gaps off, Outline detail 0.009 µm'], got)
    buttons = js(c, f"[...{CONFLICT}.querySelectorAll('.render-conflict-use')].length")
    del buttons
    x, y, *_ = c.center('#render-conflict li:nth-child(2) .render-conflict-use')
    c.click(x, y)
    c.wait_for(f'{CONFLICT}.hidden', 60)
    now = js(c, f"[{BOX}.value, document.getElementById('curve-tie').value, {MARKED}]")
    r.check('the other way is two settings at once', now == ['0.009', '0', []], now)
    set_control(c, 'render-method', 'cylinder')
    set_control(c, 'pathway', 'original')
    r.check('a method that reads neither marks nothing', c.wait_for(f'{CONFLICT}.hidden', 10)
            and js(c, MARKED) == [], js(c, MARKED))
# -- compare -----------------------------------------------------------------------------

COMPARE = 'window.sbfsem.compare'
TECHS = ['voxel2', 'original', 'tube', 'closedcurve']


def _compare_tab(c: Chrome, panes: int, stage: str = 'full') -> None:
    """Open Render compare with `panes` panes (the page's own tab button and Panes box).

    Every pane's legend is put at `stage` (2.82.0: a page opens them brief); the sections written before
    the stages reach into the full legend, so they get it unless they ask for another."""
    js(c, "document.querySelector('[data-view=compare]').click()")
    c.settle(3)
    js(c, """(() => { const s = document.getElementById('compare-panes'); s.value = '%d';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % panes)
    c.settle(3)
    js(c, f"{COMPARE}.panes.forEach((p) => {COMPARE}.setLegendStage(p, {json.dumps(stage)}))")


def _xy(c: Chrome, expression: str, scroll: bool = True):
    """Where to put the pointer for the element a JavaScript expression names (scrolled into view)."""
    return js(c, """(() => { const e = %s; if (!e) return null; %s
        const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()"""
              % (expression, "e.scrollIntoView({ block: 'nearest' });" if scroll else ''))


def _pane_el(pane: int, inside: str = '') -> str:
    return f"{COMPARE}.panes[{pane}].{inside}" if inside else f"{COMPARE}.panes[{pane}]"


def _click_js(c: Chrome, expression: str) -> None:
    """A real click on what `expression` names, once it is in view and holds still (`steady`)."""
    if _xy(c, expression) is None:
        raise RuntimeError(f'nothing to click: {expression}')
    steady(c, expression, interval=0.15)
    where = _xy(c, expression, scroll=False)
    if where is None:
        raise RuntimeError(f'nothing to click: {expression}')
    c.click(*where)


def _layers_to(c: Chrome, pane: int, techs: list[str]) -> None:
    """Give a pane one layer per technique, through the page's own + button and the editor's select."""
    el = _pane_el(pane)
    for _ in range(len(techs) - 1):
        _click_js(c, f'{el}.addButton')
    for k, tech in enumerate(techs):
        js(c, """(() => { const v = %s; const p = v.panes[%d]; p.editing = %d; v._fillEditor(p, { keepOpen: true });
            p.techSelect.value = '%s'; p.techSelect.dispatchEvent(new Event('change', { bubbles: true })); })()"""
           % (COMPARE, pane, k, tech))
    js(c, f'{COMPARE}._closePop()')


def _focus_at(c: Chrome, expression: str | None = None) -> str:
    """Where the keyboard is: a short description of document.activeElement (or of `expression`)."""
    return js(c, """(() => { const e = %s; if (!e) return 'nothing'; const v = %s;
        const where = v.panes.findIndex((p) => p.el.contains(e));
        const inEditor = where >= 0 && v.panes[where].editor.contains(e);
        return (e.tagName === 'BODY' ? 'page' : e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).split(' ')[0] : ''))
          + (where >= 0 ? ' of pane ' + (where + 1) + (inEditor ? " (in the layer editor)" : '') : ''); })()"""
              % (expression or 'document.activeElement', COMPARE))


# What each state does to a layer: only the facts the pane's state and the chips' words are derived from.
# Measured in each: the header's height, whether a name is cut short to under 25 px, and whether a layer's dot
# (its switch) is clipped out of the line it is in.  A pane that is `narrow` or `tight` has dots and arrows
# for names, and is not asked for a name.
HEADER_STATES = r"""(() => {
  const v = %s;
  const STATES = {
    idle: () => {}, queued: (l) => { l.task = { phase: 'queued' }; }, building: (l) => { l.task = { phase: 'building' }; },
    measuring: (l) => { l.task = { phase: 'measuring' }; }, stale: (l) => { l.mesh = { n_faces: 1 }; },
    stopped: (l) => { l.stopped = true; }, failed: (l) => { l.error = { kind: 'build', error: new Error('x') }; },
  };
  const reset = (l) => { l.task = null; l.stopped = false; l.error = null; l.mesh = null; };
  const heights = {}, fit = [];
  let tight = 0;
  for (const [name, set] of Object.entries(STATES)) {
    for (const which of ['all', 'first']) {
      for (const p of v.panes) { p.layers.forEach((l, i) => { reset(l); if (which === 'all' || i === 0) set(l); }); v._renderState(p); }
      v.panes.forEach((p, i) => {
        (heights[i] = heights[i] || []).push(Math.round(p.head.getBoundingClientRect().height * 10) / 10);
        if (v._isDiff(p)) return;
        const compact = p.el.classList.contains('tight') || p.el.classList.contains('narrow');
        if (p.el.classList.contains('tight')) tight += 1;
        const line = p.chipsEl.getBoundingClientRect();
        for (const d of p.chipsEl.querySelectorAll('.layer-dot')) {
          const r = d.getBoundingClientRect();
          if (r.right > line.right + 0.5 || r.left < line.left - 0.5) fit.push([i + 1, name, 'a dot is clipped']);
        }
        if (!compact) for (const l of p.layers) {
          const n = l.chip.name;
          if (n.scrollWidth > n.clientWidth + 1 && n.getBoundingClientRect().width < 25) fit.push([i + 1, name, 'a name is cut to ' + Math.round(n.getBoundingClientRect().width) + ' px']);
        }
      });
    }
  }
  for (const p of v.panes) { p.layers.forEach(reset); v._renderState(p); }
  return { jitter: v.panes.map((p, i) => [i + 1, [...new Set(heights[i])]]).filter(([, h]) => h.length > 1), fit, tight };
})()""" % COMPARE


# -- compareconflicts ----------------------------------------------------------------------

PANE_FORM = f'{COMPARE}.optionsPanel.form'
PANE_ROW = "document.querySelector('#panel-compare-options .render-conflict')"
PANE_MARKED = ("[...document.querySelectorAll('#panel-compare-options .field.conflict')]"
               ".map((e) => e.dataset.key).sort()")


def _pane_set(c: Chrome, key: str, value: str) -> None:
    """Set a control of the pane options panel as a person does: its value, then input and change."""
    js(c, """(() => { const b = %s.control(%s); b.value = %s;
        b.dispatchEvent(new Event('input', { bubbles: true }));
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (PANE_FORM, json.dumps(key), json.dumps(value)))
    c.settle(2)


def compareconflicts(c: Chrome, r: Report, ctx):
    r.start('compareconflicts: a Render compare pane\'s settings that will not build as set, with fixes to pick')
    boot(c, ctx.url)
    js(c, VOXEL_SPY)
    key = load(c, ctx.cell)
    main = "({ faces: document.getElementById('voxel2-faces').value, um: document.getElementById('voxel2-um').value," \
           " pixel: document.getElementById('pixel-size').value, tie: document.getElementById('curve-tie').value })"
    main_shown = js(c, main)
    _compare_tab(c, 2)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    c.settle(2)
    for pane in (0, 1):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = 'voxel2';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane))
    _click_js(c, _pane_el(0, 'optsButton'))
    c.settle(2)
    r.check('settings that build as set mark nothing', c.wait_for(f'{PANE_ROW}.hidden', 30)
            and js(c, PANE_MARKED) == [], js(c, PANE_MARKED))
    # c943 under a Face cap of 20,000 is held to 0.027 um; 0.02 is typed (as in the conflicts section).
    _pane_set(c, 'voxel2_faces', '20000')
    _pane_set(c, 'voxel2_um', '0.02')
    shown = c.wait_for(f'!{PANE_ROW}.hidden', 60)
    got = js(c, f"""(() => {{
        const style = (el) => {{ const s = getComputedStyle(el); return [s.backgroundColor, s.color]; }};
        const form = {PANE_FORM};
        return {{ marked: {PANE_MARKED}, text: {PANE_ROW}.innerText,
          field: style(form.el('voxel2_um')), box: style(form.control('voxel2_um')),
          fixes: [...{PANE_ROW}.querySelectorAll('.render-conflict-use')].map((b) => [b.textContent, b.classList.contains('best')]),
          invalid: form.control('voxel2_um').getAttribute('aria-invalid'),
          rows: document.querySelectorAll('.render-conflict').length,
          ids: document.querySelectorAll('#render-conflict').length,
          main: document.getElementById('render-conflict').hidden }};
    }})()""")
    r.check('a pane\'s typed Detail µm the Face cap holds coarser marks both of its controls', shown
            and got['marked'] == ['voxel2_faces', 'voxel2_um'] and got['invalid'] == 'true', got)
    r.check('black, with red text: the field and its box', got['field'] == ['rgb(0, 0, 0)', 'rgb(255, 0, 0)']
            and got['box'] == ['rgb(0, 0, 0)', 'rgb(255, 0, 0)'], got)
    r.check('the pane\'s row says why and lists the fixes, the least Face cap first',
            f'coarser for c{ctx.cell} · {ctx.source}' in got['text']
            and got['fixes'] and got['fixes'][0][0].startswith('Face cap ') and got['fixes'][0][1]
            and any(f[0] == 'Face cap 0 (keep every triangle)' for f in got['fixes'])
            and got['fixes'][-1][0].startswith('Detail '), got['fixes'])
    r.check('the pane\'s row is its own: the 3D render panel\'s stays hidden, one element has its id',
            got['rows'] == 2 and got['ids'] == 1 and got['main'], got)
    other = js(c, f'JSON.stringify({COMPARE}.panes[1].layers[0].config.options)')
    builds = js(c, 'window.sbfsem.api.__meshes.length')
    _click_js(c, f'{PANE_ROW}.querySelector(".render-conflict-use.best")')
    cleared = c.wait_for(f'{PANE_ROW}.hidden', 60)
    cap = int(got['fixes'][0][0].removeprefix('Face cap ').replace(',', ''))
    now = js(c, f"""({{ layer: [{COMPARE}.panes[0].layers[0].config.options.voxel2_faces,
        {COMPARE}.panes[0].layers[0].config.options.voxel2_um],
        box: [{PANE_FORM}.control('voxel2_faces').value, {PANE_FORM}.control('voxel2_um').value],
        marked: {PANE_MARKED}, other: JSON.stringify({COMPARE}.panes[1].layers[0].config.options),
        main: {main}, status: document.getElementById('compare-status').textContent,
        builds: window.sbfsem.api.__meshes.length }})""")
    r.check('picking the best fix puts it in that layer and its boxes and clears the marks',
            cleared and now['layer'] == [cap, 0.02] and now['box'] == [str(cap), '0.02'] and now['marked'] == [], now)
    r.check('only that layer: the other pane and the 3D render panel keep their settings, nothing is built',
            now['other'] == other and now['main'] == main_shown and now['builds'] == builds
            and 'press Compare' in now['status'], now)
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f"{COMPARE}.panes[0].layers[0].mesh && !{COMPARE}.running", 240)
    c.settle(2)
    built = js(c, f"""(() => {{ const m = {COMPARE}.panes[0].layers[0].mesh || {{}};
        return {{ used: m.voxel2_um ?? null, coarsened: m.voxel2_coarsened ?? null, faces: m.n_faces ?? null,
          asked: window.sbfsem.api.__meshes.slice({builds}).filter((x) => x.id === {ctx.cell}).length }}; }})()""")
    r.check('Compare builds it as typed', built['asked'] >= 1 and not built['coarsened']
            and built['used'] is not None and abs(built['used'] - 0.02) < 1e-6, built)
    # Pressing Compare was a press away from the options window (2.68.0), which closed it: open it again.
    r.check('pressing Compare closed the layer\'s options window', js(c, f'{PANE_ROW}.closest("section").hidden'))
    _click_js(c, _pane_el(0, 'optsButton'))
    c.wait_for(f'!{PANE_ROW}.closest("section").hidden', 10)

    # Closed curve past the server's memory, with Join gaps on: an estimate held to it.
    js(c, r"""(() => {
      const api = window.sbfsem.api;
      const real = api.renderEstimate;
      api.renderEstimate = async (source, id, opts, extra) => {
        if (opts.method !== 'closedcurve' || opts.pixel_size_um !== 0.006) return real(source, id, opts, extra);
        return { applies: true, method: 'closedcurve', pixel_size_um: 0.006, voxels: 1e7, faces: 8e6,
          triangles: 1.5e7, peak_mb: 9000, serve_mb: 4500, server_mb: 13500, json_mb: 540, tab_mb: 900,
          seconds: 240, over: ['memory', 'page'], finest_um: 0.011, binding: 'memory',
          alternatives: [{ off: 'joins', set: { curve_tie_um: 0 }, finest_um: 0.009, fits: false }],
          limits: { voxels: 3e8, faces: 1e7, memory_mb: 9000, json_mb: 500 },
          basis: { kind: 'built', pixel_um: 0.1 }, approximate: false };
      };
    })()""")
    _pane_set(c, 'method', 'closedcurve')
    pane_box = f"{PANE_FORM}.control('pixel_size_um')"
    type_into(c, pane_box, '0.006')
    press_key(c, pane_box, 'Enter')
    shown = c.wait_for(f'!{PANE_ROW}.hidden', 60)
    got = js(c, f"({{ marked: {PANE_MARKED}, fixes: [...{PANE_ROW}.querySelectorAll('.render-conflict-use')].map((b) => b.textContent) }})")
    r.check('a pane\'s Closed curve too fine: Outline detail and Join gaps are marked, the finest size first',
            shown and got['marked'] == ['curve_tie_um', 'pixel_size_um']
            and got['fixes'] == ['Outline detail 0.011 µm', 'Join gaps off, Outline detail 0.009 µm'], got)
    _click_js(c, f'{PANE_ROW}.querySelector("li:nth-child(2) .render-conflict-use")')
    c.wait_for(f'{PANE_ROW}.hidden', 60)
    now = js(c, f"""({{ box: [{pane_box}.value, {PANE_FORM}.control('curve_tie_um').value],
        layer: [{COMPARE}.panes[0].layers[0].config.options.pixel_size_um,
          {COMPARE}.panes[0].layers[0].config.options.curve_tie_um, {COMPARE}.panes[0].layers[0].config.pixelChosen],
        marked: {PANE_MARKED}, other: JSON.stringify({COMPARE}.panes[1].layers[0].config.options), main: {main} }})""")
    r.check('the other way is two settings at once, in that layer only',
            now['box'] == ['0.009', '0'] and now['layer'] == [0.009, 0, True] and now['marked'] == []
            and now['other'] == other and now['main'] == main_shown, now)
    _pane_set(c, 'method', 'cylinder')
    _pane_set(c, 'pathway', 'original')
    r.check('a method that reads neither marks nothing', c.wait_for(f'{PANE_ROW}.hidden', 10)
            and js(c, PANE_MARKED) == [], js(c, PANE_MARKED))


def compare(c: Chrome, r: Report, ctx):
    r.start('compare: the layers\' header, its tab order and its popovers')
    boot(c, ctx.url)
    load(c, ctx.cell, mesh=False)

    # -- the header keeps its height, whatever the panes' states, at every width, pane and layer count --------
    # (Forced states: a pane's chip and a layer's words come from these facts alone.)  A header that gains a
    # line takes it from the render under it.  Every layer's dot (its switch) stays inside its line, and a name
    # is not cut to nothing: where the chips do not fit the pane is `tight` (dots and arrows) instead.
    bad, cut, tried, tight = {}, {}, 0, 0
    for width in (900, 1140, 1440, 1920):
        c.emulate('mac', width, 900)
        for panes in (3, 6):
            _compare_tab(c, panes)
            for layers in (1, 3, 4):
                js(c, """(() => { const v = %s; for (const p of v.panes) { if (v._isDiff(p)) continue;
                    while (p.layers.length > %d) v.removeLayer(p.layers[p.layers.length - 1]);
                    while (p.layers.length < %d && v.addLayer(p)) {}
                    for (const l of p.layers) v.setLayerAnnotations(l, true); } })()""" % (COMPARE, layers, layers))
                c.settle(3)
                found = js(c, HEADER_STATES)
                tried += 1
                tight += found['tight']
                key = f'{width} px, {panes} panes, {layers} layers'
                if found['jitter']:
                    bad[key] = found['jitter']
                if found['fit']:
                    cut[key] = found['fit'][:3]
    r.check(f'a pane\'s header is one height in every state (idle, waiting, building, measuring, out of date, stopped, failed) '
            f'at 900, 1140, 1440 and 1920 px, 3 and 6 panes, 1, 3 and 4 layers, annotations on ({tried} layouts)', not bad, bad)
    r.check('and in each of them every layer\'s dot is inside its line and no name is cut to under 25 px (a pane whose chips '
            'do not fit shows dots and arrows instead)', not cut, cut)
    r.check('and the layouts include crowded ones: some panes went `tight`', tight > 0, tight)

    # -- four layers at 900 px, through a real build -----------------------------------------------------
    boot(c, ctx.url)
    load(c, ctx.cell, mesh=False)
    c.emulate('mac', 900, 800)
    _compare_tab(c, 4)
    pane = _pane_el(0)
    _layers_to(c, 0, TECHS)
    r.check('four layers sit in the first pane, one chip each',
            js(c, f'{pane}.layers.length') == 4
            and js(c, f'{pane}.chipsEl.querySelectorAll(".layer-chip").length') == 4)

    def head() -> list:
        return js(c, f"""[{pane}.head.getBoundingClientRect().height, {pane}.viewport.getBoundingClientRect().height,
            {pane}.layers.map((l) => l.chip.state.textContent).join('|')]""")

    states = {'not built': head()}
    js(c, '__hold()')
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{pane}.layers.some((l) => l.state === "building")', 60)
    c.settle(2)
    states['building'] = head()
    js(c, '__release()')
    c.wait_for(f'!{COMPARE}.running', 600)
    c.settle(3)
    states['ready'] = head()
    js(c, """(() => { const v = %s; const p = v.panes[0]; for (const k of [1, 2]) { p.editing = k; v._fillEditor(p);
        const s = p.techSelect; s.value = k === 1 ? 'tube' : 'original'; s.dispatchEvent(new Event('change', { bubbles: true })); } })()"""
       % COMPARE)
    c.settle(3)
    states['two out of date'] = head()
    heights = {k: round(v[0], 1) for k, v in states.items()}
    r.check('with four layers at 900 px a real build, and an edit after it, leave the header one height '
            '(not built, building, ready, out of date)',
            len(set(heights.values())) == 1,
            {'head': heights, 'render': {k: round(v[1], 1) for k, v in states.items()}})
    r.check('and the words are there (a chip says what its layer is doing)',
            'not built' in states['not built'][2] and 'building' in states['building'][2] and 'out of date' in states['two out of date'][2],
            {k: v[2] for k, v in states.items()})

    # -- Tab goes the way the eye does ---------------------------------------------------------------------
    def stops_after(badge: str, count: int) -> list:
        _click_js(c, badge)
        out = []
        for _ in range(count):
            c.key('Tab')
            out.append(js(c, """(() => { const a = document.activeElement; if (!a || !a.getBoundingClientRect) return null;
                const r = a.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), String(a.className.baseVal ?? a.className),
                a.closest('.compare-pane') ? [...document.querySelectorAll('.compare-pane')].indexOf(a.closest('.compare-pane')) : -1]; })()"""))
        return out

    stops = stops_after(f'{pane}.head.querySelector(".compare-num")', 9)
    inside = [s for s in stops if s and s[3] == 0]
    tops = [s[0] for s in inside]
    # The buttons sit a few pixels apart on their line (the shift box, the arrow, the dot and the name); a line is 26.
    r.check('four layers: the first stops are the pane\'s buttons, then its chips on the line under them: down the page and not up it',
            len(inside) >= 7 and all(b >= a - 8 for a, b in zip(tops, tops[1:], strict=False)) and tops[-1] > tops[0] + 15, stops)
    one = _pane_el(1)
    stops = stops_after(f'{one}.head.querySelector(".compare-num")', 6)
    inside = [s for s in stops if s and s[3] == 1]
    lefts, tops = [s[1] for s in inside], [s[0] for s in inside]
    r.check('one layer: its chip, then the buttons, left to right on one line',
            len(inside) == 6 and all(b > a for a, b in zip(lefts, lefts[1:], strict=False)) and max(tops) - min(tops) <= 8, stops)

    # -- popovers on a short window: the bottom row's end inside it --------------------------------------
    c.emulate('mac', 1440, 600)
    c.settle(3)
    js(c, f'{COMPARE}.setPaneCount(6)')
    c.settle(3)
    rooms = {}
    for index in (3, 4, 5):
        for which, expression in (('editor', f'{_pane_el(index)}.layers[0].chip.name'),
                                  ('more', f'{_pane_el(index)}.moreButton')):
            _click_js(c, expression)
            c.settle(2)
            node = {'editor': 'editor', 'more': 'paneMenu'}[which]
            rooms[f'{which} {index + 1}'] = js(c, f"""(() => {{ const e = {_pane_el(index)}.{node}; const b = e.getBoundingClientRect();
                return [Math.round(b.top), Math.round(b.bottom), window.innerHeight, e.hidden]; }})()""")
            js(c, f'{COMPARE}._closePop()')
    bad = {k: v for k, v in rooms.items() if v[3] or v[1] > v[2] + 1 or v[0] < -1}
    r.check('at 600 px tall the bottom row\'s editors and menus end inside the window (above the header, or cut short)',
            not bad, {'outside': bad, 'all': rooms})
    # Too short for either side: cut short at the window's foot, and scrolls.
    c.emulate('mac', 1440, 360)
    c.settle(3)
    js(c, f'{COMPARE}.setPaneCount(2)')
    c.settle(3)
    _click_js(c, f'{_pane_el(0)}.layers[0].chip.name')
    c.settle(2)
    cut = js(c, f"""(() => {{ const e = {_pane_el(0)}.editor; const b = e.getBoundingClientRect(); const cs = getComputedStyle(e);
        return {{ bottom: Math.round(b.bottom), inner: window.innerHeight, overflowY: cs.overflowY, scrolls: e.scrollHeight > e.clientHeight,
                  top: Math.round(b.top), hidden: e.hidden }}; }})()""")
    r.check('at 360 px tall, with no room above the header or below it, the editor is cut short at the window\'s foot and scrolls',
            not cut['hidden'] and cut['bottom'] <= cut['inner'] and cut['overflowY'] == 'auto' and cut['scrolls'], cut)
    js(c, f'{COMPARE}._closePop()')
    c.emulate('mac', 1440, 900)


def comparekeys(c: Chrome, r: Report, ctx):
    r.start('compare: the keyboard in the layers\' header, and the color picker')
    boot(c, ctx.url)
    load(c, ctx.cell, mesh=False)
    c.emulate('mac', 1100, 800)
    _compare_tab(c, 2)
    pane = _pane_el(0)
    _layers_to(c, 0, TECHS[:3])

    # -- a layer's annotations box keeps the keyboard and the editor ------------------------------------------
    _click_js(c, f'{pane}.layers[1].chip.name')
    c.settle(2)
    js(c, f'{pane}.annotationsBox.focus()')
    c.key(' ')
    r.check('Space on a layer\'s annotations box ticks it, only that layer\'s, and the keyboard and the editor stay',
            js(c, f'{pane}.layers[1].config.annotations') is True and js(c, f'{pane}.layers[0].config.annotations') is False
            and js(c, f'document.activeElement === {pane}.annotationsBox') and js(c, f'!{pane}.editor.hidden'),
            _focus_at(c))
    c.key(' ')
    r.check('and the second Space clears it', js(c, f'{pane}.layers[1].config.annotations') is False
            and js(c, f'document.activeElement === {pane}.annotationsBox'), _focus_at(c))
    js(c, f'{COMPARE}._closePop()')

    # -- the color picker the editor opens does not close it ------------------------------------------------
    _click_js(c, f'{pane}.layers[0].chip.name')
    r.check('a click on a chip opens the layer editor', js(c, f'!{pane}.editor.hidden'))
    c.click(*_xy(c, f'{pane}.colorInput'))
    opened = c.wait_for('!!document.querySelector(".color-pop")', 5)
    r.check('the Color swatch opens the page\'s color picker', opened)
    if opened:
        before = js(c, f'{pane}.layers[0].config.color')
        c.click(*_xy(c, 'document.querySelectorAll(".color-pop .cp-swatch")[3]', scroll=False))
        r.check('a click in the picker picks a color and the editor is still there', js(c, f'!{pane}.editor.hidden')
                and js(c, f'{pane}.layers[0].config.color') != before, js(c, f'{pane}.layers[0].config.color'))
        # Escape from where the keyboard is (a CDP Escape stops this headless Chrome's frames, so it is dispatched).
        js(c, """document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))""")
        c.settle(2)
        r.check('Escape closes the picker and not the editor under it',
                js(c, '!document.querySelector(".color-pop")') and js(c, f'!{pane}.editor.hidden'),
                [js(c, '!!document.querySelector(".color-pop")'), js(c, f'{pane}.editor.hidden')])
        js(c, 'document.querySelector(".color-pop")?.remove()')
    js(c, f'{COMPARE}._closePop()')

    # -- a control that disables itself hands the keyboard on, not to the page --------------------------------
    # Real Enter on a focused Duplicate: the fourth layer disables it, and the keyboard stays in the editor.
    one = _pane_el(1)
    _click_js(c, f'{one}.layers[0].chip.name')
    for _ in range(3):
        js(c, f'{one}.duplicateButton.focus()')
        c.key('Enter')
    r.check('Duplicate three times with the keyboard: four layers, the button off, and the keyboard still in the layer editor',
            js(c, f'{one}.layers.length') == 4 and js(c, f'{one}.duplicateButton.disabled') is True
            and js(c, f'{one}.editor.contains(document.activeElement)'), _focus_at(c))
    for _ in range(3):
        js(c, f'{one}.removeButton.focus()')
        c.key('Enter')
    r.check('Remove three times with the keyboard: one layer, the button off, and the keyboard still in the layer editor',
            js(c, f'{one}.layers.length') == 1 and js(c, f'{one}.removeButton.disabled') is True
            and js(c, f'{one}.editor.contains(document.activeElement)'), _focus_at(c))
    js(c, f'{COMPARE}._closePop()')
    # + from the keyboard puts the keyboard on the chip it added; the tools menu's items on the button that opened it.
    js(c, f'{one}.addButton.focus()')
    c.key('Enter')
    r.check('Enter on +: a second layer was added, and the keyboard is on its chip',
            js(c, f'{one}.layers.length') == 2 and js(c, f'document.activeElement === {one}.layers[1].chip.name'),
            _focus_at(c))
    js(c, f'{one}.moreButton.focus()')
    c.key('Enter')
    js(c, f'{one}.paneMenu.querySelector("button").focus()')
    js(c, f'{one}.paneMenu.querySelector("button").click()')       # Reset view: a click, since the menu closes on it
    r.check('the tools menu\'s items give the keyboard back to the button that opened the menu',
            js(c, f'document.activeElement === {one}.moreButton'), _focus_at(c))
    c.emulate('mac', 1440, 900)


def comparestate(c: Chrome, r: Report, ctx):
    r.start('compare: banners, the status line and the cameras')
    boot(c, ctx.url)
    load(c, ctx.cell, mesh=False)
    c.emulate('mac', 1440, 900)
    _compare_tab(c, 1)
    pane = _pane_el(0)
    status = "document.getElementById('compare-status').textContent"
    # Builds of the Original fail, as a server out of memory would say (and later Closed curve's: pathway and method).
    js(c, """(() => { const api = window.sbfsem.api; const was = api.mesh; window.__fail = new Set(['original/cylinder']);
        api.mesh = async (source, id, opts, extra) => { if (window.__fail.has(opts.pathway + '/' + opts.method)) {
          throw Object.assign(new Error('out of memory'), { serverDetail: 'out of memory', failedStage: 'isotropic remesh' }); }
          return was(source, id, opts, extra); }; })()""")
    _layers_to(c, 0, ['voxel2', 'original', 'tube'])
    banner = f'{pane}.card.banner'
    shown = f"(() => {{ const b = {banner}; const r = b.getBoundingClientRect(); return !b.hidden && r.width > 0 && r.height > 0; }})()"
    _click_js(c, "document.getElementById('compare-build')")
    # The end, not the start: a Compare of layers that fail at once may be over before the first look.
    c.wait_for(f'{pane}.layers[1].state === "error-build" && {pane}.layers[2].state === "ready" && !{COMPARE}.running', 600)
    c.settle(3)
    r.check('layer 2 failed and layer 3 worked after it: when the work is over the red banner is on show, about layer 2',
            js(c, shown) and 'layer 2' in js(c, f'{banner}.textContent') and 'out of memory' in js(c, f'{banner}.textContent'),
            js(c, f'{banner}.textContent'))
    line = js(c, status)
    r.check('and the status line that sends people to the banner is true', 'red banner' in line and js(c, shown), line)
    # Two failed layers (the second and a fourth, new one; the third is current and is not built again): the
    # banner is the last one's, and Dismiss gives it to the other.
    js(c, "window.__fail.add('original/closedcurve')")
    _click_js(c, f'{pane}.addButton')
    js(c, """(() => { const v = %s; const p = v.panes[0]; p.editing = 3; v._fillEditor(p, { keepOpen: true });
        p.techSelect.value = 'closedcurve'; p.techSelect.dispatchEvent(new Event('change', { bubbles: true })); })()""" % COMPARE)
    js(c, f'{COMPARE}._closePop()')
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{pane}.layers[3].state === "error-build" && {pane}.layers[1].state === "error-build" && !{COMPARE}.running', 600)
    c.settle(3)
    first = js(c, f'{banner}.textContent')
    _click_js(c, f'{pane}.card.dismissButton')
    c.settle(2)
    second = js(c, f'{banner}.textContent')
    r.check('two layers failed: the banner is the last one\'s; Dismiss shows the other\'s, and the status line still names a banner that is there',
            js(c, shown) and 'layer 4' in first and 'layer 2' in second and 'red banner' in js(c, status),
            [first[:60], second[:60], js(c, status)])
    _click_js(c, f'{pane}.card.dismissButton')
    c.settle(2)
    r.check('and when both are dismissed there is no banner and the line stops pointing at one',
            not js(c, shown) and 'red banner' not in js(c, status), js(c, status))
    js(c, 'window.__fail.clear()')

    # -- the status line and the Panes box -----------------------------------------------------------------
    def set_panes(n: int) -> str:
        js(c, """(() => { const s = document.getElementById('compare-panes'); s.value = '%d';
            s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % n)
        c.settle(3)
        return js(c, status)

    more = set_panes(5)
    fewer = set_panes(2)
    r.check('more panes: the status line says the new ones wait for Compare; fewer panes: it says nothing about filling new ones',
            'fill the new' in more and 'fill the new' not in fewer and '2 panes' in fewer, [more, fewer])
    # -- putting the grid back says how the panes stand ----------------------------------------------------
    js(c, f'{COMPARE}.toggleMaximize({_pane_el(1)})')
    c.settle(3)
    maximized = js(c, status)
    js(c, f'{COMPARE}.toggleMaximize(null)')
    c.settle(3)
    back = js(c, status)
    r.check('one pane fills the grid and says so; putting the grid back does not leave that line up',
            'fills the grid' in maximized and 'fills the grid' not in back, [maximized, back])

    # -- the camera the user arranged survives putting the grid back -------------------------------------
    # On a page of its own: the panes must not have been framed already, so that the ones that are out of sight
    # while Compare runs are framed against no size at all (the case that broke it).
    boot(c, ctx.url)
    load(c, ctx.cell, mesh=False)
    c.emulate('mac', 1440, 900)
    _compare_tab(c, 3)
    js(c, f'{COMPARE}.toggleMaximize({_pane_el(0)})')
    c.settle(3)
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{COMPARE}.panes.every((p) => p.layers[0].state === "ready") && !{COMPARE}.running', 600)
    c.settle(3)
    out_of_sight = js(c, f'{COMPARE}.panes.map((p) => p.renderer.framed)')
    r.check('(premise) the pane in front was framed and the others, built while out of sight, were framed against no size',
            out_of_sight == [True, False, False], out_of_sight)
    # An orbit of the pane in front, with the real mouse; then wait for it to come to rest (it carries on a little).
    x, y = js(c, f"""(() => {{ const r = {_pane_el(0)}.viewport.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }})()""")
    c.press(x, y)
    c.move(x + 60, y + 30, buttons=1)
    c.move(x + 120, y + 55, buttons=1)
    c.release(x + 120, y + 55)
    camera = f'{_pane_el(0)}.renderer.camera.position.toArray()'
    framed = js(c, camera)
    arranged, steady = framed, 0
    for _ in range(80):
        c.settle(3)
        now = js(c, camera)
        steady = steady + 1 if all(abs(a - b) < 1e-3 for a, b in zip(now, arranged, strict=True)) else 0
        arranged = now
        if steady >= 3:
            break
    r.check('(premise) the drag moved the camera of the pane in front',
            any(abs(a - b) > 1 for a, b in zip(framed, arranged, strict=True)), {'framed': framed, 'arranged': arranged})
    js(c, f'{COMPARE}.toggleMaximize(null)')
    c.settle(8)
    after = [js(c, f'{_pane_el(k)}.renderer.camera.position.toArray()') for k in range(3)]
    r.check('the pane that was in front keeps the orbit the user gave it, and the others follow it',
            all(abs(a - b) < 1e-2 for camera_k in after for a, b in zip(camera_k, arranged, strict=True)),
            {'arranged': arranged, 'after': after})


# -- comparetoolbar -------------------------------------------------------------------------

# The window widths the grid is measured at.  900, 1140, 1440 and 1920 px are the four every layout check uses
# (CLAUDE.md), 1000 px is where the 2.5.2 reviewers measured the summary taking a line off the grid, 700 px is
# where the controls themselves wrap, and 480 px is the phone layout (the cell list above the tabs).
TOOLBAR_WIDTHS = (480, 700, 900, 1000, 1140, 1440, 1920)

# The room the text gets beside the controls before it takes a row of its own under them (the user's choice in
# 2.6.1, `.compare-texts`' flex-basis): a run of three panes is a 519 px summary at 12 min 05 s and a 219 px status
# line, 750 px with the gap between them, so both read in full beside the controls.  The window that leaves this
# much follows the controls: 1,639 px with the five of 2.6.1, 1,849 px since Report... (2.21.0) and
# Registrations... (2.24.0) made them 210 px wider, about 1,890 px (1,893 with c8232) since the Annotations
# toggle stacked over Error (2.63.0) widened that item to the longer word, and about 2,040 px since Save... and
# Open... (2.84.0) came after Error.  So the check holds the switch to where the controls end, not to a window width:
# the last of them, since 2.90.0 (the Error box until then, which Save... and Open... had passed).
TOOLBAR_TEXT_ROOM = 760

# The grid, the render in it and the toolbar under it at this moment: heights, where the controls end, where the
# text is, whether it is cut short and whether the whole of it is on hover.  Written for either layout of the text
# (a flex item of the controls' row, or a row of its own), so that it runs on both.
TOOLBAR_PROBE = r"""(() => {
  const $ = (id) => document.getElementById(id);
  const tenth = (x) => Math.round(x * 10) / 10;
  const bar = $('compare-build').closest('.viewport-tools');
  const summary = $('compare-summary');
  const status = $('compare-status');
  const texts = bar.querySelector('.compare-texts');
  // The last control shown in the row (the Error box until 2.90.0; Save... and Open... came after it in 2.84.0).
  const controls = [...bar.children].filter((e) => e !== texts && e.getClientRects().length);
  const last = controls.map((e) => e.getBoundingClientRect()).reduce((a, e) => (e.right > a.right ? e : a));
  const button = $('compare-build').getBoundingClientRect();
  const b = bar.getBoundingClientRect();
  const cut = (e) => e.scrollWidth > e.clientWidth + 1;
  const t = texts && texts.getBoundingClientRect();
  // Where the words end: what the row clips is not seen (a status with no room left is a gap past the row's edge).
  const words = [summary, status].filter((e) => e.textContent);
  const right = Math.max(0, ...words.map((e) => Math.min(e.getBoundingClientRect().right, t ? t.right : Infinity)));
  return {
    grid: tenth($('compare-grid').getBoundingClientRect().height),
    render: tenth(window.sbfsem.compare.panes[0].viewport.getBoundingClientRect().height),
    bar: tenth(b.height),
    view: tenth($('view-compare').getBoundingClientRect().height),
    footer: tenth(bar.parentElement.getBoundingClientRect().height),
    controlsRight: tenth(last.right),
    controlsBottom: tenth(last.bottom),
    gap: parseFloat(getComputedStyle(bar).columnGap),
    padRight: parseFloat(getComputedStyle(bar).paddingRight),
    build: tenth(button.width),
    row: !!t,
    below: t ? t.top >= last.bottom - 1 : null,
    textTop: t ? tenth(t.top) : null,
    textWidth: t ? tenth(t.width) : null,
    spill: tenth(Math.max(0, right - (b.right - 12))),
    summary: summary.textContent, status: status.textContent,
    summaryCut: cut(summary), statusCut: cut(status),
    summaryTitle: summary.title, statusTitle: status.title,
    errorLook: status.classList.contains('error'),
  };
})()"""


def _dismiss_offer(c: Chrome, seconds: float = 3.0) -> None:
    """Answer the offer at the top of the page, if the server has cells open ("Start empty").

    A page asks the server what it holds as it starts, and a server that holds a cell puts a banner of 47 to 52 px over
    the view until it is answered: the first page of a fresh server has none and the second has one, which would move
    the grid by itself between two pages of one check."""
    if c.wait_for("!document.getElementById('restore-banner').hidden", seconds):
        js(c, "document.getElementById('restore-no').click()")
        c.settle(2)


def _beside_from(c: Chrome, narrow: int = 1440, wide: int = 2400) -> int:
    """The narrowest window, between `narrow` (text under the controls) and `wide` (beside them), at which the toolbar
    puts the text beside the controls: found by halving, on the page as it stands."""
    while wide - narrow > 1:
        middle = (narrow + wide) // 2
        c.emulate('mac', middle, 900)
        c.settle(2)
        if js(c, TOOLBAR_PROBE)['below']:
            narrow = middle
        else:
            wide = middle
    return wide


def comparenamed(c: Chrome, r: Report, ctx):
    """A cell's saved renders offered to a Render compare layer (the render audit's §2b, 2.148.0):
    the layer editor's technique list has the cell's Saved group, picking one gives the layer its
    options and its name, an edit takes the name away, a rename in the cell's Render list follows,
    a Difference lists none, a saved Screened Poisson is greyed out where MeshLab is not, and
    Compare builds what was saved."""
    r.start('comparenamed: the renders saved for a cell, offered to its Render compare layers')
    boot(c, ctx.url)
    js(c, RESET_PERSONAL, wait=True)
    key = load(c, ctx.cell, source=ctx.source, mesh=False)
    rec = f'{STATE}.neurons.get({json.dumps(key)})'
    sel = "document.querySelector('.neuron-item.expanded .render-select')"
    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(key))
    c.settle(2)

    def pick_row(value: str) -> None:
        js(c, """(() => { const s = %s; s.value = %s; s.dispatchEvent(new Event('change', { bubbles: true })); })()"""
           % (sel, json.dumps(value)))

    _compare_tab(c, 2)
    editor = f"""(() => {{ const v = {COMPARE}; const p = v.panes[%d]; p.editing = 0; v._fillEditor(p, {{ keepOpen: true }});
        const s = p.techSelect, l = p.layers[0];
        return {{ value: s.value, groups: [...s.querySelectorAll('optgroup')].map((g) => g.label),
                 saved: [...s.querySelectorAll('optgroup.saved-renders option')].map((o) => [o.textContent, o.value, o.disabled]),
                 chip: l.chip?.name?.textContent ?? null, title: p.editorTitle?.textContent ?? null,
                 voxel: l.config.options.voxel2_um, tech: l.config.tech }}; }})()"""
    first = js(c, editor % 0)
    r.check('with nothing saved for the cell, a layer lists its techniques only',
            bool(first) and not first['saved'] and not any(g.startswith('Saved for') for g in first['groups']), first)

    # Saved from the cell's own Render list, as a person does: drawn with Detail 0.2, Save this render as….
    js(c, f"{rec}.render = {{ ...{rec}.render, voxel2_um: 0.2 }}")
    js(c, "window.prompt = () => 'fine soma'; window.confirm = () => true")
    pick_row('@save')
    c.settle(2)
    now = js(c, editor % 0)
    r.check(f'saved in the Render list, it is offered at once under Saved for c{ctx.cell}, before Custom…',
            bool(now) and now['saved'] == [['fine soma', 'saved:named:fine soma', False]]
            and f'Saved for c{ctx.cell}' in now['groups'] and now['value'] == first['value'], now)
    order = js(c, f"[...{COMPARE}.panes[0].techSelect.children].map((n) => n.label || n.value)")
    r.check('the Saved group comes after the techniques, before Custom… and Difference',
            bool(order) and order[-3:] == [f'Saved for c{ctx.cell}', 'Custom…', 'Difference'], order)

    # Picked: the layer has its options, its name, and the status says so.
    js(c, """(() => { const s = %s.panes[0].techSelect; s.value = 'saved:named:fine soma';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % COMPARE)
    c.settle(2)
    picked = js(c, editor % 0)
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('picking it gives the layer its options, Detail 0.2 µm',
            bool(picked) and picked['voxel'] == 0.2 and picked['value'] == 'saved:named:fine soma', picked)
    r.check('and the layer is called by its name, chip and editor',
            bool(picked) and picked['chip'] == 'fine soma' and '"fine soma" · Voxel remesh' in (picked['title'] or ''),
            picked)
    r.check('the status line says what it uses', '"fine soma", saved for c' in (status or ''), status)

    # An edit takes the name away; the same options again bring it back.
    js(c, """(() => { const v = %s; const l = v.panes[0].layers[0];
        l.config.options = { ...l.config.options, voxel2_um: 0.3 }; v._deriveTech(l); v._syncEditor(v.panes[0]); })()""" % COMPARE)
    edited = js(c, editor % 0)
    r.check('changed in the layer, it is its technique again', bool(edited) and edited['chip'] != 'fine soma'
            and not edited['value'].startswith('saved:'), edited)
    js(c, """(() => { const v = %s; const l = v.panes[0].layers[0];
        l.config.options = { ...l.config.options, voxel2_um: 0.2 }; v._deriveTech(l); })()""" % COMPARE)
    r.check('and set back, its name again', (js(c, editor % 0) or {}).get('chip') == 'fine soma', js(c, editor % 0))

    # Renamed in the cell's Render list: the layer and its list follow.
    c.settle(1)
    js(c, "window.prompt = () => 'export'")
    pick_row('@rename')
    c.settle(2)
    renamed = js(c, editor % 0)
    r.check('renamed in the Render list, the layer and its list follow',
            bool(renamed) and renamed['chip'] == 'export' and renamed['saved'] == [['export', 'saved:named:export', False]],
            renamed)

    # A Difference pane lists none.
    js(c, """(() => { const v = %s; const p = v.panes[1]; p.editing = 0; v._fillEditor(p, { keepOpen: true });
        p.techSelect.value = 'diff'; p.techSelect.dispatchEvent(new Event('change', { bubbles: true })); })()""" % COMPARE)
    c.settle(1)
    diff = js(c, editor % 1)
    r.check('a Difference lists no saved render', bool(diff) and diff['tech'] == 'diff' and not diff['saved'], diff)
    js(c, f'{COMPARE}._closePop()')

    # A saved Screened Poisson, greyed out with the reason on a server without MeshLab.
    js(c, """(async () => { const nr = await import('/static/js/namedrenders.js');
        const ro = await import('/static/js/renderoptions.js');
        const r = %s; window.sbfsem.serverCopy.change('named-renders', (store) => nr.saveNamed(store, r.source, r.id,
          'poisson fit', ro.normalizeRender({ ...ro.DEFAULT_RENDER, method: 'poisson', pathway: 'original' })));
        const v = %s; v.savedRendersChanged(); const caps = v.caps; window.__caps = caps;
        v.caps = () => ({ ...caps(), meshlabOff: true });
        v.refreshCaps(); })()""" % (rec, COMPARE), wait=True)
    gated = js(c, editor % 0)
    reason = js(c, f"[...{COMPARE}.panes[0].techSelect.options].find((o) => o.value === 'saved:named:poisson fit')?.title")
    r.check('a saved Screened Poisson is greyed out where the server has no MeshLab, saying why',
            bool(gated) and ['poisson fit', 'saved:named:poisson fit', True] in gated['saved'] and bool(reason), [gated, reason])
    js(c, f"(() => {{ const v = {COMPARE}; v.caps = window.__caps; v.refreshCaps(); v._closePop(); }})()")

    # Compare builds what was saved.
    js(c, f"(() => {{ const v = {COMPARE}; v.panes[1].techSelect.value = 'voxel2'; v._techniquePicked(v.panes[1].layers[0], 'voxel2'); }})()")
    js(c, "document.getElementById('compare-build').click()")
    built = c.wait_for(f"(() => {{ const l = {COMPARE}.panes[0].layers[0]; return l.state === 'ready' && !!l.mesh; }})()", 240)
    got = js(c, f"(() => {{ const l = {COMPARE}.panes[0].layers[0]; return [l.state, l.builtRequest?.voxel2_um, l.chip?.name?.textContent]; }})()")
    r.check('Compare builds the layer with the saved render, Detail 0.2 µm, and it keeps its name',
            bool(built) and got[1] == 0.2 and got[2] == 'export', got)


def comparelayerdiff(c: Chrome, r: Report, ctx):
    """The difference between two layers of one pane (2.173.0), with real clicks: a pane holding two
    renderings of one cell (`--diff-techs`; one technique twice gets a second setting on its second
    layer), Compare, the first layer's editor's "Difference with layer 2", and the Difference pane it
    adds: the first layer's surface colored, the legend naming both sides, its numbers (mean |d|, p95,
    max, the area differing by more than the threshold, the volumes), Swap turning it round with no
    second measurement, and the Panes box following."""
    r.start('comparelayerdiff: two layers of one pane, their difference in a pane of its own')
    boot(c, ctx.url)
    load(c, ctx.cell, source=ctx.source, mesh=False)
    _compare_tab(c, 1)
    techs = [t.strip() for t in ctx.diff_techs.split(',') if t.strip()][:2]
    _layers_to(c, 0, techs)
    if techs[0] == techs[1]:
        # One technique twice: the second layer under another setting, as a person tunes one.
        js(c, """(() => { const v = %s; const l = v.panes[0].layers[1]; const o = l.config.options;
            l.config.options = o.method === 'poisson' ? { ...o, poisson_weight: o.poisson_weight ? 0 : 4 }
              : { ...o, smooth_iterations: (o.smooth_iterations || 0) + 6 };
            v._deriveTech(l); v._touch(l); })()""" % COMPARE)
    _click_js(c, "document.getElementById('compare-build')")
    built = c.wait_for(f"{COMPARE}.panes[0].layers.every((l) => l.state === 'ready' && !!l.mesh)", 900)
    r.check('Compare builds both layers of the pane', bool(built),
            js(c, f"{COMPARE}.panes[0].layers.map((l) => [l.state, l.error?.error?.message ?? null])"))
    if not built:
        return
    # The first layer's chip opens its editor; its "Difference with layer 2" makes the Difference.
    _click_js(c, f"{_pane_el(0)}.layers[0].chip.name")
    c.settle(2)
    offered = js(c, f"{_pane_el(0)}.differenceButton?.textContent ?? null")
    r.check('the layer editor offers "Difference with layer 2"', offered == 'Difference with layer 2', offered)
    if offered is None:
        return
    _click_js(c, f"{_pane_el(0)}.differenceButton")
    done = c.wait_for(f"(() => {{ const p = {COMPARE}.panes[1]; return !!p && p.layers[0].state === 'ready' && !!p.layers[0].diff; }})()", 300)
    facts = js(c, f"""(() => {{ const v = {COMPARE}; const p = v.panes[1]; const l = p?.layers[0];
        return l ? {{ panes: v.panes.length, box: document.getElementById('compare-panes').value, tech: l.config.tech,
          sides: l.diffSources, state: l.state, colored: l.colored, sameMesh: l.mesh === v.panes[0].layers[0].mesh,
          legend: l.legend.textContent, hidden: l.legend.hidden,
          bar: !!l.legend.querySelector('.diff-bar')?.style.background,
          error: l.error?.error?.message ?? null }} : null; }})()""")
    r.check('a Difference pane is added after the last, and the Panes box says 2',
            bool(done) and bool(facts) and facts['panes'] == 2 and facts['box'] == '2' and facts['tech'] == 'diff', facts)
    if not facts or not done:
        return
    r.check('it colors layer 1\'s own surface', facts['sameMesh'] and facts['colored'], facts)
    r.check('its legend names the two layers', 'pane 1 layer 1 against pane 1 layer 2' in facts['legend'], facts['legend'])
    r.check('with the shared diverging bar and its numbers: mean |d|, p95, max',
            facts['bar'] and all(w in facts['legend'] for w in ('mean |d|', 'p95', 'max', 'inside ← µm → outside')),
            facts['legend'])
    r.check('the area differing by more than the threshold, outside and inside, and the volume difference',
            all(w in facts['legend'] for w in ('differs by >', 'outside', 'inside', 'volume pane 1 layer 1 − pane 1 layer 2')),
            facts['legend'])
    # Every request for a difference from here on is counted (the page's fetch, wrapped).
    js(c, """(() => { window.__diffPosts = 0; const f = window.fetch;
        window.fetch = (u, o) => { if (/mesh-diff-job/.test(String(u?.url ?? u))) window.__diffPosts += 1; return f(u, o); }; })()""")
    # Swap from the Difference's editor, with real clicks: its chip, then ⇄ Swap.
    _click_js(c, f"{_pane_el(1)}.layers[0].chip.name")
    c.settle(2)
    _click_js(c, f"{_pane_el(1)}.diffSwapButton")
    c.settle(2)
    swapped = js(c, f"""(() => {{ const v = {COMPARE}; const l = v.panes[1].layers[0];
        return {{ sides: l.diffSources, state: l.state, sameMesh: l.mesh === v.panes[0].layers[1].mesh,
          legend: l.legend.textContent,
          posts: window.__diffPosts }}; }})()""")
    r.check('Swap colors layer 2\'s surface against layer 1 at once, without another measurement',
            swapped['sameMesh'] and swapped['state'] == 'ready' and swapped['posts'] == 0
            and 'pane 1 layer 2 against pane 1 layer 1' in swapped['legend'], swapped)
    sides = js(c, f"[...{_pane_el(1)}.editor.querySelectorAll('select.diff-side-a option')].map((o) => o.value)")
    r.check('its editor lists the two layers of pane 1 as sources', sides == ['0:0', '0:1'], sides)
    js(c, f'{COMPARE}._closePop()')
    if ctx.shots:
        # Turned back (layer 1 against layer 2), the whole tab in both themes.
        js(c, f'{COMPARE}.swapDifference({COMPARE}.panes[1].layers[0])')
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        for scheme in ('dark', 'light'):
            c.emulate('mac', 1440, 900, scheme)
            c.settle(3)
            (folder / f'layerdiff-{scheme}.png').write_bytes(c.shot())


def comparememory(c: Chrome, r: Report, ctx):
    r.start('compare: every setting comes back after a reload, for the signed-in user')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    r.check('the toolbar has no Annotations box', js(c, "document.getElementById('compare-annotations') === null"))
    _compare_tab(c, 3)
    pane = _pane_el(0)
    # Through the page's own controls: + adds a layer, its editor's color, annotations and opacity; the second
    # pane's technique; Sync cameras off; the third pane's shift box and a Z range.
    _click_js(c, f'{pane}.addButton')
    c.settle(2)
    _click_js(c, f'{pane}.layers[1].chip.name')
    c.settle(2)
    r.check('a layer\'s editor has an annotations box', js(c, f'!!{pane}.annotationsBox && !{pane}.editor.hidden'))
    _click_js(c, f'{pane}.annotationsBox')
    r.check('its box ticks the layer\'s annotations', bool(c.wait_for(f'{pane}.annotationsBox.checked', 5)))
    js(c, f"""(() => {{ const p = {pane}; p.opacityInput.value = '0.3';
        p.opacityInput.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()""")
    js(c, f'{COMPARE}.setLayerColor({pane}.layers[1], "#009e73")')
    js(c, f'{COMPARE}._closePop()')
    js(c, """(() => { const v = %s; const p = v.panes[1]; v._fillEditor(p, { keepOpen: true });
        p.techSelect.value = 'tube'; p.techSelect.dispatchEvent(new Event('change', { bubbles: true })); })()""" % COMPARE)
    js(c, """(() => { const s = document.getElementById('compare-sync'); s.checked = false;
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    _click_js(c, f'{_pane_el(2)}.shiftBox')
    r.check('pane 3\'s Position shift box ticks', bool(c.wait_for(f'{_pane_el(2)}.shift === true', 5)))
    js(c, f'{COMPARE}.setZRange({_pane_el(2)}, "1", "4")')
    user = js(c, "fetch('/api/admin/whoami').then((r) => r.json()).then((j) => j.user ?? '')", wait=True)
    kept = c.wait_for(f"""(() => {{ try {{ const all = JSON.parse(localStorage.getItem('sbfsem:compare-settings'));
        const s = all[{json.dumps(user)}]; return !!s && s.panes.length === 3 && s.panes[0].layers.length === 2
        && s.panes[2].zRange?.max === 4; }} catch (e) {{ return false; }} }})()""", 10)
    r.check(f'kept in this browser under the signed-in user ({user or "nobody"})', kept,
            js(c, "localStorage.getItem('sbfsem:compare-settings')"))

    boot(c, ctx.url, keep=True)
    c.emulate('mac', 1440, 900)
    back = c.wait_for(f'{COMPARE}.panes.length === 3 && {COMPARE}.panes[0].layers.length === 2', 20)
    got = js(c, f"""(() => {{ const v = {COMPARE}; const a = v.panes[0].layers[1].config; return {{
        panes: v.panes.length, select: document.getElementById('compare-panes').value,
        sync: document.getElementById('compare-sync').checked, synced: v.syncEnabled,
        color: a.color, opacity: a.opacity, annotations: a.annotations,
        first: v.panes[0].layers[0].config.annotations, tube: v.panes[1].layers[0].config.tech,
        shift: v.panes[2].shift, z: v.panes[2].zRange, built: v.panes.some((p) => p.layers.some((l) => l.mesh)) }}; }})()""")
    # Failed once in a full run against production (2026-12-16) with pane 3's shift off and everything else back,
    # and passed six times since: on a failure, what was kept for pane 3 and what the status line said.
    why = js(c, f"""(() => {{ let kept = null; try {{ kept = JSON.parse(localStorage.getItem('sbfsem:compare-settings'))
        [{json.dumps(user)}].panes[2].shift; }} catch (e) {{}} return {{ kept,
        status: document.getElementById('status').textContent.slice(0, 160) }}; }})()""")
    r.check('after a reload Render compare is as it was left: 3 panes, the second layer green at 0.3 with its '
            'annotations, Tube in pane 2, Sync cameras off, pane 3\'s shift and Z range; nothing built',
            back and got == {'panes': 3, 'select': '3', 'sync': False, 'synced': False, 'color': '#009e73',
                             'opacity': 0.3, 'annotations': True, 'first': False, 'tube': 'tube', 'shift': True,
                             'z': {'min': 1, 'max': 4}, 'built': False}, [got, why])
    boot(c, ctx.url)            # a clean page for the next section


OPTS_WINDOW = "document.getElementById('panel-compare-options')"


def compareoptions(c: Chrome, r: Report, ctx):
    r.start('compare: a layer\'s options in a window of their own, OK or a click away keeps them (2.68.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    _compare_tab(c, 2)
    pane = _pane_el(0)
    shown = f'!{OPTS_WINDOW}.hidden'
    # From the layer's editor, through its All options… button: under the layer's chip.
    _click_js(c, f'{pane}.layers[0].chip.name')
    c.settle(2)
    _click_js(c, f"[...{pane}.editor.querySelectorAll('button')].find((b) => b.textContent === 'All options…')")
    opened = c.wait_for(shown, 5)
    got = js(c, f"""(() => {{ const w = {OPTS_WINDOW}, v = {COMPARE}, chip = v.panes[0].layers[0].chip.el;
        const b = w.getBoundingClientRect(), a = chip.getBoundingClientRect();
        const top = document.elementFromPoint(b.left + b.width / 2, b.top + 20);
        return {{ editor: v.panes[0].editor.hidden, below: b.top >= a.bottom - 1 && b.top - a.bottom < 12,
          left: Math.abs(b.left - Math.max(8, a.left)) < 2, fixed: getComputedStyle(w).position === 'fixed',
          onTop: w.contains(top), inside: b.bottom <= innerHeight && b.right <= innerWidth,
          parts: [...w.children].map((e) => e.className.split(' ')[0]),
          steps: [...w.querySelectorAll('.rp-step')].map((e) => e.dataset.step),
          title: v.optionsPanel.title.textContent, tech: v.optionsPanel.techSelect.value,
          focus: document.activeElement === v.optionsPanel.techSelect }}; }})()""")
    r.check('All options… opens a window under the layer\'s chip, over the panes, laid out as the 3D render\'s '
            'panel (header, levels, steps, foot), its technique focused; the editor makes way',
            opened and got['editor'] and got['below'] and got['left'] and got['fixed'] and got['onTop']
            and got['inside'] and got['parts'] == ['rp-head', 'rp-levels', 'rp-body', 'rp-foot']
            and got['steps'] == ['technique', 'detail', 'connection', 'triangles'] and got['focus']
            and got['title'].startswith('Pane 1 — '), got)
    # A value typed and never entered, then a press on the other pane: kept, and the window closes.
    js(c, f"{COMPARE}.optionsPanel.levels.querySelector('[data-level-pick=\"3\"]').click()")
    c.settle(2)
    box = f"{COMPARE}.optionsPanel.form.control('smooth_iterations')"
    before = js(c, f'{pane}.layers[0].config.options.smooth_iterations')
    want = 4 if before != 4 else 5
    _click_js(c, box)
    js(c, f'{box}.select()')
    c.send('Input.insertText', text=str(want))
    c.settle(1)
    away = _xy(c, f"{_pane_el(1)}.el.querySelector('canvas')", scroll=False)
    c.click(away[0], away[1] - 60)
    got = js(c, f"""({{ hidden: {OPTS_WINDOW}.hidden, kept: {pane}.layers[0].config.options.smooth_iterations,
        built: {pane}.layers[0].task !== null && {pane}.layers[0].task !== undefined }})""")
    r.check(f'a press away keeps the value typed in Passes ({before} → {want}, no Enter) and closes the window; '
            'nothing is built until Compare', got == {'hidden': True, 'kept': want, 'built': False}, got)
    # The pane's arrow opens it under the arrow; OK closes it and gives focus back to the arrow.
    _click_js(c, f'{pane}.optsButton')
    c.wait_for(shown, 5)
    under = js(c, f"""(() => {{ const b = {OPTS_WINDOW}.getBoundingClientRect(),
        a = {pane}.optsButton.getBoundingClientRect(); return b.top >= a.bottom - 1 && b.top - a.bottom < 12; }})()""")
    _click_js(c, f'{COMPARE}.optionsPanel.ok')
    got = js(c, f"""({{ hidden: {OPTS_WINDOW}.hidden, focus: document.activeElement === {pane}.optsButton,
        expanded: {pane}.optsButton.getAttribute('aria-expanded') }})""")
    r.check('the arrow opens it under the arrow; OK closes it and gives focus back to the arrow',
            under and got == {'hidden': True, 'focus': True, 'expanded': 'false'}, [under, got])
    # Dragged by its header, and Esc closes it.
    _click_js(c, f'{pane}.optsButton')
    c.wait_for(shown, 5)
    start = js(c, f"(() => {{ const b = {OPTS_WINDOW}.getBoundingClientRect(); return [b.left, b.top]; }})()")
    hx, hy = _xy(c, f'{COMPARE}.optionsPanel.title', scroll=False)
    mouse = lambda kind, x, y, b, **k: c.send(  # noqa: E731
        'Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, **k)
    mouse('mouseMoved', hx, hy, 0)
    mouse('mousePressed', hx, hy, 1, clickCount=1)
    for k in range(1, 11):
        mouse('mouseMoved', hx + 15 * k, hy + 6 * k, 1)
        time.sleep(0.01)
    mouse('mouseReleased', hx + 150, hy + 60, 0, clickCount=1)
    c.settle(1)
    end = js(c, f"(() => {{ const b = {OPTS_WINDOW}.getBoundingClientRect(); return [b.left, b.top, b.bottom]; }})()")
    still = js(c, shown)
    moved = abs(end[0] - start[0] - 150) < 3 and (abs(end[1] - start[1] - 60) < 3 or end[2] >= js(c, 'innerHeight') - 9)
    r.check('dragged by its header it follows the pointer (held inside the page) and stays open',
            moved and still, {'start': start, 'end': end, 'open': still})
    c.key('Escape')
    r.check('Esc closes it', js(c, f'{OPTS_WINDOW}.hidden'))
    boot(c, ctx.url)            # a clean page for the next section


def errorthreshold(c: Chrome, r: Report, ctx):
    r.start('compare: the error map past the tolerance, and Hide within dragged with a real mouse (2.72.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 2)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'original'), (1, 'voxel2')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorAll(true)')
    _click_js(c, "document.getElementById('compare-build')")
    measured = c.wait_for(f"{COMPARE}.panes.every((p) => p.layers[0].deviation && p.layers[0].legendRefs?.hide)"
                          f" && !{COMPARE}.running", 300)
    c.settle(2)
    # What the surface's color buffer holds on the GPU side: the opacity of every vertex.
    alphas = f"""((i) => {{ const v = {COMPARE}, l = v.panes[i].layers[0]; let a = null;
        l.pane.renderer.scene.traverse((o) => {{ if (o.userData.part === 'surface' && o.name !== undefined
          && o.parent?.name === l.key) a = o.geometry.getAttribute('color'); }});
        if (!a || a.itemSize !== 4) return null;
        const s = l.deviation.vertex_signed_um, tol = l.deviation.signed.tolerance_um;
        let within = 0, faint = 0, ghost = 0, n = a.count;
        for (let k = 0; k < n; k += 1) {{
          const al = a.array[4 * k + 3];
          if (Math.abs(s[k]) <= tol) {{ within += 1; if (Math.abs(al - 0.125) < 1e-3) faint += 1; }}
          if (Math.abs(al - 0.04) < 1e-3) ghost += 1;
        }}
        return {{ n, within, faint, ghost, tol }}; }})"""
    got = js(c, f'{alphas}(0)')
    r.check('measured, the surface is drawn with an opacity a vertex, and every vertex within the tolerance '
            '(half the gap between annotated sections) is the faint gray, nothing a ghost',
            measured and got and got['within'] > 0 and got['faint'] == got['within'] and got['ghost'] == 0, got)
    camera = f'JSON.stringify({COMPARE}.panes[0].renderer.camera.position.toArray().map((x) => +x.toFixed(4)))'
    before = js(c, camera)
    # Which surface objects are drawn: a mesh drawn again is a new object with a new id.
    surfaces = f"""{COMPARE}.panes.map((p) => {{ let id = null; p.renderer.scene.traverse((o) => {{
        if (o.userData.part === 'surface' && o.parent?.name === p.layers[0].key) id = o.uuid; }}); return id; }})"""
    meshes = js(c, surfaces)
    slider = f'{COMPARE}.panes[0].layers[0].legendRefs.hide.slider'
    box = js(c, f"(() => {{ const b = {slider}.getBoundingClientRect(); return [b.left, b.right, b.top + b.height / 2]; }})()")
    x0, x1, y = box[0] + 4, box[0] + (box[1] - box[0]) * 0.4, box[2]
    mouse = lambda kind, x, yy, b, **k: c.send(  # noqa: E731
        'Input.dispatchMouseEvent', type=kind, x=x, y=yy, button='left', buttons=b, **k)
    mouse('mouseMoved', x0, y, 0)
    mouse('mousePressed', x0, y, 1, clickCount=1)
    for k in range(1, 13):
        mouse('mouseMoved', x0 + (x1 - x0) * k / 12, y, 1)
        time.sleep(0.02)
    mouse('mouseReleased', x1, y, 0, clickCount=1)
    c.settle(2)
    # The settings are kept 400 ms after the last change.
    c.wait_for(f"""(() => {{ try {{ return Object.values(JSON.parse(localStorage.getItem('sbfsem:compare-settings')))
        .some((s) => s.errorThreshold === {COMPARE}.errorThreshold); }} catch (e) {{ return false; }} }})()""", 5)
    state = js(c, f"""(() => {{ const v = {COMPARE}; return {{ thr: v.errorThreshold,
        outs: v.panes.map((p) => p.layers[0].legendRefs.hide.out.textContent),
        bar: v.panes[0].layers[0].legendRefs.bar.style.background.includes('0.04)'),
        kept: (() => {{ try {{ const all = JSON.parse(localStorage.getItem('sbfsem:compare-settings'));
          return Object.values(all).find((s) => s.errorThreshold === v.errorThreshold)?.errorThreshold ?? 0; }}
          catch (e) {{ return null; }} }})() }}; }})()""")
    after = js(c, f'{alphas}(0)')
    other = js(c, f'{alphas}(1)')
    r.check('dragging Hide within sets a threshold, shown in both panes\' legends, the bar ghosted between its '
            'sharp edges, and kept for the next visit',
            state['thr'] > 0.01 and len(set(state['outs'])) == 1 and state['outs'][0].endswith(' µm')
            and state['bar'] and abs((state['kept'] or 0) - state['thr']) < 1e-9, state)
    r.check('the surfaces nearer than it are ghosts (0.04) in both panes, rewritten in place: no new objects, '
            'and the drag did not turn the camera',
            after and after['ghost'] > 0 and other and other['ghost'] > 0
            and None not in meshes and js(c, surfaces) == meshes
            and js(c, camera) == before, {'after': after, 'other': other})
    # A reload puts the threshold back, and the next Compare paints with it.
    boot(c, ctx.url, keep=True)
    c.emulate('mac', 1440, 900)
    back = c.wait_for(f'{COMPARE} && {COMPARE}.errorThreshold > 0', 20)
    r.check('after a reload the threshold is as it was left', back
            and abs(js(c, f'{COMPARE}.errorThreshold') - state['thr']) < 1e-9, js(c, f'{COMPARE}.errorThreshold'))
    boot(c, ctx.url)            # a clean page for the next section


def worstspots(c: Chrome, r: Report, ctx):
    r.start('compare: the error map\'s Worst spots, opened and flown to with a real mouse (2.73.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 2)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'tube'), (1, 'voxel2')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorThreshold(0); {COMPARE}.setErrorAll(true)')
    _click_js(c, "document.getElementById('compare-build')")
    measured = c.wait_for(f"{COMPARE}.panes.every((p) => p.layers[0].deviation && p.layers[0].legendRefs?.hide)"
                          f" && !{COMPARE}.running", 300)
    c.settle(2)
    sent = js(c, f"""{COMPARE}.panes.map((p) => {{ const s = p.layers[0].deviation.signed_spots || [];
        return {{ n: s.length, sides: [...new Set(s.map((x) => x.side))].sort(),
          sorted: s.every((x, k) => !k || s[k - 1].excess_um3 >= x.excess_um3) }}; }})""")
    r.check('measured, each layer carries its worst spots by side, largest first',
            measured and all(x['n'] > 0 and x['sorted'] for x in sent), sent)
    hide = f'{COMPARE}.panes[0].layers[0].legendRefs.hide'

    def center(expr):
        b = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + Math.min(60, b.width / 2), "
                  f"b.top + b.height / 2]; }})()")
        return b[0], b[1]

    def click(x, y):
        for kind, b in (('mouseMoved', 0), ('mousePressed', 1), ('mouseReleased', 0)):
            c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, clickCount=1)
            time.sleep(0.03)

    click(*center(f'{hide}.spots'))
    c.settle(1)
    shown = js(c, f"""(() => {{ const h = {hide}, l = h.list; return {{ open: !l.hidden && {COMPARE}.panes[0].spots,
        label: h.spots.textContent, rows: l.querySelectorAll('button[data-spot]').length,
        first: l.querySelector('button[data-spot]')?.textContent,
        other: {COMPARE}.panes[1].layers[0].legendRefs.hide.list.hidden,
        scrolls: l.scrollHeight > l.clientHeight && getComputedStyle(l).overflowY === 'auto',
        inPane: l.getBoundingClientRect().top > {COMPARE}.panes[0].viewport.getBoundingClientRect().top }}; }})()""")
    r.check('the button on the Hide within row opens the list in its own pane only: at most ten rows, '
            'side, excess, worst and section, scrolling inside the legend',
            shown['open'] and 0 < shown['rows'] <= 10 and shown['other'] and shown['label'] == 'Worst spots ▾'
            and shown['first'] and shown['first'].startswith('1. too ') and ' µm³ · to ' in shown['first']
            and shown['inPane'], shown)
    # A row flies there: every pane (Sync cameras) ends with its target on the spot and turns about it.
    click(*center(f"{hide}.list.querySelector('button[data-spot]')"))
    flown = c.wait_for(f"""(() => {{ const v = {COMPARE}, s = v.panes[0].layers[0].deviation.signed_spots[0].xyz;
        const w = v.panes[0].renderer.toWorld(s, null);
        return v.panes.every((p) => {{ const t = p.renderer.controls.target.toArray(), q = p.renderer.pivotPoint();
          return q && t.every((x, k) => Math.abs(x - w[k]) < 1e-3) && q.every((x, k) => Math.abs(x - w[k]) < 1e-3); }}); }})()""", 10)
    status = js(c, "document.querySelector('#compare-status')?.textContent || ''")
    r.check('a row flies every pane to the spot and turns them about it, the pivot ring on it, the status '
            'saying which', flown and status.startswith('Pane 1: worst spot 1, too '), status)
    current = js(c, f"{hide}.list.querySelector('button[aria-current=\"true\"]')?.dataset.spot")
    r.check('the row flown to stays marked', current == '1', current)
    # Hide within leaves out the spots whose worst is nearer than it.
    js(c, f"{COMPARE}.setErrorThreshold(Math.max(...{COMPARE}.panes[0].layers[0].deviation.signed_spots.map((s) => s.max)) * 0.999)")
    left = js(c, f"""(() => {{ const l = {hide}.list; return {{ rows: l.querySelectorAll('button[data-spot]').length,
        note: l.querySelector('li.note')?.textContent || '' }}; }})()""")
    r.check('Hide within at the worst spot\'s worst leaves only it, and says how many it left out',
            left['rows'] == 1 and 'nearer than' in left['note'], left)
    js(c, f'{COMPARE}.setErrorThreshold(0)')
    c.wait_for("""(() => { try { return Object.values(JSON.parse(localStorage.getItem('sbfsem:compare-settings')))
        .some((s) => s.panes?.[0]?.spots === true && s.errorThreshold === 0); } catch (e) { return false; } })()""", 5)
    boot(c, ctx.url, keep=True)
    c.emulate('mac', 1440, 900)
    back = c.wait_for(f'{COMPARE} && {COMPARE}.panes[0]?.spots === true && {COMPARE}.panes[1]?.spots === false', 20)
    r.check('after a reload the list is open where it was left', back,
            js(c, f'{COMPARE} && {COMPARE}.panes.map((p) => p.spots)'))
    boot(c, ctx.url)            # a clean page for the next section



def sectionstrip(c: Chrome, r: Report, ctx):
    r.start('compare: the error map By section, opened, read and flown to with a real mouse (2.74.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 2)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'tube'), (1, 'voxel2')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorThreshold(0); {COMPARE}.setErrorAll(true)')
    _click_js(c, "document.getElementById('compare-build')")
    measured = c.wait_for(f"{COMPARE}.panes.every((p) => p.layers[0].deviation && p.layers[0].legendRefs?.hide)"
                          f" && !{COMPARE}.running", 300)
    c.settle(2)
    sent = js(c, f"""{COMPARE}.panes.map((p) => {{ const s = p.layers[0].deviation.signed_sections;
        if (!s) return null;
        return {{ n: s.section.length, up: s.section.every((v, k) => !k || v > s.section[k - 1]),
          same: ['too_big', 'too_small', 'worst', 'area', 'rim'].every((k) => s[k].length === s.section.length),
          xyz: s.worst_xyz.length === 3 * s.section.length }}; }})""")
    r.check('measured, each layer carries its error by section: ascending, every list as long',
            measured and all(x and x['n'] > 0 and x['up'] and x['same'] and x['xyz'] for x in sent), sent)
    hide = f'{COMPARE}.panes[0].layers[0].legendRefs.hide'

    def center(expr):
        b = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + b.width / 2, "
                  f"b.top + b.height / 2]; }})()")
        return b[0], b[1]

    def mouse(kind, x, y, buttons=0):
        c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left' if kind != 'mouseMoved' else 'none',
               buttons=buttons, clickCount=1 if kind != 'mouseMoved' else 0)
        time.sleep(0.03)

    def click(x, y):
        mouse('mouseMoved', x, y)
        mouse('mousePressed', x, y, 1)
        mouse('mouseReleased', x, y)

    closed = js(c, f"[{hide}.strip.hidden, {hide}.bySection.hidden]")
    click(*center(f'{hide}.bySection'))
    c.settle(1)
    shown = js(c, f"""(() => {{ const h = {hide}, cv = h.canvas, dpr = window.devicePixelRatio || 1;
        const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
        let painted = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) painted += 1;
        const s = {COMPARE}.panes[0].layers[0].deviation.signed_sections;
        return {{ open: !h.strip.hidden && {COMPARE}.panes[0].bySection, pressed: h.bySection.getAttribute('aria-pressed'),
          other: {COMPARE}.panes[1].layers[0].legendRefs.hide.strip.hidden,
          sharp: cv.width === Math.round(cv.clientWidth * dpr), painted, from: h.from.textContent, to: h.to.textContent,
          first: s.section[0], last: s.section.at(-1), readout: h.readout.textContent,
          inPane: cv.getBoundingClientRect().bottom <= {COMPARE}.panes[0].viewport.getBoundingClientRect().bottom + 1 }}; }})()""")
    r.check('By section, shut at first, opens the strip in its own pane only, painted at the screen\'s pixels, '
            'its ends the first and last annotated sections',
            closed == [True, False] and shown['open'] and shown['pressed'] == 'true' and shown['other']
            and shown['sharp'] and shown['painted'] > 0 and shown['from'] == str(shown['first'])
            and shown['to'] == str(shown['last']) and 'full height' in shown['readout'] and shown['inPane'], shown)
    # Point at the section with the tallest bar: the readout reads it.
    target = js(c, f"""(() => {{ const s = {COMPARE}.panes[0].layers[0].deviation.signed_sections;
        let k = 0; s.section.forEach((_, j) => {{ if (Math.max(s.too_big[j], s.too_small[j])
          > Math.max(s.too_big[k], s.too_small[k])) k = j; }}); return s.section[k]; }})()""")
    x, y = js(c, f"""(() => {{ const h = {hide}, b = h.canvas.getBoundingClientRect(), L = h.lanes;
        return [b.left + ((%d - L.first + 0.5) / L.count) * b.width, b.top + b.height / 2]; }})()""" % target)
    mouse('mouseMoved', x, y)
    c.settle(1)
    read = js(c, f'{hide}.readout.textContent')
    r.check('pointing at a section reads its two means, shares and farthest point',
            read.startswith(f'section {target}: ▲ ') and ' · ▼ ' in read, read)
    if ctx.shots:
        for width in (1440, 1024):
            for scheme in ('dark', 'light'):
                c.emulate('mac', width, 900, scheme)
                c.settle(2)
                js(c, f"{COMPARE}._refreshStrips()")
                box = js(c, f"""(() => {{ const b = {COMPARE}.panes[0].layers[0].legend.getBoundingClientRect();
                    return {{ x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }}; }})()""")
                folder = Path(ctx.shots)
                folder.mkdir(parents=True, exist_ok=True)
                (folder / f'sectionstrip-{width}-{scheme}.png').write_bytes(c.shot(clip=box))
        c.emulate('mac', 1440, 900)
        c.settle(2)
        x, y = js(c, f"""(() => {{ const h = {hide}, b = h.canvas.getBoundingClientRect(), L = h.lanes;
            return [b.left + ((%d - L.first + 0.5) / L.count) * b.width, b.top + b.height / 2]; }})()""" % target)
    # A click flies every pane (Sync cameras) to the section's farthest point and turns them about it.
    click(x, y)
    flown = c.wait_for(f"""(() => {{ const v = {COMPARE}, s = v.panes[0].layers[0].deviation.signed_sections;
        const k = s.section.indexOf({target}), w = v.panes[0].renderer.toWorld(s.worst_xyz.slice(3 * k, 3 * k + 3), null);
        return v.panes.every((p) => {{ const t = p.renderer.controls.target.toArray(), q = p.renderer.pivotPoint();
          return q && t.every((x, k) => Math.abs(x - w[k]) < 1e-3) && q.every((x, k) => Math.abs(x - w[k]) < 1e-3); }}); }})()""", 10)
    status = js(c, "document.querySelector('#compare-status')?.textContent || ''")
    r.check('a click flies every pane to the section\'s farthest point and turns them about it, the status '
            'saying which', flown and status.startswith(f'Pane 1: section {target}, too big '), status)
    mouse('mouseMoved', x, y - 200)
    c.settle(1)
    kept = js(c, f'{hide}.readout.textContent')
    r.check('the section flown to stays in the readout once the pointer leaves', kept.startswith(f'section {target}:'),
            kept)
    c.wait_for("""(() => { try { return Object.values(JSON.parse(localStorage.getItem('sbfsem:compare-settings')))
        .some((s) => s.panes?.[0]?.bySection === true); } catch (e) { return false; } })()""", 5)
    boot(c, ctx.url, keep=True)
    c.emulate('mac', 1440, 900)
    back = c.wait_for(f'{COMPARE} && {COMPARE}.panes[0]?.bySection === true && {COMPARE}.panes[1]?.bySection === false', 20)
    r.check('after a reload the strip is open where it was left', back,
            js(c, f'{COMPARE} && {COMPARE}.panes.map((p) => p.bySection)'))
    boot(c, ctx.url)            # a clean page for the next section


def difffaint(c: Chrome, r: Report, ctx):
    r.start('compare: the Difference map faint where the two renderings agree, as the error map is (2.78.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 4)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'voxel2'), (1, 'original'), (2, 'tube'), (3, 'diff')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorAll(false)')
    _click_js(c, "document.getElementById('compare-build')")
    built = c.wait_for(f"{COMPARE}.panes[3].layers[0].diff && !{COMPARE}.running", 300)
    c.settle(2)
    # The Difference surface's colors as the GPU holds them, against the error map's rule: 0.125 at 0,
    # solid from half the scale, linear between; and the second, see-through pass that draws the faint part.
    probe = f"""(() => {{ const l = {COMPARE}.panes[3].layers[0], d = l.diff.distance_um;
        const scale = l.config.scale ?? l.diff.scale_um; let a = null, wash = false;
        l.pane.renderer.scene.traverse((o) => {{ if (o.parent?.name !== l.key) return;
          if (o.userData.part === 'surface') a = o.geometry.getAttribute('color');
          if (o.userData.part === 'wash') wash = true;
          o.children?.forEach((ch) => {{ if (ch.userData.part === 'wash') wash = true; }}); }});
        if (!a) return null;
        let off = 0, faint = 0, solid = 0, worst = 0;
        for (let k = 0; k < a.count; k += 1) {{
          const want = Math.min(1, 0.125 + 0.875 * Math.abs(d[k]) / (0.5 * scale));
          const got = a.array[4 * k + 3];
          worst = Math.max(worst, Math.abs(got - want));
          if (Math.abs(got - want) > 1e-3) off += 1;
          if (got < 0.3) faint += 1;
          if (got === 1) solid += 1;
        }}
        return {{ n: a.count, item: a.itemSize, off, worst, faint, solid, wash, scale,
          bar: l.legend.querySelector('.diff-bar')?.style.background || '',
          sources: l.diffSources && [l.diffSources.a, l.diffSources.b] }}; }})()"""
    got = js(c, probe)
    r.check('the Difference pane is drawn with an opacity a vertex, by the error map\'s rule (0.125 where the '
            'two agree, solid from half the scale), with the see-through pass for the faint part',
            built and got and got['item'] == 4 and got['off'] == 0 and got['faint'] > 0 and got['solid'] > 0
            and got['wash'], got)
    r.check('its legend bar is the error map\'s faint bar: gray and see-through in the middle',
            'rgba(217,222,230,0.125)50%' in got['bar'].replace(' ', ''), got['bar'][:200])
    # A pinned scale paints again by it.
    js(c, f"""(() => {{ const l = {COMPARE}.panes[3].layers[0]; l.config.scale = {got['scale']} * 2;
        {COMPARE}._paintDiff(l, {{ keepCamera: true }}); }})()""")
    again = js(c, probe)
    r.check('a pinned scale paints by it: twice the scale, fewer solid vertices, the rule kept',
            again and again['off'] == 0 and again['solid'] < got['solid'] and again['scale'] == got['scale'] * 2,
            {k: again.get(k) for k in ('off', 'solid', 'scale')} if again else again)
    js(c, f"""(() => {{ const l = {COMPARE}.panes[3].layers[0]; l.config.scale = null;
        {COMPARE}._paintDiff(l, {{ keepCamera: true }}); }})()""")
    if ctx.shots:
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        for scheme in ('dark', 'light'):
            c.emulate('mac', 1440, 900, scheme)
            c.settle(3)
            box = js(c, f"""(() => {{ const b = {COMPARE}.panes[3].viewport.getBoundingClientRect();
                return {{ x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }}; }})()""")
            (folder / f'difffaint-{scheme}.png').write_bytes(c.shot(clip=box))
    boot(c, ctx.url)            # a clean page for the next section


def errordisplay(c: Chrome, r: Report, ctx):
    r.start('compare: the error map\'s Display panel, set with a real mouse (2.81.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 3)
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'tube'), (1, 'voxel2'), (2, 'diff')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorThreshold(0); {COMPARE}.setErrorAll(true)')
    _click_js(c, "document.getElementById('compare-build')")
    measured = c.wait_for(f"[0, 1].every((i) => {COMPARE}.panes[i].layers[0].deviation"
                          f" && {COMPARE}.panes[i].layers[0].legendRefs?.display) && {COMPARE}.panes[2].layers[0].diff"
                          f" && !{COMPARE}.running", 300)
    c.settle(2)
    disp = f'{COMPARE}.panes[0].layers[0].legendRefs.display'

    def center(expr):
        b = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + b.width / 2, "
                  f"b.top + b.height / 2]; }})()")
        return b[0], b[1]

    def click(x, y):
        for kind, b in (('mouseMoved', 0), ('mousePressed', 1), ('mouseReleased', 0)):
            c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, clickCount=1)
            time.sleep(0.03)

    # Every vertex's opacity as the GPU holds it, for pane i: within the tolerance, and the most opaque there.
    alphas = f"""((i) => {{ const l = {COMPARE}.panes[i].layers[0]; let a = null, pts = null;
        l.pane.renderer.scene.traverse((o) => {{ if (o.userData.part === 'surface' && o.parent?.name === l.key)
          a = o.geometry.getAttribute('color'); }});
        pts = l.pane.renderer.points.get(l.key) || null;
        if (!a || a.itemSize !== 4) return null;
        const s = l.deviation ? l.deviation.vertex_signed_um : l.diff.distance_um;
        const tol = l.deviation ? l.deviation.signed.tolerance_um : 0;
        let within = 0, withinMax = 0, blue = 0, amber = 0, minAlpha = 1;
        for (let k = 0; k < a.count; k += 1) {{
          const al = a.array[4 * k + 3], R = a.array[4 * k], B = a.array[4 * k + 2];
          minAlpha = Math.min(minAlpha, al);
          if (Math.abs(s[k]) <= tol || (!tol && s[k] === 0)) {{ within += 1; withinMax = Math.max(withinMax, al); }}
          if (al === 1 && B > R + 0.3) blue += 1;
          if (al === 1 && s[k] < 0 && R > B + 0.3) amber += 1;
        }}
        return {{ n: a.count, within, withinMax: +withinMax.toFixed(4), blue, amber, minAlpha: +minAlpha.toFixed(4),
          points: pts ? {{ size: pts.userData.size, style: pts.userData.rims,
            n: pts.geometry ? pts.geometry.getAttribute('position').count : null }} : null }}; }})"""
    surfaces = f"""{COMPARE}.panes.map((p) => {{ let id = null; p.renderer.scene.traverse((o) => {{
        if (o.userData.part === 'surface' && o.parent?.name === p.layers[0].key) id = o.uuid; }}); return id; }})"""
    meshes = js(c, surfaces)
    before = js(c, f'{alphas}(0)')
    diff_before = js(c, f'{alphas}(2)')
    r.check('measured, the map starts as before: by side, 0.125 where it agrees, rim points 3 px',
            measured and before and before['withinMax'] == 0.125 and before['blue'] > 0
            and before['points'] and before['points']['size'] == 3, before)
    click(*center(f'{disp}.button'))
    c.settle(1)
    shown = js(c, f"""(() => {{ const d = {disp}, v = d.values; return {{ open: !d.root.hidden,
        label: d.button.textContent, other: {COMPARE}.panes[1].layers[0].legendRefs.display.root.hidden,
        agree: v.agree.out.textContent, solid: v.solidAt.out.textContent, ghost: v.ghost.out.textContent,
        rim: v.rimSize.out.textContent, side: v.colors.buttons[0].classList.contains('on'),
        gap: v.tolerance.buttons[0].textContent, reset: d.reset.disabled }}; }})()""")
    r.check('Display opens its panel in its own pane, with the look as it is: by side, Agreeing 12.5 %, '
            'Solid from 50 %, Hidden 4 %, the section gap, rim points 3 px, nothing to reset',
            shown['open'] and shown['label'] == 'Display ▾' and shown['other'] and shown['agree'] == '12.5 %'
            and shown['solid'] == '50 %' and shown['ghost'] == '4 %' and shown['rim'] == '3 px'
            and shown['side'] and shown['gap'].startswith('±') and shown['reset'], shown)
    if ctx.shots:
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        for width in (1440, 1024):
            for scheme in ('dark', 'light'):
                c.emulate('mac', width, 900, scheme)
                c.settle(2)
                box = js(c, f"""(() => {{ const b = {COMPARE}.panes[0].layers[0].legend.getBoundingClientRect();
                    return {{ x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }}; }})()""")
                (folder / f'errordisplay-{width}-{scheme}.png').write_bytes(c.shot(clip=box))
        # The Difference's panel: the two settings it follows.
        js(c, f'{COMPARE}.setDisplayOpen({COMPARE}.panes[2], true)')
        for width in (1440, 1024):
            c.emulate('mac', width, 900)
            c.settle(2)
            box = js(c, f"""(() => {{ const b = {COMPARE}.panes[2].layers[0].legend.getBoundingClientRect();
                return {{ x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }}; }})()""")
            (folder / f'errordisplay-diff-{width}.png').write_bytes(c.shot(clip=box))
        js(c, f'{COMPARE}.setDisplayOpen({COMPARE}.panes[2], false)')
        c.emulate('mac', 1440, 900)
        c.settle(2)
    # Drag Agreeing to the left end: what agrees goes, in both panes, recolored in place.
    x0, x1, y = js(c, f"""(() => {{ const b = {disp}.values.agree.input.getBoundingClientRect();
        return [b.left + b.width * 0.125, b.left + 1, b.top + b.height / 2]; }})()""")
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=x0, y=y, button='none', buttons=0)
    c.send('Input.dispatchMouseEvent', type='mousePressed', x=x0, y=y, button='left', buttons=1, clickCount=1)
    for k in range(1, 9):
        c.send('Input.dispatchMouseEvent', type='mouseMoved', x=x0 + (x1 - x0) * k / 8, y=y, button='left', buttons=1)
        time.sleep(0.02)
    c.send('Input.dispatchMouseEvent', type='mouseReleased', x=x1 - 20, y=y, button='left', buttons=0, clickCount=1)
    c.settle(1)
    gone = [js(c, f'{alphas}({i})') for i in (0, 1, 2)]
    r.check('dragging Agreeing to 0 takes away what agrees in every pane, the Difference too, '
            'colored again where it is (no surface built again)',
            js(c, f'{COMPARE}.errorDisplay.agree') == 0 and all(g and g['within'] > 0 and g['withinMax'] == 0 for g in gone[:2])
            and diff_before and diff_before['minAlpha'] >= 0.125 and gone[2] and gone[2]['minAlpha'] < 0.05
            and js(c, surfaces) == meshes, {'before': diff_before, 'after': gone})
    click(*center(f"{disp}.values.colors.buttons[1]"))
    c.settle(1)
    size = js(c, f'{alphas}(0)')
    bar = js(c, f"""(() => {{ const r = {COMPARE}.panes[0].layers[0].legendRefs; return {{
        left: r.left.textContent, mid: r.middle.textContent, bar: r.bar.style.background.replace(/ /g, '') }}; }})()""")
    r.check('By size draws the too-small side in the amber-to-red ramp, no blue, and the bar runs from 0',
            size and size['blue'] == 0 and size['amber'] > 0 and bar['left'] == '0'
            and bar['mid'].startswith('off by') and bar['bar'].startswith('linear-gradient(toright,rgba(217,222,230,0)0%'),
            {'size': size, 'bar': bar})
    click(*center(f"{disp}.values.tolerance.buttons[1]"))
    c.settle(1)
    none = js(c, f'{alphas}(0)')
    r.check('Tolerance None starts the color at 0: within the section gap is no longer all faint',
            none and none['withinMax'] > 0, none)
    click(*center(f'{disp}.values.rims.input'))
    c.settle(1)
    off = js(c, f'{alphas}(0)')
    click(*center(f'{disp}.values.rims.input'))
    js(c, f"{COMPARE}.setErrorDisplay({{ rimSize: 6 }})")
    c.settle(1)
    big = js(c, f'{alphas}(1)')
    r.check('Rim points off takes them away, on again with size 6 draws them 6 px across in every pane',
            off and off['points'] is None and big and big['points'] and big['points']['size'] == 6,
            {'off': off and off['points'], 'big': big and big['points']})
    # The Difference's panel (2.83.0): its palette and surface, Wire clicked with a real mouse. Tube lies
    # inside Voxel remesh, so this Difference is A inside B: its solid vertices are blue, and turn green.
    ddisp = f'{COMPARE}.panes[2].layers[0].legendRefs.display'
    js(c, f'{COMPARE}.setDisplayOpen({COMPARE}.panes[2], true)')
    c.settle(1)
    dstate = f"""(() => {{ const l = {COMPARE}.panes[2].layers[0]; const out = {{}};
        l.pane.renderer.scene.traverse((o) => {{ if (o.parent?.name !== l.key || !o.userData.part) return;
          out[o.userData.part] = o.visible;
          if (o.userData.part !== 'surface') return;
          const a = o.geometry.getAttribute('color').array;
          if (!window.__dsolid) {{ window.__dsolid = [];
            for (let k = 0; k < a.length / 4; k += 1) if (a[4 * k + 3] > 0.99 && a[4 * k + 2] > a[4 * k] + 0.3) window.__dsolid.push(k); }}
          out.solid = window.__dsolid.length;
          out.blue = window.__dsolid.filter((k) => a[4 * k + 2] > a[4 * k + 1] + 0.05 && a[4 * k + 2] > a[4 * k]).length;
          out.green = window.__dsolid.filter((k) => a[4 * k + 1] > a[4 * k] + 0.3 && a[4 * k + 1] > a[4 * k + 2] + 0.3).length; }});
        return out; }})()"""
    js(c, 'window.__dsolid = null')
    dbefore = js(c, dstate)
    click(*center(f"[...{ddisp}.root.querySelectorAll('button')].find((b) => b.textContent === 'Wire')"))
    c.settle(1)
    js(c, f"""(() => {{ const w = {ddisp}.values.smallColor.color; w.value = '#00ff00';
        w.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()""")
    c.settle(1)
    dafter = js(c, dstate)
    r.check('the Difference\'s panel has the palette and the surface: Wire draws it on its wireframe only, and its '
            'solid A inside B turns from blue to the green picked, in place',
            dbefore.get('surface') is True and dafter.get('surface') is False and dafter.get('wireframe') is True
            and dbefore['solid'] > 0 and dbefore['blue'] == dbefore['solid'] and dafter['green'] == dbefore['solid']
            and js(c, f"{COMPARE}.errorDisplay.fill") == 'wire' and js(c, surfaces) == meshes,
            {'before': dbefore, 'after': dafter})
    js(c, f"{COMPARE}.setErrorDisplay({{ fill: 'solid', smallColor: '#3b73eb' }}); {COMPARE}.setDisplayOpen({COMPARE}.panes[2], false)")
    c.settle(1)
    c.wait_for("""(() => { try { return Object.values(JSON.parse(localStorage.getItem('sbfsem:compare-settings')))
        .some((s) => s.errorDisplay?.colors === 'size' && s.errorDisplay?.rimSize === 6 && s.panes?.[0]?.displayOpen); }
        catch (e) { return false; } })()""", 5)
    boot(c, ctx.url, keep=True)
    c.emulate('mac', 1440, 900)
    back = c.wait_for(f"""{COMPARE} && {COMPARE}.errorDisplay.colors === 'size' && {COMPARE}.errorDisplay.agree === 0
        && {COMPARE}.errorDisplay.tolerance === 'off' && {COMPARE}.errorDisplay.rimSize === 6
        && {COMPARE}.panes[0]?.displayOpen === true""", 20)
    r.check('after a reload the look and the open panel are as they were left', back,
            js(c, f'{COMPARE} && [{COMPARE}.errorDisplay, {COMPARE}.panes.map((p) => p.displayOpen)]'))
    js(c, f"{COMPARE}.setErrorDisplay({{ colors: 'side', agree: 0.125, solidAt: 0.5, ghost: 0.04, tolerance: 'auto', rims: true, rimSize: 3 }})")
    boot(c, ctx.url)            # a clean page for the next section

ERRMAP = 'window.sbfsem.errorMap'


def rendererror(c: Chrome, r: Report, ctx):
    r.start('3D render: a cell\'s error map, its legend and the shared Display panel, with a real mouse (2.82.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    _dismiss_offer(c)
    key = load(c, ctx.cell)
    k = json.dumps(key)

    def center(expr):
        b = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + b.width / 2, "
                  f"b.top + b.height / 2]; }})()")
        return b[0], b[1]

    def click(x, y):
        for kind, b in (('mouseMoved', 0), ('mousePressed', 1), ('mouseReleased', 0)):
            c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, clickCount=1)
            time.sleep(0.03)

    sec = """((name) => [...document.querySelectorAll('.cell-section')]
        .find((s) => s.querySelector('.sec-name')?.textContent === name))"""
    # What the GPU holds: the surface's color attribute and the rims.
    gpu = f"""(() => {{ const R = window.sbfsem.renderer; let surf = null;
        R.meshes.get({k})?.traverse((o) => {{ if (o.userData.part === 'surface') surf = o; }});
        const a = surf?.geometry.getAttribute('color'); const p = R.points.get({k});
        let red = 0, faint = 0;
        if (a && a.itemSize === 4) for (let i = 0; i < a.count; i += 1) {{
          const R0 = a.array[4 * i], B = a.array[4 * i + 2], al = a.array[4 * i + 3];
          if (al === 1 && R0 > B + 0.3) red += 1; if (al < 0.2) faint += 1; }}
        return {{ size: a ? a.itemSize : null, n: a ? a.count : 0, red, faint,
          rims: p ? {{ kind: p.userData.rims, size: p.userData.size, parts: p.children?.length ?? 0, visible: p.visible }} : null }}; }})()"""
    js(c, "document.querySelector('#neuron-list > .neuron-item .chev').click()")
    c.settle(1)
    # The panel lays out as the cell's layers arrive (fetched ahead a second after the draw), so a click
    # measured into it can land on the next section's head instead: in the full run the Error map stayed
    # folded and its switch was not there (2.190.0 to 2.192.0).  Click once it holds still, and again if
    # it missed; the panel remembers an open section through its rebuilds.
    head = f"{sec}('Error map')?.querySelector('.section-head')"
    for _ in range(3):
        c.wait_for(f"!!{head}", 20)
        steady(c, head, interval=0.3)
        if js(c, f"{head}.getAttribute('aria-expanded')") == 'true':
            break
        click(*center(head))
        if c.wait_for(f"{head}?.getAttribute('aria-expanded') === 'true'", 3):
            break
    box = f"{sec}('Error map')?.querySelector('input[type=checkbox]')"
    c.wait_for(f"!!{box}", 20)
    steady(c, box, interval=0.3)
    click(*center(box))
    ready = c.wait_for(f"{ERRMAP}.statusOf({k}).status === 'ready' && !!window.sbfsem.renderer.points.get({k})", 240)
    c.settle(2)
    painted = js(c, gpu)
    legend = js(c, """(() => { const g = document.querySelector('.render-error-legend');
        return g && { hidden: g.hidden, text: g.innerText }; })()""")
    summary = js(c, f"{sec}('Error map').querySelector('.sec-summary').textContent")
    r.check('the Error map switch measures the surface on screen and paints it: four numbers a vertex, red where it '
            'is too big, faint where it agrees, the rims as 3 px dots; the panel and the legend give the numbers',
            ready and painted['size'] == 4 and painted['red'] > 0 and painted['faint'] > 0
            and painted['rims'] and painted['rims']['kind'] == 'dots' and painted['rims']['size'] == 3
            and legend and not legend['hidden'] and 'too big' in legend['text'] and summary.startswith('too big'),
            {'gpu': painted, 'legend': legend, 'summary': summary})
    # The legend opens brief (2.82.0): its ▴ shows the settings.
    brief = js(c, """(() => { const g = document.querySelector('.render-error-legend');
        return { brief: g.classList.contains('stage-brief'), height: Math.round(g.getBoundingClientRect().height) }; })()""")
    click(*center(f"{ERRMAP}.legend.stage.more"))
    c.settle(1)
    r.check('the legend opens brief, a few lines tall; ▴ opens it full',
            brief['brief'] and brief['height'] <= 88 and  # three lines since 2.130.0
             js(c, f'{ERRMAP}.stage') == 'full', brief)
    disp = "document.querySelector('.render-error-legend .display-toggle')"
    click(*center(disp))
    c.settle(1)
    panel = "document.querySelector('.render-error-legend .error-display')"
    line = f"[...{panel}.querySelectorAll('button')].find((b) => b.textContent === 'Line')"
    click(*center(line))
    c.settle(1)
    stroke = f"[...{panel}.querySelectorAll('input[type=range]')].find((s) => s.getAttribute('aria-label').startsWith('Width of the outline'))"
    js(c, f"(() => {{ const s = {stroke}; s.value = '3'; s.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()")
    c.settle(1)
    lined = js(c, gpu)
    shared = js(c, "(() => { try { return JSON.parse(localStorage.getItem('sbfsem:error-display')); } catch (e) { return null; } })()")
    r.check('Display → Line joins each annotation\'s rim into a line, a 1.5 px stroke adds the dark line under it, '
            'the surface is not built again, and the look is the page\'s one (what Render compare reads)',
            lined['rims'] and lined['rims']['kind'] == 'line' and lined['rims']['parts'] == 2
            and lined['n'] == painted['n'] and shared and shared.get('rimStyle') == 'line'
            and shared.get('rimStroke') == 1.5 and js(c, f"{COMPARE}.errorDisplay.rimStyle") == 'line',
            {'gpu': lined['rims'], 'look': shared})
    one = f"[...{panel}.querySelectorAll('button')].find((b) => b.textContent === 'One color')"
    click(*center(one))
    c.settle(1)
    fixed = js(c, f"""(() => {{ const p = window.sbfsem.renderer.points.get({k});
        const m = p?.children.find((x) => x.renderOrder === 5); const a = m?.geometry.getAttribute('lineColor');
        return a ? [...a.array.slice(0, 3)].map((v) => +v.toFixed(3)) : null; }})()""")
    r.check('One color draws every rim white (the default color), solid', fixed == [1, 1, 1], fixed)
    # Hide within, dragged: what is nearer than it goes faint.
    x0, x1, y = js(c, """(() => { const b = document.querySelector('.render-error-legend .error-threshold input[type=range]')
        .getBoundingClientRect(); return [b.left + 2, b.left + b.width * 0.5, b.top + b.height / 2]; })()""")
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=x0, y=y, button='none', buttons=0)
    c.send('Input.dispatchMouseEvent', type='mousePressed', x=x0, y=y, button='left', buttons=1, clickCount=1)
    for i in range(1, 9):
        c.send('Input.dispatchMouseEvent', type='mouseMoved', x=x0 + (x1 - x0) * i / 8, y=y, button='left', buttons=1)
        time.sleep(0.02)
    c.send('Input.dispatchMouseEvent', type='mouseReleased', x=x1, y=y, button='left', buttons=0, clickCount=1)
    c.settle(1)
    hid = js(c, gpu)
    # Half way is where the color turns solid (Solid from 50 %): every solid red vertex is past it and stays.
    r.check('Hide within, dragged half way, leaves more of the surface faint and keeps the solid red, in place',
            js(c, f'{ERRMAP}.threshold') > 0 and hid['faint'] > painted['faint'] and 0 < hid['red'] <= painted['red']
            and hid['n'] == painted['n'], {'before': painted, 'after': hid, 'threshold': js(c, f'{ERRMAP}.threshold')})
    if ctx.shots:
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        js(c, "document.querySelector('#reset-view, [data-action=reset-view]')?.click()")
        for width in (1440, 1024):
            for scheme in ('dark', 'light'):
                c.emulate('mac', width, 900, scheme)
                c.settle(2)
                (folder / f'rendererror-{width}-{scheme}.png').write_bytes(c.shot())
        c.emulate('mac', 1440, 900)
        c.settle(1)
    # Off: plain again, the rims and the legend gone; on: painted from the map it has, not measured again.
    asked = js(c, "performance.getEntriesByType('resource').filter((e) => e.name.includes('mesh-deviation-job')).length")
    click(*center(f"{sec}('Error map').querySelector('input[type=checkbox]')"))
    c.settle(1)
    plain = js(c, gpu)
    off_legend = js(c, "document.querySelector('.render-error-legend').hidden")
    click(*center(f"{sec}('Error map').querySelector('input[type=checkbox]')"))
    c.wait_for(f"{ERRMAP}.statusOf({k}).status === 'ready' && !!window.sbfsem.renderer.points.get({k})", 30)
    c.settle(1)
    again = js(c, gpu)
    asked_after = js(c, "performance.getEntriesByType('resource').filter((e) => e.name.includes('mesh-deviation-job')).length")
    r.check('off draws the surface plain, without rims or legend; on again paints it from the map it has, '
            'without measuring it again',
            plain['size'] is None and plain['rims'] is None and off_legend and again['size'] == 4
            and again['rims'] and asked_after == asked, {'plain': plain, 'again': again, 'asked': [asked, asked_after]})
    # 2.120.0: the Display panel's Overview look draws the error along the skeleton and puts the rings away.
    js(c, f"{ERRMAP}.setStage('full'); {ERRMAP}.setDisplayOpen(true)")
    c.settle(1)
    ribbon = f"""(() => {{ const R = window.sbfsem.renderer; const g = R.errorRibbons.get({k});
        const look = {ERRMAP}.look.get(); const d = R.discs.get({k});
        let orange = 0;
        const over = g?.children[g.children.length - 1]; const a = over?.geometry.getAttribute('lineColor');
        let green = 0;
        if (a) for (let i = 0; i < a.count; i += 1) {{ if (a.array[3 * i] > a.array[3 * i + 2] + 0.3) orange += 1;
          else if (a.array[3 * i + 1] > a.array[3 * i] + 0.1 && a.array[3 * i + 1] > a.array[3 * i + 2] + 0.1) green += 1; }}
        return {{ links: g?.userData.links ?? 0, parts: g?.children.length ?? 0, width: g?.userData.width ?? null,
          orange, green, quiet: R._quietCells.has({k}), discs: d ? d.visible : null, rims: !!R.points.get({k}),
          ribbon: look.ribbon, big: look.bigColor }}; }})()"""
    before = js(c, ribbon)
    js(c, f"window.sbfsem.renderer.setDiscs({k}, [{{ id: 1, xyz_um: [0, 0, 0], radius_um: 1, z: 1 }}], {{}})")
    click(*center(f"[...{panel}.querySelectorAll('button')].find((b) => b.textContent === 'Overview look')"))
    c.wait_for(f"!!window.sbfsem.renderer.errorRibbons.get({k})", 20)
    c.settle(1)
    overview = js(c, ribbon)
    click(*center(f"{panel}.querySelector('button.reset')"))
    c.settle(1)
    back = js(c, ribbon)
    js(c, f"window.sbfsem.renderer.removeDiscs({k})")
    r.check('Overview look draws the error along the skeleton, a line under a line 5 px wide with links too big in orange or, where only between annotations, green; it '
            'puts the cell\'s rings and the rims away; Reset takes the ribbon away and brings them back',
            before['links'] == 0 and not before['quiet']
            and overview['links'] > 10 and overview['parts'] == 2 and overview['width'] == 5 and overview['orange'] + overview['green'] > 0
            and overview['quiet'] and overview['discs'] is not True and not overview['rims'] and overview['big'] == '#ff8a1f'
            and back['links'] == 0 and not back['quiet'] and back['rims'] and not back['ribbon'],
            {'before': before, 'overview': overview, 'back': back})
    # 2.123.0: whiskers, and the Section view opened from the legend.
    whisk = f"""(() => {{ const g = window.sbfsem.renderer.errorWhiskers.get({k});
        const a = g?.children[g.children.length - 1]?.geometry.getAttribute('lineColor'); let red = 0, blue = 0;
        if (a) for (let i = 0; i < a.count; i += 6) {{ if (a.array[3 * i] > a.array[3 * i + 2]) red += 1; else blue += 1; }}
        return {{ n: g?.userData.links ?? 0, red, blue }}; }})()"""
    box = f"[...{panel}.querySelectorAll('input[type=checkbox]')].find((i) => i.getAttribute('aria-label') === \"Draw the rims' error as lines\")"
    click(*center(box))
    c.settle(1)
    whiskers_on = js(c, whisk)
    click(*center(box))
    c.settle(1)
    whiskers_off = js(c, whisk)
    r.check('Display → Whiskers draws a line from each rim point past the tolerance, red where the render is too '
            'big there and blue where too small; unticked takes them away',
            whiskers_on['n'] > 10 and whiskers_on['red'] + whiskers_on['blue'] == whiskers_on['n']
            and whiskers_on['red'] > 0 and whiskers_off['n'] == 0, {'on': whiskers_on, 'off': whiskers_off})
    click(*center("document.querySelector('.render-error-legend .section-toggle')"))
    c.wait_for(f"{ERRMAP}.section?.open && {ERRMAP}.section.key === {k} && !!window.sbfsem.renderer.lines.get({k})", 30)
    c.settle(2)
    sect = f"""(() => {{ const P = {ERRMAP}.section; const root = document.querySelector('.error-section');
        const b = root.getBoundingClientRect(); const cv = root.querySelector('canvas');
        const ctx = cv.getContext('2d'); const d = ctx.getImageData(0, 0, cv.width, cv.height).data; let colored = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[i + 2]) > 60) colored += 1;
        return {{ open: P.open, hidden: root.hidden, section: P.view.section, worst: P.worstAt,
          title: root.querySelector('.title').textContent, box: [Math.round(b.width), Math.round(b.height)], colored,
          scale: P.view.getView().scale, line: !!window.sbfsem.renderer.lines.get({k}),
          cut: P.contour().length / 6 }}; }})()"""
    opened = js(c, sect)
    click(*center("[...document.querySelectorAll('.error-section .head button')].find((b) => b.textContent === '▶')"))
    c.settle(1)
    stepped = js(c, sect)
    click(*center("[...document.querySelectorAll('.error-section .head button')].find((b) => b.textContent === '✕')"))
    c.settle(1)
    closed = js(c, f"({{ hidden: document.querySelector('.error-section').hidden, "
                   f"line: !!window.sbfsem.renderer.lines.get({k}), open: {ERRMAP}.sectionOpen }})")
    r.check('Section, in the legend, opens the cell\'s section farthest off, framed on one annotation, with the cut '
            'filled in the map\'s colors and drawn as a line in the 3D view; ▶ goes to the next annotated section; '
            '✕ closes it and takes the line away',
            opened['open'] and not opened['hidden'] and opened['section'] == opened['worst']
            and f"section {opened['section']}" in opened['title'] and opened['box'][0] > 300 and opened['colored'] > 50
            and opened['scale'] > 5 and opened['line'] and opened['cut'] > 3
            and stepped['section'] > opened['section'] and stepped['line']
            and closed['hidden'] and not closed['line'] and not closed['open'],
            {'opened': opened, 'stepped': stepped, 'closed': closed})
    # 2.139.0: the worst spots as a list; a row flies there and brings the Section view.  (Drawn as pins on the
    # cell too until 2.157.0: none must be drawn now.)
    spots = f"""(() => {{ const E = {ERRMAP};
        const rows = [...document.querySelectorAll('.render-error-legend .worst-spots li')];
        const R = window.sbfsem.renderer;
        return {{ open: E.spotsOpen, drawn: 'errorPins' in R,
          shown: !document.querySelector('.render-error-legend .worst-spots')?.hidden,
          rows: rows.filter((li) => li.querySelector('button')).map((li) => li.textContent),
          notes: rows.filter((li) => !li.querySelector('button')).map((li) => li.textContent),
          current: document.querySelector('.render-error-legend .worst-spots [aria-current]')?.textContent ?? null,
          target: R.controls.target.toArray(), section: E.section?.open ? E.section.view.section : null,
          want: E.cells.get({k}).spots?.length ?? 0,
          first: (() => {{ const c = E.cells.get({k}); if (!c.spots) return null;
            const s = c.spots.find((x) => !x.between) || c.spots[0];
            return {{ world: R.toWorld(s.xyz, c.record.source).toArray?.() ?? R.toWorld(s.xyz, c.record.source), section: s.section }}; }})() }}; }})()"""
    no_pins = js(c, spots)
    click(*center("document.querySelector('.render-error-legend .spots-toggle')"))
    c.settle(1)
    pinned = js(c, spots)
    click(*center("document.querySelector('.render-error-legend .section-toggle')"))
    c.wait_for(f"{ERRMAP}.section?.open && {ERRMAP}.section.key === {k}", 30)
    c.settle(2)
    click(*center("document.querySelector('.render-error-legend .worst-spots button')"))
    # The flight eases in over 1.4 s; headless, frames come slowly.
    c.wait_for(f"""(() => {{ const R = window.sbfsem.renderer; const c = {ERRMAP}.cells.get({k});
        const s = c.spots.find((x) => !x.between) || c.spots[0]; const w = R.toWorld(s.xyz, c.record.source);
        const t = R.controls.target; return Math.hypot(t.x - w[0], t.y - w[1], t.z - w[2]) < 0.05; }})()""", 30)
    flown = js(c, spots)
    click(*center("document.querySelector('.render-error-legend .section-toggle')"))
    click(*center("document.querySelector('.render-error-legend .spots-toggle')"))
    c.settle(1)
    unpinned = js(c, spots)
    near = lambda a, b: sum((x - y) ** 2 for x, y in zip(a, b, strict=True)) ** 0.5 < 0.05  # noqa: E731
    r.check('Spots, in the legend, lists the worst spots, numbered, with nothing drawn on the cell; a row flies to its '
            'spot, is marked, and brings the section it lies on to the Section view; Spots again closes the list',
            not no_pins['open'] and not no_pins['shown'] and not no_pins['drawn']
            and pinned['open'] and pinned['shown'] and 0 < len(pinned['rows']) <= 10
            and pinned['rows'][0].startswith('1. ') and not pinned['drawn']
            and flown['current'] == flown['rows'][0] and near(flown['target'], flown['first']['world'])
            # The section the point lies on, which is within a few of its annotation's.
            and flown['section'] is not None and abs(flown['section'] - flown['first']['section']) <= 10
            and not unpinned['open'] and not unpinned['shown'],
            {'none': no_pins, 'pinned': pinned, 'flown': flown, 'unpinned': unpinned})
    # 2.130.0: the error as a share of the local radius, and the surface between annotated sections.
    pick = lambda text: f"[...{panel}.querySelectorAll('button.choice')].find((b) => b.textContent === '{text}')"  # noqa: E731
    state = f"""(() => {{ const E = {ERRMAP}; const c = E.cells.get({k}); const v = E._values(c);
        const m = window.sbfsem.renderer.meshes.get({k}); let green = 0, red = 0, n = 0;
        const a = c.buffers.surface; for (let i = 0; i < v.mask.length; i += 1) {{ if (!v.mask[i]) continue; n += 1;
          if (a[4 * i + 1] > a[4 * i] && a[4 * i + 1] > a[4 * i + 2]) green += 1; else if (a[4 * i] > a[4 * i + 2] + 0.05) red += 1; }}
        return {{ unit: E.unit(), scale: E.scale(), um: E.umScale(), middle: E.legend.middle.textContent,
          brief: E.legend.brief.textContent, spans: v.spans, between: n, green, red, drawn: !!m }}; }})()"""
    um = js(c, state)
    click(*center(pick('× radius')))
    c.settle(1)
    shares = js(c, state)
    click(*center(pick('µm')))
    c.settle(1)
    r.check('Display → Error in × radius draws the error as a share of the local radius: the bar says so, the scale '
            'is the map\'s own in shares, and µm puts the distance back',
            um['unit'] == 'µm' and shares['unit'] == '× radius' and '× radius' in shares['middle']
            and shares['scale'] > 0 and abs(shares['scale'] - um['scale']) > 1e-6
            and abs(shares['um'] - um['scale']) < 1e-9 and js(c, state)['unit'] == 'µm',
            {'um': um, 'shares': shares})
    click(*center(pick('As error')))
    c.settle(1)
    as_error = js(c, state)
    click(*center(pick('Agreeing')))
    c.settle(1)
    plain = js(c, state)
    click(*center(pick('Own color')))
    c.settle(1)
    back = js(c, state)
    r.check('the legend says how much of the surface lies between annotated sections, and it is drawn in its own '
            'color (green) to start; Display → Between draws it as error, as agreeing, or in its own color again',
            'between annotations' in um['brief'] and um['between'] > 10
            and um['spans'] == 'mark' and um['green'] == um['between']
            and as_error['spans'] == 'error' and as_error['red'] > 0 and as_error['green'] == 0
            and plain['spans'] == 'plain' and plain['green'] == 0 and plain['red'] == 0
            and back['spans'] == 'mark' and back['green'] == um['green'],
            {'um': um, 'as_error': as_error, 'plain': plain, 'back': back})
    js(c, f"{COMPARE}.setErrorDisplay({{ colors: 'side', agree: 0.125, solidAt: 0.5, ghost: 0.04, tolerance: 'auto', "
          f"rims: true, rimSize: 3, rimStyle: 'dots', rimStroke: 0, rimPaint: 'error' }}); {ERRMAP}.setThreshold(0); "
          f"{ERRMAP}.setStage('brief')")
    boot(c, ctx.url)            # a clean page for the next section


def comparesave(c: Chrome, r: Report, ctx):
    """Render compare's Save… and Open… (2.84.0), with a real mouse: three panes built and measured,
    saved to a file, then opened on a fresh page with nothing loaded: the cell is loaded, every pane
    comes back as it was (settings, look, renders, error maps, the Difference, cameras) and nothing
    is built or measured for Render compare."""
    r.start('compare: Save… and Open… put everything back on a fresh page (2.84.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 3, stage='brief')
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'tube'), (1, 'voxel2'), (2, 'diff')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorAll(true)')
    _click_js(c, "document.getElementById('compare-build')")
    built = c.wait_for(f"[0, 1].every((i) => {COMPARE}.panes[i].layers[0].deviation) && {COMPARE}.panes[2].layers[0].diff"
                       f" && !{COMPARE}.running", 300)
    c.settle(2)
    # Settings of every kind: a stage, the panel open, Hide within, the look, a layer's color, a pane maximized.
    js(c, f"""(() => {{ const v = {COMPARE}; v.setLegendStage(v.panes[1], 'full'); v.setDisplayOpen(v.panes[1], true);
        v.setErrorThreshold(0.05); v.setErrorDisplay({{ bigColor: '#00ff00', fill: 'both', opacity: 0.7 }});
        v.setLayerColor(v.panes[0].layers[0], '#ff8800'); v.setSpotsOpen(v.panes[0], true); }})()""")
    c.settle(2)
    # What is on the GPU: each pane's surface colors summed, and the cameras.
    held = f"""(() => {{ const v = {COMPARE}; return {{
        panes: v.panes.length, cell: document.getElementById('compare-cell').value,
        settings: JSON.stringify(v.settings()),
        states: v.panes.map((p) => p.layers.map((l) => l.state)),
        gpu: v.panes.map((p) => {{ let n = 0, sum = 0; p.renderer.scene.traverse((o) => {{
          if (o.userData.part === 'surface' && o.parent?.name === p.layers[0].key) {{
            const a = o.geometry.getAttribute('color'); if (a) {{ n = a.count; for (let k = 0; k < a.array.length; k += 1) sum += a.array[k]; }} }} }});
          return [n, +sum.toFixed(2)]; }}),
        cameras: v.panes.map((p) => (p.renderer.cameraState()?.position || []).map((x) => +x.toFixed(3))),
        maps: v.panes.map((p) => !!(p.layers[0].deviation || p.layers[0].diff)),
        look: v.errorDisplay.bigColor, spots: !!v.panes[0].spots }}; }})()"""
    before = js(c, held)
    # Save…, through a stand-in for Chrome's Save dialog that refuses the write as Chrome does when File
    # editing is blocked for the site (2.84.1: a managed Windows computer): the file is downloaded instead,
    # and the download is caught.
    js(c, """(() => { window.__download = null; window.__picked = 0;
        window.showSaveFilePicker = async () => { window.__picked += 1; return { name: 'x.sbfcompare',
          createWritable: async () => { throw new DOMException('An attempt was made to break through the security policy of the user agent.', 'SecurityError'); },
          remove: async () => {} }; };
        const click = HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download) { window.__download = { name: this.download, href: this.href }; return; }
          return click.call(this); }; })()""")
    # Save… opens the server's Save window (2.98.0); Download a copy in it is the file on this computer.
    _click_js(c, "document.getElementById('compare-save')")
    c.wait_for("document.getElementById('save-dialog').open && !document.getElementById('save-download').hidden", 10)
    _click_js(c, "document.getElementById('save-download')")
    saved = c.wait_for("window.__download", 120)
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('a Save dialog whose write the browser refuses: the file is downloaded instead, the status says why, '
            'and the next Save… downloads without asking',
            saved and js(c, 'window.__picked') == 1 and 'to your downloads' in status
            and 'would not write where you picked' in status and 'File editing' in status
            and js(c, "localStorage.getItem('sbfsem:compare-save')") == 'download', status)
    first = js(c, 'window.__download.href')
    js(c, 'window.__download = null')
    _click_js(c, "document.getElementById('compare-save')")
    c.wait_for("document.getElementById('save-dialog').open", 10)
    _click_js(c, "document.getElementById('save-download')")
    again = c.wait_for("window.__download", 120)
    r.check('... and the next Save… downloads without showing the dialog',
            again and js(c, 'window.__picked') == 1 and js(c, 'window.__download.href') != first,
            js(c, "document.getElementById('compare-status').textContent"))
    status = js(c, "document.getElementById('compare-status').textContent")
    b64 = js(c, """(async () => { const b = new Uint8Array(await (await fetch(window.__download.href)).arrayBuffer());
        let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
        return btoa(s); })()""", wait=True)
    name = js(c, 'window.__download.name')
    r.check('Save… writes one file, named for the cell and the panes, and says what it holds',
            built and saved and b64 and name.endswith('.sbfcompare') and name.startswith(f'c{ctx.cell} ')
            and status.startswith('Saved ') and '3 panes, 2 renders, 2 error maps, 1 Difference' in status,
            {'name': name, 'status': status, 'bytes': len(b64) * 3 // 4 if b64 else 0})
    if ctx.shots and b64:
        Path(ctx.shots).mkdir(parents=True, exist_ok=True)
        (Path(ctx.shots) / name).write_bytes(base64.b64decode(b64))

    # And on the server (2.98.0): a folder made in the Save window, the compare saved in it.
    folder = f'check-app-cmp-{int(time.time())}'
    _click_js(c, "document.getElementById('compare-save')")
    c.wait_for("document.getElementById('save-dialog').open", 10)
    js(c, """(() => { document.getElementById('save-new-folder').value = %s;
        document.getElementById('save-create-folder').click(); })()""" % json.dumps(folder))
    c.wait_for("document.getElementById('save-dialog').dataset.path === %s" % json.dumps(folder), 10)
    js(c, "document.getElementById('save-name').value = 'three panes'")
    _click_js(c, "document.getElementById('save-confirm')")
    on_server = c.wait_for("!document.getElementById('save-dialog').open"
                           " && document.getElementById('compare-status').textContent.includes('on the server')", 120)
    listing = js(c, "fetch('/api/store?path=' + encodeURIComponent(%s)).then((r) => r.json())" % json.dumps(folder),
                 wait=True)
    files = [(f['name'], f['kind']) for f in (listing or {}).get('files', [])]
    r.check('Save… on the server: a Render compare in the folder made for it, the status says so',
            bool(on_server) and files == [('three panes', 'compare')],
            {'files': files, 'status': js(c, "document.getElementById('compare-status').textContent")})

    # A fresh page: nothing stored, nothing loaded.
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    js(c, "document.querySelector('[data-view=compare]').click()")
    c.settle(2)
    fresh = js(c, f"({{ cells: {STATE}.neurons.size, panes: {COMPARE}.panes.length }})")
    js(c, f"""(() => {{ const v = {COMPARE}; window.__asked = [];
        const f = v.meshes.fetch.bind(v.meshes); v.meshes.fetch = (...a) => {{ window.__asked.push('mesh'); return f(...a); }};
        const api = window.sbfsem.api;
        for (const k of ['deviationJob', 'diffJob']) {{ const g = api[k]; api[k] = (...a) => {{ window.__asked.push(k); return g(...a); }}; }}
        window.__chooser = 0; const click = HTMLInputElement.prototype.click;
        HTMLInputElement.prototype.click = function () {{ if (this.type === 'file') {{ window.__chooser += 1; return; }} return click.call(this); }};
    }})()""")
    # Open… from the server: into the folder, the compare picked, Open.
    _click_js(c, "document.getElementById('compare-open')")
    c.wait_for("document.getElementById('open-dialog').open", 10)
    js(c, "window.sbfsem.openBrowser().cd(%s)" % json.dumps(folder), wait=True)
    c.wait_for("!!document.querySelector('#open-file-list tr[data-kind=compare]')", 10)
    _click_js(c, "document.querySelector('#open-file-list tr[data-kind=compare]')")
    _click_js(c, "document.getElementById('open-confirm')")
    opened = c.wait_for("document.getElementById('compare-status').textContent.startsWith('Opened')", 300)
    c.settle(3)
    after = js(c, held)
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('Open… from the server loads the cell on a page that has none, and says what it opened',
            fresh == {'cells': 0, 'panes': 4} and opened and after['cell'] == key
            and js(c, f"{STATE}.neurons.has({json.dumps(key)})") and '3 panes, 2 renders' in status
            and 'out of date' not in status, {'fresh': fresh, 'status': status})
    r.check('every setting comes back: the panes, each layer, the look, Hide within, the stages, Worst spots',
            after['panes'] == 3 and after['settings'] == before['settings'] and after['look'] == '#00ff00' and after['spots'],
            {'before': before['settings'][:300], 'after': after['settings'][:300]})
    r.check('every render, error map and the Difference come back current and painted as they were, nothing built or measured',
            after['states'] == before['states'] and all(s == ['ready'] for s in after['states'])
            and after['gpu'] == before['gpu'] and all(after['maps']) and js(c, 'window.__asked') == [],
            {'before': before['states'], 'after': after['states'], 'gpu': [before['gpu'], after['gpu']],
             'asked': js(c, 'window.__asked')})
    r.check('each pane\'s camera comes back', after['cameras'] == before['cameras'],
            {'before': before['cameras'], 'after': after['cameras']})
    # Compare then finds nothing to do.
    _click_js(c, "document.getElementById('compare-build')")
    c.settle(2)
    r.check('Compare after Open builds nothing: every pane is up to date',
            js(c, 'window.__asked') == [] and 'up to date' in js(c, "document.getElementById('compare-status').textContent"),
            js(c, "document.getElementById('compare-status').textContent"))
    # The file on this computer, through the Open window's From this computer…
    _click_js(c, "document.getElementById('compare-open')")
    c.wait_for("document.getElementById('open-dialog').open && !document.getElementById('open-from-file').hidden", 10)
    _click_js(c, "document.getElementById('open-from-file')")
    chooser = js(c, 'window.__chooser')
    js(c, """(() => { const raw = atob(%s); const b = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i += 1) b[i] = raw.charCodeAt(i);
        const input = document.getElementById('compare-open-file'); const dt = new DataTransfer();
        dt.items.add(new File([b], %s)); input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (json.dumps(b64), json.dumps(name)))
    reopened = c.wait_for("document.getElementById('compare-status').textContent.startsWith('Opened ' + %s)"
                          % json.dumps(name), 300)
    r.check('From this computer… asks for a file and opens it', chooser == 1 and bool(reopened),
            {'chooser': chooser, 'status': js(c, "document.getElementById('compare-status').textContent")})
    _delete(ctx.url.rstrip('/') + '/api/store/file?' + urllib.parse.urlencode({'path': folder, 'name': 'three panes', 'kind': 'compare'}))
    _delete(ctx.url.rstrip('/') + '/api/store/folders?' + urllib.parse.urlencode({'path': folder}))
    # A file that is not one is refused in words.
    js(c, """(() => { const input = document.getElementById('compare-open-file'); const dt = new DataTransfer();
        dt.items.add(new File(['{"cells": []}'], 'workspace.json')); input.files = dt.files;
        input.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    refused = c.wait_for("document.getElementById('compare-status').textContent.includes('could not be opened')", 30)
    r.check('a file that is not a saved Render compare is refused in words, and the panes stay',
            refused and js(c, f'{COMPARE}.panes.length') == 3,
            js(c, "document.getElementById('compare-status').textContent"))
    if ctx.shots:
        folder = Path(ctx.shots)
        for width in (1440, 1024):
            for scheme in ('dark', 'light'):
                c.emulate('mac', width, 900, scheme)
                c.settle(2)
                (folder / f'comparesave-{width}-{scheme}.png').write_bytes(c.shot())
        c.emulate('mac', 1440, 900)


def legendstages(c: Chrome, r: Report, ctx):
    r.start('compare: the error legend\'s three stages and the Display panel\'s surface, with a real mouse (2.82.0)')
    boot(c, ctx.url)
    c.emulate('mac', 1440, 900)
    key = load(c, ctx.cell)
    _compare_tab(c, 2, stage='brief')
    js(c, """(() => { const p = document.getElementById('compare-cell'); p.value = %s;
        p.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(key))
    for pane, tech in ((0, 'voxel2'), (1, 'tube')):
        js(c, """(() => { const t = %s.panes[%d].techSelect; t.value = '%s';
            t.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (COMPARE, pane, tech))
    js(c, f'{COMPARE}.setErrorThreshold(0); {COMPARE}.setErrorAll(true)')
    _click_js(c, "document.getElementById('compare-build')")
    measured = c.wait_for(f"{COMPARE}.panes.every((p) => p.layers[0].deviation && p.layers[0].legendRefs?.hide)"
                          f" && !{COMPARE}.running", 300)
    c.settle(2)

    def center(expr):
        b = js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + b.width / 2, "
                  f"b.top + b.height / 2]; }})()")
        return b[0], b[1]

    def click(x, y):
        for kind, b in (('mouseMoved', 0), ('mousePressed', 1), ('mouseReleased', 0)):
            c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, clickCount=1)
            time.sleep(0.03)

    pane = f'{COMPARE}.panes[0]'
    box = f"""(() => {{ const p = {pane}; const l = p.legend.getBoundingClientRect(); const e = p.el.getBoundingClientRect();
        const ch = p.stage.chip.getBoundingClientRect();
        return {{ stage: p.legendStage, hidden: p.legend.hidden, height: Math.round(l.height),
          chip: p.stage.chip.hidden ? null : {{ text: p.stage.chip.textContent, left: Math.round(ch.left - e.left),
            bottom: Math.round(e.bottom - ch.bottom) }},
          brief: p.layers[0].legendRefs.brief.textContent }}; }})()"""
    shots = Path(ctx.shots) if ctx.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)

    def shoot(name):
        if not shots:
            return
        for width in (1440, 1024):
            for scheme in ('dark', 'light'):
                c.emulate('mac', width, 900, scheme)
                c.settle(2)
                clip = js(c, f"""(() => {{ const b = {pane}.el.getBoundingClientRect();
                    return {{ x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }}; }})()""")
                (shots / f'legendstage-{name}-{width}-{scheme}.png').write_bytes(c.shot(clip=clip))
        c.emulate('mac', 1440, 900)
        c.settle(1)

    brief = js(c, box)
    r.check('a pane\'s legend opens brief: the error in two lines, no taller than 50 px, no chip',
            measured and brief['stage'] == 'brief' and not brief['hidden'] and brief['height'] <= 50
            and len(brief['brief'].split('\n')) == 2 and brief['chip'] is None, brief)
    shoot('brief')
    click(*center(f'{pane}.stage.more'))
    c.settle(1)
    full = js(c, box)
    r.check('▴ opens the full legend: the bar, Hide within and its buttons, taller',
            full['stage'] == 'full' and full['height'] > brief['height'] + 20, full)
    click(*center(f'{pane}.layers[0].legendRefs.display.button'))
    c.settle(1)
    shoot('full')
    panel = f'{pane}.layers[0].legendRefs.display.root'
    click(*center(f"[...{panel}.querySelectorAll('button')].find((b) => b.textContent === 'Wire')"))
    c.settle(1)
    parts = f"""(() => {{ const p = {pane}; const l = p.layers[0]; const out = {{}};
        p.renderer.scene.traverse((o) => {{ if (o.parent?.name === l.key && o.userData.part) out[o.userData.part] = o.visible; }});
        let surf = null; p.renderer.scene.traverse((o) => {{ if (o.userData.part === 'surface' && o.parent?.name === l.key) surf = o; }});
        out.unlit = !!surf?.material?.userData?.unlit || surf?.material?.type === 'MeshBasicMaterial';
        return out; }})()"""
    wired = js(c, parts)
    click(*center(f"[...{panel}.querySelectorAll('button')].find((b) => b.textContent === 'Flat')"))
    c.settle(1)
    flat = js(c, parts)
    r.check('Display → Surface Wire draws the error on the wireframe only, in every error pane; Flat draws it unlit',
            wired.get('surface') is False and wired.get('wireframe') is True
            and js(c, f"{COMPARE}.errorDisplay.fill") == 'wire' and js(c, f"{COMPARE}.errorDisplay.lighting") == 'flat',
            {'wire': wired, 'flat': flat})
    js(c, f"{COMPARE}.setErrorDisplay({{ fill: 'solid', lighting: 'lit' }})")
    click(*center(f'{pane}.stage.less'))
    c.settle(1)
    click(*center(f'{pane}.stage.less'))
    c.settle(1)
    hidden = js(c, box)
    r.check('▾ twice hides the legend and leaves the chip at the bottom left of the pane: ▴ and the overall error',
            hidden['stage'] == 'hidden' and hidden['hidden'] and hidden['chip']
            and hidden['chip']['text'].startswith('▴ error ') and hidden['chip']['text'].endswith(' µm')
            and hidden['chip']['left'] <= 16 and hidden['chip']['bottom'] <= 16
            and js(c, f'!{COMPARE}.panes[1].legend.hidden'), hidden)
    shoot('hidden')
    click(*center(f'{pane}.stage.chip'))
    c.settle(1)
    back = js(c, box)
    r.check('the chip opens the legend brief again', back['stage'] == 'brief' and not back['hidden'] and back['chip'] is None, back)
    js(c, f"{COMPARE}.setErrorDisplay({{ fill: 'solid', lighting: 'lit' }})")
    boot(c, ctx.url)            # a clean page for the next section


def comparetoolbar(c: Chrome, r: Report, ctx):
    r.start('compare: the text under the grid does not resize it')
    samples: dict[tuple[int, str], dict] = {}
    widths = list(TOOLBAR_WIDTHS)

    def sweep(state: str) -> None:
        """Measure the toolbar and the grid at every width, in both themes, with the page as it stands."""
        for width in widths:
            for scheme in ('dark', 'light'):
                c.emulate('mac', width, 900, scheme)
                c.settle(3)
                samples[(width, f'{state}, {scheme}')] = js(c, TOOLBAR_PROBE)

    # -- a Compare that works: idle, a note, running with the clock at four readings, done ----------------
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, ctx.cell, mesh=False)
    c.emulate('mac', 1440, 900)
    _compare_tab(c, 4)
    js(c, f"{COMPARE}.onStatus('')")
    # The two windows either side of the width where the text moves under the controls: the one place where a control
    # that changes its width with the state ("Compare" becomes "Stop all") could swap the two layouts as a Compare starts.
    edge = _beside_from(c)
    widths += [edge - 1, edge]
    sweep('idle')
    js(c, f"{COMPARE}.onStatus('Panes 5 and 6 are new: press Compare to fill them.')")
    sweep('note')
    js(c, f"{COMPARE}.onStatus('')")
    js(c, '__hold()')
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{COMPARE}.panes.some((p) => p.layers.some((l) => l.state === "building"))', 60)
    c.settle(3)
    for label, seconds in (('running 3 s', 3), ('running 41 s', 41), ('running 1 min 05 s', 65), ('running 12 min 05 s', 725)):
        # The run's clock is put back so that the summary reads this long; the page's own ticker goes on from there.
        js(c, f'{COMPARE}._runStartedAt = Date.now() - {seconds * 1000 - 100}; {COMPARE}._renderSummary()')
        sweep(label)
    js(c, '__release()')
    c.wait_for(f'!{COMPARE}.running', 600)
    c.settle(3)
    sweep('done')

    # -- a Compare that fails in every pane, and a message far longer than the toolbar -------------------
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, ctx.cell, mesh=False)
    c.emulate('mac', 1440, 900)
    _compare_tab(c, 4)
    js(c, """(() => { window.sbfsem.api.mesh = async () => {
        throw Object.assign(new Error('out of memory'), { serverDetail: 'out of memory', failedStage: 'isotropic remesh' }); }; })()""")
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'!{COMPARE}.running', 600)
    c.settle(3)
    sweep('failed')
    js(c, f"""{COMPARE}.onStatus('Pane 2: ' + 'the server could not build this surface, and said why at some length. '.repeat(6), 'error')""")
    sweep('failed, long message')

    # -- the grid is one height ------------------------------------------------------------------------
    states = list(dict.fromkeys(state for _, state in samples))
    moved = {}
    for width in widths:
        groups: dict[tuple, list[str]] = {}
        for state in states:
            s = samples[(width, state)]
            groups.setdefault((s['grid'], s['render'], s['view']), []).append(state)
        if any(max(g[k] for g in groups) - min(g[k] for g in groups) > 0.05 for k in range(3)):
            moved[width] = {f'grid {g}, render {rd}, view {v}': names for (g, rd, v), names in groups.items()}
    r.check('the grid, and so every pane\'s render, is one height at 480, 700, 900, 1000, 1140, 1440 and 1920 px whether the toolbar '
            'is idle, has a note, is running (the clock at 3 s, 41 s, 1 min 05 s and 12 min 05 s), is done, or has failed '
            'with a long message, in both themes', not moved, moved)

    # -- where the text is --------------------------------------------------------------------------------
    plain = {w: samples[(w, 'idle, dark')] for w in widths}
    # The narrowest window that leaves the text its room between the end of the controls (the last of them, which does
    # not move with the window's width once nothing is in the ⋯ menu) and the toolbar's inner right edge.
    wide = plain[1920]
    expected = math.ceil(wide['controlsRight'] + wide['gap'] + TOOLBAR_TEXT_ROOM + wide['padRight'] - 0.05)
    r.check(f'the text is a row of its own, under the controls, where less than {TOOLBAR_TEXT_ROOM} px are left beside them '
            '(a window narrower than about 2,040 px since Save… and Open…), and beside the controls where that much is '
            'left; the layouts change within a pixel of where the controls end plus '
            f'{TOOLBAR_TEXT_ROOM} px',
            all(plain[w]['below'] is (w < edge) for w in widths) and abs(edge - expected) <= 1,
            {'beside from': edge, 'expected': expected, 'controls end at': wide['controlsRight'],
             'under the controls': {w: plain[w]['below'] for w in widths}})
    r.check('the row is there when it is empty, as high as when it has words in it (the bar is one height in every state)',
            all(len({samples[(w, s)]['bar'] for s in states}) == 1 for w in widths),
            {w: sorted({samples[(w, s)]['bar'] for s in states}) for w in widths})
    r.check('the controls stay where they are when the text changes ("Compare" is as wide as "Stop all"), so a window on the edge '
            'of the two layouts does not swap between them as a Compare starts',
            all(len({(samples[(w, s)]['controlsRight'], samples[(w, s)]['controlsBottom'], samples[(w, s)]['build'])
                     for s in states}) == 1 for w in widths),
            {w: sorted({(samples[(w, s)]['controlsRight'], samples[(w, s)]['build']) for s in states}) for w in widths})
    spill = {k: v['spill'] for k, v in samples.items() if v['spill'] > 0.5}
    r.check('no text runs past the toolbar\'s right edge', not spill, spill)

    # -- what can be read ---------------------------------------------------------------------------------
    # At 900 px the row is 570 px: a run of three panes at once is a summary of about 520, and it keeps its words,
    # the clock at their end among them; the status line gives way to it.  Where both are short they both read.
    cut = {s: [samples[(900, s)]['summary'], samples[(900, s)]['summaryCut'], samples[(900, s)]['status'], samples[(900, s)]['statusCut']]
           for s in ('note, dark', 'running 41 s, dark', 'running 12 min 05 s, dark', 'done, dark')}
    r.check('at 900 px a running summary reads in full, its clock too, and so do the status after a Compare and a note',
            not samples[(900, 'running 41 s, dark')]['summaryCut'] and not samples[(900, 'running 12 min 05 s, dark')]['summaryCut']
            and not samples[(900, 'done, dark')]['summaryCut'] and not samples[(900, 'done, dark')]['statusCut']
            and not samples[(900, 'note, dark')]['statusCut'], cut)
    r.check('and at 1140 px, with the summary of a run of three panes, the status line beside it reads in full as well',
            not samples[(1140, 'running 41 s, dark')]['summaryCut'] and not samples[(1140, 'running 41 s, dark')]['statusCut'],
            {k: samples[(1140, 'running 41 s, dark')][k] for k in ('summary', 'summaryCut', 'status', 'statusCut', 'textWidth')})
    unsaid = {k: [v['summary'], v['summaryTitle'], v['status'], v['statusTitle']] for k, v in samples.items()
              if v['summaryTitle'] != v['summary'] or v['statusTitle'] != v['status']}
    r.check('the whole of a text that can be cut short is on hover (its title is its text)', not unsaid, dict(list(unsaid.items())[:3]))
    long = samples[(1920, 'failed, long message, dark')]
    r.check('the failure keeps its look, and a message longer than the row is cut short at 1920 px too',
            long['errorLook'] and long['statusCut'] and long['spill'] <= 0.5, long)
    c.emulate('mac', 1440, 900)


# -- help movies ------------------------------------------------------------------------------

def _hover_field(c: Chrome, key: str):
    """Rest the pointer on a render option's label text, after any scroll has finished."""
    sel = f'#panel-render label[data-key="{key}"]'
    c.ev("document.querySelector(%s)?.scrollIntoView({ block: 'center' })" % json.dumps(sel))
    time.sleep(0.6)
    spot = c.ev("""(() => { const e = document.querySelector(%s); if (!e || e.hidden) return null;
      const r = e.getClientRects()[0]; return r ? [r.left + 6, r.top + r.height / 2] : null; })()"""
                % json.dumps(sel))
    if spot:
        c.move(spot[0] - 3, spot[1])
        c.move(spot[0], spot[1])
    return spot


def _movie_state(c: Chrome):
    return js(c, """(() => { const m = document.querySelector('.help-pop .help-movie'); if (!m) return null;
      const frames = [...m.querySelectorAll('.hm-stage .hm-frame')];
      return { frames: frames.length, image: frames[0]?.style.backgroundImage || '',
               ticks: [...m.querySelectorAll('.hm-tick')].map((t) => t.textContent),
               now: [...m.querySelectorAll('.hm-tick')].findIndex((t) => t.classList.contains('now')),
               value: m.querySelector('.hm-value')?.textContent || '',
               numbers: m.querySelector('.hm-numbers')?.textContent || '',
               view: m.querySelector('.hm-view')?.textContent || '',
               strip: m.querySelectorAll('.hm-thumb').length,
               above: m.compareDocumentPosition(m.parentElement.lastChild) & Node.DOCUMENT_POSITION_FOLLOWING }; })()""")


def helpmovie(c: Chrome, r: Report, ctx):
    r.start('helpmovie: a render option\'s help plays real renders at a sweep of its values')
    boot(c, ctx.url)
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), document.querySelector('[data-level-pick]:last-child').click())")
    ok = c.wait_for("(() => { try { return !!window.sbfsem && document.querySelector('label[data-key=\"voxel_smooth_um\"]') "
                    "&& !document.querySelector('label[data-key=\"voxel_smooth_um\"]').hidden; } catch (e) { return false; } })()", 10)
    manifest = js(c, "fetch('/static/help/movies.json').then((r) => r.ok ? r.json() : null)", wait=True)
    r.check('the movies\' manifest is served', bool(manifest), type(manifest).__name__)
    if not ok or not manifest or 'voxel_smooth_um' not in manifest:
        r.skip('no Envelope σ movie to hover', 'the panel or the manifest is missing')
        return
    time.sleep(2.8)                   # the manifest is fetched 2.5 s after boot
    _hover_field(c, 'voxel_smooth_um')
    c.wait_for("!!document.querySelector('.help-pop .help-movie')", 4)
    first = _movie_state(c)
    spec = manifest['voxel_smooth_um']
    r.check('hovering Envelope σ shows a movie above the help words, two layers to cross-fade',
            bool(first and first['frames'] == 2 and first['above']), first)
    r.check('its frames are the shipped WebP',
            bool(first and 'voxel_smooth_um.webp' in first['image']), (first or {}).get('image'))
    served = js(c, """fetch('/static/help/' + %s).then((r) => [r.status, r.headers.get('content-type')])"""
                % json.dumps(spec['image']), wait=True)
    r.check('the image is served as WebP', served == [200, 'image/webp'], served)
    r.check('the scale names every value, and marks the one set now (0.5)',
            bool(first and first['ticks'] == spec['labels'] and spec['labels'][first['now']] == '0.5'), first)
    r.check('the frame on screen says its value and what its build measured',
            bool(first and first['value'].startswith('Envelope σ ') and 'triangles' in first['numbers']
                 and 'from the annotations' in first['numbers']), first)
    time.sleep(1.9)
    later = _movie_state(c)
    r.check('it plays: the next frame shows by itself',
            bool(later and later['value'] != first['value']), [first and first['value'], later and later['value']])
    c.move(5, 5)
    time.sleep(0.4)
    r.check('the pointer leaving puts it away', not js(c, "!!document.querySelector('.help-pop')"))

    # The method's own movie: Disc avg under Closed curve, the general one under Cylinder.
    if 'curve_avg_discs@closedcurve' in manifest and 'curve_avg_discs' in manifest:
        for method, want in (('closedcurve', manifest['curve_avg_discs@closedcurve']['view']),
                             ('cylinder', manifest['curve_avg_discs']['view'])):
            js(c, """(() => { const m = document.getElementById('render-method'); m.value = %s;
                m.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(method))
            c.settle(2)
            _hover_field(c, 'curve_avg_discs')
            c.wait_for("!!document.querySelector('.help-pop .help-movie')", 4)
            got = _movie_state(c)
            r.check(f'under {method}, Disc avg shows its {method} movie',
                    bool(got and got['view'].startswith(want)), (got or {}).get('view'))
            c.move(5, 5)
            time.sleep(0.4)

    # Reduced motion: the frames laid out still.
    c.send('Emulation.setEmulatedMedia', features=[{'name': 'prefers-reduced-motion', 'value': 'reduce'},
                                                   {'name': 'prefers-color-scheme', 'value': 'dark'}])
    js(c, """(() => { const m = document.getElementById('render-method'); m.value = 'cylinder';
        m.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    _hover_field(c, 'voxel_smooth_um')
    c.wait_for("!!document.querySelector('.help-pop .help-movie')", 4)
    still = _movie_state(c)
    r.check('with reduced motion the frames are a still strip',
            bool(still and still['frames'] == 0 and still['strip'] == spec['frames']), still)
    c.move(5, 5)
    c.send('Emulation.setEmulatedMedia', features=[{'name': 'prefers-color-scheme', 'value': 'dark'}])


def settings(c: Chrome, r: Report, ctx):
    r.start('settings: the debug tab, in sections, the server\'s live (2.86.0)')
    # Where Settings sits is measured where every tab fits: at 1440 x 900 with the cell list docked
    # the row no longer holds them all (Advanced Find, Tutorials / Guide), and Settings folds first.
    c.emulate('mac', 1920, 1080)
    boot(c, ctx.url)
    _dismiss_offer(c)
    c.wait_for("!document.querySelector('.tabs .tab-folded')", 5)
    where = js(c, """(() => {
        const tabs = [...document.querySelectorAll('.tabs .tab')];
        const mine = tabs.find((t) => t.dataset.view === 'settings');
        const before = tabs[tabs.length - 2].getBoundingClientRect();
        const box = mine.getBoundingClientRect(), row = mine.parentElement.getBoundingClientRect();
        // Since 2.200.0 the Tutorials / Guide link (not a tab) follows Settings at the row's end.
        const guide = document.getElementById('tutorials-guide'), link = guide?.getBoundingClientRect();
        return { last: tabs[tabs.length - 1] === mine, apart: Math.round(box.left - before.right),
                 guideNext: mine.nextElementSibling === guide,
                 toGuide: link ? Math.round(link.left - box.right) : null,
                 fromEnd: link ? Math.round(row.right - link.right) : Math.round(row.right - box.right) }; })()""")
    r.check('Settings is the last tab, set apart at the far end of the row, with only Tutorials / Guide after it',
            bool(where['last'] and where['apart'] > 40 and where['guideNext'] and where['toGuide'] is not None
                 and 0 <= where['toGuide'] < 24 and where['fromEnd'] < 24), where)
    c.emulate('mac', 1440, 900)
    c.settle(2)
    folded = js(c, "[...document.querySelectorAll('.tabs .tab-folded')].map((t) => t.dataset.view || t.id)")
    r.check('at 1440 x 900, if the row cannot hold every tab, Settings is the first into the » menu',
            not folded or 'settings' in folded, folded)   # in row order, not fold order
    js(c, "document.querySelector('[data-view=settings]').click()")
    shown = c.wait_for("document.querySelectorAll('#settings-panel .card').length >= 4"
                       " && !!document.querySelector('.settings-server table')", 15)
    r.check('it shows its five sections, the server\'s with its tools (an open server: everyone is an admin)', shown)
    # 2.86.0: the server's at the top right, beside Your settings; one column, the server's first, when narrow.
    # 2.99.1, an admin's (an open server makes everyone one): Activity under This server at its width,
    # and every other section in the left column, under Your settings.
    place = """(() => { const b = (s) => document.querySelector(s).getBoundingClientRect();
        const server = b('.settings-server'), you = b('.settings-you'), volumes = b('.settings-volumes');
        const act = b('.settings-activity');
        return { right: server.left > you.right, top: Math.round(server.top - you.top),
                 first: server.bottom <= you.top + 1,
                 left: Math.abs(volumes.left - you.left) <= 1 && volumes.right <= server.left && volumes.top >= you.bottom,
                 activity: Math.abs(act.left - server.left) <= 1 && Math.abs(act.width - server.width) <= 1
                   && act.top >= server.bottom && act.top - server.bottom <= 16,
                 fits: document.querySelector('.settings-activity').scrollWidth
                   <= document.querySelector('.settings-activity').clientWidth,
                 panel: document.getElementById('settings-panel').classList.contains('with-activity') }; })()"""
    wide = js(c, place)
    r.check('This server is at the top right, beside Your settings, with Activity under it at its width; '
            'the volumes and the other sections in the left column; nothing in Activity wider than it',
            wide['right'] and abs(wide['top']) <= 1 and wide['left'] and wide['activity'] and wide['fits']
            and wide['panel'], wide)
    # 2.106.0: at 1000 px the cell list is over the view (Compact), so the tab has 926 px and two columns;
    # 760 px leaves it 686, less than 1000 px gave it with the list beside the view.
    c.emulate('mac', 760, 800)
    c.settle(2)
    narrow = js(c, place)
    c.emulate('mac', 1440, 900)
    c.settle(2)
    r.check('in a narrow tab it is first, above Your settings', narrow['first'], narrow)
    sections = js(c, """[...document.querySelectorAll('#settings-panel .settings-section')].map((s) => ({
        name: s.dataset.drawer, open: s.classList.contains('open'),
        summary: s.querySelector('.drawer-summary').textContent }))""")
    # The rule, not a list, so a new section needs no change here: This server and Your settings
    # open, Activity (2.94.0, an admin's; an open server makes everyone one) open, the rest folded.
    meant = {'settings-server', 'settings-you', 'settings-activity'}
    r.check('at 1440 x 900 (Regular) This server and Your settings are open, the rest folded to a line, '
            'and an admin\'s Activity open',
            sections[0]['name'] == 'settings-server'
            and {'settings-you', 'settings-browser', 'settings-volumes', 'settings-activity'} <= {x['name'] for x in sections}
            and all(x['open'] == (x['name'] in meant) for x in sections)
            and all(x['summary'] for x in sections if not x['open']), sections)
    account = js(c, "document.getElementById('settings-account').textContent")
    # As this server has it: an open one says sign-in is off; one with sign-in (production, reached on
    # loopback) says nobody is signed in; a person signed in is named, with Sign out (2.109.1).
    who = js(c, "fetch('/api/admin/whoami').then((x) => x.json())", wait=True) or {}
    meant = ('Signed in as ' if who.get('user') else 'Not signed in.' if who.get('login') else 'Sign-in is off')
    r.check(f'Your settings say who is signed in (this server: {meant.strip(" .")}), Sign out only for a person',
            account.startswith(meant)
            and js(c, "document.querySelector('.settings-account a').hidden") is (not who.get('user')),
            [account, who])
    # The server's card is asked again every 5 s while the tab is shown, and not once it is not.
    live = "document.querySelector('.settings-live').textContent"
    first = js(c, live)
    again = c.wait_for(f"{live} !== {json.dumps(first)}", 12)
    r.check('the server\'s card is asked again every few seconds while Settings is shown', again, [first, js(c, live)])
    spark = c.wait_for("!document.querySelector('.settings-spark').hidden", 12)
    r.check('… with the memory of the last minutes drawn', spark,
            js(c, "document.querySelector('.settings-spark')?.textContent"))
    js(c, """window.__asked = 0; window.__fetch = window.__fetch || window.fetch;
        window.fetch = (u, ...a) => { if (String(u).includes('/api/admin/status')) window.__asked += 1;
                                      return window.__fetch(u, ...a); };
        document.querySelector('[data-view=render]').click();""")
    time.sleep(11)
    asked = js(c, "window.__asked")
    js(c, "window.fetch = window.__fetch; document.querySelector('[data-view=settings]').click()")
    # Shown again, the tab reads every section at once; on production (six connections through the tunnel,
    # the Correction log slow) the server card's read can come seconds later, inside the fold below.
    c.wait_for("!document.getElementById('status').classList.contains('busy')", 60)
    c.settle(2)
    r.check('… and not asked while another tab is shown', asked == 0, asked)
    # 2.99.1: nor while This server is folded (the user's rule: only what is on screen is asked again).
    js(c, """window.__asked = 0;
        window.fetch = (u, ...a) => { if (String(u).includes('/api/admin/status')) window.__asked += 1;
                                      return window.__fetch(u, ...a); };
        document.querySelector('.settings-server > .drawer-bar .drawer-head').click();""")
    time.sleep(11)
    folded = js(c, "window.__asked")
    js(c, "document.querySelector('.settings-server > .drawer-bar .drawer-head').click()")
    c.settle(1)
    reopened = js(c, "window.__asked")
    js(c, "window.fetch = window.__fetch")
    r.check('… nor while This server is folded, and read at once when it is opened again',
            folded == 0 and reopened >= 1, {'folded': folded, 'reopened': reopened})
    # Rendering: a restore with default renders, and for every cell; what to do with an unbuildable cell.
    js(c, "document.getElementById('restore-defaults').click()")
    own = js(c, "[localStorage.getItem('sbfsem:restore-defaults'), document.getElementById('restore-defaults-all').disabled]")
    js(c, "document.getElementById('restore-defaults-all').click()")
    every = js(c, "localStorage.getItem('sbfsem:restore-defaults')")
    js(c, "document.getElementById('restore-defaults').click()")
    off = js(c, "[localStorage.getItem('sbfsem:restore-defaults'), document.getElementById('restore-defaults-all').checked,"
                " document.getElementById('restore-defaults-all').disabled]")
    r.check('Restore with default renders is kept, its second box only with it, and both go with it',
            own == ['own', False] and every == 'all' and off == [None, False, True], [own, every, off])
    js(c, """(() => { const s = document.getElementById('expert-render'); s.value = 'mark';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    marked = js(c, "localStorage.getItem('sbfsem:expert-render')")
    js(c, """(() => { const s = document.getElementById('expert-render'); s.value = 'fallback';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    r.check('"Leave it unbuilt" keeps the old expert key, "Build it with settings that work" clears it',
            marked == '1' and js(c, "localStorage.getItem('sbfsem:expert-render')") is None, marked)
    # Layout: a tier chosen by hand lays the page out for it, says so, and Auto follows the window again.
    js(c, """(() => { const s = document.getElementById('layout-tier'); s.value = 'spacious';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    chosen = js(c, """({ density: document.documentElement.dataset.density, chip: document.getElementById('tier-chip').textContent,
        text: document.getElementById('layout-size').textContent, kept: localStorage.getItem('sbfsem:layout-tier') })""")
    js(c, """(() => { const s = document.getElementById('layout-tier'); s.value = 'auto';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    back = js(c, "[document.documentElement.dataset.density, localStorage.getItem('sbfsem:layout-tier')]")
    r.check('Layout: Spacious chosen lays the page out so and says the size; Auto follows the window again',
            chosen['density'] == 'spacious' and chosen['chip'] == 'Spacious' and chosen['kept'] == 'spacious'
            and chosen['text'].startswith('1440 × 900 CSS px') and chosen['text'].endswith('Spacious (chosen)')
            and back == ['regular', None], [chosen, back])
    js(c, "document.querySelector('[data-drawer=\"settings-browser\"] .drawer-head').click()")
    state = js(c, "document.querySelector('#settings-panel p[data-state]')?.dataset.state")
    r.check('the page is the build the server serves (on a freshly started server)', state == 'same', state)
    button = "[...document.querySelectorAll('#settings-panel button')].find((b) => b.textContent === %s)"
    restart = js(c, (button % "'Restart the server'") + "?.disabled")
    supervised = js(c, "fetch('/api/admin/status').then((x) => x.json()).then((s) => !!s.supervised)", wait=True)
    r.check('Restart is offered only by a server systemd started (this one: %s)'
            % ('run by systemd' if supervised else 'not run by systemd'),
            restart is (not supervised), [restart, supervised])

    js(c, "window.confirm = () => true; " + (button % "'Clear surfaces in memory'") + ".click()")
    cleared = c.wait_for("/^Cleared \\d+ surface/.test("
                         "document.querySelector('.settings-server p[role=status]')?.textContent || '')", 10)
    r.check('clearing surfaces in memory says what it cleared', cleared,
            js(c, "document.querySelector('.settings-server p[role=status]')?.textContent"))

    # The reloads below must keep this page's storage, as a person's would.
    js(c, "sessionStorage.setItem('__keep', '1'); window.__mark = 1; " + (button % "'Clear cached files and reload'") + ".click()")
    back = c.wait_for("window.__mark === undefined && !!document.querySelector('.settings-note')", 20)
    js(c, HELPERS)
    r.check('Clear cached files reloads and comes back to Settings with its note', back and js(
        c, "document.querySelector('.tab.active').dataset.view === 'settings'"),
        js(c, "document.querySelector('.settings-note')?.textContent"))

    js(c, """(() => { localStorage.setItem('sbfsem:swatches', '["#123456"]');
        localStorage.setItem('sbfsem.session.v1.tab.check-app', JSON.stringify(
          { schema: 1, saved_at: new Date().toISOString(), neurons: [{ id: 943, source: 'i' }] }));
        localStorage.setItem('sbfsem:sidebar-width', '333'); })()""")
    js(c, "document.querySelector('[data-view=render]').click(); document.querySelector('[data-view=settings]').click()")
    c.wait_for("!!document.querySelector(\"#settings-panel input[aria-label='Reset Saved colors']\")", 10)
    # What the page saves after the list on screen was made (it saves just after the tab opens, and on
    # every change) goes too: a slot written now stands for it.
    js(c, """localStorage.setItem('sbfsem.session.v1.tab.late', JSON.stringify(
        { schema: 1, saved_at: new Date().toISOString(), neurons: [{ id: 1178, source: 'i' }] }))""")
    js(c, """(() => { window.confirm = () => true; window.__mark = 2;
        for (const label of ['Reset Saved sessions', 'Reset Saved colors']) {
          document.querySelector(`#settings-panel input[aria-label='${label}']`).click(); }
        [...document.querySelectorAll('#settings-panel button')]
          .find((b) => b.textContent.startsWith('Reset the ticked')).click(); })()""")
    c.wait_for("window.__mark === undefined && !!document.querySelector('.settings-note')", 20)
    left = js(c, """(() => ({ keys: Object.keys(localStorage).filter((k) => k.startsWith('sbfsem')),
        cells: Object.keys(localStorage).filter((k) => k.startsWith('sbfsem.session'))
          .reduce((n, k) => n + ((JSON.parse(localStorage.getItem(k)) || {}).neurons || []).length, 0),
        note: document.querySelector('.settings-note')?.textContent || '' }))()""")
    r.check('a reset removes what was ticked, the saved cells included, and keeps the rest',
            'sbfsem:swatches' not in left['keys'] and 'sbfsem.session.v1.tab.check-app' not in left['keys']
            and 'sbfsem.session.v1.tab.late' not in left['keys']
            and left['cells'] == 0 and 'sbfsem:sidebar-width' in left['keys'] and 'removed' in left['note'], left)
    js(c, "sessionStorage.removeItem('__keep')")


LOG_ROWS = """[...document.querySelectorAll('#correction-log tbody tr[data-location]:not([data-outline])')]
    .map((tr) => ({ id: Number(tr.dataset.location), cells: [...tr.children].map((td) => td.textContent) }))"""
OUTLINE_ROWS = """[...document.querySelectorAll('#correction-log .settings-outline-table tbody tr[data-outline]')]
    .map((tr) => ({ id: Number(tr.dataset.location), hidden: tr.hidden,
                    cells: [...tr.children].map((td) => td.textContent) }))"""


def panels(c: Chrome, r: Report, ctx):
    r.start("panels: every drawer can move into a window of its own, with its button and ↩ along the bottom, "
            "and goes back into it after a reload (2.109.0, the layout audit's stage 5)")
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    # Six since How depth is measured became the depth axis' hover help (seven from 2.154.0, without GraphApp's).
    count = js(c, """(() => { const all = [...document.querySelectorAll('.view .drawer[data-drawer]')];
        return { drawers: all.length,
                 popping: all.filter((d) => d.querySelector(':scope > .drawer-bar > .drawer-pop')).length }; })()""")
    r.check('every drawer of the page has a ⧉', count['drawers'] >= 6 and count['popping'] == count['drawers'], count)

    # The Stratification statistics: out, its button by the status line, ↩ on its tab, and $() finding it.
    js(c, "document.querySelector('[data-view=strata]').click()")
    c.settle(1)
    stats = "document.querySelector('[data-drawer=\"strata-stats\"]')"
    real_click(c, f"{stats}.querySelector('.drawer-pop')")
    out = c.wait_for("!document.getElementById('strata-stats-rows')"
                     " && !!document.querySelector('#taskbar [data-panel=\"strata-stats\"]')", 15)
    win = "window.open('', 'sbfsem-panel-strata-stats')"
    inside = js(c, f"""(() => {{ const w = {win}; return {{ path: w.location.pathname, title: w.document.title,
        rows: !!w.document.getElementById('strata-stats-rows'), back: !!w.document.querySelector('.panel-window-back'),
        head: w.document.querySelector('.panel-window-head h2')?.textContent }}; }})()""")
    r.check('⧉ moves the statistics into a window of its own, titled by the panel and its tab, with ↩ in its head',
            bool(out) and inside['path'] == '/static/panel-window.html' and inside['rows'] and inside['back']
            and inside['head'] == 'Statistics · Stratification', inside)
    bar = js(c, f"""(() => {{ const s = {stats}; const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0;
        const item = document.querySelector('#taskbar [data-panel="strata-stats"]');
        return {{ note: vis(s.querySelector('.drawer-out')), back: vis(s.querySelector('.drawer-back')),
                 buttons: item ? [...item.querySelectorAll('button')].map((b) => b.textContent) : [],
                 kept: sessionStorage.getItem('sbfsem:panel-windows-out') }}; }})()""")
    r.check('its bar on the tab says it is in a window of its own and offers ↩; the bottom bar has its title and ↩',
            bar['note'] and bar['back'] and bar['buttons'] == ['⧉ Statistics · Stratification', '↩']
            and 'strata-stats' in (bar['kept'] or ''), bar)
    load(c, ctx.cell, mesh=False)
    js(c, "document.getElementById('strata-refresh').click()")
    filled = c.wait_for(f"{win}.document.querySelectorAll('#strata-stats-rows tr').length >= 1", 60)
    r.check('Compute with a cell loaded fills the table in the window (the page finds its ids there)', bool(filled))
    real_click(c, f"{stats}.querySelector('.drawer-back')")
    home = c.wait_for("!!document.getElementById('strata-stats-rows')"
                      " && !document.querySelector('#taskbar [data-panel]')", 10)
    r.check('↩ on its tab brings it back, its button gone and nothing kept',
            bool(home) and not js(c, "sessionStorage.getItem('sbfsem:panel-windows-out')"))

    # The Connectivity query: a control changed in the window is heard by the page.
    js(c, "document.querySelector('[data-view=connectivity]').click()")
    c.settle(1)
    query = "document.querySelector('[data-drawer=\"cx-query\"]')"
    real_click(c, f"{query}.querySelector('.drawer-pop')")
    c.wait_for("!document.getElementById('cx-hops')", 15)
    js(c, """(() => { const h = window.open('', 'sbfsem-panel-cx-query').document.getElementById('cx-hops');
        h.value = '4'; h.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(1)
    summary = js(c, f"{query}.querySelector('.drawer-summary').textContent")
    r.check('the query in its window: a change of hops there is read by the page', '4 hops' in summary, summary)
    real_click(c, "document.querySelector('#taskbar [data-panel=\"cx-query\"] .taskbar-back')")
    r.check('↩ along the bottom brings it back', bool(c.wait_for("!!document.getElementById('cx-hops')", 10)))

    # A Settings section, and every one of them, can move out.
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("document.querySelectorAll('.settings-section').length >= 5", 15)
    c.settle(1)
    # Volume alignment stays in the page: its view is a WebGL canvas of the page (2.113.0).
    sec = js(c, """(() => { const all = [...document.querySelectorAll('.settings-section')];
        const pops = (d) => !!d.querySelector(':scope > .drawer-bar > .drawer-pop');
        const align = all.filter((d) => d.dataset.drawer === 'settings-alignment');
        const rest = all.filter((d) => d.dataset.drawer !== 'settings-alignment');
        return { sections: all.length, rest: rest.length, popping: rest.filter(pops).length,
                 alignment: align.map(pops) }; })()""")
    r.check('every Settings section has a ⧉ but Volume alignment, whose view is the page\'s',
            sec['rest'] >= 5 and sec['popping'] == sec['rest'] and sec['alignment'] in ([], [False]), sec)

    # Refused: the next page puts a panel the browser will not open again in the page, and says so.
    # (This headless Chrome opens a window as a page loads, so the refusal is a stand-in.)
    js(c, "sessionStorage.setItem('sbfsem:panel-windows-out', JSON.stringify(['strata-stats']))")
    guard = c.send('Page.addScriptToEvaluateOnNewDocument',
                   source="if (location.pathname === '/') window.open = () => null;")
    try:
        boot(c, ctx.url, keep=True)
        said = c.wait_for("/did not open it again/.test(document.getElementById('status').textContent)", 15)
        r.check('a panel the browser will not open again after a reload is in the page, and the status line says so',
                bool(said) and js(c, "!!document.getElementById('strata-stats-rows')")
                and not js(c, "sessionStorage.getItem('sbfsem:panel-windows-out')"),
                js(c, "document.getElementById('status').textContent"))
    finally:
        with suppress(Exception):
            c.send('Page.removeScriptToEvaluateOnNewDocument', identifier=(guard or {}).get('identifier'))

    # Allowed: the windows go back to their panels after a reload, Settings' too.
    a = Chrome(find_chrome(ctx.chrome), 1440, 900,
               preferences={'profile': {'default_content_setting_values': {'popups': 1}}})
    try:
        boot(a, ctx.url)
        _dismiss_offer(a)
        js(a, "document.querySelector('[data-view=strata]').click()")
        a.settle(1)
        real_click(a, f"{stats}.querySelector('.drawer-pop')")
        a.wait_for("!document.getElementById('strata-stats-rows')", 15)
        js(a, "document.querySelector('[data-view=settings]').click()")
        a.wait_for("!!document.querySelector('[data-drawer=\"settings-server\"] .drawer-pop')", 15)
        server_pop = "document.querySelector('[data-drawer=\"settings-server\"] .drawer-pop')"
        steady(a, server_pop)       # the tab lays out as its sections fill
        real_click(a, server_pop)
        a.wait_for("!document.querySelector('.settings-server-body')", 15)
        boot(a, ctx.url, keep=True)
        # This server is filled once /api/admin/status answers, which walks the loaded cells and the
        # disk cache: after sections that loaded many cells it took up to 2.7 s, so wait for the text
        # rather than reading it the moment the panels are back (it failed only after strata,
        # strataexport and layout, on 2.214.0).
        back = a.wait_for("!document.getElementById('strata-stats-rows') && !document.querySelector('.settings-server-body')"
                          " && document.querySelectorAll('#taskbar [data-panel]').length === 2"
                          " && (window.open('', 'sbfsem-panel-settings-server').document"
                          ".querySelector('.settings-server-body')?.textContent || '').trim().length > 20", 30)
        there = js(a, """(() => { const w = window.open('', 'sbfsem-panel-strata-stats');
            const s = window.open('', 'sbfsem-panel-settings-server');
            return { rows: !!w.document.getElementById('strata-stats-rows'), waiting: w.document.body.className,
                     server: (s.document.querySelector('.settings-server-body')?.textContent || '').trim().length }; })()""")
        r.check('pop-ups allowed: after a reload both panels are back in their windows, Settings\' filled',
                bool(back) and there['rows'] and there['waiting'] == 'panel-window' and there['server'] > 20, there)
        js(a, "window.open('', 'sbfsem-panel-settings-server').document.querySelector('.panel-window-back').click()")
        home = a.wait_for("!!document.querySelector('.settings-server-body')"
                          " && document.querySelectorAll('#taskbar [data-panel]').length === 1", 10)
        r.check('↩ in the window\'s own head brings its panel back and closes it',
                bool(home) and not js(a, "!!document.querySelector('#taskbar [data-panel=\"settings-server\"]')"))
    finally:
        a.close()


#: What a panel's window shows: `w` is the window named for panel id `%s`.
PANEL_WIN = "window.open('', 'sbfsem-panel-%s')"


def panelcards(c: Chrome, r: Report, ctx):
    r.start("panelcards: the Analyses cards and the 3D render's Display & context, readout and marker table move "
            "into windows of their own; a card follows the focused cell there, and a reload keeps them (2.110.0)")
    R = 'window.sbfsem.renderer'
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell)

    # Display & context: ⧉ in the toolbar, its controls working from the window.  Since
    # 2.161.0 the ⧉ stays outlined while it is out, as the render options' does, and the
    # status line has no button for it.
    disp = PANEL_WIN % 'display'
    real_click(c, "document.getElementById('bar-pop-display')")
    out = c.wait_for("!document.getElementById('opt-invert') && document.getElementById('bar-pop-display').classList.contains('open')", 15)
    # Its style sheet comes a moment after its content: until then the panel is as `hidden` leaves it.
    c.wait_for(f"""(() => {{ const w = {disp}; const p = w.document.getElementById('panel-display');
        return !!p && w.getComputedStyle(p).display === 'flex'; }})()""", 15)
    inside = js(c, f"""(() => {{ const w = {disp}; const p = w.document.getElementById('panel-display');
        return {{ head: w.document.querySelector('.panel-window-head h2')?.textContent,
                 shown: !!p && p.getClientRects().length > 0 && w.getComputedStyle(p).display !== 'none',
                 pressed: document.getElementById('bar-pop-display').getAttribute('aria-pressed'),
                 border: getComputedStyle(document.getElementById('bar-pop-display')).borderTopColor,
                 color: getComputedStyle(document.getElementById('bar-pop-display')).color,
                 listed: !!document.querySelector('#taskbar [data-panel="display"]') }}; }})()""")
    r.check('⧉ beside Display & context moves the panel into a window of its own, shown there; '
            '⧉ stays outlined and the status line has no button for it',
            bool(out) and inside['head'] == 'Display & context · 3D render' and inside['shown']
            and inside['pressed'] == 'true' and inside['border'] == inside['color'] and not inside['listed'], inside)
    js(c, f"{disp}.document.getElementById('opt-invert').click()")
    inverted = c.wait_for(f'{R}.inverted === true', 5)
    js(c, f"{disp}.document.getElementById('opt-invert').click()")
    r.check('Light background ticked in the window lights the view, and unticked darkens it again',
            bool(inverted) and bool(c.wait_for(f'{R}.inverted === false', 5)))
    # display.js finds its own controls there too (windowlookup.js): the gradient editor's delete button.
    found = js(c, """(async () => { const m = await import('/static/js/windowlookup.js');
        const b = m.byId('grad-delete'); return !!b && b.ownerDocument !== document; })()""", wait=True)
    r.check("the page's modules find Display & context's controls in its window", found)
    # Each brings the window to the front (its `focus`, counted here) and leaves the panel in it.
    js(c, f"""(() => {{ const w = {disp}; w.__fronted = 0; const f = w.focus.bind(w);
        w.focus = () => {{ w.__fronted += 1; f(); }}; }})()""")
    js(c, "document.getElementById('bar-display').click()")
    c.settle(1)
    r.check('Display & context in the toolbar leaves it in its window (it brings the window to the front)',
            js(c, f"!document.getElementById('panel-display') && !{disp}.closed && {disp}.__fronted === 1"),
            js(c, f"{disp}.__fronted"))
    real_click(c, "document.getElementById('bar-pop-display')")
    c.settle(1)
    again = js(c, f"""(() => {{ const w = {disp}; return {{ fronted: w.__fronted,
        windows: !!w.document.getElementById('panel-display') && !document.getElementById('panel-display'),
        lit: document.getElementById('bar-pop-display').classList.contains('open') }}; }})()""")
    r.check('⧉ pressed again brings its window to the front and gives it the focus, and stays outlined',
            again['fronted'] == 2 and again['windows'] and again['lit'], again)
    js(c, f"{disp}.document.querySelector('.panel-window-back').click()")
    home = c.wait_for("!!document.querySelector('#sp-display > #panel-display')", 10)
    r.check('↩ Back to the page in its window puts it back in its place, closed as it was, and ⧉ is plain again',
            bool(home) and js(c, "document.getElementById('panel-display').hidden")
            and js(c, "!document.getElementById('bar-pop-display').classList.contains('open')"
                      " && document.getElementById('bar-pop-display').getAttribute('aria-pressed') === 'false'"))
    # Closed by its own ✕: back in the page too, ⧉ plain.
    real_click(c, "document.getElementById('bar-pop-display')")
    c.wait_for(f"!document.getElementById('panel-display') && !!{disp}.document.getElementById('panel-display')", 15)
    js(c, f"{disp}.close()")
    shut = c.wait_for("!!document.querySelector('#sp-display > #panel-display')"
                      " && !document.getElementById('bar-pop-display').classList.contains('open')", 10)
    r.check('closing its window puts it back too, and ⧉ is plain again', bool(shut))

    # The readout: it follows the pointer in its window.
    real_click(c, "document.getElementById('pick-pop')")
    c.wait_for("!document.getElementById('pick-text')", 15)
    rd = PANEL_WIN % 'readout'
    c.wait_for(f"!!{rd}.document.getElementById('pick-text')", 15)
    js(c, f'{R}.resetView()')
    c.settle(2)
    spots = js(c, f'({HOVER_SPOTS})({json.dumps(key)}, "render")', wait=True) or []
    named = None
    if spots:
        c.move(spots[0]['x'], spots[0]['y'])
        if c.wait_for(f"/Location ID \\d+/.test({rd}.document.getElementById('pick-location').textContent)", 30):
            named = js(c, f"{rd}.document.getElementById('pick-location').textContent")
    r.check('⧉ on the readout moves it into a window, where it names the annotation under the pointer',
            bool(named), {'spots': len(spots), 'named': named})

    # The marker table: ⧉ on its line, its rows in the window, and a note there while nothing is selected.
    chosen = js(c, f"""(() => {{ const R = {R}; for (const s of %s) {{
        const q = R.candidatesAt(s.x, s.y).find((k) => k.kind === 'annotation');
        if (q) {{ R.select(q); return q.locationId; }} }} return null; }})()""" % json.dumps(spots[:8]))
    c.wait_for("!!document.querySelector('#marker-table .mk-pop')", 15)
    real_click(c, "document.querySelector('#marker-table .mk-pop')")
    mk = PANEL_WIN % 'markers'
    rows = c.wait_for(f"!document.getElementById('marker-table') && {mk}.document.querySelectorAll('.mk-row').length >= 1", 15)
    r.check('⧉ on the marker table moves it into a window, the selection\'s row there', bool(chosen) and bool(rows),
            chosen)
    js(c, f'{R}.clearSelection()')
    empty = c.wait_for(f"""(() => {{ const w = {mk}; const t = w.document.getElementById('marker-table');
        return !!t && !t.children.length && t.getClientRects().length > 0
          && w.getComputedStyle(t, '::before').content.includes('No markers'); }})()""", 10)
    r.check('with nothing selected the window says how to list one', bool(empty))
    for panel in ('markers', 'readout'):
        real_click(c, f"document.querySelector('#taskbar [data-panel=\"{panel}\"] .taskbar-back')")
    order = c.wait_for("""(() => { const r = document.querySelector('#view-render .readouts');
        return !!r && [...r.children].map((e) => e.id).join(',') === 'pick-readout,marker-table,move-panel'; })()""", 10)
    r.check('↩ puts the readout and the marker table back over the view, in their order', bool(order),
            js(c, "[...document.querySelector('#view-render .readouts').children].map((e) => e.id)"))

    # An Analyses card: ⧉ on every card, the card in its window, its stand-in on the tab.
    js(c, "document.querySelector('[data-view=stats]').click()")
    card = "document.querySelector('#analysis-cards > .card[data-card=\"an-morphology\"]')"
    c.wait_for(f"!!{card} && !{card}.classList.contains('queued') && {card}.querySelectorAll('tr').length >= 5", 90)
    pops = js(c, """(() => { const all = [...document.querySelectorAll('#analysis-cards > .card[data-card]')];
        return [all.length, all.filter((n) => n.querySelector(':scope > h3 > .card-pop')).length]; })()""")
    r.check('every card of the Analyses tab has a ⧉ in its title', pops[0] >= 10 and pops[0] == pops[1], pops)
    real_click(c, f"{card}.querySelector('.card-pop')")
    win = PANEL_WIN % 'an-morphology'
    out = c.wait_for(f"!{card} && !!document.querySelector('#analysis-cards > [data-card-out=\"an-morphology\"]')", 15)
    c.wait_for(f"!!{win}.document.querySelector('.card[data-card=\"an-morphology\"]')", 15)
    there = js(c, f"""(() => {{ const w = {win}; const n = w.document.querySelector('.card[data-card="an-morphology"]');
        const stand = document.querySelector('#analysis-cards > [data-card-out="an-morphology"]');
        return {{ head: w.document.querySelector('.panel-window-head h2')?.textContent, title: n?.dataset.title,
                 rows: n ? n.querySelectorAll('tr').length : 0,
                 shown: !!n && [...n.children].slice(1).every((e) => w.getComputedStyle(e).display !== 'none'),
                 stand: stand ? [...stand.querySelectorAll('button')].map((b) => b.textContent) : [],
                 after: stand?.previousElementSibling?.dataset.card }}; }})()""")
    r.check('⧉ moves the Morphology card into a window, whole and open; a stand-in keeps its place with ⧉ and ↩',
            bool(out) and there['head'] == 'Morphology · Analyses' and there['rows'] >= 5 and there['shown']
            and there['stand'] == ['⧉ Show', '↩ Back here'] and there['after'] == 'an-export', there)

    # Another cell focused: the card in the window is made again for it.
    other = load(c, ctx.other, source=ctx.other_source, mesh=False)
    js(c, f"{row(other, '.neuron-name')}.click()")
    follows = c.wait_for(f"""(() => {{ const n = {win}.document.querySelector('.card[data-card="an-morphology"]');
        return !!n && n.dataset.title.includes('c{ctx.other}') && n.querySelectorAll('tr').length >= 5; }})()""", 90)
    r.check('focusing another cell makes the card again for it, in its window', bool(follows),
            js(c, f"{win}.document.querySelector('.card')?.dataset.title"))
    # The tab hidden: the card in the window still follows, and only it is filled.
    js(c, "document.querySelector('[data-view=render]').click()")
    js(c, f"{row(key, '.neuron-name')}.click()")
    hidden = c.wait_for(f"""(() => {{ const n = {win}.document.querySelector('.card[data-card="an-morphology"]');
        return !!n && n.dataset.title.includes('c{ctx.cell}') && n.querySelectorAll('tr').length >= 5; }})()""", 90)
    queued = js(c, "document.querySelector('#analysis-cards > .card[data-card=\"an-diameter\"]')?.classList.contains('queued')")
    r.check('with the Analyses tab hidden, the card in its window follows the focus, and the tab\'s cards wait',
            bool(hidden) and queued is True, queued)
    js(c, "document.querySelector('[data-view=stats]').click()")
    filled = c.wait_for("""(() => { const n = document.querySelector('#analysis-cards > .card[data-card="an-diameter"]');
        return !!n && !n.classList.contains('queued') && !!n.querySelector('svg, canvas'); })()""", 90)
    r.check('showing the tab fills its cards', bool(filled))
    real_click(c, "document.querySelector('#analysis-cards > [data-card-out=\"an-morphology\"] button:last-child')")
    back = c.wait_for(f"!!{card} && !document.querySelector('#taskbar [data-panel]')", 10)
    r.check('↩ Back here puts the card back in its place on the tab and closes its window',
            bool(back) and js(c, f"{card}.previousElementSibling?.dataset.card") == 'an-export')

    # A reload keeps a card's window and Display & context's (pop-ups allowed, as a person would for it).
    a = Chrome(find_chrome(ctx.chrome), 1440, 900,
               preferences={'profile': {'default_content_setting_values': {'popups': 1}}})
    try:
        a.emulate('mac', 1440, 900)     # as `c`: real clicks land where the page lays the buttons out
        boot(a, ctx.url)
        _dismiss_offer(a)
        load(a, ctx.cell, mesh=False)
        real_click(a, "document.getElementById('bar-pop-display')")
        a.wait_for("!document.getElementById('opt-invert')", 15)
        js(a, "document.querySelector('[data-view=stats]').click()")
        a.wait_for(f"!!{card} && !{card}.classList.contains('queued')", 90)
        a.settle(1)
        # Display & context's window has the focus: headless Chrome then drops some clicks on the page.
        a.send('Page.bringToFront')
        a.settle(0.5)
        real_click(a, f"{card}.querySelector('.card-pop')")
        a.wait_for(f"!!{win}.document.querySelector('.card[data-card=\"an-morphology\"]')", 15)
        boot(a, ctx.url, keep=True)
        waiting = a.wait_for(f"!!{win}.document.querySelector('.card-note') && !document.getElementById('opt-invert')", 20)
        note = js(a, f"{win}.document.querySelector('.card-note p')?.textContent || ''")
        if a.wait_for("!document.getElementById('restore-banner').hidden", 10):
            js(a, "document.getElementById('restore-yes').click()")
        again = a.wait_for(f"""(() => {{ const n = {win}.document.querySelector('.card[data-card="an-morphology"]');
            return !!n && n.dataset.title.includes('c{ctx.cell}') && n.querySelectorAll('tr').length >= 5
              && document.querySelectorAll('#taskbar [data-panel]').length === 1
              && document.getElementById('bar-pop-display').classList.contains('open'); }})()""", 120)
        r.check('after a reload both windows are taken back, the card\'s with a note while no cell is loaded',
                bool(waiting) and 'the card is made for the cell' in note, note)
        r.check('and once the cells are restored the card is made for the cell in its window', bool(again),
                js(a, f"{win}.document.body.innerText.slice(0, 200)"))
    finally:
        a.close()


def correctionlog(c: Chrome, r: Report, ctx):
    r.start('correctionlog: the Settings tab says Viking no longer runs the curve fit, a line per cell with its time, '
            'saved as .txt and .csv, in a window of its own')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    # The cheapest surface: the log reads the annotations, not the render.
    set_control(c, 'pathway', 'original')
    js(c, "localStorage.removeItem('sbfsem:correction-log-ratio')")
    key = load(c, 1178, source='NeitzInferiorMonkey', mesh=False)
    copy = js(c, f'{STATE}.neurons.get({json.dumps(key)}).summary.copy_tag || ""')
    mode = js(c, f'{STATE}.neurons.get({json.dumps(key)}).summary.section_correction?.mode || ""')
    r.check('c1178 loads on the residual field, its copy named for it', copy == 'neighbor.1' and mode == 'neighbor',
            [copy, mode])
    js(c, "document.querySelector('[data-view=settings]').click()")
    log = "document.querySelector('[data-drawer=\"settings-correction-log\"]')"
    js(c, f"if (!{log}.classList.contains('open')) {log}.querySelector('.drawer-head').click()")
    said = c.wait_for("/no cell loaded on this server was corrected with the curve fit/i.test("   # 2.94.0's words
                      "document.querySelector('#correction-log p[role=status]')?.textContent || '')", 60)
    card = js(c, """(() => { const card = document.getElementById('correction-log');
        const line = [...card.querySelectorAll('.settings-log-line')].find((l) => l.textContent.includes('c1178'));
        return { intro: card.querySelector('p.settings-text').textContent,
                 status: card.querySelector('p[role=status]').textContent,
                 rows: card.querySelectorAll('tbody tr[data-location]').length,
                 line: line?.textContent || '', title: line?.dataset.help || '',
                 time: line?.querySelector('time')?.dateTime || '',
                 summary: card.querySelector('.drawer-summary').textContent,
                 scroll: getComputedStyle(card.querySelector('.settings-log-scroll')).overflowY }; })()""")
    r.check('the card says first that Viking no longer runs a curve fit, once, and the status that nothing is listed',
            bool(said) and 'stopped running its curve fit' in card['intro']   # 2.94.0's words (settings.js NO_FIT_NOW)
            and 'stopped running its curve fit' not in card['status']
            and card['rows'] == 0, card)
    r.check('c1178 has a line of its own: its time (UTC on hover), volume, correction and the reason on hover',
            'Inferior Monkey c1178' in card['line'] and 'Residual field' in card['line']
            and re.match(r'^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$', card['time'] or '') is not None
            and 'no longer runs a curve fit' in card['title'] and card['scroll'] == 'auto', card)

    # Saved as a text file and a .csv: what the browser is handed to download.
    js(c, """window.__saved = []; window.__click = window.__click || HTMLAnchorElement.prototype.click;
        HTMLAnchorElement.prototype.click = function () {
          if (this.download) window.__saved.push(fetch(this.href).then((r) => r.text()).then((t) => [this.download, t]));
          else window.__click.call(this); };""")
    for label in ('Save .txt', 'Save .csv'):
        js(c, "[...document.querySelectorAll('#correction-log button')].find((b) => b.textContent === %s).click()"
           % json.dumps(label))
    saved = js(c, "Promise.all(window.__saved)", wait=True)
    js(c, "HTMLAnchorElement.prototype.click = window.__click")
    names = [n for n, _ in saved]
    text = dict(saved)
    txt = next((t for n, t in saved if n.endswith('.txt')), '')
    csv = next((t for n, t in saved if n.endswith('.csv')), '')
    r.check('Save .txt and Save .csv hand over the log: a line per cell with its time in UTC, a row per cell',
            len(saved) == 2 and all(n.startswith('sbfsem-correction-log-') for n in names)
            and 'Time (UTC)' in txt and 'c1178' in txt and csv.startswith('time_utc,volume,')
            and ',1178,neighbor.1,' in csv, {'names': names, 'txt': txt[:400], 'csv': csv[:300]})
    del text

    def ratio(text: str) -> None:
        js(c, """(() => { const i = document.getElementById('correction-log-ratio'); i.value = %s;
            i.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(text))
        # A ratio that reads asks for the log again: its answer is waited for, or on a busy server (production
        # just restarted) it came after the next ratio and wrote its summary over that one's refusal (2.109.1).
        c.settle(0.3)
        c.wait_for("!document.getElementById('status').classList.contains('busy')", 60)
        c.settle(1)

    ratio('20')
    kept = js(c, "localStorage.getItem('sbfsem:correction-log-ratio')")
    r.check('a ratio is kept in the browser', kept == '20', kept)
    ratio('wide')
    said = js(c, """({ value: document.getElementById('correction-log-ratio').value,
        status: document.querySelector('#correction-log p[role=status]').textContent })""")
    r.check('a ratio that is not a number is refused and the last one holds',
            said['value'] == '20' and said['status'].startswith('Not a number'), said)
    ratio('4')

    # In a window of its own (2.86.0): ⧉ moves the log there, a button waits by the status line,
    # and closing the window brings the log back.
    real_click(c, f"{log}.querySelector('.drawer-pop')")
    out = c.wait_for(f"!{log}.contains(document.getElementById('correction-log-ratio'))"
                     " && !!document.querySelector('#taskbar [data-panel]')", 15)
    # Its stylesheet comes a moment after its content (seconds through production's tunnel, 2.109.1).
    c.wait_for("""(() => { const w = window.open('', 'sbfsem-panel-settings-correction-log');
        const box = w.document.querySelector('.settings-log-scroll');
        return !!box && w.getComputedStyle(box).overflowY === 'auto'; })()""", 10)
    inside = js(c, """(() => { const w = window.open('', 'sbfsem-panel-settings-correction-log');
        return { path: w.location.pathname, ratio: !!w.document.getElementById('correction-log-ratio'),
                 lines: w.document.querySelectorAll('.settings-log-line').length, title: w.document.title,
                 sheet: w.getComputedStyle(w.document.querySelector('.settings-log-scroll')).overflowY }; })()""")
    r.check('⧉ moves the log into a window of its own, styled, and puts its button by the status line',
            bool(out) and inside['path'] == '/static/panel-window.html' and inside['ratio'] and inside['lines'] >= 1
            and inside['title'].startswith('Correction log') and inside['sheet'] == 'auto', inside)
    js(c, "window.open('', 'sbfsem-panel-settings-correction-log').close()")
    back = c.wait_for(f"{log}.contains(document.getElementById('correction-log-ratio'))"
                      " && !document.querySelector('#taskbar [data-panel]')", 10)
    r.check('closing the window brings the log back to the tab, its button gone', bool(back))
    js(c, "document.getElementById('correction-log-ratio').dispatchEvent(new Event('change', { bubbles: true }))")
    c.settle(1)
    r.check('… working: a change of its ratio is heard',
            js(c, "!!document.querySelector('#correction-log p[role=status]').textContent"))

    c.emulate('mac', 480, 900)
    c.settle(2)
    fit = js(c, """(() => { const card = document.getElementById('correction-log');
        return { page: document.scrollingElement.scrollWidth - window.innerWidth,
                 card: Math.round(card.getBoundingClientRect().right - window.innerWidth) }; })()""")
    r.check('at 480 px the card fits the window', fit['page'] <= 0 and fit['card'] <= 0, fit)
    c.emulate('mac', 1440, 900)
    js(c, "localStorage.removeItem('sbfsem:correction-log-ratio')")


POSITION_SHIFT = """[...document.querySelectorAll('.cell-section')]
    .find((s) => s.querySelector('.sec-name').textContent === 'Position shift')"""
PULLS = """(() => { const s = %s; const row = s?.querySelector('.shift-pulls:not(.shift-outlines)');
    const off = s?.querySelector('.shift-pulls.shift-outlines');
    return { summary: s?.querySelector('.sec-summary')?.textContent ?? null,
             line: row?.querySelector('.shift-pulls-text')?.textContent ?? null,
             help: (row?.querySelector('.shift-pulls-text')?.dataset.help || '').length,
             ids: [...(row?.querySelectorAll('button.shift-pull-id') || [])].map((b) => Number(b.dataset.location)),
             offLine: off?.querySelector('.shift-pulls-text')?.textContent ?? null,
             offHelp: (off?.querySelector('.shift-pulls-text')?.dataset.help || '').length,
             offIds: [...(off?.querySelectorAll('button.shift-pull-id') || [])].map((b) => Number(b.dataset.location)),
             offMore: off?.querySelector('.shift-pulls-more')?.textContent ?? null,
             layerOn: !!s?.querySelector('.switch-row input[type=checkbox]')?.checked }; })()""" % POSITION_SHIFT


def shiftpulls(c: Chrome, r: Report, ctx):
    r.start('shiftpulls: a cell on the residual field lists no curve-fit pulls in its Position shift section')
    boot(c, ctx.url)
    _dismiss_offer(c)
    set_control(c, 'pathway', 'original')
    js(c, "localStorage.removeItem('sbfsem:correction-log-ratio')")
    key = load(c, 1178, source='NeitzInferiorMonkey', mesh=False)
    js(c, "document.querySelector(%s).click(); true" % json.dumps(f'.neuron-item[data-key="{key}"] .chev'))
    c.wait_for("!!document.querySelector('.cell-panel')", 10)
    c.wait_for(f"!!({POSITION_SHIFT})?.querySelector('.sec-summary')", 30)
    js(c, f"({POSITION_SHIFT}).querySelector('.section-head').click()")
    c.settle(3)
    got = js(c, PULLS)
    r.check('open, the section has no pulls line and no outlines line, and its summary counts none',
            got['line'] is None and got['offLine'] is None and not got['ids'] and not got['offIds']
            and 'pulled' not in (got['summary'] or '') and ' off' not in (got['summary'] or '').replace('off ·', ''),
            got)


DAMAGED_SPY = r"""
(() => {
  const api = window.sbfsem.api;
  if (api.__damagedCalls) return;
  api.__damagedCalls = [];
  const asked = api.damagedSections;
  api.damagedSections = (source, id, opts = {}) => {
    api.__damagedCalls.push({ source, id, copy: opts.copy ?? null });
    return asked(source, id, opts);
  };
})()
"""


def damaged(c: Chrome, r: Report, ctx):
    """Display → Mark damaged sections (2.43.0): InferiorMonkey lists 915 to 935 among its damaged
    sections (Viking's correction service 1.6.0 on), and c1178 crosses the hole 916 to 935, which
    holds no annotation, by its long links."""
    r.start('damaged: Mark damaged sections, off at every load, rings in the 3D view and Render compare')
    boot(c, ctx.url)
    _dismiss_offer(c)
    set_control(c, 'pathway', 'original')
    js(c, DAMAGED_SPY)
    key = load(c, 1178, source='NeitzInferiorMonkey')
    box = "document.getElementById('ctx-damaged')"
    calls = 'window.sbfsem.api.__damagedCalls.length'
    off = js(c, f"({{ checked: {box}.checked, calls: {calls}, drawn: window.sbfsem.renderer.damaged.size }})")
    r.check('a fresh page: unticked, nothing asked for and nothing drawn',
            off == {'checked': False, 'calls': 0, 'drawn': 0}, off)

    js(c, f"(() => {{ document.getElementById('bar-display').click(); {box}.click(); }})()")
    drawn = c.wait_for('window.sbfsem.renderer.damaged.has(%s)' % json.dumps(key), 60)
    answer = js(c, 'window.sbfsem.damaged().answers[%s]' % json.dumps(key)) or {}
    sections = {s['z']: s for s in answer.get('sections', [])}
    hole = [sections.get(z) for z in range(916, 936)]
    r.check('ticked, the server lists InferiorMonkey\'s damaged sections, 915 to 935 among them',
            drawn and answer.get('listed') and set(range(915, 936)) <= set(answer.get('damaged_z', [])),
            {k: answer.get(k) for k in ('listed', 'volume_name', 'stos_group', 'damaged_z', 'note')})
    r.check('c1178 crosses all of 916 to 935 by links over them, with no annotation there',
            all(h and h['n_annotations'] == 0 and h['n_links_over'] > 0 for h in hole),
            [(z, h and (h['n_annotations'], h['n_links_over'])) for z, h in zip(range(916, 936), hole, strict=True)])
    marks = answer.get('marks', [])
    nodes = js(c, """(async () => (await window.sbfsem.api.nodes('NeitzInferiorMonkey', 1178))
        .map((n) => [n.z_section, n.xyz_um[2]]))()""", wait=True)
    (z0, u0), (z1, u1) = min(nodes), max(nodes)
    thickness = (u1 - u0) / (z1 - z0)
    planar = all(abs(m['xyz_um'][2] - m['z'] * thickness) < 1e-3 for m in marks)
    counted = answer.get('n_annotations', 0) + answer.get('n_links_over', 0)
    ring = js(c, 'window.sbfsem.renderer.damaged.get(%s).userData.marks' % json.dumps(key))
    r.check('a ring for each annotation and link counted, each in its section plane, all drawn',
            len(marks) == counted == ring and planar,
            {'marks': len(marks), 'counted': counted, 'drawn': ring, 'planar': planar, 'thickness': thickness})
    r.check('asked once for the cell', js(c, calls) == 1, js(c, 'window.sbfsem.api.__damagedCalls'))

    js(c, "document.querySelector(%s).click(); true" % json.dumps(f'.neuron-item[data-key="{key}"] .chev'))
    c.wait_for("!!document.querySelector('.cell-panel')", 10)
    js(c, """(() => { const h = [...document.querySelectorAll('.cell-panel .section-head')]
        .find((x) => x.textContent.includes('Registration')); h.click(); })()""")
    c.settle(2)
    line = js(c, """(() => { const row = document.querySelector('.damaged-row');
        return row && { hidden: row.hidden, text: row.textContent, help: row.dataset.help || '' }; })()""")
    r.check("the Registration section says which it crosses: 21 of InferiorMonkey's, 915–935",
            bool(line) and not line['hidden'] and line['text'].startswith('Crosses 21 of InferiorMonkey')
            and line['text'].endswith('915–935') and '916–935:' in line['help'], line)

    _compare_tab(c, 2)
    js(c, "document.getElementById('compare-build').click()")
    built = c.wait_for(f"{COMPARE}.panes.length === 2 && {COMPARE}.panes.every((p) => p.damagedDrawn"
                       " || (p.layers.length === 1 && p.layers[0].config.tech === 'diff'))", 240)
    panes = js(c, f"""{COMPARE}.panes.map((p) => ({{ techs: p.layers.map((l) => l.config.tech),
        rings: p.renderer.damaged.get('cmp-damaged')?.userData.marks ?? 0 }}))""")
    r.check('Render compare: each pane that draws the cell has the same rings',
            built and all(p['rings'] == len(marks) for p in panes if 'diff' not in p['techs']), panes)

    js(c, f'{box}.click()')
    c.settle(2)
    gone = js(c, f"""({{ main: window.sbfsem.renderer.damaged.size,
        panes: {COMPARE}.panes.map((p) => p.renderer.damaged.size),
        line: document.querySelector('.damaged-row')?.hidden ?? true }})""")
    r.check('unticked, every ring and the line go', gone['main'] == 0 and not any(gone['panes']) and gone['line'],
            gone)

    js(c, f'{box}.click()')         # ticked again as the page is left: a reload still starts unticked
    c.settle(2)
    boot(c, ctx.url, keep=True)
    js(c, DAMAGED_SPY)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    r.check('after a reload it is off, before Restore', js(c, f'{box}.checked') is False)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for('window.sbfsem.renderer.meshes.size >= 1', 240)
    c.settle(3)
    after = js(c, f"({{ checked: {box}.checked, calls: {calls}, drawn: window.sbfsem.renderer.damaged.size }})")
    r.check('and after it: nothing asked for and nothing drawn', after == {'checked': False, 'calls': 0, 'drawn': 0},
            after)


# -- placement (2.89.0) ---------------------------------------------------------------------------

def _place_box(c: Chrome, source: str, part: str, axis: int, value) -> None:
    """Type `value` into one of a volume's placement boxes in Display & context, as a person would."""
    selector = f'#vol-offsets .vol-block[data-source="{source}"] input[data-part="{part}"][data-axis="{axis}"]'
    js(c, """(() => { const b = document.querySelector(%s); if (!b) throw new Error('no box ' + %s);
        b.value = %s; b.dispatchEvent(new Event('change', { bubbles: true })); })()"""
       % (json.dumps(selector), json.dumps(selector), json.dumps(str(value))))
    c.settle(1)


# The most a drawn vertex of `key` sits from where `renderer.toWorld` puts it, over every 13th vertex.
DRAWN_WHERE_SAID = """((renderer, key, source) => {
  const part = renderer._meshPart(key, 'surface'); if (!part) return null;
  part.updateMatrixWorld(true);
  const pos = part.geometry.attributes.position; const v = part.position.clone(); let worst = 0; let n = 0;
  for (let i = 0; i < pos.count; i += 13) {
    const own = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    v.set(...own).applyMatrix4(part.matrixWorld); const said = renderer.toWorld(own, source);
    worst = Math.max(worst, Math.hypot(v.x - said[0], v.y - said[1], v.z - said[2])); n += 1;
  }
  return { worst, n };
})"""


def placement(c: Chrome, r: Report, ctx):
    r.start('placement: a volume moved, turned and scaled for display, kept, and in Render compare')
    boot(c, ctx.url)
    first = load(c, ctx.cell)
    # The load ends after its cell is drawn, with "Loaded cN" on the status line, written over whatever is
    # there: on a busy machine that came after the refused scale below and hid it (a full run of 2.193.0).
    js(c, """window.__loadedSaid = false; new MutationObserver(() => {
        if (document.getElementById('status').textContent.startsWith('Loaded c%d')) window.__loadedSaid = true; })
        .observe(document.getElementById('status'), { childList: true, characterData: true, subtree: true })""" % ctx.other)
    other = load(c, ctx.other, ctx.other_source)
    c.wait_for('window.__loadedSaid', 60)
    src = ctx.other_source
    js(c, "document.getElementById('bar-display').click()")
    c.settle(2)
    blocks = js(c, "[...document.querySelectorAll('#vol-offsets .vol-block')].map((b) => b.dataset.source)")
    r.check('Display & context lists a block for each volume in view', sorted(blocks) == sorted([ctx.source, src]), blocks)
    js(c, 'void (window.__drawn = [window.sbfsem.renderer.meshes.get(%s), window.sbfsem.renderer.meshes.get(%s)])'
       % (json.dumps(first), json.dumps(other)))

    # -- a move, kept as the person's ----------------------------------------------------------------
    _place_box(c, src, 't', 0, 50)
    moved = js(c, """(() => { const r = window.sbfsem.renderer;
        return { p: r.placement(%s), at: r.meshes.get(%s).position.toArray(), still: r.meshes.get(%s).position.toArray(),
          same: r.meshes.get(%s) === window.__drawn[0] && r.meshes.get(%s) === window.__drawn[1],
          kept: JSON.parse(localStorage.getItem('sbfsem:volume-placement') || '{}'),
          whose: document.querySelector('#vol-offsets .vol-block[data-source=%s] .vol-from').textContent }; })()"""
                 % (json.dumps(src), json.dumps(other), json.dumps(first), json.dumps(first), json.dumps(other),
                    json.dumps(src)))
    r.check('a typed Move X of 50 µm places the volume there', moved['p']['t'] == [50, 0, 0], moved['p'])
    r.check('only that volume\'s cell moves', moved['at'] == [50, 0, 0] and moved['still'] == [0, 0, 0], moved)
    r.check('the same surfaces are drawn: nothing was built again', moved['same'], moved)
    r.check('the browser keeps it as this person\'s, and the block says "yours"',
            (moved['kept'].get('placements', moved['kept']).get(src) or {}).get('t') == [50, 0, 0]
            and moved['whose'] == 'yours', moved)

    # -- a turn and a scale ------------------------------------------------------------------------------
    js(c, "document.querySelector('#vol-offsets .vol-block[data-source=%s] .vol-more').click()" % json.dumps(src))
    c.settle(1)
    _place_box(c, src, 'r', 2, 30)
    _place_box(c, src, 's', 2, 1.4)
    js(c, """(() => { const b = document.getElementById('opt-scalebar'); b.checked = true;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(1)
    turned = js(c, """(() => { const r = window.sbfsem.renderer; const chip = document.getElementById('scaled-chip');
        return { p: r.placement(%s), chip: chip.hidden ? null : chip.textContent,
          bar: document.getElementById('scale-bar').textContent, where: %s(r, %s, %s) }; })()"""
                  % (json.dumps(src), DRAWN_WHERE_SAID, json.dumps(other), json.dumps(src)))
    r.check('Turn Z 30° and Scale Z 1.4 are kept with the move',
            turned['p']['r'] == [0, 0, 30] and turned['p']['s'] == [1, 1, 1.4] and turned['p']['t'] == [50, 0, 0], turned['p'])
    r.check('the view says the scale on a chip', bool(turned['chip']) and '×(1, 1, 1.4)' in turned['chip'], turned['chip'])
    r.check('the scale bar names a volume\'s own µm', ' · RC1 ' in turned['bar'] and turned['bar'].count('µm') == 2,
            turned['bar'] or '(no label)')
    r.check('each drawn vertex of the placed cell is where toWorld says',
            turned['where'] and turned['where']['n'] > 20 and turned['where']['worst'] < 1e-3, turned['where'])
    _place_box(c, src, 's', 0, 0)
    refused = js(c, """(() => ({ s: window.sbfsem.renderer.placement(%s).s,
        box: document.querySelector('#vol-offsets .vol-block[data-source=%s] input[data-part="s"][data-axis="0"]').value,
        status: document.getElementById('status').textContent }))()""" % (json.dumps(src), json.dumps(src)))
    r.check('a scale of 0 is refused, the box put back and the status line says why',
            refused['s'] == [1, 1, 1.4] and refused['box'] == '1' and 'not placed' in refused['status'], refused)

    # -- Render compare: a cell of each volume, each where its volume's placement puts it ---------------------
    _compare_tab(c, 2)
    js(c, """(() => { const s = document.getElementById('compare-cell'); s.value = %s;
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(first))
    js(c, f"""(() => {{ const v = {COMPARE}; const p = v.panes[1]; v._fillEditor(p, {{ keepOpen: true }});
        p.cellSelect.value = {json.dumps(other)}; p.cellSelect.dispatchEvent(new Event('change', {{ bubbles: true }})); }})()""")
    js(c, f'{COMPARE}._closePop()')
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{COMPARE}.running', 20)
    built = c.wait_for(f'!{COMPARE}.running', 600)
    c.settle(2)
    panes = js(c, f"""(() => {{ const v = {COMPARE}; const main = window.sbfsem.renderer;
        return v.panes.map((p) => {{ const l = p.layers[0]; const src = v._layerRecord(l)?.source;
          return {{ state: l.state, cell: l.config.cell, source: src, placed: p.renderer.placement(src),
            main: main.placement(src), where: {DRAWN_WHERE_SAID}(p.renderer, l.key, src) }}; }}); }})()""")
    r.check('Compare built both panes: the compared cell and the other volume\'s cell',
            built and [p['state'] for p in panes] == ['ready', 'ready']
            and [p['source'] for p in panes] == [ctx.source, src] and panes[1]['cell'] == other, panes)
    r.check('each pane draws its volume where the 3D render does',
            all(p['placed'] == p['main'] for p in panes) and panes[1]['placed']['s'] == [1, 1, 1.4], panes)
    r.check('in each pane the cell\'s drawn vertices are where its volume\'s placement puts them',
            all(p['where'] and p['where']['worst'] < 1e-3 for p in panes), [p['where'] for p in panes])
    _place_box(c, ctx.source, 't', 0, -30)
    reached = js(c, f"""(() => {{ const p = {COMPARE}.panes[0];
        return {{ t: p.renderer.placement({json.dumps(ctx.source)}).t, at: p.renderer.meshes.get(p.layers[0].key).position.toArray() }}; }})()""")
    r.check('a placement typed in Display reaches Render compare\'s panes, nothing built',
            reached['t'] == [-30, 0, 0] and reached['at'] == [-30, 0, 0] and not js(c, f'{COMPARE}.running'), reached)
    if ctx.shots:
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        # Two volumes sit hundreds of µm apart: each pane framed on its own cell (Sync cameras off).
        js(c, """(() => { const s = document.getElementById('compare-sync'); s.checked = false;
            s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
        js(c, f'{COMPARE}.panes.forEach((p) => p.renderer.resetView())')
        c.settle(2)
        box = js(c, """(() => { const b = document.getElementById('compare-grid').getBoundingClientRect();
            return { x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }; })()""")
        (folder / 'placement-compare.png').write_bytes(c.shot(clip=box))

    # -- kept across a reload; Reset puts every volume back -------------------------------------------------
    # Render compare kept in the browser (2.98.0) as a reload keeps it, on pagehide, and read back until the
    # tab's copy names the cell.  The page keeps it every 3 s too, but this section reaches here about 2 s after
    # Compare is pressed, and the write on pagehide can be cut short by the reload: Render compare then came
    # back from an older copy, or not at all (2.109.1).
    js(c, "window.dispatchEvent(new Event('pagehide'))")
    kept_cell = None
    for _ in range(30):
        kept_cell = js(c, """new Promise((done) => { const q = indexedDB.open('sbfsem-compare-keep');
            q.onerror = () => done(null);
            q.onsuccess = () => { const db = q.result;
              if (!db.objectStoreNames.contains('docs')) { db.close(); done(null); return; }
              const t = db.transaction(['docs', 'arrays']);
              const doc = t.objectStore('docs').get('tab:' + sessionStorage.getItem('sbfsem.tab'));
              t.oncomplete = () => { db.close(); let cell = null;
                try { cell = JSON.parse(doc.result?.text ?? 'null')?.state?.cell ?? null; } catch { cell = null; }
                done(cell); }; }; })""", wait=True)
        if kept_cell:
            break
        time.sleep(1)
    r.check('Render compare is kept in this browser before the reload', bool(kept_cell) and kept_cell.get('id') == ctx.cell,
            kept_cell)
    boot(c, ctx.url, keep=True)
    back = c.wait_for(f'window.sbfsem.renderer.placements.has({json.dumps(src)})', 60)
    kept = js(c, f'window.sbfsem.renderer.placement({json.dumps(src)})')
    r.check('after a reload the volume is placed as before', back and kept['t'] == [50, 0, 0]
            and kept['r'] == [0, 0, 30] and kept['s'] == [1, 1, 1.4], kept)
    # The saved cells come back with Restore; Reset acts on the volumes in view.
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    js(c, "document.getElementById('restore-yes').click()")
    restored = c.wait_for(f'window.sbfsem.renderer.meshes.has({json.dumps(other)})'
                          f' && window.sbfsem.renderer.meshes.has({json.dumps(first)})', 240)
    # Reset at once, while Render compare is still coming back as it was left: it came back seconds later
    # on production and put its own copy of the placement back over the Reset (2.109.1).
    js(c, "document.getElementById('vol-reset').click()")
    reopened = c.wait_for(f'window.sbfsem.compare?.record?.key === {json.dumps(first)}', 120)
    time.sleep(1)                                      # it places the volumes once its panes are back
    reopened = reopened and js(c, "document.getElementById('compare-status').textContent")
    reset = js(c, """(() => ({ placed: window.sbfsem.renderer.placements.size,
        at: window.sbfsem.renderer.meshes.get(%s)?.position.toArray(),
        chip: document.getElementById('scaled-chip').hidden }))()""" % json.dumps(other))
    r.check('Reset puts every volume back in its own frame, and the chip goes, '
            'and Render compare coming back as it was left does not place it again',
            restored and bool(reopened) and reset == {'placed': 0, 'at': [0, 0, 0], 'chip': True},
            [restored, reopened, reset])

    # -- who may place (2.92.0): a Reviewer on the volume in Viking or a site admin ---------------------------
    rights = js(c, 'window.sbfsem.state.volumes.map((v) => [v.name, v.may_place])')
    r.check('with no sign-in configured the list lets this page place every volume',
            bool(rights) and all(may is True for _, may in rights), rights)
    js(c, """void (window.sbfsem.state.volumes.find((v) => v.name === %s).may_place = false)""" % json.dumps(src))
    _place_box(c, ctx.source, 't', 1, 12)
    fixed = js(c, """(() => { const b = document.querySelector('#vol-offsets .vol-block[data-source=%s]');
        const r = window.sbfsem.renderer;
        return { cls: b?.className, boxes: b ? b.querySelectorAll('input').length : null,
          arrange: document.getElementById('vol-arrange').hidden, align: document.getElementById('vol-align').hidden,
          note: document.getElementById('vol-right').hidden ? null : document.getElementById('vol-right').textContent,
          mine: r.placement(%s).t, other: r.placement(%s).t }; })()"""
                % (json.dumps(src), json.dumps(ctx.source), json.dumps(src)))
    r.check('a volume this person may not place is a line with no boxes; Side by side and Align go, and a note says why',
            fixed['cls'] == 'vol-block vol-fixed' and fixed['boxes'] == 0 and fixed['arrange'] and fixed['align']
            and 'site’s admins' in (fixed['note'] or '') and fixed['mine'] == [0, 12, 0]
            and fixed['other'] == [0, 0, 0], fixed)
    js(c, """void (window.sbfsem.state.volumes.find((v) => v.name === %s).may_place = true)""" % json.dumps(src))
    js(c, "document.getElementById('vol-reset').click()")
    c.settle(1)


# "Apply changes to…" in the look's offer (2.198.0): all, selected and visible cells, each whole or
# appearance only; each button's aria-label (its text is the group and its count).
SIX = ['Apply all appearance+render', 'Apply selected appearance+render', 'Apply visible appearance+render',
       'Apply all appearance only', 'Apply selected appearance only', 'Apply visible appearance only']
OFFER_WORDS = ("[...document.querySelectorAll('.vis-offer button')]"
               ".map((b) => b.getAttribute('aria-label') || b.textContent)")


def visualizations(c: Chrome, r: Report, ctx):
    """The Visualizations menu (2026-10-19): the open row's Look dropdown, the right-click submenu
    with its "apply to all cells" follow-up, Save, and the manager's file and delete."""
    r.start('visualizations: a cell\'s look at one pick, saved, shared and applied to all')
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, RESET_PERSONAL, wait=True)
    first = load(c, ctx.cell, source=ctx.source)
    second = load(c, 1178, source='NeitzInferiorMonkey')
    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(first))
    c.settle(2)
    row = js(c, """(() => { const s = document.querySelector('.neuron-item.expanded .vis-select'); if (!s) return null;
        return { shown: s.selectedOptions[0].textContent, n: s.options.length,
                 groups: [...s.querySelectorAll('optgroup')].map((g) => g.label),
                 sub: document.querySelector('.neuron-item.expanded .neuron-sub').dataset.help }; })()""")
    r.check('an open row\'s second line is the Look dropdown: App default for a new cell, the lab\'s looks, More',
            bool(row) and row['shown'] == 'App default' and row['n'] >= 12 and 'More' in row['groups']
            and 'Inferior' in row['sub'], row)
    js(c, """(() => { const s = document.querySelector('.neuron-item.expanded .vis-select');
        s.value = 'crystal-skeleton-rings'; s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    # The cell drawn with it, not the status line's words: they can be replaced ("ready") before they are read, which
    # failed this check in 2 runs of 5 on 2026-12-16 and once against production, the look right each time.
    drawn = c.wait_for("""(() => { const rec = window.sbfsem.state.neurons.get(%s); const R = window.sbfsem.renderer;
        return rec.render.method === 'hybrid' && R.discs.has(rec.key) && R.skeletons.has(rec.key)
          && !/Drawing c|…/.test(document.getElementById('status').textContent); })()""" % json.dumps(first), 120)
    look = js(c, """(() => { const rec = window.sbfsem.state.neurons.get(%s); const R = window.sbfsem.renderer;
        return { surface: rec.display.showSurface, skeleton: R.skeletons.has(rec.key), rings: R.discs.has(rec.key),
                 color: rec.display.discColor, method: rec.render.method,
                 shown: document.querySelector('.neuron-item.expanded .vis-select').selectedOptions[0].textContent,
                 status: document.getElementById('status').textContent.slice(0, 160) }; })()"""
              % json.dumps(first))
    r.check('choosing Crystal\'s look draws the skeleton and yellow rings with the surface off, and the row names it',
            drawn and bool(look) and not look['surface'] and look['skeleton'] and look['rings']
            and look['color'] == '#edec4f' and look['method'] == 'hybrid' and look['shown'].startswith('Crystal'), look)
    # The right-click menu, on the other cell's row.
    js(c, """(() => { const head = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s)
        .querySelector('.neuron-head'); const b = head.getBoundingClientRect();
        head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
          clientX: b.left + 60, clientY: b.top + 8 })); })()""" % json.dumps(second))
    c.settle(1)
    items = js(c, "[...document.querySelectorAll('#ctx-menu button')].map((b) => b.textContent.trim())") or []
    r.check('the right-click menu lists the same looks', 'Emphasis · Skeleton' in items
            and "Save this cell's look as…" in items, items[:16])
    js(c, """[...document.querySelectorAll('#ctx-menu button')].find((b) => b.textContent.trim() === 'Emphasis · Skeleton').click()""")
    c.settle(1)
    offer = js(c, OFFER_WORDS)
    r.check('choosing one from it offers Apply changes to…: all, selected or visible cells, appearance+render or '
            'appearance only (2.167.0, 2.198.0)', (offer or [])[:6] == SIX, offer)
    c.wait_for("/is drawn as/.test(document.getElementById('status').textContent)", 120)
    js(c, "document.getElementById('viewport').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")
    c.settle(1)
    widths = js(c, "[...window.sbfsem.state.neurons.values()].map((r) => [r.id, r.display.skeletonWidth, r.display.showSurface])")
    width = {w[0]: w[1] for w in widths or []}
    r.check('a click anywhere else takes the offer away, and only that cell has the look',
            js(c, "!document.querySelector('.vis-offer')") and width.get(1178) == 0.15 and width.get(ctx.cell) == 0, widths)
    # The four choices and the question (2.167.0, the user's words of 2026-12-16): a third cell, a small one of another
    # volume, in its default render; the first in Crystal's Hybrid, a render of its own.  Its row's box ticked alone.
    # It takes the open cell's style as it loads (displayTemplate): Crystal's, no surface, so none is drawn yet.
    third = load(c, ctx.traced, source=ctx.traced_source, mesh=False)
    rclick = """(() => { const head = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s)
        .querySelector('.neuron-head'); const b = head.getBoundingClientRect();
        head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: b.left + 60, clientY: b.top + 8 }));
        [...document.querySelectorAll('#ctx-menu button')].find((x) => x.textContent.trim().replace(/^✓ /, '') === %s).click();
        %s })()"""
    box = "[...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s).querySelector('input.sel')"

    def select_only(keys):
        for k in (first, second, third):
            # A tick redraws the list: a press one frame after the last tick can land on a row being
            # replaced. Wait for each tick to take, and press again if it was lost (2.19X.0).
            for _ in range(3):
                if bool(js(c, f'({box % json.dumps(k)}).checked')) == (k in keys):
                    break
                real_click(c, box % json.dumps(k))
                c.wait_for(f"({box % json.dumps(k)}).checked === {json.dumps(k in keys)}"
                           f" && {STATE}.selection.has({json.dumps(k)}) === {json.dumps(k in keys)}", 3)
                c.settle(2)
        return sorted(js(c, f'[...{STATE}.selection]') or [])

    def choose(choice):
        real_click(c, f"document.querySelector('.vis-offer button[data-choice=\"{choice}\"]')")
        c.settle(1)

    def looks():
        return {r_[0]: r_[1:] for r_ in js(c, """[...window.sbfsem.state.neurons.values()].map((r) => [r.key, r.render.method,
            r.display.showDiscs, r.display.discOpacity, r.opacity, r.display.skeletonWidth])""") or []}

    ticked = select_only({first})
    js(c, rclick % (json.dumps(second), json.dumps('Emphasis · Annotations'), ''))
    c.settle(1)
    offer = js(c, """[...document.querySelectorAll('.vis-offer button')].map((b) => [b.dataset.choice, b.disabled])""") or []
    r.check('with a cell ticked in the list, the selected pair is offered too',
            ticked == [first] and [o[0] for o in offer][:6] == ['all-render', 'selected-render', 'visible-render',
                                                                'all-appearance', 'selected-appearance',
                                                                'visible-appearance']
            and not any(o[1] for o in offer), [ticked, offer])
    before = looks()
    choose('selected-render')
    question = js(c, "document.querySelector('.vis-offer-question')?.textContent") or ''
    r.check('Apply selected appearance+render asks first about the selected cell with a render of its own',
            question.startswith('1 cell has a render of its own') and f'c{ctx.cell}' in question
            and f'c{ctx.traced}' not in question, question)
    choose('keep-theirs')
    kept = c.wait_for("/2 selected cells are drawn as .*1 of them in their own render/"
                      ".test(document.getElementById('status').textContent)", 180)
    after = looks()
    r.check('... Keep their render: it takes the appearance and keeps its Hybrid; the cell not selected is untouched',
            kept and after[first][0] == 'hybrid' and after[first][1:4] == after[second][1:4] == [True, 1, 0.12]
            and after[third] == before[third], [before, after, js(c, "document.getElementById('status').textContent")])
    js(c, rclick % (json.dumps(second), json.dumps('Emphasis · Annotations'), ''))
    c.settle(1)
    choose('all-render')
    question = js(c, "document.querySelector('.vis-offer-question')?.textContent") or ''
    r.check('Apply all appearance+render asks about the cells with a render of their own only (not the one in its '
            'default)', f'c{ctx.cell}' in question and f'c{ctx.traced}' not in question, question)
    choose('override')
    allof = c.wait_for("/^3 cells are drawn as/.test(document.getElementById('status').textContent)", 240)
    after = looks()
    r.check('... Override: every cell takes the whole look, the render too',
            allof and len({a[0] for a in after.values()}) == 1 and after[first][0] != 'hybrid'
            and all(a[1:4] == [True, 1, 0.12] for a in after.values()), after)
    # Appearance only (2.165.0): the first cell (the small one) in Closed curve, then Crystal's look (Hybrid) chosen
    # on the second and given to both as appearance only: each keeps its render (the second its Voxel remesh, method
    # `cylinder`), the second going back to its own.
    js(c, rclick % (json.dumps(first), json.dumps('James · Closed curve in clay, skeleton and rings'), ''))
    c.wait_for("/is drawn as/.test(document.getElementById('status').textContent)", 180)
    js(c, "document.getElementById('viewport').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))")
    c.settle(1)
    before = js(c, "[...window.sbfsem.state.neurons.values()].map((r) => [r.id, r.render.method])")
    # Which cells ask for a surface from here on.
    js(c, """(() => { const api = window.sbfsem.api; window.__asked = [];
        if (!api.__askSpy) { const mesh = api.mesh; api.__askSpy = true;
          api.mesh = (source, id, ...rest) => { window.__asked.push(id); return mesh(source, id, ...rest); }; } })()""")
    js(c, rclick % (json.dumps(second), json.dumps('Crystal · Skeleton and rings, no surface'), ''))
    c.settle(1)
    choose('all-appearance')
    kept = c.wait_for("/^3 cells are drawn with .* each in its own render/.test(document.getElementById('status').textContent)",
                      180)
    after = js(c, """[...window.sbfsem.state.neurons.values()].map((r) => [r.id, r.render.method, r.display.showSurface,
        r.display.discColor, r.opacity])""")
    r.check('Appearance only gives every cell the look\'s appearance and leaves each its own render',
            kept and [a[:2] for a in after or []] == before
            and all(a[2:] == [False, '#edec4f', 0.92] for a in after or [])
            and dict(before or []).get(int(ctx.cell)) == 'closedcurve', [before, after])
    asked = js(c, 'window.__asked') or []
    r.check('... and builds no surface for the cells whose render it was not chosen on',
            int(ctx.cell) not in asked and int(ctx.traced) not in asked, asked)
    # Apply selected appearance only: the first and the cell the look is chosen on, the third left as it is.
    select_only({first})
    widths = looks()
    js(c, "window.__asked = []")
    js(c, rclick % (json.dumps(second), json.dumps('Emphasis · Skeleton'), ''))
    c.settle(1)
    choose('selected-appearance')
    some = c.wait_for("/^2 selected cells are drawn with .* each in its own render/"
                      ".test(document.getElementById('status').textContent)", 180)
    now = looks()
    r.check('Apply selected appearance only: the selected cells take the appearance in their own render, the rest '
            'nothing', some and now[first][4] == now[second][4] == 0.15 and now[third] == widths[third]
            and [now[k][0] for k in (first, second)] == [widths[k][0] for k in (first, second)]
            and int(ctx.cell) not in (js(c, 'window.__asked') or []), [widths, now])
    before = js(c, "[...window.sbfsem.state.neurons.values()].map((r) => [r.id, r.render.method])")
    # The open cell's "Apply this cell's visualization to: all cells" keeps each render too, and with no
    # render changed it builds nothing again (2.165.0; it rebuilt every cell before).
    js(c, "window.__asked = []")
    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(first))
    c.settle(2)
    js(c, """[...document.querySelectorAll('.neuron-item.expanded .panel-actions-row button')]
        .find((b) => b.dataset.apply === 'all').click()""")
    copied = c.wait_for("/^Applied c/.test(document.getElementById('status').textContent)", 120)
    methods = js(c, "[...window.sbfsem.state.neurons.values()].map((r) => [r.id, r.render.method])")
    asked = js(c, 'window.__asked') or []
    r.check("the cell panel's Apply to all cells copies the appearance, each keeping its render, and builds nothing",
            copied and methods == before and asked == [], [methods, asked])
    # Visible cells (2.198.0): with `third` hidden by its eye, the cell panel's Material → visible and Materials'
    # "Apply changes to…" visible cells give the shown cells a finish, and the hidden one keeps its own.
    js(c, """[...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s)
        .querySelector('button.vis').click()""" % json.dumps(third))
    c.settle(2)
    select_only({first})   # Materials' own menu gives the selected cells a material as it is chosen
    mats = f"Object.fromEntries([...{STATE}.neurons.values()].map((r) => [r.key, r.display.material]))"
    js(c, """(() => { const ex = document.querySelector('.neuron-item.expanded');
        const head = [...ex.querySelectorAll('.section-head')].find((b) => /Surface/.test(b.textContent));
        if (!ex.querySelector('.cell-material')) head.click(); })()""")
    c.settle(2)
    counts = js(c, """(() => { const ex = document.querySelector('.neuron-item.expanded');
        return { copy: [...ex.querySelectorAll('.panel-actions-row button')].map((b) => b.textContent),
                 mat: [...document.querySelectorAll('#mat-apply button')].map((b) => b.textContent) }; })()""")
    # A finish none of the three has: the panel's "all cells" copy above gave them all the first's (2.198.0's run).
    had = js(c, mats) or {}
    js(c, """(() => { const s = document.querySelector('.neuron-item.expanded .cell-material select');
        const had = %s;
        s.value = [...s.options].map((o) => o.value).find((v) => v && !had.includes(v));
        window.__finish = s.value; s.dispatchEvent(new Event('change', { bubbles: true }));
        document.querySelector('.neuron-item.expanded .cell-material-actions button[data-apply="visible"]').click(); })()""" % json.dumps(list(had.values())))
    c.settle(2)
    given = js(c, mats) or {}
    finish = js(c, 'window.__finish')
    r.check("visible cells: the cell panel's Material → visible gives the shown cells its finish, not the hidden one; "
            "the counts follow the eye (2.198.0)",
            given.get(first) == given.get(second) == finish and given.get(third) == had.get(third) != finish
            and counts['copy'] == ['all cells (2)', 'selected cells', 'visible cells']
            and counts['mat'][3] == 'visible cells (2)', [had, finish, given, counts])
    js(c, """(() => { const s = document.getElementById('mat-select');
        const other = [...s.options].map((o) => o.value).find((v) => v && v !== %s && v !== %s);
        window.__mat = other; s.value = other; s.dispatchEvent(new Event('change', { bubbles: true }));
        document.getElementById('mat-apply-visible').click(); })()""" % (json.dumps(finish), json.dumps(given.get(third))))
    c.settle(2)
    given = js(c, mats) or {}
    chosen = js(c, 'window.__mat')
    r.check("Materials' Apply changes to… visible cells gives the shown cells the material, not the hidden one",
            given.get(first) == given.get(second) == chosen and given.get(third) != chosen, [chosen, given])
    js(c, """[...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s)
        .querySelector('button.vis').click()""" % json.dumps(third))
    c.settle(1)
    # Save, the manager's file and delete.
    js(c, """(() => { window.prompt = () => 'Check look'; window.confirm = () => true;
        const s = document.querySelector('.neuron-item.expanded .vis-select');
        s.value = '@save'; s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(1)
    kept = js(c, "JSON.parse(localStorage.getItem('sbfsem.visualizations.v1') || '[]').map((v) => v.name)")
    groups = js(c, "[...document.querySelectorAll('.neuron-item.expanded .vis-select optgroup')].map((g) => [g.label, g.children.length])")
    r.check('Save this cell\'s look keeps it, in every cell\'s list (under Yours: kept on the server since 2.119.0)',
            kept == ['Check look'] and ['Yours', 1] in groups, [kept, groups])
    file = js(c, """(async () => { const s = document.querySelector('.neuron-item.expanded .vis-select');
        s.value = '@manage'; s.dispatchEvent(new Event('change', { bubbles: true }));
        await new Promise((r) => setTimeout(r, 200)); const m = document.querySelector('.vis-manager');
        [...m.querySelectorAll('.vis-manager-row')].find((x) => x.textContent.includes('Check look')).querySelector('input').click();
        let blob = null; const make = URL.createObjectURL; URL.createObjectURL = (b) => { blob = b; return make(b); };
        [...m.querySelectorAll('.vis-manager-actions button')].find((b) => b.textContent.startsWith('Save')).click();
        URL.createObjectURL = make; const text = blob ? await blob.text() : null;
        [...m.querySelectorAll('.vis-manager-actions button')].find((b) => b.textContent.startsWith('Delete')).click();
        return text; })()""", wait=True)
    doc = json.loads(file) if file else {}
    r.check('the manager saves it to a file that says what the look is (only what differs from the defaults)',
            doc.get('kind') == 'sbfsem-visualizations' and doc['visualizations'][0]['name'] == 'Check look'
            # Emphasis · Skeleton's appearance, the last given to this cell (Apply selected appearance only).
            and doc['visualizations'][0]['display'].get('skeletonWidth') == 0.15, doc)
    # Version 3 (2.197.0): the file names its Tube depth even at the default, and a file from before it,
    # which named none and meant 0, opens at 0 (James's word of 2026-12-18), as the page's module reads it.
    old = js(c, """(async () => { const V = await import('/static/js/visualizations.js');
        const text = (version) => JSON.stringify({ kind: 'sbfsem-visualizations', version,
          visualizations: [{ name: 'Old', render: {} }] });
        return [V.fromFile(text(2)).items[0].render.tube_depth_um, V.fromFile(text(3)).items[0].render.tube_depth_um];
        })()""", wait=True)
    r.check('the file is version 3 and names its Tube depth; a file from before opens at Tube depth 0',
            doc.get('version') == 3 and 'tube_depth_um' in doc['visualizations'][0].get('render', {})
            and old == [0, 0.25], [doc.get('version'), doc['visualizations'][0].get('render'), old])
    js(c, "window.sbfsem.serverCopy.settled()", wait=True)
    server = js(c, "fetch('/api/personal').then((r) => r.json()).then((d) => d.items.looks.value.map((v) => v.name))",
                wait=True)
    r.check('and deletes it, here and on the server', js(c, "localStorage.getItem('sbfsem.visualizations.v1')") == '[]'
            and server == [], server)
    # The open row's Look dropdown (2.167.0): a look that changes the cell's render offers Keep its render, below
    # the dropdown, which leaves the look's appearance and gives the cell back its Closed curve.
    js(c, """(() => { const s = document.querySelector('.neuron-item.expanded .vis-select');
        s.value = 'jk-hybrid-glass-depth'; s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(1)
    offer = js(c, OFFER_WORDS) or []
    r.check("a look chosen from the row's dropdown offers Apply changes to… and to keep the cell's render",
            offer == [*SIX, f"Keep c{ctx.cell}'s render"], offer)
    choose('keep')
    # Its own render back and drawn: the status line's words can be gone again by the time it is read (2.166.0's
    # list says what it did there too), so the cell itself is waited on.
    kept = c.wait_for("""(() => { const rec = window.sbfsem.state.neurons.get(%s);
        return rec.render.method === 'closedcurve' && window.sbfsem.renderer.meshes.has(rec.key)
          && !/Drawing c/.test(document.getElementById('status').textContent); })()""" % json.dumps(first), 180)
    own = js(c, """(() => { const rec = window.sbfsem.state.neurons.get(%s);
        return [rec.render.method, rec.display.material, rec.opacity]; })()""" % json.dumps(first))
    r.check("Keep its render leaves the look's appearance and the cell's own render",
            kept and own == ['closedcurve', 'Glass', 0.8], [own, js(c, "document.getElementById('status').textContent")])


def namedrenders(c: Chrome, r: Report, ctx):
    """Renders kept for one cell under names (2.114.0): the open row's Render dropdown beside
    Look, Save this render as…, drawing the cell with one, the right-click Renders submenu,
    Rename and Delete; kept on the server (2.119.0), and a Delete made with the server out of
    reach kept deleted at the next start (the three-way merge)."""
    r.start('namedrenders: several renders kept for one cell under names, drawn with one pick')
    boot(c, ctx.url)
    js(c, RESET_PERSONAL, wait=True)
    js(c, "localStorage.removeItem('sbfsem:cell-renders')")
    key = load(c, ctx.cell, source=ctx.source)
    rec = f'{STATE}.neurons.get({json.dumps(key)})'
    sel = "document.querySelector('.neuron-item.expanded .render-select')"
    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(key))
    c.settle(2)

    def shown() -> dict | None:
        return js(c, """(() => { const s = %s; if (!s) return null;
            return { shown: s.selectedOptions[0]?.textContent, values: [...s.options].map((o) => o.value),
                     groups: [...s.querySelectorAll('optgroup')].map((g) => g.label) }; })()""" % sel)

    row = shown()
    pairs = js(c, """[...document.querySelectorAll('.neuron-item.expanded .vis-row .vis-pair')].map((p) =>
        [p.querySelector('.vis-label').textContent, Math.round(p.querySelector('select').getBoundingClientRect().width)])""")
    r.check('an open row offers Render beside Look, drawn with its default',
            bool(row) and row['shown'] == 'Default' and row['groups'] == ['This cell', 'More']
            and [p[0] for p in pairs or []] == ['Look', 'Render'] and all(p[1] >= 60 for p in pairs or []),
            [row, pairs])

    def pick(value: str) -> None:
        js(c, """(() => { const s = %s; s.value = %s; s.dispatchEvent(new Event('change', { bubbles: true })); })()"""
           % (sel, json.dumps(value)))

    def rebuilt(voxel: float, said: bool = False) -> bool:
        # The status line's "Rebuilt" can be written over by a layer fetched ahead ("skeleton…",
        # "ready") before the poll sees it, so where only the drawing matters it is not asked.
        status = " && /^Rebuilt|already use/.test(document.getElementById('status').textContent)" if said else ""
        return bool(c.wait_for(f"{rec}.render.voxel2_um === {voxel} && window.sbfsem.renderer.meshes.has({json.dumps(key)})"
                               + status, 240))

    # Drawn with another Detail: its own, and the list says unsaved.
    set_control(c, 'voxel2-um', '0.2')
    js(c, "document.getElementById('apply-all').click()")
    r.check('a render of its own is built', rebuilt(0.2))
    c.settle(2)
    row = shown()
    r.check('and the list says it is unsaved', bool(row) and row['shown'] == 'Unsaved render', row)
    js(c, "window.prompt = () => '  fine   detail '; window.confirm = () => true")
    pick('@save')
    c.settle(2)
    kept = js(c, "JSON.parse(localStorage.getItem('sbfsem:cell-named-renders') || '{}')")
    entries = (kept or {}).get(f'{ctx.source}:{ctx.cell}', []) if isinstance(kept, dict) else []
    if not entries and isinstance(kept, dict) and len(kept) == 1:
        entries = next(iter(kept.values()))
    row = shown()
    r.check('Save this render as… keeps it for the cell under its name, by volume and ID',
            len(entries) == 1 and entries[0]['name'] == 'fine detail' and entries[0]['options']['voxel2_um'] == 0.2
            and list(kept)[0].endswith(f':{ctx.cell}'), kept)
    r.check('and the list names it, under Saved for the cell, with Rename and Delete',
            bool(row) and row['shown'] == 'fine detail' and f'Saved for c{ctx.cell}' in row['groups']
            and '@rename' in row['values'] and '@delete' in row['values'], row)
    # Default, then the named one again, from the list.
    pick('default')
    r.check('Default draws the cell with its default again', rebuilt(0, said=False),
            js(c, f"[{rec}.render.voxel2_um, window.sbfsem.renderer.meshes.has({json.dumps(key)}),"
                  " document.getElementById('status').textContent]"))
    c.settle(2)
    r.check('and the list says Default', (shown() or {}).get('shown') == 'Default', shown())
    pick('named:0')
    r.check('the named render draws it as saved', rebuilt(0.2))
    c.settle(2)
    panel = js(c, "document.getElementById('voxel2-um').value")
    r.check('and the list and the render options say so', (shown() or {}).get('shown') == 'fine detail'
            and float(panel or 0) == 0.2, [shown(), panel])
    # The right-click menu lists the same renders.
    js(c, """(() => { const head = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s)
        .querySelector('.neuron-head'); const b = head.getBoundingClientRect();
        head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
          clientX: b.left + 60, clientY: b.top + 8 })); })()""" % json.dumps(key))
    c.settle(1)
    # The submenu's heading is a div ('Renders ▸'); its entries are buttons.
    items = js(c, """(() => { const p = [...document.querySelectorAll('#ctx-menu .ctx-parent')]
        .find((x) => x.firstChild?.textContent.startsWith('Renders'));
        return p ? [...p.querySelectorAll('.ctx-sub button')].map((b) => b.textContent.trim()) : null; })()""")
    r.check('the right-click menu has a Renders submenu with the same list, the one drawn ticked',
            items == ['Default', '✓ fine detail', 'Save this render as…'], items)
    js(c, """[...document.querySelectorAll('#ctx-menu .ctx-parent')].find((x) => x.firstChild?.textContent.startsWith('Renders'))
        .querySelector('.ctx-sub button').click()""")
    r.check('choosing Default from it draws the default', rebuilt(0))
    c.settle(2)
    pick('named:0')
    rebuilt(0.2)
    c.settle(2)
    # Rename and Delete.
    js(c, "window.prompt = () => 'export'")
    pick('@rename')
    c.settle(1)
    names = js(c, "Object.values(JSON.parse(localStorage.getItem('sbfsem:cell-named-renders') || '{}')).flat().map((e) => e.name)")
    r.check('Rename gives it the new name', names == ['export'] and (shown() or {}).get('shown') == 'export',
            [names, shown()])
    # Kept on the server under the person's sign-in (2.119.0): another computer, a page with
    # nothing stored, has it.
    js(c, "window.sbfsem.serverCopy.settled()", wait=True)
    me = js(c, "fetch('/api/personal').then((r) => r.json()).then((d) => d.me)", wait=True)
    on_server = js(c, """fetch('/api/personal').then((r) => r.json()).then((d) =>
        Object.values(d.items['named-renders'].value).flat().map((e) => [e.name, e.options.voxel2_um]))""", wait=True)
    r.check('the renamed render is kept on the server under the person\'s sign-in',
            bool(me) and on_server == [['export', 0.2]], [me, on_server])
    boot(c, ctx.url)
    key = load(c, ctx.cell, source=ctx.source)
    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(key))
    c.settle(2)
    row = shown()
    r.check('a page that stored nothing (another computer) lists it for the cell',
            bool(row) and f'Saved for c{ctx.cell}' in row['groups'] and 'named:0' in row['values'], row)
    pick('named:0')
    r.check('and draws the cell with it', rebuilt(0.2))
    c.settle(2)
    # Deleted while the server is out of reach: kept deleted here, and at the next start that
    # reaches it, deleted there too rather than brought back (the three-way merge).
    js(c, """(() => { const copy = window.sbfsem.serverCopy;
        window.__fetch = copy.fetch; copy.fetch = () => Promise.reject(new TypeError('Failed to fetch')); })()""")
    js(c, "window.confirm = () => true")
    pick('@delete')
    c.settle(1)
    js(c, "window.sbfsem.serverCopy.settled()", wait=True)
    left = js(c, "localStorage.getItem('sbfsem:cell-named-renders')")
    said = js(c, "document.getElementById('status').textContent")
    r.check('Delete forgets it and leaves the cell drawn as it is', left == '{}'
            and (shown() or {}).get('shown') == 'Unsaved render' and js(c, f'{rec}.render.voxel2_um') == 0.2,
            [left, shown()])
    still = js(c, """fetch('/api/personal').then((r) => r.json()).then((d) =>
        Object.values(d.items['named-renders'].value).flat().map((e) => e.name))""", wait=True)
    r.check('with the server out of reach, it is kept deleted in this browser and the page says so',
            still == ['export'] and 'Kept in this browser only for now' in (said or ''), [still, said])
    boot(c, ctx.url, keep=True)
    js(c, "window.sbfsem.serverCopy.ready().then(() => window.sbfsem.serverCopy.settled())", wait=True)
    gone = js(c, "fetch('/api/personal').then((r) => r.json()).then((d) => d.items['named-renders'].value)", wait=True)
    here = js(c, "localStorage.getItem('sbfsem:cell-named-renders')")
    r.check('the next start that reaches the server deletes it there too, and it does not come back',
            gone == {} and here == '{}', [gone, here])


def remembered(c: Chrome, r: Report, ctx):
    """Remember (2.56.0) kept on the server under the person's sign-in (2.125.0): a cell
    remembered on one page loads with it on a page that stored nothing (another computer), and
    Reset to default forgets it there too."""
    r.start('remembered: a render remembered for a cell follows the sign-in to another computer')
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, RESET_PERSONAL, wait=True)
    key = load(c, ctx.cell, source=ctx.source)
    rec = f'{STATE}.neurons.get({json.dumps(key)})'
    select_only(c, [key])
    set_control(c, 'voxel2-um', '0.2')
    js(c, "document.getElementById('apply-selected').click()")
    built = c.wait_for(f"{rec}.render.voxel2_um === 0.2 && window.sbfsem.renderer.meshes.has({json.dumps(key)})"
                       " && /^Rebuilt|already use/.test(document.getElementById('status').textContent)", 240)
    r.check('a render of its own is built', bool(built))
    c.settle(2)
    js(c, "document.getElementById('rp-remember').click()")
    js(c, "window.sbfsem.serverCopy.settled()", wait=True)
    said = js(c, "document.getElementById('status').textContent")
    on_server = js(c, """fetch('/api/personal').then((r) => r.json()).then((d) =>
        Object.entries(d.items['cell-renders'].value).map(([k, v]) => [k, v.voxel2_um]))""", wait=True)
    r.check('Remember keeps it on the server, by volume and ID, and says where',
            on_server == [[f'{ctx.source}:{ctx.cell}', 0.2]] and 'on any computer you sign in on' in (said or ''),
            [on_server, said])
    # Another computer: a page that stored nothing loads the cell with it.
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell, source=ctx.source)
    rec = f'{STATE}.neurons.get({json.dumps(key)})'
    got = js(c, f'{rec}.render.voxel2_um')
    r.check('a page that stored nothing loads the cell with the remembered render', got == 0.2, got)
    select_only(c, [key])
    js(c, "document.getElementById('rp-reset').click()")
    reset = c.wait_for(f"{rec}.render.voxel2_um !== 0.2 && window.sbfsem.renderer.meshes.has({json.dumps(key)})", 240)
    js(c, "window.sbfsem.serverCopy.settled()", wait=True)
    gone = js(c, "fetch('/api/personal').then((r) => r.json()).then((d) => d.items['cell-renders'].value)", wait=True)
    r.check('Reset to default rebuilds it with its default and forgets it on the server', bool(reset) and gone == {},
            [js(c, f'{rec}.render.voxel2_um'), gone])



def twotabs(c: Chrome, r: Report, ctx):
    """Two tabs of one browser (2.142.0): a named render saved, then deleted, in another tab is in, then
    out of, this page's Render list at once, with nothing done here.  The other tab is a same-origin
    about:blank frame with a sync of its own: it shares the browser's store, and its writes raise the
    storage event here as another tab's do."""
    r.start('twotabs: another tab\'s named render reaches this page\'s Render list at once')
    boot(c, ctx.url)
    js(c, RESET_PERSONAL, wait=True)
    # Drawn first, so nothing else (a build ending) redraws the list while the other tab acts.
    key = load(c, ctx.cell, source=ctx.source)
    rec = f'{STATE}.neurons.get({json.dumps(key)})'
    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(key))
    c.wait_for("!document.getElementById('status').classList.contains('busy')", 30)
    time.sleep(2)
    labels = ("[...(document.querySelector('.neuron-item.expanded .render-select')?.options || [])]"
              ".map((o) => o.textContent)")
    other = js(c, """(async () => {
        const frame = document.createElement('iframe');
        frame.id = 'other-tab'; frame.style.display = 'none';
        document.body.appendChild(frame);
        const w = frame.contentWindow, at = location.origin + '/static/js/';
        const [ps, nr] = await Promise.all([w.eval(`import('${at}personalsync.js')`), w.eval(`import('${at}namedrenders.js')`)]);
        w.__nr = nr;
        w.__copy = new ps.ServerCopy({ storage: w.localStorage, fetch: w.fetch.bind(w) });
        return await w.__copy.start(); })()""", wait=True)
    r.check('the other tab follows the server too', other is True, other)
    before = js(c, labels)
    js(c, """(async () => { const w = document.getElementById('other-tab').contentWindow, n = %s;
        w.__copy.change('named-renders', (store) => w.__nr.saveNamed(store, n.source, n.id, 'from the other tab', n.render));
        await w.__copy.settled(); })()""" % rec, wait=True)
    shown = c.wait_for(f"{labels}.includes('from the other tab')", 10)
    r.check('a render saved in the other tab is in this page\'s Render list at once',
            bool(shown) and 'from the other tab' not in (before or []), [before, js(c, labels)])
    js(c, """(async () => { const w = document.getElementById('other-tab').contentWindow, n = %s;
        w.__copy.change('named-renders', (store) => w.__nr.deleteNamed(store, n.source, n.id, 'from the other tab'));
        await w.__copy.settled(); })()""" % rec, wait=True)
    gone = c.wait_for(f"!{labels}.includes('from the other tab')", 10)
    kept = js(c, "fetch('/api/personal').then((r) => r.json()).then((d) => d.items['named-renders'].value)", wait=True)
    r.check('and deleted there, it leaves the list here and the server', bool(gone) and kept == {}, [js(c, labels), kept])
    js(c, "document.getElementById('other-tab')?.remove()")


def vikingcheck(c: Chrome, r: Report, ctx):
    """Check Viking (2.153.0): the cell list's line under the cells asks Viking, when pressed and
    only then, whether any loaded cell was edited since it was fetched; one request, nothing
    fetched again or built; an edited cell is marked and named, a failure leaves the marks."""
    r.start('vikingcheck: Check Viking asks whether the loaded cells changed, only when pressed')
    boot(c, ctx.url)

    def beyond(urls):
        """What a press asked beyond the freshness batch and the cost chip's estimate (a list redraw's)."""
        return [u for u in urls if not u.endswith('/api/neurons/freshness') and '/render-estimate' not in u]

    r.check('with no cells there is nothing to check', js(c, "document.getElementById('check-viking-wrap').hidden") is True)
    # One wrapper from before the load on: it records every request, answers the freshness batch with
    # `__answer` when one is set, and counts the real batches still out.  The load asks the batch itself
    # once its cells are drawn (app.js checkFreshness), after load() here has returned; an answer of that
    # one arriving after a stubbed answer set the cell back (the oversight session's run of 2.153.0).
    js(c, """window.__asked = []; window.__answer = null; window.__fresh = { started: 0, pending: 0 };
        window.__real = window.fetch;
        window.fetch = (u, o) => { const url = String(u); window.__asked.push(url);
            if (!url.includes('/api/neurons/freshness')) return window.__real(u, o);
            if (window.__answer) return Promise.resolve(window.__answer(o));
            window.__fresh.started += 1; window.__fresh.pending += 1;
            return window.__real(u, o).finally(() => { window.__fresh.pending -= 1; }); }""")
    key = load(c, 943, source='NeitzInferiorMonkey')
    settled = "window.__fresh.started >= %d && window.__fresh.pending === 0"
    r.check("the load asks Viking once itself, after its cells are drawn", c.wait_for(settled % 1, 60),
            js(c, "window.__fresh"))
    look = """(() => { const b = document.getElementById('check-viking');
        return { shown: !document.getElementById('check-viking-wrap').hidden && b.getClientRects().length > 0,
                 inRow: !!document.getElementById('check-viking').closest('.list-actions'),
                 oneRow: [...document.querySelectorAll('.loaded-head .list-actions > button')]
                   .every((x) => Math.abs(x.getBoundingClientRect().top - document.getElementById('select-all')
                     .getBoundingClientRect().top) < 4),
                 line: document.querySelector('.selection-count').innerText,
                 status: document.getElementById('status').textContent,
                 error: document.getElementById('status').classList.contains('error'),
                 stale: document.querySelector('.neuron-item')?.classList.contains('stale'),
                 title: b.dataset.help }; })()"""
    first = js(c, look)
    # The buttons above need 306 px with their gaps since 2.170.0's Enable all / Enable none (Select all / Select none since 2.199.0); the default
    # list (350 px, James's choice of 2026-12-17 over shorter words) holds them on one row.
    r.check('a loaded cell shows Check Viking after its count, not among the buttons above, which keep one row',
            bool(first) and first['shown'] and not first['inRow'] and first['oneRow']
            and first['line'].endswith('· Check Viking'), first)
    # The skeleton is fetched ahead a second after the draw (app.js fetchLayersAhead): not the press's doing, so let it come first.
    c.wait_for("window.__asked.some((u) => u.includes('/skeleton'))", 20)
    # Count what pressing it asks of the server: the freshness batch once, no cell or surface again.
    stub = "window.__asked = []; window.__answer = %s;"
    js(c, stub % 'null')
    js(c, "document.getElementById('check-viking').click()")
    c.wait_for("/edited in Viking since loaded|no answer|Could not ask/.test(document.getElementById('status').textContent)", 30)
    c.wait_for(settled % 2, 30)
    c.settle(2)
    real = js(c, look)
    asked = js(c, "window.__asked")
    r.check('pressed, it asks the freshness batch once and fetches no cell or surface again',
            sum(u.endswith('/api/neurons/freshness') for u in asked) == 1 and not beyond(asked), asked)
    r.check('a cell just loaded is not edited: the status says so with the time, and holds past "ready"',
            bool(real) and real['status'].startswith('Not edited in Viking since loaded (asked Viking at ')
            and not real['error'] and not real['stale'], real)
    r.check('its hover says what it does and when it last asked',
            'nothing fetched again or rebuilt' in real['title'] and 'Last asked at' in real['title'], real['title'])
    # Viking edited the cell since: it is marked and named, and nothing is rebuilt.
    js(c, stub % """(o) => { const body = JSON.parse(o.body);
        return new Response(JSON.stringify({ cells: body.cells.map((x) => ({ source: x.source, id: x.id, freshness: {
            loaded: '2026-12-16T09:00:00Z', live: '2026-12-16T12:05:00Z', stale: true, surface_stale: true,
            children_stale: false, loaded_count: 189, live_count: 191 } })) }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }); }""")
    js(c, "document.getElementById('check-viking').click()")
    c.wait_for("document.getElementById('status').textContent.startsWith('c943 edited')", 30)
    c.settle(2)
    edited = js(c, look)
    r.check('an edit since loading is named on the status line, the row marked and counted',
            bool(edited) and edited['status'] == 'c943 edited in Viking since loaded (asked Viking at '
            + edited['status'].split('asked Viking at ')[-1] and edited['stale']
            and '1 edited in Viking · Check Viking' in edited['line'], edited)
    r.check('and nothing was fetched again or built', not beyond(js(c, "window.__asked") or []),
            js(c, "window.__asked"))
    tip = js(c, f"{row(key, '.refresh')}?.dataset.help") or ''
    r.check("the row's ↻ says what changed", 'was edited in Viking' in tip and '189 annotations loaded, 191 now' in tip, tip)
    # Viking cannot be asked: the status says so in red, and the mark stays.
    js(c, stub % """() => new Response(JSON.stringify({ detail: 'Viking query failed: timed out' }),
        { status: 502, headers: { 'Content-Type': 'application/json' } })""")
    js(c, "document.getElementById('check-viking').click()")
    c.wait_for("document.getElementById('status').textContent.startsWith('Could not ask')", 30)
    down = js(c, look)
    r.check('a failure says so in red and leaves the mark as it was',
            bool(down) and down['error'] and 'Viking query failed: timed out' in down['status'] and down['stale'], down)
    r.check('no real answer came back over the stubbed ones', js(c, "window.__fresh.pending") == 0
            and js(c, "window.__fresh.started") == 2, js(c, "window.__fresh"))
    js(c, "window.fetch = window.__real")


def vikingpoll(c: Chrome, r: Report, ctx):
    """The minute check (2.158.0, the user's choice of 2026-12-16): a visible tab with cells asks
    Viking every minute, quietly, whether any was edited; a hidden tab asks nothing and asks at
    once when shown again; a cell newly edited is marked and named once.  The minute is made 3 s
    here (window.sbfsem.vikingPoll), and the freshness batch is answered by a stub when one is set."""
    r.start('vikingpoll: a visible tab asks Viking every minute, quietly, and names a cell newly edited')
    boot(c, ctx.url)
    js(c, """window.__fresh = []; window.__answer = null; window.__said = []; window.__other = [];
        window.__real = window.fetch;
        window.fetch = (u, o) => { const url = String(u);
            if (!url.includes('/api/neurons/freshness')) { window.__other.push(url); return window.__real(u, o); }
            const entry = { url, timer: url.includes('timer=1'), at: performance.now(), status: 0 };
            window.__fresh.push(entry);
            const reply = window.__answer ? Promise.resolve(window.__answer(o)) : window.__real(u, o);
            return reply.then((res) => { entry.status = res.status; return res; }); };
        new MutationObserver(() => window.__said.push(document.getElementById('status').textContent))
            .observe(document.getElementById('status'), { childList: true, characterData: true, subtree: true });
        Object.assign(window.sbfsem.vikingPoll, { intervalMs: 3000, tickMs: 300 });""")
    timers = "window.__fresh.filter((e) => e.timer).length"
    c.settle(1)
    js(c, "new Promise((ok) => setTimeout(ok, 4000))", wait=True)
    r.check('with no cells loaded it asks nothing', js(c, timers) == 0, js(c, "window.__fresh"))
    load(c, 943, source='NeitzInferiorMonkey')
    # The load's own check first (not on the timer), then the timer's, a minute (3 s) after it ended.
    r.check("the load's own check is not the timer's", c.wait_for(
        "window.__fresh.some((e) => !e.timer && e.status)", 60), js(c, "window.__fresh"))
    js(c, "window.__said = []")
    r.check('a minute after the last check it asks on its own', c.wait_for(f"{timers} >= 1", 15), js(c, "window.__fresh"))
    c.wait_for("window.__fresh.filter((e) => e.timer).every((e) => e.status)", 15)
    timed = js(c, "window.__fresh.filter((e) => e.timer)")
    r.check('the server answers it (200), as the batch Check Viking sends', bool(timed) and timed[0]['status'] == 200
            and timed[0]['url'].endswith('/api/neurons/freshness?timer=1'), timed)
    r.check('quietly: the status line never says "checking Viking for updates…"',
            not any('checking Viking' in t for t in js(c, "window.__said")), js(c, "window.__said"))
    gaps = js(c, """(() => { const t = window.__fresh.map((e) => e.at); return t.slice(1).map((x, i) => x - t[i]); })()""")
    r.check('one at a time, a minute (3 s) apart', all(g >= 2900 for g in gaps), gaps)
    # Nothing new: no list redraw, whose cost chip would ask for its estimate and write "ready"
    # over the status line (hiddensurface's "built when shown" was lost so, once a minute).
    js(c, "window.__other = []; window.__said = []")
    n = js(c, timers)
    c.wait_for(f"{timers} >= {n + 1} && window.__fresh.filter((e) => e.timer).every((e) => e.status)", 15)
    c.settle(3)
    other, said = js(c, "window.__other"), js(c, "window.__said")
    r.check('a minute with nothing new asks nothing else and leaves the status line alone',
            not any('/render-estimate' in u for u in other) and not said, [other, said])
    # Viking edits the cell: the next minute marks it and names it once.
    js(c, """window.__said = []; window.__answer = (o) => { const body = JSON.parse(o.body);
        return new Response(JSON.stringify({ cells: body.cells.map((x) => ({ source: x.source, id: x.id, freshness: {
            loaded: '2026-12-16T09:00:00Z', live: '2026-12-16T12:05:00Z', stale: true, surface_stale: true,
            children_stale: false, loaded_count: 189, live_count: 191 } })) }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }); }""")
    named = "window.__said.some((t) => t.startsWith('c943 was edited in Viking (seen at '))"
    r.check('a cell newly edited is named on the status line', c.wait_for(named, 15), js(c, "window.__said"))
    marked = js(c, """({ stale: document.querySelector('.neuron-item')?.classList.contains('stale'),
        line: document.querySelector('.selection-count').innerText })""")
    r.check('and marked and counted, as after a load', bool(marked) and marked['stale']
            and '1 edited in Viking' in marked['line'], marked)
    before = js(c, timers)
    c.wait_for(f"{timers} >= {before + 2}", 15)
    r.check('a cell already marked is not named again on the next minutes',
            sum(t.startswith('c943 was edited') for t in js(c, "window.__said")) == 1, js(c, "window.__said"))
    # A hidden tab asks nothing; shown again a minute later it asks at once.
    js(c, """Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'))""")
    c.settle(1)
    hidden_from = js(c, timers)
    js(c, "new Promise((ok) => setTimeout(ok, 5000))", wait=True)
    r.check('a hidden tab asks nothing', js(c, timers) == hidden_from, [hidden_from, js(c, timers)])
    shown_at = js(c, """(() => { delete document.visibilityState; const t = performance.now();
        document.dispatchEvent(new Event('visibilitychange')); return t; })()""")
    r.check('shown again after a minute, it asks at once', c.wait_for(f"{timers} > {hidden_from}", 5)
            and js(c, "window.__fresh.filter((e) => e.timer).at(-1).at") - shown_at < 250,
            js(c, f"window.__fresh.filter((e) => e.timer).at(-1).at - {shown_at}"))
    js(c, "Object.assign(window.sbfsem.vikingPoll, { intervalMs: 60000, tickMs: 10000 }); window.fetch = window.__real")


#: The pixels a renderer's chosen rings add to its picture, with only the tubes `keep(tube)` allows
#: drawn (render3d.js `_drawHighlight`; a tube's `userData.side` is 'solid' or 'behind' when it splits
#: at an opaque surface), against the picture with no chosen ring.
RING_SIDE_PIXELS = r"""((r, keep) => {
  const gl = r.webgl.getContext(); const W = gl.drawingBufferWidth; const H = gl.drawingBufferHeight;
  const grab = () => { r.webgl.render(r.scene, r.camera); const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  r.controls.update();
  r.highlightGroup.visible = false; const bare = grab(); r.highlightGroup.visible = true;
  const tubes = r.highlightGroup.children.flatMap((o) => o.children);
  const was = tubes.map((t) => t.visible);
  tubes.forEach((t) => { t.visible = t.visible && keep(t); });
  const shown = grab();
  tubes.forEach((t, i) => { t.visible = was[i]; });
  let pixels = 0;
  for (let k = 0; k < W * H * 4; k += 4) {
    if (Math.abs(shown[k] - bare[k]) + Math.abs(shown[k + 1] - bare[k + 1]) + Math.abs(shown[k + 2] - bare[k + 2]) > 30) pixels += 1;
  }
  return pixels; })"""


def ringsides(c: Chrome, r: Report, ctx):
    """A chosen ring over an opaque surface (2.160.0, the user's ask of 2026-12-16): at opacity 1 the
    part in front of the surface solid with its glow and the part behind it dashed; under 1, or with
    the surface hidden, drawn over everything as before.  On c943's widest ring, from 25 degrees above
    its section, with the surface alone shown (as in the user's recording)."""
    r.start('ringsides: a chosen ring over an opaque surface, solid in front and dashed behind')
    boot(c, ctx.url)
    key = load(c, ctx.cell, source=ctx.source)
    k = json.dumps(key)
    c.key('4')
    c.wait_for(f"window.sbfsem.renderer.discs.has({k})", 60)
    c.settle(2)
    ring = js(c, """(() => { const d = window.sbfsem.renderer.discs.get(%s);
        const n = [...d.userData.rings].sort((a, b) => b.radius_um - a.radius_um)[0];
        return { id: n.id, r: n.radius_um, at: n.xyz_um, z: n.z_section }; })()""" % k)
    c.key('5')
    c.settle(2)
    js(c, """(async () => { const r = window.sbfsem.renderer; const n = %s;
        r.select({ kind: 'annotation', key: %s, locationId: n.id, section: n.z, zUm: n.at[2],
                   point: [...n.at], radiusUm: n.r, px: 0, depth: 0, through: true });
        const e = 25 * Math.PI / 180;
        await r.turnTo([0, -Math.cos(e), Math.sin(e)], [0, 0, 1], { duration: 1 });
        r.flyTo(r.toWorld(n.at, %s), { duration: 10, distance: Math.max(8 * n.r, 4) }); })()"""
       % (json.dumps(ring), k, json.dumps(ctx.source)), wait=True)
    js(c, "new Promise((ok) => setTimeout(ok, 1200))", wait=True)
    state = """(() => { const r = window.sbfsem.renderer; const o = r.highlightGroup.children[0];
        const s = o?.userData.split; return s ? { opaque: s.opaque, lift: s.lift.hlLift.value, liftUm: s.liftUm,
          behind: s.behind.map((m) => m.visible), solid: s.solid.map((m) => m.material.depthTest),
          dashes: s.behind.map((m) => m.material.userData.dashes?.value) } : null; })()"""
    pixels = lambda keep: js(c, f"({RING_SIDE_PIXELS})(window.sbfsem.renderer, {keep})")  # noqa: E731
    behind = "(t) => t.userData.side === 'behind'"
    core = "(t) => t.userData.side === 'solid' && t.renderOrder === 21"

    js(c, f"window.sbfsem.renderer.setStyle({k}, {{ opacity: 1 }})")
    c.settle(2)
    one = js(c, state)
    r.check('at opacity 1 the ring splits: its tubes tested against depth, lifted toward the viewer, '
            'the dashed part shown', bool(one) and one['opaque'] and all(one['solid']) and all(one['behind'])
            and abs(one['lift'] - min(1, max(0.5 * ring['r'], 0))) < 0.05 and all(d >= 4 for d in one['dashes']),
            [one, ring])
    at_one = {'all': pixels("() => true"), 'core': pixels(core), 'behind': pixels(behind)}
    solid_dashes = js(c, """(() => { const r = window.sbfsem.renderer;
        const tubes = r.highlightGroup.children[0].userData.split.behind;
        tubes.forEach((t) => { t.material.userData.dashes.value = 0; }); return true; })()""")
    undashed = pixels(behind)
    js(c, """(() => { const r = window.sbfsem.renderer; const s = r.highlightGroup.children[0].userData.split;
        s.behind.forEach((t, i) => { t.material.userData.dashes.value = %s[i]; }); })()""" % json.dumps(one['dashes']))
    share = at_one['behind'] / undashed if undashed else 0
    r.check('the part behind the surface is drawn, dashed: about 60 % of the same tube undashed',
            solid_dashes and at_one['behind'] > 50 and 0.4 < share < 0.8, [at_one, undashed, round(share, 3)])

    js(c, f"window.sbfsem.renderer.setStyle({k}, {{ opacity: 0.9 }})")
    c.settle(2)
    under = js(c, state)
    at_under = {'all': pixels("() => true"), 'core': pixels(core)}
    r.check('at 0.9 it is drawn over everything, as before: no depth test, no lift, no dashed part',
            bool(under) and not under['opaque'] and not any(under['solid']) and not any(under['behind'])
            and under['lift'] == 0, under)
    r.check('so at 1 the solid ring covers less (only the part in front), and the ring as a whole too',
            0 < at_one['core'] < 0.85 * at_under['core'] and at_one['all'] < at_under['all'], [at_one, at_under])

    js(c, f"window.sbfsem.renderer.setStyle({k}, {{ opacity: 1 }}); window.sbfsem.renderer.setSurface({k}, false)")
    c.settle(2)
    bare = js(c, state)
    r.check('with the surface hidden, nothing to be behind: over everything again', bool(bare) and not bare['opaque']
            and not any(bare['behind']), bare)
    js(c, f"window.sbfsem.renderer.setSurface({k}, true)")
    c.settle(2)
    back = js(c, state)
    r.check('shown again at 1, it splits again', bool(back) and back['opaque'] and all(back['behind']), back)


def hiddensurface(c: Chrome, r: Report, ctx):
    """A surface neither shown nor drawn as a wireframe is not built (the render audit's §2c,
    2.149.0): Apply with key 1 on sets the cell and asks the server nothing; 3 builds it with
    those settings, and so does the wireframe alone; a reload with the surface hidden asks for
    no surface."""
    r.start('hiddensurface: a hidden surface is not built until it or its wireframe shows')
    boot(c, ctx.url)
    key = load(c, ctx.cell, source=ctx.source)
    k = json.dumps(key)
    rec = f'{STATE}.neurons.get({k})'
    asked = "performance.getEntriesByType('resource').filter((e) => /\\/mesh-job(\\?|$)/.test(e.name))"
    count = f"{asked}.length"
    now = """(() => { const R = window.sbfsem.renderer, x = %s;
        return { mesh: R.meshes.has(%s), deferred: !!x.surfaceDeferred, voxel: x.render.voxel2_um,
                 skeleton: R.skeletons.has(%s), surface: x.display.showSurface, wire: x.display.showWireframe,
                 status: document.getElementById('status').textContent }; })()""" % (rec, k, k)

    def press(name: str) -> dict:
        js(c, 'document.activeElement?.blur?.()')
        c.key(name)
        c.settle(2)
        return js(c, now)

    def apply(voxel: str) -> None:
        set_control(c, 'voxel2-um', voxel)
        js(c, "document.getElementById('apply-all').click()")

    # The skeleton is fetched ahead, but on a cold server it can arrive after a frame or two.
    skeleton = f"window.sbfsem.renderer.skeletons.has({k})"
    press('1')
    c.wait_for(skeleton, 30)
    one = js(c, now)
    r.check('1 hides the surface, still drawn from before', one['mesh'] and not one['surface'] and one['skeleton'], one)
    before = js(c, count)
    apply('0.2')
    c.wait_for(f"!!{rec}.surfaceDeferred", 30)
    c.wait_for(skeleton, 30)
    c.settle(2)
    held = js(c, now)
    r.check('Apply with the surface hidden sets the cell and asks the server for no surface',
            held['deferred'] and held['voxel'] == 0.2 and js(c, count) == before, [held, before, js(c, count)])
    r.check('and takes the surface of the old settings away, so it never shows in its place', not held['mesh'], held)
    r.check('the status line says it is built when shown', 'surface hidden, built when' in held['status'], held['status'])
    r.check('the skeleton is still shown', held['skeleton'], held)

    three = press('3')
    built = c.wait_for(f"window.sbfsem.renderer.meshes.has({k}) && !{rec}.surfaceDeferred", 240)
    last = js(c, f"{asked}.map((e) => e.name).filter((n) => /voxel2_um=0\\.2(&|$)/.test(n)).length")
    r.check('3 shows the surface, and it is built then, with the settings Apply set',
            bool(built) and three['surface'] and js(c, count) > before and last >= 1,
            [js(c, now), js(c, count), last])

    # The wireframe alone wants the surface too.
    press('1')
    apply('0.3')
    c.wait_for(f"!!{rec}.surfaceDeferred", 30)
    before = js(c, count)
    js(c, "import('/static/js/state.js').then((S) => S.setDisplay(%s, { showWireframe: true }))" % k, wait=True)
    wired = c.wait_for(f"window.sbfsem.renderer.meshes.has({k}) && !{rec}.surfaceDeferred", 240)
    r.check('the wireframe shown alone builds it too', bool(wired) and js(c, count) > before, [js(c, now), before])
    js(c, "import('/static/js/state.js').then((S) => S.setDisplay(%s, { showWireframe: false }))" % k, wait=True)
    c.settle(2)

    # A reload with the surface hidden: the cell comes back with its skeleton and no surface asked for.
    one = press('1')
    js(c, 'window.sbfsem.persistNow?.()')
    c.settle(2)
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    js(c, "document.getElementById('restore-yes').click()")
    back = c.wait_for(f"!!{rec} && !!{rec}.surfaceDeferred", 120)
    c.settle(3)
    after = js(c, now)
    r.check('restored with the surface hidden, it asks the server for no surface',
            bool(back) and not after['mesh'] and js(c, count) == 0, [after, js(c, count)])
    r.check('and shows what it showed: the skeleton',
            bool(c.wait_for(f"window.sbfsem.renderer.skeletons.has({k})", 60)), js(c, now))
    press('5')
    r.check('5 builds it', bool(c.wait_for(f"window.sbfsem.renderer.meshes.has({k})", 240)) and js(c, count) >= 1,
            [js(c, now), js(c, count)])


def outlinechoice(c: Chrome, r: Report, ctx):
    """The Annotations step's choice (the render audit's §1e, 2.151.0): a cell with traced
    outlines shows them drawn as outlines or as discs, the way its technique draws them marked;
    the other sets the technique as the picker does (Hybrid at the Outline detail a load gives
    the cell, or Voxel remesh), and Apply builds it; a cell of discs alone shows no choice."""
    r.start('outlinechoice: traced outlines drawn as outlines or as discs, from the Annotations step')
    boot(c, ctx.url)
    js(c, "localStorage.removeItem('sbfsem:cell-renders')")
    key = load(c, 1178, source='NeitzInferiorMonkey', mesh=False)
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click())")
    # The panel takes the cell's render (Hybrid, seeded for its annotations) once its load has read them.
    c.wait_for("document.getElementById('rp-technique').value === 'hybrid'", 90)
    c.settle(2)
    now = """(() => { const box = document.getElementById('rp-outlines');
        const pick = (w) => box.querySelector(`[data-outlines="${w}"]`);
        return { shown: !box.hidden && box.getClientRects().length > 0,
                 outlines: pick('outlines').getAttribute('aria-checked'), discs: pick('discs').getAttribute('aria-checked'),
                 tech: document.getElementById('rp-technique').value,
                 pixel: Number(document.querySelector('[data-key="pixel_size_um"] input, #pixel-size')?.value),
                 warn: !document.getElementById('rp-annotations-warn').hidden,
                 note: document.getElementById('rp-annotations').textContent,
                 helpOther: pick('discs').dataset.help || '', status: document.getElementById('status').textContent }; })()"""
    first = js(c, now)
    r.check('c1178 (discs and traced outlines), loaded as Hybrid, shows its outlines drawn as outlines',
            bool(first) and first['shown'] and first['outlines'] == 'true' and first['discs'] == 'false'
            and first['tech'] == 'hybrid' and not first['warn'] and 'traced outlines' in first['note'], first)
    r.check('As discs says on hover which technique it sets and that Apply builds it',
            'Voxel remesh' in first['helpOther'] and 'Apply builds it' in first['helpOther'], first['helpOther'])
    # The status is read with the click: a load still running writes its progress over it.
    said = js(c, """(document.querySelector('#rp-outlines [data-outlines="discs"]').click(),
        document.getElementById('status').textContent)""")
    c.settle(2)
    discs = js(c, now)
    r.check('As discs sets Voxel remesh in the render options, marks itself and says what it does',
            bool(discs) and discs['tech'] == 'voxel2' and discs['discs'] == 'true' and discs['outlines'] == 'false'
            and discs['warn'] and str(said).startswith('Voxel remesh set in the render options'), [discs, said])
    js(c, "document.querySelector('#rp-outlines [data-outlines=\"outlines\"]').click()")
    c.settle(2)
    back = js(c, now)
    r.check('As outlines sets Hybrid at the Outline detail a load gives it (0.25 µm)',
            bool(back) and back['tech'] == 'hybrid' and back['outlines'] == 'true' and not back['warn']
            and abs(back['pixel'] - 0.25) < 1e-9, back)
    rec = f'{STATE}.neurons.get({json.dumps(key)})'
    r.check('nothing is built until Apply: the cell keeps its render', js(c, f"{rec}.render.method") == 'hybrid',
            js(c, f"{rec}.render.method"))
    # A cell of discs alone has nothing to choose.
    js(c, "document.querySelector('#rp-outlines [data-outlines=\"discs\"]').click()")
    k943 = load(c, 943, source='NeitzInferiorMonkey', mesh=False)
    c.settle(2)
    ticked = js(c, f"[...{STATE}.neurons.values()].filter((x) => x.selected || {STATE}.selected === x.key).map((x) => x.id)")
    only = js(c, now)
    r.check('a cell of discs alone (c943, ticked once loaded) shows no choice', bool(only) and not only['shown'],
            [only, ticked, k943])


def showpresets(c: Chrome, r: Report, ctx):
    """Show presets (2.126.0): keys 1 to 5 switch what every cell shows of its surface,
    annotations and skeleton, drawn from the layers fetched ahead once a cell is drawn; one
    Undo step; not while typing or on another tab; the right-click Show submenu."""
    r.start('showpresets: keys 1 to 5, what every cell shows, drawn from layers fetched ahead')
    boot(c, ctx.url)
    key = load(c, ctx.cell, source=ctx.source)
    k = json.dumps(key)
    rec = f'{STATE}.neurons.get({k})'
    layers = """(() => { const R = window.sbfsem.renderer, d = %s.display;
        return { surface: d.showSurface, discs: R.discs.has(%s), skeleton: R.skeletons.has(%s),
                 status: document.getElementById('status').textContent }; })()""" % (rec, k, k)
    asked = "performance.getEntriesByType('resource').filter((e) => /\\/skeleton(\\?|$)/.test(e.name)).length"
    r.check('the skeleton is fetched ahead though it is not shown',
            bool(c.wait_for(f"window.sbfsem.cacheInfo().skeletons >= 1 && !window.sbfsem.renderer.skeletons.has({k})", 30)),
            js(c, 'window.sbfsem.cacheInfo()'))
    before = js(c, asked)

    def press(name: str) -> dict:
        js(c, 'document.activeElement?.blur?.()')
        c.key(name)
        c.settle(2)
        return js(c, layers)

    one = press('1')
    r.check('1 shows the skeleton alone', one['skeleton'] and not one['discs'] and not one['surface']
            and one['status'].startswith('1 · Skeleton, on 1 cell'), one)
    r.check('drawn from what was fetched ahead: no skeleton request', js(c, asked) == before, [before, js(c, asked)])
    three = press('3')
    r.check('3 shows the surface, the annotations and the skeleton',
            three['skeleton'] and three['discs'] and three['surface'], three)
    five = press('5')
    r.check('5 shows the surface alone', not five['skeleton'] and not five['discs'] and five['surface'], five)
    c.settle(2)
    js(c, "document.getElementById('undo-btn').click()")
    c.settle(3)
    back = js(c, layers)
    r.check('one Undo puts the preset before back', back['skeleton'] and back['discs'] and back['surface'], back)
    # Typing a 2 in a box types it.
    js(c, "(() => { const b = document.getElementById('neuron-id'); b.value = ''; b.focus(); })()")
    c.key('2')
    c.settle(1)
    typed = [js(c, "document.getElementById('neuron-id').value"), js(c, layers)]
    r.check('a 2 typed in a box is typed, not a preset', typed[0] == '2' and typed[1]['discs'] and typed[1]['skeleton'],
            typed)
    js(c, "document.getElementById('neuron-id').value = ''")
    # On another tab the keys do nothing.
    js(c, "[...document.querySelectorAll('[role=tab]')].find((t) => /Analyses/.test(t.textContent)).click()")
    c.settle(2)
    off = press('1')
    js(c, "[...document.querySelectorAll('[role=tab]')].find((t) => /3D render/.test(t.textContent)).click()")
    c.settle(2)
    r.check('on another tab a 1 does nothing', off['surface'] and off['discs'], off)
    # The right-click menu's Show submenu, the one shown ticked.
    js(c, """(() => { const head = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s)
        .querySelector('.neuron-head'); const b = head.getBoundingClientRect();
        head.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true,
          clientX: b.left + 60, clientY: b.top + 8 })); })()""" % k)
    c.settle(1)
    items = js(c, """(() => { const p = [...document.querySelectorAll('#ctx-menu .ctx-parent')]
        .find((x) => x.firstChild?.textContent.startsWith('Show, every cell'));
        return p ? [...p.querySelectorAll('.ctx-sub button')].map((b) => b.textContent.trim()) : null; })()""")
    r.check('the right-click menu lists the five, the one shown ticked',
            items == ['Skeleton (1)', 'Skeleton and annotations (2)', '✓ Surface, annotations and skeleton (3)',
                      'Surface and annotations (4)', 'Surface (5)'], items)
    js(c, """[...[...document.querySelectorAll('#ctx-menu .ctx-parent')]
        .find((x) => x.firstChild?.textContent.startsWith('Show, every cell')).querySelectorAll('.ctx-sub button')][1].click()""")
    c.settle(2)
    two = js(c, layers)
    r.check('and choosing one shows it', two['skeleton'] and two['discs'] and not two['surface'], two)


def cellparts(c: Chrome, r: Report, ctx):
    """Color by part (2.129.0, the render audit's §1f): the cell panel's Annotations section
    colors each annotation as the soma, thick or thin, with a legend, a note and where thick
    begins, automatic or set."""
    r.start('cellparts: Color by part, the soma, thick and thin annotations')
    R = 'window.sbfsem.renderer'
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell, source=ctx.source)
    k = json.dumps(key)
    rec = f'{STATE}.neurons.get({k})'
    chev = c.center(f'.neuron-item[data-key="{key}"] .chev')
    c.click(chev[0], chev[1])
    c.wait_for("!!document.querySelector('.cell-panel')", 10)
    section = """[...document.querySelectorAll('.cell-panel .cell-section')]
        .find((x) => x.querySelector('.sec-name').textContent === 'Annotations')"""

    def open_all() -> None:
        js(c, """document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
            .forEach((e) => e.click())""")
        c.settle(1)

    def box(label: str) -> str:
        return """(() => { const s = %s; const l = s && [...s.querySelectorAll('label.check')]
            .find((x) => x.textContent.trim() === %s); return l ? l.querySelector('input') : null; })()""" % (
            section, json.dumps(label))

    def click(label: str) -> None:
        open_all()
        js(c, f'{box(label)}?.click()')

    legend = """(() => { const s = %s; return s ? [...s.querySelectorAll('.parts-legend .parts-item')]
        .map((x) => [x.dataset.part, Number(x.textContent.replace(/[^0-9]/g, ''))]) : null; })()""" % section
    colors = f"""(() => {{ const o = {R}.discs.get({k}); if (!o) return null; const seen = new Set();
        o.traverse((m) => {{ const a = m.geometry?.attributes?.color; if (!a) return;
          for (let i = 0; i < a.count; i += 1) seen.add([a.getX(i), a.getY(i), a.getZ(i)].map((v) => v.toFixed(3)).join()); }});
        return seen.size; }})()"""
    open_all()
    r.check('the Annotations section offers Color by part, off',
            js(c, f'{box("Color by part")}?.checked') is False, js(c, f'{box("Color by part")}?.checked'))
    plain = js(c, colors)
    click('Color by part')
    c.wait_for(f'{rec}.display.discParts === true', 10)
    c.wait_for("""(() => { const s = %s; return s && s.querySelectorAll('.parts-legend .parts-item').length === 3; })()""" % section, 30)
    c.settle(2)
    open_all()
    reply = js(c, f"window.sbfsem.api.parts({json.dumps(ctx.source)}, {ctx.cell})", wait=True)
    rows = js(c, legend) or []
    counts = (reply or {}).get('counts', {})
    r.check('a legend lists the soma, thick and thin with the counts the server gives',
            [p for p, _ in rows] == ['soma', 'thick', 'thin'] and dict(rows) == counts and sum(counts.values()) > 0,
            [rows, counts])
    parts_drawn = sum(1 for v in counts.values() if v)
    r.check('and the rings are drawn in one color per part shown', js(c, colors) == parts_drawn,
            [plain, js(c, colors), parts_drawn])
    note = js(c, """(() => { const s = %s; return s?.querySelector('.parts-note')?.textContent ?? null; })()""" % section) or ''
    soma_said = note.startswith('Soma:') if (reply or {}).get('soma_radius_um') else note.startswith('No soma')
    r.check('the note says what the soma is and where thick begins, automatic',
            soma_said and '(automatic)' in note, note)
    r.check("the color controls are not offered while the parts color it",
            js(c, f'{box("Hue turned from the surface")}') is None)
    # Where thick begins, set by hand: lower, so more of it is thick.
    click('Thick from: automatic')
    c.wait_for(f'{rec}.display.partsThickUm !== null', 10)
    c.settle(2)
    open_all()
    start = js(c, f'{rec}.display.partsThickUm')
    r.check('untick automatic: a Thick from slider at the cell\'s own value',
            reply and start == reply['auto_thick_um'], [start, (reply or {}).get('auto_thick_um')])
    lower = round(max(0.05, (start or 1) / 2), 2)
    # A large cell's rings redraw for a while, and the panel is built again after them.
    c.wait_for("""(() => { document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
        .forEach((e) => e.click()); const s = %s; return !!(s && [...s.querySelectorAll('.slider-field')]
        .find((x) => x.querySelector('.slider-label')?.textContent.startsWith('Thick from'))); })()""" % section, 30)
    js(c, """(() => { const s = %s; const f = [...s.querySelectorAll('.slider-field')]
        .find((x) => x.querySelector('.slider-label')?.textContent.startsWith('Thick from'));
        const b = f.querySelector('.numbox'); b.value = %s; b.dispatchEvent(new Event('change', { bubbles: true })); })()"""
       % (section, json.dumps(str(lower))))
    c.wait_for(f'{rec}.display.partsThickUm === {lower}', 10)
    c.settle(3)
    open_all()
    c.wait_for("""(() => { const s = %s; return s && s.querySelectorAll('.parts-legend .parts-item').length === 3; })()""" % section, 20)
    after = dict(js(c, legend) or [])
    note = js(c, """(() => { const s = %s; return s?.querySelector('.parts-note')?.textContent ?? null; })()""" % section) or ''
    r.check('a lower threshold makes more of the cell thick, and the note says it is set',
            after.get('thick', 0) > counts.get('thick', 0) and after.get('soma') == counts.get('soma')
            and sum(after.values()) == sum(counts.values()) and "the cell's automatic is" in note,
            [counts, after, note])
    # Off again: the annotations' own color, and the color controls back.
    click('Color by part')
    c.wait_for(f'{rec}.display.discParts === false', 10)
    c.settle(2)
    open_all()
    r.check('off again: the rings in one color, the color controls back',
            js(c, colors) in (0, 1, None) and js(c, f'{box("Hue turned from the surface")}') is not None,
            [js(c, colors)])


# -- locate ------------------------------------------------------------------------

#: The selection, and whether its yellow ring is drawn: `{ id, kind, drawn }`, or null.
SELECTED = """(() => { const r = window.sbfsem.renderer; const s = r.selection; if (!s) return null;
    const own = r.highlightGroup.children.find((o) => o.userData.slot === 'primary' && !o.userData.extra);
    return { id: s.locationId, kind: s.kind, drawn: !!own && own.children.length > 0,
             color: own?.children[0]?.material.color.getStyle() ?? null, yellow: r.markerColor('primary') }; })()"""


def typed(c: Chrome, location_id: int, seconds: float = 30) -> bool:
    """A Location ID typed into the readout (right-click its field), Enter: whether it is then selected."""
    js(c, """document.getElementById('pick-location').dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); true""")
    js(c, """(() => { const i = document.getElementById('pick-input'); i.value = '%d';
        i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return true; })()"""
       % location_id)
    return c.wait_for('window.sbfsem.renderer.selection && window.sbfsem.renderer.selection.locationId === %d'
                      % location_id, seconds)


# -- annodepth ---------------------------------------------------------------------

#: The pixels the annotations of `key` add to a renderer's picture: drawn with them and
#: without (each cell's surface hidden for it), compared; and whether the layer has the least
#: height on the screen (render3d.js `ringLift`).
RING_PIXELS = r"""((r, key) => {
  const o = r.discs.get(key); if (!o) return null;
  const solids = [...r.meshes.values()].filter((m) => m.visible);
  for (const m of solids) m.visible = false;
  r.controls.update(); r._syncPlanes();
  const gl = r.webgl.getContext(); const W = gl.drawingBufferWidth; const H = gl.drawingBufferHeight;
  const grab = () => { r.webgl.render(r.scene, r.camera); const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
  const shown = grab(); o.visible = false; const bare = grab(); o.visible = true;
  for (const m of solids) m.visible = true;
  let pixels = 0; const rows = new Set();
  for (let i = 0; i < W * H; i += 1) {
    const k = i * 4;
    if (Math.abs(shown[k] - bare[k]) + Math.abs(shown[k + 1] - bare[k + 1]) + Math.abs(shown[k + 2] - bare[k + 2]) > 30) {
      pixels += 1; rows.add(Math.floor(i / W));
    }
  }
  return { pixels, rows: rows.size, lifted: !!o.userData.lift, indices: o.geometry.index.count,
           single: o.material.forceSinglePass, lines: !!o.isLineSegments,
           umpp: +((r.camera.top - r.camera.bottom) / r.camera.zoom / r.container.clientHeight).toFixed(4) };
})"""

#: The Annotations section's Depth buttons: [label, disabled].
DEPTH_BUTTONS = """[...document.querySelectorAll('.cell-panel .editor-row button')]
  .filter((b) => /^(one pixel|flat|one section)/.test(b.textContent)).map((b) => [b.textContent, b.disabled])"""


def _shoot(c: Chrome, folder: Path, name: str) -> None:
    """The 3D view's canvas as it is, into `folder`."""
    folder.mkdir(parents=True, exist_ok=True)
    box = js(c, """(() => { const b = window.sbfsem.renderer.webgl.domElement.getBoundingClientRect();
        return { x: b.left, y: b.top, width: b.width, height: b.height, scale: 1 }; })()""")
    (folder / name).write_bytes(c.shot(clip=box))


def _depth_button(c: Chrome, label: str) -> None:
    _click_js(c, """[...document.querySelectorAll('.cell-panel .editor-row button')]
        .find((b) => b.textContent.startsWith(%s))""" % json.dumps(label))


def annodepth(c: Chrome, r: Report, ctx):
    """Annotations seen edge-on in Orthographic view stay in view by default, a pixel tall (2026-10-27)."""
    for scheme in ('dark', 'light'):
        r.start(f'annodepth ({scheme} page): annotations edge-on in Orthographic view, by default')
        boot(c, ctx.url)
        c.scheme(scheme)
        _dismiss_offer(c)
        key = load(c, ctx.cell)
        k = json.dumps(key)
        js(c, "document.querySelector(%s).click(); true" % json.dumps(f'.neuron-item[data-key="{key}"] .chev'))
        c.wait_for("!!document.querySelector('.cell-panel')", 10)
        js(c, """(() => { document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
            .forEach((e) => e.click());
          const box = [...document.querySelectorAll('.cell-panel label.check')]
            .find((l) => l.textContent.trim() === 'Show annotations')?.querySelector('input');
          if (box && !box.checked) box.click(); return true; })()""")
        c.wait_for(f'window.sbfsem.renderer.discs.has({k})', 60)
        c.wait_for("!!document.querySelector('.cell-panel .editor-row button')", 10)
        js(c, """(() => { const o = document.getElementById('ortho'); if (!o.checked) o.click();
            document.querySelector('[data-viewpoint="xz1"]').click(); return true; })()""")
        c.settle(2)
        at = f'window.sbfsem.renderer, {k}'
        least = js(c, f'{RING_PIXELS}({at})')
        buttons = js(c, DEPTH_BUTTONS)
        summary = js(c, """[...document.querySelectorAll('.cell-panel .cell-section')]
            .find((s) => s.querySelector('.sec-name')?.textContent === 'Annotations')
            ?.querySelector('.sec-summary')?.textContent""")
        r.check('the Display default: the annotations edge-on (Orthographic, XZ1) are drawn, from the least height',
                least and least['lifted'] and least['pixels'] > 0, least)
        r.check('"one pixel" is the Depth set (its button is greyed), "flat" and "one section" are offered, '
                'and the summary names no depth',
                buttons[:2] == [['one pixel', True], ['flat', False]] and len(buttons) == 3 and not buttons[2][1]
                and summary and 'flat' not in summary and 'deep' not in summary, {'buttons': buttons, 'summary': summary})
        if ctx.shots and least:
            # Yellow rings on the blue surface, close in: one hairline a section.
            js(c, """(() => { const pick = [...document.querySelectorAll('.cell-panel .cell-section')]
                .find((s) => s.querySelector('.sec-name')?.textContent === 'Annotations')
                ?.querySelector('input[type=color]');
              pick.value = '#ffd400'; pick.dispatchEvent(new Event('input', { bubbles: true })); return true; })()""")
            js(c, "window.sbfsem.renderer.setOrthoUmPerPixel(0.012)")
            c.settle(2)
            _shoot(c, Path(ctx.shots), f'annodepth-{scheme}-xz1-default.png')

        _depth_button(c, 'flat')
        c.wait_for(f'!window.sbfsem.renderer.discs.get({k})?.userData.lift', 20)
        c.settle(1)
        flat = js(c, f'{RING_PIXELS}({at})')
        flagged = js(c, f'{STATE}.neurons.get({k}).display.discFlat')
        r.check('"flat" draws the ribbon with no height: edge-on it adds no pixel, and the display says flat',
                flat and not flat['lifted'] and flat['pixels'] == 0 and flagged is True, {'flat': flat, 'discFlat': flagged})
        if ctx.shots:
            _shoot(c, Path(ctx.shots), f'annodepth-{scheme}-xz1-flat.png')
        _depth_button(c, 'one pixel')
        c.wait_for(f'!!window.sbfsem.renderer.discs.get({k})?.userData.lift', 20)
        c.settle(1)
        back = js(c, f'{RING_PIXELS}({at})')
        r.check('"one pixel" puts the least height back', back and back['lifted'] and back['pixels'] > 0, back)

        # A Depth set by hand costs what the default does (2026-10-27): the same triangles,
        # taller edge-on.  Close in, so that a section is several pixels tall.
        js(c, "window.sbfsem.renderer.setOrthoUmPerPixel(0.01)")
        c.settle(1)
        close = js(c, f'{RING_PIXELS}({at})')
        section = js(c, '''[...document.querySelectorAll('.cell-panel .editor-row button')]
            .find((b) => b.textContent.startsWith('one section'))?.textContent''')
        nm = int(''.join(ch for ch in (section or '') if ch.isdigit()) or 0)
        _depth_button(c, 'one section')
        c.wait_for(f'Math.abs({STATE}.neurons.get({k}).display.discDepth - {nm / 1000}) < 1e-9', 20)
        c.wait_for(f'!!window.sbfsem.renderer.discs.get({k})?.userData.lift', 20)
        c.settle(1)
        sect = js(c, f'{RING_PIXELS}({at})')
        buttons = js(c, DEPTH_BUTTONS)
        # The same passes as the default too: one with Through the surface on, three.js's own
        # with it off (the default since 2.87.0), where the rings are depth tested and opaque.
        r.check(f'"{section}": the default\'s triangles in its passes, taller edge-on than one pixel, '
                'and its button greyed',
                bool(nm) and sect and sect['lifted'] and sect['indices'] == close['indices']
                and sect['single'] == close['single']
                and sect['pixels'] > close['pixels'] and [section, True] in buttons,
                {'one pixel': close, 'one section': sect, 'buttons': buttons})
        if ctx.shots:
            _shoot(c, Path(ctx.shots), f'annodepth-{scheme}-xz1-section.png')
        js(c, '''(() => { const box = document.querySelector('.cell-panel input[aria-label="Depth value"]');
            box.value = '200'; box.dispatchEvent(new Event('change', { bubbles: true })); return true; })()''')
        c.wait_for(f'Math.abs({STATE}.neurons.get({k}).display.discDepth - 0.2) < 1e-9', 20)
        c.wait_for(f'!!window.sbfsem.renderer.discs.get({k})?.userData.lift', 20)
        c.settle(1)
        typed = js(c, f'{RING_PIXELS}({at})')
        summary = js(c, """[...document.querySelectorAll('.cell-panel .cell-section')]
            .find((s) => s.querySelector('.sec-name')?.textContent === 'Annotations')
            ?.querySelector('.sec-summary')?.textContent""")
        r.check('a typed Depth of 200 nm: the default\'s triangles in its passes, taller edge-on again, '
                'and the summary says 200 nm deep',
                typed and typed['lifted'] and typed['indices'] == close['indices'] and typed['single'] == close['single']
                and typed['pixels'] > sect['pixels'] and '200 nm deep' in (summary or ''),
                {'typed': typed, 'summary': summary})
        if ctx.shots:
            _shoot(c, Path(ctx.shots), f'annodepth-{scheme}-xz1-200nm.png')
        _depth_button(c, 'one pixel')
        c.wait_for(f'{STATE}.neurons.get({k}).display.discDepth === 0', 20)

        if scheme != 'dark':
            continue
        # Render compare's panes draw the annotations with their own renderers.
        # Render compare's panes draw the annotations with their own renderers, once Compare names the cell.
        _compare_tab(c, 2)
        js(c, f"(() => {{ const v = {COMPARE}; v.setLayerAnnotations(v.panes[0].layers[0], true); return true; }})()")
        _click_js(c, "document.getElementById('compare-build')")
        ring_key = js(c, f"'A' + {COMPARE}.panes[0].layers[0].id")
        drawn = c.wait_for(f"{COMPARE}.panes[0].renderer.discs.has('{ring_key}')", 120)
        pane = None
        if drawn:
            js(c, f"""(() => {{ const p = {COMPARE}.panes[0].renderer; p.setOrthographic(true);
                p.setViewpoint('xz1'); return true; }})()""")
            c.settle(2)
            pane = js(c, f"{RING_PIXELS}({COMPARE}.panes[0].renderer, '{ring_key}')")
        # Since 2.63.0 a pane draws them as thin lines (compare.js `lines: true`): one pixel at
        # any zoom and from any side, with no ribbon to lift to a least height.
        r.check('a Render compare pane\'s annotations edge-on are drawn, as lines one pixel wide',
                bool(pane and pane['lines'] and pane['pixels'] > 0), pane)


def locate(c: Chrome, r: Report, ctx):
    r.start('locate: /open?location= and a typed Location ID select the annotation')
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    ids = js(c, """(async () => { const nodes = await fetch('/api/neurons/' + %s + '/nodes?cell_only=true')
        .then((x) => x.json());
      const ringed = nodes.filter((n) => n.radius_um > 0.1).sort((a, b) => a.z_section - b.z_section);
      return [ringed[Math.floor(ringed.length / 3)].id, ringed[Math.floor(2 * ringed.length / 3)].id]; })()"""
                % json.dumps(key), wait=True)
    # As Viking's context menu opens it: a fresh page on the link.
    boot(c, ctx.url, f'/open?volume={ctx.source}&cells={ctx.cell}&location={ids[0]}')
    got = c.wait_for('window.sbfsem.renderer && window.sbfsem.renderer.selection '
                     '&& window.sbfsem.renderer.selection.locationId === %d' % ids[0], 120)
    sel = js(c, SELECTED)
    r.check('the link\'s annotation is selected and drawn yellow',
            got and sel and sel['kind'] == 'annotation' and sel['drawn'] and sel['color'] == sel['yellow'], sel)
    c.wait_for(f"window.sbfsem.renderer.meshes.has({json.dumps(key)})", 120)
    time.sleep(3)
    sel = js(c, SELECTED)
    r.check('and still is once the cell has finished drawing', bool(sel) and sel['id'] == ids[0] and sel['drawn'], sel)
    field = js(c, "document.getElementById('pick-location').textContent")
    r.check('the readout names it, with its volume', f'Location ID {ids[0]} (' in field, field)

    # Typed into the readout's Location ID, Enter.
    got = typed(c, ids[1])
    sel = js(c, SELECTED)
    r.check('a typed Location ID selects that annotation, drawn yellow',
            got and sel['drawn'] and sel['color'] == sel['yellow'], sel)
    status = js(c, "document.getElementById('status').textContent")
    r.check('the status line says what is selected', status.startswith(f'Selected: Annotation {ids[1]} '), status)

    # The cell's annotations hidden: a ring at the annotation's radius, still.  (They are shown
    # on a first load since 2.103.0, so the cell panel's switch is ticked off for this.)
    hidden = hide_annotations(c, key)
    got = typed(c, ids[0])
    sel = js(c, SELECTED)
    r.check('with the cell\'s annotations hidden it is drawn all the same',
            hidden and got and js(c, f'!window.sbfsem.renderer.discs.has({json.dumps(key)})') and sel['drawn'],
            {'hidden': hidden, **(sel or {})})



# -- find --------------------------------------------------------------------------

#: Find's state: the box, where the focus is, which of the table and "No matches" shows, the rows,
#: and the boxes of the ✕, the Label menu beside it and the cell list they sit in.
FIND = """(() => {
  const box = (e) => { const b = e.getBoundingClientRect();
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, height: b.height }; };
  return {
    box: document.getElementById('search-label').value, focus: document.activeElement?.id || '',
    found: !document.getElementById('search-found').hidden, none: !document.getElementById('search-none').hidden,
    rows: document.getElementById('search-results-body').children.length,
    clear: box(document.getElementById('search-clear')), menu: box(document.getElementById('search-label-filter')),
    side: box(document.querySelector('aside.sidebar')),
  }; })()"""

#: Holds back the next answer to a Find search until `window.__releaseSearch()`, and counts the searches asked.
FIND_HOLD = """(() => {
  const api = window.sbfsem.api;
  if (!api.__search) {
    api.__search = api.search;
    api.search = (...args) => {
      window.__searches = (window.__searches || 0) + 1;
      const answer = api.__search(...args);
      if (!window.__holdSearch) return answer;
      window.__holdSearch = false;
      return new Promise((resolve) => { window.__releaseSearch = () => resolve(answer); });
    };
  }
  window.__holdSearch = true;
  return true; })()"""


def find(c: Chrome, r: Report, ctx):
    """Find's results close (2026-12-11, the user's request): the ✕ above the table, an emptied box and
    Esc in it each put Find back as it was before a search, and a search answered after that is dropped."""
    r.start('find: the results close from the ✕, an emptied box and Esc')
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, """(() => { const v = document.getElementById('volume'); v.value = 'NeitzTemporalMonkey';
        v.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(3)
    BOX = "document.getElementById('search-label')"
    # 2.106.0: Find and Files are under the Load row's ▸, open at Spacious only: it opens them.
    folded = js(c, "!document.querySelector('.load-panel').classList.contains('open')")
    real_click(c, "document.getElementById('load-more')")
    c.settle(1)
    r.check('Find is under the Load row\'s ▸ (folded at Regular), and ▸ opens it',
            folded is True and js(c, f"{BOX}.getClientRects().length > 0") is True
            and js(c, "document.getElementById('load-more').getAttribute('aria-expanded')") == 'true')

    def search(term: str, want: str = 'found') -> dict:
        type_into(c, BOX, term, gap=0.02)
        press_key(c, BOX, 'Enter')
        c.wait_for(f"!document.getElementById('search-{want}').hidden", 30)
        return js(c, FIND)

    # The term 2.52.0 was measured on: 583 structures under 34 labels in Temporal Monkey.
    m = search('ON BP')
    r.check('a search shows its table, with the ✕ beside the Label menu', m['found'] and m['rows'] > 100, m)
    for scheme in ('light', 'dark'):
        c.emulate('mac', 1440, 900, scheme=scheme)
        js(c, "localStorage.removeItem('sbfsem:sidebar-width'); window.dispatchEvent(new Event('resize'))")
        c.settle(3)
        m = js(c, FIND)
        r.check(f'{scheme}: the ✕ is as tall as the Label menu, on its line and inside the cell list',
                abs(m['clear']['height'] - m['menu']['height']) < 1 and abs(m['clear']['top'] - m['menu']['top']) < 1
                and m['clear']['left'] > m['menu']['right'] and m['clear']['right'] <= m['side']['right'], m)
    c.emulate('mac', 1440, 900, scheme='dark')
    c.settle(2)

    js(c, "document.getElementById('search-clear').click()")
    c.settle(2)
    m = js(c, FIND)
    r.check('the ✕ closes the table and empties the box, and the box has the focus',
            not m['found'] and not m['none'] and m['rows'] == 0 and m['box'] == '' and m['focus'] == 'search-label', m)

    search('ON BP')
    js(c, "(() => { const b = %s; b.focus(); b.setSelectionRange(b.value.length, b.value.length); })()" % BOX)
    c.key('Backspace')
    m = js(c, FIND)
    r.check('deleting part of the term keeps the table', m['box'] == 'ON B' and m['found'] and m['rows'] > 100, m)
    js(c, "%s.select()" % BOX)
    c.key('Backspace')
    m = js(c, FIND)
    r.check('emptying the box closes it', m['box'] == '' and not m['found'] and m['rows'] == 0, m)

    search('ON BP')
    press_key(c, BOX, 'Escape')
    m = js(c, FIND)
    r.check('Esc in the box closes it and empties the box', m['box'] == '' and not m['found'] and m['rows'] == 0, m)

    m = search('zzqqxx', want='none')
    r.check('a term that matches nothing says "No matches"', m['none'] and not m['found'], m)
    press_key(c, BOX, 'Escape')
    m = js(c, FIND)
    r.check('and Esc takes that away too', m['box'] == '' and not m['none'], m)

    # A search still out when the results are closed: its answer, arriving later, is not shown.
    js(c, FIND_HOLD)
    type_into(c, BOX, 'ON BP', gap=0.02)
    press_key(c, BOX, 'Enter')
    c.wait_for('typeof window.__releaseSearch === "function"', 10)
    js(c, "document.getElementById('search-clear').click()")
    js(c, "window.__releaseSearch()")
    time.sleep(1.5)
    m = js(c, FIND)
    r.check('a search answered after the ✕ is not shown', not m['found'] and not m['none'] and m['rows'] == 0, m)

    # Two searches out at once: the earlier one, answered last, does not replace the later one's rows.
    js(c, "window.__releaseSearch = undefined")
    js(c, FIND_HOLD)
    type_into(c, BOX, 'ON BP', gap=0.02)
    press_key(c, BOX, 'Enter')
    c.wait_for('typeof window.__releaseSearch === "function"', 10)
    m = search('OFF')
    later = js(c, "document.getElementById('search-count').textContent")
    js(c, "window.__releaseSearch()")
    time.sleep(1.5)
    m = js(c, FIND)
    now = js(c, "document.getElementById('search-count').textContent")
    r.check('an earlier search answered after a later one leaves the later one\'s rows',
            m['found'] and now == later and m['box'] == 'OFF', {'later': later, 'now': now, **m})

    # 2.118.0: Find with nothing typed lists every label in the volume, kept on the server; a row finds
    # that label exactly; Esc and ✕ close the list.
    js(c, "window.__holdSearch = false; window.__releaseSearch = undefined")
    js(c, "document.getElementById('search-clear').click()")
    c.settle(1)
    press_key(c, BOX, 'Enter')
    c.wait_for("!document.getElementById('label-found').hidden", 60)
    labels = js(c, """(() => { const rows = [...document.querySelectorAll('#label-results-body tr')];
        return { rows: rows.length, count: document.getElementById('label-count').textContent,
          first: rows[0]?.querySelector('td.label')?.firstChild?.textContent ?? '',
          nums: rows.slice(0, 20).map((tr) => [...tr.querySelectorAll('td.num')].map((td) => +td.textContent.replace(/,/g, ''))),
          read: document.getElementById('label-read').textContent, found: !document.getElementById('search-found').hidden }; })()""")
    r.check('Find with nothing typed lists the volume\'s labels, each with its structures and cells, and says how '
            'it was read', labels['rows'] > 100 and labels['count'].startswith(f"{labels['rows']:,} labels")
            and all(len(n) == 2 and n[0] >= n[1] >= 0 for n in labels['nums']) and 'Viking' in labels['read']
            and not labels['found'], labels)
    js(c, "document.querySelector('#label-results th[data-key=\"structures\"]').click()")
    js(c, "document.querySelector('#label-results th[data-key=\"structures\"]').click()")
    most = js(c, """[...document.querySelectorAll('#label-results-body tr')].slice(0, 5)
        .map((tr) => +tr.querySelector('td.num').textContent.replace(/,/g, ''))""")
    r.check('a heading sorts the list, clicked again most first', most == sorted(most, reverse=True), most)
    pick = js(c, """(() => { const tr = [...document.querySelectorAll('#label-results-body tr')]
        .find((t) => t.querySelector('td.label').firstChild.textContent === 'ON BP');
        if (!tr) return null; tr.click(); return +tr.querySelector('td.num').textContent.replace(/,/g, ''); })()""")
    c.wait_for("!document.getElementById('search-found').hidden", 30)
    m = js(c, FIND)
    exact = js(c, """[...document.querySelectorAll('#search-results-body tr')]
        .every((tr) => tr.querySelector('td.label').textContent === 'ON BP')""")
    r.check('a label clicked finds the structures labeled exactly that, and the list closes',
            pick is not None and m['box'] == 'ON BP' and m['found'] and m['rows'] == pick and exact
            and js(c, "document.getElementById('label-found').hidden") is True, {'structures': pick, 'exact': exact, **m})
    press_key(c, BOX, 'Escape')
    js(c, "document.getElementById('search-label').focus()")
    press_key(c, BOX, 'Enter')
    c.wait_for("!document.getElementById('label-found').hidden", 30)
    again = js(c, "document.getElementById('label-read').textContent")
    r.check('asked again, the list comes from the server\'s copy, brought up to date', 'brought up to date' in again, again)
    press_key(c, BOX, 'Escape')
    r.check('Esc in the box closes the list', js(c, "document.getElementById('label-found').hidden") is True)

    # A webKnossos volume gives no labels: the box is off and says why (only where this server lists one).
    if js(c, "[...document.getElementById('volume').options].some((o) => o.value === 'WkPrimateRetina')"):
        js(c, """(() => { const v = document.getElementById('volume'); v.value = 'WkPrimateRetina';
            v.dispatchEvent(new Event('change', { bubbles: true })); })()""")
        c.settle(3)
        off = js(c, """(() => { const b = document.getElementById('search-label');
            return { disabled: b.disabled, value: b.value, placeholder: b.placeholder,
              button: document.querySelector('#search-form button[type="submit"]').disabled }; })()""")
        r.check('on a webKnossos volume Find is off, empty, and its box says the source has no labels',
                off['disabled'] and off['button'] and off['value'] == '' and 'has no labels' in off['placeholder'], off)
        # The readout names webKnossos's place and has no Location ID there (2.121.0).
        fields = """(() => ({ position: document.getElementById('pick-viking').textContent,
            location: document.getElementById('pick-location').hidden,
            sep: document.getElementById('pick-location-sep').hidden,
            status: document.getElementById('status').textContent }))()"""
        empty = js(c, fields)
        r.check('on a webKnossos volume the readout\'s position is named for webKnossos, with no Location ID',
                empty['position'].startswith('webKnossos') and empty['location'] and empty['sep'], empty)
        js(c, """(() => { document.getElementById('pick-viking').dispatchEvent(
            new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
            const input = document.getElementById('pick-input'); input.value = '30388, 19040, 1743';
            input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()""")
        c.wait_for("document.getElementById('pick-viking').textContent === 'webKnossos 30388, 19040, 1743'", 30)
        typed = js(c, fields)
        r.check('a webKnossos position typed as X, Y, Z takes the view there and reads back as webKnossos writes it',
                typed['position'] == 'webKnossos 30388, 19040, 1743' and typed['location']
                and typed['status'] == 'View moved to webKnossos 30388, 19040, 1743', typed)
        js(c, "document.getElementById('pick-viking').click()")
        copied = js(c, fields)['status']
        r.check('a click copies X, Y, Z for webKnossos\'s Position box, with no downsample',
                copied.startswith('Copied “30388, 19040, 1743” — in webKnossos, paste it into the Position box'), copied)


# -- narrow ------------------------------------------------------------------------

#: The render view's overlay: how far the page scrolls sideways, the boxes in it, and the groups the
#: readout's two long fields are written in (app.js writeGroups).
OVERLAY = """(() => {
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect();
    return { left: b.left, right: b.right, top: b.top, height: b.height, sw: e.scrollWidth, cw: e.clientWidth }; };
  const groups = (id) => [...document.getElementById(id).querySelectorAll('.pick-group')].map(box);
  const table = document.getElementById('marker-table');
  const move = document.getElementById('move-panel');
  return {
    page: document.scrollingElement.scrollWidth - window.innerWidth,
    overlay: box(document.querySelector('#view-render .viewport-overlay')),
    readouts: box(document.querySelector('#view-render .readouts')),
    table: table.hidden ? null : box(table), move: move.hidden ? null : box(move),
    folded: getComputedStyle(document.getElementById('nav-hint')).position === 'absolute',
    hint: box(document.getElementById('nav-hint')),
    text: groups('pick-text'), location: groups('pick-location'),
    past: [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1
      && !e.closest('.marker-table')).slice(0, 6).map((e) => `${e.tagName.toLowerCase()}#${e.id}.${e.className}`),
  }; })()"""


def narrow(c: Chrome, r: Report, ctx):
    r.start('narrow: an annotation selected on a narrow window leaves the page without a sideways scroll')
    boot(c, ctx.url)
    _dismiss_offer(c)
    set_control(c, 'pathway', 'original')
    load(c, 1178, source='NeitzInferiorMonkey', mesh=False)
    # The soma's annotation: 1328721, a thin one the curve fit pulled toward it, was used until it was
    # deleted in Viking (gone by 2026-12-12).
    # The hint starts folded below Spacious (2.90.0); opened, it sits beside the wide readout.  The marker
    # table is kept open, as a person who opened it would: below Regular it starts folded.
    js(c, "document.getElementById('nav-hint').classList.contains('open') || document.getElementById('hint-toggle').click()")
    js(c, "localStorage.setItem('sbfsem:drawer:marker-table', '1')")
    chosen = typed(c, 1557441, 60)
    c.wait_for("!document.getElementById('marker-table').hidden && "
               "document.getElementById('pick-location').querySelectorAll('.pick-group').length === 2", 30)
    c.settle(3)
    wide = js(c, OVERLAY)
    one_line = all(len(g) == 2 and abs(g[0]['top'] - g[1]['top']) < 1 for g in (wide['text'], wide['location']))
    r.check('at 1440 px the readout is the wide one: the hint beside it, each field on one line, the table whole',
            chosen and wide['page'] <= 0 and not wide['folded'] and wide['hint']['left'] > wide['readouts']['right']
            and one_line and wide['table'] and wide['table']['sw'] <= wide['table']['cw'], wide)
    # 2.23.0 and before: 106 px at 480 (124 at 768), the readout column held open by the marker table's
    # whole width and the readout's unbreakable fields.  Measured with the hint folded, its "?" beside the
    # readout: since 2.159.0 the open hint leaves no "?" there, and the readout has the "?"'s width more.
    js(c, "document.getElementById('nav-hint').classList.contains('open') && document.getElementById('hint-close').click()")
    for scheme in ('light', 'dark'):
        for width in (480, 768):
            c.emulate('mac', width, 900, scheme=scheme)
            c.settle(3)
            m = js(c, OVERLAY)
            fits = (m['page'] <= 0 and m['folded'] and m['table'] is not None
                    and m['readouts']['right'] <= m['overlay']['right'] + 0.5
                    and m['table']['right'] <= m['readouts']['right'] + 0.5 and m['table']['sw'] > m['table']['cw'])
            r.check(f'{width} px, {scheme}: no sideways scroll; the readout fits its column, the marker table scrolls '
                    'in its own box', fits, m)
    c.emulate('mac', 480, 900, scheme='dark')
    c.settle(3)
    m = js(c, OVERLAY)
    split = all(len(g) == 2 and g[1]['top'] > g[0]['top'] + g[0]['height'] / 2
                and abs(g[0]['height'] - g[1]['height']) < 1 for g in (m['text'], m['location']))
    r.check('at 480 px the cell and its µm, and the Location ID and its volume, wrap onto two lines, each whole',
            split, {'text': m['text'], 'location': m['location']})
    js(c, "document.querySelector('.mk-row[data-slot=\"primary\"] .mk-move').click(); true")
    opened = c.wait_for("!document.getElementById('move-panel').hidden", 10)
    c.settle(3)
    m = js(c, OVERLAY)
    r.check('the move panel under it fits too, its lines wrapped in its box',
            opened and m['page'] <= 0 and m['move'] is not None and m['move']['sw'] <= m['move']['cw'] + 1
            and m['move']['right'] <= m['readouts']['right'] + 0.5, m)
    js(c, "document.querySelector('#move-panel .mv-close').click(); true")


#: The hint's "?" and ✕ (2.159.0): where each is, whether it shows, and the overlay around them.
HINT = """(() => {
  const box = (e) => { const b = e.getBoundingClientRect(); return b.width ? { left: b.left, right: b.right, top: b.top } : null; };
  const toggle = document.getElementById('hint-toggle'), hint = document.getElementById('nav-hint');
  return { open: hint.classList.contains('open'), expanded: toggle.getAttribute('aria-expanded'),
           q: box(toggle), hint: box(hint), x: box(document.getElementById('hint-close')),
           overlay: box(document.querySelector('#view-render .viewport-overlay')),
           readouts: box(document.querySelector('#view-render .readouts')) }; })()"""


def hintfold(c: Chrome, r: Report, ctx):
    """The 3D view's mouse and keyboard hint (2.159.0, the user's request): its "?" shows only while
    the hint is folded, at the overlay's right edge; the open hint folds with its own ✕."""
    r.start('hintfold: the hint\'s "?" only while folded, at the right edge; the open hint folds with its ✕')
    boot(c, ctx.url)
    _dismiss_offer(c)
    for width in (1600, 600):
        c.emulate('mac', width, 900)
        c.settle(3)
        js(c, "document.getElementById('nav-hint').classList.contains('open') && document.getElementById('hint-close').click()")
        c.settle(2)
        folded = js(c, HINT)
        r.check(f'{width} px, folded: the "?" shows at the overlay\'s right edge, the hint and its ✕ do not',
                not folded['open'] and folded['q'] is not None and folded['hint'] is None and folded['x'] is None
                and abs(folded['q']['right'] - folded['overlay']['right']) < 2, folded)
        real_click(c, "document.getElementById('hint-toggle')")
        c.settle(2)
        opened = js(c, HINT)
        r.check(f'{width} px, a click on "?" opens the hint, and the "?" goes: only the ✕ is left to fold it',
                opened['open'] and opened['expanded'] == 'true' and opened['q'] is None
                and opened['hint'] is not None and opened['x'] is not None
                and opened['x']['right'] <= opened['hint']['right'] + 1 and opened['x']['left'] >= opened['hint']['left'], opened)
        if width == 1600:
            r.check('1600 px, open: the hint sits beside the readout at the right edge, nothing mid-screen',
                    opened['hint']['left'] > opened['readouts']['right']
                    and abs(opened['hint']['right'] - opened['overlay']['right']) < 2, opened)
        real_click(c, "document.getElementById('hint-close')")
        c.settle(2)
        again = js(c, HINT)
        r.check(f'{width} px, the ✕ folds it: the "?" is back at the right edge',
                not again['open'] and again['expanded'] == 'false' and again['q'] is not None and again['hint'] is None
                and abs(again['q']['right'] - again['overlay']['right']) < 2, again)
    # Kept across a reload, as a fold is (drawer.js `sbfsem:drawer:nav-hint`).
    real_click(c, "document.getElementById('hint-toggle')")
    c.settle(1)
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)
    c.settle(3)
    kept = js(c, HINT)
    r.check('opened, it stays open after a reload, with no "?"', kept['open'] and kept['q'] is None, kept)
    js(c, "document.getElementById('hint-close').click()")
    c.emulate('mac', 1440, 900)


# -- registrations ---------------------------------------------------------------------

REG_DIALOG = "document.getElementById('compare-registrations-dialog')"


def registrations(c: Chrome, r: Report, ctx):
    """Render compare across registrations (2026-10-20): Registrations… sets up the same rendering of
    c1178 under three registrations, one pane each; Compare builds each from its own copy of the cell."""
    r.start('registrations: the same rendering of a cell under several registrations, side by side')
    boot(c, ctx.url)
    _dismiss_offer(c)
    set_control(c, 'pathway', 'original')
    load(c, 1178, source='NeitzInferiorMonkey', mesh=False)
    _compare_tab(c, 4)
    tab = js(c, "[...window.sbfsem.state.neurons.values()].at(-1).summary.copy_tag")
    # The layer a sweep copies: pane 1's, as the Original (quick to build on c1178).
    js(c, f"(() => {{ const v = {COMPARE}; v.focus = 0; v._techniquePicked(v.panes[0].layers[0], 'original'); }})()")
    _click_js(c, "document.getElementById('compare-registrations')")
    c.settle(3)
    grid = js(c, f"""(() => {{ const d = {REG_DIALOG}; const boxes = [...d.querySelectorAll('.reg-grid input')];
        return {{ open: d.open, n: boxes.length, ticked: boxes.filter((b) => b.checked).map((b) => b.dataset.tag),
                  loaded: d.querySelector('.reg-loaded')?.closest('td')?.querySelector('input')?.dataset.tag ?? null,
                  status: d.querySelector('.reg-status').textContent,
                  intro: d.querySelector('.reg-intro').textContent }}; }})()""")
    r.check('Registrations… opens a grid of the 4 registrations (no correction or the residual field, stored or '
            'current), all ticked to start with, the tab\'s own marked',
            grid['open'] and grid['n'] == 4 and len(grid['ticked']) == 4 and grid['loaded'] == tab == 'neighbor.1'
            and grid['status'] == '4 panes, one layer each.' and 'Original (MATLAB)' in grid['intro'], grid)
    # All four fit the layers of one pane.
    js(c, f"""[...{REG_DIALOG}.querySelectorAll('input[name=reg-target]')].find((i) => i.value === 'layers').click()""")
    c.settle(1)
    full = js(c, f"""({{ status: {REG_DIALOG}.querySelector('.reg-status').textContent,
        disabled: {REG_DIALOG}.querySelector('.dlg-actions .primary').disabled }})""")
    r.check('the four fit in one pane as its layers', not full['disabled'], full)
    js(c, f"""[...{REG_DIALOG}.querySelectorAll('input[name=reg-target]')].find((i) => i.value === 'panes').click()""")
    want = ['off.0', 'off.1', tab]
    js(c, """(() => { const want = new Set(%s);
        for (const b of %s.querySelectorAll('.reg-grid input')) if (b.checked !== want.has(b.dataset.tag)) b.click(); })()"""
       % (json.dumps(want), REG_DIALOG))
    c.settle(1)
    # The dialog fits a narrow window in both themes.
    fits = []
    for width, scheme in ((480, 'light'), (480, 'dark'), (1440, 'light')):
        c.emulate('mac', width, 900, scheme=scheme)
        c.settle(2)
        fits.append(js(c, f"""(() => {{ const d = {REG_DIALOG}.getBoundingClientRect();
            const body = {REG_DIALOG}.querySelector('.dlg-body');
            return [{width}, '{scheme}', Math.round(d.left), Math.round(d.right), window.innerWidth,
                    Math.max({REG_DIALOG}.scrollWidth - {REG_DIALOG}.clientWidth,
                             body.scrollWidth - body.clientWidth)]; }})()"""))
    c.emulate('mac', 1440, 900)
    r.check('the dialog sits inside a 480 px window in both themes, and scrolls nothing sideways',
            all(f[2] >= 0 and f[3] <= f[4] and f[5] <= 0 for f in fits), fits)
    js(c, f"[...{REG_DIALOG}.querySelectorAll('.dlg-actions button')].find((b) => b.textContent === 'Set up and compare').click()")
    c.settle(2)
    r.check('Set up and compare closes it and sets the pane count', not js(c, f'{REG_DIALOG}.open')
            and js(c, "document.getElementById('compare-panes').value") == '3')
    built = c.wait_for(f'!{COMPARE}.running && {COMPARE}.panes.every((p) => p.state === "ready")', 300)
    panes = js(c, f"""{COMPARE}.panes.map((p) => {{ const l = p.layers[0];
        return {{ copy: l.builtCopy, tech: l.config.tech, chip: l.chip.name.textContent, missed: l.missed }}; }})""")
    r.check('Compare builds each pane from its own copy of the cell, named on its chip',
            built and [p['copy'] for p in panes] == want and all(p['tech'] == 'original' for p in panes)
            and panes[0]['chip'].startswith('stored · ') and panes[1]['chip'].startswith('current · '), panes)
    jobs = js(c, """performance.getEntriesByType('resource').map((e) => e.name)
        .filter((n) => /\\/mesh-job\\?/.test(n)).map((n) => new URL(n).searchParams.get('copy'))""")
    r.check('each build asked for its copy by name', set(want) <= set(jobs or []), jobs)
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('the status line names a registration a copy did not get, if one did not',
            all(not p['missed'] for p in panes) or 'was not applied' in (status or ''), [status, panes])
    # The error map of the stored-positions pane is measured against that copy's annotations.
    js(c, f"(() => {{ const v = {COMPARE}; const p = v.panes[0]; v.focus = 0; v._fillEditor(p); p.errorBox.click(); }})()")
    measured = c.wait_for(f'!!{COMPARE}.panes[0].layers[0].deviation', 300)
    asked = js(c, """performance.getEntriesByType('resource').map((e) => e.name)
        .filter((n) => /mesh-deviation-job/.test(n)).map((n) => new URL(n).searchParams.get('copy'))""")
    r.check('an error map is measured against its own copy', measured and asked == ['off.0'], asked)
    # The report lists each rendering's registration and picks the pairs that differ in it alone.
    _click_js(c, "document.getElementById('compare-report')")
    c.settle(3)
    rows = js(c, f"[...{REPORT}.querySelectorAll('.rep-table tbody tr .rep-reg')].map((t) => t.textContent)")
    r.check('the report dialog says each rendering\'s registration', rows == [
        'Stored positions, no correction', 'Current transforms, no correction', 'Current transforms + Residual field'],
        rows)
    _report_button(c, 'None', section=1)
    _report_button(c, 'Across registrations', section=1)
    count = js(c, f"{REPORT}.querySelectorAll('.rep-count')[1].textContent")
    r.check('"Across registrations" ticks the three pairs of one rendering on two registrations',
            count == '3 of 3 pairs', count)
    js(c, f"{REPORT}.close()")


# -- viewcube ---------------------------------------------------------------------------

def viewcube(c: Chrome, r: Report, ctx):
    r.start('viewcube: the cube in the corner turns the view')
    renderer = 'window.sbfsem.renderer'
    boot(c, ctx.url)
    load(c, ctx.cell)
    shown = js(c, "(() => { const v = document.querySelector('.viewcube'); return !!v && !v.hidden; })()")
    r.check('the cube is shown by default', shown)
    inset = js(c, "getComputedStyle(document.querySelector('.viewport-overlay')).right")
    r.check('the overlay row leaves it the corner', inset == '152px', inset)

    def at(region: list[int]) -> tuple[float, float]:
        """Where a part of the cube is drawn now, in page pixels (the module's own projection).

        Aimed at 0.8 of the way out to the part, inside its zone: a part's own point can lie on
        the cube's outline (a corner seen from an edge view), where the pointer grazes the cube."""
        return tuple(js(c, """(async () => {
            const m = await import('/static/js/viewcube.js');
            const b = document.querySelector('.vc-stage').getBoundingClientRect();
            const [x, y] = m.project(%s.viewFrame(), %s);
            return [b.left + b.width / 2 + x, b.top + b.height / 2 + y]; })()"""
                        % (renderer, json.dumps([0.8 * v for v in region])), wait=True))

    def double(x: float, y: float) -> None:
        c.move(x, y)
        for count in (1, 2):
            c.send('Input.dispatchMouseEvent', type='mousePressed', x=x, y=y, button='left', buttons=1,
                   clickCount=count)
            c.send('Input.dispatchMouseEvent', type='mouseReleased', x=x, y=y, button='left', buttons=0,
                   clickCount=count)

    def frame() -> dict:
        return js(c, f'{renderer}.viewFrame()')

    def near(a: list[float], b: list[float], eps: float = 1e-6) -> bool:
        return all(abs(x - y) <= eps for x, y in zip(a, b, strict=True))

    def arrived(back: list[float], up: list[float], seconds: float = 3.0) -> bool:
        end = time.time() + seconds
        while time.time() < end:
            f = frame()
            if near(f['back'], back) and near(f['up'], up):
                return True
            time.sleep(0.05)
        return False

    def still() -> dict:
        """The camera once it has stopped moving (a load's framing and glide come after the mesh)."""
        last = js(c, f'{renderer}.cameraState()')
        for _ in range(40):
            time.sleep(0.25)
            now = js(c, f'{renderer}.cameraState()')
            if same(now, last):
                return now
            last = now
        return last

    def same(a: dict, b: dict, eps: float = 1e-9) -> bool:
        return all(near(a[k], b[k], eps) for k in ('position', 'target', 'up'))

    steps = lambda: js(c, 'window.sbfsem.history().undo.length')  # noqa: E731
    h = 2 ** -0.5

    before = still()
    c.click(*at([0, 0, 1]))
    time.sleep(1.0)
    r.check('a single click on a face turns nothing', same(js(c, f'{renderer}.cameraState()'), before))

    count = steps()
    # The view rolled first, so the first double-click has a roll to keep (the user's words of 2026-12-17).
    js(c, f"""(() => {{ const R = {renderer}; const f = R.viewFrame(); const t = 25 * Math.PI / 180;
        const up = f.up.map((u, i) => u * Math.cos(t) + f.right[i] * Math.sin(t));
        return R.turnTo(f.back, up); }})()""", wait=True)
    time.sleep(0.6)
    rolled = frame()
    double(*at([0, 0, 1]))
    end = time.time() + 3
    while time.time() < end and not near(frame()['back'], [0, 0, 1]):
        time.sleep(0.05)
    time.sleep(0.5)
    first = frame()
    squared = near(first['up'], [0, 1, 0], 1e-3)
    r.check('a first double-click on +Z looks down Z and keeps the roll it had, not squared',
            near(first['back'], [0, 0, 1]) and not squared and abs(first['up'][2]) < 1e-6, [rolled, first])
    double(*at([0, 0, 1]))
    r.check('a second double-click on +Z squares it: Y up', arrived([0, 0, 1], [0, 1, 0]), frame())
    c.wait_for('window.sbfsem.history().undo.length > %d' % (count + 2), 5)
    r.check('and each is an undo step', steps() >= count + 2, f'{count} -> {steps()}')
    cube = js(c, f'{renderer}.cameraState()')
    js(c, "document.querySelector('[data-viewpoint=\"xy1\"]').click()")
    c.settle(2)
    button = js(c, f'{renderer}.cameraState()')
    r.check('exactly where the XY1 button puts the camera', same(cube, button, 1e-6), (cube, button))
    r.check('the face controls are offered, face on',
            js(c, "document.querySelector('.viewcube').classList.contains('face-on')"))

    def press(which: str) -> None:
        box = js(c, """(() => { const b = document.querySelector('.vc-%s').getBoundingClientRect();
            return [b.left + b.width / 2, b.top + b.height / 2]; })()""" % which)
        c.move(*at([0, 0, 1]))       # the controls show while the pointer is on the cube
        c.settle(2)
        c.click(*box)

    pivot = js(c, f'{renderer}.controls.target.toArray()')
    press('nudge-down')
    r.check('the bottom triangle brings −Y round: XZ1', arrived([0, -1, 0], [0, 0, 1]), frame())
    press('roll-cw')
    r.check('the clockwise arrow turns the picture a quarter (+X, on the right, goes down)',
            arrived([0, -1, 0], [-1, 0, 0]), frame())
    press('roll-ccw')
    r.check('and the other arrow turns it back', arrived([0, -1, 0], [0, 0, 1]), frame())
    for which in ('nudge-left', 'nudge-left', 'nudge-left', 'nudge-left', 'nudge-up'):
        press(which)
        c.wait_for(f'!{renderer}._endFlight', 3)
    r.check('four turns round the sides and one up: back on XY1', arrived([0, 0, 1], [0, 1, 0]), frame())
    after = js(c, f'{renderer}.controls.target.toArray()')
    r.check('every quarter turn kept the pivot (no creep)', near(after, pivot, 1e-6), (pivot, after))

    # From XY1 the edges round the top face are in sight (the upright ones are end on).
    double(*at([1, 0, 1]))
    r.check('an edge is the 45 degree view between its faces, Z as upright as it goes',
            arrived([h, 0, h], [-h, 0, h]), frame())
    js(c, "document.querySelector('[data-viewpoint=\"xz1\"]').click()")
    c.settle(2)
    double(*at([1, -1, 0]))
    r.check('an upright edge, from XZ1: Z up', arrived([h, -h, 0], [0, 0, 1]), frame())
    s3 = 3 ** -0.5
    double(*at([1, -1, 1]))
    corner_up = [-1 / 6 ** 0.5, 1 / 6 ** 0.5, 2 / 6 ** 0.5]
    r.check('a corner is the view between three faces', arrived([s3, -s3, s3], corner_up), frame())
    r.check('not face on, no face controls',
            not js(c, "document.querySelector('.viewcube').classList.contains('face-on')"))

    # Straight after the turn: a drag begun within 350 ms of one used to be caught halfway by a
    # second history step of the turn's.
    count = steps()
    start = frame()['back']
    x, y = at([1, -1, 1])
    c.press(x, y)
    for i in range(1, 21):
        c.move(x - i * 2, y, buttons=1)
        time.sleep(0.02)
    c.release(x - 40, y)
    c.wait_for(f'!{renderer}._spin.yaw && !{renderer}._spin.endPending', 10)     # the glide
    turned = math.degrees(math.acos(max(-1.0, min(1.0, sum(a * b for a, b in zip(
        frame()['back'], start, strict=True))))))
    rate = js(c, "import('/static/js/viewcube.js').then((m) => m.DRAG_RADIANS_PER_PX)", wait=True)
    asked = math.degrees(40 * rate)
    r.check('a drag on the cube orbits the view, about a quarter turn for the cube\'s width',
            0.85 * asked < turned <= asked + 0.1, f'{turned:.1f} degrees for 40 px ({asked:.1f} at most)')
    c.wait_for('window.sbfsem.history().undo.length > %d' % count, 5)
    r.check('and is one undo step', steps() == count + 1, f'{count} -> {steps()}')
    js(c, "document.getElementById('undo-btn').click()")
    r.check('Undo puts the corner view back', arrived([s3, -s3, s3], corner_up), frame())

    c.move(*at([1, -1, 1]))
    c.settle(2)
    home = js(c, """(() => { const b = document.querySelector('.vc-home').getBoundingClientRect();
        return [b.left + b.width / 2, b.top + b.height / 2]; })()""")
    c.click(*home)
    c.settle(2)
    homed = js(c, f'{renderer}.cameraState()')
    js(c, "document.getElementById('reset-view').click()")
    c.settle(2)
    reset = js(c, f'{renderer}.cameraState()')
    r.check('the house is Reset view', same(homed, reset, 1e-6), (homed, reset))

    js(c, "document.getElementById('opt-flipz').click()")
    c.settle(3)
    top = js(c, "document.querySelector('.vc-face-pz .vc-label').textContent")
    r.check('under Flip Z the face on top is the volume\'s −Z', top == '−Z', top)
    js(c, "document.getElementById('opt-flipz').click()")
    c.settle(3)

    js(c, "document.getElementById('show-viewcube').click()")
    c.settle(2)
    hidden = js(c, "document.querySelector('.viewcube').hidden")
    inset = js(c, "getComputedStyle(document.querySelector('.viewport-overlay')).right")
    r.check('unticked, the cube goes and the overlay row has the corner back', hidden and inset == '12px', inset)
    time.sleep(1.0)
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for('window.sbfsem.renderer.meshes.size === 1', 120)
    c.settle(2)
    r.check('and stays hidden after a reload and Restore',
            js(c, "!document.getElementById('show-viewcube').checked && document.querySelector('.viewcube').hidden"))



def comparecube(c: Chrome, r: Report, ctx):
    r.start('comparecube: the view cube turns every pane')
    boot(c, ctx.url)
    load(c, ctx.cell)
    _compare_tab(c, 2)
    _click_js(c, "document.getElementById('compare-build')")
    drawn = f'{COMPARE}.panes.every((p) => !p.renderer.bounds.isEmpty()) && !{COMPARE}.running'
    if not c.wait_for(drawn, 600):
        r.check('both panes are built', False)
        return
    c.settle(3)
    host = f'{COMPARE}.panes.findIndex((p) => {COMPARE}.viewCube && {COMPARE}.viewCube.root.parentElement === p.viewport)'
    r.check('the cube is in the top-right pane (pane 2 of 2)', js(c, host) == 1, js(c, host))

    def at(region: list[int]) -> tuple[float, float]:
        return tuple(js(c, """(async () => {
            const m = await import('/static/js/viewcube.js'); const cube = %s.viewCube;
            const b = cube.stage.getBoundingClientRect();
            const [x, y] = m.project(cube.view.viewFrame(), %s);
            return [b.left + b.width / 2 + x, b.top + b.height / 2 + y]; })()"""
                        % (COMPARE, json.dumps([0.8 * v for v in region])), wait=True))

    def double(x: float, y: float) -> None:
        c.move(x, y)
        for count in (1, 2):
            c.send('Input.dispatchMouseEvent', type='mousePressed', x=x, y=y, button='left', buttons=1,
                   clickCount=count)
            c.send('Input.dispatchMouseEvent', type='mouseReleased', x=x, y=y, button='left', buttons=0,
                   clickCount=count)

    def frames() -> list[dict]:
        return js(c, f'{COMPARE}.panes.map((p) => p.renderer.viewFrame())')

    def targets() -> list[list[float]]:
        return js(c, f'{COMPARE}.panes.map((p) => p.renderer.controls.target.toArray())')

    def near(a: list[float], b: list[float], eps: float = 1e-6) -> bool:
        return all(abs(x - y) <= eps for x, y in zip(a, b, strict=True))

    def all_at(back: list[float], up: list[float], seconds: float = 3.0) -> bool:
        end = time.time() + seconds
        while time.time() < end:
            if all(near(f['back'], back) and near(f['up'], up) for f in frames()):
                return True
            time.sleep(0.05)
        return False

    h = 2 ** -0.5
    # Since 2.196.0 the first double-click on a face keeps the roll and a second one squares
    # the view, so look down +Z first, then double-click again for XY1.
    double(*at([0, 0, 1]))
    end = time.time() + 3.0
    while time.time() < end and not all(near(f['back'], [0, 0, 1]) for f in frames()):
        time.sleep(0.05)
    c.settle(10)
    double(*at([0, 0, 1]))
    r.check('with Sync cameras, a double-click on +Z (twice: the second squares it) turns both panes to XY1',
            all_at([0, 0, 1], [0, 1, 0]), frames())

    js(c, "document.getElementById('compare-sync').click()")
    js(c, """(() => { const r = %s.panes[0].renderer; r.controls.target.x += 5; r.camera.position.x += 5;
        r.controls.update(); })()""" % COMPARE)
    c.settle(2)
    before = targets()
    double(*at([1, 0, 1]))
    r.check('without Sync, a double-click on an edge turns every pane to that view',
            all_at([h, 0, h], [-h, 0, h]), frames())
    after = targets()
    r.check('each about its own pivot (pane 1 keeps its 5 µm aside)',
            abs((after[0][0] - after[1][0]) - (before[0][0] - before[1][0])) < 1e-6, (before, after))

    start = [f['back'] for f in frames()]
    x, y = at([0, 0, 0])
    c.press(x, y)
    for i in range(1, 21):
        c.move(x - i * 2, y, buttons=1)
        time.sleep(0.02)
    c.release(x - 40, y)
    c.wait_for(f'{COMPARE}.panes.every((p) => !p.renderer._spin.yaw && !p.renderer._spin.pitch)', 10)
    turned = [math.degrees(math.acos(max(-1.0, min(1.0, sum(a * b for a, b in zip(f['back'], s0, strict=True))))))
              for f, s0 in zip(frames(), start, strict=True)]
    r.check('a drag on the cube orbits every pane by the same amount',
            min(turned) > 20 and max(turned) - min(turned) < 0.01, [f'{t:.2f}' for t in turned])

    c.move(*at([0, 0, 0]))
    c.settle(2)
    home = js(c, """(() => { const b = %s.viewCube.home.getBoundingClientRect();
        return [b.left + b.width / 2, b.top + b.height / 2]; })()""" % COMPARE)
    c.click(*home)
    c.settle(2)
    reset = [f['back'] for f in frames()]
    default = [0.52720, -0.68706, 0.5]          # MATLAB's view(-37.5, 30), Reset view's direction
    r.check('the house resets every pane to the default direction', all(near(b, default, 1e-4) for b in reset), reset)
    js(c, "document.getElementById('compare-sync').click()")

    js(c, """(() => { const s = document.getElementById('compare-panes'); s.value = '3';
        s.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    r.check('at three panes it moves to pane 3', js(c, host) == 2, js(c, host))
    js(c, f'{COMPARE}.toggleMaximize({COMPARE}.panes[0])')
    c.settle(2)
    r.check('and into a pane that fills the grid', js(c, host) == 0, js(c, host))
    js(c, f'{COMPARE}.toggleMaximize({COMPARE}.panes[0])')
    c.settle(2)
    r.check('and back', js(c, host) == 2, js(c, host))

    js(c, "document.getElementById('show-viewcube').click()")
    c.settle(2)
    r.check('the View cube box in the 3D render hides it here too',
            js(c, f'{COMPARE}.viewCube.root.hidden && !document.querySelector(".compare-viewport.has-viewcube")'))


REPORT = "document.getElementById('compare-report-dialog')"


def _report_button(c: Chrome, label: str, section: int | None = None) -> None:
    """Click the report dialog's button whose text is `label`: the first one, or the first in its
    `section`th box (0 the renderings, 1 the comparisons)."""
    where = REPORT if section is None else f"{REPORT}.querySelectorAll('.rep-section')[{section}]"
    _click_js(c, """[...%s.querySelectorAll('button')].find((b) => b.textContent.trim() === %s)"""
              % (where, json.dumps(label)))
    c.settle(3)


def comparereport(c: Chrome, r: Report, ctx):
    r.start('compare: the report dialog makes and saves a PDF of the panes')
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, ctx.cell, mesh=False)
    _compare_tab(c, 4)
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{COMPARE}.panes.every((p) => p.state === "ready")', 240)
    c.settle(3)
    # Every request of the dialog, and every PDF it would save, recorded rather than sent to disk.
    js(c, """(() => { const a = window.sbfsem.api; window.__reports = [];
        const real = a.compareReportJob.bind(a);
        a.compareReportJob = (source, id, body, options) => { window.__reports.push(body); return real(source, id, body, options); };
        window.__saved = []; const make = URL.createObjectURL.bind(URL);
        URL.createObjectURL = (blob) => { window.__saved.push({ type: blob.type, size: blob.size }); return make(blob); };
        HTMLAnchorElement.prototype.click = function () { window.__clicked = (window.__clicked || []).concat(this.download || ''); };
    })()""")
    _click_js(c, "document.getElementById('compare-report')")
    c.settle(3)
    r.check('Report… opens the dialog', js(c, f'{REPORT}.open'))
    rows = js(c, f"[...{REPORT}.querySelectorAll('.rep-table tbody tr')].map((t) => t.textContent)")
    r.check('it lists the three built layers, not the Difference pane', len(rows or []) == 3, rows)
    count = js(c, f"{REPORT}.querySelectorAll('.rep-count')[1].textContent")
    r.check('every pair is ticked to start with', count == '3 of 3 pairs', count)
    estimate = js(c, f"{REPORT}.querySelector('.rep-estimate').textContent")
    r.check('it says how many pages and how long', 'pages' in (estimate or '') and 'on the server' in estimate,
            estimate)
    _report_button(c, 'None', section=1)
    _report_button(c, 'Differences on screen', section=1)
    ticked = js(c, f"""[...{REPORT}.querySelectorAll('.rep-matrix input')].map((i) => i.checked)""")
    r.check('"Differences on screen" ticks the pair pane 4 shows, R1 against R2', ticked == [True, False, False],
            ticked)
    # Leave the third layer out: its pairs go, and only one pair is left to tick.
    _click_js(c, f"{REPORT}.querySelectorAll('.rep-table tbody tr')[2].querySelector('input')")
    c.settle(3)
    count = js(c, f"{REPORT}.querySelectorAll('.rep-count')[1].textContent")
    r.check('a rendering left out takes its pairs with it', count == '1 of 1 pair', count)
    # Fewer pages: two viewpoints and no addendum.
    for label in ('XZ1', 'Addendum: the mathematics'):
        _click_js(c, """[...%s.querySelectorAll('label')].find((l) => l.textContent.trim() === %s)
            .querySelector('input')""" % (REPORT, json.dumps(label)))
    c.settle(3)
    expected = js(c, f"{REPORT}.querySelector('.rep-estimate').textContent.match(/About (\\d+) pages/)[1]")
    _report_button(c, 'Create PDF')
    r.check('Create PDF starts the report', js(c, f"!{REPORT}.querySelector('.rep-progress').hidden"))
    done = c.wait_for(f"!{REPORT}.querySelector('.rep-done').hidden", 300)
    text = js(c, f"{REPORT}.querySelector('.rep-done').textContent")
    r.check('the PDF is made and saved under the name the server gives', done and 'Saved sbfsem-compare-c'
            in (text or '') and js(c, "(window.__clicked || []).some((n) => n.endsWith('.pdf'))"), text)
    r.check('with the pages the dialog said', f': {expected} pages' in (text or ''), (expected, text))
    saved = js(c, 'window.__saved')
    r.check('and the file is a PDF', any(s.get('type') == 'application/pdf' and s.get('size', 0) > 10_000
                                        for s in saved or []), saved)
    body = js(c, 'window.__reports[0]')
    r.check('the request names two renderings, one pair and the two viewpoints',
            len(body['renderings']) == 2 and body['pairs'] == [[0, 1]] and body['views'] == ['view', 'xy1'],
            {k: body[k] for k in ('pairs', 'views')})
    r.check('it carries a picture of every pane and the panes\' camera',
            sum(1 for p in body['panes'] if str(p.get('snapshot', '')).startswith('data:image/jpeg'))
            == 4 and body['camera'] and len(body['camera']['direction']) == 3,
            ([bool(p.get('snapshot')) for p in body['panes']], body['camera']))
    r.check('the Difference pane names the two renderings it measures',
            body['panes'][3]['kind'] == 'difference' and body['panes'][3]['difference'] == [0, 1],
            {k: v for k, v in body['panes'][3].items() if k != 'snapshot'})

    # -- Stop: the job is cancelled on the server ------------------------------------------------------
    _report_button(c, 'All', section=0)
    _report_button(c, 'All', section=1)
    c.settle(3)
    js(c, "window.__jobs = []; const f = window.fetch; window.fetch = (u, o) => { "
          "const p = f(u, o); if (String(u).includes('compare-report-job')) p.then((x) => x.clone().json())"
          ".then((j) => window.__jobs.push(j.job_id)); return p; }")
    _report_button(c, 'Create PDF')
    c.wait_for('window.__jobs.length > 0', 30)
    c.settle(6)
    _click_js(c, f"{REPORT}.querySelector('.rep-stop')")
    stopped = c.wait_for(f"{REPORT}.querySelector('.rep-progress').hidden", 60)
    r.check('Stop ends the report in the dialog', stopped and js(c, f"{REPORT}.querySelector('.dlg-error').hidden"))
    job = js(c, "fetch('/api/mesh-jobs/' + window.__jobs[0]).then((x) => x.json()).then((j) => j.status)", wait=True)
    deadline = time.time() + 60
    while job not in ('cancelled', 'done') and time.time() < deadline:
        time.sleep(1)
        job = js(c, "fetch('/api/mesh-jobs/' + window.__jobs[0]).then((x) => x.json()).then((j) => j.status)",
                 wait=True)
    r.check('and the server stops it between its steps', job == 'cancelled', job)

    # -- closed while it works: the status line follows it, and it is saved -------------------------------
    js(c, 'window.__clicked = []')
    _report_button(c, 'Create PDF')
    c.settle(6)
    press_key(c, REPORT, 'Escape')
    c.settle(3)
    r.check('Escape closes the dialog while the report goes on', not js(c, f'{REPORT}.open'))
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('the status line follows it', 'Report for c' in (status or ''), status)
    saved = c.wait_for("(window.__clicked || []).some((n) => n.endsWith('.pdf'))", 300)
    status = js(c, "document.getElementById('compare-status').textContent")
    r.check('and it is saved when it is done', saved and 'Report saved' in (status or ''), status)


# -- hover ------------------------------------------------------------------------------------

#: The annotation the pick readout names: its Location ID (null while it names none), and the two other fields.
READOUT = r"""(() => { const m = document.getElementById('pick-location').textContent.match(/Location ID (\d+)/);
  return { id: m ? Number(m[1]) : null, text: document.getElementById('pick-text').textContent,
    viking: document.getElementById('pick-viking').textContent }; })()"""

#: In the page: points of the canvas over the cell `key`, each with the annotations an independent measure
#: accepts there.  3D render: the first surface a ray meets (`_hitsAt`, rings passed over; points it meets none
#: are left out) and
#: the annotations whose discs come within 1 um of the nearest to that point.
HOVER_SPOTS = """(async (key) => {
  const R = window.sbfsem.renderer; const V = R.camera.position.constructor;
  R.webgl.render(R.scene, R.camera); R.group.updateMatrixWorld(true);
  const source = key.split('/')[0];
  const nodes = await fetch('/api/neurons/' + key + '/nodes?cell_only=true').then((x) => x.json());
  const rect = R.webgl.domElement.getBoundingClientRect();
  const screen = nodes.map((n) => { const v = new V(...R.toWorld(n.xyz_um, source)).project(R.camera);
    return { n, x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height }; });
  const disc = (n, p) => Math.hypot(Math.max(Math.hypot(n.xyz_um[0] - p[0], n.xyz_um[1] - p[1]) - n.radius_um, 0),
    n.xyz_um[2] - p[2]);
  const out = [];
  for (let i = 0; out.length < 12 && i < 600; i += 1) {
    const s = screen[(i * 97) % screen.length];
    const x = Math.round(s.x + ((i * 7) % 5) - 2); const y = Math.round(s.y + ((i * 11) % 5) - 2);
    if (x < rect.left + 4 || y < rect.top + 140 || x > rect.right - 140 || y > rect.bottom - 4) continue;
    const hit = R._hitsAt(x, y).find((h) => h.object.userData.part === 'surface');
    if (!hit) continue;
    const p = R.toVolume(hit.point, source);
    const d = nodes.map((n) => disc(n, p));
    const least = Math.min(...d);
    const ok = nodes.filter((n, k) => d[k] <= least + 1).map((n) => n.id);
    out.push({ x, y, ok });
  }
  return out; })"""


def hover(c: Chrome, r: Report, ctx):
    r.start('hover: the pick readout follows the pointer in the 3D render')
    R = 'window.sbfsem.renderer'
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    js(c, f'{R}.resetView()')
    c.settle(3)
    marks = js(c, f'{R}.highlightGroup.children.length')
    for look, word in (('render', '3D render'),):
        spots = js(c, f'({HOVER_SPOTS})({json.dumps(key)})', wait=True) or []
        if spots:
            # The first time over the view the cell's annotations may still be on their way.
            c.move(spots[0]['x'], spots[0]['y'])
            c.wait_for(f'({READOUT}).id !== null', 30)
        named, wrong, cells = set(), [], set()
        for s in spots:
            c.move(s['x'], s['y'])
            c.settle(3)
            got = js(c, READOUT)
            named.add(got['id'])
            cells.add(f'c{ctx.cell}' in got['text'] and got['viking'].startswith('Viking ') and '—' not in got['viking'])
            if got['id'] not in s['ok']:
                wrong.append({'x': s['x'], 'y': s['y'], 'named': got['id'], 'ok': s['ok'][:6]})
        r.check(f'{word}: over {len(spots)} points of the cell the readout changes with the pointer, '
                'with no click', len(spots) >= 6 and len(named - {None}) >= 3, sorted(n for n in named if n))
        r.check(f'{word}: each time it names the annotation under the pointer (on a surface, the one nearest '
                'the surface point)', not wrong, wrong[:3])
        r.check(f'{word}: with its cell and its Viking X Y Z', cells == {True}, cells)
        r.check(f'{word}: and nothing is drawn or selected to show which',
                js(c, f'{R}.selection') is None and js(c, f'{R}.highlightGroup.children.length') == marks)
        if look == 'render' and spots:
            s = spots[len(spots) // 2]
            c.move(s['x'], s['y'])
            c.settle(3)
            before = js(c, READOUT)
            c.press(s['x'], s['y'])
            c.release(s['x'], s['y'])
            c.settle(3)
            r.check('a click leaves the readout naming what the pointer is on', js(c, READOUT) == before,
                    [before, js(c, READOUT)])
            corner = js(c, """(() => { const b = document.getElementById('pick-text').getBoundingClientRect();
                return [b.left + 4, b.top + b.height / 2]; })()""")
            c.move(*corner)
            c.settle(3)
            r.check('moving off the view onto the readout leaves it as it was', js(c, READOUT) == before)


# -- flatten ----------------------------------------------------------------------------------

#: The Z of a layer's geometry in its volume's own frame (the buffers as the server sent them, before
#: the volume's offset and Flip Z): least, greatest, how many and their sum, and the sums of X and Y;
#: null with no geometry.
ZSPAN = """((object) => { if (!object) return null; let lo = Infinity, hi = -Infinity, n = 0, sum = 0, x = 0, y = 0;
  object.traverse((m) => { const p = m.geometry && m.geometry.getAttribute('position'); if (!p) return;
    for (let i = 0; i < p.array.length; i += 3) { const z = p.array[i + 2];
      if (z < lo) lo = z; if (z > hi) hi = z; sum += z; x += p.array[i]; y += p.array[i + 1]; n += 1; } });
  return n ? { min: lo, max: hi, n, sum, x, y } : null; })"""

#: A point of the canvas whose first hit is the cell's surface and where a click names the surface, and that
#: hit's Z in the volume's frame.  The skeleton is drawn there, inside a surface 0.92 opaque: a click within
#: a few pixels of it names the skeleton first (contextmenu.js `listCandidates`) and writes the skeleton's
#: depth, 0.1 to 1.2 µm below the surface's on c943 (18 of 164 points; the check's first spot until
#: 2026-12-12).
SURFACE_SPOT = """((key) => { const R = window.sbfsem.renderer; R.webgl.render(R.scene, R.camera);
  R.group.updateMatrixWorld(true);
  const solid = R._meshPart(key, 'surface'); if (!solid) return null;
  const source = window.sbfsem.state.neurons.get(key).source;
  const p = solid.geometry.getAttribute('position'); const canvas = R.webgl.domElement;
  const rect = canvas.getBoundingClientRect(); const v = new (R.camera.position.constructor)();
  const step = Math.max(1, Math.floor(p.count / 400));
  for (let i = 0; i < p.count; i += step) {
    v.fromBufferAttribute(p, i).applyMatrix4(solid.matrixWorld).project(R.camera);
    const x = Math.round(rect.left + (v.x + 1) / 2 * rect.width);
    const y = Math.round(rect.top + (1 - v.y) / 2 * rect.height);
    if (x < rect.left + 4 || y < rect.top + 140 || x > rect.right - 140 || y > rect.bottom - 4) continue;
    if (document.elementFromPoint(x, y) !== canvas) continue;
    const hit = R._hitsAt(x, y)[0];
    if (!hit || hit.object !== solid || R.pickAt(x, y)?.kind !== 'surface') continue;
    return { x, y, z: R.toVolume(hit.point, source)[2] };
  }
  return null; })"""

#: Every export the page asks for, caught before anything is fetched or saved.
CATCH_EXPORTS = """(() => { const api = window.sbfsem.api; window.__exports = [];
  if (!api.__download) api.__download = api.download;
  api.download = async (path, filename) => { window.__exports.push({ path, filename });
    return { bytes: 0, archive: null }; }; })()"""


#: Skeleton points of `key` the surface covers (its ray meets the surface first, more than 0.1 um nearer), as client
#: points, and the kind a click there names (`pickAt`, what `_pick` reports).
SKELETON_COVERED = """((key, limit) => { const R = window.sbfsem.renderer; R.webgl.render(R.scene, R.camera);
  R.group.updateMatrixWorld(true);
  const solid = R._meshPart(key, 'surface'); const skel = R.skeletons.get(key);
  if (!solid || !skel) return null;
  const canvas = R.webgl.domElement; const rect = canvas.getBoundingClientRect();
  const V = R.camera.position.constructor; const out = [];
  for (const segment of skel.userData.skeleton.segments) {
    for (const p of segment.points_um) {
      const w = new V(p[0], p[1], p[2]).applyMatrix4(skel.matrixWorld); const s = w.clone().project(R.camera);
      const x = Math.round(rect.left + (s.x + 1) / 2 * rect.width);
      const y = Math.round(rect.top + (1 - s.y) / 2 * rect.height);
      if (x < rect.left + 4 || y < rect.top + 140 || x > rect.right - 140 || y > rect.bottom - 4) continue;
      if (document.elementFromPoint(x, y) !== canvas) continue;
      const hit = R._hitsAt(x, y).find((h) => h.object === solid);
      if (!hit || hit.distance > w.distanceTo(R.camera.position) - 0.1) continue;
      out.push({ x, y });
      if (out.length >= limit) return out;
    }
  }
  return out; })"""


def hide_annotations(c: Chrome, key: str) -> bool:
    """Untick the cell panel's Show annotations, opening the panel and its sections first.

    A cell's first load shows its annotations since 2.103.0, and a click near a ring names
    the ring (2.87.0), so a check of what a click on the surface or skeleton names hides them.
    """
    if not js(c, "!!document.querySelector('.cell-panel')"):
        chev = c.center(f'.neuron-item[data-key="{key}"] .chev')
        c.click(chev[0], chev[1])
        c.wait_for("!!document.querySelector('.cell-panel')", 10)
    js(c, """(() => { document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
        .forEach((e) => e.click());
      const box = [...document.querySelectorAll('.cell-panel label.check')]
        .find((l) => l.textContent.trim() === 'Show annotations')?.querySelector('input');
      if (box && box.checked) box.click(); })()""")
    return bool(c.wait_for(f'!window.sbfsem.renderer.discs.has({json.dumps(key)})', 10))


def skelthrough(c: Chrome, r: Report, ctx):
    r.start("skelthrough: the Skeleton section's Through the surface")
    R = 'window.sbfsem.renderer'
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell)
    k = json.dumps(key)
    chev = c.center(f'.neuron-item[data-key="{key}"] .chev')
    c.click(chev[0], chev[1])
    c.wait_for("!!document.querySelector('.cell-panel')", 10)
    section = """[...document.querySelectorAll('.cell-panel .cell-section')]
        .find((x) => x.querySelector('.sec-name').textContent === 'Skeleton')"""
    js(c, """(() => { document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
        .forEach((e) => e.click()); const s = %s;
        const b = s && s.querySelector('input[type=checkbox]'); if (b && !b.checked) b.click(); })()""" % section)
    drawn = c.wait_for(f'{R}.skeletons.has({k})', 60)
    hide_annotations(c, key)
    c.settle(2)
    # The case asked for: the cell 100 % opaque.
    js(c, f"""(() => {{ const rec = {STATE}.neurons.get({k}); rec.opacity = 1;
        {R}.setStyle({k}, {{ opacity: 1 }}); }})()""")
    c.settle(1)
    box = """(() => { const s = %s; const l = s && [...s.querySelectorAll('label')]
        .find((x) => x.textContent.trim() === 'Through the surface');
        return l ? l.querySelector('input') : null; })()""" % section
    depth = f"""(() => {{ const o = {R}.skeletons.get({k}); const m = [];
        o.traverse((c) => {{ if (c.material && !c.userData.sliceGhost) m.push(c.material); }});
        return m.every((x) => x.depthTest) ? 'tested' : m.every((x) => !x.depthTest) ? 'through' : 'mixed'; }})()"""
    first = js(c, f'(() => {{ const b = {box}; return b ? b.checked : null; }})()')
    r.check('with the skeleton shown, its section has Through the surface, unticked, and the skeleton is depth tested',
            drawn and first is False and js(c, depth) == 'tested', (drawn, first, js(c, depth)))
    spots = js(c, f'({SKELETON_COVERED})({k}, 40)') or []
    picks = lambda: [js(c, f'{R}.pickAt({p["x"]}, {p["y"]})?.kind ?? null') for p in spots]  # noqa: E731
    before = picks()
    r.check('where the opaque surface covers the skeleton, a click names the surface',
            len(spots) >= 5 and all(p == 'surface' for p in before), (len(spots), before[:8]))
    js(c, f'{box}.click()')
    on = c.wait_for(f"{STATE}.neurons.get({k}).display.skeletonThrough === true", 10)
    c.settle(2)
    after = picks()
    # The session is written 400 ms after a change (session.js WRITE_DELAY_MS).
    saved = c.wait_for("""Object.keys(localStorage).filter((k) => k.startsWith('sbfsem.session'))
        .some((k) => localStorage.getItem(k).includes('"skeletonThrough":true'))""", 5)
    r.check('ticked, the skeleton is drawn through the surface and the box stays ticked in the panel drawn again',
            on and js(c, depth) == 'through' and js(c, f'{box}.checked') is True, (on, js(c, depth)))
    r.check('and a click on those points names the skeleton',
            sum(p == 'skeleton' for p in after) >= len(spots) * 0.8, after[:8])
    r.check("it is saved with the tab's session", bool(saved))
    c.settle(1)
    js(c, "document.getElementById('undo-btn').click()")
    undone = c.wait_for(f"{STATE}.neurons.get({k}).display.skeletonThrough === false", 20)
    c.settle(2)
    r.check('Undo unticks it, and the skeleton is depth tested again',
            undone and js(c, depth) == 'tested', (undone, js(c, depth)))


def auditbugs(c: Chrome, r: Report, ctx):
    """2.60.0: a cell drawn with other settings keeps them, and the mark, across a reload; a synapse
    type's markers are fetched once, not on every redraw; Open refuses a workspace from a newer build."""
    r.start('auditbugs: a fallback across a reload, synapse markers kept, a newer workspace refused')
    R = 'window.sbfsem.renderer'
    boot(c, ctx.url)
    _dismiss_offer(c)
    # The cell's first build answers empty here, so it is drawn with the next settings that draw it.
    js(c, """(() => { const api = window.sbfsem.api; const before = api.mesh; window.__emptyOnce = 1;
        api.mesh = async (s, id, o, e) => { if (window.__emptyOnce > 0) { window.__emptyOnce -= 1;
          return { n_faces: 0, n_vertices: 0, vertices: new Float32Array(0), faces: new Uint32Array(0) }; }
          return before(s, id, o, e); }; })()""")
    key = load(c, ctx.cell)
    k = json.dumps(key)
    fell = f"""(() => {{ const r = {STATE}.neurons.get({k}); const f = r && r.fallback;
        return f ? {{ text: f.text, asked: f.asked.method + '/' + f.asked.pathway, data: f.data,
                     drawn: r.render.method + '/' + r.render.pathway }} : null; }})()"""
    mark = f"!!{row(key, '.fallback-mark')}"
    first = js(c, fell)
    r.check('a build answered empty: the cell is drawn with other settings and marked auto',
            bool(first) and js(c, mark) is True, (first, js(c, mark)))
    saved = c.wait_for("""Object.keys(localStorage).filter((k) => k.startsWith('sbfsem.session'))
        .some((k) => localStorage.getItem(k).includes('"fallback":{'))""", 5)
    r.check("the tab's session is saved with what it fell back from", bool(saved))
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for(f'{R}.meshes.has({k})', 240)
    c.settle(2)
    back = js(c, fell)
    # The row is drawn again once the restored cell's state settles, which can be a moment after its
    # mesh: wait for the mark rather than read it two frames after the mesh (2.192.0).
    t0 = time.monotonic()
    marked = c.wait_for(mark, 10)
    r.check('after a reload and Restore it is still drawn with them, marked auto, and asks for its own',
            bool(first) and back == first and bool(marked), (back, first, round(time.monotonic() - t0, 2)))

    # Synapse markers: a redraw for another layer used to ask for every shown type again.
    count = 'window.__synapseAsks'
    js(c, """(() => { const api = window.sbfsem.api; window.__synapseAsks = 0; const before = api.synapseMesh;
        api.synapseMesh = (...a) => { window.__synapseAsks += 1; return before(...a); }; })()""")
    has = js(c, f'{STATE}.neurons.get({k}).synapseCounts.length')
    chev = c.center(f'.neuron-item[data-key="{key}"] .chev')
    c.click(chev[0], chev[1])
    c.wait_for("!!document.querySelector('.cell-panel')", 10)

    def tick(name: str, label: str, on: bool) -> None:
        js(c, """(() => { document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
            .forEach((e) => e.click());
            const s = [...document.querySelectorAll('.cell-panel .cell-section')]
              .find((x) => x.querySelector('.sec-name').textContent === %s);
            const l = s && [...s.querySelectorAll('label')].find((x) => x.textContent.trim() === %s);
            const b = l && l.querySelector('input'); if (b && b.checked !== %s) b.click(); })()"""
           % (json.dumps(name), json.dumps(label), 'true' if on else 'false'))

    tick('Synapses', 'Show synapses', True)
    shown = c.wait_for(f'{R}.synapses.has({k})', 60)
    c.settle(2)
    asked = js(c, count)
    r.check('Show synapses asks for each shown type once', bool(has) and shown and asked >= 1,
            (has, asked))
    tick('Skeleton', 'Show skeleton', True)
    c.wait_for(f'{R}.skeletons.has({k})', 60)
    c.settle(2)
    tick('Skeleton', 'Show skeleton', False)
    c.wait_for(f'!{R}.skeletons.has({k})', 30)
    c.settle(2)
    again = js(c, count)
    r.check('the skeleton shown and hidden draws the markers again without asking for them',
            again == asked, f'{asked} asks, then {again}')

    # Open: a workspace from a newer build is refused, and the cells on screen stay.
    js(c, """(() => { const input = document.getElementById('import-file'); const dt = new DataTransfer();
        const doc = { kind: 'sbfsem-workspace', version: 99, schema: 1, neurons: [] };
        dt.items.add(new File([JSON.stringify(doc)], 'newer.json', { type: 'application/json' }));
        input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    said = c.wait_for("document.body.innerText.includes('newer version of this site')", 10)
    r.check('a workspace from a newer build is refused with a reason, and the cell stays',
            bool(said) and js(c, f'{STATE}.neurons.has({k}) && {R}.meshes.has({k})') is True,
            js(c, "document.body.innerText.match(/newer.json[^\\n]*/)?.[0] ?? null"))


def flatten(c: Chrome, r: Report, ctx):
    r.start('flatten: Display → Flatten IPL 1:1 draws a cell on IPL depth, and gives it back')
    R = 'window.sbfsem.renderer'
    box = "document.getElementById('ctx-flatten')"
    status = "document.getElementById('status').textContent"
    boot(c, ctx.url)
    if not js(c, f'!!{box}'):
        r.check('the Display panel has Flatten IPL 1:1', False, 'no #ctx-flatten on this page')
        return
    r.check('Flatten IPL starts unticked, and can be ticked in this volume',
            js(c, f'{box}.checked') is False and js(c, f'{box}.disabled') is False)
    key = load(c, ctx.cell)
    k = json.dumps(key)
    thickness = js(c, "fetch('/api/volumes/%s/ipl-thickness').then((x) => x.json()).then((t) => t.normal_um.median)"
                   % ctx.source, wait=True)

    def span(layer: str):
        part = {'surface': f"{R}._meshPart({k}, 'surface')", 'skeleton': f'{R}.skeletons.get({k})',
                'rings': f'{R}.discs.get({k})', 'INL': f"{R}.context?.get('boundary:INL')",
                'GCL': f"{R}.context?.get('boundary:GCL')"}[layer]
        return js(c, f'({ZSPAN})({part})')

    def rings_drawn() -> bool:
        return bool(js(c, f'{R}.discs.has({k}) && {R}.discs.get({k}).visible'))

    def tick(ident: str, on: bool) -> None:
        js(c, """(() => { const b = document.getElementById(%s); b.checked = %s;
            b.dispatchEvent(new Event('change', { bubbles: true })); })()""" % (json.dumps(ident), json.dumps(on)))

    def flat_to(on: bool, why: str = '') -> bool:
        """Tick or untick Flatten IPL (or do `why`, a script that turns it off) and wait for every cell drawn."""
        js(c, "document.getElementById('status').textContent = ''")
        if why:
            js(c, why)
        else:
            tick('ctx-flatten', on)
        done = c.wait_for(f"{status}.includes(%s)" % json.dumps('IPL flattened' if on else 'IPL no longer flattened'),
                          240)
        c.settle(3)
        return done

    def exported() -> dict | None:
        js(c, CATCH_EXPORTS)
        if not menu_item(c, key, 'Wavefront OBJ (.obj)') or not c.wait_for('window.__exports.length > 0', 30):
            return None
        got = js(c, 'window.__exports[0]')
        query = urllib.parse.parse_qs(urllib.parse.urlsplit(got['path']).query)
        return {'filename': got['filename'], 'query': {q: v[0] for q, v in query.items()}}

    # The cell's rings and skeleton from its panel, and the volume's INL and GCL sheets.
    chev = c.center(f'.neuron-item[data-key="{key}"] .chev')
    c.click(chev[0], chev[1])
    c.wait_for("!!document.querySelector('.cell-panel')", 10)
    for name in ('Annotations', 'Skeleton'):
        js(c, """(() => { document.querySelectorAll('.cell-panel .section-head[aria-expanded="false"]')
            .forEach((e) => e.click()); const s = [...document.querySelectorAll('.cell-panel .cell-section')]
            .find((x) => x.querySelector('.sec-name').textContent === %s);
            const b = s && s.querySelector('input[type=checkbox]'); if (b && !b.checked) b.click(); })()"""
           % json.dumps(name))
        time.sleep(0.6)
    js(c, "document.getElementById('bar-display').click()")
    tick('ctx-inl', True)
    tick('ctx-gcl', True)
    ready = c.wait_for(f"{R}.discs.has({k}) && {R}.skeletons.has({k}) && !!{R}.context"
                       f" && {R}.context.has('boundary:INL') && {R}.context.has('boundary:GCL')", 90)
    c.settle(3)
    if not ready:
        r.check('the rings, skeleton and both boundary sheets are drawn before flattening', False,
                js(c, f"[{R}.discs.has({k}), {R}.skeletons.has({k}), [...({R}.context?.keys() ?? [])]]"))
        return
    before = {layer: span(layer) for layer in ('surface', 'skeleton', 'INL', 'GCL')}
    r.check('unflattened, the INL sheet follows the retina: its Z spans more than 1 µm',
            before['INL']['max'] - before['INL']['min'] > 1, before['INL'])
    plain = exported()
    r.check('unflattened, Export → OBJ asks for the cell as Viking has it',
            plain is not None and plain['filename'] == f'c{ctx.cell}.obj' and 'ipl_flatten' not in plain['query'],
            plain)

    # Flattened.
    r.check('ticking Flatten IPL draws every cell again', flat_to(True), js(c, status))
    note = js(c, "(() => { const n = document.getElementById('ctx-flatten-note');"
                 " return n.hidden ? null : n.textContent; })()") or ''
    r.check(f'the note under the box gives the volume\'s median thickness ({thickness:.2f} µm)',
            f'GCL at Z = {thickness:.2f} µm' in note, note)
    flat = {layer: span(layer) for layer in ('surface', 'skeleton', 'INL', 'GCL')}
    inl, gcl = flat['INL'], flat['GCL']
    r.check('the INL sheet lies flat at Z = 0', inl and max(abs(inl['min']), abs(inl['max'])) < 1e-3, inl)
    r.check(f'the GCL sheet lies flat at Z = {thickness:.4f} µm, the median thickness',
            gcl and max(abs(gcl['min'] - thickness), abs(gcl['max'] - thickness)) < 1e-3, gcl)

    def moved(a, b) -> bool:
        return bool(a and b) and max(abs(a['min'] - b['min']), abs(a['max'] - b['max'])) > 1

    # c943 lies past the INL, at -50 to -39 µm: its depth, not the IPL's 0 to the thickness.
    for layer in ('surface', 'skeleton'):
        now, was = flat[layer], before[layer]
        r.check(f'the {layer}\'s Z range moves by more than 1 µm, its X and Y to the bit where they were (1:1)',
                moved(now, was) and now['n'] == was['n'] and (now['x'], now['y']) == (was['x'], was['y']),
                (was, now))
    r.check('the rings are not drawn while flattened', not rings_drawn())

    # A click on the flattened surface: its depth, and no Viking place.
    spot = js(c, f'({SURFACE_SPOT})({k})')
    if spot:
        c.click(spot['x'], spot['y'])
        c.wait_for("document.getElementById('pick-text').textContent.includes('from the INL')", 10)
        text = js(c, "document.getElementById('pick-text').textContent")
        viking = js(c, "document.getElementById('pick-viking').textContent")
        found = [float(x) for x in re.findall(r'depth (-?\d+\.\d+) µm from the INL', text)]
        r.check('a click on the flattened surface writes its depth from the INL, in µm',
                len(found) == 1 and abs(found[0] - spot['z']) < 0.006, (text, spot))
        r.check('and no Viking place', viking == 'Viking — (the IPL is flattened)', viking)
    else:
        r.skip('a click on the flattened surface writes its depth', 'no point of the canvas has the surface first')
    got = exported()
    tag = None
    if got:
        m = re.fullmatch(r'c%d-ipl-flat-(\d+(?:\.\d+)?)um\.obj' % ctx.cell, got['filename'])
        tag = float(m.group(1)) if m else None
    r.check('Export → OBJ asks for the flattened surface, by its depth method',
            got is not None and got['query'].get('ipl_flatten') == 'true' and bool(got['query'].get('ipl_method')),
            got)
    r.check(f'and names the file -ipl-flat-<µm>um.obj, the µm the thickness ({thickness:.4f})',
            tag is not None and abs(tag - thickness) < 1e-4, got and got['filename'])

    # Unflattened: everything back as it was, to the bit.  The boundary sheets held back 6 s, as a busy
    # server answers: production said "IPL no longer flattened" while they still lay flat (2.109.1).
    js(c, """window.__slowSheets = window.fetch; window.fetch = (u, ...a) => (/\\/boundary\\/(INL|GCL)\\/mesh/.test(String(u))
        ? new Promise((done) => setTimeout(done, 6000)).then(() => window.__slowSheets(u, ...a))
        : window.__slowSheets(u, ...a));""")
    r.check('unticking it draws every cell again', flat_to(False), js(c, status))
    js(c, 'window.fetch = window.__slowSheets')
    back = {layer: span(layer) for layer in ('surface', 'skeleton', 'INL', 'GCL')}
    for layer in ('surface', 'skeleton', 'INL', 'GCL'):
        r.check(f'unticked, the {layer}\'s Z come back exactly', back[layer] == before[layer],
                (before[layer], back[layer]))
    r.check('and the rings are drawn again', rings_drawn())
    r.check('and the note is hidden', js(c, "document.getElementById('ctx-flatten-note').hidden") is True)
    again = exported()
    r.check('and Export → OBJ asks for the cell as Viking has it again',
            again is not None and again['filename'] == f'c{ctx.cell}.obj' and 'ipl_flatten' not in again['query'],
            again)

    # A reload (2.124.0): Flatten IPL is kept per volume, as Flip Z is, so a page reloaded
    # flattened comes back flattened, Restore included.  Off at every load before 2.122.0.
    flat_to(True)
    flat_span = span('surface')
    kept = js(c, "JSON.parse(localStorage.getItem('sbfsem:volume-display') || '{}')[%s]" % json.dumps(ctx.source))
    r.check('ticked by hand, it is kept for the volume', (kept or {}).get('ipl_flatten') is True, kept)
    time.sleep(1.0)
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    r.check('after a reload of a flattened page the box is still ticked, before Restore', js(c, f'{box}.checked') is True)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for(f'{R}.meshes.has({k})', 240)
    c.settle(3)
    r.check('and after it, the cell restored flattened',
            js(c, f'{box}.checked') is True and span('surface') == flat_span,
            (js(c, f'{box}.checked'), flat_span, span('surface')))
    r.check('unticked, the cell is in its own Z again', flat_to(False) and span('surface') == before['surface'])
    kept = js(c, "JSON.parse(localStorage.getItem('sbfsem:volume-display') || '{}')[%s]" % json.dumps(ctx.source))
    r.check('and it is kept off for the volume', (kept or {}).get('ipl_flatten') is False, kept)

    # A volume with no IPL boundary markers: the box is greyed, with why.
    has_cped = js(c, "[...document.getElementById('volume').options].some((o) => o.value === 'NeitzCped')")
    if has_cped:
        js(c, """(() => { const v = document.getElementById('volume'); v.value = 'NeitzCped';
            v.dispatchEvent(new Event('change', { bubbles: true })); })()""")
        c.settle(3)
        field = js(c, """(() => { const f = document.getElementById('ctx-flatten-field');
            return { disabled: document.getElementById('ctx-flatten').disabled, inert: f.classList.contains('inert'),
              title: f.dataset.help }; })()""")
        r.check('in Cped the box is disabled, saying it has no IPL boundary markers',
                field['disabled'] is True and field['inert'] and 'no IPL boundary markers' in field['title'], field)
        js(c, """(() => { const v = document.getElementById('volume'); v.value = %s;
            v.dispatchEvent(new Event('change', { bubbles: true })); })()""" % json.dumps(ctx.source))
        c.settle(3)
        r.check('and back in this volume it can be ticked again', js(c, f'{box}.disabled') is False)
    else:
        r.skip('in Cped the box is disabled', 'NeitzCped is not in this server\'s volume list')


# -- pivot ------------------------------------------------------------------------------------

#: Where a point of the scene's frame is drawn: page pixels, its depth along the view, and whether it
#: is inside the picture (and in front of a perspective camera).
PROJECT = """((p) => { const R = window.sbfsem.renderer; const v = R.controls.target.clone().set(p[0], p[1], p[2]);
  const d = v.clone().sub(R.camera.position).dot(R.camera.getWorldDirection(v.clone()));
  v.project(R.camera); const b = R.webgl.domElement.getBoundingClientRect();
  return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height, depth: d,
           inside: Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && (R.camera.isOrthographicCamera || d > 0) }; })"""

#: A thin process: a surface hit with nothing drawn 8 px either side, the nearest found to `frac` of the
#: way from the middle of the picture to its right edge (`{ x, y, p }`, p in the scene's frame).
THIN_SPOT = """((frac) => { const R = window.sbfsem.renderer; const canvas = R.webgl.domElement;
  const b = canvas.getBoundingClientRect(); const cx = b.left + b.width / 2 + frac * b.width / 2;
  const cy = b.top + b.height / 2; const hit = (x, y) => R._hitsAt(x, y)[0];
  for (let ring = 0; ring < 60; ring++) {
    const n = Math.max(1, ring * 6);
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n, x = cx + ring * 8 * Math.cos(a), y = cy + ring * 8 * Math.sin(a);
      if (x < b.left + 40 || x > b.right - 160 || y < b.top + 60 || y > b.bottom - 40) continue;
      if (document.elementFromPoint(x, y) !== canvas) continue;
      const h = hit(x, y);
      if (h && !hit(x - 8, y) && !hit(x + 8, y)) return { x, y, p: h.point.toArray() };
    }
  }
  return null; })"""


def pivot(c: Chrome, r: Report, ctx):
    r.start('pivot: the point turns pivot about (P, the Pivot box, the right click), and a drag measuring its depth')
    R = 'window.sbfsem.renderer'
    boot(c, ctx.url)
    key = load(c, ctx.cell)
    # The surface alone: the rings a first load draws (2.103.0) are hit where the wheel and THIN_SPOT look
    # for empty space and a thin process (2.109.1).
    r.check('the cell\'s annotations hidden, so the surface is what the pointer meets', hide_annotations(c, key))
    status = "document.getElementById('status').textContent"

    def box() -> list[float]:
        return js(c, f"(() => {{ const b = {R}.webgl.domElement.getBoundingClientRect();"
                     " return [b.left, b.top, b.width, b.height]; })()")

    def at(point: list[float]) -> dict:
        return js(c, f'({PROJECT})({json.dumps(point)})')

    def still() -> None:
        """Until the camera stops moving (a glide, damping)."""
        last = js(c, f'{R}.cameraState()')
        for _ in range(60):
            time.sleep(0.1)
            now = js(c, f'{R}.cameraState()')
            if now == last:
                return
            last = now

    def wheel(x: float, y: float, dy: int) -> None:
        c.send('Input.dispatchMouseEvent', type='mouseWheel', x=x, y=y, deltaX=0, deltaY=dy)
        time.sleep(0.03)

    def drag(x0: float, y0: float, dx: float, dy: float = 0, mods: int = 0, button: str = 'left') -> None:
        """A real drag of the mouse, `mods` held (check_dropdowns' ALT, CTRL, META, SHIFT)."""
        held = 1 if button == 'left' else 2
        mouse = lambda kind, x, y, b, **k: c.send(  # noqa: E731
            'Input.dispatchMouseEvent', type=kind, x=x, y=y, button=button, buttons=b, modifiers=mods, **k)
        mouse('mouseMoved', x0, y0, 0)
        mouse('mousePressed', x0, y0, held, clickCount=1)
        for i in range(1, 21):
            mouse('mouseMoved', x0 + dx * i / 20, y0 + dy * i / 20, held)
            time.sleep(0.01)
        mouse('mouseReleased', x0 + dx, y0 + dy, 0, clickCount=1)
        still()

    def pivot_at() -> list[float] | None:
        return js(c, f'{R}.pivotPoint()')

    def ui() -> dict:
        return js(c, """(() => { const b = document.getElementById('pivot-toggle');
            const chip = document.getElementById('pivot-chip'); const mark = document.querySelector('.pivot-mark');
            const m = mark.getBoundingClientRect();
            return { checked: b.checked, indeterminate: b.indeterminate, chip: !chip.hidden,
                     mark: mark.hidden ? null : [m.left + m.width / 2, m.top + m.height / 2],
                     armed: window.sbfsem.renderer.webgl.domElement.classList.contains('pivot-armed') }; })()""")

    def press_p(x: float, y: float) -> None:
        c.move(x, y)
        js(c, f'{R}.webgl.domElement.focus()')
        c.key('p')
        c.settle(2)

    def zoom_onto(point: list[float], stop_um: float = 3.0) -> dict:
        """Wheel in with the pointer kept on `point` until it is `stop_um` away (or 0.004 um a pixel)."""
        for _ in range(200):
            now = at(point)
            if (not now['inside'] or now['depth'] <= stop_um
                    or js(c, f'{R}.umPerPixelAt({json.dumps(point)})') < 0.004):
                break
            wheel(now['x'], now['y'], -100)
        still()
        return at(point)

    def gap(a: dict, b: dict) -> float:
        return math.hypot(a['x'] - b['x'], a['y'] - b['y'])

    b = box()
    low = (b[0] + b[2] / 2, b[1] + b[3] * 0.82)        # where the drags start: below the cell, mostly empty

    # -- a whole-cell view turns about where Reset view put the pivot -----------------------
    js(c, f'{R}.resetView()')
    still()
    reset = js(c, f'{R}.controls.target.toArray()')
    c.press(*low)
    c.release(*low)
    still()
    kept = js(c, f'{R}.controls.target.toArray()')
    r.check('Reset view, then a press to turn: the pivot is where Reset view put it',
            math.dist(reset, kept) <= 1e-9, (reset, kept))

    # -- zoomed in with the pointer still over empty space, a drag measures the depth again --------
    spot = js(c, f'({THIN_SPOT})(0)')
    r.check('a thin process near the middle', bool(spot), spot)
    if not spot:
        return
    process = spot['p']
    # Held still beside it, as a person zooming past it, where the pointer meets nothing: 80 px to its
    # right had more of c943 under it on production, whose volume settings draw it otherwise (2.109.1).
    x, y = js(c, """((sx, sy) => { const R = window.sbfsem.renderer; const canvas = R.webgl.domElement;
        for (const [dx, dy] of [[80, 0], [-80, 0], [0, 80], [0, -80], [120, 0], [-120, 0], [80, 80], [-80, -80],
                                [80, -80], [-80, 80], [0, 120], [0, -120]]) {
          const x = sx + dx, y = sy + dy;
          if (document.elementFromPoint(x, y) === canvas && !R._hitsAt(x, y).length) return [x, y];
        }
        return [sx + 80, sy]; })(%s, %s)""" % (spot['x'], spot['y']))
    for _ in range(160):
        wheel(x, y, -100)
        now = at(process)
        if (not now['inside'] or now['depth'] <= 1.0 or abs(now['x'] - (b[0] + b[2] / 2)) > 0.6 * b[2] / 2
                or js(c, f'{R}.umPerPixelAt({json.dumps(process)})') < 0.004):
            break
    still()
    before = at(process)
    behind = js(c, """((p) => { const R = window.sbfsem.renderer; const f = R.camera.getWorldDirection(R.camera.position.clone());
        const t = R.controls.target.clone().sub(R.camera.position).dot(f);
        return t - R.controls.target.clone().set(p[0], p[1], p[2]).sub(R.camera.position).dot(f); })(%s)""" % json.dumps(process))
    r.check('the wheel over empty space left the pivot well behind the process (the setup)',
            before['inside'] and behind > 5, f"{behind:.1f} um behind, the process {before['depth']:.2f} um away")
    drag(*low, 60)
    after = at(process)
    moved = gap(before, after)
    r.check('a 60 px drag keeps the process in the picture (1,561 px off it before 2.34.0)',
            after['inside'] and moved < b[2] / 4, f'{moved:.0f} px')

    # -- P on a process away from the middle ------------------------------------------------------
    js(c, f'{R}.resetView()')
    still()
    spot = js(c, f'({THIN_SPOT})(0.6)')
    r.check('a thin process toward the right of the picture', bool(spot), spot)
    if not spot:
        return
    process = spot['p']
    here = zoom_onto(process)
    press_p(here['x'], here['y'])
    point = pivot_at()
    shown = ui()
    r.check('P over it sets the pivot', point is not None, js(c, status))
    if point is None:
        return
    picture = js(c, f'{R}.umPerPixelAt({json.dumps(point)})') * b[3]
    r.check('on the process: the middle of its annotation, within a quarter of the picture',
            math.dist(point, process) <= 0.25 * picture, f'{math.dist(point, process):.3f} of {picture:.2f} um')
    r.check('the Pivot box is ticked and the label under the cube shown',
            shown['checked'] and not shown['indeterminate'] and shown['chip'], shown)
    p0 = at(point)
    r.check('the ring is drawn on the point', shown['mark'] is not None
            and math.hypot(shown['mark'][0] - p0['x'], shown['mark'][1] - p0['y']) <= 2, (shown['mark'], p0))
    r.check('and the status line says how to turn it off', 'P, Esc or the label' in js(c, status), js(c, status))
    r.check('the label sits under the view cube', js(c, """(() => {
        const a = document.getElementById('pivot-chip').getBoundingClientRect();
        const v = document.querySelector('.viewcube').getBoundingClientRect();
        return a.top >= v.bottom - 1 && a.right <= v.right + 8 && a.right >= v.left; })()"""))

    turns = [
        ('a plain drag', lambda: drag(*low, 60)),
        ('a Shift-drag (roll)', lambda: drag(*low, 60, mods=SHIFT)),
        ('a Ctrl-drag (pitch)', lambda: drag(*low, 0, -60, mods=CTRL)),
        ('an Alt-drag (yaw)', lambda: drag(*low, 60, mods=ALT)),
        ('the arrow keys', lambda: (js(c, f'{R}.webgl.domElement.focus()'), c.key('ArrowLeft'), c.key('ArrowUp'),
                                    still())),
        ('q', lambda: (js(c, f'{R}.webgl.domElement.focus()'), c.key('q'), still())),
        ('a view cube turn', lambda: (js(c, f'{R}.turnTo([0, -1, 0], [0, 0, 1])', wait=True), still())),
        ('the XY1 button', lambda: (js(c, "document.querySelector('[data-viewpoint=\"xy1\"]').click()"), still())),
        ('a drag on the view cube', lambda: (js(c, f'{R}.spinBy(0.4, 0.2)'), js(c, f'{R}.endSpin()'), still())),
    ]
    for name, turn in turns:
        start = at(point)
        surface = at(process)
        turn()
        js(c, "document.getElementById('ctx-menu')?.remove()")
        now = pivot_at()
        if now is None:
            r.check(f'{name} keeps the pivot', False, js(c, status))
            return
        end = at(now)
        r.check(f'{name} turns about it: the point stays at its pixel',
                gap(start, end) <= 1.5 and math.dist(now, point) <= 1e-6,
                f'{gap(start, end):.2f} px; the process surface {gap(surface, at(process)):.0f} px')

    # -- what lets go, and what does not ------------------------------------------------------------
    here = at(point)
    for _ in range(6):
        wheel(here['x'], here['y'], -100)
    still()
    r.check('zooming in keeps it', pivot_at() is not None)
    set_scale = js(c, f'{R}._pivot.umPerPixel')
    ratio_before = None
    for _ in range(80):
        if pivot_at() is None:
            break
        ratio_before = js(c, f'{R}.umPerPixelAt({json.dumps(point)})') / set_scale
        here = at(point)
        wheel(here['x'], here['y'], 100)
        c.settle(2)
    r.check('zooming out past 4x the scale it was set at lets go', pivot_at() is None
            and 3.6 <= (ratio_before or 0) <= 4.0, f'last held at {ratio_before:.2f}x')
    shown = ui()
    r.check('the box unticked, the label and ring gone, the status line says why',
            not shown['checked'] and not shown['chip'] and shown['mark'] is None
            and 'zoomed out past 4×' in js(c, status), (shown, js(c, status)))

    def set_again() -> bool:
        js(c, f'{R}.resetView()')
        still()
        here = at(process)
        if not here['inside']:
            return False
        press_p(here['x'], here['y'])
        return pivot_at() is not None

    set_again()
    here = at(js(c, f'{R}.pivotPoint()') or process)
    drag(b[0] + b[2] / 2, b[1] + b[3] / 2, -b[2] * 0.6 if here['x'] > b[0] + b[2] / 2 else b[2] * 0.6,
         button='right')
    drag(b[0] + b[2] / 2, b[1] + b[3] / 2, -b[2] * 0.6 if here['x'] > b[0] + b[2] / 2 else b[2] * 0.6,
         button='right')
    r.check('a pan that takes the point out of the picture lets go',
            pivot_at() is None and 'left the picture' in js(c, status), js(c, status))

    set_again()
    js(c, f'{R}.webgl.domElement.focus()')
    c.key('p')
    c.settle(2)
    r.check('P again lets go', pivot_at() is None and 'middle of the view again' in js(c, status), js(c, status))
    set_again()
    c.key('Escape')
    c.settle(2)
    r.check('so does Esc', pivot_at() is None)
    set_again()
    chip = js(c, "(() => { const b = document.getElementById('pivot-chip').getBoundingClientRect();"
                 " return [b.left + b.width / 2, b.top + b.height / 2]; })()")
    c.click(*chip)
    r.check('and a click on the label', pivot_at() is None)
    set_again()
    js(c, "document.getElementById('reset-view').click()")
    c.settle(2)
    r.check('and Reset view', pivot_at() is None and 'Reset view' in js(c, status), js(c, status))
    set_again()
    js(c, f'{R}.setStyle({json.dumps(key)}, {{ visible: false }})')
    c.settle(3)
    r.check('and hiding its cell', pivot_at() is None and 'no longer drawn' in js(c, status), js(c, status))
    js(c, f'{R}.setStyle({json.dumps(key)}, {{ visible: true }})')
    c.settle(2)
    set_again()
    turned = js(c, f'{R}.pivotPoint()')
    js(c, """(() => { const b = document.getElementById('opt-flipz'); b.checked = true;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(3)
    flipped = pivot_at()
    r.check('Flip Z carries it with the cell (or lets go if that takes it out of the picture)',
            (flipped is not None and math.dist(flipped, [turned[0], turned[1], -turned[2]]) <= 1e-6)
            or (flipped is None and 'left the picture' in js(c, status)), (turned, flipped))
    js(c, """(() => { const b = document.getElementById('opt-flipz'); b.checked = false;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(3)

    # -- the Pivot box: a click says where ----------------------------------------------------------
    js(c, f'{R}.clearPivot()')
    js(c, f'{R}.resetView()')
    still()
    js(c, """(() => { const b = document.getElementById('pivot-toggle'); b.checked = true;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    shown = ui()
    r.check('ticking Pivot waits for a click: crosshair, the box half-ticked, the status line says so',
            shown['armed'] and shown['indeterminate'] and 'Click the point' in js(c, status), (shown, js(c, status)))
    empty = (b[0] + 30, b[1] + b[3] - 30)
    c.click(*empty)
    r.check('a click on nothing keeps waiting', js(c, f'{R}.pivotArmed') and pivot_at() is None, js(c, status))
    here = at(process)
    c.click(here['x'], here['y'])
    r.check('a click on a cell sets the pivot there', pivot_at() is not None and not ui()['armed'])
    js(c, """(() => { const b = document.getElementById('pivot-toggle'); b.checked = false;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.settle(2)
    r.check('unticking lets go', pivot_at() is None)
    js(c, """(() => { const b = document.getElementById('pivot-toggle'); b.checked = true;
        b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
    c.key('Escape')
    c.settle(2)
    r.check('Esc stops waiting', not js(c, f'{R}.pivotArmed') and not ui()['checked'])

    # -- the right click --------------------------------------------------------------------------
    def right_click(x: float, y: float) -> list[str]:
        c.press(x, y, 'right')
        c.release(x, y, 'right')
        c.settle(2)
        return js(c, "[...document.querySelectorAll('#ctx-menu .ctx-item')].map((e) => e.textContent.trim())") or []

    def choose(label: str) -> bool:
        return bool(js(c, """(() => { const item = [...document.querySelectorAll('#ctx-menu .ctx-item')]
            .find((e) => e.textContent.trim() === %s); if (!item) return false; item.click(); return true; })()"""
                       % json.dumps(label)))

    here = at(process)
    items = right_click(here['x'], here['y'])
    r.check('a cell\'s right-click menu offers Rotate about this point (P)',
            'Rotate about this point (P)' in items, items)
    choose('Rotate about this point (P)')
    c.settle(2)
    r.check('which sets the pivot', pivot_at() is not None)
    items = right_click(here['x'], here['y'])
    r.check('and then offers to turn about the middle again',
            'Rotate about the middle of the view again (P)' in items, items)
    choose('Rotate about the middle of the view again (P)')
    c.settle(2)
    r.check('which lets go', pivot_at() is None)

    # -- the page's alone ---------------------------------------------------------------------------
    set_again()
    js(c, f'{R}.webgl.domElement.focus()')
    c.key('ArrowLeft')                                 # a turn saves the session
    time.sleep(1.0)
    stored = js(c, "localStorage.getItem('sbfsem.session.v1') || ''")
    r.check('the session stored in the browser says nothing of it', 'pivot' not in stored.lower())
    boot(c, ctx.url, keep=True)
    c.wait_for("!document.getElementById('restore-banner').hidden", 30)
    js(c, "document.getElementById('restore-yes').click()")
    c.wait_for(f'{R}.meshes.size === 1', 240)
    c.settle(3)
    r.check('a reload and Restore start without it', pivot_at() is None and not ui()['checked'])

    # -- Flatten IPL moves every cell -------------------------------------------------------------
    if js(c, "!!document.getElementById('ctx-flatten') && !document.getElementById('ctx-flatten').disabled"):
        set_again()
        js(c, """(() => { const b = document.getElementById('ctx-flatten'); b.checked = true;
            b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
        c.wait_for(f"{status}.includes('IPL flattened')", 240)
        r.check('Flatten IPL lets go', pivot_at() is None)
        js(c, """(() => { const b = document.getElementById('ctx-flatten'); b.checked = false;
            b.dispatchEvent(new Event('change', { bubbles: true })); })()""")
        c.wait_for(f"{status}.includes('IPL no longer flattened')", 240)


#: PROJECT and THIN_SPOT for any renderer, given as the first argument (a Render compare pane's).
PROJECT_IN = PROJECT.replace('((p) => { const R = window.sbfsem.renderer;', '((R, p) => {', 1)
THIN_SPOT_IN = THIN_SPOT.replace('((frac) => { const R = window.sbfsem.renderer;', '((R, frac) => {', 1)
assert PROJECT_IN != PROJECT and THIN_SPOT_IN != THIN_SPOT, 'PROJECT or THIN_SPOT changed: make the pane versions again'


def comparepivot(c: Chrome, r: Report, ctx):
    r.start('comparepivot: the pivot point in Render compare panes (P, the right click), Sync cameras on and off')
    boot(c, ctx.url)
    load(c, ctx.cell)
    _compare_tab(c, 2)
    _click_js(c, "document.getElementById('compare-build')")
    drawn = f'{COMPARE}.panes.every((p) => !p.renderer.bounds.isEmpty()) && !{COMPARE}.running'
    if not c.wait_for(drawn, 600):
        r.check('both panes are built', False)
        return
    c.settle(3)
    status = "document.getElementById('compare-status').textContent"
    panes = (0, 1)

    def R(i: int) -> str:
        return f'{COMPARE}.panes[{i}].renderer'

    def box(i: int) -> list[float]:
        return js(c, f"(() => {{ const b = {R(i)}.webgl.domElement.getBoundingClientRect();"
                     " return [b.left, b.top, b.width, b.height]; })()")

    def at(i: int, point: list[float]) -> dict:
        return js(c, f'({PROJECT_IN})({R(i)}, {json.dumps(point)})')

    def still() -> None:
        """Until no pane's camera moves (a glide, damping, Sync copying)."""
        ask = f'JSON.stringify({COMPARE}.panes.map((p) => p.renderer.cameraState()))'
        last = js(c, ask)
        for _ in range(60):
            time.sleep(0.1)
            now = js(c, ask)
            if now == last:
                return
            last = now

    def wheel(x: float, y: float, dy: int) -> None:
        c.send('Input.dispatchMouseEvent', type='mouseWheel', x=x, y=y, deltaX=0, deltaY=dy)
        time.sleep(0.03)

    def drag(x0: float, y0: float, dx: float, dy: float = 0, mods: int = 0) -> None:
        mouse = lambda kind, x, y, b, **k: c.send(  # noqa: E731
            'Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left', buttons=b, modifiers=mods, **k)
        mouse('mouseMoved', x0, y0, 0)
        mouse('mousePressed', x0, y0, 1, clickCount=1)
        for k in range(1, 21):
            mouse('mouseMoved', x0 + dx * k / 20, y0 + dy * k / 20, 1)
            time.sleep(0.01)
        mouse('mouseReleased', x0 + dx, y0 + dy, 0, clickCount=1)
        still()

    def low(i: int) -> tuple[float, float]:
        """Where a drag in pane `i` starts: below the middle, clear of the cube and the headers."""
        b = box(i)
        return b[0] + b[2] / 2, b[1] + b[3] * 0.82

    def pivots() -> list:
        return js(c, f'{COMPARE}.panes.map((p) => p.renderer.pivotPoint())')

    def marks() -> list:
        return js(c, f"""{COMPARE}.panes.map((p) => {{ const m = p.viewport.querySelector('.pivot-mark');
            if (!m || m.hidden) return null; const b = m.getBoundingClientRect();
            return [b.left + b.width / 2, b.top + b.height / 2]; }})""")

    def chip() -> dict:
        return js(c, f"""(() => {{ const v = {COMPARE}; const chip = v.pivotChip;
            if (!chip || chip.hidden) return {{ shown: false }};
            const a = chip.getBoundingClientRect(); const cube = v.viewCube.root.getBoundingClientRect();
            const host = v.panes.findIndex((p) => chip.parentElement === p.viewport);
            return {{ shown: true, text: chip.textContent, host,
                      under: a.top >= cube.bottom - 1 && a.right <= cube.right + 8 && a.right >= cube.left,
                      xy: [a.left + a.width / 2, a.top + a.height / 2] }}; }})()""")

    def press_p(i: int, x: float, y: float, sets: bool = True) -> None:
        """P with the pointer at (x, y) over pane `i` and the keyboard on its canvas; `sets`: wait for a pivot."""
        c.move(x, y)
        js(c, f'{R(i)}.webgl.domElement.focus()')
        c.key('p')
        if sets:
            c.wait_for(f'{R(i)}.pivotPoint() !== null', 10)
        c.settle(3)

    def zoom_onto(i: int, point: list[float], stop_um: float = 3.0) -> dict:
        for _ in range(200):
            now = at(i, point)
            if (not now['inside'] or now['depth'] <= stop_um
                    or js(c, f'{R(i)}.umPerPixelAt({json.dumps(point)})') < 0.004):
                break
            wheel(now['x'], now['y'], -100)
        still()
        return at(i, point)

    def gap(a: dict, b: dict) -> float:
        return math.hypot(a['x'] - b['x'], a['y'] - b['y'])

    def cube_at(region: list[int]) -> tuple[float, float]:
        return tuple(js(c, """(async () => {
            const m = await import('/static/js/viewcube.js'); const cube = %s.viewCube;
            const b = cube.stage.getBoundingClientRect();
            const [x, y] = m.project(cube.view.viewFrame(), %s);
            return [b.left + b.width / 2 + x, b.top + b.height / 2 + y]; })()"""
                        % (COMPARE, json.dumps([0.8 * v for v in region])), wait=True))

    def double(x: float, y: float) -> None:
        c.move(x, y)
        for count in (1, 2):
            c.send('Input.dispatchMouseEvent', type='mousePressed', x=x, y=y, button='left', buttons=1,
                   clickCount=count)
            c.send('Input.dispatchMouseEvent', type='mouseReleased', x=x, y=y, button='left', buttons=0,
                   clickCount=count)
        still()

    def cube_drag() -> None:
        x, y = cube_at([0, 0, 0])
        c.press(x, y)
        for k in range(1, 21):
            c.move(x - k * 2, y + k, buttons=1)
            time.sleep(0.02)
        c.release(x - 40, y + 20)
        c.wait_for(f'{COMPARE}.panes.every((p) => !p.renderer._spin.yaw && !p.renderer._spin.pitch)', 10)
        still()

    def keeps(name: str, turn) -> bool:
        """Each pane that turns about a point keeps it at its pixel through `turn`, and keeps the point."""
        held = pivots()
        start = {i: at(i, held[i]) for i in panes if held[i]}
        turn()
        js(c, "document.getElementById('ctx-menu')?.remove()")
        now = pivots()
        moved = {i: gap(start[i], at(i, now[i])) if now[i] else None for i in start}
        same = all(now[i] and math.dist(now[i], held[i]) <= 1e-6 for i in start)
        ok = bool(start) and same and all(m is not None and m <= 1.5 for m in moved.values())
        r.check(f'{name}: the point stays at its pixel in each pane', ok,
                ', '.join(f'pane {i + 1} ' + ('let go' if m is None else f'{m:.2f} px') for i, m in moved.items()))
        return ok

    def right_click(i: int, x: float, y: float) -> list[str]:
        c.move(x, y)
        c.press(x, y, 'right')
        c.release(x, y, 'right')
        c.settle(2)
        return js(c, "[...document.querySelectorAll('#ctx-menu .ctx-item')].map((e) => e.textContent.trim())") or []

    def choose(label: str) -> bool:
        return bool(js(c, """(() => { const item = [...document.querySelectorAll('#ctx-menu .ctx-item')]
            .find((e) => e.textContent.trim() === %s); if (!item) return false; item.click(); return true; })()"""
                       % json.dumps(label)))

    def escape() -> None:
        # A CDP Escape stops this headless Chrome's frames (comparekeys), so it is dispatched.
        js(c, "(document.activeElement || document).dispatchEvent(new KeyboardEvent('keydown',"
              " { key: 'Escape', bubbles: true, cancelable: true }))")
        c.settle(2)

    r.check('Sync cameras is on to start with', js(c, "document.getElementById('compare-sync').checked"))
    r.check('the view cube is in pane 2', js(c, f'{COMPARE}.viewCube?.root.parentElement === {COMPARE}.panes[1].viewport'))

    # -- Sync cameras: P on a pane gives every pane the one pivot --------------------------------------
    js(c, f'{R(0)}.resetView(); {COMPARE}._syncFrom({COMPARE}.panes[0])')
    still()
    spot = js(c, f'({THIN_SPOT_IN})({R(0)}, 0.5)')
    r.check('a thin process toward the right of pane 1', bool(spot), spot)
    if not spot:
        return
    process = spot['p']
    here = zoom_onto(0, process)
    press_p(0, here['x'], here['y'])
    point = pivots()
    r.check('P over pane 1 sets the pivot, and Sync gives pane 2 the same point',
            point[0] is not None and point[1] is not None and math.dist(point[0], point[1]) <= 1e-9,
            (point, js(c, status)))
    if point[0] is None or point[1] is None:
        return
    point = point[0]
    picture = js(c, f'{R(0)}.umPerPixelAt({json.dumps(point)})') * box(0)[3]
    r.check('on the process: the middle of its annotation, within a quarter of the picture',
            math.dist(point, process) <= 0.25 * picture, f'{math.dist(point, process):.3f} of {picture:.2f} um')
    drawn_at = marks()
    r.check('a ring on the point in each pane', all(
        drawn_at[i] is not None and math.hypot(drawn_at[i][0] - at(i, point)['x'], drawn_at[i][1] - at(i, point)['y']) <= 2
        for i in panes), drawn_at)
    shown = chip()
    r.check('the label says so, under the view cube in pane 2',
            shown['shown'] and shown['text'].startswith('Rotating about a point') and shown['under']
            and shown['host'] == 1, shown)
    r.check('and the status line names every pane', 'Every pane rotates about the ringed point' in js(c, status),
            js(c, status))

    keeps('Sync on, a drag in pane 1', lambda: drag(*low(0), 60))
    keeps('Sync on, a drag in pane 2', lambda: drag(*low(1), -50, 30))
    keeps('Sync on, a Shift-drag (roll) in pane 2', lambda: drag(*low(1), 60, mods=SHIFT))
    keeps('Sync on, a view cube turn (an edge)', lambda: double(*cube_at([1, 0, 1])))
    keeps('Sync on, XY1 (the cube\'s +Z face)', lambda: double(*cube_at([0, 0, 1])))
    keeps('Sync on, a drag on the view cube', cube_drag)

    # -- the right click and P let go of it in every pane ---------------------------------------------
    where = at(1, point)
    items = right_click(1, where['x'], where['y'])
    r.check('a pane\'s right-click menu offers to turn about the middle again',
            'Rotate about the middle of the view again (P)' in items, items)
    choose('Rotate about the middle of the view again (P)')
    c.settle(2)
    r.check('which lets go in both panes', pivots() == [None, None] and not chip()['shown'], (pivots(), chip()))
    items = right_click(1, where['x'], where['y'])      # the same place, on the process
    r.check('and on the cell then offers Rotate about this point (P)', 'Rotate about this point (P)' in items,
            (items, where))
    choose('Rotate about this point (P)')
    c.wait_for(f'{R(1)}.pivotPoint() !== null', 10)
    c.settle(2)
    now = pivots()
    r.check('which sets it from pane 2 for both', now[0] is not None and now[1] is not None
            and math.dist(now[0], now[1]) <= 1e-9, now)
    if now[1] is None:
        return
    here = at(1, now[1])
    press_p(1, here['x'] + 5, here['y'], sets=False)
    r.check('P over pane 2 lets go in both', pivots() == [None, None]
            and 'middle of the view again' in js(c, status), (pivots(), js(c, status)))

    # -- without Sync cameras, each pane its own ------------------------------------------------------
    here = at(0, point)                                  # pane 1's pixel of the same point
    press_p(0, here['x'], here['y'])
    _click_js(c, "document.getElementById('compare-sync')")
    c.settle(2)
    held = pivots()
    r.check('Sync off: each pane keeps the pivot it had', not js(c, "document.getElementById('compare-sync').checked")
            and all(held) and math.dist(held[0], held[1]) <= 1e-9, held)
    js(c, f'{R(1)}.resetView()')
    still()
    now = pivots()
    r.check('Reset view in pane 2 lets go of its pivot alone', now[1] is None and now[0] is not None
            and math.dist(now[0], held[0]) <= 1e-9, now)
    other = js(c, f'({THIN_SPOT_IN})({R(1)}, -0.4)') or js(c, f'({THIN_SPOT_IN})({R(1)}, 0)')
    r.check('a thin process in pane 2, away from pane 1\'s', bool(other), other)
    if not other:
        return
    here = zoom_onto(1, other['p'])
    press_p(1, here['x'], here['y'])
    now = pivots()
    r.check('P over pane 2 sets its own pivot; pane 1 keeps its', now[1] is not None and now[0] is not None
            and math.dist(now[0], held[0]) <= 1e-9 and math.dist(now[0], now[1]) > 1.0, now)
    r.check('the label says every pane turns about a point', chip().get('text', '').startswith('Rotating about a point'),
            chip())
    camera_2 = js(c, f'JSON.stringify({R(1)}.cameraState())')
    keeps('Sync off, a drag in pane 1', lambda: drag(*low(0), 60))
    r.check('which leaves pane 2\'s camera alone', js(c, f'JSON.stringify({R(1)}.cameraState())') == camera_2)
    keeps('Sync off, a drag in pane 2', lambda: drag(*low(1), -60, 20))
    keeps('Sync off, a view cube turn (a corner): each pane about its own point', lambda: double(*cube_at([1, -1, 1])))
    keeps('Sync off, XY1 (the cube\'s +Z face)', lambda: double(*cube_at([0, 0, 1])))
    keeps('Sync off, a drag on the view cube', cube_drag)

    where = at(0, pivots()[0])
    press_p(0, where['x'] + 5, where['y'], sets=False)
    now = pivots()
    r.check('P over pane 1 lets go of pane 1\'s alone, and the label names pane 2',
            now[0] is None and now[1] is not None and chip().get('text', '').startswith('Pane 2 rotates about a point'),
            (now, chip()))
    escape()
    r.check('Esc lets go of every pane\'s, and the label goes', pivots() == [None, None] and not chip()['shown'],
            (pivots(), chip()))
    here = at(1, other['p'])
    press_p(1, here['x'], here['y'])
    shown = chip()
    if shown['shown']:
        c.click(*shown['xy'])
        c.settle(2)
    r.check('and so does a click on the label', shown['shown'] and pivots() == [None, None], (shown, pivots()))
    _click_js(c, "document.getElementById('compare-sync')")
    c.settle(2)


# -- download ---------------------------------------------------------------------------

def _page_module(c: Chrome, name: str, as_: str) -> bool:
    """Put the page's own instance of static/js/<name>, the one app.js imported, at window[as_]."""
    return bool(js(c, """(async () => {
        const url = performance.getEntriesByType('resource').map((e) => e.name)
          .find((n) => new URL(n).pathname === '/static/js/%s');
        if (!url) return false;
        window[%s] = await import(url);
        return true; })()""" % (name, json.dumps(as_)), wait=True))


def _mesh_polls(c: Chrome, since: int = 0) -> list[dict]:
    """The page's polls of /api/mesh-jobs/ seen by the DevTools Network domain after event `since`:
    each one's binary or not, seconds from its headers to its end, bytes, and why it failed."""
    polls: dict[str, dict] = {}
    for e in c.events[since:]:
        method, params = e.get('method', ''), e.get('params', {})
        rid = params.get('requestId')
        if method == 'Network.requestWillBeSent' and '/api/mesh-jobs/' in params['request']['url'] \
                and params['request'].get('method', 'GET') == 'GET':
            polls[rid] = {'url': params['request']['url'], 'sent': params['timestamp'], 'mime': '',
                          'headers': None, 'end': None, 'bytes': 0, 'failed': ''}
        elif rid in polls and method == 'Network.responseReceived':
            polls[rid].update(mime=params['response'].get('mimeType', ''), headers=params['timestamp'])
        elif rid in polls and method == 'Network.loadingFinished':
            polls[rid].update(end=params['timestamp'], bytes=params.get('encodedDataLength', 0))
        elif rid in polls and method == 'Network.loadingFailed':
            polls[rid].update(end=params['timestamp'], failed=params.get('errorText', 'failed'))
    out = list(polls.values())
    for poll in out:
        poll['binary'] = poll['mime'] == 'application/x-sbfsem-mesh'
        poll['seconds'] = round(poll['end'] - poll['headers'], 2) if poll['end'] and poll['headers'] else None
    return out


def download(c: Chrome, r: Report, ctx):
    r.start('download: a finished surface that takes longer than a poll\'s limit')
    boot(c, ctx.url)
    c.send('Network.enable')
    first = len(c.events)
    key = load(c, ctx.cell)
    r.check("the page's api module is the one app.js uses",
            _page_module(c, 'api.js', '__apiModule') and js(c, 'window.__apiModule.api === window.sbfsem.api'))
    finished = [p for p in _mesh_polls(c, first) if p['binary'] and p['end'] and not p['failed']]
    if not finished:
        r.check('the first build came down as binary', False, _mesh_polls(c, first)[-3:])
        return
    size = finished[-1]['bytes']
    # The c9025 case in miniature: 2 s for the answer to begin and for any pause in it, and a link
    # that carries the surface in about 7 s.
    js(c, """Object.assign(window.__apiModule.POLL_TIMING, { requestTimeout: 2000, stallTimeout: 2000 });
        window.__busy = []; window.__apiModule.onBusy((e) => window.__busy.push(e.message)); 0""")
    rate = max(1000, size // 7)
    c.send('Network.emulateNetworkConditions', offline=False, latency=20, downloadThroughput=rate,
           uploadThroughput=-1)
    base = js(c, f'{STATE}.neurons.get({json.dumps(key)}).render.tie_um')
    mark = len(c.events)
    js(c, 'window.__landed.length = 0')
    apply_tie(c, base + 1, key)
    landed = c.wait_for('window.__landed.some(([, t]) => t === %s)' % json.dumps(base + 1), 90)
    polls = _mesh_polls(c, mark)
    downloads = [p for p in polls if p['binary']]
    r.check('the surface lands', landed, polls[-4:])
    r.check('from one download, never cut off and asked for again',
            len(downloads) == 1 and not downloads[0]['failed'] and not any(p['failed'] for p in polls),
            [(p['bytes'], p['seconds'], p['failed']) for p in polls if p['binary'] or p['failed']])
    r.check('which took longer than the 2 s limit on a poll',
            bool(downloads) and (downloads[0]['seconds'] or 0) > 3, downloads[:1] and downloads[0]['seconds'])
    busy = js(c, 'window.__busy')
    said = [m for m in busy if re.search(r'build: downloading [\d.,]+ of [\d.,]+ (MB|kB)$', m)]
    r.check('the busy line says how far the download has got', len(said) >= 3, said[-3:] or busy[-6:])
    r.check('and is given back when it is done', said and busy.index(said[-1]) < len(busy) - 1
            and 'downloading' not in busy[-1], busy[-3:])

    # A download that stops part way.  Chrome's emulated network cannot stall one already flowing (new
    # conditions, offline included, hand it the rest at once), so the page's fetch passes the server's
    # first 300 kB of a surface through and then nothing: the page's own stall limit ends each try, the
    # tries run out, and the message says the surface was built.
    c.send('Network.emulateNetworkConditions', offline=False, latency=0, downloadThroughput=-1,
           uploadThroughput=-1)
    js(c, """(() => {
        Object.assign(window.__apiModule.POLL_TIMING, { giveUp: 3000, downloadTries: 3 });
        window.__stallAfter = 300000;
        window.__tries = [];
        const real = window.__realFetch = window.fetch;
        window.fetch = async (url, options = {}) => {
          const response = await real(url, options);
          const type = response.headers.get('content-type') || '';
          if (window.__stallAfter == null || !String(url).includes('/api/mesh-jobs/')
              || !type.startsWith('application/x-sbfsem-mesh')) return response;
          const reader = response.body.getReader();
          const tried = { sent: 0, ended: '' };
          window.__tries.push(tried);
          const body = new ReadableStream({
            start(controller) {
              options.signal?.addEventListener('abort', () => {
                tried.ended = String(options.signal.reason?.message || options.signal.reason);
                controller.error(options.signal.reason);
              });
            },
            async pull(controller) {
              if (tried.sent >= window.__stallAfter) return new Promise(() => {});
              const { done, value } = await reader.read();
              if (done) { controller.close(); return; }
              const part = value.subarray(0, window.__stallAfter - tried.sent);
              tried.sent += part.byteLength;
              controller.enqueue(part);
            },
          });
          return new Response(body, { status: response.status, headers: response.headers });
        };
        return 0; })()""")
    apply_tie(c, base + 2, key)
    failed = c.wait_for("!document.getElementById('render-error').hidden", 60)
    banner = js(c, """({ title: document.getElementById('render-error-title').textContent,
        text: document.getElementById('render-error-text').textContent })""")
    tries = js(c, 'window.__tries')
    r.check('three tries, each ended by the page\'s stall limit part way', len(tries) == 3 and all(
        t['ended'] == 'the download stopped for 2 s' and t['sent'] == 300000 for t in tries), tries)
    r.check('the banner says the download failed', failed and banner['title'] == 'Download failed.', banner)
    text = banner['text']
    r.check('that the surface was built, with its triangles and size',
            re.search(r'build finished on the server \([\d,]+ triangles, [\d.]+ (MB|kB)\), but downloading '
                      r'the surface failed: (it broke off \d+ times, at most [\d.,]+ of [\d.,]+ (MB|kB) in'
                      r'|the server stopped answering for \d+ s after [\d.,]+ of [\d.,]+ (MB|kB) had arrived)\.',
                      text) is not None, text)
    r.check('and not that the build may still be running',
            not re.search(r'may still finish|lost contact|was running', text), text)
    r.check('with how much of it came', 'at most 0.3 of 1.' in text or 'after 0.3 of 1.' in text, text)
    r.check('in sentences that end once', '..' not in text, text)
    # The link whole again: asking again draws it (the server kept it).
    js(c, 'window.__stallAfter = null; window.__landed.length = 0')
    js(c, "document.getElementById('apply-selected').click()")
    again = c.wait_for('window.__landed.some(([, t]) => t === %s)' % json.dumps(base + 2), 60)
    r.check('with the link whole again, Apply draws it', again)
    r.check('and the banner is gone', js(c, "document.getElementById('render-error').hidden"))
    c.send('Network.disable')


def accurate(c: Chrome, r: Report, ctx):
    r.start("accurate: Expert's Most accurate button sets every render option, and Apply builds it")
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell)
    k = json.dumps(key)
    select_only(c, [key])
    button = "document.getElementById('rp-accurate')"
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), "
          "document.querySelector('[data-level-pick]').click())")
    c.settle(1)
    r.check('at Simple the button is not there', js(c, f'{button}.hidden') is True)
    js(c, "document.querySelector('[data-level-pick]:last-child').click()")
    c.settle(1)
    shown = js(c, f"""(() => {{ const b = {button}; const box = b.getBoundingClientRect();
        const reset = document.getElementById('rp-reset');
        const panel = document.getElementById('panel-render').getBoundingClientRect();
        // Since 2.19X.0 the Apply changes to… group sits under the row and More ▾ ends it: the row's own buttons.
        const foot = [...document.querySelectorAll('#panel-render .rp-foot button')]
          .filter((x) => x.offsetParent && !x.closest('#rp-apply, .menu'));
        return {{ hidden: b.hidden, disabled: b.disabled, text: b.textContent, help: b.dataset.help || '',
                  row: b.parentElement === reset.parentElement && foot.at(-1) === b
                    && box.top >= reset.getBoundingClientRect().top - 2,
                  inside: box.left >= panel.left - 1 && box.right <= panel.right + 1, w: box.width }}; }})()""")
    r.check('at Expert it is the panel\'s last button, beside or under Reset to default, enabled, with help that says what it sets',
            not shown['hidden'] and not shown['disabled'] and shown['row'] and shown['inside'] and shown['w'] > 20
            and shown['text'] == 'Most accurate' and 'Fit α 32' in shown['help'], shown)
    # A panel far from it: Closed curve with the MeshLab finish, the user's screenshot.
    set_control(c, 'render-method', 'closedcurve')
    set_control(c, 'meshlab-mode', 'isotropic')
    method_before = js(c, f'{STATE}.neurons.get({k}).render.method')
    x, y, *_ = c.center('#rp-accurate')
    c.click(x, y)
    c.settle(1)
    got = js(c, """(() => { const v = (id) => { const e = document.getElementById(id); return e ? e.value : null; };
        return { method: v('render-method'), weight: v('poisson-weight'), um: v('poisson-um'),
                 faces: v('poisson-faces'), meshlab: v('meshlab-mode'),
                 technique: v('rp-technique'), text: document.getElementById('rp-accurate').textContent,
                 status: document.getElementById('status').textContent }; })()""")
    r.check('a click sets Screened Poisson, Fit α 32, automatic Detail, no Face cap and no finish',
            got['method'] == 'poisson' and float(got['weight']) == 32 and float(got['um'] or 0) == 0
            and float(got['faces']) == 0 and got['meshlab'] == 'none' and got['technique'] == 'poisson', got)
    r.check('the button then reads Most accurate ✓, and the status says Apply builds it',
            got['text'] == 'Most accurate ✓' and 'Apply builds it' in got['status'], got)
    r.check('it builds nothing by itself',
            js(c, f'{STATE}.neurons.get({k}).render.method') == method_before, method_before)
    mesh = f'window.sbfsem.renderer.meshes.get({k})?.uuid ?? null'
    old_mesh = js(c, mesh)
    js(c, "document.getElementById('apply-selected').click()")
    built = c.wait_for(f"{STATE}.neurons.get({k}).render.method === 'poisson' "
                       f"&& ({mesh}) !== null && ({mesh}) !== {json.dumps(old_mesh)}", 240)
    c.settle(3)
    render = js(c, f'{STATE}.neurons.get({k}).render')
    r.check('Apply builds the cell with it', built and render['poisson_weight'] == 32
            and render['poisson_faces'] == 0, {kk: render.get(kk) for kk in ('method', 'poisson_weight', 'poisson_faces')})
    set_control(c, 'poisson-weight', '16')
    c.settle(1)
    r.check('a change to an option it sets takes the ✓ off',
            js(c, f'{button}.textContent') == 'Most accurate', js(c, f'{button}.textContent'))


def blur(c: Chrome, r: Report, ctx):
    r.start("blur: Closed curve's Outline blur is at Expert, and none builds the raster as drawn")
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell)
    k = json.dumps(key)
    select_only(c, [key])
    field = "document.getElementById('curve-blur-field')"
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), "
          "document.querySelectorAll('[data-level-pick]')[2].click())")
    set_control(c, 'render-method', 'closedcurve')
    set_control(c, 'pixel-size', '0.25')
    c.settle(1)
    r.check('at Advanced, Closed curve shows no Outline blur', js(c, f'{field}.hidden') is True)
    js(c, "document.querySelector('[data-level-pick]:last-child').click()")
    c.settle(1)
    shown = js(c, f"""(() => {{ const f = {field}; const sel = document.getElementById('curve-blur');
        const pixel = document.getElementById('pixel-field');
        return {{ hidden: f.hidden, value: sel.value, options: [...sel.options].map((o) => o.value),
                  label: f.textContent, after: !!(pixel.compareDocumentPosition(f) & Node.DOCUMENT_POSITION_FOLLOWING),
                  help: f.dataset.help || f.querySelector('[data-help]')?.dataset.help || '' }}; }})()""")
    r.check('at Expert it shows beside Outline detail, at the box, with three choices',
            not shown['hidden'] and shown['value'] == 'box' and shown['options'] == ['box', 'plane', 'none']
            and 'Outline blur' in shown['label'] and shown['after'], shown)
    set_control(c, 'render-method', 'poisson')
    c.settle(1)
    r.check('Screened Poisson shows no Outline blur', js(c, f'{field}.hidden') is True)
    set_control(c, 'render-method', 'closedcurve')
    set_control(c, 'pixel-size', '0.25')
    mesh = f'window.sbfsem.renderer.meshes.get({k})'
    # The cell's surface is a group: its triangles are its meshes' own.
    faces = (f'(() => {{ let n = 0; {mesh}.traverse((o) => {{ if (o.isMesh && o.geometry.index) '
             f'n += o.geometry.index.count / 3; }}); return n; }})()')
    before = js(c, f'{mesh}?.uuid ?? null')
    js(c, "document.getElementById('apply-selected').click()")
    c.wait_for(f"{STATE}.neurons.get({k}).render.method === 'closedcurve' && !!{mesh} "
               f"&& {mesh}.uuid !== {json.dumps(before)}", 240)
    c.settle(3)
    box = js(c, f'({{ uuid: {mesh}.uuid, faces: {faces} }})')
    set_control(c, 'curve-blur', 'none')
    js(c, "document.getElementById('apply-selected').click()")
    built = c.wait_for(f"{STATE}.neurons.get({k}).render.curve_blur === 'none' && !!{mesh} "
                       f"&& {mesh}.uuid !== {json.dumps(box['uuid'])}", 240)
    c.settle(3)
    none = js(c, f'({{ faces: {faces}, blur: {STATE}.neurons.get({k}).render.curve_blur }})')
    r.check('Apply with none builds another surface, with more triangles', built and none['faces'] > box['faces'],
            {'box': box['faces'], 'none': none})


def alignment(c: Chrome, r: Report, ctx):
    """Settings → Volume alignment (2.113.0): a site admin places volumes for everyone beside a
    bare-bones view of cells from several volumes.  It saves --other-source's placement for
    everyone on the server it checks, and always puts it back (its own frame).  2.124.0: --source's
    Flatten (Off, Tilt, Warp), the view's IPL sheets and Flatten (preview), Flatten saved for
    everyone and the page's Flatten IPL following it, and Flatten IPL kept per volume; --source's
    Flatten is always put back (Off)."""
    r.start('alignment: Settings → Volume alignment, a site admin\'s, with its bare-bones view (2.113.0, 2.124.0)')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    # An empty list kept: the view starts with no cells (the default cells are alignmentcolors').
    js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]')")
    src, other = ctx.other_source, ctx.other
    js(c, "document.querySelector('[data-view=settings]').click()")
    shown = c.wait_for("!!document.getElementById('settings-alignment')"
                       " && !document.getElementById('settings-alignment').hidden"
                       " && document.querySelectorAll('#align-volume [data-source]').length > 1", 20)
    r.check('an admin (an open server makes everyone one) sees Volume alignment', shown)
    card = js(c, """(() => { const s = document.getElementById('settings-alignment');
        return { scope: s.querySelector('.settings-scope')?.textContent,
          volumes: [...document.querySelectorAll('#align-volume [data-source]')].map((o) => o.dataset.source),
          popout: !!s.querySelector('.drawer-pop, [data-pop]') }; })()""")
    r.check('it says whose it is: everyone\'s, an admin\'s', card['scope'] == 'everyone · admin', card)
    r.check('its volumes are Viking\'s and the other sources\', not the demo',
            src in card['volumes'] and ctx.source in card['volumes'] and 'DemoVolume' not in card['volumes'], card)
    js(c, """(() => { const s = document.getElementById('settings-alignment');
        if (!s.classList.contains('open')) s.querySelector('.drawer-head').click(); })()""")
    c.settle(2)
    r.check('its drawer opens', js(c, "document.getElementById('settings-alignment').classList.contains('open')") is True)

    # -- cells from two volumes on the bare-bones view ------------------------------------------------
    def add(source, ids):
        js(c, """(() => { const v = document.getElementById('align-cell-volume'); v.value = %s;
            document.getElementById('align-cell-ids').value = %s; document.getElementById('align-add').click(); })()"""
           % (json.dumps(source), json.dumps(ids)))
    add(ctx.source, str(ctx.cell))
    add(src, f'c{other}, x1')
    said = js(c, "document.getElementById('align-status').textContent")
    r.check('typed IDs are added and anything else named', f'Added c{other}' in said and 'not IDs: x1' in said, said)
    drawn = c.wait_for("[...document.querySelectorAll('.align-cell')].length === 2"
                       " && [...document.querySelectorAll('.align-cell')].every((e) => e.classList.contains('drawn'))", 240)
    view = js(c, """(() => { const a = window.sbfsem.alignment, v = a.view, rr = v?.renderer;
        return { meshes: rr ? [...rr.meshes.keys()].sort() : [], colors: [%s, %s].map((s) => v?.colorOf(s)),
          kept: JSON.parse(localStorage.getItem('sbfsem:alignment-cells') || '[]'),
          canvas: !!document.querySelector('#align-canvas canvas'),
          main: [...window.sbfsem.renderer.meshes.keys()] }; })()""" % (json.dumps(ctx.source), json.dumps(src)))
    r.check('both cells are built at the Fast speed and drawn on the view', drawn and view['canvas']
            and view['meshes'] == sorted([f'{ctx.source}/{ctx.cell}', f'{src}/{other}']), view)
    r.check('each volume has its own color', None not in view['colors'] and view['colors'][0] != view['colors'][1], view)
    r.check('the cells are kept in this browser', view['kept'] == [{'source': ctx.source, 'id': ctx.cell},
                                                                   {'source': src, 'id': other}], view['kept'])
    r.check('the 3D render\'s cells are left as they are', view['main'] == [], view['main'])

    # -- a draft: drawn on the view at once, nowhere else ----------------------------------------------
    js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % json.dumps(src))

    def box(part, axis, value):
        js(c, """(() => { const b = document.querySelector('.align-box[data-part=%s][data-axis="%d"]');
            b.value = %s; b.dispatchEvent(new Event('change')); })()""" % (json.dumps(part), axis, json.dumps(str(value))))
    box('t', 0, 50)
    js(c, "[...document.querySelectorAll('.align-turn')].find((b) => b.textContent === 'Z +90°').click()")
    js(c, """(() => { const i = document.getElementById('align-invert-z'); i.checked = true;
        i.dispatchEvent(new Event('change')); })()""")
    # The cell's box in the world, from its surface's own box (the renderer keeps a group per key).
    where = """(() => { const g = window.sbfsem.alignment.view.renderer.meshes.get(%s); g.updateMatrixWorld(true);
        const solid = g.children.find((o) => o.isMesh); solid.geometry.computeBoundingBox();
        const b = solid.geometry.boundingBox.clone().applyMatrix4(solid.matrixWorld);
        return [...b.min.toArray(), ...b.max.toArray()]; })()""" % json.dumps(f'{src}/{other}')
    draft = js(c, """(() => { const a = window.sbfsem.alignment;
        return { p: a.view.renderer.placement(%s), main: window.sbfsem.renderer.placement(%s),
          save: document.getElementById('align-save').disabled,
          line: document.querySelector('.align-saved').textContent,
          cell: document.querySelector('.align-table tr[data-source=%s] td:last-child').textContent }; })()"""
                 % (json.dumps(src), json.dumps(src), json.dumps(src)))
    r.check('Move X 50, a quarter turn about Z and Invert Z make the draft',
            draft['p']['t'] == [50, 0, 0] and draft['p']['r'] == [0, 0, 90] and draft['p']['s'] == [1, 1, -1], draft['p'])
    r.check('the draft is drawn on the view only, and offered to save',
            draft['main']['t'] == [0, 0, 0] and not draft['save'] and 'Draft, not saved' in draft['line']
            and draft['cell'] != '—', draft)
    before = js(c, where)
    js(c, "[...document.querySelectorAll('.align-edit button')].find((b) => b.textContent.startsWith('Anchor at')).click()")
    after = js(c, where)
    anchored = js(c, "window.sbfsem.alignment.view.renderer.placement(%s)" % json.dumps(src))
    r.check('Anchor at its cells\' middle moves the anchor, not the cell',
            anchored['anchor'] != [0, 0, 0] and max(abs(a - b) for a, b in zip(before, after, strict=True)) < 0.01,
            {'anchor': anchored['anchor'], 'before': before, 'after': after})

    # -- Flatten (2.124.0): a draft, the IPL sheets and the preview ---------------------------------------
    home = ctx.source
    tilt = js(c, "fetch('/api/volumes').then((x) => x.json()).then((l) => l.find((v) => v.name === %s).ipl_tilt_deg)"
              % json.dumps(home), wait=True)
    js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % json.dumps(home))
    choice = js(c, """(() => { const f = document.getElementById('align-flatten');
        return { disabled: f.disabled, value: f.value, options: [...f.options].map((o) => o.textContent),
          note: document.getElementById('align-flatten-note').textContent }; })()""")
    r.check('Flatten offers Off, Tilt with the angle the server fitted, and Warp',
            not choice['disabled'] and choice['value'] == ''
            and choice['options'] == ['Off', f'Tilt {tilt:.2f}°', 'Warp'] and f'{tilt:.2f}°' in choice['note'],
            {**choice, 'tilt': tilt})

    def flatten_to(way):
        js(c, """(() => { const f = document.getElementById('align-flatten'); f.value = %s;
            f.dispatchEvent(new Event('change')); })()""" % json.dumps(way))

    def switch(box, on):
        js(c, """(() => { const b = document.getElementById(%s); b.checked = %s;
            b.dispatchEvent(new Event('change')); })()""" % (json.dumps(box), 'true' if on else 'false'))

    # How far the volume's INL sheet spans in Z on the view, in its own µm (placement aside).
    spread = """(() => { const o = window.sbfsem.alignment.view.renderer.context?.get(%s);
        if (!o) return null; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox;
        return b.max.z - b.min.z; })()""" % json.dumps(f'sheet:{home}:INL')
    switch('align-sheets', True)
    sheeted = c.wait_for("""(() => { const k = [...(window.sbfsem.alignment.view.renderer.context?.keys() || [])];
        return %s.every((e) => k.includes(e)); })()""" % json.dumps(
        [f'sheet:{s_}:{layer}' for s_ in (home, src) for layer in ('INL', 'GCL')]), 30)
    raw = js(c, spread)
    r.check('IPL sheets draws each volume\'s INL and GCL on the view', sheeted and raw, raw)
    flatten_to('tilt')
    draft = js(c, """(() => ({ line: document.querySelector('.align-saved').textContent,
        save: document.getElementById('align-save').disabled,
        cell: document.querySelector('.align-table tr[data-source=%s] td:last-child').textContent }))()"""
               % json.dumps(home))
    r.check('Tilt is a draft, offered to save', 'Flatten draft, not saved: Tilt' in draft['line']
            and not draft['save'] and 'Flatten Tilt' in draft['cell'], draft)
    switch('align-flat-preview', True)
    by = """(() => { const v = window.sbfsem.alignment.view;
        return Object.fromEntries([...v.meshes].map(([k, m]) => [k, m.ipl_flatten_by || null])); })()"""
    turned = c.wait_for("""(() => { const v = window.sbfsem.alignment.view;
        return v.meshes.get(%s)?.ipl_flatten_by === 'tilt' && v.sheetFlat.get(%s)?.includes('tilt')
          && !!v.renderer.context.get(%s); })()""" % (
        json.dumps(f'{home}/{ctx.cell}'), json.dumps(f'sheet:{home}:INL'), json.dumps(f'sheet:{home}:INL')), 60)
    c.settle(1)
    tilted = js(c, spread)
    ways = js(c, by)
    r.check('Flatten (preview) draws the volume by its draft (tilt), the other as it is (Off)',
            turned and ways.get(f'{home}/{ctx.cell}') == 'tilt' and ways.get(f'{src}/{other}') is None, ways)
    r.check('tilted, its INL sheet spans far less of Z', tilted is not None and raw and tilted < 0.6 * raw,
            {'raw': raw, 'tilted': tilted})
    flatten_to('warp')
    warped_ok = c.wait_for("""(() => { const v = window.sbfsem.alignment.view;
        return v.meshes.get(%s)?.ipl_flatten_by === 'warp' && v.sheetFlat.get(%s)?.includes('warp'); })()""" % (
        json.dumps(f'{home}/{ctx.cell}'), json.dumps(f'sheet:{home}:INL')), 60)
    c.settle(1)
    warped = js(c, spread)
    r.check('Warp lays the INL sheet flat at one Z', warped_ok and warped is not None and warped < 0.5,
            {'warped': warped})
    js(c, "document.getElementById('align-revert').click()")
    reverted = js(c, """(() => ({ value: document.getElementById('align-flatten').value,
        cell: document.querySelector('.align-table tr[data-source=%s] td:last-child').textContent }))()"""
                  % json.dumps(home))
    r.check('Revert puts Flatten back to what everyone has (Off)', reverted['value'] == ''
            and reverted['cell'] == '—', reverted)
    switch('align-flat-preview', False)
    switch('align-sheets', False)
    gone = c.wait_for("![...(window.sbfsem.alignment.view.renderer.context?.keys() || [])]"
                      ".some((k) => k.startsWith('sheet:'))", 10)
    r.check('IPL sheets off takes the sheets away', gone)

    # -- Flatten saved for everyone, then put back -----------------------------------------------------
    local = urllib.parse.urlparse(ctx.url).hostname in ('127.0.0.1', 'localhost', '::1')
    if not local:
        r.check('the save is checked only against a server on this machine', True, ctx.url)
        return
    try:
        js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % json.dumps(home))
        main_source = js(c, "document.getElementById('volume').value")
        flatten_to('tilt')
        js(c, "document.getElementById('align-save').click()")
        saved = c.wait_for("/Flatten IPL Tilt/.test(document.getElementById('align-status').textContent)", 15)
        listed = js(c, """fetch('/api/volumes').then((x) => x.json()).then((l) => {
            const v = l.find((e) => e.name === %s); return { flatten: v.flatten, on: v.display_defaults.ipl_flatten }; })"""
                    % json.dumps(home), wait=True)
        r.check('Save keeps Tilt for everyone, and Flatten IPL starts on for the volume',
                saved and listed == {'flatten': 'tilt', 'on': True}, listed)
        if main_source == home:
            on = c.wait_for("document.getElementById('ctx-flatten').checked", 15)
            r.check('this page\'s Flatten IPL follows the volume\'s new default', on)
        column = js(c, """(() => { const t = document.querySelector('.settings-volumes table');
            const i = [...t.querySelectorAll('thead th')].findIndex((h) => h.textContent.trim() === 'Flatten');
            const row = [...t.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes(%s));
            return i < 0 || !row ? null : row.children[i].textContent; })()"""
                    % json.dumps(js(c, "window.sbfsem.alignment._volume(%s).display_name" % json.dumps(home))))
        r.check('the Volumes card says Tilt and the angle', column == f'Tilt {tilt:.2f}°', column)
        flatten_to('')
        js(c, "document.getElementById('align-save').click()")
        off = c.wait_for("/Flatten IPL Off/.test(document.getElementById('align-status').textContent)", 15)
        r.check('Off and Save put it back for everyone', off)
        if main_source == home:
            r.check('and this page\'s Flatten IPL goes off with it',
                    c.wait_for("!document.getElementById('ctx-flatten').checked", 15))
    finally:
        js(c, """fetch('/api/volumes/' + %s + '/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ changes: { flatten: null } }) }).then((x) => x.status)""" % json.dumps(home), wait=True)

    # -- Flatten IPL kept per volume (2.124.0) -------------------------------------------------------------
    main_source = js(c, "document.getElementById('volume').value")
    js(c, "localStorage.removeItem('sbfsem:volume-display')")
    js(c, """(() => { const b = document.getElementById('ctx-flatten'); b.checked = true;
        b.dispatchEvent(new Event('change')); })()""")
    kept = c.wait_for("JSON.parse(localStorage.getItem('sbfsem:volume-display') || '{}')[%s]?.ipl_flatten === true"
                      % json.dumps(main_source), 10)
    r.check('Flatten IPL set by hand is kept for the volume in view', kept,
            js(c, "localStorage.getItem('sbfsem:volume-display')"))
    js(c, """(() => { const b = document.getElementById('ctx-flatten'); b.checked = false;
        b.dispatchEvent(new Event('change')); })()""")
    c.wait_for("JSON.parse(localStorage.getItem('sbfsem:volume-display') || '{}')[%s]?.ipl_flatten === false"
               % json.dumps(main_source), 10)
    js(c, "localStorage.removeItem('sbfsem:volume-display')")

    # -- the placement drafted above, saved for everyone, then put back ---------------------------------
    js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % json.dumps(src))
    try:
        js(c, "document.getElementById('align-note').value = 'check_app alignment'")
        js(c, "document.getElementById('align-note').dispatchEvent(new Event('change'))")
        js(c, "document.getElementById('align-save').click()")
        saved = c.wait_for("/placed for everyone/.test(document.getElementById('align-status').textContent)", 15)
        server = js(c, """fetch('/api/volumes').then((x) => x.json()).then((list) => {
            const v = list.find((e) => e.name === %s); return { p: v.placement, may: v.may_place }; })""" % json.dumps(src),
                    wait=True)
        history = js(c, "fetch('/api/volumes/settings').then((x) => x.json()).then((a) => a.history[0])", wait=True)
        page = js(c, "window.sbfsem.renderer.placement(%s)" % json.dumps(src))
        r.check('Save keeps it on the server for everyone, with its note',
                saved and server['p'] and server['p']['r'] == [0, 0, 90] and server['p']['s'] == [1, 1, -1]
                and server['p']['note'] == 'check_app alignment', server)
        r.check('the history names it', history and history['volume'] == src and history['key'] == 'placement', history)
        r.check('this page draws the volume where everyone now sees it', page['r'] == [0, 0, 90], page)
        r.check('the draft is gone once saved', js(c, "document.querySelector('.align-table tr[data-source=%s] "
                                                   "td:last-child').textContent" % json.dumps(src)) == '—')
        # The Volumes card shows it, read-only.
        js(c, """(() => { const b = [...document.querySelectorAll('.settings-volumes button')]
            .find((e) => e.textContent === 'Change defaults'); b?.click(); })()""")
        c.settle(1)
        column = js(c, """(() => ({ controls: document.querySelectorAll('.settings-volumes [data-setting=placement]').length,
            others: document.querySelectorAll('.settings-volumes [data-setting=flip_z]').length }))()""")
        r.check('the Volumes card\'s Placement column is read-only, its other defaults still controls',
                column['controls'] == 0 and column['others'] > 0, column)
        js(c, """(() => { const b = [...document.querySelectorAll('.settings-volumes button')]
            .find((e) => e.textContent === 'Done'); b?.click(); })()""")
        js(c, "document.getElementById('align-own').click()")
        js(c, "document.getElementById('align-save').click()")
        cleared = c.wait_for("/placed for everyone: its own frame/.test(document.getElementById('align-status').textContent)", 15)
        r.check('Its own frame and Save put it back for everyone', cleared
                and js(c, "window.sbfsem.renderer.placement(%s).r" % json.dumps(src)) == [0, 0, 0])
    finally:
        js(c, """fetch('/api/volumes/' + %s + '/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ changes: { placement: null } }) }).then((x) => x.status)""" % json.dumps(src), wait=True)

    # -- a cell taken off the view ----------------------------------------------------------------------
    js(c, "document.querySelector('.align-cell[data-id=\"%d\"] .align-remove').click()" % ctx.cell)
    c.settle(1)
    left = js(c, """(() => ({ meshes: [...window.sbfsem.alignment.view.renderer.meshes.keys()],
        kept: JSON.parse(localStorage.getItem('sbfsem:alignment-cells') || '[]') }))()""")
    r.check('✕ takes a cell off the view and out of the kept list',
            left['meshes'] == [f'{src}/{other}'] and left['kept'] == [{'source': src, 'id': other}], left)


def alignmentcolors(c: Chrome, r: Report, ctx):
    """Settings → Volume alignment, each volume in its color (2.147.0): opened first in a browser, the
    most complete cells of every volume that has them; a volume's buttons, the edit side, the line naming
    it, the table, the chips and the view in one color by its place in the list; a click of the mouse
    on a volume's button or on one of its cells chooses it; each volume's own axes and their letters,
    the stronger for the one in the boxes; the view cube turned and mirrored with that volume's
    draft and outlined in its color; a volume chosen with none of its cells in view gets its default
    cells, and Default cells adds the rest.  Saves nothing: every draft is reverted."""
    r.start('alignmentcolors: Settings → Volume alignment, a color per volume, its axes, the cube, default cells')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    # The one cube, the edited volume's (alignmentmulti checks one for each volume, the default since 2.147.0).
    js(c, "localStorage.setItem('sbfsem:alignment-view', JSON.stringify({ cubes: 'edited' }))")
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("!!document.getElementById('settings-alignment')"
               " && document.querySelectorAll('#align-volume [data-source]').length > 1", 20)
    js(c, """(() => { const s = document.getElementById('settings-alignment');
        if (!s.classList.contains('open')) s.querySelector('.drawer-head').click(); })()""")
    c.settle(2)
    r.check('its drawer opens', js(c, "document.getElementById('settings-alignment').classList.contains('open')") is True)
    first = js(c, """(async () => { const A = await import('/static/js/alignment.js');
        const names = [...document.querySelectorAll('#align-volume [data-source]')].map((b) => b.dataset.source);
        return { names, want: A.defaultCells([], names), palette: A.VOLUME_COLORS,
          kept: JSON.parse(localStorage.getItem('sbfsem:alignment-cells') || 'null'),
          chips: [...document.querySelectorAll('.align-cell')].map((e) => [e.dataset.source, +e.dataset.id]) }; })()""",
               wait=True)
    r.check('opened first in this browser, the view starts with the most complete cells of each volume that has them',
            first['kept'] == first['want'] and len(first['want']) >= 1
            and first['chips'] == [[w['source'], w['id']] for w in first['want']], first)
    with_cells = list(dict.fromkeys(w['source'] for w in first['want']))
    drawn = c.wait_for("[...document.querySelectorAll('.align-cell')].every((e) => /drawn|failed/.test(e.className))"
                       " && document.querySelectorAll('.align-cell.drawn').length >= %d" % min(2, len(with_cells)), 900)
    r.check('they are built and drawn', drawn,
            js(c, "[...document.querySelectorAll('.align-cell')].map((e) => e.className + ' ' + e.title)"))
    # A volume whose cells all failed (a read Viking answered 502, a busy machine) has nothing drawn to choose,
    # click or measure: the steps below use the volumes that drew (2.155.0's long run: NeitzNasalMonkey, the
    # second volume, had no axes to read).  What failed, and why, is said on the output.
    failed = js(c, "[...document.querySelectorAll('.align-cell.failed')].map((e) => e.title || e.textContent)")
    if failed:
        print(f'  note: {len(failed)} default cell(s) did not draw: {failed}', flush=True)
    drew = js(c, "[...new Set([...document.querySelectorAll('.align-cell.drawn')].map((e) => e.dataset.source))]")
    with_cells = [s for s in with_cells if s in drew] or with_cells

    # -- one color per volume, by its place in the list -------------------------------------------------
    colors = js(c, """(() => { const p = window.sbfsem.alignment;
        return [...document.querySelectorAll('#align-volume [data-source]')].map((b) => ({ source: b.dataset.source,
          button: b.style.getPropertyValue('--volume-color'), panel: p.colorOf(b.dataset.source),
          view: p.view.colorOf(b.dataset.source),
          row: document.querySelector(`.align-table tr[data-source="${b.dataset.source}"] .align-swatch`)?.style.background,
          chip: document.querySelector(`.align-cell[data-source="${b.dataset.source}"] .align-swatch`)?.style.background
            ?? null })); })()""")
    hexrgb = js(c, """(() => { const d = document.createElement('div'); document.body.append(d);
        const out = %s.map((h) => { d.style.background = h; return d.style.background; }); d.remove(); return out; })()"""
                % json.dumps(first['palette']))
    ok = all(v['button'] == v['panel'] == v['view'] == first['palette'][i % len(first['palette'])]
             and v['row'] == hexrgb[i % len(hexrgb)] and v['chip'] in (None, hexrgb[i % len(hexrgb)])
             for i, v in enumerate(colors))
    r.check('a volume has one color, its place in the list, on its button, its row, its chips and the view', ok, colors)

    # -- a click of the mouse on a volume's button chooses it ------------------------------------------
    def pick_volume(source):
        js(c, "document.querySelector('#align-volume [data-source=%s]').scrollIntoView({ block: 'center' })"
           % json.dumps(source))
        real_click(c, "document.querySelector('#align-volume [data-source=%s]')" % json.dumps(source))

    target = with_cells[1] if len(with_cells) > 1 else with_cells[0]
    pick_volume(target)
    # Its own axes drawn the stronger once it is in the boxes, not a frame before.
    c.wait_for("window.sbfsem.alignment.source === %s"
               " && window.sbfsem.alignment.view.renderer.lines.get(%s)?.material.opacity === 1"
               % (json.dumps(target), json.dumps(f'{target}/own-axes')), 10)
    c.settle(2)
    state = """(() => { const p = window.sbfsem.alignment, v = p.view;
        return { source: p.source, chosen: [...document.querySelectorAll('#align-volume button.chosen')].map((b) => b.dataset.source),
          checked: document.querySelector('#align-volume [aria-checked=true]')?.dataset.source,
          editing: document.getElementById('align-editing').textContent, name: p._name(p.source),
          edit: document.querySelector('.align-edit').style.getPropertyValue('--volume-color'), color: p.colorOf(p.source),
          cube: document.querySelector('.align-cube').style.getPropertyValue('--volume-color'),
          cubeName: document.querySelector('.align-cube-name').textContent,
          tinted: document.querySelector('.align-cube').classList.contains('align-cube-tinted'),
          editedTips: [...document.querySelectorAll('.align-axis-tip.edited')].map((t) => t.dataset.source),
          axesOpacity: Object.fromEntries([...v.renderer.lines.entries()].filter(([k]) => k.endsWith('/own-axes'))
            .map(([k, o]) => [k.split('/')[0], o.material.opacity])) }; })()"""
    chosen = js(c, state)
    r.check('a click on a volume\'s button puts it in the boxes, the button pressed in its color',
            chosen['source'] == target and chosen['chosen'] == [target] and chosen['checked'] == target, chosen)
    r.check('the edit side and the line above the boxes are in its color and name it',
            chosen['edit'] == chosen['color'] and chosen['editing'].startswith(f"Editing {chosen['name']}"), chosen)
    r.check('the view cube is outlined in its color and says whose axes it shows',
            chosen['tinted'] and chosen['cube'] == chosen['color'] and chosen['cubeName'] == f"{chosen['name']}’s axes",
            chosen)
    r.check('each volume in view has its own axes, the one in the boxes the stronger',
            set(chosen['axesOpacity']) >= set(js(c, "window.sbfsem.alignment.view.sources().filter((s) => "
                                                   "window.sbfsem.alignment.view.renderer.sourceBounds(s))"))
            and chosen['axesOpacity'].get(target) == 1
            and all(o < 1 for s, o in chosen['axesOpacity'].items() if s != target)
            and chosen['editedTips'] == [target] * 3, chosen)

    # -- a click of the mouse on another volume's cell chooses that volume -------------------------------
    js(c, "document.getElementById('align-canvas').scrollIntoView({ block: 'center' })")
    c.settle(2)
    other = next((s for s in with_cells if s != target), None)
    if other:
        js(c, "window.sbfsem.alignment.view.resetView()")
        c.settle(3)
        spot = js(c, """(() => { const v = window.sbfsem.alignment.view, rr = v.renderer, src = %s;
            const rect = rr.webgl.domElement.getBoundingClientRect();
            for (const cell of v.cells.filter((x) => x.source === src)) {
              const key = `${src}/${cell.id}`, mesh = v.meshes.get(key);
              if (!mesh) continue;
              const xyz = v.bare.get(key)?.xyz ?? mesh.vertices;
              const step = Math.max(3, 3 * Math.floor(xyz.length / 3 / 400));
              for (let k = 0; k + 2 < xyz.length; k += step) {
                const [x, y] = rr.projectPoints(key, [xyz[k], xyz[k + 1], xyz[k + 2]])[0];
                if (x < rect.left + 4 || x > rect.right - 160 || y < rect.top + 4 || y > rect.bottom - 4) continue;
                if (v.volumeAt(x, y) === src) return [x, y];
              }
            }
            return null; })()""" % json.dumps(other))
        if spot:
            for kind, b in (('mouseMoved', 0), ('mousePressed', 1), ('mouseReleased', 0)):
                c.send('Input.dispatchMouseEvent', type=kind, x=spot[0], y=spot[1], button='left', buttons=b, clickCount=1)
                time.sleep(0.05)
            c.settle(2)
        picked = js(c, state)
        r.check('a click on a cell on the view puts its volume in the boxes', spot and picked['source'] == other
                and picked['chosen'] == [other] and picked['editing'].startswith('Editing'), {'spot': spot, **picked})
        pick_volume(target)
        c.settle(1)
        js(c, "document.getElementById('align-canvas').scrollIntoView({ block: 'center' })")
        c.settle(2)
        camera = js(c, "window.sbfsem.alignment.view.renderer.camera.position.toArray()")
        # A drag is the camera's: it turns the view and chooses nothing.
        box = js(c, "(() => { const b = document.querySelector('#align-canvas canvas').getBoundingClientRect();"
                    " return [b.left + b.width * 0.3, b.top + b.height * 0.5]; })()")
        steps = [('mouseMoved', 0, 0), ('mousePressed', 0, 1)] + [('mouseMoved', 8 * k, 1) for k in range(1, 11)] \
            + [('mouseReleased', 80, 0)]
        for kind, dx, b in steps:
            moving = kind == 'mouseMoved'
            c.send('Input.dispatchMouseEvent', type=kind, x=box[0] + dx, y=box[1], button='none' if moving else 'left',
                   buttons=b, clickCount=0 if moving else 1)
            time.sleep(0.03)
        c.settle(3)
        dragged = js(c, state)
        moved = js(c, "window.sbfsem.alignment.view.renderer.camera.position.toArray()")
        r.check('a drag on the view turns it and chooses no volume', dragged['source'] == target
                and any(abs(a - b) > 1e-6 for a, b in zip(camera, moved, strict=True)), {'before': camera, 'after': moved})

    # -- the cube shows the chosen volume's own axes, turned and mirrored with its draft ------------------
    js(c, """(() => { const b = document.querySelector('.align-box[data-part="r"][data-axis="2"]'); b.value = '90';
        b.dispatchEvent(new Event('change')); const i = document.getElementById('align-invert-z'); i.checked = true;
        i.dispatchEvent(new Event('change')); })()""")
    c.settle(3)
    cube = js(c, """(async () => { const A = await import('/static/js/alignment.js');
        const p = window.sbfsem.alignment, v = p.view, rr = v.renderer, cube = v.cube;
        const f = A.cubeFrame(p.draft(p.source));
        const labels = Object.fromEntries(cube.faces.map(({ face, label }) => [face.id, label.textContent]));
        const top = cube.faces.find(({ face }) => face.n[2] === 1).label.textContent;
        const arrived = await cube.view.turnTo([0, 0, 1], [0, 1, 0]);
        await new Promise((r) => setTimeout(r, 200));
        const back = rr.viewFrame().back, want = A.rotateOut(f, [0, 0, 1]);
        return { flip: f.flip, top, labels, arrived, back, want, tag: !!document.querySelector('.align-draft-tag') }; })()""",
              wait=True)
    r.check('a mirrored draft shows on the cube: its top face is the volume\'s −Z', cube['flip'] and cube['top'] == '−Z',
            cube)
    r.check('the cube\'s top face looks down the volume\'s own axis, as its draft turns it',
            cube['arrived'] and all(abs(a - b) < 1e-3 for a, b in zip(cube['back'], cube['want'], strict=True)), cube)
    r.check('the line above the boxes says the volume has a draft', cube['tag'], cube)
    js(c, "document.getElementById('align-revert').click()")
    c.settle(1)
    reverted = js(c, """(() => ({ tag: !!document.querySelector('.align-draft-tag'),
        top: window.sbfsem.alignment.view.cube.faces.find(({ face }) => face.n[2] === 1).label.textContent }))()""")
    r.check('Revert: the cube shows the volume as it was', not reverted['tag'] and reverted['top'] == '+Z', reverted)

    # -- Axes and View cube off and on -------------------------------------------------------------------
    cubes = "(() => { const s = document.getElementById('align-cubes'); s.value = %s; s.dispatchEvent(new Event('change')); })()"
    js(c, "document.getElementById('align-axes').click()")
    js(c, cubes % json.dumps('off'))
    c.settle(1)
    off = js(c, """(() => ({ axes: [...window.sbfsem.alignment.view.renderer.lines.keys()].filter((k) => k.endsWith('/own-axes')),
        tips: document.querySelectorAll('.align-axis-tip').length, cube: document.querySelector('.align-cubes').hidden }))()""")
    js(c, "document.getElementById('align-axes').click()")
    js(c, cubes % json.dumps('edited'))
    c.settle(1)
    on = js(c, """(() => ({ axes: [...window.sbfsem.alignment.view.renderer.lines.keys()].filter((k) => k.endsWith('/own-axes')).length,
        cube: document.querySelector('.align-cubes').hidden }))()""")
    r.check('Axes off takes every volume\'s axes and letters away, View cube the cube; on, they are back',
            off['axes'] == [] and off['tips'] == 0 and off['cube'] and on['axes'] >= 1 and not on['cube'], {'off': off, 'on': on})

    # -- a volume chosen with none of its cells in view gets its default cells; Default cells the rest ---
    js(c, "document.querySelectorAll('.align-cell[data-source=%s] .align-remove').forEach((b) => b.click())" % json.dumps(target))
    c.settle(1)
    pick_volume(other or target)
    c.settle(1)
    pick_volume(target)
    c.settle(1)
    back = js(c, """(async () => { const A = await import('/static/js/alignment.js');
        return { want: A.DEFAULT_CELLS[%s], kept: JSON.parse(localStorage.getItem('sbfsem:alignment-cells'))
          .filter((x) => x.source === %s).map((x) => x.id), status: document.getElementById('align-status').textContent }; })()"""
              % (json.dumps(target), json.dumps(target)), wait=True)
    r.check('a volume chosen with none of its cells in view gets its default cells, and says so',
            back['kept'] == list(back['want']) and 'most complete cells' in back['status'], back)
    js(c, "document.getElementById('align-defaults').click()")
    c.settle(1)
    rest = js(c, """(async () => { const A = await import('/static/js/alignment.js');
        const kept = JSON.parse(localStorage.getItem('sbfsem:alignment-cells'));
        return { left: A.defaultCells(kept, %s), n: kept.length, status: document.getElementById('align-status').textContent }; })()"""
              % json.dumps(first['names']), wait=True)
    # Since 2.147.0 the first visit adds them all, so Default cells may find every one in view already.
    r.check('Default cells adds every volume\'s not yet in view, or says they all are',
            rest['left'] == [] and 'default cells' in rest['status'], rest)
    # Put the view back to nothing kept (the builds Default cells started are let go).
    js(c, "[...document.querySelectorAll('.align-cell .align-remove')].forEach((b) => b.click())")
    js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]')")

def alignmentmulti(c: Chrome, r: Report, ctx):
    """Settings → Volume alignment with many volumes at once (2.147.0), on RPC2 c2 (no boundary markers)
    and RC1 c3679: the add row filled with a volume's most complete cells; each volume's box from all its
    annotations, its cells inside it, and standing in for the IPL sheets where there are no markers; a
    cube for each volume, a real double-click on a small one looking down that volume's own axis (turned
    30°, so not the shared one) and hit in its own pixels, a click on its name editing that volume;
    Orthographic; Only, Show all, Opacity, Fade others and Frame; Side by side in a row and back; all of
    it kept across a reload.  Saves nothing: the turn is reverted."""
    r.start('alignmentmulti: Settings → Volume alignment, many volumes at once (2.147.0)')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]'); localStorage.removeItem('sbfsem:alignment-view')")
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)

    def open_section():
        js(c, "document.querySelector('[data-view=settings]').click()")
        c.wait_for("!!document.getElementById('settings-alignment')"
                   " && document.querySelectorAll('#align-volume [data-source]').length > 1", 20)
        js(c, """(() => { const s = document.getElementById('settings-alignment');
            if (!s.classList.contains('open')) s.querySelector('.drawer-head').click(); })()""")
        c.settle(2)

    open_section()
    A = "(await import('/static/js/alignment.js'))"
    V = 'window.sbfsem.alignment.view'

    # -- the add row is filled with the chosen volume's most complete cells ------------------------------
    def fill(source):
        js(c, """(() => { const s = document.getElementById('align-cell-volume'); s.value = %s;
            s.dispatchEvent(new Event('change')); })()""" % json.dumps(source))
        return js(c, """(async () => ({ ids: document.getElementById('align-cell-ids').value,
            tip: document.getElementById('align-cell-ids').title, want: %s.DEFAULT_CELLS[%s] }))()"""
                  % (A, json.dumps(source)), wait=True)

    rpc2 = fill('RPC2')
    r.check('choosing a volume in the add row fills the IDs with its most complete cells, each named in the tip',
            rpc2['ids'] == ', '.join(map(str, rpc2['want'])) and 'annotations' in rpc2['tip'], rpc2)

    def add(source, cell):
        fill(source)
        js(c, "document.getElementById('align-cell-ids').value = %s" % json.dumps(str(cell)))
        real_click(c, "document.getElementById('align-add')")
        c.settle(1)

    add('RPC2', rpc2['want'][0])
    again = fill('RPC2')
    r.check('once one is in view, the row offers the rest', again['ids'] == ', '.join(map(str, rpc2['want'][1:])), again)
    rc1 = fill('RC1')
    add('RC1', rc1['want'][2])
    drawn = c.wait_for("document.querySelectorAll('.align-cell').length === 2"
                       " && [...document.querySelectorAll('.align-cell')].every((e) => /drawn/.test(e.className))", 400)
    r.check('RPC2 and RC1 cells are built and drawn', drawn,
            js(c, "[...document.querySelectorAll('.align-cell')].map((e) => e.className + ' ' + e.title)"))

    # -- Bounds: every annotation of the volume, its cells inside -----------------------------------------
    c.wait_for("[...%s.renderer.lines.keys()].filter((k) => k.endsWith('/bounds')).length === 2" % V, 30)
    bounds = js(c, """(async () => { const v = %s, out = {};
        for (const s of v.sources()) { const e = await v._extentOf(s), b = v.renderer.sourceBounds(s);
          out[s] = { n: e?.n, inside: !!e && !!b && b.min.every((x, i) => x >= e.min[i] - 1) && b.max.every((x, i) => x <= e.max[i] + 1),
            row: document.querySelector(`#align-legend tr[data-source="${s}"]`)?.cells[5]?.textContent }; }
        return out; })()""" % V, wait=True)
    r.check('Bounds boxes each volume by all its annotations, its cells inside, and its row gives the count',
            all(v['n'] and v['n'] > 1000 and v['inside'] and 'annotations' in (v['row'] or '') for v in bounds.values()), bounds)
    js(c, "document.getElementById('align-bounds').click(); document.getElementById('align-sheets').click()")
    c.wait_for("[...(%s.renderer.context?.keys() || [])].some((k) => k.startsWith('sheet:RC1:'))" % V, 60)
    c.settle(2)
    sheets = js(c, """(() => ({ boxes: [...%s.renderer.lines.keys()].filter((k) => k.endsWith('/bounds')),
        sheets: [...(%s.renderer.context?.keys() || [])].filter((k) => k.startsWith('sheet:')) }))()""" % (V, V))
    r.check('Bounds off and IPL sheets on: RC1 draws its sheets, RPC2 (no markers) its box instead',
            sheets['boxes'] == ['RPC2/bounds'] and any(k.startswith('sheet:RC1:') for k in sheets['sheets'])
            and not any(k.startswith('sheet:RPC2:') for k in sheets['sheets']), sheets)
    js(c, "document.getElementById('align-sheets').click(); document.getElementById('align-bounds').click()")
    c.settle(2)

    # -- a cube for each volume: a real double-click on a small one looks down that volume's own axis ------
    js(c, """(() => { const s = document.getElementById('align-cubes'); s.value = 'each';
        s.dispatchEvent(new Event('change')); })()""")
    js(c, "document.querySelector('#align-volume [data-source=RPC2]').click()")
    # RC1 turned 30° about X and 20° about Y: none of its axes is one of the shared ones.
    js(c, """(() => { document.querySelector('#align-volume [data-source=RC1]').click();
        for (const [axis, value] of [[0, '30'], [1, '20']]) {
          const b = document.querySelector(`.align-box[data-part="r"][data-axis="${axis}"]`); b.value = value;
          b.dispatchEvent(new Event('change')); }
        document.querySelector('#align-volume [data-source=RPC2]').click(); })()""")
    c.settle(3)
    actions = """(() => { const p = window.sbfsem.alignment, o = document.getElementById('align-other-drafts');
        return { save: document.getElementById('align-save').textContent, saveOn: !document.getElementById('align-save').disabled,
          discard: document.getElementById('align-revert').textContent, discardOn: !document.getElementById('align-revert').disabled,
          others: o.hidden ? [] : [...o.querySelectorAll('button')].map((b) => b.textContent),
          names: { RC1: p._name('RC1'), RPC2: p._name('RPC2') }, rc1: p._changed('RC1') }; })()"""
    other = js(c, actions)
    r.check('RC1 changed, RPC2 edited: Save for Volume RPC2 and Discard changes are off, and RC1 is listed as not saved',
            other['save'] == f"Save for Volume {other['names']['RPC2']}" and not other['saveOn']
            and other['discard'] == 'Discard changes' and not other['discardOn'] and other['others'] == [other['names']['RC1']]
            and other['rc1'], other)
    slots = js(c, """(() => [...document.querySelectorAll('.align-cube-slot')].map((e) => ({ source: e.dataset.source,
        edited: e.classList.contains('edited'), name: e.querySelector('.align-cube-name').textContent,
        scale: e.querySelector('.vc-stage').getBoundingClientRect().width / e.querySelector('.vc-stage').offsetWidth })))()""")
    rail = js(c, """(async () => { const A = await import('/static/js/alignment.js');
        const d = document.querySelector('.align-drawing').getBoundingClientRect();
        const k = document.querySelector('.align-cubes').getBoundingClientRect();
        const canvas = document.querySelector('.align-drawing canvas').getBoundingClientRect();
        return { want: A.cubeRail(2, document.getElementById('align-canvas').clientHeight).scale,
          drawing: [d.left, d.right], cubes: [k.left, k.right], canvas: [canvas.left, canvas.right] }; })()""", wait=True)
    r.check('View cube, Each volume: a cube for each, as large as the column holds, named, the edited one (RPC2) ringed',
            sorted(x['source'] for x in slots) == ['RC1', 'RPC2'] and all(abs(x['scale'] - rail['want']) < 0.02 for x in slots)
            and [x['source'] for x in slots if x['edited']] == ['RPC2'] and all(x['name'] for x in slots), {'slots': slots, 'rail': rail})
    r.check('the cubes stand in a column beside the drawing, never over it: the drawing ends where they start',
            rail['cubes'][0] >= rail['drawing'][1] - 0.5 and rail['canvas'][1] <= rail['cubes'][0] + 0.5, rail)
    stage = "document.querySelector('.align-cube-slot[data-source=RC1] .vc-stage')"
    js(c, "document.getElementById('align-canvas').scrollIntoView({ block: 'center' })")
    steady(c, stage, interval=0.2)
    middle = js(c, f"(() => {{ const b = {stage}.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }})()")
    # A hover 12 screen px right of the middle is 12 / scale of the cube's own pixels.
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=middle[0] + 12, y=middle[1], button='none', buttons=0)
    c.settle(1)
    pointer = js(c, "window.sbfsem.alignment.view.cubes.get('RC1').cube._pointer")
    own = 12 / rail['want']
    r.check(f'a small cube is hit in its own pixels (12 px on screen is {own:.0f} of the cube\'s)',
            pointer and abs(pointer[0] - own) < 1.5 and abs(pointer[1]) < 1.5, pointer)
    for count in (1, 2):
        for kind, b in (('mousePressed', 1), ('mouseReleased', 0)):
            c.send('Input.dispatchMouseEvent', type=kind, x=middle[0], y=middle[1], button='left', buttons=b, clickCount=count)
            time.sleep(0.03)
    # The double-click turns RC1's cube, and the view with it, over about 0.3 s; 30 frames of headless
    # Chrome are 0.06 s, which read it a third of the way there ([0.27, -0.25, 0.93], 2.184.0 to 2.192.0).
    # Wait for the turn to end: the view holds still for a quarter second.
    still = """(() => { const v = %s, o = v.cubes.get('RC1').cube.view.viewFrame().back, now = performance.now();
        const key = o.map((x) => x.toFixed(4)).join();
        if (window.__turnKey !== key) { window.__turnKey = key; window.__turnAt = now; }
        return now - window.__turnAt > 250; })()""" % V
    c.wait_for(still, 5)
    looked = js(c, """(() => { const v = %s, own = v.cubes.get('RC1').cube.view.viewFrame().back, world = v.renderer.viewFrame().back;
        const axisLike = (d) => d.some((x) => Math.abs(Math.abs(x) - 1) < 1e-3);
        return { own, world, ownAxis: axisLike(own), worldAxis: axisLike(world) }; })()""" % V)
    r.check('a real double-click on RC1\'s small cube looks straight down an axis of RC1, turned, not a shared one',
            looked['ownAxis'] and not looked['worldAxis'], looked)
    real_click(c, "document.querySelector('.align-cube-slot[data-source=RC1] .align-cube-name')")
    c.settle(2)
    r.check('a click on a cube\'s name puts its volume in the boxes', js(c, "window.sbfsem.alignment.source") == 'RC1')
    mine = js(c, actions)
    r.check('editing RC1: Save for Volume RC1 and Discard changes are on, and no other volume is waiting',
            mine['save'] == f"Save for Volume {mine['names']['RC1']}" and mine['saveOn'] and mine['discardOn']
            and mine['others'] == [], mine)
    real_click(c, "document.getElementById('align-revert')")
    c.settle(2)
    gone = js(c, actions)
    r.check('Discard changes throws RC1\'s turn away: nothing left to save or discard',
            not gone['rc1'] and not gone['saveOn'] and not gone['discardOn'] and gone['others'] == [], gone)

    # -- Orthographic ------------------------------------------------------------------------------------
    real_click(c, "document.getElementById('align-ortho')")
    c.settle(1)
    r.check('Orthographic: the camera has no perspective', js(c, "%s.renderer.camera.isOrthographicCamera" % V))

    # -- Only, Show all, Opacity, Fade others, Frame -------------------------------------------------------
    row = "document.querySelector('#align-legend tr[data-source=%s]')"
    real_click(c, "[...%s.querySelectorAll('button')].find((b) => b.textContent === 'Only')" % (row % 'RPC2'))
    c.settle(2)
    only = js(c, """(() => { const v = %s, mesh = (s) => [...v.renderer.meshes].find(([k]) => k.startsWith(s + '/'))?.[1];
        return { rc1: mesh('RC1')?.visible, rpc2: mesh('RPC2')?.visible, cubes: [...v.cubes.keys()],
          box: v.renderer.lines.has('RC1/bounds'), row: %s.querySelector('input[type=checkbox]').checked }; })()"""
              % (V, row % 'RC1'))
    r.check('Only RPC2: RC1\'s cells, box and cube are taken off and its Show unticked',
            only['rc1'] is False and only['rpc2'] is True and only['cubes'] == ['RPC2'] and not only['box'] and not only['row'], only)
    real_click(c, "document.getElementById('align-show-all')")
    c.settle(2)
    shown = js(c, """(() => ({ hidden: [...%s.hidden], meshes: [...%s.renderer.meshes].map(([k, m]) => [k, m.visible]),
        disabled: document.getElementById('align-show-all').disabled }))()""" % (V, V))
    r.check('Show all puts it back', not shown['hidden'] and all(on for _, on in shown['meshes']), shown)
    js(c, """(() => { const s = %s.querySelector('input[type=range]'); s.value = '0.4';
        s.dispatchEvent(new Event('input')); s.dispatchEvent(new Event('change')); })()""" % (row % 'RC1'))
    c.settle(1)
    # A cell's surface is a group of two meshes (its front and back faces), drawn at one opacity.
    opacity = "[...%s.renderer.meshes].find(([k]) => k.startsWith('RC1/'))[1].children[0].material.opacity" % V
    # Where a volume's cells are drawn, placement included: each mesh's box in the world.
    world_box = """((prefix) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        for (const [k, g] of %s.renderer.meshes) { if (!k.startsWith(prefix + '/')) continue; g.updateMatrixWorld(true);
          g.traverse((m) => { if (!m.geometry) return; m.geometry.computeBoundingBox();
            const b = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld);
            b.min.toArray().forEach((x, i) => { lo[i] = Math.min(lo[i], x); });
            b.max.toArray().forEach((x, i) => { hi[i] = Math.max(hi[i], x); }); }); }
        return [lo, hi]; })""" % V
    first = js(c, opacity)
    js(c, "document.querySelector('#align-volume [data-source=RPC2]').click()")
    real_click(c, "document.getElementById('align-fade')")
    c.settle(1)
    faded = js(c, opacity)
    real_click(c, "document.getElementById('align-fade')")
    c.settle(1)
    r.check('RC1\'s Opacity 0.4 draws it so; Fade others with RPC2 edited, a quarter of that; off, back',
            abs(first - 0.4) < 1e-6 and abs(faded - 0.1) < 1e-6 and abs(js(c, opacity) - 0.4) < 1e-6,
            {'set': first, 'faded': faded})
    real_click(c, "[...%s.querySelectorAll('button')].find((b) => b.textContent === 'Frame')" % (row % 'RPC2'))
    c.settle(2)
    framed = js(c, """(() => { const [lo, hi] = %s('RPC2');
        return { target: %s.renderer.controls.target.toArray(), center: lo.map((x, i) => (x + hi[i]) / 2) }; })()"""
                % (world_box, V))
    r.check('Frame RPC2: the view turns about the middle of its cells',
            all(abs(a - b) < 1 for a, b in zip(framed['target'], framed['center'], strict=True)), framed)

    # -- Side by side --------------------------------------------------------------------------------------
    real_click(c, "document.getElementById('align-spread')")
    c.settle(2)
    spread = js(c, """(() => { const v = %s, box = %s;
        const x = Object.fromEntries(v.sources().map((s) => { const [lo, hi] = box(s); return [s, [lo[0], hi[0]]]; }));
        return { x, offsets: v.offsets, sources: v.sources() }; })()""" % (V, world_box))
    first_src, second_src = spread['sources'][0], spread['sources'][1]
    # The row is by the cells' boxes: the second is moved (left or right) to start a gap past the first's end,
    # at least 10 µm, a tenth of the widest.
    gap = spread['x'][second_src][0] - spread['x'][first_src][1]
    widest = max(hi - lo for lo, hi in spread['x'].values())
    r.check('Side by side: the first volume stays, the next starts a gap after it along X',
            spread['offsets'].get(first_src) == 0 and second_src in spread['offsets']
            and abs(gap - max(10, widest / 10)) < 0.01, {**spread, 'gap': gap})
    real_click(c, "document.getElementById('align-spread')")
    c.settle(2)
    back = js(c, """(() => { const v = %s; return { offsets: v.offsets,
        moved: v.sources().filter((s) => Math.abs(v.renderer.placement(s).t[0] - (v.placements.get(s)?.t?.[0] ?? 0)) > 1e-6) }; })()""" % V)
    r.check('off, every volume is drawn where its placement puts it', back['offsets'] == {} and back['moved'] == [], back)

    # -- kept across a reload ----------------------------------------------------------------------------
    kept = js(c, "JSON.parse(localStorage.getItem('sbfsem:alignment-view'))")
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)
    open_section()
    c.wait_for("!!window.sbfsem.alignment.view", 20)
    now = js(c, """(() => ({ view: window.sbfsem.alignment.view.viewState(), cubes: document.getElementById('align-cubes').value,
        ortho: document.getElementById('align-ortho').checked,
        rc1: document.querySelector('#align-legend tr[data-source=RC1] input[type=range]')?.value }))()""")
    r.check('a reload keeps the view: Each volume, Orthographic, RC1 at 0.4',
            kept['cubes'] == 'each' and kept['ortho'] and kept['opacity'] == {'RC1': 0.4} and now['view'] == kept
            and now['cubes'] == 'each' and now['ortho'] and now['rc1'] == '0.4', {'kept': kept, 'now': now})
    js(c, "[...document.querySelectorAll('.align-cell .align-remove')].forEach((b) => b.click())")
    js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]'); localStorage.removeItem('sbfsem:alignment-view')")

def alignmentfull(c: Chrome, r: Report, ctx):
    """Settings → Volume alignment over the whole screen (2.155.0), on RPC2 c2 and RC1 c3679: a real click on
    ⛶ Full screen in the section's bar puts the section over the whole page (and asks the browser's full
    screen for the page's root, so what opens over the page still shows), its settings, cells, switches and
    volumes in view down the left, the view as large as the rest of the screen and drawn at that size, its
    cubes in one column beside it; Esc (a real key) puts every part back where it was built and leaves the
    browser's full screen; folding the section and leaving the tab come back too.  Saves nothing."""
    r.start('alignmentfull: Settings → Volume alignment in full screen (2.155.0)')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, "localStorage.setItem('sbfsem:alignment-cells', %s); localStorage.removeItem('sbfsem:alignment-view')"
       % json.dumps(json.dumps([{'source': 'RPC2', 'id': 2}, {'source': 'RC1', 'id': 3679}])))
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)
    section = "document.getElementById('settings-alignment')"

    def open_section():
        js(c, "document.querySelector('[data-view=settings]').click()")
        c.wait_for("!!document.getElementById('settings-alignment')"
                   " && document.querySelectorAll('#align-volume [data-source]').length > 1", 20)
        js(c, """(() => { const s = document.getElementById('settings-alignment');
            if (!s.classList.contains('open')) s.querySelector('.drawer-head').click(); })()""")
        c.settle(2)

    open_section()
    drawn = c.wait_for("document.querySelectorAll('.align-cell').length === 2"
                       " && [...document.querySelectorAll('.align-cell')].every((e) => /drawn/.test(e.className))", 400)
    r.check('RPC2 c2 and RC1 c3679 are built and drawn', drawn,
            js(c, "[...document.querySelectorAll('.align-cell')].map((e) => e.className)"))

    measure = """(async () => { const A = await import('/static/js/alignment.js');
        const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; };
        const s = %s, canvas = document.getElementById('align-canvas'), drawing = document.querySelector('.align-drawing');
        const gl = drawing.querySelector('canvas'), cubes = document.querySelector('.align-cubes');
        const where = (e) => e.closest('.align-side') ? 'side' : e.closest('.align-view') ? 'view' : 'none';
        const c = canvas.getBoundingClientRect(), hit = document.elementFromPoint(c.left + c.width / 3, c.top + c.height / 2);
        const bar = s.querySelector(':scope > .drawer-bar').getBoundingClientRect();
        return { full: s.classList.contains('align-full'), page: document.documentElement.classList.contains('align-full-page'),
          section: box(s), canvas: box(canvas), drawing: box(drawing), gl: [gl.clientWidth, gl.clientHeight],
          cubes: box(cubes), scale: Number(cubes.style.getPropertyValue('--cube-scale')),
          cols: cubes.style.getPropertyValue('--cube-cols'), want: A.cubeRail(2, canvas.clientHeight),
          side: box(document.querySelector('.align-side')), bar: bar.bottom,
          edit: where(document.querySelector('.align-edit')), tools: where(document.querySelector('.align-view-tools')),
          legend: where(document.getElementById('align-legend')),
          order: [...document.querySelector('.align-view').children].map((e) => e.className.split(' ')[0]),
          hit: !!hit && drawing.contains(hit), fs: document.fullscreenElement === document.documentElement,
          button: document.getElementById('align-full').textContent,
          pressed: document.getElementById('align-full').getAttribute('aria-pressed'),
          vw: innerWidth, vh: innerHeight }; })()""" % section
    before = js(c, measure, wait=True)
    r.check('the section bar has ⛶ Full screen; the view starts 440 px tall with the cells and switches above it',
            before['button'] == '⛶ Full screen' and abs(before['canvas'][3] - 440) < 1.5 and before['tools'] == 'view'
            and before['legend'] == 'view' and not before['full'], before)

    real_click(c, "document.getElementById('align-full')")
    c.settle(4)
    c.wait_for("Math.abs(document.querySelector('.align-drawing canvas').clientHeight"
               " - document.querySelector('.align-drawing').clientHeight) < 1.5", 5)
    after = js(c, measure, wait=True)
    vw, vh = after['vw'], after['vh']
    r.check('a real click puts the section over the whole page, the button now Exit full screen',
            after['full'] and after['page'] and all(abs(a - b) < 1.5 for a, b in zip(after['section'], [0, 0, vw, vh], strict=True))
            and after['hit'] and after['button'] == '✕ Exit full screen' and after['pressed'] == 'true', after)
    r.check("the browser's full screen is asked for the page's root (what opens over the page still shows)",
            after['fs'], after['fs'])
    r.check('the view as large as the rest of the screen: over 60 % of its width and 85 % of its height under the bar, '
            'larger than before both ways',
            after['canvas'][2] >= 0.6 * vw and after['canvas'][3] >= 0.85 * (vh - after['bar'])
            and after['canvas'][2] > before['canvas'][2] and after['canvas'][3] > before['canvas'][3] * 1.4,
            {'before': before['canvas'], 'after': after['canvas'], 'vw': vw, 'vh': vh})
    r.check('drawn at that size, its cubes in one column beside it at the size the column holds',
            abs(after['gl'][0] - after['drawing'][2]) < 1.5 and abs(after['gl'][1] - after['drawing'][3]) < 1.5
            and after['cubes'][0] >= after['drawing'][0] + after['drawing'][2] - 0.5
            and abs(after['scale'] - after['want']['scale']) < 0.01 and after['cols'] == str(after['want']['cols']),
            after)
    r.check('its settings, cells, switches and volumes in view in a column down the left, beside the view',
            after['edit'] == after['tools'] == after['legend'] == 'side' and after['side']
            and after['side'][0] + after['side'][2] <= after['canvas'][0] + 0.5 and after['order'][0] == 'align-canvas',
            after)

    c.key('Escape')
    c.settle(4)
    back = js(c, measure, wait=True)
    r.check('Esc (a real key) puts every part back where it was built and leaves the browser\'s full screen',
            not back['full'] and not back['page'] and not back['fs'] and back['order'] == before['order']
            and back['tools'] == back['legend'] == 'view' and abs(back['canvas'][3] - 440) < 1.5
            and back['button'] == '⛶ Full screen' and back['pressed'] == 'false'
            and abs(back['scale'] - before['scale']) < 0.01 and back['cols'] == before['cols'], back)

    real_click(c, "document.getElementById('align-full')")
    c.settle(3)
    js(c, "%s.querySelector(':scope > .drawer-bar .drawer-head').click()" % section)
    c.settle(3)
    folded = js(c, measure, wait=True)
    r.check('folding the section comes back too', not folded['full'] and not folded['page'] and not folded['fs'],
            folded)
    open_section()
    real_click(c, "document.getElementById('align-full')")
    c.settle(3)
    js(c, "document.querySelector('.tab[data-view=render]').click()")
    c.settle(3)
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.settle(3)
    left = js(c, measure, wait=True)
    r.check('leaving the tab comes back too: the section is in its place in Settings again',
            not left['full'] and not left['page'] and not left['fs'] and left['order'] == before['order'], left)


def settingslayout(c: Chrome, r: Report, ctx):
    """The Settings tab arranged by the person (2.147.0): a section dragged by its grip with a real mouse
    to the other column and under both, moved by keys, its body made shorter by its foot and back by a
    double-click, the divider between the columns dragged, moved by keys and put back; all of it kept
    across a reload, one column with the server's first in a narrow tab, and Reset layout."""
    r.start('settingslayout: the Settings tab\'s sections moved, resized and kept (2.147.0)')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("document.querySelectorAll('#settings-panel .settings-grip').length >= 6"
               " && !document.querySelector('.settings-activity').hidden", 20)
    c.settle(3)
    where = """(() => ({ regions: Object.fromEntries([...document.querySelectorAll('.settings-region')].map((e) =>
        [e.dataset.region, [...e.children].filter((s) => s.dataset.section).map((s) => s.dataset.section)])),
      kept: JSON.parse(localStorage.getItem('sbfsem:settings-layout') || 'null'),
      split: document.getElementById('settings-panel').style.getPropertyValue('--settings-split'),
      left: document.querySelector('[data-region=left]').getBoundingClientRect().width,
      right: document.querySelector('[data-region=right]').getBoundingClientRect().width,
      you: document.querySelector('[data-section=you] > .drawer-body').getBoundingClientRect().height,
      youSet: document.querySelector('[data-section=you] > .drawer-body').style.height }))()"""
    start = js(c, where)
    r.check('at first, a site admin\'s layout: This server and Activity on the right, the rest on the left, nothing kept',
            start['regions'] == {'left': ['you', 'browser', 'volumes', 'alignment', 'speeds', 'correction-log'],
                                 'right': ['server', 'activity'], 'wide': []} and start['kept'] is None, start)
    parts = js(c, """(() => [...document.querySelectorAll('#settings-panel .settings-section')].every((s) =>
        s.querySelector(':scope > .drawer-bar > .settings-grip') && s.querySelector(':scope > .settings-resize')))()""")
    r.check('every section has a grip in its bar and a foot to size it, and the tab a Reset layout',
            parts and js(c, "!!document.getElementById('settings-reset-layout')"))

    def center(expr):
        # The tab's scrollbar comes and goes as its sections fill in, moving the columns 15 px: measured still.
        steady(c, expr, timeout=8.0, interval=0.4)
        return js(c, f"(() => {{ const b = ({expr}).getBoundingClientRect(); return [b.left + b.width / 2, "
                     f"b.top + b.height / 2]; }})()")

    def drag(start_xy, end_xy, mid=None, steps=10):
        """A real drag with the mouse: pressed at `start_xy`, moved in steps (through `mid()`'s point, asked
        for once the drag has begun, when given), let go at `end_xy` (or the point `mid` gave)."""
        def move(x, y, b):
            # A move with the button held is sent as one (button 'left'): Chrome takes a 'none' as a hover.
            c.send('Input.dispatchMouseEvent', type='mouseMoved', x=x, y=y, button='left' if b else 'none', buttons=b,
                   clickCount=0)
            time.sleep(0.03)
        move(*start_xy, 0)
        c.send('Input.dispatchMouseEvent', type='mousePressed', x=start_xy[0], y=start_xy[1], button='left',
               buttons=1, clickCount=1)
        move(start_xy[0] + 6, start_xy[1] + 6, 1)
        target = mid() if mid else end_xy
        for k in range(1, steps + 1):
            move(start_xy[0] + (target[0] - start_xy[0]) * k / steps, start_xy[1] + (target[1] - start_xy[1]) * k / steps, 1)
        c.send('Input.dispatchMouseEvent', type='mouseReleased', x=target[0], y=target[1], button='left', buttons=0,
               clickCount=1)
        time.sleep(0.05)

    def scroll_to(expr):
        js(c, f"({expr}).scrollIntoView({{ block: 'center' }})")
        c.settle(2)

    # -- dragged by the grip: to the other column, then under both ------------------------------------
    scroll_to("document.querySelector('[data-section=browser]')")
    # Activity's place is asked once the drag has begun: the sections above it grow as their live answers
    # arrive, slower on a server still busy with the section before (after `layout`, Activity measured at
    # y 101 was at 681 when the drag ended, and This browser went above Server instead).
    steady(c, "document.querySelector('[data-section=activity]')", timeout=8.0, interval=0.4)
    activity = """(() => { const b = document.querySelector('[data-section=activity]').getBoundingClientRect();
        return [b.left + 60, b.top + 8]; })()"""
    drag(center("document.querySelector('[data-section=browser] .settings-grip')"), None, mid=lambda: js(c, activity))
    c.settle(1)
    moved = js(c, where)
    r.check('This browser dragged by its grip onto Activity goes above it in the right column, and is kept',
            moved['regions']['right'] == ['server', 'browser', 'activity']
            and 'browser' not in moved['regions']['left'] and moved['kept'] == {**moved['kept'], 'right': ['server', 'browser', 'activity']},
            moved)
    scroll_to("document.querySelector('[data-section=speeds]')")
    wide_mid = ("(() => { const b = document.querySelector('[data-region=wide]').getBoundingClientRect();"
                " return [b.left + b.width / 2, b.top + Math.min(20, b.height / 2)]; })()")
    drag(center("document.querySelector('[data-section=speeds] .settings-grip')"), None, mid=lambda: js(c, wide_mid))
    c.settle(1)
    wide = js(c, where)
    shown = js(c, """(() => ({ wide: getComputedStyle(document.querySelector('[data-region=wide]')).display,
        width: document.querySelector('[data-section=speeds]').getBoundingClientRect().width,
        panel: document.querySelector('.settings-cols').getBoundingClientRect().width }))()""")
    r.check('Render speeds dragged under both columns: the full width, and the region shows while a section is dragged',
            wide['regions']['wide'] == ['speeds'] and shown['wide'] != 'none'
            and abs(shown['width'] - shown['panel']) <= 2, {**wide, **shown})

    # -- keys on a grip ------------------------------------------------------------------------------
    js(c, "document.querySelector('[data-section=volumes] .settings-grip').focus()")
    c.key('ArrowRight')
    c.key('ArrowUp')
    c.settle(1)
    keyed = js(c, where)
    focused = js(c, "document.activeElement === document.querySelector('[data-section=volumes] .settings-grip')")
    r.check('→ moves a section to the next region and ↑ up a place, its grip kept focused',
            keyed['regions']['right'][:2] in (['server', 'volumes'], ['volumes', 'server'])
            and 'volumes' not in keyed['regions']['left'] and focused, keyed)

    # -- a section's foot and the divider ------------------------------------------------------------
    scroll_to("document.querySelector('[data-section=you]')")
    before = js(c, where)
    foot = center("document.querySelector('[data-section=you] > .settings-resize')")
    drag(foot, [foot[0], foot[1] - 90])
    c.settle(1)
    shorter = js(c, where)
    r.check('Your settings\' foot dragged up 90 px makes its body that much shorter, scrolling, and is kept',
            abs((before['you'] - shorter['you']) - 90) <= 4 and shorter['kept']['heights'].get('you') == round(shorter['you'])
            and js(c, "getComputedStyle(document.querySelector('[data-section=you] > .drawer-body')).overflowY") == 'auto',
            {'before': before['you'], 'after': shorter['you'], 'kept': shorter['kept']['heights']})
    steady(c, "document.querySelector('.settings-split')", timeout=8.0, interval=0.4)
    # The divider is as tall as the columns: pressed near the top of what the window shows of it.
    split = js(c, """(() => { const b = document.querySelector('.settings-split').getBoundingClientRect();
        return [b.left + b.width / 2, Math.max(b.top, 0) + 60]; })()""")
    drag(split, [split[0] - 150, split[1]])
    c.settle(1)
    narrower = js(c, where)
    r.check('the divider dragged 150 px left: the left column that much narrower, the right wider, kept',
            abs((before['left'] - narrower['left']) - 150) <= 6 and narrower['right'] > before['right'] + 140
            and narrower['kept']['split'] < 0.62, {'before': [before['left'], before['right']],
                                                   'after': [narrower['left'], narrower['right']], 'kept': narrower['kept']['split']})
    js(c, "document.querySelector('.settings-split').focus()")
    c.key('ArrowRight')
    c.settle(1)
    stepped = js(c, where)
    r.check('→ on the divider widens the left column a step', abs(stepped['kept']['split'] - (narrower['kept']['split'] + 0.02)) < 1e-6,
            [narrower['kept']['split'], stepped['kept']['split']])

    # -- kept across a reload; narrow; Reset layout -------------------------------------------------------
    kept = stepped['kept']
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("document.querySelectorAll('#settings-panel .settings-grip').length >= 6"
               " && !document.querySelector('.settings-activity').hidden", 20)
    c.settle(3)
    again = js(c, where)
    r.check('a reload lays the tab out as it was left: places, the height and the divider',
            again['regions'] == {r_: kept[r_] for r_ in ('left', 'right', 'wide')} and abs(again['you'] - kept['heights']['you']) <= 1
            and again['split'] == str(kept['split']), {'kept': kept, 'now': again})
    c.emulate('mac', 760, 800)
    c.settle(2)
    narrow = js(c, """(() => { const b = (s) => document.querySelector(s).getBoundingClientRect(),
        tab = b('#settings-panel');
        return { first: b('.settings-server').bottom <= b('.settings-you').top + 1,
          fits: [...document.querySelectorAll('#settings-panel .settings-section')].filter((s) => !s.hidden)
            .every((s) => s.getBoundingClientRect().right <= tab.right + 1),
          split: getComputedStyle(document.querySelector('.settings-split')).display }; })()""")
    c.emulate('mac', 1440, 900)
    c.settle(2)
    r.check('in a narrow tab, one column, the right column\'s first, no section wider than the tab, no divider',
            narrow['first'] and narrow['fits'] and narrow['split'] == 'none', narrow)
    js(c, "document.querySelector('[data-section=you] > .settings-resize').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))")
    c.settle(1)
    natural = js(c, where)
    r.check('a double-click on a foot puts the section back to as tall as it is', natural['youSet'] == ''
            and 'you' not in natural['kept']['heights'], natural)
    real_click(c, "document.getElementById('settings-reset-layout')")
    c.settle(1)
    reset = js(c, where)
    r.check('Reset layout puts every section, height and the divider back and forgets the layout',
            reset['regions'] == start['regions'] and reset['kept'] is None and reset['split'] == '0.62'
            and reset['youSet'] == '', reset)

def alignmentgrid(c: Chrome, r: Report, ctx):
    """Settings → Volume alignment's grid (the volume-alignment plan's stage 3): --source laid flat by
    a Warp draft, a 4 × 4 grid made over its markers, a handle dragged with a real mouse along the
    volume's Z, offsets typed, one that would close the sheets refused, Revert, and (on a server on
    this machine) the grid saved for everyone, a flattened mesh moved by it, and --source's Flatten
    and grid always put back."""
    r.start('alignmentgrid: Settings → Volume alignment, a grid on the flattened IPL (stage 3)')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    # An empty list kept: the view starts with no cells (the default cells are alignmentcolors').
    js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]')")
    home, key = ctx.source, f'{ctx.source}/{ctx.cell}'
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("!!document.getElementById('settings-alignment')"
               " && document.querySelectorAll('#align-volume [data-source]').length > 1", 20)
    js(c, """(() => { const s = document.getElementById('settings-alignment');
        if (!s.classList.contains('open')) s.querySelector('.drawer-head').click(); })()""")
    c.settle(2)
    r.check('its drawer opens', js(c, "document.getElementById('settings-alignment').classList.contains('open')") is True)
    js(c, """(() => { const v = document.getElementById('align-cell-volume'); v.value = %s;
        document.getElementById('align-cell-ids').value = %s; document.getElementById('align-add').click(); })()"""
       % (json.dumps(home), json.dumps(str(ctx.cell))))
    drawn = c.wait_for("[...document.querySelectorAll('.align-cell')].some((e) => e.classList.contains('drawn'))", 240)
    r.check('the cell is drawn on the view', drawn)
    js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % json.dumps(home))

    def change(box, value):
        js(c, """(() => { const b = document.getElementById(%s); if (b.type === 'checkbox') b.checked = %s;
            else b.value = %s; b.dispatchEvent(new Event('change')); })()"""
           % (json.dumps(box), 'true' if value is True else 'false', json.dumps(value)))

    row = """(() => { const g = (id) => document.getElementById(id);
        return { size: g('align-grid-size').value, disabled: g('align-grid-size').disabled,
          options: [...g('align-grid-size').options].map((o) => o.value), point: g('align-grid-point').textContent,
          inl: g('align-grid-inl').value, gcl: g('align-grid-gcl').value, inlOff: g('align-grid-inl').disabled,
          note: g('align-grid-note').textContent, problem: document.querySelector('.align-problem')?.hidden === false
            ? document.querySelector('.align-problem').textContent : '', save: g('align-save').disabled,
          line: document.querySelector('.align-saved').textContent }; })()"""
    before = js(c, row)
    r.check('with Flatten Off there is no grid to make', before['disabled'] and 'Tilt or Warp' in before['note'], before)
    change('align-flatten', 'warp')
    change('align-sheets', True)
    change('align-flat-preview', True)
    flat = c.wait_for("""(() => { const v = window.sbfsem.alignment.view;
        return v.meshes.get(%s)?.ipl_flatten_by === 'warp' && v.bare.has(%s) && v.bare.has(%s); })()"""
                      % (json.dumps(key), json.dumps(key), json.dumps(f'sheet:{home}:GCL')), 90)
    asked = js(c, "window.sbfsem.alignment.view.drawnFlat.get(%s)" % json.dumps(key))
    r.check('Flatten (preview) asks the server for the surface laid flat with no grid (ipl_grid none)',
            flat and '"ipl_grid":"none"' in (asked or ''), asked)
    offered = js(c, row)
    r.check('Warp offers the grid sizes', not offered['disabled'] and '4x4' in offered['options']
            and offered['size'] == '', offered)

    change('align-grid-size', '4x4')
    made = c.wait_for("""(() => { const v = window.sbfsem.alignment.view, e = v.grids.get(%s);
        return !!e?.grid && Number.isFinite(e.gclZ) && v.renderer.points.has(%s) && v.renderer.lines.has(%s); })()"""
                      % (json.dumps(home), json.dumps(f'{home}/grid-handles'), json.dumps(f'{home}/grid-lattice')), 20)
    frame = js(c, "fetch('/api/volumes/' + %s + '/flatten-frame?by=warp').then((x) => x.json())" % json.dumps(home),
               wait=True)
    grid = js(c, "window.sbfsem.alignment.view.grids.get(%s)" % json.dumps(home))
    r.check('a 4 × 4 grid is spread over the markers\' frame, its handles and lattice drawn',
            made and grid['grid']['nx'] == 4 and grid['grid']['x_um'] == frame['x_um']
            and grid['grid']['y_um'] == frame['y_um'] and abs(grid['gclZ'] - frame['gcl_z_um']) < 1e-6,
            {'grid': grid, 'frame': frame})
    drafted = js(c, row)
    r.check('the grid is a draft, offered to save', 'Grid draft, not saved: 4 × 4' in drafted['line']
            and not drafted['save'] and drafted['inlOff'], drafted)

    # -- a handle dragged with a real mouse: the lattice point nearest the cell, which moves it --------------
    js(c, "document.getElementById('align-canvas').scrollIntoView({ block: 'center' })")
    c.settle(3)
    # The handle where the window shows it: what scrolls the view is scrolled to bring it to the middle.
    place = """(() => { const v = window.sbfsem.alignment.view, { grid, gclZ } = v.grids.get(%s);
        const b = v.bare.get(%s).xyz; let sx = 0, sy = 0, sz = 0, n = 0;
        for (let k = 0; k < b.length; k += 3) { sx += b[k]; sy += b[k + 1]; sz += b[k + 2]; n += 1; }
        // The sheet nearer the cell: a cell beyond the INL moves with the INL's offsets alone.
        const layer = sz / n / gclZ < 0.5 ? 'inl' : 'gcl';
        const fx = (grid.nx - 1) / (grid.x_um[1] - grid.x_um[0]), fy = (grid.ny - 1) / (grid.y_um[1] - grid.y_um[0]);
        const i = Math.min(grid.nx - 1, Math.max(0, Math.round((sx / n - grid.x_um[0]) * fx)));
        const j = Math.min(grid.ny - 1, Math.max(0, Math.round((sy / n - grid.y_um[0]) * fy)));
        const x = grid.x_um[0] + i / fx, y = grid.y_um[0] + j / fy;
        const [p] = v.renderer.projectPoints(%s, [x, y, layer === 'inl' ? 0 : gclZ]);
        const hit = v.handleAt(p[0], p[1]);
        const under = document.elementFromPoint(p[0], p[1]);
        return { x: p[0], y: p[1], i, j, layer, hit, under: under === v.renderer.webgl.domElement ? 'canvas'
          : under ? `${under.tagName}#${under.id}.${under.className}` : null,
          viewport: [innerWidth, innerHeight] }; })()""" % (json.dumps(home), json.dumps(key),
                                                          json.dumps(f'{home}/grid-handles'))
    at = js(c, place)
    if not 40 < at['y'] < at['viewport'][1] - 40:
        js(c, """(() => { let e = document.getElementById('align-canvas'), dy = %f;
            while (e && e !== document.body) {
              const o = getComputedStyle(e).overflowY;
              if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight) { e.scrollBy(0, dy); return e.id; }
              e = e.parentElement;
            }
            window.scrollBy(0, dy); return 'window'; })()""" % (at['y'] - at['viewport'][1] / 2))
        c.settle(3)
        at = js(c, place)
    pi, pj, layer = at['i'], at['j'], at['layer']
    other_layer = 'gcl' if layer == 'inl' else 'inl'
    r.check(f'the {layer.upper()} handle at point {pi + 1}, {pj + 1} (nearest the cell) is found under its place '
            'on screen', at['hit'] and at['hit']['layer'] == layer and at['hit']['i'] == pi and at['hit']['j'] == pj
            and at['under'] == 'canvas', at)
    camera = js(c, "(() => { const c = window.sbfsem.alignment.view.renderer.camera; "
                   "return [c.position.x, c.position.y, c.position.z]; })()")

    def mouse(kind, x, y, buttons):
        c.send('Input.dispatchMouseEvent', type=kind, x=x, y=y, button='left' if kind != 'mouseMoved' else 'none',
               buttons=buttons, clickCount=1 if kind != 'mouseMoved' else 0)

    x0, y0 = at['x'], at['y']
    mouse('mouseMoved', x0, y0, 0)
    mouse('mousePressed', x0, y0, 1)
    for k in range(1, 9):
        mouse('mouseMoved', x0, y0 - 5 * k, 1)
        c.settle(1)
    mouse('mouseReleased', x0, y0 - 40, 0)
    c.settle(3)
    dragged = js(c, """(() => { const a = window.sbfsem.alignment, g = a.gridDraft(%s);
        const cam = a.view.renderer.camera;
        return { gcl: g.gcl_um[%d][%d], inl: g.inl_um[%d][%d], point: a.point,
          camera: [cam.position.x, cam.position.y, cam.position.z] }; })()""" % (json.dumps(home), pj, pi, pj, pi))
    r.check(f'dragging the handle up moves its {layer.upper()} offset, and chooses it',
            dragged[layer] != 0 and dragged[other_layer] == 0
            and dragged['point'] == {'source': home, 'i': pi, 'j': pj, 'layer': layer}, dragged)
    r.check('the view does not turn under the drag',
            max(abs(a - b) for a, b in zip(dragged['camera'], camera, strict=True)) < 1e-6, {'before': camera, **dragged})
    movement = """(() => { const v = window.sbfsem.alignment.view, out = {};
        for (const key of %s) {
          const b = v.bare.get(key), o = v.renderer.meshes.get(key) || v.renderer.context.get(key);
          const m = o.isMesh ? o : o.children.find((c) => c.userData.part === 'surface');
          const a = m.geometry.getAttribute('position').array; let z = 0, xy = 0;
          for (let k = 0; k < a.length; k += 3) {
            z = Math.max(z, Math.abs(a[k + 2] - b.xyz[k + 2]));
            xy = Math.max(xy, Math.abs(a[k] - b.xyz[k]), Math.abs(a[k + 1] - b.xyz[k + 1]));
          }
          out[key] = { z, xy };
        }
        return out; })()""" % json.dumps([key, f'sheet:{home}:{layer.upper()}'])
    moved = js(c, movement)
    r.check(f'the cell\'s surface and the {layer.upper()} sheet move along Z with it, and only along Z',
            all(m['z'] > 0.01 and m['xy'] == 0 for m in moved.values()), moved)
    shown = js(c, row)
    r.check('the row shows the chosen point and its offsets', shown['point'] == f'Point {pi + 1}, {pj + 1}'
            and float(shown[layer]) == dragged[layer] and not shown['inlOff'], shown)

    # -- typed offsets, and one that would close the sheets ----------------------------------------------
    change('align-grid-inl', '2.345')
    typed = js(c, "window.sbfsem.alignment.gridDraft(%s).inl_um[%d][%d]" % (json.dumps(home), pj, pi))
    r.check('a typed INL offset is kept to 0.01 µm', typed == 2.35, typed)
    gcl_z = grid['gclZ']
    closing = round(-gcl_z * 0.95 + 2.35, 2) if gcl_z > 0 else round(-gcl_z * 0.95, 2)
    before_gcl = js(c, "window.sbfsem.alignment.gridDraft(%s).gcl_um[%d][%d]" % (json.dumps(home), pj, pi))
    change('align-grid-gcl', str(closing))
    refused = js(c, row)
    after_gcl = js(c, "window.sbfsem.alignment.gridDraft(%s).gcl_um[%d][%d]" % (json.dumps(home), pj, pi))
    r.check('a GCL offset that brings the sheets within 10% is refused and not drawn',
            f'Not drawn: at point {pi + 1}, {pj + 1}' in refused['problem'] and after_gcl == before_gcl,
            {'closing': closing, 'gclZ': gcl_z, **refused})

    js(c, "document.getElementById('align-revert').click()")
    c.settle(3)
    reverted = js(c, """(() => { const v = window.sbfsem.alignment.view, b = v.bare.get(%s);
        const o = v.renderer.meshes.get(%s); const m = o.isMesh ? o : o.children.find((c) => c.userData.part === 'surface');
        const a = m.geometry.getAttribute('position').array; let most = 0;
        for (let k = 0; k < a.length; k += 1) most = Math.max(most, Math.abs(a[k] - b.xyz[k]));
        return { most, grid: !!v.grids.get(%s), handles: v.renderer.points.has(%s),
          flatten: document.getElementById('align-flatten').value }; })()"""
                  % (json.dumps(key), json.dumps(key), json.dumps(home), json.dumps(f'{home}/grid-handles')))
    r.check('Revert takes the grid away and the surface back as the server laid it flat',
            reverted['most'] == 0 and not reverted['grid'] and not reverted['handles'] and reverted['flatten'] == '',
            reverted)

    # -- saved for everyone, then put back ---------------------------------------------------------------
    local = urllib.parse.urlparse(ctx.url).hostname in ('127.0.0.1', 'localhost', '::1')
    if not local:
        r.check('the save is checked only against a server on this machine', True, ctx.url)
        return
    try:
        change('align-flatten', 'warp')
        change('align-grid-size', '4x4')
        c.wait_for("!!window.sbfsem.alignment.view.grids.get(%s)?.grid" % json.dumps(home), 20)
        js(c, "window.sbfsem.alignment.point = { source: %s, i: 2, j: 1, layer: 'inl' }; "
              "window.sbfsem.alignment._drawGrid()" % json.dumps(home))
        change('align-grid-inl', '-3')
        js(c, "document.getElementById('align-save').click()")
        saved = c.wait_for("/grid 4 × 4/.test(document.getElementById('align-status').textContent)", 15)
        listed = js(c, """fetch('/api/volumes').then((x) => x.json()).then((l) => {
            const v = l.find((e) => e.name === %s); return { flatten: v.flatten, grid: v.flatten_grid }; })"""
                    % json.dumps(home), wait=True)
        warp = (listed.get('grid') or {}).get('warp') or {}
        r.check('Save keeps Warp and its grid for everyone', saved and listed['flatten'] == 'warp'
                and warp.get('nx') == 4 and warp.get('inl_um', [[0] * 4] * 4)[1][2] == -3
                and 'tilt' not in (listed.get('grid') or {}), listed)
        history = js(c, "fetch('/api/volumes/settings').then((x) => x.json()).then((a) => a.history.slice(0, 3)"
                        ".map((h) => h.key))", wait=True)
        r.check('the history names the grid', 'flatten_grid' in history, history)
        token = js(c, "import('/static/js/flatgrid.js').then((G) => G.gridToken(%s))" % json.dumps(warp), wait=True)
        speed = js(c, "window.sbfsem.alignment.view.drawnFlat.get(%s)" % json.dumps(key))
        base = {k: v for k, v in json.loads(speed or '{}').items() if k != 'ipl_grid'} if speed else {}
        meshes = js(c, """(async () => { const a = window.sbfsem.api, opts = %s, out = {};
            const ask = (extra) => a.mesh(%s, %d, { ...opts, ...extra });
            for (const [name, extra] of [['token', { ipl_grid: %s }], ['none', { ipl_grid: 'none' }]]) {
              const m = await ask(extra); out[name] = { grid: m.ipl_flatten_grid ?? null, z: [...m.vertices.slice(2, 3000)]
                .filter((_, k) => k %% 3 === 0) };
            }
            return out; })()""" % (json.dumps(base), json.dumps(home), ctx.cell, json.dumps(token)), wait=True)
        r.check('a flattened mesh asked with the grid\'s token is moved by it, and says so',
                meshes['token']['grid'] == '4 × 4' and meshes['none']['grid'] is None
                and meshes['token']['z'] != meshes['none']['z'], {k: v['grid'] for k, v in meshes.items()})
        column = js(c, """(() => { const t = document.querySelector('.settings-volumes table');
            const i = [...t.querySelectorAll('thead th')].findIndex((h) => h.textContent.trim() === 'Flatten');
            const row = [...t.querySelectorAll('tbody tr')].find((tr) => tr.textContent.includes(%s));
            return i < 0 || !row ? null : row.children[i].textContent; })()"""
                    % json.dumps(js(c, "window.sbfsem.alignment._volume(%s).display_name" % json.dumps(home))))
        r.check('the Volumes card says Warp and the grid', column == 'Warp · grid 4 × 4', column)

        # The 3D render: the volume's cells drawn flattened move with its grid, and again when it changes.
        main_source = js(c, "document.getElementById('volume').value")
        if main_source != home:
            r.check('the 3D render is checked only on --source', True, main_source)
        else:
            flat_on = c.wait_for("document.getElementById('ctx-flatten').checked", 15)
            js(c, "document.querySelector('[data-view=render]').click()")
            main_key = load(c, ctx.cell)
            gridded = c.wait_for("%s.neurons.get(%s)?.flatGrid === '4 × 4'" % (STATE, json.dumps(main_key)), 120)
            note = js(c, "document.getElementById('ctx-flatten-note')?.textContent || ''")
            r.check('the 3D render draws the volume\'s cells moved by its grid, and its note says so',
                    flat_on and gridded and 'a 4 × 4 grid moves cells up or down' in note,
                    {'flat': flat_on, 'grid': js(c, "%s.neurons.get(%s)?.flatGrid" % (STATE, json.dumps(main_key))),
                     'note': note})
            js(c, "document.querySelector('[data-view=settings]').click()")
            js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % json.dumps(home))
            change('align-grid-size', '')
            js(c, "document.getElementById('align-save').click()")
            c.wait_for("/placed for everyone/.test(document.getElementById('align-status').textContent)"
                       " && !/grid 4/.test(document.getElementById('align-status').textContent)", 15)
            cleared = c.wait_for("%s.neurons.get(%s)?.flatBy === 'warp' && %s.neurons.get(%s)?.flatGrid === null"
                                 % (STATE, json.dumps(main_key), STATE, json.dumps(main_key)), 120)
            r.check('a grid taken away is taken off the 3D render\'s cells at once', cleared,
                    js(c, "%s.neurons.get(%s)?.flatGrid" % (STATE, json.dumps(main_key))))
    finally:
        js(c, """fetch('/api/volumes/' + %s + '/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ changes: { flatten: null, flatten_grid: null } }) }).then((x) => x.status)"""
           % json.dumps(home), wait=True)
    back = js(c, """fetch('/api/volumes').then((x) => x.json()).then((l) => {
        const v = l.find((e) => e.name === %s); return { flatten: v.flatten, grid: v.flatten_grid }; })"""
              % json.dumps(home), wait=True)
    r.check('Flatten and the grid are put back for everyone', back == {'flatten': None, 'grid': None}, back)


# -- one build per cell, the newest; Stop (2.169.0) ------------------------------------------------------

#: The slow cell: Screened Poisson on c1178 takes about 27 s on a Mac (2026-12-16), most of it in the solver.
SLOW = ('NeitzInferiorMonkey', 1178)


def _activity(c: Chrome) -> dict:
    """The server's builds, queued, running and ended, as the Settings tab's Activity has them (an admin's:
    a check server with no sign-in is its own machine's)."""
    return js(c, "fetch('/api/admin/activity?limit=1').then((r) => r.json()).then((a) => ({ now: a.now, "
                 "active: a.builds.active, ended: a.builds.ended }))", wait=True)


def _slow_jobs(c: Chrome, since: float) -> dict:
    """The slow cell's Screened Poisson jobs asked for since `since` (server time): active and ended."""
    a = _activity(c)
    label = f'c{SLOW[1]} {SLOW[0]} poisson'
    mine = lambda lines: [j for j in lines if j['label'].startswith(label) and j['created'] >= since]  # noqa: E731
    return {'now': a['now'], 'active': mine(a['active']), 'ended': mine(a['ended'])}


def _server_children_cpu(url: str, seconds: float = 2.0) -> float | None:
    """CPU seconds the server's descendant processes (its build pool, MeshLab's solver) used over `seconds`;
    None when the server is not on this machine."""
    parts = urllib.parse.urlsplit(url)
    if parts.hostname not in ('127.0.0.1', 'localhost'):
        return None
    try:
        pid = subprocess.run(['lsof', '-t', f'-iTCP:{parts.port or 80}', '-sTCP:LISTEN'],
                             capture_output=True, text=True, check=False).stdout.split()[0]
    except IndexError:
        return None

    def sample() -> dict[str, float]:
        out = subprocess.run(['ps', '-axo', 'pid=,ppid=,time='], capture_output=True, text=True,
                             check=False).stdout
        rows = [line.split() for line in out.splitlines() if len(line.split()) == 3]
        kids: dict[str, list[str]] = {}
        for p, pp, _t in rows:
            kids.setdefault(pp, []).append(p)
        times = {p: t for p, _pp, t in rows}
        found, todo = {}, list(kids.get(pid, []))
        while todo:
            p = todo.pop()
            minutes, _, secs = times[p].rpartition(':')
            found[p] = float(minutes or 0) * 60 + float(secs)
            todo += kids.get(p, [])
        return found

    before = sample()
    time.sleep(seconds)
    after = sample()
    return sum(max(0.0, t - before.get(p, 0.0)) for p, t in after.items())


def _apply_slow(c: Chrome, key: str, faces: int) -> None:
    """Screened Poisson at Face cap `faces` (unique per run: the server keeps built surfaces on disk), applied to
    the slow cell alone, as a person does it in the render options."""
    select_only(c, [key])
    js(c, "(document.getElementById('panel-render').hidden && document.getElementById('bar-render').click(), "
          "document.querySelector('[data-level-pick=\"1\"]').click())")
    set_control(c, 'render-method', 'poisson')
    set_control(c, 'poisson-faces', str(faces))
    js(c, "document.getElementById('apply-selected').click()")


def _fresh_faces() -> int:
    return 600_000 + int(time.time() * 10) % 300_000


def newestwins(c: Chrome, r: Report, ctx):
    r.start('newestwins: three settings applied fast while a cell builds leave one build, the newest')
    boot(c, ctx.url)
    since = _activity(c)['now']
    key = load(c, SLOW[1], source=SLOW[0], mesh=False)
    faces = _fresh_faces()
    most = 0
    for i in range(3):
        _apply_slow(c, key, faces + i)
        time.sleep(1.5)
        jobs = _slow_jobs(c, since)
        most = max(most, sum(1 for j in jobs['active'] if j['status'] == 'running'))
    time.sleep(2.0)
    jobs = _slow_jobs(c, since)
    r.check('at most one of its builds runs on the server at any time', most <= 1, most)
    r.check('one build of it is left, queued or running', len(jobs['active']) == 1,
            [(j['id'], j['status']) for j in jobs['active']])
    r.check('the page has one build under way', js(c, 'window.sbfsem.builds().count') == 1,
            js(c, 'window.sbfsem.builds()'))
    drawn = c.wait_for('window.sbfsem.renderer.meshes.has(%s)' % json.dumps(key), 240)
    r.check('the cell is drawn', drawn)
    render = js(c, f'{STATE}.neurons.get({json.dumps(key)}).render')
    r.check('… with the last settings', render.get('method') == 'poisson' and render.get('poisson_faces') == faces + 2,
            {k: render.get(k) for k in ('method', 'poisson_faces')})
    jobs = _slow_jobs(c, since)
    states = sorted(j['status'] for j in jobs['ended'])
    r.check('on the server, the two earlier builds ended cancelled and one was built',
            states.count('cancelled') >= 2 and states.count('done') == 1 and not jobs['active'], states)
    done = [j for j in jobs['ended'] if j['status'] == 'done']
    late = [j for j in jobs['ended'] if j['status'] == 'cancelled' and done and j['created'] > done[0]['created']]
    r.check('the one built was asked for last', bool(done) and not late, [(j['created'], j['status']) for j in jobs['ended']])


def stopbuild(c: Chrome, r: Report, ctx):
    r.start('stopbuild: Stop while the server builds ends the build there')
    boot(c, ctx.url)
    key = load(c, SLOW[1], source=SLOW[0], mesh=False)
    since = _activity(c)['now']
    _apply_slow(c, key, _fresh_faces())
    solving = False
    end = time.time() + 90
    while time.time() < end:
        jobs = _slow_jobs(c, since)
        if any(j['status'] == 'running' and 'solving' in (j['stage'] or '') for j in jobs['active']):
            solving = True
            break
        time.sleep(0.5)
    r.check('the build reaches the solver', bool(solving))
    visible = js(c, "!document.querySelector('#load-progress .load-stop').hidden")
    r.check('Stop shows', visible)
    x, y, *_ = c.center('#load-progress .load-stop')
    pressed = time.time()
    c.click(x, y)
    ended = None
    while time.time() - pressed < 10:
        jobs = _slow_jobs(c, since)
        if not jobs['active'] and jobs['ended']:
            ended = time.time() - pressed
            break
        time.sleep(0.2)
    r.check('the server reports the build cancelled within 10 s', ended is not None
            and all(j['status'] == 'cancelled' for j in jobs['ended']),
            {'seconds': None if ended is None else round(ended, 2), 'ended': [j['status'] for j in jobs['ended']]})
    r.check('the page has nothing under way, and Stop is gone', js(c, 'window.sbfsem.builds().count') == 0
            and js(c, "document.getElementById('rp-stop').hidden"))
    r.check('the status line says it stopped', js(c, "document.getElementById('status').textContent").startswith('Stopped'),
            js(c, "document.getElementById('status').textContent"))
    cpu = _server_children_cpu(ctx.url)
    if cpu is None:
        print('  note: the server is not on this machine: its processes were not looked at', flush=True)
    else:
        r.check('the server\'s build processes use no CPU 2 s after (under 0.3 s of it in 2 s)', cpu < 0.3,
                round(cpu, 2))


def _stop_takes_click(c: Chrome, selector: str) -> dict:
    return js(c, """(() => { const b = document.querySelector(%s); if (!b) return { found: false };
        const box = b.getBoundingClientRect(); const x = box.left + box.width / 2, y = box.top + box.height / 2;
        const top = document.elementFromPoint(x, y);
        return { found: true, hidden: b.hidden, w: Math.round(box.width), h: Math.round(box.height),
          inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight,
          hit: top === b || b.contains(top) }; })()""" % json.dumps(selector))


def stopvisible(c: Chrome, r: Report, ctx):
    r.start('stopvisible: Stop is there and takes the click while a build runs, at every size and in a window')
    boot(c, ctx.url)
    key = load(c, SLOW[1], source=SLOW[0], mesh=False)
    faces = _fresh_faces()
    sizes = [(1920, 1080), (1440, 900), (1190, 800), (1024, 768), (820, 1180), (768, 1024)]
    for i, (w, h) in enumerate(sizes):
        c.emulate('mac', w, h)
        time.sleep(0.4)
        tier = js(c, 'document.documentElement.dataset.density')
        _apply_slow(c, key, faces + i)
        started = c.wait_for('window.sbfsem.builds().count > 0', 30)
        c.wait_for("!document.querySelector('#load-progress .load-stop').hidden", 15)
        queue = _stop_takes_click(c, '#load-progress .load-stop')
        panel = _stop_takes_click(c, '#rp-stop')
        r.check(f'{w} x {h} ({tier}): the queue\'s Stop is shown, on screen and takes the click',
                started and queue.get('found') and not queue['hidden'] and queue['inside'] and queue['hit'], queue)
        r.check(f'{w} x {h} ({tier}): the render options\' Stop too', panel.get('found') and not panel['hidden']
                and panel['inside'] and panel['hit'], panel)
        which = '#load-progress .load-stop' if i % 2 == 0 else '#rp-stop'
        x, y, *_ = c.center(which)
        c.click(x, y)
        r.check(f'{w} x {h}: pressing it ends the build', c.wait_for('window.sbfsem.builds().count === 0', 10))
        # A cell whose load had not drawn it yet when new settings were applied is the person's from then
        # on: Stop keeps it (it used to be dropped as the load's, and every later size found no cell to build).
        r.check(f'{w} x {h}: … and the cell stays, with its settings', js(c, f'{STATE}.neurons.has({json.dumps(key)})'))
    c.emulate('mac', 1440, 900)
    # The render options in their own window: their Stop goes with them.
    if js(c, "!document.getElementById('panel-render').hidden"):
        js(c, "document.getElementById('rp-close').click()")
    x, y, *_ = c.center('#bar-pop-render')
    c.click(x, y)
    moved = c.wait_for("document.getElementById('panel-render') === null", 10)
    r.check('the render options move into their window', moved)
    if not moved:
        return
    win = "window.open('', 'sbfsem-render-options')"
    _apply_slow_from = """(() => { const w = %s; const d = w.document;
        const m = d.getElementById('render-method'); m.value = 'poisson'; m.dispatchEvent(new Event('change', { bubbles: true }));
        const f = d.getElementById('poisson-faces'); f.value = '%d';
        f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true }));
        d.getElementById('apply-selected').click(); })()"""
    select_only(c, [key])
    js(c, _apply_slow_from % (win, faces + len(sizes)))
    started = c.wait_for('window.sbfsem.builds().count > 0', 30)
    state = js(c, """(() => { const w = %s; const b = w.document.getElementById('rp-stop');
        if (!b) return { found: false }; const box = b.getBoundingClientRect();
        return { found: true, hidden: b.hidden, display: w.getComputedStyle(b).display,
          inside: box.left >= 0 && box.top >= 0 && box.right <= w.innerWidth && box.bottom <= w.innerHeight }; })()"""
               % win)
    r.check('in the window, its Stop shows while the build runs', started and state.get('found')
            and not state['hidden'] and state['display'] != 'none' and state['inside'], state)
    js(c, "%s.document.getElementById('rp-stop').click()" % win)
    r.check('… and ends it', c.wait_for('window.sbfsem.builds().count === 0', 10))
    r.check('… and hides again', c.wait_for("%s.document.getElementById('rp-stop').hidden" % win, 5))


def _skeleton_checked(c: Chrome, ctx) -> list:
    """Load ``--skeleton-cell``, open its panel's Skeleton check and run it; the server's rows."""
    cell = ctx.skeleton_cell
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, cell, source=ctx.source, mesh=False)
    chev = c.center(f'.neuron-item[data-key="{key}"] .chev')
    c.click(chev[0], chev[1])
    c.wait_for("!!document.querySelector('.cell-panel')", 10)
    section = """[...document.querySelectorAll('.cell-panel .cell-section')]
        .find((x) => x.querySelector('.sec-name')?.textContent === 'Skeleton check')"""
    js(c, """(() => { const s = %s; const h = s?.querySelector('.section-head');
        if (h && h.getAttribute('aria-expanded') === 'false') h.click(); })()""" % section)
    c.wait_for("""(() => { const s = %s; return !!s && [...s.querySelectorAll('button')]
        .some((b) => b.textContent === 'Check the skeleton'); })()""" % section, 10)
    js(c, """[...(%s).querySelectorAll('button')].find((b) => b.textContent === 'Check the skeleton').click()""" % section)
    c.wait_for("!!document.querySelector('.cell-panel .skel-kind')", 120)
    c.settle(2)
    reply = js(c, f"window.sbfsem.api.skeletonCheck({json.dumps(ctx.source)}, {cell})", wait=True) or {}
    return reply.get('problems', [])


def skeletoncheck(c: Chrome, r: Report, ctx):
    """The Skeleton check's unlinked pieces and Terminal marks (2.175.0): the rows say which piece to link first,
    and a row lights the link that most likely joins it."""
    r.start('skeletoncheck: where an unlinked piece joins, and the Terminal marks')
    problems = _skeleton_checked(c, ctx)
    heads = js(c, "[...document.querySelectorAll('.cell-panel .skel-kind')].map((e) => e.textContent)") or []
    marks = [p for p in problems if p['kind'] == 'terminal']
    pieces = [p for p in problems if p['kind'] == 'fragment']
    # (2.195.0) The illustrated tutorial, served here: a button under Check the skeleton, one per
    # open kind to its recipe, and every picture and clip of the page served beside it.
    guide = js(c, """(async () => {
        const panel = document.querySelector('.cell-panel');
        const a = panel?.querySelector('.skel-guide');
        if (!a) return null;
        const box = a.getBoundingClientRect(), p = panel.getBoundingClientRect();
        const kinds = [...panel.querySelectorAll('.skel-kind-guide')].map((k) => {
            const b = k.getBoundingClientRect();
            return { href: k.getAttribute('href'), text: k.textContent, target: k.target,
                     inside: b.width > 0 && b.left >= p.left - 1 && b.right <= p.right + 1 }; });
        const reply = await fetch(a.href);
        const html = reply.ok ? await reply.text() : '';
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const files = new Set();
        for (const el of doc.querySelectorAll('img')) {
            for (const at of el.getAttributeNames()) {
                const v = el.getAttribute(at);
                if ((at === 'src' || at.startsWith('data-')) && /\\.(png|webp)$/.test(v)) files.add(v); } }
        const missing = [];
        for (const f of files) {
            const r = await fetch(new URL(f, a.href), { method: 'HEAD' });
            if (!r.ok) missing.push(f); }
        const ids = kinds.map((k) => k.href.split('#')[1]).filter((id) => !doc.getElementById(id));
        return { href: a.getAttribute('href'), target: a.target, status: reply.status,
                 button: getComputedStyle(a).borderTopStyle !== 'none',
                 inside: box.width > 0 && box.right <= p.right + 1,
                 kinds, files: files.size, missing, ids };
        })()""", wait=True) or {}
    r.check('a button under Check the skeleton opens the illustrated tutorial this site serves, in a new tab',
            guide.get('href') == '/static/tutorials/viking-skeleton-fixes/index.html' and guide.get('target') == '_blank'
            and guide.get('status') == 200 and guide.get('button') and guide.get('inside'), guide)
    r.check("… with every picture and clip it names served beside it",
            guide.get('files', 0) >= 19 and not guide.get('missing'), guide)
    r.check("each open kind has a button to its recipe on the page, inside the panel",
            bool(guide.get('kinds')) and not guide.get('ids')
            and all(k['target'] == '_blank' and k['inside'] for k in guide.get('kinds', [])), guide)
    if not pieces:
        r.skip('the unlinked piece rows', f'{ctx.source} c{ctx.skeleton_cell} has no unlinked pieces now (fixed in '
               'Viking?): name a cell that has some with --skeleton-cell')
        return
    r.check('the server lists Terminal marks, and unlinked pieces with where they join',
            bool(marks) and bool(pieces) and all('join_to_id' in p['extra'] for p in pieces),
            [len(marks), len(pieces)])
    mark_head = next((h for h in heads if 'Terminal marks' in h), '')
    r.check('a Terminal marks header with their count, no length, to fix in Viking',
            mark_head.endswith(f'Terminal marks — {len(marks)} · fix in Viking'), heads)
    r.check('it follows the unlinked pieces', [h for h in heads if 'Unlinked pieces' in h or 'Terminal marks' in h]
            == [next(h for h in heads if 'Unlinked pieces' in h), mark_head], heads)
    rows = js(c, "[...document.querySelectorAll('.cell-panel .skel-row')].map((e) => e.textContent)") or []
    waits = [p for p in pieces if p['extra'].get('join_first')]
    leads = [p for p in pieces if p['extra'].get('join_carries')]
    if waits:
        after = f"section {waits[0]['z_section']} · "
        r.check('a piece that joins through another says after it, and that one says link first',
                any(t.startswith(after) and t.endswith(f" · after {', '.join(map(str, waits[0]['extra']['join_first']))}")
                    for t in rows)
                and any(t.startswith(f"section {p['z_section']} · ") and t.endswith(' · link first')
                        for p in leads for t in rows), rows)
    target = waits[0] if waits else pieces[0]
    link = target['extra']['candidate_link']
    js(c, """[...document.querySelectorAll('.cell-panel .skel-row')]
        .find((e) => e.textContent.startsWith(%s) && e.textContent.includes(%s)).click()"""
       % (json.dumps(f"section {target['z_section']} · "), json.dumps(f"{len(target['location_ids'])} annotation")))
    c.wait_for(f"window.sbfsem.renderer.selection?.locationId === {target['anchor_id']}", 20)
    shown = js(c, """(() => { const s = window.sbfsem.renderer.selection;
        return s ? { ids: s.nodes.map((n) => n.id), links: s.links.length, at: s.locationId } : null; })()""") or {}
    r.check("a click lights the piece and the annotation it joins, with the link drawn",
            shown.get('at') == link[0] and link[1] in shown.get('ids', [])
            and len(shown.get('ids', [])) == len(target['location_ids']) + 1, [shown.get('at'), link,
                                                                              len(shown.get('ids', []))])
    vikings = js(c, """[...document.querySelectorAll('.cell-panel .skel-detail button')].map((b) => b.textContent)""")
    if vikings:
        r.check('and offers Viking at both ends', vikings == ['Open in Viking', f'Open {link[1]} in Viking'], vikings)
    if ctx.shots:
        # The open row and the link it draws, in both themes.
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        js(c, "document.querySelector('.cell-panel .skel-detail')?.scrollIntoView({block: 'center'})")
        for scheme in ('dark', 'light'):
            c.emulate('mac', 1440, 900, scheme)
            c.settle(3)
            (folder / f'skeletoncheck-{scheme}.png').write_bytes(c.shot())
    js(c, "window.sbfsem.renderer.select(null)")


_VIEW_STATE = """(() => { const box = document.querySelector('.cell-panel .skel-detail .skel-view-box');
    const svg = box?.querySelector('svg.skel-view');
    if (!svg) return null;
    const panel = document.querySelector('.cell-panel').getBoundingClientRect();
    const r = svg.getBoundingClientRect();
    const joins = [...svg.querySelectorAll('.joins line')].map((l) => ({
      from: +l.dataset.from, to: +l.dataset.to, own: l.classList.contains('own'),
      dash: getComputedStyle(l).strokeDasharray, stroke: getComputedStyle(l).stroke }));
    const look = (d) => { if (!d) return null; const s = getComputedStyle(d);
      return { cls: d.getAttribute('class'), fill: s.fill, stroke: s.stroke, title: d.querySelector('title')?.textContent }; };
    return { width: r.width, height: r.height, scale: r.width / svg.viewBox.baseVal.width, inside: r.left >= panel.left - 1 && r.right <= panel.right + 1,
      joins, labels: [...svg.querySelectorAll('.labels text')].map((t) => +t.dataset.id),
      ids: [...svg.querySelectorAll('.dots circle')].map((d) => +d.dataset.id),
      marked: look(svg.querySelector('.dots circle.marked')),
      plain: look(svg.querySelector('.dots circle:not(.marked)')),
      key: [...box.querySelectorAll('.skel-key')].map((k) => k.textContent),
      caption: box.querySelector('.skel-view-caption')?.textContent || '' }; })()"""


def skeletonview(c: Chrome, r: Report, ctx):
    """The side view under an open Skeleton check row (2.179.0): the likely links dashed, their ends named, the
    marked annotations filled, inside the panel, following the row and the theme."""
    r.start('skeletonview: the side view of an unlinked piece or a Terminal mark')
    problems = _skeleton_checked(c, ctx)
    pieces = [p for p in problems if p['kind'] == 'fragment']
    waits = [p for p in pieces if p['extra'].get('join_first')]
    if not pieces:
        r.skip('the side view of an unlinked piece', f'{ctx.source} c{ctx.skeleton_cell} has no unlinked pieces now '
               '(fixed in Viking?): name a cell that has some with --skeleton-cell')
        return
    target = waits[0] if waits else pieces[0]
    link = target['extra']['candidate_link']
    index = problems.index(target)

    def open_row(i):
        p = problems[i]
        js(c, """(() => { const step = [...document.querySelectorAll('.cell-panel .skel-step button')];
            const rows = [...document.querySelectorAll('.cell-panel .skel-row')];
            const row = rows.find((e) => e.textContent.startsWith(%s) && e.dataset.help === %s);
            if (row) row.click(); })()""" % (json.dumps(f"section {p['z_section']} · "), json.dumps(p['detail'])))
        c.wait_for(f"window.sbfsem.renderer.selection?.locationId === {p['anchor_id']}", 20)

    def view(wanted=None):
        test = '(() => { const v = %s; return !!v && (%s); })()' % (
            _VIEW_STATE, 'true' if wanted is None else wanted)
        c.wait_for(test, 20)
        return js(c, _VIEW_STATE) or {}

    open_row(index)
    v = view(f"v.joins.some((j) => j.own && j.from === {link[0]} && j.to === {link[1]})")
    own = [j for j in v.get('joins', []) if j['own']]
    r.check("the open piece's row draws its likely link, dashed, rim to rim",
            [(j['from'], j['to']) for j in own] == [tuple(link)] and own[0]['dash'] not in ('', 'none'), v.get('joins'))
    if target['extra'].get('join_first'):
        before = next(p for p in pieces if p['anchor_id'] == target['extra']['join_first'][-1])
        r.check('… and the link to make first, of the piece it waits on',
                any(not j['own'] and [j['from'], j['to']] == before['extra']['candidate_link'] for j in v['joins']),
                [v['joins'], before['extra']['candidate_link']])
    r.check('both ends of its link are named', link[0] in v.get('labels', []) and link[1] in v.get('labels', []),
            v.get('labels'))
    r.check('it fills the panel\'s width without leaving it', v.get('width', 0) > 150 and v.get('inside'),
            [v.get('width'), v.get('inside')])
    r.check('… laid out at that width, so its labels are drawn at their size, not shrunk',
            0.95 <= v.get('scale', 0) <= 1.05, v.get('scale'))
    look = v.get('marked')
    r.check('a marked annotation is filled in its piece\'s color, and names itself on hover',
            bool(look) and look['fill'] == look['stroke'] and look['title'].startswith('Location ')
            and 'marked ' in look['title'], look)
    hollow = v.get('plain')
    r.check('an unmarked one is hollow', bool(hollow) and hollow['fill'] != hollow['stroke'], hollow)
    r.check('the key names the piece, and the caption what is looked along',
            v.get('key', [''])[0].startswith(f"this piece, {len(target['location_ids'])} annotations")
            and v.get('caption', '').startswith('Seen along '), [v.get('key'), v.get('caption')])

    # ▶: the view follows the row.
    js(c, """[...document.querySelectorAll('.cell-panel .skel-step button')].find((b) => b.textContent === '▶').click()""")
    nxt = problems[(index + 1) % len(problems)]
    c.wait_for(f"window.sbfsem.renderer.selection?.locationId === {nxt['anchor_id']}", 20)
    c.settle(3)
    after = js(c, _VIEW_STATE)
    if nxt['kind'] in ('fragment', 'terminal'):
        nlink = nxt['extra'].get('candidate_link')
        after = view(f"v.joins.some((j) => j.own && j.from === {nlink[0]})" if nlink else 'v.joins.length === 0')
        r.check('▶ draws the next row\'s view', (not nlink and not after['joins'])
                or any(j['own'] and [j['from'], j['to']] == nlink for j in after['joins']), [nxt['anchor_id'], after['joins']])
    else:
        r.check('▶ to a row with no side view draws none', after is None, after)

    # The Terminal mark at the end of the piece the target waits on: its one link.
    near = next((p for p in problems if p['kind'] == 'terminal' and p['extra'].get('reason') == 'near'), None)
    if near:
        open_row(problems.index(near))
        nl = near['extra']['candidate_link']
        v = view(f"v.joins.length === 1 && v.joins[0].from === {nl[0]} && v.joins[0].to === {nl[1]}")
        r.check("a Terminal end near another piece draws its one link", len(v['joins']) == 1, v['joins'])
    linked = next((p for p in problems if p['kind'] == 'terminal' and p['extra'].get('reason') == 'linked'), None)
    if linked:
        open_row(problems.index(linked))
        v = view(f"v.joins.length === 0 && v.ids.includes({linked['anchor_id']})")
        r.check('a mark with two links draws none, the mark among the dots',
                not v['joins'] and linked['anchor_id'] in v['ids'] and linked['anchor_id'] in v['labels'],
                [v['joins'], v['labels']])

    # The dark theme's colors.
    open_row(index)
    view(f"v.joins.some((j) => j.own && j.from === {link[0]})")
    # The browser starts in the machine's theme: light first, by name.
    c.emulate('mac', 1440, 900, 'light')
    c.settle(3)
    light = js(c, "getComputedStyle(document.querySelector('.cell-panel .skel-view .joins line')).stroke")
    c.emulate('mac', 1440, 900, 'dark')
    c.settle(3)
    dark = js(c, "getComputedStyle(document.querySelector('.cell-panel .skel-view .joins line')).stroke")
    r.check('the likely link is green in either theme, a lighter green in the dark',
            light == 'rgb(26, 152, 80)' and dark == 'rgb(76, 201, 138)', [light, dark])
    if ctx.shots:
        folder = Path(ctx.shots)
        folder.mkdir(parents=True, exist_ok=True)
        js(c, "document.querySelector('.cell-panel .skel-view-box')?.scrollIntoView({block: 'center'})")
        for scheme in ('dark', 'light'):
            c.emulate('mac', 1440, 900, scheme)
            c.settle(3)
            (folder / f'skeletonview-{scheme}.png').write_bytes(c.shot())
    c.emulate('mac', 1440, 900, 'light')
    js(c, "window.sbfsem.renderer.select(null)")


#: The page's clipboard as a stand-in that keeps what is written (`window.__copied`), so a check never touches the
#: machine's own; `undo` puts the browser's back.
CLIPBOARD_STAND_IN = """(() => { window.__copied = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true,
      value: { writeText: async (text) => { window.__copied.push(String(text)); }, readText: async () => '' } }); })()"""
CLIPBOARD_UNDO = "delete navigator.clipboard"


def copykeys(c: Chrome, r: Report, ctx):
    """`i` and `c` from anywhere on the page, with the pointer over the 3D render (2.181.0): after a click on a
    Skeleton check row they waited for a click in the view (found 2026-12-17 recording c1178 for the Viking tutorial)."""
    r.start('copykeys: i and c with the focus off the 3D render, the pointer over it')
    R = 'window.sbfsem.renderer'
    status = "document.getElementById('status').textContent"
    problems = _skeleton_checked(c, ctx)
    target = next((p for p in problems if p['kind'] == 'fragment'), problems[0] if problems else None)
    r.check('the Skeleton check lists a row to click', target is not None, len(problems))
    if target is None:
        return
    js(c, CLIPBOARD_STAND_IN)

    def still() -> None:
        """Until the camera stops moving (the row's flight, damping)."""
        last = js(c, f'{R}.cameraState()')
        for _ in range(80):
            time.sleep(0.1)
            now = js(c, f'{R}.cameraState()')
            if now == last:
                return
            last = now

    def copied() -> list:
        return js(c, 'window.__copied.splice(0)') or []

    # A real click on the row, as a person makes it: the keyboard focus is the panel's, not the view's.
    js(c, """(() => { const row = [...document.querySelectorAll('.cell-panel .skel-row')]
        .find((e) => e.textContent.startsWith(%s) && e.dataset.help === %s);
        if (row) row.dataset.copykeys = '1'; })()""" % (json.dumps(f"section {target['z_section']} · "),
                                                        json.dumps(target['detail'])))
    at = c.center('.cell-panel .skel-row[data-copykeys]')
    r.check('the row is on the page', bool(at), at)
    if not at:
        return
    c.click(at[0], at[1])
    lit = c.wait_for(f"{R}.selection?.locationId === {target['anchor_id']}", 20)
    r.check('the click lights the row\'s annotation', lit, js(c, f'{R}.selection?.locationId'))
    if not lit:
        return
    still()
    focus = js(c, f"""(() => {{ const a = document.activeElement;
        return {{ canvas: a === {R}.webgl.domElement, tag: a?.tagName, cls: a?.className || '' }}; }})()""")
    r.check('the keyboard focus is not on the 3D render', not focus.get('canvas'), focus)

    # The real pointer onto the annotation the row lit: where it is drawn on the screen, the canvas the first thing
    # there (a pixel or two aside when the ring's middle is covered).
    spot = js(c, """(() => { const R = window.sbfsem.renderer; const sel = R.selection;
        const node = sel.nodes.find((n) => n.id === sel.locationId) ?? sel.nodes[0];
        const source = window.sbfsem.state.neurons.get(sel.key).source;
        R.group.updateMatrixWorld(true);
        const v = new (R.camera.position.constructor)(...R.toWorld(node.xyz_um, source)).project(R.camera);
        const canvas = R.webgl.domElement; const rect = canvas.getBoundingClientRect();
        const x0 = rect.left + (v.x + 1) / 2 * rect.width; const y0 = rect.top + (1 - v.y) / 2 * rect.height;
        for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [4, 4], [-4, -4]]) {
          const x = Math.round(x0 + dx), y = Math.round(y0 + dy);
          if (document.elementFromPoint(x, y) === canvas) return { x, y, id: node.id };
        }
        return null; })()""")
    r.check('the lit annotation is in the view, uncovered', bool(spot), spot)
    if not spot:
        return
    c.move(spot['x'] + 3, spot['y'] + 3)
    c.move(spot['x'], spot['y'])
    named = c.wait_for(f'({READOUT}).id !== null', 30)
    c.settle(3)
    readout = js(c, READOUT)
    near = set(target['location_ids']) | set(target['extra'].get('candidate_link') or [])
    r.check('the pointer over it: the readout names an annotation of the row', named and readout['id'] in near,
            [readout['id'], spot['id']])
    r.check('… and the pointer is over the view', js(c, f'{R}.pointerInView') is True)

    copied()
    c.key('i')
    c.settle(2)
    got, said = copied(), js(c, status)
    r.check('i puts that Location ID on the clipboard', got == [str(readout['id'])], got)
    r.check('… and says Copied on the status line', said.startswith(f"Copied “{readout['id']}”"), said)
    c.key('c')
    c.settle(2)
    got, said = copied(), js(c, status)
    field = js(c, "document.getElementById('pick-viking').textContent")
    r.check("c puts Viking's X Y Z and downsample there, as the readout shows them",
            len(got) == 1 and field == f'Viking {got[0]}' and len(got[0].split()) == 4, [got, field])
    r.check('… and says Copied', bool(got) and said.startswith(f'Copied “{got[0]}”'), said)

    # Typing in the Load box, the pointer still over the view: the box takes the letters.
    js(c, "(() => { const box = document.getElementById('neuron-id'); box.value = ''; box.focus(); })()")
    c.key('i')
    c.key('c')
    c.settle(2)
    got = copied()
    typed = js(c, "document.getElementById('neuron-id').value")
    r.check('typing i and c in the Load box copies nothing, with the pointer over the view', got == [], got)
    r.check('… the box has them', typed == 'ic', typed)
    js(c, "(() => { const box = document.getElementById('neuron-id'); box.value = ''; box.blur(); })()")

    # The pointer off the view, onto the cell panel: nothing new.
    panel = c.center('.cell-panel .skel-row[data-copykeys], .cell-panel .skel-row.current')
    if panel:
        c.move(panel[0], panel[1])
        c.settle(2)
    before = js(c, status)
    c.key('i')
    c.key('c')
    c.settle(2)
    got = copied()
    r.check('with the pointer off the view, i and c copy nothing', got == [] and js(c, f'{R}.pointerInView') is False,
            [got, js(c, f'{R}.pointerInView')])
    # The earlier "Copied" note may run out and turn to "ready" meanwhile: only a new Copied counts.
    after = js(c, status)
    r.check('… and say nothing', after == before or not after.startswith('Copied'), [before, after])
    js(c, CLIPBOARD_UNDO)
    js(c, f'{R}.select(null)')


def volumequery(c: Chrome, r: Report, ctx):
    """Advanced Find (2.190.0; Settings → Volume Query from 2.183.0): its own tab, an open search lists every
    cell of the volume, a 95 % closed-curve condition and a label filter narrow it, Measure exactly measures
    three cells, Near a cell finds the cells whose somata lie near c1178 (Inferior) nearest first and inside
    its field, the Download menu offers its files, a real click on + loads a cell into the 3D render, and Send
    to Mosaic hands the rows ticked to the Analyses tab's Mosaic card.  Then closest approach (stage 2): the
    cells that come within 3 µm of c4283 in 3-D, c1178 among them, some without a soma, and the answer kept.  The volume's table is built from Viking
    (30 s to 130 s for Inferior from the Mac, 2026-12-17), so the first search waits up to five minutes."""
    r.start('volumequery: Advanced Find, open, 95 % closed curve, a label, Measure exactly, Near a cell, +, Mosaic, closest')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    AF = '#view-advfind'
    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    ready = c.wait_for(f"!!document.querySelector('{AF}.active .vq-run')"
                       f" && document.querySelectorAll('{AF} .vq-add').length > 0"
                       f" && !document.querySelector('{AF} .vq-add').disabled", 20)
    r.check('the Advanced Find tab shows its search', ready)
    if not ready:
        return
    r.check('Settings has no Volume Query section any more',
            js(c, "!document.getElementById('settings-query')") is True)
    src = json.dumps(ctx.source)
    chips = js(c, """(() => { const boxes = [...document.querySelectorAll('#view-advfind .vq-volumes input')];
        for (const b of boxes) if (b.checked !== (b.value === %s)) b.click();
        return { offered: boxes.map((b) => b.value), chosen: boxes.filter((b) => b.checked).map((b) => b.value) }; })()""" % src)
    r.check(f'the Viking volumes are offered, only {ctx.source} chosen', chips['chosen'] == [ctx.source]
            and 'RC1' in chips['offered'], chips)
    js(c, f"document.querySelector('{AF} .vq-clear').click()")
    filled = js(c, f"document.querySelector('{AF} .vq-filled').textContent")
    r.check('Clear leaves an open search', filled == 'open search', filled)

    def run(seconds: float = 300) -> dict:
        js(c, f"document.querySelector('{AF} .vq-run').click()")
        done = c.wait_for(f"!document.querySelector('{AF} .vq-run').disabled"
                          f" && document.querySelector('{AF} .vq-status').textContent === ''"
                          f" && document.querySelector('{AF} .vq-found').textContent !== ''", seconds)
        out = js(c, r"""(() => { const q = document.getElementById('view-advfind');
            const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
            const rows = [...q.querySelectorAll('.vq-cells tbody tr')];
            const col = (k) => rows.map((tr) => tr.children[heads.indexOf(k)]?.textContent ?? null);
            const m = q.querySelector('.vq-found').textContent.match(/Found ([\d,]+) of ([\d,]+)/);
            return { found: q.querySelector('.vq-found').textContent, status: q.querySelector('.vq-status').textContent,
              matched: m ? Number(m[1].replace(/,/g, '')) : -1, total: m ? Number(m[2].replace(/,/g, '')) : -1,
              rows: rows.length, heads, labels: col('Label'), closed: col('ClosedCurve_pct'), ids: rows.map((tr) => tr.dataset.id),
              distance: col('Distance_um'), infield: col('InField'), near: q.querySelector('.af-near-note').textContent,
              files: !q.querySelector('.af-actions').hidden, built: q.querySelector('.vq-built').textContent }; })()""")
        out['done'] = done
        return out

    started = time.time()
    everything = run()
    r.check(f'an open search lists every cell of the volume ({everything.get("matched")}, '
            f'{time.time() - started:.0f} s)', everything['done'] and everything['matched'] > 100
            and everything['matched'] == everything['total'] and everything['rows'] > 100 and everything['files'],
            {k: everything[k] for k in ('found', 'status', 'rows', 'built', 'done')})
    js(c, """(() => { const q = document.getElementById('view-advfind');
        q.querySelector('.af-measures').open = true;
        q.querySelector('.vq-add').click();
        const row = [...q.querySelectorAll('.vq-condition')].pop();
        const col = row.querySelector('.vq-cond-column'); col.value = 'ClosedCurve_pct';
        col.dispatchEvent(new Event('change'));
        const fresh = [...q.querySelectorAll('.vq-condition')].pop();
        const min = fresh.querySelector('.vq-cond-min'); min.value = '95'; min.dispatchEvent(new Event('input')); })()""")
    count = js(c, f"document.querySelector('{AF} .af-measures .af-count').textContent")
    r.check('the Measures fold says one condition is set', count == '1 set', count)
    closed = run(120)
    values = [float(v) for v in closed['closed'] if v not in (None, '')] if 'ClosedCurve_pct' in closed['heads'] else []
    r.check(f'≥ 95 % closed curve: fewer cells ({closed["matched"]}), each 95 % or more',
            closed['done'] and 0 < closed['matched'] < everything['matched'] and values and min(values) >= 95,
            {k: closed[k] for k in ('found', 'status', 'rows')} | {'least': min(values) if values else None})
    js(c, """(() => { const q = document.getElementById('view-advfind');
        q.querySelector('.vq-remove').click();
        q.querySelector('.af-who').open = true;
        const label = q.querySelector('.vq-label'); label.value = 'cone'; label.dispatchEvent(new Event('input')); })()""")
    labeled = run(120)
    r.check(f'a label filter: only labels with "cone" ({labeled["matched"]})',
            labeled['done'] and 0 < labeled['matched'] < everything['matched']
            and all('cone' in (x or '').lower() for x in labeled['labels']),
            {k: labeled[k] for k in ('found', 'rows')} | {'labels': sorted(set(labeled['labels']))[:8]})
    summary = js(c, f"document.querySelector('{AF} .vq-summary summary').textContent")
    r.check('the averages by label are listed', summary.startswith('Averages by label (') and not summary.endswith('(0)'),
            summary)

    # Measure exactly (2.184.0): three cells of known shape, so the run is seconds, not minutes.
    js(c, """(() => { const q = document.getElementById('view-advfind');
        const label = q.querySelector('.vq-label'); label.value = ''; label.dispatchEvent(new Event('input'));
        const ids = q.querySelector('.vq-ids'); ids.value = '943, 1178, 4983'; ids.dispatchEvent(new Event('input')); })()""")
    three = run(120)
    note = js(c, """(() => { const q = document.getElementById('view-advfind');
        return { note: q.querySelector('.vq-measure-note').textContent, row: !q.querySelector('.vq-measure').hidden,
          button: !q.querySelector('.vq-measure-run').hidden }; })()""")
    fresh = note['note'].startswith('3 cells found not measured yet')
    r.check('three cells by ID, and Measure exactly offers to measure them (or they are measured on this server)',
            three['done'] and three['matched'] == 3 and note['row']
            and (fresh and note['button'] or note['note'].startswith('Every cell found is measured')), note)
    if fresh:
        js(c, f"document.querySelector('{AF} .vq-measure-run').scrollIntoView({{ block: 'center' }})")
        c.settle(2)
        at = c.center(f'{AF} .vq-measure-run')
        c.click(at[0], at[1])
        c.wait_for(f"document.querySelector('{AF} .vq-measure-note').textContent.startsWith('Measured')"
                   f" && !document.querySelector('{AF} .vq-run').disabled", 300)
    else:   # measured by an earlier run against this server: show the column by hand
        js(c, """(() => { const box = document.querySelector('#view-advfind .vq-columns input[data-column="ExactScore_pct"]');
            if (!box.checked) box.click(); })()""")
    measured = js(c, r"""(() => { const q = document.getElementById('view-advfind');
        const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
        const rows = [...q.querySelectorAll('.vq-cells tbody tr')];
        const at = heads.indexOf('ExactScore_pct');
        return { note: q.querySelector('.vq-measure-note').textContent, heads,
          button: !q.querySelector('.vq-measure-run').hidden,
          exact: Object.fromEntries(rows.map((tr) => [tr.dataset.id, at < 0 ? null : tr.children[at].textContent])) }; })()""")
    exact = measured['exact']
    known = ctx.source != 'NeitzInferiorMonkey' or exact.get('1178') == '88.3'   # 136 of its 154 tips, 2026-12-17
    r.check('Measure exactly (a real click): every cell measured, the exact score beside the quick one',
            'ExactScore_pct' in measured['heads'] and 'Score' in measured['heads'] and len(exact) == 3
            and all(v not in (None, '') for v in exact.values()) and not measured['button'] and known
            and (not fresh or measured['note'].startswith('Measured 3 of 3')),
            measured | {'fresh': fresh})

    # Near a cell (2.190.0): c1178's neighbors by soma, then inside its field too.
    ref = 1178 if ctx.source == 'NeitzInferiorMonkey' else ctx.cell
    js(c, """(() => { const q = document.getElementById('view-advfind');
        const ids = q.querySelector('.vq-ids'); ids.value = ''; ids.dispatchEvent(new Event('input'));
        q.querySelector('.af-near').open = true;
        const v = q.querySelector('.af-near-volume'); v.value = %s; v.dispatchEvent(new Event('change'));
        const id = q.querySelector('.af-near-id'); id.value = 'c%d'; id.dispatchEvent(new Event('input'));
        const w = q.querySelector('.af-near-within'); w.value = '60'; w.dispatchEvent(new Event('input'));
        const f = q.querySelector('.af-near-field'); if (f.checked) f.click(); })()""" % (src, ref))
    words = js(c, f"document.querySelector('{AF} .af-volume-note').textContent")
    r.check('Near a cell says it searches the reference cell\'s volume only', 'only' in words and 'per volume' in words, words)
    near = run(300)
    dist = [float(v) for v in near['distance'] if v not in (None, '')]
    r.check(f'Near c{ref}: somata within 60 µm, nearest first, the reference left out ({near["matched"]})',
            near['done'] and 0 < near['matched'] < everything['matched'] and 'Distance_um' in near['heads']
            and dist == sorted(dist) and dist and max(dist) <= 60 and str(ref) not in near['ids']
            and near['near'].startswith(f'Placed against c{ref}'),
            {k: near[k] for k in ('found', 'status', 'rows', 'near')} | {'first': dist[:3]})
    js(c, f"document.querySelector('{AF} .af-near-field').click()")
    inside = run(300)
    r.check(f'… and inside its field: fewer or as many, each "yes" ({inside["matched"]})',
            inside['done'] and 0 < inside['matched'] <= near['matched'] and set(inside['infield']) == {'yes'},
            {k: inside[k] for k in ('found', 'status', 'rows')})
    menu = js(c, """(() => { const m = document.querySelector('#view-advfind .af-download'); m.open = true;
        const items = [...m.querySelectorAll('[data-file]')].map((b) => b.dataset.file); m.open = false; return items; })()""")
    r.check('Download offers .csv, .xlsx, the averages, JSON and the IDs', menu == ['cells.csv', 'xlsx', 'labels.csv', 'json',
                                                                              'ids.txt'], menu)

    first = js(c, """(() => { const tr = document.querySelector('#view-advfind .vq-cells tbody tr');
        tr.querySelector('.vq-load').dataset.vqcheck = '1'; tr.scrollIntoView({ block: 'center' });
        return { source: tr.dataset.source, id: Number(tr.dataset.id) }; })()""")
    c.settle(2)
    at = c.center(f'{AF} .vq-load[data-vqcheck]')
    r.check('a row has a + button on the page', bool(at), at)
    if not at:
        return
    under = js(c, f"""(() => {{ const n = document.elementFromPoint({at[0]}, {at[1]});
        return n ? `${{n.tagName}}.${{n.className}} ${{(n.textContent || '').slice(0, 30)}}` : null; }})()""")
    c.click(at[0], at[1])
    key = json.dumps(f"{first['source']}/{first['id']}")
    loaded = c.wait_for(f"{STATE}.neurons.has({key})", 90)
    shown = js(c, "document.getElementById('view-render').classList.contains('active')")
    r.check(f'+ (a real click) loads c{first["id"]} of {first["source"]} and shows the 3D render',
            loaded and shown is True, [first, loaded, shown, under, at])

    # Send to Mosaic: the first three rows ticked go to the Mosaic card, which opens on them.
    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    c.settle(2)
    picked = js(c, """(() => { const boxes = [...document.querySelectorAll('#view-advfind .af-pick')].slice(0, 3);
        boxes.forEach((b) => b.click());
        return { ids: boxes.map((b) => Number(b.closest('tr').dataset.id)),
          add: document.querySelector('#view-advfind .af-add').textContent }; })()""")
    r.check('three rows ticked: Add says how many', picked['add'] == 'Add 3 to 3D render', picked)
    js(c, f"document.querySelector('{AF} .af-mosaic').click()")
    sent = c.wait_for("document.getElementById('view-stats').classList.contains('active')"
                      " && document.querySelector('#analysis-cards [data-card=\"an-mosaic\"] select')?.value === 'sent'", 120)
    card = js(c, """(() => { const card = document.querySelector('#analysis-cards [data-card="an-mosaic"]');
        const kept = JSON.parse(localStorage.getItem('sbfsem:mosaic') || '{}');
        return { from: card?.querySelector('select')?.value, sent: kept.sent?.[%s]?.ids || [],
          options: [...(card?.querySelector('select')?.options || [])].map((o) => o.textContent) }; })()""" % src)
    r.check('Send to Mosaic opens the Analyses tab on the Mosaic card with the three cells sent',
            sent and card['sent'] == picked['ids'] and 'Sent from Advanced Find (3)' in card['options'],
            card | {'picked': picked['ids']})
    ran = c.wait_for("!!document.querySelector('#analysis-cards [data-card=\"an-mosaic\"] .mosaic-summary')", 180)
    said = js(c, """document.querySelector('#analysis-cards [data-card="an-mosaic"] .mosaic-results')?.textContent
        .slice(0, 200)""")
    r.check('… and the mosaic of the three is measured (each soma a corner of the window)', ran, said)

    # Closest approach (stage 2, 2.191.0): every annotation, so cells without a soma are found too.  A small
    # reference keeps it quick: c4283 (sOFF mBC, Inferior) has a synapse onto c1178, so c1178 comes within 0.
    if ctx.source == 'NeitzInferiorMonkey':
        js(c, "document.querySelector('.tab[data-view=advfind]').click()")
        c.settle(2)
        js(c, """(() => { const q = document.getElementById('view-advfind');
            q.querySelector('.af-near').open = true;
            const id = q.querySelector('.af-near-id'); id.value = 'c4283'; id.dispatchEvent(new Event('input'));
            const soma = q.querySelector('.af-near-soma'); if (soma.checked) soma.click();
            const field = q.querySelector('.af-near-field'); if (field.checked) field.click();
            const way = q.querySelector('.af-near-in'); way.value = '3d'; way.dispatchEvent(new Event('change'));
            const box = q.querySelector('.af-near-closest'); if (!box.checked) box.click();
            const um = q.querySelector('.af-near-closest-um'); um.value = '3'; um.dispatchEvent(new Event('input')); })()""")
        started = time.time()
        close = run(300)
        took = time.time() - started
        gaps = [float(v) for v in (js(c, """(() => { const q = document.getElementById('view-advfind');
            const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
            const at = heads.indexOf('Closest_um');
            return at < 0 ? [] : [...q.querySelectorAll('.vq-cells tbody tr')].map((tr) => tr.children[at].textContent); })()""")
            or []) if v not in (None, '')]
        no_soma = sum(1 for v in close['distance'] if v in (None, ''))
        r.check(f'closest approach to c4283 within 3 µm in 3-D ({close["matched"]} cells, {no_soma} without a soma, '
                f'{took:.0f} s): nearest first, c1178 touching it',
                close['done'] and close['matched'] > 0 and gaps == sorted(gaps) and bool(gaps) and max(gaps) <= 3
                and '1178' in close['ids'] and 'Closest approach:' in close['near'],
                {k: close[k] for k in ('found', 'status', 'rows', 'near')} | {'first': gaps[:5]})
        r.check('… cells without a soma among them', no_soma > 0, no_soma)
        started = time.time()
        again = run(120)
        r.check(f'the same search again is kept ({time.time() - started:.1f} s)',
                again['matched'] == close['matched'] and 'kept from the last search' in again['near'], again['near'])


# -- Display & context and Render settings in the left column (2.187.0) -------------------

#: Where each part of the left column's panels is, and what shows.
SIDE = """(() => { const b = (el) => { if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      width: r.width, height: r.height }; };
  const g = (id) => document.getElementById(id);
  const vp = g('viewport'), canvas = window.sbfsem.renderer.webgl.domElement;
  return { body: ['panels-over', 'panels-docked', 'panels-see-through'].filter((c) => document.body.classList.contains(c)),
    display: !!g('panel-display') && !g('panel-display').hidden && !!g('panel-display').closest('#side-panels'),
    render: !!g('panel-render') && !g('panel-render').hidden && !!g('panel-render').closest('#side-panels'),
    root: b(g('side-panels')), sidebar: b(g('sidebar')), bar: b(g('side-bar')),
    halves: [b(g('bar-display').parentElement), b(g('bar-render').parentElement)],
    slots: [b(g('sp-display')), b(g('sp-render'))], divider: b(g('sp-divider')),
    viewport: b(vp), canvas: [canvas.clientWidth, canvas.clientHeight], cube: b(document.querySelector('.viewcube')),
    expanded: [g('bar-display').getAttribute('aria-expanded'), g('bar-render').getAttribute('aria-expanded')],
    popped: [g('bar-pop-display').classList.contains('open'), g('bar-pop-render').classList.contains('open')],
    opacity: Number(getComputedStyle(g('side-panels')).opacity),
    volume: b(g('volume-panel')), head: b(g('sp-head')), headLabel: g('sp-head-label')?.textContent,
    outline: g('sp-outline').hasAttribute('hidden') ? null
      : { display: g('sp-path-display').getAttribute('d'), render: g('sp-path-render').getAttribute('d'),
          shown: ['display', 'render'].filter((id) => getComputedStyle(g('sp-path-' + id)).display !== 'none'),
          stroke: getComputedStyle(g('sp-path-display')).stroke },
    joined: [...document.querySelectorAll('.side-half.joined')].map((h) => h.dataset.panel),
    ring: getComputedStyle(g('bar-display').parentElement, '::before').backgroundImage,
    listRing: getComputedStyle(g('sidebar'), '::after').backgroundImage,
    carets: [...document.querySelectorAll('#sp-collapse .caret')].map((e) => e.textContent),
    kept: localStorage.getItem('sbfsem:side-panels') }; })()"""


def _side_shot(c: Chrome, ctx, name: str) -> None:
    if not ctx.shots:
        return
    folder = Path(ctx.shots)
    folder.mkdir(parents=True, exist_ok=True)
    c.settle(3)
    (folder / f'{name}.png').write_bytes(c.shot())


def sidepanels(c: Chrome, r: Report, ctx):
    """Display & context and Render settings in the left column (2.187.0, the user's design): a bar at the
    foot of the cell list split in half, a half opening its panel over the list one at a time, folded by a
    press off it; ⧉ in the bar a window of its own; ⇥ docking both beside the list with a divider that
    drags; docked at Compact, see-through over the render, opaque under the pointer."""
    r.start('sidepanels: the bar in the left column, one panel over the list, click-off, the dock, see-through')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, ctx.cell)
    for scheme in ('light', 'dark'):
        c.scheme(scheme)
        c.settle(3)
        _side_shot(c, ctx, f'{scheme}-1-bar-collapsed')
        if scheme == 'dark':
            real_click(c, "document.getElementById('bar-display')")
            _side_shot(c, ctx, f'{scheme}-2-display-over-list')
            real_click(c, "document.getElementById('bar-render')")
            _side_shot(c, ctx, f'{scheme}-3-render-over-list')
            real_click(c, "document.getElementById('bar-render')")
    c.scheme('light')
    c.settle(2)
    s = js(c, SIDE)
    halves = s['halves']
    r.check('the bar sits at the foot of the cell list, split in two equal halves, nothing open',
            s['bar'] and abs(s['bar']['bottom'] - s['sidebar']['bottom']) <= 2 and halves[0] and halves[1]
            and abs(halves[0]['width'] - halves[1]['width']) <= 2 and halves[0]['right'] <= halves[1]['left'] + 1
            and not s['display'] and not s['render'] and s['root'] is None and s['body'] == [], s)
    gone = js(c, """['toggle-display', 'pop-display', 'toggle-render', 'pop-render', 'quick-technique', 'snapshot',
        'video-btn', 'video-dialog', 'rec-indicator'].filter((id) => document.getElementById(id))""")
    r.check("the 3D render's toolbar has no Display & context, Render options, technique list, Snapshot or "
            "Video any more (2.192.0)", gone == [], gone)
    r.check('each half is outlined in its own two colors, a gradient',
            'linear-gradient' in (s['ring'] or '') and s['outline'] is None, s['ring'])
    r.check('… and the left column in a third pair', 'linear-gradient' in (s['listRing'] or '')
            and s['listRing'] != s['ring'], s['listRing'])
    r.check('its halves say Display & context and Render settings, whole',
            js(c, "[document.getElementById('bar-display').textContent.trim(), "
                  "document.getElementById('bar-render').textContent.trim()]") == ['▸ Display & context', '▸ Render settings']
            and js(c, "['bar-display', 'bar-render'].every((id) => { const b = document.getElementById(id); "
                      "return b.scrollWidth <= b.clientWidth; })"))

    real_click(c, "document.getElementById('bar-display')")
    s = js(c, SIDE)
    r.check('Display & context opens over the cell list, from under the Volume row down to the bar, the render untouched',
            s['display'] and not s['render'] and s['body'] == ['panels-over'] and s['root']
            and abs(s['root']['left'] - s['sidebar']['left']) <= 1 and abs(s['root']['top'] - s['volume']['bottom']) <= 1
            and s['volume']['top'] >= s['sidebar']['top'] - 1
            and abs(s['root']['bottom'] - s['bar']['top']) <= 1 and s['root']['width'] >= s['sidebar']['width'] - 1
            and s['expanded'] == ['true', 'false'], s)
    r.check('a bar at its top names it, centered, a ▼ on each side', s['head'] and abs(s['head']['top'] - s['root']['top']) <= 2
            and s['headLabel'] == 'Display & context' and s['carets'] == ['▼', '▼']
            and js(c, """(() => { const h = document.getElementById('sp-head').getBoundingClientRect();
                const l = document.getElementById('sp-head-label').getBoundingClientRect();
                return Math.abs((l.left + l.right) / 2 - (h.left + h.right) / 2) <= 2; })()"""), s)
    r.check('one outline goes round the panel and its half of the bar, in its own colors',
            s['outline'] and s['outline']['shown'] == ['display'] and s['joined'] == ['display']
            and 'url(' in s['outline']['stroke'], s['outline'])
    real_click(c, "document.getElementById('bar-render')")
    s = js(c, SIDE)
    r.check('Render settings opening folds Display & context: one at a time', s['render'] and not s['display']
            and s['expanded'] == ['false', 'true'] and s['headLabel'] == 'Render settings'
            and s['outline'] and s['outline']['shown'] == ['render'] and s['joined'] == ['render'], s)
    # As tall as its controls (2.192.0): short at Simple, taller at Expert, its foot on the bar either way.
    heights = []
    for level in ('0', '3'):
        js(c, f"document.querySelector('[data-level-pick=\"{level}\"]').click()")
        c.settle(3)
        t = js(c, SIDE)
        heights.append([round(t['root']['height']), round(t['root']['bottom'] - t['bar']['top']),
                        round(t['root']['top'] - t['volume']['bottom'])])
    if ctx.shots:
        js(c, "document.querySelector('[data-level-pick=\"0\"]').click()")
        _side_shot(c, ctx, 'light-3a-render-simple')
    r.check('the panel is as tall as its controls: shorter at Simple than at Expert, its foot on the bar, '
            'never above the Volume row', heights[0][0] < heights[1][0] - 40 and abs(heights[0][1]) <= 1
            and abs(heights[1][1]) <= 1 and heights[0][2] > 40 and heights[1][2] >= -1, heights)
    t = js(c, SIDE)
    r.check('… and its outline follows its height', t['outline'] and t['joined'] == ['render']
            and f"{t['root']['top'] + 0.75:.2f}".rstrip('0').rstrip('.') in (t['outline']['render'] or ''),
            [t['root'], t['outline']])
    real_click(c, "document.getElementById('sp-collapse')")
    s = js(c, SIDE)
    r.check('▾ in its bar folds it', not s['render'] and not s['display'] and s['root'] is None and s['outline'] is None, s)
    # Scrolled down the list, a panel over it takes the list to its top so the Volume row shows,
    # and puts it back as it was when it folds.
    js(c, """(() => { const t = document.getElementById('sidebar-top'); const pad = document.createElement('div');
        pad.id = '__sp_pad'; pad.style.cssText = 'flex: none; height: 2000px'; t.append(pad); t.scrollTop = 300; })()""")
    real_click(c, "document.getElementById('bar-render')")
    s = js(c, SIDE)
    top = js(c, "document.getElementById('sidebar-top').scrollTop")
    r.check('… scrolled down the list, the Volume row is brought into sight above the panel',
            top == 0 and s['root'] and s['root']['top'] >= s['volume']['bottom'] - 1, [top, s['volume'], s['root']])
    # A press in a panel, or in a list drawn in the body for it (the in-page dropdown), leaves it open.
    real_click(c, "document.getElementById('rp-title')")
    js(c, """(() => { const p = document.createElement('div'); p.className = 'sel-pop'; p.id = '__sp_pop';
        Object.assign(p.style, { position: 'fixed', left: '700px', top: '300px', width: '120px', height: '80px',
          zIndex: 9999, background: '#888' }); document.body.append(p); })()""")
    real_click(c, "document.getElementById('__sp_pop')")
    js(c, "document.getElementById('__sp_pop').remove()")
    r.check('a press in the panel, or in a dropdown list it drew in the body, leaves it open', js(c, SIDE)['render'])
    vp = js(c, SIDE)['viewport']
    c.click(vp['left'] + vp['width'] * 0.7, vp['top'] + vp['height'] * 0.5)
    s = js(c, SIDE)
    back = js(c, "document.getElementById('sidebar-top').scrollTop")
    js(c, "document.getElementById('__sp_pad').remove()")
    r.check('a press off it (in the render) folds it, and the list is scrolled back where it was',
            not s['render'] and not s['display'] and s['root'] is None and back == 300, [back, s])

    # Docked: both, just right of the list over the render, which keeps its width (2.192.0), the
    # divider dragging.
    before = js(c, SIDE)
    real_click(c, "document.getElementById('side-dock')")
    c.settle(4)
    vp = before['viewport']
    c.move(vp['right'] - 40, vp['top'] + vp['height'] * 0.5)
    c.wait_for("Math.abs(Number(getComputedStyle(document.getElementById('side-panels')).opacity) - 0.1) < 0.02", 2)
    s = js(c, SIDE)
    r.check('⇥ docks both in a column of their own just right of the list, stacked, the divider between',
            s['display'] and s['render'] and s['body'] == ['panels-see-through'] and s['root']
            and 0 <= s['root']['left'] - s['sidebar']['right'] <= 8 and s['divider']
            and s['slots'][0]['bottom'] <= s['divider']['top'] + 1 and s['slots'][1]['top'] >= s['divider']['bottom'] - 1
            and json.loads(s['kept'] or '{}').get('docked') is True, s)
    r.check('the render keeps its width and goes on behind the column, 10 % opaque with the pointer off it',
            abs(s['viewport']['width'] - before['viewport']['width']) <= 2
            and s['root']['left'] >= s['viewport']['left'] - 1 and s['root']['right'] < s['viewport']['right']
            and abs(s['opacity'] - 0.1) < 0.02, [before['viewport'], s['viewport'], s['root'], s['opacity'],
                                                 js(c, 'document.body.className'),
                                                 js(c, "document.elementFromPoint(%f, %f)?.outerHTML.slice(0, 80)"
                                                    % (vp['right'] - 40, vp['top'] + vp['height'] * 0.5))])
    _side_shot(c, ctx, 'light-4a-docked-away')
    root = s['root']
    c.move(root['left'] + root['width'] / 2, root['top'] + 60)
    time.sleep(0.4)
    r.check('… 95 % opaque under the pointer', abs(js(c, SIDE)['opacity'] - 0.95) < 0.02, js(c, SIDE)['opacity'])
    # 2.196.0 (the user's words of 2026-12-17): 50 % with the pointer on the list, the tabs or out of the
    # window; and the readout's row starts past the column, so its ↗ and copies stay in reach.
    side = s['sidebar']
    c.move(side['left'] + side['width'] / 2, side['top'] + side['height'] * 0.4)
    time.sleep(0.4)
    on_list = js(c, SIDE)['opacity']
    tabs = js(c, "(() => { const b = document.querySelector('.content > .tabs').getBoundingClientRect();"
                 " return [b.left + b.width * 0.6, b.top + b.height / 2]; })()")
    c.move(*tabs)
    time.sleep(0.4)
    on_tabs = js(c, SIDE)['opacity']
    c.send('Input.dispatchMouseEvent', type='mouseMoved', x=-5, y=-5)
    js(c, "document.documentElement.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, relatedTarget: null }))")
    time.sleep(0.4)
    away = js(c, SIDE)['opacity']
    r.check('… 50 % opaque with the pointer on the cell list, on the tabs, or out of the window',
            all(abs(o - 0.5) < 0.02 for o in (on_list, on_tabs, away)), [on_list, on_tabs, away])
    overlay = js(c, "(() => { const b = document.querySelector('#view-3d .viewport-overlay, .viewport-overlay')"
                    ".getBoundingClientRect(); return { left: b.left, right: b.right }; })()")
    r.check('the readout and its marker table start past the docked column, in reach',
            overlay['left'] >= root['right'] - 1, [overlay, root])
    # Another tab folds the docked column away; the 3D render brings it back as it was (2.196.0).
    split_before = js(c, "document.getElementById('sp-divider').getBoundingClientRect().top")
    real_click(c, "document.querySelector('.tab[data-view=\"advfind\"]')")
    c.settle(3)
    gone = js(c, "[getComputedStyle(document.getElementById('side-panels')).display,"
                 " document.body.classList.contains('panels-away')]")
    real_click(c, "document.querySelector('.tab[data-view=\"render\"]')")
    c.settle(3)
    back = js(c, SIDE)
    r.check('another tab folds the docked column away, and the 3D render brings it back as it was',
            gone == ['none', True] and back['display'] and back['render'] and back['divider']
            and abs(back['divider']['top'] - split_before) <= 1 and back['body'] == ['panels-see-through'],
            [gone, split_before, back['divider'], back['body']])
    c.click(vp['right'] - 60, s['viewport']['top'] + s['viewport']['height'] * 0.5)
    r.check('docked, a press off them folds nothing', js(c, SIDE)['display'] and js(c, SIDE)['render'])
    d = s['divider']
    x, y = d['left'] + d['width'] / 2, d['top'] + d['height'] / 2
    upper = s['slots'][0]['height']
    c.press(x, y)
    for step in range(1, 7):
        c.move(x, y + 20 * step, buttons=1)
    c.release(x, y + 120)
    c.settle(3)
    s = js(c, SIDE)
    r.check('a real drag of the divider gives Display & context 120 px more, and the share is kept',
            abs(s['slots'][0]['height'] - upper - 120) <= 8
            and abs(json.loads(s['kept'])['split'] - (s['slots'][0]['height'] + s['divider']['height'] / 2) / s['root']['height']) < 0.05,
            [upper, s['slots'][0], s['kept']])
    kept_split = json.loads(s['kept'])['split']
    boot(c, ctx.url, keep=True)
    _dismiss_offer(c)
    load(c, ctx.cell)
    c.settle(4)
    s = js(c, SIDE)
    r.check('a reload keeps them docked, the divider where it was left',
            s['body'] == ['panels-see-through'] and s['display'] and s['render']
            and abs(json.loads(s['kept'])['split'] - kept_split) < 1e-6
            and abs((s['slots'][0]['height'] + s['divider']['height'] / 2) / s['root']['height'] - kept_split) < 0.03,
            [kept_split, s['kept'], s['slots'], s['root']])
    c.move(root['left'] + root['width'] / 2, root['top'] + 60)
    time.sleep(0.4)
    scrolled = js(c, """(() => { const a = document.getElementById('panel-display'), b = document.getElementById('rp-body');
        b.scrollTop = 0; a.scrollTop = 120; return [a.scrollTop, b.scrollTop, a.scrollHeight > a.clientHeight]; })()""")
    r.check('each scrolls on its own: Display & context scrolled, the render options not', scrolled[0] > 0
            and scrolled[1] == 0 and scrolled[2], scrolled)
    _side_shot(c, ctx, 'light-4-docked')
    c.scheme('dark')
    _side_shot(c, ctx, 'dark-4-docked')
    c.scheme('light')
    real_click(c, "document.getElementById('bar-display')")
    s = js(c, SIDE)
    r.check('docked, a half hides its panel and the other takes the column', not s['display'] and s['render']
            and s['divider'] is None and abs(s['slots'][1]['height'] - s['root']['height']) <= 2, s)
    real_click(c, "document.getElementById('bar-display')")

    # ⧉ in the bar: Display & context in a window of its own, outlined; the column keeps the render options.
    disp = PANEL_WIN % 'display'
    real_click(c, "document.getElementById('bar-pop-display')")
    out = c.wait_for("!document.getElementById('opt-invert') && document.getElementById('bar-pop-display').classList.contains('open')", 15)
    s = js(c, SIDE)
    r.check("⧉ in the bar moves Display & context into its window, its ⧉ outlined; the column keeps Render settings",
            bool(out) and not s['display'] and s['render'] and s['popped'] == [True, False] and s['divider'] is None, s)
    c.wait_for(f"""(() => {{ const w = {disp}; const p = w.document.getElementById('panel-display');
        return !!p && w.getComputedStyle(p).display === 'flex'; }})()""", 15)
    ring = js(c, f"""(() => {{ const w = {disp}; const a = w.getComputedStyle(w.document.body, '::after');
        return {{ image: a.backgroundImage, position: a.position, inset: [a.top, a.left], events: a.pointerEvents }}; }})()""")
    r.check("… its window outlined round its inner edge in Display & context's colors",
            'linear-gradient' in ring['image'] and ring['position'] == 'fixed' and ring['inset'] == ['0px', '0px']
            and ring['events'] == 'none', ring)
    js(c, f"{disp}.close()")
    back = c.wait_for("!!document.querySelector('#sp-display > #panel-display:not([hidden])')", 10)
    r.check('its window closed, docked, it comes back into the column', bool(back) and js(c, SIDE)['popped'] == [False, False])
    rwin = "window.open('', 'sbfsem-render-options')"
    real_click(c, "document.getElementById('bar-pop-render')")
    c.wait_for(f"""(() => {{ if (document.getElementById('panel-render')) return false; const w = {rwin};
        const p = w.document.getElementById('panel-render'); return !!p && w.getComputedStyle(p).display === 'flex'; }})()""", 15)
    ring = js(c, f"""(() => {{ const w = {rwin}; const a = w.getComputedStyle(w.document.body, '::after');
        return {{ image: a.backgroundImage, position: a.position }}; }})()""")
    r.check("the render options' window is outlined round its inner edge in Render settings' colors",
            'linear-gradient' in ring['image'] and ring['position'] == 'fixed'
            and ring['image'] != js(c, """(() => { const a = getComputedStyle(document.getElementById('bar-display')
                .parentElement, '::before'); return a.backgroundImage; })()"""), ring)
    js(c, f"{rwin}.close()")
    c.wait_for("!!document.querySelector('#sp-render > #panel-render:not([hidden])')", 10)

    real_click(c, "document.getElementById('side-dock')")
    c.settle(3)
    s = js(c, SIDE)
    r.check('⇤ undocks: both fold, the render has its width back', not s['display'] and not s['render']
            and s['body'] == [] and abs(s['viewport']['width'] - before['viewport']['width']) <= 2, s)

    # Small screens: docked at Compact, the column floats over the render, nearly transparent until pointed at.
    c.emulate('mac', 1190, 620)
    c.scheme('light')
    c.settle(4)
    r.check('1190 x 620 is the Compact tier', js(c, "document.documentElement.dataset.density") == 'compact')
    js(c, "window.sbfsem && document.querySelector('#cells-show') && document.body.classList.contains('cells-hidden')"
          " && document.getElementById('cells-show').click()")
    c.settle(2)
    plain = js(c, SIDE)
    real_click(c, "document.getElementById('side-dock')")
    c.move(1180, 600)
    time.sleep(0.4)
    s = js(c, SIDE)
    r.check('docked at Compact: see-through over the render, which keeps its width, its toolbar left clear',
            s['body'] == ['panels-see-through'] and s['display'] and s['render']
            and abs(s['viewport']['width'] - plain['viewport']['width']) <= 2
            and s['root'] and s['root']['left'] >= s['viewport']['left'] - 1 and 0.08 <= s['opacity'] <= 0.12
            and s['root']['bottom'] <= s['viewport']['bottom'] + 1, s)
    _side_shot(c, ctx, 'light-5-see-through')
    root = s['root']
    c.move(root['left'] + root['width'] / 2, root['top'] + 40)
    fades = []
    for _ in range(8):
        time.sleep(0.04)
        fades.append(round(js(c, SIDE)['opacity'], 2))
    time.sleep(0.2)
    hovered = js(c, SIDE)['opacity']
    r.check('under the pointer it turns 95 % opaque fast (about 120 ms)', abs(hovered - 0.95) < 0.01
            and fades[0] < 0.9 and any(f >= 0.94 for f in fades[:6]), fades)
    _side_shot(c, ctx, 'light-6-see-through-hovered')
    c.move(1180, 600)
    time.sleep(0.4)
    r.check('… and fades again once the pointer leaves', js(c, SIDE)['opacity'] <= 0.12)
    c.scheme('dark')
    _side_shot(c, ctx, 'dark-5-see-through')
    c.move(root['left'] + root['width'] / 2, root['top'] + 40)
    time.sleep(0.4)
    _side_shot(c, ctx, 'dark-6-see-through-hovered')
    c.scheme('light')
    js(c, "document.getElementById('lim-x0').focus()")
    c.move(1180, 600)
    time.sleep(0.4)
    r.check('a field in it with the focus keeps it opaque after the pointer leaves',
            abs(js(c, SIDE)['opacity'] - 0.95) < 0.01)
    js(c, "document.activeElement.blur()")
    real_click(c, "document.getElementById('side-dock')")
    c.emulate('mac', 1440, 900)
    js(c, "localStorage.removeItem('sbfsem:side-panels')")



#: The address the alignmentprivate section's requests say they come from (X-Forwarded-For): not
#: this machine, so a server with sign-in configured asks who it is (uvicorn takes the header from
#: 127.0.0.1, as it does from nginx on production).  An address kept for documentation (RFC 5737).
AWAY = '203.0.113.9'


def _sign_in(c: Chrome, url: str, login: str) -> None:
    """Sign in as `login` (`name:password`, the built-in sign-in), with the browser's cookies cleared first."""
    name, _, word = login.partition(':')
    c.send('Network.clearBrowserCookies')
    c.send('Page.navigate', url=url.rstrip('/') + '/login')
    c.wait_for("document.readyState === 'complete'", 30)
    said = js(c, """fetch('/login', { method: 'POST', body: new URLSearchParams({ username: %s, password: %s,
        next: '/' }) }).then((x) => x.url)""" % (json.dumps(name), json.dumps(word)), wait=True)
    if '/login' in str(said):
        raise RuntimeError(f'{name} could not sign in ({said})')


def alignmentprivate(c: Chrome, r: Report, ctx):
    """Settings → Volume alignment's Save for me only (2.188.0), on --other-source and --other: a site admin
    keeps a draft for themself, their 3D render draws it (the chip says so, a reload keeps it), another person
    sees everyone's, Publish for everyone makes it everyone's and drops theirs, Back to everyone's drops it.

    With --admin-login and --other-login (built-in accounts on a server with sign-in, the first named in
    SBFSEM_ADMIN_USERS) the page signs in as each, its requests marked as from elsewhere (X-Forwarded-For);
    without them it runs as the open server's one person, "local", and the other person's steps are skipped.
    The volume's placement for everyone is always put back, and the private one dropped."""
    r.start('alignmentprivate: Save for me only, drawn for its owner alone, published or dropped (2.188.0)')
    people = bool(ctx.admin_login and ctx.other_login)
    src, other = ctx.other_source, ctx.other
    url = ctx.url
    if people:
        c.send('Network.enable')
        c.send('Network.setExtraHTTPHeaders', headers={'X-Forwarded-For': AWAY})
        _sign_in(c, url, ctx.admin_login)
    q = json.dumps(src)
    volume_api = "fetch('/api/volumes').then((x) => x.json()).then((l) => l.find((v) => v.name === %s))" % q
    settings_api = "fetch('/api/volumes/settings').then((x) => x.json())"
    before, read = None, False
    try:
        c.emulate('mac', 1440, 900)
        boot(c, url)
        _dismiss_offer(c)
        js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]')")
        # Whatever an earlier run left: the private one dropped.
        js(c, "fetch('/api/volumes/%s/private', { method: 'DELETE' }).then((x) => x.status)" % src, wait=True)
        start = js(c, settings_api, wait=True)
        before, read = start['volumes'][src]['values'].get('placement'), True
        history = len(start['history'])
        t0 = (before or {}).get('t', [0, 0, 0])[0]

        def open_alignment():
            # No default cells: a fresh page's 24 fill the browser's six connections, and a save's answer
            # waits behind them (36 s here), which is the check's doing, not the save's.
            js(c, "localStorage.setItem('sbfsem:alignment-cells', '[]')")
            js(c, "document.querySelector('[data-view=settings]').click()")
            ok = c.wait_for("!!document.getElementById('settings-alignment')"
                            " && !document.getElementById('settings-alignment').hidden"
                            " && document.querySelectorAll('#align-volume [data-source]').length > 1", 20)
            js(c, """(() => { const s = document.getElementById('settings-alignment');
                if (!s.classList.contains('open')) s.querySelector('.drawer-head').click(); })()""")
            c.settle(2)
            js(c, "document.querySelector('.align-table tr[data-source=%s]').click()" % q)
            return ok

        r.check('a site admin sees Volume alignment, with Save for me only beside Save',
                open_alignment() and js(c, "!!document.getElementById('align-private')") is True)
        js(c, """(() => { const b = document.querySelector('.align-box[data-part="t"][data-axis="0"]');
            b.value = %s; b.dispatchEvent(new Event('change')); })()""" % json.dumps(str(t0 + 40)))
        offered = js(c, """(() => ({ mine: document.getElementById('align-private').disabled,
            all: document.getElementById('align-save').disabled,
            back: document.getElementById('align-back').hidden }))()""")
        r.check('a draft offers Save for me only and Save; Back to everyone\'s is not shown',
                offered == {'mine': False, 'all': False, 'back': True}, offered)
        js(c, "document.getElementById('align-private').click()")
        kept = c.wait_for("document.getElementById('align-status').textContent.includes('placed for you only')", 20)
        api = js(c, volume_api, wait=True)
        mine = (api.get('placement') or {}).get('t', [None])[0]
        r.check('Save for me only keeps it on the server, for this person: the list draws it, everyone\'s beside it',
                kept and api.get('private_at') and mine == t0 + 40
                and (api.get('published') or {}).get('placement') == before,
                {'status': js(c, "document.getElementById('align-status').textContent"), 'private_at': api.get('private_at'),
                 't0': mine})
        after = js(c, settings_api, wait=True)
        r.check('what everyone sees is unchanged, and nothing is added to the history',
                after['volumes'][src]['values'].get('placement') == before and len(after['history']) == history
                and after['volumes'][src]['private'] is not None, {'history': [len(after['history']), history]})
        panel = js(c, """(() => ({ tag: document.getElementById('align-private-tag')?.textContent,
            mark: !!document.querySelector('#align-volume [data-source=%s].align-private .align-private-mark'),
            col: document.querySelector('.align-table tr[data-source=%s] td:nth-child(3)').textContent,
            line: document.querySelector('.align-saved').textContent,
            save: document.getElementById('align-save').textContent,
            back: document.getElementById('align-back').hidden }))()""" % (q, q))
        r.check('Volume alignment says so: "Only you see this", the volume\'s button marked, its Only you column, '
                'Publish and Back to everyone\'s offered',
                panel['tag'] == 'Only you see this' and panel['mark'] and panel['col'] != '—'
                and 'Only you see:' in panel['line'] and panel['save'].startswith('Publish')
                and panel['back'] is False, panel)

        # -- the 3D render draws it, and says so ------------------------------------------------------
        js(c, "document.querySelector('[data-view=render]').click()")
        load(c, other, src)
        drawn = js(c, """(() => ({ t: window.sbfsem.renderer.placement(%s).t,
            chip: document.getElementById('private-chip').hidden ? null
              : document.getElementById('private-chip').textContent }))()""" % q)
        r.check('the 3D render draws the volume with it, and its chip says only you see it',
                drawn['t'][0] == t0 + 40 and drawn['chip'] and 'Only you see' in drawn['chip'], drawn)
        boot(c, url, keep=True)
        _dismiss_offer(c)
        again = js(c, "window.sbfsem.renderer.placement(%s).t" % q)
        r.check('kept on the server: a fresh page draws it too', again[0] == t0 + 40, again)

        # -- another person sees everyone's ------------------------------------------------------------
        if people:
            _sign_in(c, url, ctx.other_login)
            boot(c, url)
            _dismiss_offer(c)
            theirs = js(c, volume_api, wait=True)
            shown = js(c, """(() => ({ t: window.sbfsem.renderer.placement(%s).t,
                align: !!document.getElementById('settings-alignment') && !document.getElementById('settings-alignment').hidden,
                refused: null }))()""" % q)
            shown['refused'] = js(c, """fetch('/api/volumes/%s/private', { method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ values: { placement: { t: [1, 2, 3] } } }) }).then((x) => x.status)""" % src,
                                  wait=True)
            r.check('another person, not an admin, gets everyone\'s placement and no Volume alignment',
                    theirs.get('private_at') is None and theirs.get('placement') == before
                    and shown['t'][0] == t0 and not shown['align'], {**shown, 'private_at': theirs.get('private_at')})
            r.check('the server refuses them a placement of their own', shown['refused'] == 403, shown['refused'])
            _sign_in(c, url, ctx.admin_login)
            boot(c, url)
            _dismiss_offer(c)
        else:
            r.skip('another person sees everyone\'s', 'needs --admin-login and --other-login on a server with sign-in')

        # -- Publish for everyone ----------------------------------------------------------------------
        open_alignment()
        js(c, "document.getElementById('align-save').click()")
        clicked = time.time()
        published = c.wait_for("document.getElementById('align-status').textContent.includes('placed for everyone')"
                               " || document.getElementById('align-status').textContent.includes('everyone already')", 120)
        took = round(time.time() - clicked, 1)
        api = js(c, volume_api, wait=True)
        now = js(c, settings_api, wait=True)
        r.check('Publish makes it everyone\'s, listed in the history, and drops the private one',
                published and api.get('private_at') is None and (api.get('placement') or {}).get('t', [0])[0] == t0 + 40
                and len(now['history']) == history + 1 and now['history'][0]['key'] == 'placement'
                and js(c, "!document.getElementById('align-private-tag')") is True,
                {'status': js(c, "document.getElementById('align-status').textContent"), 'private_at': api.get('private_at'),
                 't': (api.get('placement') or {}).get('t'), 'history': [len(now['history']), history],
                 'newest': (now['history'] or [{}])[0].get('key'),
                 'tag': js(c, "!!document.getElementById('align-private-tag')"), 'waited': published, 't0': t0, 'seconds': took})
        # Everyone's put back as it was.
        js(c, """fetch('/api/volumes/%s/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ changes: { placement: %s } }) }).then((x) => x.status)""" % (src, json.dumps(before)),
           wait=True)

        # -- Back to everyone's ------------------------------------------------------------------------
        boot(c, url)
        _dismiss_offer(c)
        open_alignment()
        js(c, """(() => { const b = document.querySelector('.align-box[data-part="t"][data-axis="0"]');
            b.value = %s; b.dispatchEvent(new Event('change')); })()""" % json.dumps(str(t0 + 20)))
        js(c, "document.getElementById('align-private').click()")
        clicked = time.time()
        c.wait_for("!document.getElementById('align-back').hidden && !document.getElementById('align-back').disabled"
                   " && document.getElementById('align-status').textContent.includes('placed for you only')", 120)
        kept_s = round(time.time() - clicked, 1)
        js(c, "document.getElementById('align-back').click()")
        clicked = time.time()
        dropped = c.wait_for("document.getElementById('align-status').textContent.includes('back to everyone')", 120)
        back_s = round(time.time() - clicked, 1)
        api = js(c, volume_api, wait=True)
        main = js(c, """(() => ({ t: window.sbfsem.renderer.placement(%s).t,
            back: document.getElementById('align-back').hidden,
            col: document.querySelector('.align-table tr[data-source=%s] td:nth-child(3)').textContent }))()""" % (q, q))
        r.check('Back to everyone\'s drops it: the list, the 3D render and the panel are everyone\'s again',
                dropped and api.get('private_at') is None and main['t'][0] == t0 and main['back'] and main['col'] == '—',
                {**main, 'private_at': api.get('private_at'), 'dropped': dropped, 'seconds': [kept_s, back_s],
                 'status': js(c, "document.getElementById('align-status').textContent")})
    finally:
        with suppress(Exception):
            js(c, "fetch('/api/volumes/%s/private', { method: 'DELETE' }).then((x) => x.status)" % src, wait=True)
        # Everyone's put back as it was before the section (no change when it already is).
        if read:
            with suppress(Exception):
                js(c, """fetch('/api/volumes/%s/settings', { method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ changes: { placement: %s } }) }).then((x) => x.status)"""
                   % (src, json.dumps(before)), wait=True)
        if people:
            with suppress(Exception):
                c.send('Network.setExtraHTTPHeaders', headers={})
                c.send('Network.clearBrowserCookies')


# -- restartreload (2.203.0) ----------------------------------------------------------------------

#: The status list, the render's toolbar, the viewport, the docked column and the failure banner, as boxes.
ACTIVITY_BOXES = """(() => { const box = (el) => { if (!el || !el.getClientRects().length) return null;
    const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
  const col = document.getElementById('side-panels');
  return { activity: box(document.getElementById('activity')), head: box(document.querySelector('#activity .activity-head')),
           log: box(document.getElementById('status-log')), tools: box(document.getElementById('render-tools')),
           viewport: box(document.getElementById('viewport')), column: col && !col.hidden ? box(col) : null,
           banner: box(document.getElementById('render-error')) }; })()"""


def _forget_on_server(c: Chrome, key: str) -> int:
    """What a restart does to a cell: the server lets go of every copy of it, the page none (a bare fetch,
    not the page's api module, which would forget how it loaded the cell)."""
    return js(c, """(async () => { const rec = window.sbfsem.state.neurons.get(%s);
        const gone = await fetch(`/api/neurons/${rec.source}/${rec.id}`, { method: 'DELETE' });
        const asked = await fetch(`/api/neurons/${rec.source}/${rec.id}/nodes`);
        return gone.ok && asked.status === 404 ? 404 : asked.status; })()""" % json.dumps(key), wait=True)


def restartreload(c: Chrome, r: Report, ctx):
    """A cell the restarted server forgot is loaded again by the page, which asks once more (James's report of
    2026-12-18: no NeitzNasalMonkey cell would render after a deploy, and the banner said to try again in a
    moment); a banner that says why and what to do only when that fails; and the status list at the 3D
    render's bottom left, its foot above the toolbar, past the docked column, growing upward."""
    r.start('restartreload: a forgotten cell loaded again, the banner by cause, the status list bottom left')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell)
    if not _page_module(c, 'api.js', '__apiModule'):
        r.check("the page's api module", False)
        return
    js(c, "window.__reloaded = []; window.__apiModule.onCellReloaded((x) => window.__reloaded.push(x)); 0")
    r.check('the server forgets the cell, as a restart does: its requests answer 404', _forget_on_server(c, key) == 404)
    base = js(c, f'{STATE}.neurons.get({json.dumps(key)}).render.tie_um')
    js(c, 'window.__landed.length = 0')
    apply_tie(c, base + 1, key)
    landed = c.wait_for('window.__landed.some(([, t]) => t === %s)' % json.dumps(base + 1), 120)
    c.settle(1)
    said = js(c, """(() => { document.getElementById('status-history').click();
        const lines = [...document.querySelectorAll('#status-log .status-log-line')].map((l) => l.textContent);
        document.getElementById('status-history').click(); return lines.filter((t) => /restarted/.test(t)); })()""")
    r.check('Apply draws it all the same: the page loaded it again by itself', landed, js(c, 'window.__landed'))
    r.check('… once, as the copy it had', [x['id'] for x in js(c, 'window.__reloaded')] == [ctx.cell],
            js(c, 'window.__reloaded'))
    r.check('… and the status line says so', any(f'The server restarted; c{ctx.cell} loaded again' in t for t in said), said)
    r.check('… with no failure banner', js(c, "document.getElementById('render-error').hidden") is True)

    # When loading it again fails too: the banner says why, and to reload; never "try again in a moment".
    js(c, """(() => { const real = window.__realFetch = window.fetch;
        window.fetch = (url, o = {}) => (o.method === 'POST' && String(url).split('?')[0] === '/api/neurons'
          ? Promise.resolve(new Response(JSON.stringify({ detail: 'Viking is not answering' }),
              { status: 503, headers: { 'Content-Type': 'application/json' } }))
          : real(url, o)); return 0; })()""")
    _forget_on_server(c, key)
    apply_tie(c, base + 2, key)
    shown = c.wait_for("!document.getElementById('render-error').hidden", 60)
    text = js(c, "document.getElementById('render-error-text').textContent")
    js(c, 'window.fetch = window.__realFetch; 0')
    r.check('when loading it again fails, the banner says the server no longer holds it, and why the load failed',
            shown and f'the server no longer holds c{ctx.cell} (it restarted since this page loaded it), and loading it '
            'again failed (Viking is not answering)' in text, text)
    r.check('… and what to do: reload the page, never "try again in a moment"',
            'reload the page (your session is restored)' in text and 'in a moment' not in text, text)

    # The status list over the 3D render: bottom left, its foot on the toolbar, past the docked column.
    def corner(label: str, docked: bool) -> dict:
        b = js(c, ACTIVITY_BOXES)
        act, tools, view, col = b['activity'], b['tools'], b['viewport'], b['column']
        reach = col['right'] if docked and col and col['left'] < view['right'] and col['right'] > view['left'] else view['left']
        r.check(f'{label}: the status list sits at the bottom left, its foot just above the toolbar'
                + (', past the docked column' if docked else ''),
                bool(act and tools) and 0 <= tools['top'] - act['bottom'] <= 12 and 0 <= act['left'] - reach <= 16, b)
        return b
    for width, height in ((1440, 900), (1190, 620), (1024, 560)):
        for scheme in ('dark', 'light'):
            c.emulate('mac', width, height, scheme=scheme)
            c.settle(2)
            corner(f'{width} x {height}, {scheme}', docked=False)
    c.emulate('mac', 1440, 900, scheme='dark')
    c.settle(2)
    closed = js(c, ACTIVITY_BOXES)
    js(c, "document.getElementById('status-history').click()")
    c.settle(1)
    opened = js(c, ACTIVITY_BOXES)
    r.check('opening the history raises its top and keeps its foot, the history above the line',
            abs(opened['activity']['bottom'] - closed['activity']['bottom']) <= 1
            and opened['activity']['top'] < closed['activity']['top'] - 40
            and opened['log'] and opened['log']['bottom'] <= opened['head']['top'] + 1, [closed, opened])
    js(c, "document.getElementById('status-history').click()")
    # Docked: both panels in a column of their own; over the render (see-through), the list starts past it,
    # and so does the failure banner, which it hid the first words of.
    real_click(c, "document.getElementById('side-dock')")
    c.settle(2)
    docked = corner('docked', docked=True)
    js(c, "document.getElementById('render-error').hidden = false")
    banner = js(c, ACTIVITY_BOXES)
    col, ban, view = banner['column'], banner['banner'], banner['viewport']
    over = bool(col) and col['left'] < view['right'] and col['right'] > view['left'] + 1
    r.check('the failure banner starts past the docked column over the render', not over or ban['left'] >= col['right'], banner)
    r.check('… and never under the status list', ban['bottom'] <= docked['activity']['top'], banner)
    js(c, "document.getElementById('render-error').hidden = true")
    real_click(c, "document.getElementById('side-dock')")
    c.settle(1)

    # Every Stop of a running build in one red look (James: "make the stop buttons in these two locations both
    # be red"): the queue's, the render options' and a Render compare pane's card, in both themes.
    looks = {}
    for scheme in ('dark', 'light'):
        c.emulate('mac', 1440, 900, scheme=scheme)
        c.settle(1)
        looks[scheme] = js(c, """(() => { const card = Object.assign(document.createElement('div'), { className: 'job-card' });
            const job = Object.assign(document.createElement('button'), { className: 'job-stop', textContent: 'Stop' });
            card.append(job); document.body.append(card);
            document.getElementById('load-progress').hidden = false;
            const q = document.querySelector('#load-progress .load-stop'), rp = document.getElementById('rp-stop');
            q.hidden = false; rp.hidden = false;
            const look = (el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor, s.borderTopColor, s.fontWeight]; };
            const out = { queue: look(q), render: rp.isConnected ? look(rp) : null, compare: look(job) };
            card.remove(); q.hidden = true; rp.hidden = true; document.getElementById('load-progress').hidden = true;
            return out; })()""")
    r.check('every Stop of a running build is the same red, in both themes (the queue\'s, the render options\', '
            'a Render compare pane\'s)',
            all(v['queue'] == v['render'] == v['compare'] and v['queue'][0] == v['queue'][2]
                and v['queue'][0] != v['queue'][1] for v in looks.values()), looks)

def advfindwk(c: Chrome, r: Report, ctx):
    """Advanced Find on a webKnossos volume (2.206.0), where this server lists one: offered beside Viking's; chosen
    alone, what a segmentation cannot answer is greyed out with its reason (label, annotator, soma layer, synapses);
    an open search lists the cells traced on this server, every row of that volume, no score; IDs named add each
    one's box from webKnossos and say which are not in it; with a Viking volume too, a condition on synapses says it
    leaves the webKnossos rows out; a real click on + loads a traced cell into the 3D render; and Near a cell on
    that cell lists the segments within 2 µm of it, read from the segmentation (stage 2)."""
    r.start('advfindwk: Advanced Find on a webKnossos volume: offered, greyed out, traced cells, IDs named, +, Near a cell')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    AF = '#view-advfind'
    wk = js(c, f"({STATE}.volumes || []).find((v) => v.kind === 'webknossos')?.name || null")
    if not wk:
        r.check('no webKnossos volume on this server (SBFSEM_SOURCES_FILE): nothing to check', True)
        return
    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    ready = c.wait_for(f"!!document.querySelector('{AF}.active .vq-run')"
                       f" && document.querySelectorAll('{AF} .vq-add').length > 0"
                       f" && !document.querySelector('{AF} .vq-add').disabled", 20)
    r.check('the Advanced Find tab shows its search', ready)
    if not ready:
        return
    src = json.dumps(wk)
    chips = js(c, """(() => { const boxes = [...document.querySelectorAll('#view-advfind .vq-volumes input')];
        for (const b of boxes) if (b.checked !== (b.value === %s)) b.click();
        return { offered: boxes.map((b) => b.value), chosen: boxes.filter((b) => b.checked).map((b) => b.value),
          tip: boxes.find((b) => b.value === %s)?.closest('label')?.dataset.help || '' }; })()""" % (src, src))
    r.check(f'{wk} is offered beside Viking\'s volumes and chosen alone, its chip saying what it lists',
            chips['chosen'] == [wk] and len(chips['offered']) > 1 and 'traced on this server' in chips['tip'], chips)
    js(c, f"document.querySelector('{AF} .vq-clear').click()")
    js(c, """(() => { const q = document.getElementById('view-advfind');
        q.querySelector('.af-who').open = true; q.querySelector('.af-where').open = true; q.querySelector('.af-measures').open = true;
        q.querySelector('.vq-add').click();
        const col = [...q.querySelectorAll('.vq-cond-column')].pop(); col.value = 'Width_um';
        col.dispatchEvent(new Event('change')); })()""")
    grey = js(c, """(() => { const q = document.getElementById('view-advfind');
        const field = (sel) => q.querySelector(sel)?.closest('.vq-field');
        const opt = (k) => q.querySelector(`.vq-cond-column option[value="${k}"]`);
        return { label: q.querySelector('.vq-label').disabled, labelWhy: field('.vq-label')?.dataset.help || '',
          annotator: q.querySelector('.vq-annotator').disabled, ids: q.querySelector('.vq-ids').disabled,
          layer: [...q.querySelectorAll('[data-choice="SomaLayer"] input')].every((b) => b.disabled),
          layerWhy: q.querySelector('[data-choice="SomaLayer"]').dataset.help || '',
          edge: [...q.querySelectorAll('[data-choice="Edge"] input')].some((b) => b.disabled),
          synapses: opt('Synapses').disabled, width: opt('Width_um').disabled,
          note: q.querySelector('.af-seg-volume input:checked')?.closest('label').dataset.help || '',
          warned: !q.querySelector('.af-seg-note').hidden,
          near: q.querySelector('.af-near > summary').dataset.help || '' }; })()""")
    r.check('chosen alone, what it cannot answer is greyed out with its reason, the rest is not',
            grey['label'] and 'names no cells' in grey['labelWhy'] and grey['annotator'] and not grey['ids']
            and grey['layer'] and 'markers' in grey['layerWhy'] and not grey['edge'] and grey['synapses']
            and not grey['width'] and 'traced on this server' in grey['note']
            and 'Near a cell' in grey['near'], grey)
    js(c, f"document.querySelector('{AF} .vq-remove').click()")

    def run(seconds: float = 120) -> dict:
        js(c, f"document.querySelector('{AF} .vq-run').click()")
        done = c.wait_for(f"!document.querySelector('{AF} .vq-run').disabled"
                          f" && document.querySelector('{AF} .vq-status').textContent === ''"
                          f" && document.querySelector('{AF} .vq-found').textContent !== ''", seconds)
        out = js(c, r"""(() => { const q = document.getElementById('view-advfind');
            const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
            const rows = [...q.querySelectorAll('.vq-cells tbody tr')];
            const col = (k) => rows.map((tr) => tr.children[heads.indexOf(k)]?.textContent ?? null);
            return { found: q.querySelector('.vq-found').textContent, status: q.querySelector('.vq-status').textContent,
              rows: rows.length, heads, ids: rows.map((tr) => tr.dataset.id), sources: rows.map((tr) => tr.dataset.source),
              score: col('Score'), annotations: col('Annotations'), built: q.querySelector('.vq-built').textContent,
              measure: q.querySelector('.vq-measure-note').textContent }; })()""")
        out['done'] = done
        return out

    traced = run()
    r.check(f'an open search lists the cells traced on this server ({traced["rows"]}), all of {wk}, with no score',
            traced['done'] and traced['rows'] >= 1 and set(traced['sources']) == {wk}
            and all(v == '' for v in traced['score']) and 'traced on this server' in traced['built']
            and 'Measure exactly' in traced['measure'],
            {k: traced[k] for k in ('found', 'status', 'rows', 'built', 'measure')})
    # The traced cell with the fewest outlines: the one + loads, the lightest build.
    counts = [(float(n or 'inf'), i) for n, i in zip(traced['annotations'], traced['ids'], strict=False)]
    known = min(counts)[1] if counts else ''
    js(c, """(() => { const ids = document.querySelector('#view-advfind .vq-ids');
        ids.value = %s; ids.dispatchEvent(new Event('input')); })()""" % json.dumps(f'{known}, 123456, 16138800'))
    named = run(180)
    r.check('IDs named: a traced one, one placed by its box from webKnossos, and one not in it said so',
            named['done'] and '123456' in named['ids'] and known in named['ids'] and '16138800' not in named['ids']
            and 'not in its segmentation: c16138800' in named['built'],
            {k: named[k] for k in ('found', 'status', 'ids', 'built')})

    # With a Viking volume too: no search (Viking's table takes minutes), only what the form says.
    viking = js(c, """(() => { const q = document.getElementById('view-advfind');
        const box = [...q.querySelectorAll('.vq-volumes input')].find((b) => b.value !== %s && !b.closest('.af-seg-volume'));
        box.click();
        q.querySelector('.vq-add').click();
        const col = [...q.querySelectorAll('.vq-cond-column')].pop(); col.value = 'Synapses'; col.dispatchEvent(new Event('change'));
        const min = [...q.querySelectorAll('.vq-cond-min')].pop(); min.value = '0'; min.dispatchEvent(new Event('input'));
        const note = q.querySelector('.af-seg-note');
        return { volume: box.value, synapses: q.querySelector('.vq-cond-column option[value="Synapses"]').disabled,
          note: note.textContent, warn: !note.hidden && note.classList.contains('af-warn') }; })()""" % src)
    r.check('with a Viking volume too, synapses can be asked, and the note says it leaves the webKnossos rows out',
            not viking['synapses'] and viking['warn'] and 'leaves its webKnossos row out: Synapses' in viking['note'], viking)
    js(c, """(() => { const q = document.getElementById('view-advfind');
        q.querySelector('.vq-remove').click();
        const box = q.querySelector(`.vq-volumes input[value="${%s}"]`); box.click(); })()""" % json.dumps(viking['volume']))

    first = js(c, """(() => { const tr = [...document.querySelectorAll('#view-advfind .vq-cells tbody tr')]
        .find((row) => row.dataset.id === %s);
        if (!tr) return null;
        tr.querySelector('.vq-load').dataset.vqcheck = '1'; tr.scrollIntoView({ block: 'center' });
        return { source: tr.dataset.source, id: Number(tr.dataset.id) }; })()""" % json.dumps(known))
    c.settle(2)
    at = c.center(f'{AF} .vq-load[data-vqcheck]') if first else None
    r.check('a traced row has a + button on the page', bool(at), [first, at])
    if not at:
        return
    c.click(at[0], at[1])
    key = json.dumps(f"{first['source']}/{first['id']}")
    loaded = c.wait_for(f"{STATE}.neurons.has({key})", 120)
    shown = js(c, "document.getElementById('view-render').classList.contains('active')")
    r.check(f'+ (a real click) loads c{first["id"]} of {first["source"]} from its kept outlines and shows the 3D render',
            loaded and shown is True, [first, loaded, shown])

    # Near a cell in the segmentation (stage 2): the segments within 2 µm of that cell, in 3-D.
    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    form = js(c, """(() => { const q = document.getElementById('view-advfind');
        const ids = q.querySelector('.vq-ids'); ids.value = ''; ids.dispatchEvent(new Event('input'));   // the IDs typed above
        q.querySelector('.af-near').open = true;
        const v = q.querySelector('.af-near-volume'); v.value = %s; v.dispatchEvent(new Event('change'));
        const id = q.querySelector('.af-near-id'); id.value = 'c%d'; id.dispatchEvent(new Event('input'));
        const um = q.querySelector('.af-near-closest-um'); um.value = '2'; um.dispatchEvent(new Event('input'));
        return { offered: [...v.options].map((o) => o.value), way: q.querySelector('.af-near-in').value,
          wayOff: q.querySelector('.af-near-in').disabled, soma: q.querySelector('.af-near-soma').disabled,
          field: q.querySelector('.af-near-field').disabled, closest: q.querySelector('.af-near-closest').checked,
          somaWhy: q.querySelector('.af-near-soma').closest('label').dataset.help, least: !!q.querySelector('.af-near-min'),
          note: q.querySelector('.af-near > summary').dataset.help || '' }; })()""" % (src, first['id']))
    r.check(f'Near a cell offers {wk}: in 3-D, closest approach on, the soma and field greyed out with their reason',
            wk in form['offered'] and form['way'] == '3d' and form['wayOff'] and form['soma'] and form['field']
            and form['closest'] and 'no soma can be placed' in form['somaWhy'] and form['least']
            and 'reads the segmentation around' in form['note'], form)
    near = run(300)
    cells = js(c, r"""(() => { const q = document.getElementById('view-advfind');
        const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
        const rows = [...q.querySelectorAll('.vq-cells tbody tr')];
        const col = (k) => rows.map((tr) => tr.children[heads.indexOf(k)]?.textContent ?? '');
        return { closest: col('Closest_um'), volume: col('NearVolume_um3'), note: q.querySelector('.af-near-note').textContent }; })()""")
    nums = [float(x.replace(',', '')) for x in cells['closest'] if x.strip()]
    r.check(f'the segments within 2 µm of c{first["id"]}, nearest first, each with its volume within reach, read in words',
            near['done'] and near['rows'] > 0 and set(near['sources']) == {wk} and str(first['id']) not in near['ids']
            and 'Closest_um' in near['heads'] and 'NearVolume_um3' in near['heads'] and len(nums) == near['rows']
            and nums == sorted(nums) and max(nums) <= 2 and cells['note'].startswith('Within 2 µm of c')
            and 'left out as fragments' in cells['note'],
            {**{k: near[k] for k in ('found', 'status', 'rows')}, 'closest': cells['closest'][:5],
             'volume': cells['volume'][:5], 'note': cells['note']})



def advfindcomplete(c: Chrome, r: Report, ctx):
    """Advanced Find's Mostly complete cells (2.212.0): the tick beside Cells only (a real click), its line saying
    how a Viking volume ranks, a search of --source listing only likely-whole cells with a soma, most likely first,
    Ranked by Viking annotations, its columns shown; greyed out while Near a cell is set; and, where this server
    lists a webKnossos volume, that volume's cell survey line and button under the results, and its segments ranked
    by the survey once one is kept (``--make-survey`` makes it with a real click: minutes and about 2.6 GB on the
    server, so not by default)."""
    r.start('advfindcomplete: Mostly complete cells, Viking and webKnossos, ranked, its columns, its survey line')
    c.emulate('mac', 1440, 900)
    boot(c, ctx.url)
    _dismiss_offer(c)
    AF = '#view-advfind'
    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    ready = c.wait_for(f"!!document.querySelector('{AF}.active .vq-run')"
                       f" && document.querySelectorAll('{AF} .vq-add').length > 0"
                       f" && !document.querySelector('{AF} .vq-add').disabled", 20)
    r.check('the Advanced Find tab shows its search', ready)
    if not ready:
        return

    def choose(names: list[str]) -> list[str]:
        return js(c, """(() => { const want = %s; const boxes = [...document.querySelectorAll('#view-advfind .vq-volumes input')];
            for (const b of boxes) if (b.checked !== want.includes(b.value)) b.click();
            return boxes.filter((b) => b.checked).map((b) => b.value); })()""" % json.dumps(names))

    chosen = choose([ctx.source])
    js(c, f"document.querySelector('{AF} .vq-clear').click()")
    quick = js(c, """(() => { const q = document.getElementById('view-advfind');
        const box = q.querySelector('.af-complete');
        return { box: !!box, checked: box?.checked, line: box?.closest('.af-line')?.textContent || '',
          tip: box?.closest('label')?.dataset.help || '' }; })()""")
    r.check('the tick sits beside Cells only, off after Clear, its hover saying what it lists',
            chosen == [ctx.source] and quick['box'] and quick['checked'] is False and 'Cells only' in quick['line']
            and 'likely to be whole' in quick['tip'], quick)
    js(c, f"document.querySelector('{AF} .af-complete').scrollIntoView({{ block: 'center' }})")
    c.settle(2)
    at = c.center(f'{AF} .af-complete')
    if at:
        c.click(at[0], at[1])
    ticked = js(c, """(() => { const q = document.getElementById('view-advfind');
        const note = q.querySelector('.af-complete-note');
        return { checked: q.querySelector('.af-complete').checked, tip: q.querySelector('.af-complete-label').dataset.help, shown: !note.hidden,
          filled: q.querySelector('.vq-filled').textContent }; })()""")
    r.check('a real click ticks it, and its hover says how a Viking volume ranks its cells, with nothing under it',
            ticked['checked'] and not ticked['shown'] and 'Viking: ' in ticked['tip']
            and 'completeness score of at least 80' in ticked['tip'] and 'webKnossos: ' not in ticked['tip'], ticked)

    def run(seconds: float = 300) -> dict:
        js(c, f"document.querySelector('{AF} .vq-run').click()")
        done = c.wait_for(f"!document.querySelector('{AF} .vq-run').disabled"
                          f" && document.querySelector('{AF} .vq-status').textContent === ''"
                          f" && document.querySelector('{AF} .vq-found').textContent !== ''", seconds)
        out = js(c, r"""(() => { const q = document.getElementById('view-advfind');
            const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
            const rows = [...q.querySelectorAll('.vq-cells tbody tr')];
            const col = (k) => rows.map((tr) => tr.children[heads.indexOf(k)]?.textContent ?? null);
            const surveys = [...q.querySelectorAll('.af-surveys .af-survey')].map((p) => ({ source: p.dataset.source,
              text: p.querySelector('.af-survey-text')?.textContent || '', button: p.querySelector('button')?.textContent || '' }));
            return { found: q.querySelector('.vq-found').textContent, status: q.querySelector('.vq-status').textContent,
              rows: rows.length, heads, ids: rows.map((tr) => tr.dataset.id), sources: rows.map((tr) => tr.dataset.source),
              likely: col('Likely_pct'), ranked: col('RankedBy'), soma: col('HasSoma'), loads: q.querySelectorAll('.vq-cells .vq-load').length,
              surveys, surveysShown: !q.querySelector('.af-surveys').hidden }; })()""")
        out['done'] = done
        return out

    viking = run()
    likely = [float(x.replace(',', '')) for x in viking['likely'] if x and x.strip()]
    r.check(f'{ctx.source}: only likely-whole cells with a soma, most likely first, ranked by Viking annotations, '
            'each with +, the columns shown', viking['done'] and viking['rows'] > 0 and len(likely) == viking['rows']
            and min(likely) >= 80 and likely == sorted(likely, reverse=True)
            and set(viking['ranked']) == {'Viking annotations'} and set(viking['soma']) == {'yes'}
            and viking['loads'] == viking['rows'] and [h for h in viking['heads'] if h][:3] == ['Volume', 'ID', 'Likely_pct']
            and {'Likely_pct', 'RankedBy', 'HasSoma', 'Width_um', 'Depth_um'} <= set(viking['heads'])
            and not viking['surveysShown'],
            {k: viking[k] for k in ('found', 'status', 'rows', 'heads')} | {'likely': viking['likely'][:5],
                                                                             'ids': viking['ids'][:10]})

    # The lab's marks and Confidence (2.213.0): mark the first row Complete with a real click, then clear it.
    def mark_state() -> dict:
        return js(c, r"""(() => { const q = document.getElementById('view-advfind');
            const heads = [...q.querySelectorAll('.vq-cells thead th')].map((h) => h.dataset.key || '');
            const tr = q.querySelector('.vq-cells tbody tr');
            const cell = (k) => tr?.children[heads.indexOf(k)]?.textContent ?? null;
            const ok = tr?.querySelector('.af-mark-complete');
            return { id: tr?.dataset.id, source: tr?.dataset.source, mark: cell('Mark'), confidence: cell('Confidence_pct'),
              pressed: ok?.getAttribute('aria-pressed'), status: q.querySelector('.vq-status').textContent,
              calibration: q.querySelector('.af-calibration').textContent, shown: !q.querySelector('.af-calibration').hidden,
              heads }; })()""")

    def click_mark() -> None:
        sel = f'{AF} .vq-cells tbody tr:first-child .af-mark-complete'
        js(c, f"document.querySelector('{sel}').scrollIntoView({{ block: 'center' }})")
        c.settle(2)
        at = c.center(sel)
        if at:
            c.click(at[0], at[1])

    before = mark_state()
    r.check('each row has ✓ and ✗, and the Confidence and Mark columns are shown with a line on what Confidence is worth',
            viking['rows'] > 0 and {'Confidence_pct', 'Mark'} <= set(before['heads']) and before['pressed'] in ('true', 'false')
            and before['shown'] and ('Confidence' in before['calibration'] or 'Calibrated on' in before['calibration'])
            and (before['confidence'] == 'Uncalibrated' or (before['confidence'] or '').strip() != ''),
            {k: before[k] for k in ('id', 'mark', 'confidence', 'pressed', 'calibration')})
    was = before['mark']
    if before['pressed'] == 'true':   # marked Complete before this check: clear it first, and put it back at the end
        click_mark()
        c.wait_for(f"document.querySelector('{AF} .vq-status').textContent.includes('Confidence refit')", 30)
    click_mark()
    marked = c.wait_for(f"document.querySelector('{AF} .vq-status').textContent.includes('Confidence refit')"
                        f" || document.querySelector('{AF} .vq-status').textContent.includes('not marked')", 30)
    after = mark_state()
    r.check(f'a real click on ✓ marks c{before["id"]} Complete for everyone, and Confidence is refit',
            marked and after['id'] == before['id'] and after['mark'] == 'Complete' and after['pressed'] == 'true'
            and 'Confidence refit' in after['status'] and 'complete' in after['calibration'],
            {k: after[k] for k in ('id', 'mark', 'pressed', 'status', 'calibration')})
    server = js(c, f"fetch('/api/cell-marks/{after['source']}?ids={after['id']}').then((r) => r.json())"
                   ".then((b) => b.marks.map((m) => [m.id, m.mark]))", wait=True)
    r.check('the server keeps the mark under the volume', server == [[int(after['id']), 'complete']], server)
    if was != 'Complete':
        js(c, f"document.querySelector('{AF} .vq-status').textContent = ''")
        click_mark()
        c.wait_for(f"document.querySelector('{AF} .vq-status').textContent.includes('Confidence refit')", 30)
        cleared = mark_state()
        left = js(c, f"fetch('/api/cell-marks/{after['source']}?ids={after['id']}').then((r) => r.json())"
                     ".then((b) => b.marks.length)", wait=True)
        r.check('a second click clears it, here and on the server', cleared['mark'] == '' and cleared['pressed'] == 'false'
                and left == 0, {k: cleared[k] for k in ('mark', 'pressed', 'status')} | {'left': left})

    near = js(c, """(() => { const q = document.getElementById('view-advfind');
        q.querySelector('.af-near').open = true;
        const id = q.querySelector('.af-near-id'); id.value = 'c%d'; id.dispatchEvent(new Event('input'));
        const out = { disabled: q.querySelector('.af-complete').disabled, note: q.querySelector('.af-complete-note').textContent };
        id.value = ''; id.dispatchEvent(new Event('input'));
        out.after = q.querySelector('.af-complete').disabled;
        return out; })()""" % ctx.cell)
    r.check('greyed out while Near a cell is set, and open again once it is cleared',
            near['disabled'] and 'clear Near a cell' in near['note'] and near['after'] is False, near)

    wk = js(c, f"({STATE}.volumes || []).find((v) => v.kind === 'webknossos')?.name || null")
    if not wk:
        r.check('no webKnossos volume on this server (SBFSEM_SOURCES_FILE): the survey is not checked', True)
        return
    choose([wk])
    note = js(c, "document.querySelector('#view-advfind .af-complete-label').dataset.help")
    r.check(f'{wk} chosen alone: the hover says how its segments are ranked, by the cell survey',
            'webKnossos: ' in note and 'cell survey' in note and 'Viking:' not in note, note)
    seg = run()
    line = next((s for s in seg['surveys'] if s['source'] == wk), None)
    r.check(f'{wk}: a line under the results says what its cell survey is, with a button to make it',
            seg['done'] and seg['surveysShown'] and line is not None
            and line['button'] in ('Make the cell survey', 'Make it again'), seg['surveys'])
    if line and line['button'] == 'Make the cell survey' and ctx.make_survey:
        js(c, f"document.querySelector('{AF} .af-survey-run').scrollIntoView({{ block: 'center' }})")
        c.settle(2)
        at = c.center(f'{AF} .af-survey-run')
        if at:
            c.click(at[0], at[1])
        made = c.wait_for(f"!!document.querySelector('{AF} .af-survey-run')"
                          f" && document.querySelector('{AF} .af-survey-run').textContent === 'Make it again'"
                          f" && document.querySelector('{AF} .vq-status').textContent === ''", 900)
        seg = run()
        line = next((s for s in seg['surveys'] if s['source'] == wk), None)
        r.check('a real click on Make the cell survey makes it on the server and searches again', made, seg['surveys'])
    if line and line['button'] == 'Make it again':
        likely = [float(x.replace(',', '')) for x in seg['likely'] if x and x.strip()]
        r.check(f'{wk}: its segments ranked by the survey, most likely first, each with a soma and +',
                seg['rows'] > 0 and set(seg['sources']) == {wk} and set(seg['ranked']) == {'webKnossos cell survey'}
                and len(likely) == seg['rows'] and min(likely) >= 80 and likely == sorted(likely, reverse=True)
                and set(seg['soma']) == {'yes'} and {'CellVolume_um3', 'Cut_pct'} <= set(seg['heads'])
                and 'cell survey of' in line['text'],
                {k: seg[k] for k in ('found', 'rows')} | {'ids': seg['ids'][:12], 'likely': seg['likely'][:12],
                                                          'line': line['text']})
    else:
        r.check(f'{wk} has no cell survey yet (--make-survey makes one): no segment ranked',
                seg['rows'] == 0 or set(seg['ranked']) <= {''}, {k: seg[k] for k in ('found', 'rows')})


# -- dialoghelp --------------------------------------------------------------------------

#: Every place that would show the browser's tooltip beside the hover help: a `title` on the control
#: with the help, on something it sits in, or on something in it.
TWO_TOOLTIPS = """[...document.querySelectorAll('[data-help]')].flatMap((e) => {
    const name = (n) => n.id || n.className || n.tagName;
    const outer = e.closest('[title]:not([title=""])');
    const inner = [...e.querySelectorAll('[title]:not([title=""])')]
        .filter((i) => i.tagName !== 'OPTION' && i.closest('[data-help]') === e);
    return [...(outer ? [outer] : []), ...inner].map((t) => `${name(e)}: ${name(t)}: ${t.title}`); })"""

#: The help shown: its words, whether it is inside the window, and how many of 9 points over it are
#: its own (asked with the pointer let onto it, which it normally passes through).
HELP_SHOWN = """(() => { const h = document.querySelector('.help-pop'); if (!h) return null;
    const b = h.getBoundingClientRect(); const was = h.style.pointerEvents; h.style.pointerEvents = 'auto';
    let on = 0;
    for (const u of [0.05, 0.5, 0.95]) for (const v of [0.05, 0.5, 0.95])
        if (h.contains(document.elementFromPoint(b.left + u * b.width, b.top + v * b.height))) on += 1;
    h.style.pointerEvents = was;
    return { text: h.textContent, on, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 0.5
        && b.bottom <= innerHeight + 0.5 }; })()"""


def _dialog_help(c: Chrome, r: Report, what: str, dialog: str) -> None:
    """The first, middle and last explained control of an open dialog, each hovered with the mouse, at an
    ordinary size and in small windows: the help is on top of the dialog, and goes when the pointer leaves."""
    helped = f"[...{dialog}.querySelectorAll('[data-help]')].filter((e) => e.getClientRects().length)"
    for width, height in ((1440, 900), (1190, 620), (480, 620)):
        c.emulate('mac', width, height)
        c.settle(3)
        n = js(c, f'{helped}.length')
        bad = []
        for k in sorted({0, n // 2, n - 1}):
            one = f'{helped}[{k}]'
            _xy(c, one)
            steady(c, one, interval=0.15)
            x, y = _xy(c, one, scroll=False)
            c.move(x - 1, y)
            c.move(x, y)
            c.wait_for("!!document.querySelector('.help-pop')", 4)
            seen = js(c, HELP_SHOWN)
            if not seen or seen['text'] != js(c, f'{one}.dataset.help') or seen['on'] != 9 or not seen['inside']:
                bad.append([k, seen])
            c.move(1, 1)
            if not c.wait_for("!document.querySelector('.help-pop')", 1):
                bad.append([k, 'still shown after the pointer left'])
        r.check(f"{what} at {width} x {height}: a hovered control's help is on top of the dialog, whole, and goes "
                'when the pointer leaves', n > 0 and not bad, bad or n)
    c.emulate('mac', 1440, 900)
    c.settle(3)


def dialoghelp(c: Chrome, r: Report, ctx):
    r.start("dialoghelp: the hover help over an open dialog, and one tooltip a control")
    boot(c, ctx.url)
    _dismiss_offer(c)
    r.check('with no cell loaded no control has the browser\'s tooltip beside its hover help',
            js(c, TWO_TOOLTIPS) == [], js(c, TWO_TOOLTIPS))
    none = js(c, "document.getElementById('apply-all').dataset.help")
    load(c, ctx.cell, mesh=False)
    load(c, ctx.second, mesh=False)
    said = js(c, "document.getElementById('apply-all').dataset.help")
    r.check("Apply's hover help says what it is and what it would build now",
            none.endswith('No cell is loaded.') and said.startswith('Build every loaded cell')
            and said.endswith('Now: these 2 cells.') and said.count('Now:') == 1, [none, said])
    js(c, "document.querySelector('[data-view=stats]').click()")
    heads = c.wait_for("document.querySelectorAll('#view-stats th[data-key][data-help]').length > 5", 120)
    r.check('the Loaded cells headings are explained once', heads and js(c, TWO_TOOLTIPS) == [], js(c, TWO_TOOLTIPS))
    _compare_tab(c, 4)
    _click_js(c, "document.getElementById('compare-build')")
    c.wait_for(f'{COMPARE}.panes.every((p) => p.state === "ready")', 240)
    c.settle(3)
    adds = js(c, f"{COMPARE}.panes.filter((p) => p.addButton).map((p) => [p.addButton.disabled, p.addButton.dataset.help])")
    r.check('Render compare\'s + says in its help why a Difference pane takes no layer, with no tooltip beside it',
            any(off for off, _ in adds) and all(('This is a Difference pane.' in t) == off for off, t in adds)
            and js(c, TWO_TOOLTIPS) == [], [adds, js(c, TWO_TOOLTIPS)])
    _click_js(c, "document.getElementById('compare-registrations')")
    c.settle(3)
    _dialog_help(c, r, 'Registrations…', REG_DIALOG)
    js(c, f'{REG_DIALOG}.close()')
    _click_js(c, "document.getElementById('compare-report')")
    c.settle(3)
    _dialog_help(c, r, 'Report…', REPORT)
    # Esc closes the dialog with a help showing: nothing is left, and the page's own help still shows.
    one = f"[...{REPORT}.querySelectorAll('[data-help]')].find((e) => e.getClientRects().length)"
    c.move(*_xy(c, one))
    c.wait_for("!!document.querySelector('.help-pop')", 4)
    c.key('Escape')
    c.settle(3)
    left = js(c, f"[{REPORT}.open, !!document.querySelector('.help-pop')]")
    c.move(*_xy(c, "document.getElementById('compare-report')"))
    again = c.wait_for("document.querySelector('.help-pop')?.parentElement === document.body", 4)
    r.check('Esc takes the dialog and its help together, and the page shows its own again',
            left == [False, False] and bool(again), [left, again])


def _hover_says(c: Chrome, r: Report, what: str, node: str, words: str):
    """A real hover over `node` (a JavaScript expression) shows its help with `words`, and moving off puts it away."""
    if not js(c, f"(() => {{ const n = {node}; n?.scrollIntoView({{ block: 'center' }}); return !!n; }})()"):
        r.check(f'{what}: there to hover', False)
        return
    c.calm()
    c.move(*_xy(c, node))
    shown = c.wait_for(f"(document.querySelector('.help-pop')?.textContent || '').includes({json.dumps(words)})", 6)
    said = js(c, "document.querySelector('.help-pop')?.textContent || ''")
    title = js(c, f"!!{node}.closest('[title]')")
    c.move(2, 2)
    gone = c.wait_for("!document.querySelector('.help-pop')", 2)
    r.check(f'{what}: a hover explains it, with no browser tooltip beside it, and moving off puts it away',
            bool(shown) and bool(gone) and not title, [said[:160], title, gone])


def hovernotes(c: Chrome, r: Report, ctx):
    r.start('hovernotes: the notes that stood on the page, on what they explain (Analyses, Advanced Find, cell panel, Settings)')
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell, mesh=False)
    load(c, ctx.second, mesh=False)

    js(c, "document.querySelector('[data-view=stats]').click()")
    c.wait_for("document.querySelectorAll('#analyses-index button').length > 0", 60)
    card = "document.querySelector('#analysis-cards [data-card=\"%s\"]')"
    for name in ('an-mosaic', 'an-completeness'):
        at = card % name
        js(c, f"if (!{at}.classList.contains('open')) {at}.querySelector('.card-fold').click()")
    c.wait_for(f"!!{card % 'an-completeness'}.querySelector('th.explained')", 120)
    c.wait_for(f"!!{card % 'an-mosaic'}.querySelector('.card-fold .explained')", 120)
    _hover_says(c, r, 'the Mosaic card\'s title', f"{card % 'an-mosaic'}.querySelector('.card-fold .explained')",
                'How one type of cell tiles the retina')
    _hover_says(c, r, 'Completeness, Tips', f"{card % 'an-completeness'}.querySelector('th.explained')",
                'A tip is an annotation linked to one other or none')
    _hover_says(c, r, 'the Loaded cells group\'s heading',
                "document.querySelector('.cards-group[data-group=loaded] .explained')", 'About all 2 loaded cells')
    stands = js(c, "[...document.querySelectorAll('.cards-group p')].map((p) => p.textContent)")
    r.check('nothing stands under the group headings when there is nothing to do', stands == [], stands)

    js(c, "document.querySelector('[data-view=advfind]').click()")
    c.wait_for("!!document.querySelector('#view-advfind .af-near > summary')?.dataset.help"
               " && document.querySelector('#view-advfind .af-complete-label').dataset.help.includes('\\n')", 30)
    _hover_says(c, r, 'Near a cell', "document.querySelector('#view-advfind .af-near > summary .af-title')", 'every meaning must hold')
    _hover_says(c, r, 'Mostly complete cells', "document.querySelector('#view-advfind .af-complete-label')", 'likely to be whole')

    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("document.querySelectorAll('.settings-browser tbody tr').length > 0", 30)
    js(c, """(() => { for (const n of ['volumes', 'speeds', 'correction-log', 'browser']) {
        const d = document.querySelector(`[data-drawer="settings-${n}"]`);
        if (!d.classList.contains('open')) d.querySelector('.drawer-head').click(); } })()""")
    c.settle(3)
    drawer = "document.querySelector('[data-drawer=\"settings-%s\"]')"
    for name, words in (('volumes', 'where it comes from'), ('speeds', 'What Fast, Recommended and Best build'),
                        ('correction-log', 'one flaw of that fit')):
        _hover_says(c, r, f'Settings, {name}', f"{drawer % name}.querySelector('.drawer-title')", words)
    _hover_says(c, r, 'Wider by at least', f"{drawer % 'correction-log'}.querySelector('label.explained')", 'a pull is listed only when')
    _hover_says(c, r, 'a saved item', f"{drawer % 'browser'}.querySelector('td .explained')", '')
    lines = js(c, f"{drawer % 'correction-log'}.querySelector('p.settings-text').textContent")
    r.check('the Correction log still says on the page that the fit is not the correction cells get now',
            'stopped running its curve fit' in lines and 'does not use it' in lines, lines)

    js(c, "document.querySelector('[data-view=render]').click()")
    js(c, f"document.querySelector('.neuron-item[data-key={json.dumps(key)}] .chev, .neuron-item .chev').click()")
    c.settle(4)
    run = "[...document.querySelectorAll('.cell-panel button')].find((b) => b.textContent === 'Check the skeleton')"
    if not js(c, f'!!{run}'):
        js(c, "[...document.querySelectorAll('.cell-panel button, .cell-panel summary')]"
              ".find((b) => b.textContent.includes('Skeleton check'))?.click()")
        c.settle(3)
    _hover_says(c, r, 'Check the skeleton', run, 'Terminal marks that hide a break')


def advfindnarrow(c: Chrome, r: Report, ctx):
    r.start('advfindnarrow: Advanced Find in a narrow window, the results under the search and not over it')
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, "document.querySelector('[data-view=advfind]').click()")
    c.wait_for("document.querySelectorAll('#view-advfind .vq-volumes input').length > 0", 30)
    for width, height in ((760, 620), (480, 620), (760, 1100), (1190, 620)):
        c.emulate('mac', width=width, height=height)
        for opened in (False, True):
            js(c, f"document.querySelectorAll('#view-advfind .af-form details').forEach((d) => {{ d.open = {json.dumps(opened)}; }})")
            c.settle(4)
            at = js(c, """(() => { const q = document.querySelector('#view-advfind'); const root = q.querySelector('.vq.af');
                const box = (s) => q.querySelector(s).getBoundingClientRect(); root.scrollTop = 0;
                const form = box('.af-form'), results = box('.af-results');
                const last = Math.max(...[...q.querySelector('.af-form').children].map((n) => n.getBoundingClientRect().bottom));
                root.scrollTop = 1e6;
                const end = box('.af-formula').bottom <= root.getBoundingClientRect().bottom + 1; root.scrollTop = 0;
                return { beside: results.left >= form.right - 1, last, top: results.top, end }; })()""")
            r.check(f'{width} x {height}, the groups {"open" if opened else "folded"}: the results are '
                    'beside the search or wholly under it, and can be scrolled to their end',
                    at['end'] and (at['beside'] if width == 1190 else at['top'] >= at['last'] - 1), at)
    c.emulate('mac', width=1440, height=900)


def hoverunexplained(c: Chrome, r: Report, ctx):
    r.start('hoverunexplained: what had no explanation has one on hover (tables, figures, chart axes, controls, tabs, dialogs)')
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, 476, source='RC1', mesh=False)     # it has reciprocal synapses
    js(c, "document.querySelector('[data-view=stats]').click()")
    c.wait_for("document.querySelectorAll('#analyses-index button').length > 0", 60)
    card = "document.querySelector('#analysis-cards [data-card=\"%s\"]')"
    names = ('an-branches', 'an-reciprocal', 'an-diameter', 'an-composition')
    for name in names:
        js(c, f"(() => {{ const d = {card % name}; if (!d.classList.contains('open')) d.querySelector('.card-fold').click(); }})()")
    # The cards fill one after another, five of them from Viking as it is now (4 to 5 s each on a good day).
    late = [name for name, what in (('an-diameter', 'text.explained'), ('an-branches', '.explained-figure'),
                                    ('an-reciprocal', 'th'))
            if not c.wait_for(f"!!{card % name}?.querySelector('{what}')", 180)]
    r.check('the Diameter, Branches and Reciprocal synapses cards are filled', not late, late)
    bare = js(c, """(() => { const out = [];
        for (const name of %s) for (const th of document.querySelectorAll(`#analysis-cards [data-card="${name}"] th`))
          if (th.textContent && !th.dataset.help && !th.title && !th.closest('.composition-sides')) out.push(name + ': ' + th.textContent);
        return out; })()""" % json.dumps(names[:2]))
    r.check('no heading of the Branches or Reciprocal synapses tables is without help', bare == [], bare)
    th = "[...%s.querySelectorAll('th')].find((t) => t.textContent === %s)"
    js(c, f"for (const d of {card % 'an-branches'}.querySelectorAll('details')) d.open = true")
    _hover_says(c, r, 'Branches, Strahler', th % (card % 'an-branches', "'Strahler'"), 'counted in from the tips')
    _hover_says(c, r, 'Branches, the Sholl curve', f"{card % 'an-branches'}.querySelector('.explained-figure')", 'drawn around the soma')
    _hover_says(c, r, 'Reciprocal synapses, Apart', th % (card % 'an-reciprocal', "'Apart (µm)'"), 'nearest pair')
    _hover_says(c, r, 'Dendrite diameter, the value axis', f"{card % 'an-diameter'}.querySelector('text.explained')", '80 %')

    js(c, "document.querySelector('[data-view=table]').click()")
    c.wait_for("document.querySelectorAll('#node-table tbody tr').length > 0", 60)
    bare = js(c, "[...document.querySelectorAll('#node-table th')].filter((t) => !t.dataset.help).map((t) => t.textContent)")
    r.check('every heading of the Annotations table has help', bare == [], bare)
    _hover_says(c, r, 'Annotations, unique', "[...document.querySelectorAll('#node-table th')].find((t) => t.textContent === 'unique')",
                'stands for a synapse')
    bare = js(c, "[...document.querySelectorAll('.tabs .tab')].filter((t) => !t.dataset.help && !t.title).map((t) => t.dataset.view)")
    r.check('every tab has help', bare == [], bare)
    _hover_says(c, r, 'the Stratification tab', "document.querySelector('.tab[data-view=strata]')", 'inner plexiform layer')
    js(c, "document.querySelector('[data-view=strata]').click()")
    _hover_says(c, r, 'Omit outliers', "document.getElementById('strata-outliers').closest('label')", '20 %')
    js(c, "document.querySelector('[data-view=connectivity]').click()")
    c.settle(3)
    _hover_says(c, r, 'Connectivity, Metric', "document.getElementById('cx-metric').closest('label')", 'Path strength')
    js(c, "document.querySelector('[data-view=network]').click()")
    c.settle(3)
    _hover_says(c, r, 'Network, Layout', "document.getElementById('net-layout').closest('label')", 'Concentric')
    js(c, "document.querySelector('[data-view=render]').click()")
    c.settle(3)
    _hover_says(c, r, 'Orthographic', "document.getElementById('ortho').closest('label')", 'without perspective')

    js(c, "document.querySelector('[data-view=advfind]').click()")
    c.wait_for("!!document.querySelector('#view-advfind [data-choice=Region] .vq-name')", 30)
    js(c, "for (const d of document.querySelectorAll('#view-advfind .af-form details')) d.open = true")
    _hover_says(c, r, 'Advanced Find, Region', "document.querySelector('#view-advfind [data-choice=Region] .vq-name')", 'first third')

    js(c, "document.querySelector('[data-view=settings]').click()")
    at = "document.querySelector('[data-drawer=\"settings-server\"]')"
    js(c, f"(() => {{ const d = {at}; if (!d.classList.contains('open')) d.querySelector('.drawer-head').click(); }})()")
    c.wait_for(f"!!{at}.querySelector('th.explained')", 30)
    _hover_says(c, r, 'This server, Version', f"{at}.querySelector('th.explained')", 'needs a reload')

    js(c, "document.getElementById('strata-pdf-dialog').showModal()")
    _hover_says(c, r, 'the PDF dialog\'s title', "document.querySelector('#strata-pdf-dialog h2 .explained')", 'first page is the chart')
    js(c, "document.getElementById('strata-pdf-dialog').close()")

    # The annotators window, from an answer of its own: nothing is asked of Viking.
    js(c, """(async () => { const m = await import('/static/js/annotators.js');
        const who = { username: 'someone', annotations: 10, fraction: 1, as_placed: 8, revisions: 2, structures: 1 };
        m.showAnnotators({ id: 1, source: 'RC1' }, { volumeName: (s) => s,
          place: (n) => { document.body.append(n); n.style.left = '300px'; n.style.top = '200px'; },
          api: { annotators: async () => ({ annotators: [who], annotations: 10, on_children: 1, n_children: 1, owner: '',
            tolerance_s: 3600, revisions: 2, restamped: 0, bulk_edits: 0 }) } }); })()""")
    c.wait_for("document.querySelectorAll('.annot-table th').length > 0", 20)
    _hover_says(c, r, 'Annotators, Edits', "[...document.querySelectorAll('.annot-table th')].find((t) => t.textContent === 'Edits')",
                'Viking records only that last writer')
    over = js(c, """(() => { const z = (s) => Number([...document.styleSheets].flatMap((x) => [...x.cssRules])
        .find((x) => x.selectorText === s)?.style.zIndex); return [z('.help-pop'), z('.annot-pop')]; })()""")
    r.check('the help shows over the annotators window', over[0] > over[1], over)
    notes = js(c, "[...document.querySelectorAll('.annot-pop p')].map((p) => p.textContent)")
    r.check('the window keeps one line, its totals', len(notes) == 1 and notes[0].startswith('10 annotations'), notes)


#: What still shows the browser's own tooltip under `root`, by design or not: [where, its words].
NATIVE_TITLES = """((root) => [...root.querySelectorAll('[title]:not([title=""])')].filter((e) => e.tagName !== 'OPTION')
    .map((e) => [e.tagName + '.' + e.className, e.title.slice(0, 60)]))(%s)"""
#: The controls under `root` a screen reader would find without a name (their `title` was it).
NAMELESS = """((root) => [...root.querySelectorAll('button, a, [role=button]')].filter((e) => !e.getAttribute('aria-label')
    && e.textContent.trim() && !/[\\p{L}\\p{N}]/u.test(e.textContent) && !e.title).map((e) => e.className + ': ' + e.textContent))(%s)"""


def nativetitles(c: Chrome, r: Report, ctx):
    r.start("nativetitles: explanations are the app's hover help, not the browser's tooltip (audit group G), a tab at a time")
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, 476, source='RC1', mesh=False)
    load(c, 514, source='RC1', mesh=False)
    js(c, "document.querySelector('[data-view=stats]').click()")
    c.wait_for("document.querySelectorAll('#analyses-index button').length > 0", 60)
    cards = "document.getElementById('analysis-cards')"
    js(c, f"for (const d of {cards}.querySelectorAll('[data-card]:not(.open)')) d.querySelector('.card-fold').click()")
    full = c.wait_for(f"!{cards}.querySelector('.card.queued')", 180)
    r.check('every Analyses card is filled', full, js(c, f"[...{cards}.querySelectorAll('.queued')].map((d) => d.dataset.card)"))
    js(c, f"for (const d of {cards}.querySelectorAll('details')) d.open = true")
    tab = "document.getElementById('view-stats')"
    left = [t for t in js(c, NATIVE_TITLES % tab) if not t[0].startswith('TD') and not t[1].endswith(' %)')]
    r.check('Analyses: only the values of cells and bars keep the browser\'s tooltip', left == [], left[:8])
    r.check('Analyses: every button still has a name for a screen reader', (got := js(c, NAMELESS % tab)) == [], got[:8])
    r.check('Analyses: no help has a browser tooltip beside it', (got := js(c, TWO_TOOLTIPS)) == [], got[:8])
    card = "document.querySelector('#analysis-cards [data-card=\"%s\"]')"
    _hover_says(c, r, 'Branches, Axon starts at', f"{card % 'an-branches'}.querySelector('label[data-help*=axon]')", 'past the soma')
    _hover_says(c, r, 'Loaded cells, Rows', f"{card % 'an-loaded'}.querySelector('[data-help^=\"A row per loaded cell\"]')", 'a row per group')
    _hover_says(c, r, 'a control that is greyed out', f"(() => {{ const b = {card % 'an-distance'}.querySelector('button:disabled[data-help]'); return b; }})()",
                'Forget the colors')

    # Piece 2: Network, Connectivity (a matrix and its paths on the page), Stratification, Render compare.
    def native(view: str, name: str, values: str):
        """Nothing in `view` but what `values` (CSS) names has a browser tooltip, no button lost its name, and no two show at once."""
        root = f"document.getElementById('view-{view}')"
        kept = js(c, f"[...{root}.querySelectorAll('[title]:not([title=\"\"])')].filter((e) => !e.matches({json.dumps('option, ' + values)}))"
                     ".map((e) => [e.tagName + '.' + e.className, e.title.slice(0, 60)])")
        r.check(f"{name}: only values and dropdown entries keep the browser's tooltip", kept == [], kept[:8])
        lost = js(c, NAMELESS % root)
        r.check(f'{name}: every button still has a name for a screen reader', lost == [], lost[:8])
        two = js(c, TWO_TOOLTIPS)
        r.check(f'{name}: no help has a browser tooltip beside it', two == [], two[:8])

    js(c, "document.querySelector('.tab[data-view=network]').click()")
    js(c, "(() => { const s = document.getElementById('net-source'); s.value = 'RC1'; s.dispatchEvent(new Event('change')); })()")
    r.check('the network is drawn', c.wait_for("document.querySelectorAll('#net-legend .net-type').length > 1", 120))
    native('network', 'Network', '.drawer-summary')
    unfold = "(() => { const d = document.querySelector('[data-drawer=%s]'); if (!d.classList.contains('open')) d.querySelector('.drawer-head').click(); })()"
    js(c, unfold % 'net-legend')        # folded at this size, and the query folds once it has run
    _hover_says(c, r, 'Network, a link type', "document.querySelector('#net-legend .net-type')", 'directed')
    js(c, "document.querySelector('.tab[data-view=connectivity]').click()")
    c.settle(2)
    js(c, """(() => { const set = (id, v) => { const s = document.getElementById(id); s.value = v;
        s.dispatchEvent(new Event('change', { bubbles: true })); };
        set('cx-source', 'RC1'); set('cx-hops', '1'); set('cx-anchor-mode', 'loaded');
        document.getElementById('cx-run').click(); })()""")
    r.check('the query is answered', c.wait_for("!!document.querySelector('#cx-matrix td.cx-cell[title]')", 120))
    js(c, "document.querySelector('#cx-matrix td.cx-cell[title]').click()")
    r.check('a matrix cell still pins: its paths are listed and Clear selection shows',
            c.wait_for("!document.getElementById('cx-clear').hidden && !!document.querySelector('.cx-pathlist tbody tr')", 20))
    native('connectivity', 'Connectivity', '.drawer-summary, td, td *, .cx-legend-swatch')
    js(c, unfold % 'cx-query')
    _hover_says(c, r, 'Connectivity, Direction', "document.getElementById('cx-direction').closest('label')", 'upstream follows them in')
    js(c, "document.querySelector('.tab[data-view=strata]').click()")
    c.settle(3)
    native('strata', 'Stratification', '.drawer-summary, td')
    js(c, "document.querySelector('.tab[data-view=compare]').click()")
    c.settle(5)
    native('compare', 'Render compare', '.drawer-summary, .vc-btn')


def nativetitlesview(c: Chrome, r: Report, ctx):
    r.start("nativetitlesview: the same for the cell list, Load and Find, the 3D render, its menus and the move panel (audit group G)")
    boot(c, ctx.url)
    _dismiss_offer(c)
    key = load(c, ctx.cell, source=ctx.source)
    # Names of what shows only a sign, whole texts a line cuts off, and rows of names: the browser's tooltip stays.
    kept = ('option, .drawer-summary, .vc-btn, .rail-chip, .rail-chip *, .ctx-cand, .files-name, #status, #restore-text, #compare-summary, #compare-status, '
            '.vis, .unload, #load-more, .search-clear, #shift-prev, #shift-next, #cells-hide, #cells-show, #cells-pin, .icon-btn, .load-toggle, .type-row input, .mv-sec, td, td *, .skel-step button')

    def native(name: str, root: str):
        """Nothing shown in `root` but what `kept` names has a browser tooltip, no button lost its name, and no two show at once."""
        r.check(f'{name}: there to look at', js(c, f"!!{root}"))
        left = js(c, f"[...({root}?.querySelectorAll('[title]:not([title=\"\"])') ?? [])].filter((e) => !e.matches({json.dumps(kept)}))"
                     ".map((e) => [e.tagName + '#' + e.id + '.' + e.className, e.title.slice(0, 60)])")
        r.check(f"{name}: only names of signs and values keep the browser's tooltip", left == [], left[:8])
        lost = js(c, NAMELESS % root) if js(c, f"!!{root}") else []
        r.check(f'{name}: every button still has a name for a screen reader', lost == [], lost[:8])
        two = js(c, TWO_TOOLTIPS)
        r.check(f'{name}: no help has a browser tooltip beside it', two == [], two[:8])

    js(c, """(() => { const li = [...document.querySelectorAll('.neuron-item')].find((x) => x.dataset.key === %s);
        if (!li.classList.contains('expanded')) li.querySelector('.neuron-head').click(); })()""" % json.dumps(key))
    c.settle(2)
    js(c, "for (const d of document.querySelectorAll('.cell-panel details')) d.open = true")
    c.settle(3)
    side = "document.querySelector('#neuron-list').closest('aside, .sidebar')"
    native('Cell list with an open cell', side)
    _hover_says(c, r, 'Cell list, the sel box', f"{side}.querySelector('.neuron-item .sel')", 'act on it')
    _hover_says(c, r, 'Cell list, Select all', "document.getElementById('select-all')", 'many-cell actions')

    # Find, with its rows, and the list of every label.
    js(c, "(() => { const d = document.querySelector('#search-form'); if (!d.getClientRects().length) document.querySelector('.load-toggle, [aria-label=\"Find and files\"]').click(); })()")
    js(c, "(() => { document.getElementById('search-label').value = 'a'; document.getElementById('search-form').requestSubmit(); })()")
    r.check('Find has rows', c.wait_for("document.querySelectorAll('#search-results-body tr').length > 0", 60))
    native('Find', side)
    _hover_says(c, r, 'Find, a row', "document.querySelector('#search-results-body tr td:nth-child(3)')", 'Click to load')

    # The 3D render: the readout, the toolbar, the marker table, the menu and the move panel.
    started = js(c, """(async () => { const rec = window.sbfsem.state.neurons.get(%s); const m = window.sbfsem.moves;
        const nodes = m.cachedNodes(rec) ?? []; const n = nodes[Math.floor(nodes.length / 2)]; if (!n) return null;
        window.sbfsem.renderer.select({ kind: 'annotation', key: rec.key, locationId: n.id, point: n.xyz_um, section: n.z_section, zUm: n.xyz_um[2] });
        await m.start(); return n.id; })()""" % json.dumps(key), wait=True)
    c.settle(3)
    r.check('an annotation is chosen and the move panel is open', bool(started) and c.wait_for("!!document.querySelector('.mv-axis')", 20), started)
    native('3D render, moving an annotation', "document.getElementById('view-render')")
    _hover_says(c, r, 'Move panel, its step', "document.querySelector('.mv-step')", 'one step back')
    _hover_says(c, r, 'the readout, Location ID', "document.getElementById('pick-location')", 'Goto Location ID')
    real_right_click(c, f"{side}.querySelector('.neuron-item .neuron-head')")
    r.check('the right-click menu is open', c.wait_for("!!document.querySelector('#ctx-menu .ctx-item')", 10))
    native('the right-click menu', "document.getElementById('ctx-menu')")
    _hover_says(c, r, 'the right-click menu, an item', "document.querySelector('#ctx-menu .ctx-item[data-help]')", ' ')


def nativetitlessettings(c: Chrome, r: Report, ctx):
    r.start('nativetitlessettings: the same for the Settings tab and Volume alignment, their edit modes included (audit group G)')
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, 943, source='NeitzInferiorMonkey', mesh=False)
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("document.querySelectorAll('.settings-browser tbody tr').length > 0", 30)
    js(c, "document.getElementById('settings-open-all').click()")
    r.check('the volumes are listed', c.wait_for("document.querySelectorAll('tr[data-volume]').length > 1", 30))
    r.check('the alignment cells are listed', c.wait_for("document.querySelectorAll('.align-cell').length > 0", 60))
    # Values: the saved items' keys, the rows Activity draws again every few seconds, a cell's whole name and state.
    kept = ('option, .drawer-summary, .vc-btn, .settings-browser td, [data-person], [data-person] *, [data-addr], [data-addr] *, '
            '.settings-job, .settings-activity-line, .settings-activity-line *, .settings-build, .align-cell, #align-cell-ids, .align-legend input[type=range]')

    def native(name: str):
        root = "document.getElementById('view-settings')"
        left = js(c, f"[...{root}.querySelectorAll('[title]:not([title=\"\"])')].filter((e) => !e.matches({json.dumps(kept)}))"
                     ".map((e) => [e.tagName + '#' + e.id + '.' + e.className, e.title.slice(0, 60)])")
        r.check(f"{name}: only values keep the browser's tooltip", left == [], left[:8])
        lost = js(c, NAMELESS % root)
        r.check(f'{name}: every button still has a name for a screen reader', lost == [], lost[:8])
        bare = js(c, f"[...{root}.querySelectorAll('input, select')].filter((e) => !e.getAttribute('aria-label') && !e.labels?.length && !e.placeholder && !e.title)"
                     ".map((e) => e.id + '.' + e.className + ' ' + (e.dataset.help || ''))")
        r.check(f'{name}: every box still has a name', bare == [], bare[:8])
        two = js(c, TWO_TOOLTIPS)
        r.check(f'{name}: no help has a browser tooltip beside it', two == [], two[:8])

    native('Settings')
    _hover_says(c, r, "Volumes, a volume's Flip Z", "[...document.querySelectorAll('tr[data-volume] td')].find((t) => /Flip Z/.test(t.dataset.help || ''))", 'starts this volume with Flip Z')
    _hover_says(c, r, 'Volume alignment, a quarter turn', "document.querySelector('.align-turn')", 'quarter turn about')
    edits = js(c, """(() => { const b = [...document.querySelectorAll('#view-settings button')].filter((x) => /^Change (defaults|speeds)/.test(x.textContent) && !x.hidden);
        b.forEach((x) => x.click()); return b.map((x) => x.textContent); })()""")
    c.settle(3)
    r.check('the defaults can be edited here, so the boxes below are looked at too', len(edits) >= 1, edits)
    native('Settings, being edited')
    js(c, "[...document.querySelectorAll('#view-settings button')].filter((x) => x.textContent === 'Done').forEach((x) => x.click())")


def nativetitlesadvfind(c: Chrome, r: Report, ctx):
    r.start('nativetitlesadvfind: the same for Advanced Find, its answer and a webKnossos volume included (audit group G)')
    boot(c, ctx.url)
    _dismiss_offer(c)
    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    ready = c.wait_for("!!document.querySelector('#view-advfind .vq-run') && document.querySelectorAll('#view-advfind .vq-add').length > 0"
                       " && !document.querySelector('#view-advfind .vq-add').disabled", 30)
    r.check('Advanced Find shows its search', ready)
    if not ready:
        return
    root = "document.getElementById('view-advfind')"

    def native(name: str):
        # Values: a quick search's entry, a cell's whole text where it is cut, what its Confidence was learned from.
        left = js(c, f"[...{root}.querySelectorAll('[title]:not([title=\"\"])')].filter((e) => !e.matches('option, .vq-cells td'))"
                     ".map((e) => [e.tagName + '.' + e.className, e.title.slice(0, 60)])")
        r.check(f"{name}: only values keep the browser's tooltip", left == [], left[:8])
        lost = js(c, NAMELESS % root)
        r.check(f'{name}: every button still has a name for a screen reader', lost == [], lost[:8])
        two = js(c, TWO_TOOLTIPS)
        r.check(f'{name}: no help has a browser tooltip beside it', two == [], two[:8])

    choose = """((want) => { for (const b of document.querySelectorAll('#view-advfind .vq-volumes input'))
        if (b.checked !== (b.value === want)) b.click(); })(%s)"""
    js(c, choose % json.dumps(ctx.source))
    js(c, "document.querySelectorAll('#view-advfind .af-form details').forEach((d) => { d.open = true; })")
    js(c, "document.querySelector('#view-advfind .vq-add').click()")
    c.settle(3)
    native('the search')
    _hover_says(c, r, 'Clear', "document.querySelector('#view-advfind .vq-clear')", 'an open search lists every cell')
    _hover_says(c, r, 'a condition\'s ✕', "document.querySelector('#view-advfind .vq-remove')", 'Remove this condition')
    js(c, "document.querySelector('#view-advfind .vq-remove').click()")
    js(c, "document.querySelector('#view-advfind .vq-run').click()")
    r.check('the open search is answered', c.wait_for("document.querySelectorAll('#view-advfind .vq-cells tbody tr').length > 1", 300))
    js(c, "document.querySelectorAll('#view-advfind details.af-menu').forEach((d) => { d.open = true; })")
    c.settle(2)
    native('the answer')
    js(c, "document.querySelectorAll('#view-advfind details.af-menu').forEach((d) => { d.open = false; })")
    _hover_says(c, r, 'a column\'s heading', "document.querySelector('#view-advfind .vq-cells th[data-key]')", 'Click to sort')
    _hover_says(c, r, "a row's +", "document.querySelector('#view-advfind .vq-load')", 'to the 3D render')
    wk = js(c, "document.querySelector('#view-advfind .af-seg-volume input')?.value || ''")
    if not wk:
        r.skip('a webKnossos volume', 'none is offered on this server')
        return
    js(c, choose % json.dumps(wk))
    c.settle(3)
    native('a webKnossos volume alone')
    _hover_says(c, r, 'its greyed out Label', "document.querySelector('#view-advfind .vq-label')", 'names no cells')
    said = js(c, "[document.querySelector('#view-advfind .vq-annotator').dataset.help || '', document.querySelector('#view-advfind .vq-annotator').closest('.vq-field').dataset.help || '']")
    r.check("the greyed out annotator's box says its own help, then why", bool(said[1]) and said[0].endswith('\n\n' + said[1]), said)
    js(c, choose % json.dumps(ctx.source))
    c.settle(3)
    r.check("with Viking's volume back, the reason is gone",
            js(c, "document.querySelector('#view-advfind .vq-label').closest('.vq-field').dataset.help ?? null") is None)


def helpfocus(c: Chrome, r: Report, ctx):
    r.start('helpfocus: a control reached with the keyboard shows its hover help, and a click or a key that uses it does not')
    boot(c, ctx.url)
    _dismiss_offer(c)
    load(c, ctx.cell, mesh=False)
    c.move(2, 2)
    pop = "document.querySelector('.help-pop')"

    def reach(node: str) -> bool:
        """Tab onto `node` from the stop before it, as a person would."""
        js(c, f"{node}.focus({{ preventScroll: true }})")
        c.key('Tab', mods=SHIFT)
        c.key('Tab')
        return bool(js(c, f"document.activeElement === {node}"))

    def says(what: str, node: str, words: str):
        there = reach(node)
        early = js(c, f"!!{pop}")
        shown = c.wait_for(f"({pop}?.textContent || '').includes({json.dumps(words)})", 6)
        at = js(c, f"""(() => {{ const p = {pop}, a = document.activeElement;
            if (!p) {{ const q = a.getBoundingClientRect(); return {{ says: '', top: q.top, bottom: q.bottom, window: innerHeight, on: a === {node} }}; }}
            const b = p.getBoundingClientRect();
            return {{ says: p.textContent.slice(0, 120), described: a.getAttribute('aria-describedby') === p.id && !!p.id,
              inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 }}; }})()""")
        r.check(f'{what}: reached with Tab, its help shows after a pause, inside the window, and describes it',
                there and not early and bool(shown) and bool(at['says']) and at['described'] and at['inside'], [there, early, at])

    def nothing(what: str, seconds: float = 1.6):
        came = c.wait_for(f"!!{pop}", seconds)
        r.check(what, not came, js(c, f"{pop}?.textContent.slice(0, 100) || ''"))

    def filled(ident: str):
        """Tables and cards fill in for a while, and push what is below them down."""
        c.wait_for(f"(() => {{ const n = document.getElementById('{ident}').scrollHeight, t = performance.now(); "
                   "if (n !== window.__tall) { window.__tall = n; window.__since = t; } return t - window.__since > 2500; })()", 60)

    js(c, "document.querySelector('.tab[data-view=advfind]').click()")
    c.wait_for("document.querySelectorAll('#view-advfind .vq-add').length > 0", 30)
    js(c, "document.querySelectorAll('#view-advfind .af-form details').forEach((d) => { d.open = true; })")
    clear = "document.querySelector('#view-advfind .vq-clear')"
    box = "document.querySelector('#view-advfind .vq-ids')"
    says('a button', clear, 'an open search lists every cell')
    c.key('Tab')
    r.check('Tab onward puts it away at once, its description too',
            js(c, f"!{pop} && !document.querySelector('[aria-describedby=help-of-focused]')"))
    says('a box', box, 'Only these Structure IDs')
    c.key('1')
    r.check('typing puts it away, and the box takes the key', js(c, f"!{pop} && {box}.value === '1'"), js(c, f"{box}.value"))
    nothing('and it stays away while the box is used')
    reach(box)
    c.key('2')
    nothing('a key before the pause is over: no help comes over what is typed')
    says('the box again', box, 'Only these Structure IDs')
    c.key('Escape')
    r.check('Esc puts it away', js(c, f"!{pop}"))
    js(c, f"{box}.scrollIntoView({{ block: 'center' }})")
    c.settle(2)
    at = _xy(c, box)
    c.click(*at)
    c.move(2, 2)
    nothing('a box clicked and left by the pointer shows nothing')
    js(c, f"document.activeElement.blur(); {box}.focus()")
    nothing('a box the page itself focused shows nothing')

    # A pointer at rest over a page that scrolls the control into view under it.
    js(c, "document.querySelector('[data-view=settings]').click()")
    c.wait_for("document.querySelectorAll('.settings-browser tbody tr').length > 0", 30)
    js(c, "document.getElementById('settings-open-all').click()")
    filled('settings-panel')
    c.move(500, 400)
    # The last button with help, below the window until Tab reaches it.
    js(c, "window.__low = [...document.querySelectorAll('#view-settings button[data-help]')].filter((b) => !b.disabled && b.getClientRects().length).pop()")
    low = 'window.__low'
    js(c, """window.__scroller = (() => { let p = window.__low.parentElement;
        while (p && p.scrollHeight <= p.clientHeight + 200) p = p.parentElement; if (p) p.scrollTop = 0; return p; })()""")
    c.settle(3)
    below = js(c, f"{low}.getBoundingClientRect().top > innerHeight")
    words = js(c, f"{low}.dataset.help.slice(0, 40)")
    says('a button scrolled into view under a pointer at rest', low, words)
    r.check('it was below the window before', below is True and js(c, 'window.__scroller.scrollTop > 0'), words)
    js(c, "window.__scroller.scrollTop -= 30")
    c.settle(2)
    r.check('a page that moves it a little shows its help again beside it, not that of what slid under the pointer',
            c.wait_for(f"({pop}?.textContent || '').includes({json.dumps(words)})", 6), js(c, f"{pop}?.textContent.slice(0, 80)"))
    reach(low)
    js(c, "window.__scroller.style.overflowAnchor = 'none'; window.__push = window.__low.closest('[data-drawer]'); "
          "window.__push.style.marginTop = '3000px'")
    away = js(c, f"{low}.getBoundingClientRect().top > innerHeight")
    came = c.wait_for(f"!!{pop}", 1.6)
    js(c, "window.__push.style.marginTop = ''")   # back with no scroll to say so
    r.check('a control pushed out of the window before the pause is over shows its help once it is back',
            away and not came and c.wait_for(f"({pop}?.textContent || '').includes({json.dumps(words)})", 6), [away, came])
    js(c, "window.__push.style.marginTop = ''")
    c.settle(2)
    c.move(700, 300)
    c.move(2, 2)
    r.check('a pointer that moves takes over from the keyboard', c.wait_for(f"!{pop}", 2))

    js(c, "document.querySelector('[data-view=stats]').click()")
    c.wait_for("!!document.querySelector('#analysis-cards [data-card=an-mosaic] .card-fold .explained')", 120)
    filled('analysis-cards')
    says("a card's title", "document.querySelector('#analysis-cards [data-card=an-mosaic] .card-fold')",
         'How one type of cell tiles the retina')

    js(c, "document.querySelector('.tab[data-view=render]').click()")
    js(c, "document.getElementById('panel-render').hidden && document.getElementById('bar-render').click()")
    c.settle(5)
    panel = ("[...document.querySelectorAll('.render-panel input, .render-panel select')]"
             ".find((e) => !e.disabled && e.getClientRects().length && e.closest('[data-help]'))")
    words = js(c, f"({panel})?.closest('[data-help]').dataset.help.slice(0, 40) || ''")
    r.check('the render panel has an option with help', bool(words))
    if words:
        says('a render option', panel, words)
        c.key('Tab')

    _compare_tab(c, 2)
    _click_js(c, "document.getElementById('compare-registrations')")
    c.settle(3)
    one = (f"[...{REG_DIALOG}.querySelectorAll('button, input, select')].find((e) => !e.disabled && e.getClientRects().length"
           " && (e.dataset.help || e.closest('label[data-help]')))")
    if js(c, f"!!{one}"):
        reach(one)
        r.check('in a dialog, the help is drawn inside it', c.wait_for(f"{pop}?.parentElement === {REG_DIALOG}", 4),
                js(c, f"[document.activeElement?.outerHTML.slice(0, 120), {pop}?.parentElement?.tagName]"))
    else:
        r.check('the dialog has a control with help', False)


SECTIONS = {
    'notice': notice, 'waiting': waiting, 'draws': draws, 'undo': undo, 'idle': idle,
    'picker': picker, 'save': save, 'analysis': analysis, 'analysesindex': analysesindex, 'coupling': coupling, 'motifs': motifs, 'mosaic': mosaic, 'completeness': completeness, 'groupsummary': groupsummary, 'strata': strata, 'strataexport': strataexport,
    'layout': layout, 'twod': twod, 'sheets': sheets, 'volume': volume,
    'hold': hold,
    'blind': blind,
    'orbit': orbit,
    'keys': keys,
    'viking': viking,
    'voxel': voxel,
    'race': race,
    'fine': fine,
    'conflicts': conflicts,
    'compareconflicts': compareconflicts,
    'hiddensurface': hiddensurface,
    'vikingpoll': vikingpoll,
    'ringsides': ringsides,
    'outlinechoice': outlinechoice,
    'vikingcheck': vikingcheck,
    'compare': compare, 'comparekeys': comparekeys, 'comparestate': comparestate, 'comparememory': comparememory,
    'comparenamed': comparenamed,
    'compareoptions': compareoptions,
    'errorthreshold': errorthreshold,
    'worstspots': worstspots,
    'sectionstrip': sectionstrip,
    'difffaint': difffaint,
    'errordisplay': errordisplay,
    'rendererror': rendererror,
    'legendstages': legendstages,
    'comparesave': comparesave,
    'comparetoolbar': comparetoolbar,
    'helpmovie': helpmovie,
    'settings': settings,
    'correctionlog': correctionlog,
    'panels': panels,
    'panelcards': panelcards,
    'shiftpulls': shiftpulls,
    'visualizations': visualizations,
    'namedrenders': namedrenders,
    'remembered': remembered,
    'twotabs': twotabs,
    'showpresets': showpresets,
    'cellparts': cellparts,
    'locate': locate,
    'hover': hover,
    'download': download,
    'flatten': flatten,
    'skelthrough': skelthrough,
    'auditbugs': auditbugs,
    'narrow': narrow,
    'hintfold': hintfold,
    'find': find,
    'registrations': registrations,
    'viewcube': viewcube,
    'pivot': pivot,
    'comparecube': comparecube,
    'comparepivot': comparepivot,
    'annodepth': annodepth,
    'comparereport': comparereport,
    'damaged': damaged,
    'accurate': accurate,
    'blur': blur,
    'workspace': workspace,
    'placement': placement,
    'alignment': alignment,
    'alignmentgrid': alignmentgrid,
    'alignmentcolors': alignmentcolors,
    'alignmentmulti': alignmentmulti,
    'alignmentfull': alignmentfull,
    'settingslayout': settingslayout,
    'cellpick': cellpick,
    'newestwins': newestwins,
    'stopbuild': stopbuild,
    'stopvisible': stopvisible,
    'comparelayerdiff': comparelayerdiff,
    'skeletoncheck': skeletoncheck,
    'skeletonview': skeletonview,
    'copykeys': copykeys,
    'volumequery': volumequery,
    'sidepanels': sidepanels,
    'alignmentprivate': alignmentprivate,
    'restartreload': restartreload,
    'advfindwk': advfindwk,
    'advfindcomplete': advfindcomplete,
    'dialoghelp': dialoghelp, 'helpfocus': helpfocus,
    'hovernotes': hovernotes,
    'advfindnarrow': advfindnarrow,
    'hoverunexplained': hoverunexplained,
    'nativetitles': nativetitles, 'nativetitlesview': nativetitlesview, 'nativetitlessettings': nativetitlessettings, 'nativetitlesadvfind': nativetitlesadvfind,
}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--url', default='http://127.0.0.1:8765', help='the dev server')
    parser.add_argument('--chrome', help="Chrome for Testing, if not in Playwright's cache")
    parser.add_argument('--cell', type=int, default=943, help='a small cell of --source')
    parser.add_argument('--second', type=int, default=21768, help='another cell of --source')
    parser.add_argument('--third', type=int, default=10912, help='a third cell of --source')
    parser.add_argument('--source', default='NeitzInferiorMonkey')
    parser.add_argument('--other', type=int, default=410, help='a cell of --other-source')
    parser.add_argument('--other-source', default='RC1')
    parser.add_argument('--coupled', default='476,514',
                        help='two cells of --coupled-source with gap junctions between them (RC1 AII cells)')
    parser.add_argument('--coupled-source', default='RC1')
    parser.add_argument('--motif-cells', default='476,514,518',
                        help='three cells or more of --motif-source connected to each other (RC1 AII cells and a rod '
                             'bipolar cell), one with too few synapses linked for the comparison')
    parser.add_argument('--motif-source', default='RC1')
    parser.add_argument('--pick-label', default='GAC Aii',
                        help='cellpick: a label of --pick-source that loads 60 cells or more (RC1 GAC Aii: 74)')
    parser.add_argument('--pick-source', default='RC1')
    parser.add_argument('--traced', type=int, default=774,
                        help='a small cell of --traced-source with discs and traced outlines')
    parser.add_argument('--traced-source', default='RPC2')
    parser.add_argument('--big', type=int, default=2628,
                        help='a large traced cell of --big-source, too big for a fine Outline detail')
    parser.add_argument('--big-source', default='RPC1')
    parser.add_argument('--skeleton-cell', type=int, default=1178,
                        help='skeletoncheck: a cell of --source whose unlinked pieces chain and has Terminal marks')
    parser.add_argument('--diff-techs', default='voxel2,original',
                        help='comparelayerdiff: the two layers\' techniques (one twice: the second tuned)')
    parser.add_argument('--admin-login', help='alignmentprivate: name:password of a built-in account the server '
                        'names in SBFSEM_ADMIN_USERS (its requests marked as from elsewhere)')
    parser.add_argument('--other-login', help='alignmentprivate: name:password of a built-in account that is not an admin')
    parser.add_argument('--make-survey', action='store_true',
                        help='advfindcomplete: make the webKnossos volume\'s cell survey with a real click when it has '
                             'none (minutes and about 2.6 GB on the server)')
    parser.add_argument('--only', help='comma list of: ' + ', '.join(SECTIONS))
    parser.add_argument('--shots', help='sidepanels, annodepth, sectionstrip, difffaint, errordisplay, rendererror, legendstages, placement, skeletoncheck and comparesave: write their pictures (and comparesave its file) into this folder')
    parser.add_argument('--launch-real-viking', action='store_true',
                        help="viking: hand the launch tab's viking:// and viking-test:// links to the operating "
                             "system, which starts Viking and Viking Test where they are installed (on a Mac with "
                             "Parallels' shared Windows apps, in the VM); by default the links are stand-ins no "
                             'program answers, and nothing is started')
    parser.add_argument('-v', '--verbose', action='store_true')
    args = parser.parse_args()
    args.coupled = [int(x) for x in str(args.coupled).split(',')][:2]
    args.motif_cells = [int(x) for x in str(args.motif_cells).split(',')]
    wanted = [s for s in SECTIONS if s in set((args.only or ','.join(SECTIONS)).split(','))]
    report = Report(args.verbose)
    chrome = find_chrome(args.chrome)
    def start() -> Chrome:
        if args.launch_real_viking:
            # "Always allow" for the server's origin, as a person who has ticked it has: with the question
            # open, headless Chrome on macOS takes no more input (the Viking section needs a real click).
            origin = '{0.scheme}://{0.netloc}'.format(urllib.parse.urlsplit(args.url))
            fresh = Chrome(chrome, 1440, 900, preferences={'protocol_handler': {
                'allowed_origin_protocol_pairs': {origin: dict.fromkeys(REAL_SCHEMES, True)}}})
        else:
            fresh = Chrome(chrome, 1440, 900)     # no "Always allow": see REAL_SCHEMES
            fresh.send('Page.addScriptToEvaluateOnNewDocument', source=REAL_LAUNCH_GUARD)
        return fresh

    page = start()
    events: list[dict] = []         # a page replaced after it stopped answering keeps its say
    try:
        for name in wanted:
            try:
                SECTIONS[name](page, report, args)
            except Exception as error:  # noqa: BLE001 - a script error is a failed check, the rest still run
                report.check(f'the {name} section ran to its end', False,
                             f'{type(error).__name__}: {str(error)[:400]}')
            finally:
                if not page.answers():
                    # The browser stopped answering altogether (the browser process, not the page) in three
                    # full runs of 2026-12-16, with Chrome's About pages piled up (check_dropdowns' key()).
                    # Every section after it then failed on its first command; a new browser runs them.
                    print(f'  note: the browser stopped answering in the {name} section; a new one runs the rest',
                          flush=True)
                    events += page.events
                    page.close()
                    page = start()
                else:
                    # A window a section left open (a panel's, a launch tab, Chrome's own) is closed before the next.
                    with suppress(Exception):
                        left = page.close_other_windows()
                        if left:
                            print(f'  note: the {name} section left {len(left)} window(s) open, closed: {left}',
                                  flush=True)
                    with suppress(Exception):       # the next section starts at the size every one has had
                        page.emulate('mac', 1440, 900)
        report.start('the page')
        details = [e['params']['exceptionDetails'] for e in events + page.events
                   if e.get('method') == 'Runtime.exceptionThrown']
        # What was thrown and where, not only "Uncaught".
        thrown = [' '.join(filter(None, [d.get('text', ''), (d.get('exception') or {}).get('description', '')[:200],
                                         d.get('url', ''), str(d.get('lineNumber', ''))])) for d in details]
        report.check('nothing was thrown', not thrown, thrown[:3])
    finally:
        page.close()
    return report.summary()


if __name__ == '__main__':
    sys.exit(main())
