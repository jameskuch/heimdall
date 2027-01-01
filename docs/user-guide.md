# User guide

The interface opens on the 3D render tab with nothing loaded.

## The page's frame

Since 2.86.0 there is no title bar, and since 2.118.0 no bar along the bottom either. The
status line heads a see-through list, on every tab and in full screen, with the render queue
(*Loading neurons*). Over the 3D render (since 2.203.0) the list sits at the view's bottom
left: its foot just above the render's toolbar, so what opens in it, the history or a longer
queue, grows upward and never moves the line, and past the docked column of Display & context
and Render settings when that column is showing. At the top of the view it lay under the
failure banner. The queue there has its title and **Stop** at its foot, just above the line,
and its tasks above them. On Render compare, Annotations and Analyses the list hangs just
below the row of controls along the top (the panes' heads, the cell picker and filter, the
Cell box), which it covered before 2.127.0, with the queue under the line; on the other tabs
it sits at the top of the tab. It takes no room of its own, and clicks pass through it but on
its buttons. While the page has nothing to say (*ready*) it is faint.

- **▾** (**▴** over the 3D render, where the history opens above the line) lists what the
  status line said before: the last 50 messages, each with its time, newest last (a progress
  line that only moved on, *c1178: building… 34 %* then *61 %*, is kept once; errors are
  red). Esc or a click elsewhere closes it.
- Next, a button for each panel moved into a window of its own: a click brings that window
  to the front, and the **↩** beside it puts the panel back where it was. Closing the window
  puts it back too. They come before the message (since 2.127.0), so a new message never
  moves them. The render options and Display & context have none: their **⧉** in the
  toolbar stays outlined while they are out, and brings their window to the front.
- The **status line** says what the page is doing and what it last did. It is one line;
  hover it for the whole message. A long message gives way to the buttons before it, and ▾
  and the buttons stay where they are while it changes.
- Pointed at (or with its history open), the line shows the **size tier** the page is laid
  out for and **Full screen** just under its right end (beside it over the 3D render),
  without moving anything on it.

The count of selected cells (*2 of 2 selected*) stays at the foot of the cell list.

**Panels in windows of their own** (2.109.0). Every panel that folds to a bar can move into a
window of its own: its **⧉**, at the right of its bar. That is Render
compare's Position shift, the Network's Link types, Connectivity's Query, Intermediate nodes
and Paths, Stratification's Statistics, and every section of the
Settings tab (the render options have their own ⧉ since 2.56.0). The panel keeps working in
its window: its controls, what it shows, its hover help. While it is out, its bar on its tab
says *in a window of its own*; a click on the bar or on ⧉ brings the window to the front, and
**↩** brings the panel back, as does **↩ Back to the page** at the top of the window. A reload
of the page keeps each window and puts its panel back in it. If the browser does not let the
site open windows by itself (its pop-up blocker), the panel opens in the page instead, the
status line says so, and ⧉ opens the window again. Which panels were out is kept per browser
tab: a second tab of the site opens none of them. A window keeps its place and size for the
next time. The 3D view, Render compare's panes and the Network's graph stay in the page.

Since 2.110.0 the **Analyses cards** and the 3D render's own panels move out too:

- **An Analyses card**: ⧉ at the end of its title moves the whole card into a window. On the
  tab a dashed box keeps its place, with **⧉ Show** (its window to the front) and **↩ Back
  here**; the card's button in the index brings its window to the front too. The card in the
  window follows the cell the tab describes: focus another cell (in the cell list, the Cell
  box or a click in the view) and the card is made again for it there, even while another
  tab is shown, as the window is on screen. Only the cards in windows are filled then; the
  rest are filled when the Analyses tab is shown. With no cell loaded, or a card that needs
  more (Loaded cells needs two), the window says why and waits.
- **Display & context**: ⧉ beside its name on the bar at the foot of the cell list (since
  2.187.0; beside its button in the 3D view's toolbar until 2.192.0). While it is out, that ⧉ stays
  outlined, as the render options' does, and a click on it or on Display & context brings the
  window to the front and gives it the focus. It has no button on the status line (since
  2.161.0). **↩ Back to the page** in the window, or closing the window, puts it back closed,
  or open if it was, and the ⧉ is plain again.
- **The readout**: ⧉ at the end of the readout line. In its window it still names the
  annotation nearest the pointer as you move over the view, with its Viking place and
  Location ID to copy (a right click types one, as over the view).
- **The marker table**: ⧉ on its *Markers* line. In its window it lists the markers in their
  colors; with nothing selected it says how to select an annotation.

The readout and the marker table keep the 3D view's dark box in their windows, in either
theme, as the markers' red, yellow and blue are chosen to read on it.

**The size tier.** What fits on a screen depends on the screen's size and on the scaling
the system and the browser apply: a 4K monitor at 200 % and a laptop at 100 % can both give
the page 1,920 × 960 CSS px. The page measures its window in CSS px, which counts both,
and picks a tier: **Compact** below 1,280 wide or 760 tall, **Spacious** from 1,800 × 1,000,
**Regular** between (the Windows VM at 168 %, 1,190 × 620, is Compact; a 14-inch MacBook,
1,512 × 868, Regular). Panels that fold start folded at Compact and Regular and open at
Spacious; one you open or fold stays as you left it, at every size. The chip's hover says
the size measured; a click opens *Settings → Your settings → Layout*, where the tier can be
chosen by hand (Auto follows the window, and is the default).

**The cell list beside the view, over it, or hidden** (since 2.106.0). The list has two
modes:

- **Beside the view** (*docked*), at Regular and Spacious: a column at the left of the
  window, as it always was. **◀**, right of the Volume box at its top, hides it (*Hide cells
  panel*); the render, the charts and the tables take its room. A strip 16 px wide stays down
  the window's left edge, **▶** at its top: a click anywhere on it brings the list back
  (*Expand cells panel*). Hidden or shown is kept in this browser. (Since 2.90.0; in 2.86.0 to
  2.89.0 it was **≡ Cells** at the start of the tab row, and before that only full screen hid
  the list.)
- **Over the view** (*overlay*), at Compact: the list floats over the left of the tab, under
  the tab row, see-through (the panel's color with a blur behind it), and the tab keeps the
  whole width. A press anywhere in the tab (the view, a toolbar, another tab), Esc in the list,
  ◀, or the rail's own ◀ folds it to a **rail** 74 px wide down the window's left edge: a
  chip per loaded cell, its eye in the cell's color and its number (hover for its volume and
  label). The selected cell's chip is marked. A click on a chip's number opens the list with
  that cell's panel open; its eye hides or shows the cell without opening anything; a right
  click gives the cell's menu, as on its row. **▶** at the rail's top, or a click on the rail
  below the chips, opens the list. It starts open on a fresh page, and folded when a session is
  restored or the window shrinks to Compact, so the cells are in view. The rail scrolls; while
  some chips are out of sight, **▾ N** below them and **▴ N** above say how many, and a press
  shows the next page of them (2.165.0: an iPad in landscape shows 31 chips, and its browser
  hides the scroll bar).

The **pin** left of ◀ chooses for good: pressed (*Unpin cells panel*), the list is beside the
view; released (*Pin cells panel*), over it, at every size. *Settings → Your settings → Layout
→ Cell list* says which is in use and why, and its **Auto** (the default) goes back to
following the window: over the view at Compact, beside it otherwise. A window 480 px wide or
less keeps the list above the view under Auto, as before (a rail would take a sixth of it).

**Toolbars are one row** (since 2.90.0). Where a toolbar is wider than its window (the 3D
render's, Render compare's, the Network's, Stratification's and the Connectivity matrix's),
what does not fit goes into a **⋯** menu at its end, the least used first: in the 3D render,
the named viewpoints, then Orthographic and Axes; Undo, Redo and Reset view last. Each
item in it works as in the row; the menu opens upward from a toolbar along the bottom, and
closes when one is used, on Esc or on a click elsewhere. Render compare's progress text keeps
its own line under its controls where less than 760 px are left beside them.

**Panels that fold.** Besides the 2.85.0 ones (the Stratification statistics and method, the
Connectivity query, the Settings sections), these fold to a line that says what is in them,
and start folded at Compact and Regular, open at Spacious; one you open or fold stays as you
left it:

- the **controls hint** over the 3D view, to its **?**;
- the **marker table** under the pick readout, to *Markers* with a dot of each marker's
  color, the one the arrows move next outlined (folded at Compact only). Each row names the
  cell, then its volume as the cell list tags it (*im*, *rc1*, …; hover for the full name,
  since 2.196.0), then the Location ID, Viking's place and the rest;
- Render compare's **Position shift** row, to the pair it draws;
- the Network's **Link types** legend, to how many types are drawn and left out;
- Connectivity's **Intermediate nodes**, to a strip down the right edge, and **Paths**, to
  its count; a click on a cell of the matrix opens Paths to list that cell's paths;
- every **Analyses** card, to its title.

The Analyses and Settings tabs have **Fold all** and **Open all** above their cards; the Analyses tab
also has an index whose buttons open a card and bring it into view (see *Analyses*).

**The account** (who is signed in, and Sign out) is in *Settings → Your settings*.

## Loading neurons

**The Load row** (since 2.106.0 one line under the Volume box): the box (*Load: ID, range or
label*), **Load**, and **▸**, which opens **Find** and **Files** under it. They start folded
below Spacious and open at Spacious; a click on ▸ opens or folds them, and that is kept.

**Structure ID** takes a Viking ID and loads it into the selected volume.
Synapses are always imported with the cell, but their markers start hidden —
the counts are ready in the cell's Synapses section, one checkbox away.
Opening a saved workspace restores whatever was shown when it was saved.

**Search by label** (Find) does a substring match against Viking structure
labels, ignoring case, and lists every match in a table of ID, label and type —
type `ON parasol` or `lmTRACE`, then click a row to load just that cell, tick
some and **Add selected**, or **Add all**. A child structure (a synapse whose
label contains the term) shows its type and the cell it belongs to
("Postsynapse in 3134"); clicking or adding its row loads that cell. Click a
heading to sort by it. One term catches every label that contains it ("ON BP"
in Temporal Monkey: 583 structures under 34 labels, "ON BP", "ON BP S4/5",
"S-ON BP" and so on), so the **Label** menu above the table lists each label
with its count and shows one at a time; the count, Add all and the .csv follow
it. **Download .csv** saves the rows shown with their volume, ID, label, type,
type ID and parent ID. Find only lists; nothing loads until you ask. The
results belong to the volume they were searched in: they are cleared when you
switch volume (IDs are numbered per volume), and a search still out when you
switch is dropped. To close them, click **✕** beside the Label menu, press Esc
in the search box, or empty the box; a search still out then is dropped too,
and only the last search asked is ever shown.
**Load** takes the
structure box literally — IDs, ranges and labels — and loads everything it
names at once (see *Loading several cells at once*). A cell that is already
loaded keeps its render and display settings when its ID is loaded again.

**Import…** in the Files group accepts four kinds of file: schema v2 neuron
exports written by this tool, the MATLAB-era exports written by
`sbfsem.io.JSON`, workspace documents — a workspace opens exactly as
**Open…** would open it from the server — and plain-text structure lists in
the Viking export portal's format (IDs, ranges, and labels; see *Loading
several cells at once*), which load against the selected volume.

**Find with nothing typed** (2.118.0) lists every label in the volume: each once, with
how many structures carry it, how many of those are cells, and under it the structures by
type (*Cell 471 · Postsynapse 3 · Conventional 1*). A label is taken without spaces around
it, as the search table shows it; a different case is a different row (*ON BP* and *on bp*).
Click a heading to sort by it, a second click reverses (counts most first). Click a label to
find the structures labeled exactly that, in the table above. **Download .csv** saves the
list with its volume. The list is kept on the server: the first time it is read whole from
Viking (Inferior Monkey's 2,982 labeled structures in about 0.4 s, RC2's in under 4 s), and
after that only the structures changed in Viking since the server last looked are read
(a week's changes in about 0.04 s), with a count of the labeled structures to notice one
deleted, which reads it whole again. **Read all again** does so on request. The line under
the list says how it was read; if Viking does not answer, the list kept is shown and the line
says from when. Esc in the box, or **✕**, closes it.

Each loaded neuron gets a row in the sidebar: a visibility checkbox, a color
swatch, a ↻ that re-fetches it from Viking, and an ✕ to unload it.

### Volumes from webKnossos

A server can also offer volumes from webKnossos, each to the accounts named for
it; the **Volume** menu lists them after Viking's to those accounts only. A cell
there is a segment, or an agglomerate of segments under the dataset's mapping:
type its ID in the structure box and **Load**. The cell is read from the
dataset's segmentation, section by section, and each region it fills on a section
becomes a traced outline, holes kept, linked to the outlines it overlaps on the
neighboring sections: the cell as a person would trace it in Viking, with no discs.
The render panel lists them as outlines traced from webKnossos's segmentation, and
every render technique draws them as it draws traced outlines: the cell starts in
Closed curve, Hybrid and Screened Poisson draw them as outlines too, and Voxel
remesh draws each as a disc of its area. The first load of a cell reads its
voxels from webKnossos, and the load strip counts the blocks read and traced
(*webKnossos: reading and tracing blocks 3,200 of 11,348 · 45 s*): seconds for a
soma, half a minute for a cell 100 µm across, about two minutes for the largest
(c5163688, 11,348 blocks); **Stop** stops it. The outlines are kept on the server,
so later loads read none. **↻** traces it again. The outlines are traced at 40 × 40 nm on every 50 nm
section, so a process thinner than about 80 nm may break into pieces. What needs
Viking (Find, Update from Viking, the network, who annotated it, synapses) is not
offered for such a cell or answers that the volume has none. Its microns are the
dataset's voxels times its voxel size, as Viking's are.

Since 2.211.0 a dataset with no segment index loads too. webKnossos finds a cell's blocks in
that index, and a dataset can be published without one (the SOFIMA primate retina dataset was).
The server asks each volume once whether it has one. Without it, the cell is found by growing:
the blocks holding a point inside each of its supervoxels (from the dataset's agglomerate file)
are read first, then every block next to one the cell reaches into, until the cell reaches no
further. The outlines are the same as from an index, and each block is read once: a soma in
seconds, a cell 70 µm across in about 20 s, and the largest cell measured in under two minutes.
Such a volume needs its agglomerate mapping named. The load strip says *finding the cell's blocks (no segment
index)* while it grows, then reads and traces as before, reading nothing again. Without an index:

- **Advanced Find** cannot ask webKnossos where an untraced cell lies, because webKnossos
  computes a box from the index. A search that names one says so: load the cell first, and it
  is then listed with its box.
- **Near a cell** grows the cell at its own resolution when the search starts, so the build gate
  reserves its largest share for that search: a search can't be priced without reading the cell.

Since 2.118.0 the cell's panel lists only what its source gives: Surface, Wireframe, Error
map, Annotations, Annotation wireframe, Skeleton and Skeleton check. Synapses, Registration,
Position shift and Manual moves are left out, since webKnossos gives no synapses, no section
transforms or correction (its outlines are where the dataset has them) and nothing to move;
move mode and the right-click menu's Move… say so. Find's box is off on such a volume and says
*webKnossos has no labels*. Each volume says what it gives in `GET /api/volumes` (`provides`).
Synapses could come from a webKnossos dataset's connectome file, which the server's access
already reaches; the primate retina dataset has none yet, and the server does not read one yet.

Since 2.121.0 the pick readout gives such a cell's place as webKnossos has it, in voxels of
the dataset's finest resolution and written as webKnossos's Position box shows them:
*webKnossos 30388, 19040, 1743*, with no downsample, which only Viking reads. A click (or `c`)
copies `30388, 19040, 1743`; paste it into the Position box at the top of webKnossos's
viewer and Enter goes there. A right-click takes a webKnossos position typed or pasted the
same way. There is no Location ID field: the numbers this server gives the traced outlines
(1 up, in the order of their sections) name nothing in webKnossos, so the field, the `i` key,
the marker table's Location ID and the right-click menu's *Copy Location ID* are left out, and
the marker table heads its place column *webKnossos X, Y, Z*. Viking's cells read as before.

The cost chip counts what such a cell's tracing resolves (2.105.0): a finer size
shows more of each 40 nm outline, and the chip says so, within about 5 % of the
triangles built. Once the chip has counted a cell, the server's build queue
weighs a Closed curve or Hybrid build of it by that surface too (2.107.1), not by
the box its outlines span: the largest, c5163688, at 0.1 µm with Join bodies 5 µm
is weighed 5.6 GB, not 17.3 GB, for a peak of 4.6 GB, so it builds beside others
instead of alone.

### Cells edited in Viking

Annotations are cached on the server so a cell loads in a fraction of a
second, but the cache never expires on its own. So once a load finishes,
the viewer asks Viking, in one request per volume however many cells, for
each cell's newest edit and its number of annotations, and compares both
with the data it has. A cell edited since its data was fetched, or with
annotations added or deleted, shows an amber dot after its name, its ↻ lights
up (hover it for both timestamps, and both counts when they differ), and the
line under the list counts them (`3 edited in Viking`). A cell whose synapses
or other child structures gained or lost annotations is marked too; the ↻
then says its own annotations, and so its surface, did not change. Click ↻
to re-fetch that cell, or **Refresh all** to re-fetch every loaded cell —
edited ones first. A refresh always goes to Viking, never to the cache.

Since 2.158.0 a tab also asks by itself **every minute while it is shown**, the
same one request per volume, quietly (the status line does not say "checking…").
A cell it finds newly edited is marked as above and named once on the status line
("c943 was edited in Viking (seen at 11:02 AM); ↻ on its row fetches it again"); a
tab in the background asks nothing, and asks at once when shown again if a minute
has passed. A check that fails says nothing and is tried again a minute later.

**Check Viking**, after the count under the list
(`9 loaded, none selected · Check Viking`), asks again now (since 2.153.0): the
same one request per volume, with nothing fetched again or rebuilt. Edited cells
are marked as above and named on the status line ("2 of 9 cells edited in
Viking since loaded: c943, c1178 (asked Viking at 11:02 AM); ↻ on a row fetches
it again", or "None of 9 cells edited in Viking since loaded"); if Viking cannot
be asked, the line says so in red and the marks stay as they were. Its hover
says when it last asked.

Since 2.26.0 a load asks Viking first, too. When the server already holds the
cell (another tab or person loaded it earlier) or its disk cache has it, the
server asks Viking whether the cell's own annotations changed since (one short
request, about 30 ms; at most every 30 s for one copy) and fetches it again if
they did. A cell being traced is drawn as it is now: on 2026-10-21 Temporal
Monkey c162392 was drawn from its first annotation, held since the morning,
when it had 153, and the render came back empty.

### Registration: where the annotations are drawn

Viking draws each annotation by mapping its section coordinates through the
volume's current section transforms, the stos files its VikingXML lists. The
positions stored in Viking's database are that mapping as it was when each
annotation was saved. They lag any transform edited since, until someone runs
VikingAU. This viewer draws what Viking draws: it reads the same files and
maps every annotation, outline and synapse through them. Where nothing was
edited, the result equals the stored positions to a few nanometers.

The cell's panel has a **Registration** section. Its header gives the number
of annotations the current transforms put away from their stored positions,
and the largest move (`548 moved, max 11.26 µm`). It reads `current` when
nothing moved, `stored positions` when the switch is off, and
`stored (unavailable)` when the volume's files could not be fetched. Untick
**Viking's current section transforms** to see the stored positions. ↻ re-reads
the cell's transforms along with its annotations.

Nothing stands under the switches as text. Beside each is a small chip: how
many annotations it moved (`56 moved`, `none moved`), or `unavailable`. Rest the
pointer on the chip for two seconds for the facts (the VikingXML file, its stos
group and date, how many moved and how far, on which sections) or, for
`unavailable`, the reason in plain words with the server's own message at the
end. Rest it on a switch for what the switch does, with a drawing above the
words.

The switch is there only for the volumes whose transforms are read here
(`has_transforms` in `/api/volumes`): Inferior Monkey, Nasal Monkey, Cped, RPC1
and RPC2. RC1's registration is chained and is not composed here, and Temporal and
RC2 list no stos this tool can fetch, so their cells are drawn at their stored
positions and their panels have no switch (a session saved with it on still
loads, at the stored positions).

Nasal Monkey's transforms (its `SliceToVolume1` group, every section onto section
1177) are read since 2.172.0. Its stored positions carry an old scale drift that
grows away from section 1177, so the switch moves its cells far: tens of µm near
1177 and up to about 280 µm at the ends of the volume (c11782 143 µm at the
median, c8 28 µm). That is where Viking draws them now, and where the section
correction expects them: with the switch off, the correction leaves most of a
Nasal cell where it is.

One exception, since 2.174.0: Nasal's sections 2353 and 2354 are drawn through
files written at 1/32 scale, and their shift is scaled by 32 here, as a grid's
points are. Viking does not scale it yet, a fault in its reader that is to be
fixed. So annotations on those two sections are drawn about 16.5 µm from where
Viking draws them today, and 5 µm from the sections before them instead of
12 µm. No other section of the five volumes is at another scale.

#### Viking's section correction

Viking also measures, from every traced process in the volume, how far each
annotation sits off the curve through its neighbors on the sections above and
below, and pools what it finds into one smooth field per section, the
**residual field**, as Viking's own exports apply it: small sideways moves,
section by section, that take out the jitter the alignment leaves between
sections (about a tenth of a micrometer). That is what Viking's corrections
service gives; the switch's hover help says it with a drawing, and ends with
what the service did for this cell, read from the cell's own status. With
**Viking's section correction** ticked (the default, on every volume), each
annotation, outline and synapse moves by the field at its own place on its own
section, on top of the current transforms, and nothing moves where the field
has no support; untick it to see the cell where the transforms alone put it.
Since 2.94.0 the chip beside the switch names what it applied, such as
*residual field · 2,427 moved*, and the Registration line ends *+ residual
field*: the switch is the residual field only, never the retired curve fit
below.

Until 2.42.0 a **Correction** dropdown under the switch also offered **Curve
fit** (a fit along each of the cell's own traced processes; the default for the
Marc lab's rabbit volumes from 2026-09-24) and **Field + fit** (both, the field
first; the default for the Neitz lab's volumes from 2026-10-20). Viking's
service stopped running the curve fit on 2026-10-27 (service 1.5.0): on 11
cells the field alone lined linked traced outlines up as well (mean overlap
0.792, against 0.791 with the fit) and lost overlap on a quarter as many pairs.
The dropdown is gone; a cell, Look, session, Render compare layer or link saved
with Curve fit or Field + fit is drawn with the residual field, and manual moves
made under either are kept under the residual field's setting.

An annotation Viking's service places more than 20 µm from where the viewer
draws it keeps its place: its correction was worked out somewhere else. (Until
the evening of 2026-09-24 the service placed lines and curves with empty
section X and Y at the section's origin.) When the service does not answer, or
has no correction for the volume, the cell is drawn uncorrected and the chip
reads `unavailable`, with why in its hover; so it does when the service refuses
the request (as 1.5.0 refused the modes it no longer ran). A service
that cannot be reached is not asked again for two minutes, for any volume; a
cell corrected before is drawn meanwhile with the correction it had then, and
its hover says so. When it answers with an error for a cell, it is not asked again
for that cell for ten minutes, and once two cells of a volume
fail in a row, for the whole volume, so the cells load at once; the chip's
hover says until when. The other cells of the volume are still corrected while
only one is held. When the service says it cannot reach one volume's own
server, that volume is not asked again for two minutes, while the other
volumes' cells are still corrected.

Both settings are per cell and survive reloads. The Viking coordinates in the
pick readout name where Viking draws the annotation, so they paste into
**Commands → Goto Location** at it.

Switching back to a setting the tab has already drawn the cell under draws its
annotations, traced outlines and skeleton from what the tab kept of them, without
asking the server again; so do the Undo of an unload and an **Update from Viking**
that found nothing changed. They are kept by the cell's annotations as Viking last
stamped them and by where the settings and any manual moves put them, so an edit
in Viking, another setting or a manual move is always asked for. A tab keeps about
3 million numbers of them (RPC1 c430, 897 outlines, is about 430,000), the least
recently used going first.

Neither corrects the cell itself: a jog the neighboring cells do not make is
the cell's own, and it stays.

## 3D render

Renders are tube meshes built from the disc annotations, or marching-cubes
surfaces built from closed-curve annotations.

A traced outline is either of Viking's two traced shapes: a closed curve
(`TypeCode` 6, which Viking smooths with a curve fit) or a polygon (`TypeCode`
4, straight edges, drawn as traced). Closed curve, Hybrid and Screened Poisson
draw both from their outlines, the annotation layers show both as outlines,
and the cell panel counts both as traced outlines (since 2.65.0; before, a
polygon was drawn by none of them).

| Method | What it does |
|---|---|
| Cylinder (Line3) | Per-annotation tangent frame, rings aligned by Nelder-Mead, hemispherical caps. The MATLAB default. |
| Tube (curveToMesh) | Variable-radius tube. Faster, no smoothing — smoothing degrades this path. |
| Closed curve volume | Rasterize each section's outline, stack every section at its own height, smooth, marching cubes. Sections skipped while tracing are interpolated from their neighbors when those are at most 1 µm apart; a longer untraced stretch stays open. Two outlines joined by a Viking link are always interpolated through the sections the link skips, so a branch the annotator carried across bad sections is whole even where the rest of the cell was traced there; two that do not overlap (an outline linked to a disc several microns away across untraced sections) are drawn as a run from one to the other, the way a link between two discs is. A slit across a branch that remains means the link is missing in Viking: add it there and refresh the cell. For cone pedicles and other contour-traced structures. A cell's discs join in as outlines of their own (all of it, for a cell traced only with discs; a cell with traced outlines and discs, the soma traced and the dendrites discs, gets both): each disc is its circle in its own section, and each link between discs on different sections also draws, on every section it crosses, the stretch of the process within one section of that plane, so a process running obliquely stays whole. Processes thinner than about two pixels are smoothed away, so a disc-traced cell wants a fine Pixel size: the raster is kept only where the outlines are, not over the cell's whole bounding box, so a wide cell fits one (Inferior c16137, 128 × 176 µm: one body at 0.1 µm or 0.05 µm; 38 at 0.184 µm, the finest its bounding box fitted until 2026-10-15). The raster's staircase (a soma that comes out as a stack of plates, a dendrite along the section plane with a row of teeth down its rim) can be smoothed: **Smooth surface µm** smooths the finished surface and moves no annotation; **Smooth discs ×r** and **Smooth outlines µm** move the annotations themselves first, by measured amounts; all three are off until turned up (*Averaging out the staircase*, below). |
| Hybrid (discs + curves) | The closed-curve volume unioned with a Cylinder build of the disc annotations — the only method that shows **every** annotation of a structure traced with both kinds. The disc half honors the pathway and its knobs; the curve half honors Outline detail. Under **Voxel remesh**, the only pathway the app builds it with since 2.57.0, the two are **one surface** (since 2.7.0): the outline raster joins the discs' whole-cell field and is contoured with it, so where the annotator switched from outlines to discs (Inferior c1178's soma top) the wireframe is one sheet, not a disc-built shell sitting on the traced soma. Under the other pathways (the library and the API) the halves are built apart and laid side by side, as before (*Hybrid is one surface*, below). |

**Mixed and contour-traced structures pick their technique automatically.**
A cell holding both discs and traced outlines — blood vessels, most
prominently — loads on the Hybrid technique; a cell traced only as closed
curves loads on Closed curve volume. Vessels rasterize their curve volume at
1 µm because they thread the whole volume (RC2's `c1` spans
661 × 731 × 1206 µm over 21,757 annotations — 15,834 outlines plus 5,922
discs); other structures rasterize at 0.25 µm. A render remembered for the
cell in this browser, then an attached render, and anything you apply
afterward, still win.

**Long builds no longer wait inside one request.** Renders run as background
jobs on the server (and so do the error maps and Differences of Render
compare): the app starts the job, polls its progress (the busy line counts the
elapsed seconds), and collects the result whenever it finishes — so a
five-minute build is not cut off by the gateway's five-minute request limit as a
bare "504". It is not a promise that every build succeeds: a MeshLab step is
still stopped after `SBFSEM_MESHLAB_TIMEOUT_S` (30 minutes by default) and the
job fails with the stage named; the app follows a job through up to a minute
of failed status checks (a network drop, a restart) and then reports that it
lost contact, though the job may still finish on the server; and the mesh
downloads (GLB, OBJ and the other exports) still build inside one request.
Removing a cell mid-build abandons its job.

**A finished surface downloads for as long as it keeps arriving.** A fine
Outline detail can make a surface of millions of triangles (RC1 c9025 at 0.02 µm:
8.5 million, 154 MB, 50 MB on the wire), which takes a minute on a slow link.
The busy line and the progress card count it ("downloading the surface, 23 of
154 MB"). Only a download that stops arriving for 20 s is dropped and asked for
again; after three of those, the banner says **Download failed**: the surface
was built on the server, with its triangles and size, and downloading it
failed. The server keeps it, so Apply (or ↻ on the cell's row) asks for it
again without building it again; a coarser setting makes a smaller surface.

### The six techniques

The technique pickers (the render options' and each Render compare layer's; the 3D
view's toolbar had one until 2.192.0) offer six techniques in three families (2.57.0):

| Family | Technique | When |
|---|---|---|
| Smooth | **Voxel remesh** (the default) | one smooth surface, any cell, about a second |
| Held to the annotations | **Screened Poisson** | the closest fit, any cell, one surface; needs MeshLab on the server |
| | **Closed curve** | traced outlines, the fastest; splits into bodies where links skip |
| | **Hybrid** | discs and traced outlines as one surface (a blood vessel's discs are swept as tubes) |
| MATLAB | **Original**, **Tube** | MATLAB's renders, at MATLAB's parameters |

Voxel remesh orig, Wrap, Adaptive + Taubin, Convolution, Ultraliser and the
three Voxel remesh + MeshLab techniques are no longer offered. Production's
render requests of the two weeks before used none of them, and measured on four
cells each is matched or beaten by one of the six (the render audit, section 7,
`docs/context/render-audit-2026-12-11.md`). The library, the API and
`sbfsem-measure` still build all of them. A saved session, workspace, Look,
remembered or attached render, or startup default that names one loads as
Voxel remesh, and the status line says so: *Wrap (cube fit) is no longer
offered: loaded as Voxel remesh*. Hybrid saved with its discs and outlines side
by side loads as the one field. MeshLab's isotropic remesh and quadric
decimation are a **Finish** of any technique now (Expert level), not
techniques of their own.

Labels changed with them; the option keys did not: **Detail µm** (was Fine
voxel), **Outline detail** (was Voxel, the closed-curve raster) and **Join
gaps µm** (was Join gaps ≤ for the disc pathways and Join gaps µm for Closed
curve, each with its own default).

### Where the controls live

**Volume** sits at the top of the left column, above the Load row. The left
column is otherwise entirely about cells: loading them and the settings of each
one. At its foot is the **Display & context | Render settings bar** (since
2.187.0; see *Display & context and Render settings in the left column*, below):
the two panels open over the cell list, or docked in a column of their own beside
it. From 2.61.0 they rose from the 3D view's toolbar over the view, and the render
options were docked under the cell list from 2.56.0 to 2.60.0.

#### Display & context and Render settings in the left column

The bar at the foot of the cell list is split in half: **Display & context** on the
left, **Render settings** (the render options) on the right, each with its **⧉**, and
**⇥** at its end.

- **A half's name** opens its panel over the cell list, up from the bar and **as tall as
  its controls** (since 2.192.0): the render options are short at Simple and taller at
  Expert, and never rise past the **Volume** row, so the Volume menu always stays in sight
  (scrolled down the list, the list goes to its top while the panel is open and back where
  it was when it folds). Its **▸** turns **▾**. **One is open at a time**: the other half
  folds the one open and opens its own. A second click on the same half folds it, and so
  does the bar along the panel's top, which names it between two **▼** (since 2.192.0; the
  name centered between them since 2.192.0).
- **Each panel has its colors**: a thin line fading from one color to the other,
  teal to indigo for Display & context, gold to rose for Render settings (since 2.192.0),
  and violet to steel blue round the left column itself (since 2.192.0). On the dark theme
  the colors are near a dark gray and on the light theme near a light gray, so they stand
  out little.
  It goes round each half of the bar; open over the list, round the panel and its half as
  one shape; docked, round each panel in the column; in a window of its own, round the
  window's inner edge.
- **A click anywhere off the open panel folds it** (in the render, the tabs, the
  toolbar). A click in the panel itself, on the bar, or in something the panel opened
  (an in-page dropdown list, the hover help, a dialog or a menu) leaves it open.
- **⧉** opens the panel in a window of its own (see *The render options* and *Panels in
  windows of their own*): it stays outlined while the
  panel is out, a click on it or on the half's name brings the window to the front, and
  a reload brings the window back.
- **⇥ Dock** puts both panels in a **column of their own just right of the cell list**,
  Display & context above, Render settings below, each scrolling on its own. The
  **divider** between them drags to give one more room (double-click: half each; with
  the keyboard, ↑ and ↓); the share is kept in this browser, and a reload puts it back.
  Docked, a click elsewhere folds nothing and a half's name shows or hides its panel in
  the column. **⇤** undocks, and both fold. Whether they are docked is kept in this
  browser.
- **The docked column floats over the render**, which keeps its width and goes on behind
  it (at every size since 2.192.0; on a small screen alone before): it sits over the
  render's left edge, under the tab row and above the toolbar. With the pointer over the
  render it is **nearly transparent (10 % opaque)** so the cells show through it; with the
  pointer over it, it turns **95 % opaque** in about 120 ms; with the pointer anywhere else
  (the cell list, the bar under it, the tabs, or out of the window, on another monitor) it is
  **half opaque (50 %)** (since 2.196.0). It stays opaque while a field or a dropdown in it
  has the focus or the divider is being dragged. The readout, its marker table and the move
  panel start just past the column's right edge, so their buttons (the readout's ↗ to
  Viking among them) stay in reach. The column is the 3D render's: on any other tab it folds
  away, and back on the 3D render it returns as it was, both panels and the divider where they
  were. On another tab, a press on a panel's name in the bar goes back to the 3D render.
- The bar is the one way to them: the 3D view's toolbar had **▸ Display & context**,
  **▸ Render options**, their ⧉ and a technique list too, until 2.192.0, when they were taken
  out at the user's word. The render options' own **Technique** sets the technique, for Apply.

The bottom of the 3D view is a **toolbar of view actions** — Axes,
View cube, Pivot, Orthographic, Undo/Redo, Reset view and the named viewpoints — one row
at every width: what does not fit goes into its **⋯** menu, the named
viewpoints first (since 2.90.0; it wrapped to two or three rows before). In **Orthographic**, showing or hiding a cell
keeps the scale and where everything else is drawn (since 2.30.1: the scale used to
follow the shown cells' extent, so hiding the larger of two cells zoomed in 8x about
the pair and threw the other off screen), and **Reset view** takes back a zoom
there as well (it used to keep it). Restore and Undo put an
Orthographic view back at the scale it was saved at (since 2.32.1: a Restore came
back zoomed in by however much the cells' extent outgrew the empty scene's, 8.9x for
c943 beside c21768). (Snapshot and Video… were at its end until 2.192.0, when they were
taken out: a screen capture or screen recording of the window does the same.)

**Display & context** — the MATLAB `RenderApp` "Plot" tab: Light background (MATLAB's Invert), Flip Z,
  2D (it unticks itself when you orbit away from the straight-down view or
  switch to perspective), In-page dropdowns (see [Dropdown lists in a virtual machine](#dropdown-lists-in-a-virtual-machine)),
  Material, the colormap and its colorbar, the scale bar, the volume
  context (boundaries and vasculature), a typed viewpoint, and axis limits.
  **Flip Z is kept per volume** (2.47.0). Each volume starts from its own default,
  and RC2's is on: its GCL lies above its INL, so unflipped it draws the retina the
  other way up from the monkey volumes. Once you set Flip Z by hand on a volume, this
  browser keeps that setting for it, in every tab. The Volume menu says which
  volume's setting applies, because the scene has one Flip Z whatever volumes its
  cells come from. A session or workspace saved before 2.47.0 comes back with the
  volume's own default; a Flip Z this browser had on is kept for the volume it was
  saved on. The Settings tab's Volumes card has a Flip Z column, and **Flip Z per
  volume** under its saved items clears what you set.

### The render options

Everything that changes how a cell is **built** is in the render options
(2.56.0, layout A of the render audit). **Render settings** on the bar at the foot of the
cell list opens them in the left column (the 3D view's toolbar had **▸ Render options**
too, until 2.192.0): over the cell list, one of the two at a time with Display & context,
or in the docked column beside it (since 2.187.0; from 2.61.0 they rose from the
toolbar over the view, and from 2.56.0 to 2.60.0 they were docked under the cell list).
They are as tall as the column, and the steps scroll between the header and the foot. **⧉** on the bar or in their
header opens them in a window of their own, which you can put beside the render or
on another screen. While they are there the bar's ⧉ stays outlined, and a click
on it or on Render settings brings the window to the front and gives it the focus. **⇤** in
that window brings them back into the left column. Closing the window puts them away (docked, back into the column). The page and the
window share one set of controls: a setting typed in the window is the page's, Apply
in the window rebuilds in the page, and the hover help with its movies shows in the
window too. **✕** puts them away; Render settings brings them back. Whether they are
open, put away or in their window, the window's place and size, and the level are
kept in this browser; a first visit starts with them put away.

Options left in their window stay in it (2.69.0). Reloading the page, by the
browser's reload or the button the banner shows after the server restarts, leaves
the window where it is: it dims while the page reloads, and the page takes it back
as soon as it has started. Closing the tab closes the window too. When the window
is opened again (⧉, or after the browser was started again) it opens where the
last one was and at its size. A browser opens a window by itself, with nobody
clicking, only for a site allowed pop-ups: if it does not, the options open beside
the cell list, the status line says so, and ⧉ opens the window. Allowing pop-ups
for the site (in Chrome, the icon at the end of the address bar) lets it come back
on its own. Chrome places a window it opens on another screen only for a site
allowed to manage windows on all screens, so a window last on a second screen may
come back after a restart on the page's own screen; a reload leaves it where it
is. A second tab of the site leaves the
options put away while the first tab's window holds them.

- **The header** names whose settings these are: *Render · c262 · rpc1* for one
  ticked cell (with its volume, as everywhere an ID is shown), *Render · 3 cells*
  for several, and *Render · next load* when none is ticked and the settings seed
  the next cell you load. **◆** beside it, and beside the cell in the list, marks
  a cell with a render of its own (below).
- **Four levels, each only adding rows.** *Simple* shows the technique and the
  one or two settings that decide its detail and fit (Voxel remesh: Detail µm,
  Passes and Envelope σ; Closed curve: Outline detail; Hybrid: both; Screened
  Poisson: Detail µm and Fit α). *Standard* adds what joins and moves: Join gaps,
  Bridge gaps and Follow links, Smooth discs and outlines, Smooth surface,
  Decimate and the Face caps, Clip IPL. *Advanced* adds each technique's own
  tuning (the junction fillet, Curve links, Bridge skips, Exact tubes, Tube depth,
  the order of the passes), and shows, grayed, the settings the technique
  ignores, with the reason in their help. *Expert* adds **Finish**, MeshLab's
  remeshing of the finished surface under any technique. A setting changed away from the technique's default shows
  at any level, tagged with the level that holds it, so a level never hides
  something that is set. The line under the steps says what the levels above
  would add ("6 more at Standard, 4 at Advanced, 1 at Expert").
- **The steps, in the order a surface is made:** *Annotations* (what the cell
  was traced with: "1,927 discs and 1,269 traced outlines", and a warning when
  the technique draws traced outlines as discs, as every disc technique does;
  for a cell with traced outlines, *Traced outlines: As outlines | As discs*, the
  way the panel's technique draws them marked. The other sets the panel as the
  Technique list does, and Apply builds it: as outlines is Hybrid (a cell with
  discs too) or Closed curve (outlines alone), at the Outline detail a load gives
  the cell; as discs is your startup default when it is Voxel remesh, Original
  or Tube, else Voxel remesh. Since 2.151.0),
  *Technique* (the family list, which sets the panel for Apply rather than applying
  at once),
  *Detail and fit*, *Connection*, *Triangles and finishing*, and *View*. A step
  with nothing to show at the level folds away.
- **The foot:** the cost chip and the note on what Apply would do ("matches
  c262", "1 of 2 differ"; it was never shown before 2.56.0), the two per-cell
  buttons **Remember** and **Reset to default** with **More ▾** beside them (the
  render speeds Fast, Recommended and Best, Defaults, technique defaults, the
  startup default, Attach and Remove attached render, Rebuild all), and at the
  bottom the group **Apply changes to…** (since 2.192.0): **this cell** (the one
  open in the panel), **all cells**, **selected cells** (their sel box ticked in
  the cell list) and **visible cells** (their eye open). Each names how many
  cells it would build and is greyed out when there are none.

**A render of a cell's own: Remember and Reset.** A cell's *default* render is
the one loading gives it when nothing is kept for it: the render attached to it
on the server if there is one, else this browser's startup default (Voxel remesh
unless you set one), seeded for its annotations (Hybrid for a cell with discs and
traced outlines, Closed curve for one traced only in outlines). A cell drawn
with anything else is marked **◆**; its hover names what differs ("Its own
render: Technique, Join gaps µm"). **Remember for c262** keeps the render the
ticked cells are drawn with now, and every later load of them starts from it:
before an attached render and the startup default. Apply first to remember what
the panel says. **Reset to default** forgets what is remembered for the ticked
cells and rebuilds each with its default. A cell drawn with other settings
because the asked ones failed shows *auto* instead of ◆ (*When a render fails*,
below). Remembered renders are kept per volume and ID, since an ID is numbered
per volume. Since 2.125.0 they are kept on the server under your sign-in, as the
named renders and Looks are (2.119.0): a cell remembered on one computer loads
with that render on every computer you sign in on, and Reset forgets it on all
of them. A cell loaded while the page is still starting waits up to 3 s for the
server's copy. The renders a browser remembered before 2.125.0 join the server's
the first time it meets your sign-in (a cell both remember keeps the server's).
With nobody signed in they stay in the browser, as before.

**Several renders for one cell: the Render list** (2.114.0). An open cell's second
line has a **Render** dropdown beside its Look (each on a line of its own when the
list is narrow), and the cell's right-click menu has the same list under **Renders**.
It offers the cell's **Default**, its **Remembered** render when that is not the
default, and the renders saved for it under names of your own: a fine soma to look
at and a coarse one to export, for example. Choosing one draws the cell with it at
once. **Save this render as…** keeps the render the cell is drawn with now under a
name (a name it already has replaces that one), and the list names the render the
cell is drawn with, or says *Unsaved render*. **Rename** and **Delete** act on the
named render the cell is drawn with. A cell keeps up to 30 named renders, by volume
and ID. Since 2.119.0 they are kept on the server under your sign-in, so every
computer you sign in on has them: a render saved on one is in the list on another
at its next start, or when you come back to its tab, and a delete or rename on one
reaches the others. A change made while the server cannot be reached, or while your
sign-in has run out, is kept in this browser (the status line says so) and sent at
the next start that reaches the server under your sign-in, merged with what your other
computers changed meanwhile. Since 2.131.0 a render deleted that way stays deleted
rather than coming back; one changed on another computer meanwhile keeps that change,
and one deleted there stays deleted unless you changed it here. The same holds for
Looks and Remembered renders. Since 2.142.0 two tabs of one browser keep each other's
changes too: a render saved, renamed or deleted in one tab is in the other's lists at
once, and neither tab's send undoes a change the other has not sent yet. The browser keeps a copy (Settings → this browser's saved items
lists it as *Named renders*; cleared, it comes back from the server at the next
start). The first time a browser meets your sign-in, the renders it kept before
2.119.0 join those on the server, a name once (the later save when both have it).
With nobody signed in, they stay in the browser, as before. They are not in a
workspace or a saved session (those keep the render each cell is drawn with). Choosing one changes nothing that is remembered: the
cell loads as before, with its Remembered render if it has one. To load it with a
named render, choose it, then **Remember**.

**Load render settings** (2.185.0). A cell's right-click menu (its row, its rail chip,
its surface in the 3D render) has **Load render settings**: the render that cell is
drawn with now, its technique and every option, goes into the Render settings panel,
which opens (or, in its own window, comes to the front). Nothing is built, and the cell
open in the list and the ticked (selected) cells stay as they were, so **Apply** then
draws the selected cells with that render; the status line names the cell and the cells
Apply would draw, or says to select some. It is the one-click form of opening a cell in
the list, which also writes its render into the panel. What goes in is what the cell
is drawn with: a cell marked *auto* gives the render it fell back to (the status line
says its asked render failed), a cell marked ◆ its remembered render unless it was
changed since, a webKnossos cell its own render as for any other. Options set away from
the technique's defaults show at any level, Basic included, tagged with the level that
holds them. It is not in a Render compare pane's menu: each layer has its own options
panel and its own list of saved renders there.

**A saved render in Render compare** (2.148.0). A layer's technique list, in the
editor its chip opens, has a **Saved for c943** group under the techniques: the
renders saved for the layer's cell under names, and its Remembered render when that is
not the default. Picking one gives the layer that render's options, Voxel size and
all, and **Compare** builds it. While its options stay the same the layer is called
by the render's name, on its chip and in its editor; change one of them and it is
called by its technique again. Rename or delete a render in the cell's Render list and
the layers follow. A saved Screened Poisson is greyed out where the server has no
MeshLab.

A reload, a Restore and an opened workspace bring each cell back with the render it
was saved with. Before 2.77.0 they seeded Voxel remesh, Original and Tube again on
a cell with traced outlines, so one chosen on such a cell came back as Hybrid or
Closed curve every time. A session or workspace saved before 2.77.0 does not say
which cells had outlines when it was saved, so it is seeded as before once, and
saved with the mark from then on. A cell traced in Viking since it was saved, under
a disc technique, is still seeded for its outlines, with a note.

**Most accurate.** At the Expert level a **Most accurate** button sits at the
panel's foot, under Remember and Reset to default. It sets every render option
for the surface closest to the annotations, whatever it costs: Screened Poisson,
Fit α 32, the automatic Detail with no Face cap, Bridge skips 1 µm and Follow
links 5 µm, and nothing that moves an annotation or smooths the surface (Smooth
discs, Smooth outlines, Smooth surface, Curve links and Tube depth 0, Finish
none). Clip IPL is left as it is; **Apply** builds it. While the panel is set to
it the button reads **Most accurate ✓**. On RC1 c9025, a cell traced in 2,634
outlines, it lies 0.018 µm from the outlines on average, in one piece, with no
outline more than 0.25 µm off; Closed curve at Outline detail 0.035 µm lies
0.041 µm off and leaves 285 outlines more than 0.25 µm off, because it smooths
its raster across three sections before it draws the surface. Closed curve with
**Outline blur** none (Expert, 2.74.0) draws the raster as traced and lies closer
still, 0.012 µm with no outline more than 0.25 µm off, at the price of a step at
every section and every pixel (*Outline blur*, under *Averaging out the
staircase*); Most accurate is the closest smooth surface. To compare a
surface with the outlines as they were traced, set the cell's Annotation
wireframe **Averaging** to 0 (it then reads "as annotated"): at its default
0.5 × r the wireframe's rings are themselves averaged along Z.

**Render speed: Fast, Recommended and Best.** The top of **More ▾** (2.79.0)
sets every render option for one of three speeds, at any level. As with Most
accurate, Clip IPL is left as it is, **Apply** builds it, and the entry the panel
is set to reads with a ✓. All three are Closed curve with Join gaps 5 µm, at
three Outline detail sizes:

| Speed | Outline detail | Outline blur | Measured on RPC1 c262 and Inferior c4555 |
|---|---|---|---|
| **Fast** | 0.25 µm (1 µm for a blood vessel) | none | 6 to 9 s, 0.07 to 0.10 µm from the annotations, one body each |
| **Recommended** | 0.1 µm | across 3 sections (the default) | 11 to 12 s, 0.05 to 0.09 µm, one body each, smooth |
| **Best** | 0.05 µm | none | 25 to 32 s, 1.4 to 2 million triangles, one body each |

**By kind of cell (2.97.0).** Each speed is kept three times over, one for
each kind of cell, read from the cell's own annotations: **discs only**, **discs
and outlines** (traced closed curves or polygons beside discs), and **outlines
only**. The heading of the speeds in **More ▾** names the kind of the ticked
cells. With cells of more than one kind ticked it says *each cell's kind*, and
**Apply** builds each one with the speed set for its own kind. Render compare's
options use the kind of the cell compared. All nine start as the table above, so
nothing changes until a site admin sets one: Settings → **Render speeds** shows
the table for everyone, and a site admin's **Change speeds** puts a **Use the
render panel's** button in each box. It takes what the 3D render's options say
then (never Clip IPL or the other view options), for everyone, at once. A
speed set this way is marked ◆, with who set it and when in its hover, and ↺ puts
the shipped one back. Every change is listed under the table. The library, the
API and `sbfsem-measure --technique fast` keep the shipped speeds.

They were picked by the render defaults sweep (2026-12-12) from 162 builds of
its first stage, with no failures. The sweep turned each knob alone on
two cells, RPC1 c262 (discs and traced outlines) and Inferior c4555 (discs
only). On the same two cells Voxel remesh, the app's default, took 12 to 15 s
and lay 0.18 to 0.26 µm from the annotations, with 75 to 81 % of its surface
outside them. None of its knobs alone brought it more than 7 % closer.

- **Fast**: without the blur, a thin cell keeps its processes at 0.25 µm. RC2
  c5587 (575 discs) is one body 0.12 µm off in 0.3 s; with the blur it lost most
  of itself. The RC2 blood vessel c1 (5,923 discs and 15,834 outlines) builds
  at 1 µm in 14 s, as 14 bodies; Voxel remesh did not finish it in 17
  minutes. Each section's outline stands through its section, with a step at
  the next.
- **Recommended** is the knee on c262: 0.25, 0.15, 0.1 and 0.05 µm lie 0.168,
  0.075, 0.054 and 0.035 µm off, at 8, 10, 12 and 25 s. On c4555 it is flat from
  0.15 µm.
- **Best** draws each outline as traced, with a step at every section. The sweep
  built 0.05 µm only with the blur, 0.035 and 0.088 µm off. Without it (2.74.0's
  measurements) c262's traced outlines come from 0.034 to 0.017 µm off, as close
  as Most accurate's Screened Poisson (0.018 µm), which took 149 s and drew 2
  bodies.

What they rest on: two cells for Closed curve's knobs, none of them traced
only; no combination of knobs built together; the sweep's validation cells not
yet built.

### Named viewpoints

**XY1**, **XY2**, **XZ1**, **XZ2**, **YZ1**, **YZ2** and **3D** sit next to
Reset view and look down one volume axis each with a fixed up vector, so a
cell photographed from "XZ1" today matches one photographed from "XZ1" next
month. The letters are the plane you see; **1** is that plane from the
positive end of the third axis, **2** the same plane from behind, mirrored
left to right:

| Button | Looking from | Right | Up |
|---|---|---|---|
| XY1 | +Z (the section plane, face on) | +X | +Y |
| XY2 | −Z | −X | +Y |
| XZ1 | −Y | +X | +Z |
| XZ2 | +Y | −X | +Z |
| YZ1 | +X | +Y | +Z |
| YZ2 | −X | −Y | +Z |
| 3D | the oblique direction Reset view uses | | +Z |

XY1, XY2, XZ (now XZ1), YZ (now YZ1) and 3D are MATLAB RenderApp's buttons
(`view(2)`, `view(0,-90)`, `view(0,0)`, `view(90,0)`, `view(3)`); XZ2 and YZ2
are new.

**A viewpoint button turns the view; it does not pull back.** Whatever is in
the middle of the picture stays there at the size it had: the camera swings
about the point on the view axis at the median depth of the surface in the
middle 70 % of the picture, and keeps its distance to it. Several buttons in a
row, with nothing moved in between, turn about the same point at the same
distance. Only **Reset view** frames the whole scene — so for the whole cell
along an axis, press Reset view and then the button. (The **2D** checkbox,
which looks down Z, follows the same rule.)

### View cube

The cube in the top-right corner of the 3D view, after the ViewCube in
Autodesk Fusion 360, stays where it is and turns with the view, so it always
shows which way the volume's axes run. Its faces are labeled with the axis
each one faces (**+X**, **−Y**, **+Z** …), and an X/Y/Z tripod in the axes'
colors runs from the corner nearest the volume's origin. **View cube** in the
toolbar, beside Axes, shows or hides it, here and in Render compare (on by
default; kept with the session).

- **Double-click a face** to look straight down that axis. The first double-click
  turns the view the least way that brings the face to the front, so the picture
  keeps the roll it had; **a second double-click on the same face squares it**, its
  up snapped to the nearest axis (since 2.196.0). Squared, the six faces are the
  six viewpoint buttons exactly, with the same up: +Z is XY1, −Z XY2, −Y XZ1, +Y
  XZ2, +X YZ1, −X YZ2.
- **Double-click an edge** for the 45° view between its two faces, and **a
  corner** for the view between three (the isometric view: 45° round,
  35.3° up).
  Edges and corners keep Z as upright as the view allows. The band along each
  edge of a face, a fifth of its width, is that edge, and the square where two
  bands meet is that corner. The part under the pointer lights up blue, and
  its name shows under the cube.
- **Drag the cube** to orbit, as a drag on the render does: about a quarter
  turn for the cube's own width.
- **The house** (top left, on hover) is Reset view.
- **Looking straight at a face**, four triangles around the cube turn to the
  face beside it on that side of the screen, and the two curved arrows at
  the top right turn the picture a quarter clockwise or counterclockwise.
  These take a single click.

A single click on the cube itself does nothing; turning takes a double-click,
so a click that was meant for the render never turns the view. Each turn
glides there, longer the further it goes (up to 0.6 s; at once with reduced
motion on), and pivots like a viewpoint button: what is in the middle of the
picture stays there at the size it had, and turns in a row, with nothing
moved in between, keep the same pivot. With a pivot point set (see
[Where a turn pivots](#where-a-turn-pivots-and-choosing-the-point)), the cube's
turns and the viewpoint buttons swing about that point instead, and it stays
where it is on the screen. Every turn and every drag is one
undo step. Under **Flip Z** the face on top is the volume's −Z and the
tripod's Z runs down, as the Axes helper's does. Flip Z draws the cells upside down
where they are: the camera keeps its direction and moves with the mirror, so the
level of the pivot point (or of the middle of the view, with none) stays where it
was on the screen (before 2.44.0 the cell was mirrored about the volume's section 0
and left the picture). The cube is drawn over the
render, not in it. **Render compare** has
the same cube in its top-right corner, turning every pane (see *Render compare*).

### An exact viewpoint

The Viewpoint group takes **Az** and **El** in degrees, in MATLAB's
`view(az, el)` convention — azimuth measured from the −Y axis, elevation
above the XY plane — plus the camera distance in microns. Typing
`-37.5 / 30` reproduces MATLAB's default 3-D view exactly. **Read view**
copies whatever is on screen back into the boxes, so you can orbit to an
angle you like and write the numbers down.

### Axis limits

Type a box in microns and press **Crop**: the scene is clipped to it live
(six clipping planes, so it is instant and reversible), which is how you cut
a slab out of a dense field of processes. **Read** fills the boxes from the
current scene, **Clear** removes the crop, and **Hold** stops a cell loaded
or built from re-framing the camera you have set, a first load's framing and the
framing of a view that shows no cell alike (the crop itself stays until Clear either way).
Hold lasts only as long as the page: it is off whenever the page loads, and Undo and Redo
carry it, but a saved session, a Restore and a workspace leave it as the page has it (since
2.30.2). Saved with the session, a Hold ticked once came back on every later visit and left
each new cell off screen until Reset view (Temporal c162392, 2026-10-22). A box left blank in **Crop** is the scene's own
extent on that side, and a box left blank in **Set view** keeps the current
azimuth, elevation or distance.

### Materials and colormaps

**Material** is chosen per cell, in the cell's Surface section, and survives
the rebuild a settings change triggers. The eleven finishes each explain
themselves on hover; ten are physically based: *Standard* (the default), *Matte*
(no highlights; MATLAB's "dull"), *Plastic*, *Glossy* (tight wet highlights;
MATLAB's "shiny"), *Metal* (reflects the surroundings rather than showing
its own color in the highlights), *Velvet* (felt or fuzzy: a soft rim of
light where the surface turns away and no hard highlight), *Clay*, *Glass*
(transparent and refracting; slow with many cells), *Glow* (self-lit in the
cell color, for picking one cell out of a crowd) and *Faceted* (flat
shading, so every triangle shows — the way to judge a mesh's resolution).
The eleventh, *Unlit*, draws the cell in its own color with no light or shade
at all, a flat silhouette (the *Golgi* look below); the editor's *Unlit* box
gives any material that.
`→ all`, `→ selected` and `→ visible` beside the menu hand the finish to every
loaded cell, the cells whose sel box is ticked, or the cells shown (their eye open), and
*Edit…* opens it in the editor.

**The Materials group** in Display & context has a Material menu that works
like the Map menu: choosing a material gives it to the selected cells, or to
every cell when none is selected, and **Apply changes to…** under it (as at the foot of
Render settings) hands the current choice on: **this cell** (the one open in the panel),
**all cells**, **selected cells** (sel box ticked) or **visible cells** (eye open), each
with its count and greyed out with none. **The material editor** sits below it, under
*Edit materials…*. Pick a material, drag its properties — roughness, metalness,
highlight strength, clearcoat, sheen, glow, reflections, transmission,
refraction, iridescence, the sheen and highlight colors, flat shading, unlit — and
the selected cells (or every cell, when none is selected) preview it as you
go. *Save to library* stores it on the server under the name you give it;
the library is shared, so it appears on every user's Material menu (starred)
at once. Built-in presets cannot be overwritten or deleted, only copied;
your own entries can. *Apply changes to…* assigns the chosen
material without editing it.
**Colormap** applies to cells rendered with *Color by IPL depth*: pick a map
from the same 18 the MATLAB `RenderApp` offered, in the same order — Spectral
(the default there and here), Bone, CubicL, RdYlGn, Gray, Haxby, Hsv, Roma,
Batlow, Hawaii, Devon, AntiJet, Parula, RedBlue, Viridis, StepSeq, Ametrine
and Isolum, with the colors MATLAB itself produced — invert it, and set
**Levels** to quantize it into discrete bands — banding is what makes a depth
gradient read as strata rather than a wash. Ametrine and Isolum are the two
MATLAB marked as safe for red-green color blindness.
Changing any of them recolors in place, with no server round trip. **Show
colorbar** puts the legend in the corner of the viewport. With Levels at 64 or
fewer the bar is drawn as that many flat blocks, in the colors the surface is
painted in (at 4 levels, four blocks); above 64 the bands are narrower than a
pixel or two and it is a smooth sweep.

**Gradients of your own.** *Edit gradients…* under the Colormap controls
starts from any map on the menu — one of the MATLAB maps, sampled at nine
stops, or a saved gradient — and lets you drag each stop's position, recolor
it, add and remove stops, reverse the run and space the stops evenly, with
the depth-colored cells and the colorbar previewing as you go (opening the
editor changes nothing on screen: the first edit starts the preview, so the
exact MATLAB map stays on the cells until then). *Save to
library* stores it under a name on the server and selects it; it is then on
the Map menu (starred) for every user, sessions remember it, and *Delete*
takes a custom gradient away again. The MATLAB maps cannot be deleted.

### Scale bar

**Show scale bar** draws a micron bar in the bottom-left corner. Left on
auto it follows the zoom and rounds to a legible length (1, 2 or 5 times a
power of ten); type a **Length** to pin it. In a perspective view the scale
is the one in the plane through the orbit target — the plane you are looking
at — so what it measures is what is in focus.

### Volume context

**INL boundary** and **GCL boundary** draw the fitted boundary surfaces the
MATLAB app showed: the same smoothed fit through the layer's markers that
the IPL depth coloring uses. **Blood vessels** draws every traced vessel
(Viking structure type 3) in the volume. All three are context rather than
subject, so they never take part in framing the scene, never swallow a click,
and share one **Opacity** slider. Boundaries need a volume with boundary
markers (Inferior Monkey has them; Cped does not), and the vessels are
decimated hard server-side — vasculature is 880,000 triangles of smooth tube
that looks identical at 15%.

**Flatten IPL 1:1** (since 2.33.0, James Anderson's request) draws every cell
with its volume's INL and GCL flat. Each point's Z becomes its IPL depth,
measured as Settings → *IPL depth measured* says, times the volume's median IPL
thickness along the layers' normals (Inferior Monkey 27.66 µm, RC1 15.6, Temporal
23.8, Nasal 28.7, RC2 42.1), so the INL lies at Z = 0 and the GCL at that
thickness in every volume, and X/Y:Z stays 1:1: Z reads as depth from the INL in
µm. One number per volume, so cells of a volume share one axis; where a cell's
own IPL is thinner or thicker than the median it is squeezed or stretched by that
ratio. The boundary sheets lie flat at 0 and at the thickness, and the skeleton,
synapse markers and vessels follow. Rings, outlines, the annotation wireframe,
the Position shift arrows, manual moves, markers and a cell's Z range belong to
sections, so they are not drawn while the view is flattened. Monkey volumes have their GCL at smaller Z than their INL, so a monkey
cell is drawn the other way up when flattened (Flip Z turns it back). The note
under the box gives each volume's thickness; an export of a flattened cell is flattened too, its file name
ending `-ipl-flat-<µm>um` and its comments (OBJ, PLY, STL header, GLB extras,
DAE) saying what Z is. The pick readout gives the depth from the INL. It is off
in Cped, RPC1 and RPC2, which have no boundary markers. A workspace saved while it
is on opens flattened (since 2.77.0).

Since 2.124.0 a site admin chooses, per volume, how its IPL is laid flat (Settings →
Volume alignment): **Warp**, as above, or **Tilt**: the whole volume turned, rigid,
so the plane fitted through its INL and GCL markers is level, the INL's plane at
Z = 0. A tilt keeps every shape and length, and keeps what bends the boundaries have;
the tilts are Inferior Monkey 12.82°, Temporal 7.63°, Nasal 3.22°, RC2 0.45° and RC1
0.28°. Each cell is laid flat its own volume's way; the note gives each volume's way
(a tilt's angle and where its GCL plane lies), the readout under a tilt says *Z … µm
from the INL plane*, and a tilted export's name ends `-ipl-tilt-<°>deg`. Flatten
IPL is now kept per volume, as Flip Z is: a volume starts flattened where its admin
chose a way, otherwise off, and what you set on a volume is kept for it in this
browser, so switching volumes shows each one's own. Since 2.133.0 a site admin may also put a grid on a volume's
flattened IPL, which moves its cells up or down where the markers lay it flat wrong (Volume
alignment's *Grid*, below); the note names it, and the drawing alone changes: IPL depth is
measured from the markers as before.

**Mark damaged sections** (since 2.43.0) draws a thin magenta ring where each
cell crosses a damaged section of its volume. A damaged section is one the
volume's slice-to-volume registration was built without (Viking's
`NonStosSectionNumbers`). Viking's section-correction service lists them
(service 1.6.0 on), gives each one its own shift, fitted against the corrected
sections either side, and corrects no other section from it, so what an
annotation there shows is less sure. A solid ring, in the section's plane and
a little wider than the annotation, rings an annotation on a damaged section. A
dashed ring marks where a link between two of the cell's annotations skips over
one, at the link's place and width there: Inferior Monkey's 916 to 935 hold no
annotation at all, and c1178 crosses all twenty by three long links. The rings
are drawn over everything and never take a click. Each cell's **Registration**
section then has a line saying which it crosses ("Crosses 21 of
InferiorMonkey's 22 damaged sections: 915–935"), with the annotations and links
on each in its hover, or "No damaged sections listed for RC1" for a volume whose
set lists none (RC1's list arrives with its next rebuild under service 1.7.0).
On 2026-10-28 the service listed 66 for RC2 (792 among them), 39 for RPC2, 29 for
Cped, 23 for RPC1, 22 for Inferior Monkey and 2 for Temporal Monkey. Render
compare's panes draw the same rings, each from the copy it draws (a Difference
pane draws none). The marking is not drawn on the flattened IPL. It is off at
every page load and is not saved with the session; while it is off nothing is
asked for or drawn. A workspace saved with it on opens with it on (since 2.77.0).

### Placing volumes

Cells from different volumes share one scene, each in its own volume's
micron frame, so an RC1 cell and an Inferior Monkey cell land wherever their
coordinates put them, usually overlapping or far apart. With cells from two
or more volumes loaded (or one volume placed), **Volumes** appears under
Display & context with a block for every volume in view (since 2.89.0; it
held a move only, as **Volume offsets**, before):

- **Move** X, Y, Z in µm shifts the whole volume.
- **Turn and scale** opens three more rows. **Turn** X, Y, Z in degrees
  turns the volume about X, then Y, then Z, the fixed axes. **Scale** X, Y,
  Z stretches it along its own axes (1 is its own size; a negative scale
  mirrors that axis). **Anchor** is the point, in the volume's own µm, that
  both turn and scale about; **Center** puts it at the middle of the
  volume's cells in view, so a turn or a scale keeps them where they are,
  and changing the anchor never moves the volume.

A point `x` of the volume is drawn at `R · (S · (x − anchor)) + anchor + move`,
`S` the scale and `R` the turn. A value out of range (a move or anchor past
±1,000,000 µm, a turn past ±360°, a scale under 0.001 or over 1,000 in size)
is refused: the status line says why and the box goes back.

Any scale other than 1 is said on the view: a chip in its lower left reads
**scaled ×(1, 1, 1.4)** (for each scaled volume by name when they differ),
and the scale bar adds each scaled volume's own µm for its length
("10 µm · RC1 7.1 µm"). A mirrored volume is lit and faces the camera as
Flip Z draws one: a scale of −1 along Z draws what Flip Z draws.

**Side by side** lines the volumes up along X as they are turned and scaled,
centered on the first in Y and Z, with a gap of 15 % of the widest volume (at
least 5 µm); the first volume stays put. **Align selected somas** moves every
other volume so the soma of its selected cell sits on the soma of the first
selected cell, for overlaying cells of one type from different retinas.
**Reset** forgets your placements, so every volume in view goes back to its
own placement; ↺ beside a volume's name forgets yours for that one.

Placements are for display only, and move whole volumes, boundary sheets and
vessels included, never the data. Nothing is built again for one: a cell's
surface is the same surface, drawn somewhere else. The pick readout, the
Location ID, the Viking coordinates, every measurement, statistic and export
stay in each volume's own frame, and a jump to an annotation or a Viking
location lands on the placed cell. The Z range, the slice and the manual
moves' axes follow the volume as it is turned.

Where a placement comes from, first to last:

1. **Yours**: a volume you placed by hand is kept in this browser, in every
   tab, keyed by volume (Settings → Saved in this browser lists it as
   *Volume placements*). Its block says *yours*.
2. **Everyone's**: where a site admin placed the volume for everyone, in
   Settings → **Volume alignment** (below). Its block says *everyone's*.
   Settings → Volumes shows it in the Placement column, read-only.
3. Otherwise the volume is in its own frame.

**Who may place a volume**: the site's admins alone, since 2.113.0 (from
2.92.0 to 2.112.x a Reviewer on the volume in Viking could too). A volume's
Reviewers keep its other defaults in Settings → Volumes. For anyone else the
volume's block is a single line,
with no boxes, saying where it is drawn (its placement for everyone, or its
own frame), and a note under the blocks says why; **Side by side** and
**Align selected somas** show only when you may place every volume in view,
and the Volumes group is not shown at all when you may place none and none
is placed. A session, a visualization or a Render compare file that places a
volume you may not place leaves it where it is, and the status line says so
where that differs. A placement you set before you had the right, or that you
set on another account in the same browser, is kept but not drawn.

A session and a saved workspace keep the placement of every volume in view;
restoring one puts those back as yours and leaves other volumes as they
were (a session saved before 2.89.0 restores its offsets as moves). Render
compare draws each volume where the 3D render does, and its saved files
(Save…) keep the placements, which Open… puts back. A visualization saved
while its cell's volume is placed keeps the placement too; applying it places
the volume of each cell it is applied to, and the status line says so.

### Pictures and videos

Snapshot and **Video…** (and a Render compare pane's **Save picture**) were taken out in
2.192.0, at the user's word: the recording seldom worked, and a screen capture or a screen
recording of the window does the same.

Explanations are not printed on screen. Hover a control for about a second and
its help appears; move away and it goes. A quick skim across the bar never
opens one. A long explanation (the Pathway help is nearly 3,000 characters) opens
in two to four columns, as many as it takes to fit the window; only in a window
too small even for that does the panel scroll, and then you move onto it to
turn the wheel.

### Which controls each technique uses

Not every control applies to every technique, and the ones that do not are grayed
with a note rather than silently ignored (measured on c1178: the mesh is the
same, vertex for vertex, with the option changed). A control's hover help opens with
the techniques that use it ("Used by Screened Poisson, Closed curve and Hybrid."), a
line made from the same rules that show and gray it, so the two cannot disagree; under
a technique where it acts differently, the help ends with a paragraph on what it does
there, with numbers, and its movie is built under that technique (2.67.0).

| | Voxel remesh | Screened Poisson | Closed curve | Hybrid | Original | Tube |
|---|---|---|---|---|---|---|
| Passes | yes (Taubin) | **ignored**: Fit α sets how closely it follows the annotations | **ignored**: Smooth surface µm smooths it | yes (Taubin) | yes (MATLAB's Laplacian) | **ignored**: MATLAB never smoothed curveToMesh |
| Order | yes | **ignored** | **ignored** | yes | yes | **ignored**: nothing is smoothed, so both orders build the same surface (2.67.0) |
| Decimate | yes | **ignored**: use its Face cap | **ignored**: use Outline detail | yes | yes | yes |
| Envelope σ, Join gaps µm, Detail µm, Face cap, Junction fillet, Exact tubes ° | yes | — | — | yes: its discs, and the one field | — | — |
| Tube depth µm | yes | yes: its disc links | yes: its disc links | yes: its discs | **ignored** | **ignored** |
| Outline detail | — | — | yes | yes: its traced outlines' raster | — | — |
| Smooth discs ×r | yes | yes | yes | yes | yes | yes |
| Smooth outlines µm | — | yes | yes | yes: its traced outlines | — | — |
| Smooth surface µm | yes | yes | yes | yes | yes | yes: its only smoothing |
| Curve links µm | — | yes | yes | — | — | — |
| Join gaps µm (Closed curve's) | — | — | yes | — | — | — |
| Outline blur (Expert) | — | — | yes | — (its outlines join the one field as the box draws them) | — | — |
| Bridge skips µm, Follow links µm | — | yes: where its lids go, and a disc link's circles | yes | yes: its traced outlines and their links | — | — |
| Detail µm, Fit α, Face cap (Screened Poisson's) | — | yes | — | — | — | — |
| Finish (MeshLab) | yes | yes | yes | yes | yes | yes |

A control the technique ignores also counts as unchanged: picking the technique a
cell already has, or **Defaults**, says *Those cells already use these settings*
instead of rebuilding an identical surface.

The library's pathways can gray controls too: under **Ultraliser** (the library
and the API only, since 2.57.0), **Passes** and **Order** are ignored in every
method, because Ultraliser smooths the surface itself.

### The three stages, and what can be reordered

Building a mesh is three stages, and only the last two can swap:

1. **Generation** — rings are laid around the centerline. **Adaptive rings**
   belongs here. It is not a post-process and cannot be reordered: everything
   after it works on the mesh it produced.
2. **Smoothing** — Taubin, Legacy, or none.
3. **Decimation**.

**Order** swaps 2 and 3. Smoothing first works on the full-resolution mesh and
gives a much better surface; decimating first is cheaper because the smoother
then has fewer vertices to move. Measured on c1178 at 30% decimation: **26°**
soma faceting smoothing first against **53°** decimating first. Smooth first is
the default for that reason.

### The cell list

The left panel can be **widened**: drag the thin handle between it and the
viewport (double-click the handle to go back to the 300 px minimum); the
width is kept per browser, and everything in the panel — rows, search,
buttons — takes the extra room. In a window 720 px wide or less the panel is a
fixed 220 px, the handle is not there, and the render takes the rest; at 480 px
or less the panel sits above the render instead. A shut row is one line: chevron, eye, color
swatch, cell number, a two-letter volume tag (`im`, `tm`, `nm`, `cp`, `rc1`,
`rc2`, `rpc1`, `rpc2`), refresh, the selection box and unload. Opening a row
adds a second line with the volume spelled out, the technique the cell is
rendered with, and its label. The accent rail follows the tree: it runs
beside the open row's header, steps in beside the section heads, and steps
in again beside an open section's controls. Beside the **Loaded** heading
(or just under it, in a narrow sidebar): **Select all**, **Select none**,
**More ▸** (the quick picks, under *Showing and selecting cells*), the ↻ button (**Refresh all cached renders** — re-fetch every loaded cell from
Viking and rebuild it), and **Clear all cells** (unload everything; Undo
brings them back). The heading and these controls stay at the top of the
sidebar while a long list scrolls under them. The selection count sits
centered under the list.

### Pathway

**The app no longer shows Pathway (2.57.0): the technique picker sets it**, and
the six techniques use three pathways: Voxel remesh, Original and, for a blood
vessel's Hybrid, Adaptive ring + Taubin. The rest of this section describes
every pathway the library and the API build, the retired ones included; the
render options show only the knobs of the six.

**Pathway** selects how the surface is built and finished. **Voxel remesh**
(the one-surface pathway, below) is the app's default for a fresh browser;
**Voxel remesh orig** is the piece-assembled pathway it grew out of. **Original** reproduces MATLAB
exactly and stays the default of the Python library and the bare mesh API, so
the port remains parity-first.

**Defaults are per technique.** Each technique has its own best parameters,
so "Defaults to selected/all" (in the **More ▾** menu at the end of the
strip) keeps the Method + Pathway you are on and resets only its knobs — to
your own saved values for that technique if you have any, to the recommended
ones otherwise. **Save technique defaults** remembers the current parameters
as yours for the current technique (in this browser); **Forget saved
defaults** discards them. Picking a technique in the render options' Technique
loads that technique's defaults the same way.

Two further levels of preference stack on top. **Set as startup default**
makes the current technique *and* parameters what this browser opens with —
and therefore what newly loaded cells start from — instead of the app
default (Voxel remesh); **Clear startup default** reverts. That preference
lives in the browser. **Attach render to selected cell(s)** goes one step
further and saves each selected cell's current render settings to that cell
*on the server*: from then on, loading the cell — in any browser, by anyone
— starts it with its attached settings (re-attach any time to update them,
**Remove attached render** to detach). When both exist, a cell's attached
render wins over the startup default. The precedence, most specific first:
a restored session's per-cell settings, then the cell's attached render,
then the browser's startup default, then the app default.

The **More ▾** menu also holds the set-and-forget controls: **Order**
(smooth/decimate order), **Clip IPL** (server-side depth cut), the wrap
pathway's insurance knobs (Reject σ, Refits), and **Rebuild all**. The strip
itself stays one row of the knobs that actually get turned.

Measured on c1178 — soma faceting is the mean angle between neighboring
faces (whole-cell volumes are not compared here: the per-segment meshes
overlap, so their summed volume double-counts shared regions on every
pathway):

| pathway | faces | soma faceting | build |
|---|---|---|---|
| Original (MATLAB) | 193,280 | 37.1° | 3.5 s |
| Adaptive ring + Taubin | 407,370 | 20.3° | 4 s |
| Voxel remesh orig | 635,408 | **3.8°** | 5 s |

**Voxel remesh orig** rebuilds each thick segment from a signed distance field and
runs marching cubes over it, so the tessellation is set by the grid rather than
by the ring count. It is the only pathway that makes a soma actually round —
soma faceting measures ~3° against 34–37° on the other pathways.

**The field reads each annotation the way the annotator drew it: a disc in its
section plane, not a sphere.** Where consecutive annotations sit closer than
their own radii — 99% of the pairs inside a soma, traced section by section —
the surface is *lofted* through the discs, interpolating center and radius
between sections and capping flat where a run ends. Where annotations are far
apart relative to their radii (a dendrite), a swept round cone is the honest
reading and a capsule field is used. The choice is per consecutive pair, so a
segment running dendrite → soma → dendrite gets both, welded seamlessly.

An earlier version of this pathway used capsules everywhere, which turned
every soma disc into a full sphere bulging a radius above and below its
section — the union of wandering spheres looked like an amoeba. The loft field
instead reconstructs a cylinder, a sphere-of-discs and a lofted cone to within
1% of their true volumes, and a soma body ends at its annotated sections. The
loft applies only at soma scale (discs ≥ 1.5 µm): retinal dendrites run mostly
in-plane, where the honest reading of a dense annotation path is the swept
capsule the tube builders already use, and at dendrite radii a capsule's bulge
is invisible anyway. Tubes that attach to a lofted body do so at their thin
end's radius rather than capping the soma end with a duplicate ball.

**Envelope σ** (Voxel remesh, Voxel remesh orig and Ultraliser, which build their
thick bodies from these disc-loft fields; under Wrap it smooths only the lofted
pieces Wrap adds around its cube-fit bodies, and most of a Wrap surface does not
move with it) is the control that turns the literal disc stack into the smooth outer surface the tissue actually has. It is the
standard deviation, in microns, of a Gaussian applied to the distance field
before the surface is extracted — **per 5 µm of body radius**: annotators hold
one circle size for a dozen sections and then jump, so a 10 µm soma carries
~2 µm "wedding-cake" radius steps where a thin trunk carries fractions of a
micron, and the smoothing scales to match (c1178's 10.9 µm soma gets ~1.1 µm
at the default 0.5). Set it to 0 to see the literal annotations — every disc
edge and terrace, exactly as drawn. Past ~1 it starts to soften genuine small
features; at 2 thin attachments visibly detach, which is why the control stops
there.

The candidate techniques for "wrap messy geometry in a smooth outer surface"
were alpha wrapping, Poisson reconstruction, shrink-wrap projection, and
volumetric smoothing. The first three exist to *recover* a field from triangle
soup or point clouds; this pathway already owns an exact distance field, so
smoothing it directly is both the simplest and the most accurate option here.

An isolated soma-scale annotation whose neighbors are too far away for a loft
becomes a **lens** — its disc extruded half a typical section step — rather
than a sphere, so a single fat annotation no longer puts a ball on a soma.

**One field per fat cluster, not per segment.** A soma is not one segment:
the segmentation walks branches, so a soma's annotations are spread over
several rows (c1178's spans four). Every annotation at least 1.5 µm across,
anywhere in the cell, is clustered — adjacency in a row or overlapping in
space joins them — and each cluster gets exactly one distance field and one
marching-cubes pass. That is what makes a soma **one body**: no
interpenetrating per-segment shells, no flat "loaf" caps where a segmentation
row happened to end mid-soma. Everything thinner renders with the tube
builders (their sub-micron facets are invisible), each thin stretch anchored
one annotation deep into the envelope so it visibly connects. Tube ends are
capped on this pathway, so no open pipes. A single grid over a whole cell is
still not an option — the soma is 62× the radius of the thinnest dendrite —
but a cluster grid is a ~30 µm box at half a micron per voxel, which is why
this pathway is now also the fastest of the three on soma-heavy cells.

**Join gaps µm** (every pathway that assembles pieces: Voxel remesh orig, Wrap, Voxel
remesh, Convolution surface and Ultraliser; Original and Adaptive have none to
tie) keeps one cell one visual body. The
pieces these pathways assemble — cluster envelopes, rescue lofts, tubes —
connect only where their surfaces actually meet, and three things break that:
a rescued stretch's boundary pair goes unrendered, a tube's anchor can land
outside a surface the Envelope σ pulled inward, and Viking itself holds
same-cell branches nobody ever linked (c1178 has seven unlinked annotation
components; its arbor floated 3.3 µm from its soma). After assembly, any
remaining gap up to this many microns (default 20) is closed with a thin
0.25 µm tie wire along the shortest surface-to-surface crossing — a tie
states connectivity, it has no girth of its own. Wider gaps stay honestly
open and are logged. Set 0 to see the raw detached pieces.

**Voxel remesh** answers a complaint the metric above cannot see. Every
pathway so far *assembles* a cell from pieces — one marching-cubes envelope
per soma-scale cluster, an explicit ring tube for each thin stretch, links,
tie wires — and concatenates them. Pieces connect only where their surfaces
happen to meet, so a dendrite leaving the soma is a tube whose capped end sits
inside the envelope: one visual body, but two shells, and a wireframe or a
translucent material shows the tube as a separate object pushed into the soma
(c106 in Temporal Monkey is 27 topological components on Voxel remesh orig). No
concatenation can be one surface.

Voxel remesh makes the cell **one field**. The cluster and rescue fields
are exactly what Voxel remesh orig computes — lofted discs, Envelope σ, volume
compensation — kept as fields and resampled tricubically; every thin stretch
becomes a chain of exact round cones through its discs; links, stranded coins
and ties are stamped into the same field; and the union is contoured *once*,
on one whole-cell grid at dendrite resolution. Where a tube meets the soma the
two fields merge, so marching cubes emits a single connected sheet with a
crease along the true intersection curve. c106 comes out as **1 component**
(27 before), c1178 as 1 (299 before, with its four-row soma, rescue lofts and
the ties across Viking's seven unlinked components all in the same sheet).
The grid is never materialized: the field is evaluated in 32-voxel blocks
that some primitive's bounding box touches, each block is marched and
discarded, and blocks weld exactly along shared faces because they see the
same sample values there.

Its knobs show in the render options when the pathway is chosen. **Detail µm** is the
grid's voxel in microns; 0 (auto) takes two voxels across the thinnest 2 % of
the annotations' radii, never under 0.04 µm. Typed or not, it coarsens when
the raw sheet would exceed three times the face cap (at most 10 million
triangles, which is also the budget with no cap; it was 3 million until
2026-10-16) or the build would need more field evaluations than its budget
(60 million; 20 per triangle of a raw budget over 3 million, so 200 million at
10 million). Halving it is ~4× the triangles
and 3–4× the time; the deviation from the annotations barely moves (c106:
0.092 µm at 0.05 and at 0.10). **Face cap** decimates the smoothed sheet to
this many triangles (default 400,000; 0 keeps all): a uniform grid spends
triangles evenly, and quadric decimation takes them back off the flat soma
while keeping the thin arbor. **Junction fillet** rounds every place two
bodies meet with a smooth minimum of that radius; 0 is the exact union. Above
0 it also webs together surfaces of the same cell that pass within that
distance, and the fillet counts as unsupported surface in the metric.
Envelope σ and Join gaps apply as on Voxel remesh orig.

Measured with `sbfsem-measure` (which now also reports the exterior-only
deviations, see below):

| cell | pathway | components | faces | build | peak MB | mean dev | hidden area | exterior surface | exterior rims |
|---|---|---|---|---|---|---|---|---|---|
| c106 (Temporal) | Voxel remesh orig | 27 | 19,036 | 0.3 s | 148 | 0.077 µm | 22 % | 0.077 µm | 0.139 µm |
| c106 (Temporal) | Voxel remesh | **1** | 323,256 | 2.3 s | 384 | 0.092 µm | 0.1 % | 0.088 µm | 0.123 µm |
| c1178 (Inferior) | Voxel remesh orig | 299 | 221,564 | 4.2 s | 282 | 0.247 µm | 36 % | 0.314 µm | 0.372 µm |
| c1178 (Inferior) | Voxel remesh | **1** | 400,000 | 5.8 s | 1,104 | 0.347 µm | 0 % | 0.371 µm | 0.482 µm |

**The raw deviation prefers the piece-assembled render, and much of that is
an artifact of the metric.** Surface buried inside the render itself — a
tube running on through the soma, a cap inside a parent tube — is invisible,
yet it sits among the annotations it is buried in and scores ~0 in the
surface direction; the assembled c106 hides 22 % of its area that way, the
c1178 assembly 36 %, the single sheet none. `sbfsem-measure` therefore
reports `ext` (surface the mesh does not enclose, by a signed ray-crossing
count) and `annext` (rims the mesh does not enclose) beside the raw columns,
with `hidden` as the buried share. On those, the two pathways are within the
metric's own resolution of each other on c106 (surface 0.077 vs 0.088 µm,
rims 0.139 vs 0.123 µm). On c1178 the exterior surface mean still favors
Voxel remesh orig by 0.06 µm — its assembly carries 17 % more exterior area, most
of it thick stray coins and tube caps sitting right on their annotations —
while per annotation Voxel remesh's surface is closer to the exterior disc
rims in every radius class (0.5–1 µm discs: 0.048 vs 0.106 µm; 1–1.5 µm:
0.093 vs 0.138 µm). The pooled `annext` there is dominated by c1178's 130
closed-curve annotations, which no disc pathway renders (Hybrid does).
Voxel remesh is not more faithful than Voxel remesh orig by this metric; it
renders the same geometry as one object, at 1.4–7× the build time and 2.6–4×
the memory. One reading does differ: a run of stacked discs whose centers
travel sideways farther than the run is tall (and farther than a disc
radius) is an oblique process seen section by section, not a body, and
Voxel remesh reads it as round cones where Voxel remesh orig still lofts it
into a slanted plate — the wedge with a shelf under it where c118's trunk
left its soma (now a round taper merging into the soma), and a 1.6 µm
process of c1178 running 14 µm horizontally. The disc metric prefers the
plate by a hair (c118 0.102 vs 0.108 µm), because it takes every circle for
a horizontal section of the body, which for an oblique process it is not.
Its cost scales with the arbor's surface area over the voxel
squared, and a huge cell is coarsened to the budgets (and says so in the
build log and `mesh.meta`) rather than refused.

**A finer Voxel remesh than the default** needs both a small Detail µm and a
Face cap that lets the raw sheet be that large, because the sheet may be only
three times the cap (the default 400,000 allows 1.2 million triangles): set the
Face cap to 0, or over a million, and type the voxel. The limit on the raw
sheet is 10 million triangles (3 million until 2026-10-16), and the evaluation
budget grows with it, because the triangle limit alone changed nothing — c1178
came out at 0.0745 µm instead of 0.076 µm, the same surface, as the evaluations
ran out first. Measured on Inferior c1178 (2,304 annotations, 4,090 µm² of
surface), `sbfsem-measure`, on a Mac that was also doing other work, so the times
are indicative; the mean deviation from the annotations is 0.59 µm at every row,
and the capped rows were measured again for 2.19.4 (2.19.3's in parentheses):

| Detail µm (used) | Face cap | raw → final faces | build | peak MB | field evaluations |
|---|---|---|---|---|---|
| auto (0.076), at the old limit | 0 | 2.13 M | 13 s | 1,256 | 45 M |
| 0.06 | 0 | 3.37 M | 19 s | 1,811 | 77 M |
| 0.05 | 0 | 4.85 M | 31 s | 2,467 | 120 M |
| 0.045 | 0 | 6.00 M | 40 s | 2,971 | 157 M |
| 0.04 (0.0414, the limit's finest) | 0 | 7.10 M | 60 s | 3,467 | 194 M |
| 0.04 (0.053, a 6 M budget) | 2,000,000 | 4.3 M → 2.0 M | 26 s (71) | 2,249 (3,842) | 102 M |
| 0.045 | 5,000,000 | 6.0 M → 5.0 M | 42 s (54) | 2,658 (5,106) | 157 M |
| 0.04 (0.0414) | 3,400,000 | 7.1 M → 3.4 M | 45 s (78) | 3,135 (5,615) | 194 M |

Peak memory is about 310 MB plus 0.445 MB for every 1,000 raw triangles. A Face
cap of a million or less that decimates the sheet (a sheet over its cap) adds
about 0.37 MB more for every 1,000 raw triangles, because the decimator holds a
second copy. A cap over a million, the only kind that lets the sheet past 3
million, decimates it a chunk of up to a million raw triangles at a time since
2.19.4, the triangles along each cut locked so the chunks weld back exactly and
each chunk's share of the cap following the error its edges start with: the
decimator then holds one chunk, and the capped rows above peak under the 3,467 MB
of keeping every triangle. On the server the same builds take about half the
memory they did, 1.5 to 7 % slower, with the same deviation, creases and one
body (c1178 at 0.042 µm under 3.4 million 3,132 → 1,564 MB; at 0.07 µm under 1.2
million 1,401 → 815; c16137 at 0.04 µm under 1.2 million 1,473 → 823). Since
2.19.5 the raw sheet's own steps (the weld of the blocks, the tie step, the
smoothing, the join of the decimated chunks) hold no copies they do not need, and
the surface is the same to the bit: on the server c1178 at 0.042 µm under 3.4
million peaks at about 1,100 MB (1,450 in 2.19.4), uncapped at 954 (1,413), and at
0.07 µm under 1.2 million at 725 (819); what is left over the sheet is mostly
the decimator's own arrays. Since
2.19.2 the build gate weighs every Voxel remesh, Convolution and Ultraliser build
at least at the sheet it is sized to draw, the one the render estimate names:
before, a sheet under 3 million was weighed by the cell's annotations alone, and
RPC1 c430 at a Face cap of 1,460,000 (2,582 MB) and Inferior c1178 at 1,100,000
(2,535 MB) were weighed at 2,546 and 1,451 MB; now 3,869 and 2,978 (both caps
are over a million, so since 2.19.4 they decimate in chunks: c1178's peaks at
1,576 MB here and is weighed at 2,267). So the heaviest request the page can
make, a cap of 3.4 million or more on a cell that fills the 10 million, is about
3.1 GB on c1178 (5.6 before 2.19.4) and is weighed at 5.3 GB by the build gate
(8.5 before), which leaves the server's 9 GB build budget room for another build;
Ultraliser at the finest voxel peaked at 3,305 MB and 119 s (7.1 M faces), and
Convolution surface, whose evaluations are counted on another scale, gets finer
too (c1178 at a typed 0.06 µm: 0.152 µm, 561,000 faces, 24 s, 540 MB, against
0.245 µm, 215,000 faces, 19 s, 320 MB at the old limits). A finer voxel does not
bring the surface closer to the annotations; it brings more triangles on the
same surface.


**Convolution surface** is a published implicit-surface method for neuron
skeletons (*Robust quasi-uniform surface meshing of neuronal morphology using
line skeleton-based progressive convolution approximation*, Frontiers in
Neuroinformatics 2022, doi:10.3389/fninf.2022.953930). A finitely supported
quartic kernel, f(r) = (1 − r²/R²)² for r ≤ R, is integrated along every
skeleton segment with support R = 2d for a segment of radius d and a weight
λ = 15TR⁴ / 16(R² − d²)^{5/2}, which makes an infinitely long straight
neurite of radius d exactly the T iso-surface; the contributions of all
segments are summed and the surface is the level set of the sum. Because the
field superposes, branch points and the soma blend into crease-free
junctions — the c118 trunk leaves its soma as a smooth trumpet — where the
voxel pathways meet along an exact intersection curve. The same superposition
is its cost in fidelity: a soma's kernels reach two radii out, so the soma is
rounded over that distance and its flat annotated top becomes a dome above
the last disc, and neurite ends taper toward a point. The paper's meshing
(progressively deforming a sphere along the skeleton with remeshing) is not
reproduced; the field is contoured on the same block grid as Voxel remesh,
after merging our section-by-section samples into segments at least a
quarter of a kernel radius long (the paper's own elimination of trivial
segments, and what keeps a 150-disc soma from costing 150 kernels 8 µm
wide). Same-section jumps are still links at 0.75 µm and stranded discs
become spheres of their radius. **Kernel R/d** is the one knob (the paper's
value is 2); Detail µm, Face cap and Join gaps apply.

Kernel R/d stops at 2.5 in the panel (2.7.1). The weight is set for an infinitely
long neurite, so anything shorter than its kernel's reach sums to less than the
iso-value: ends taper, and a soma, about as tall as it is wide, shrinks as the
kernel widens. The mean distance from each annotation's rim to the surface, by R/d:

| cell | 1.6 | 2 | 2.5 | 3 | 4 |
|---|---|---|---|---|---|
| Temporal c118 | 0.177 µm | 0.209 | 0.389 | 0.735 | 1.225 (soma gone: 0 of 67 soma discs inside) |
| Temporal c106 | 0.261 | 0.290 | 0.348 | 0.433 | 1.029 (1 of 10 soma discs outside) |
| Inferior c16137 | 0.274 | 0.357 | 0.473 | 0.594 | 0.859 |
| Inferior c943 | 0.225 | 0.281 | 0.370 | 0.456 | 0.673 |

At mid-height of a stack of discs as tall as it is wide the field on its axis is
1.63 T at 2, 1.04 T at 2.5 and 0.78 T at 3, where nothing of it is left. 1.6 is closer
to the annotations than the paper's 2 on all four. The API and a page open from
before 2.7.1 can still ask for up to 4.

**Ultraliser (voxelized proxies)** follows the Blue Brain pipeline for
watertight neuron meshes (Abdellah et al., *Briefings in Bioinformatics*
2023, doi:10.1093/bib/bbac491): proxy geometry is voxelized — conservative
surface voxelization, then 2D flood filling per slice for the interior — into
an inside/outside grid, contoured with marching cubes or dual marching cubes,
and optimized by Laplacian smoothing with an inflate step ("to dampen the
shrinking effect on thin parts"), flat and dense coarsening, and normal
smoothing. Here the proxies are the same pieces Voxel remesh builds — round
cones through every thin annotation pair, the disc-loft fields for the soma
and thick stretches — binarized on the block grid (a voxelizer knows only
inside and outside, so the contour lands on the half-voxel staircase),
contoured with marching cubes, then smoothed by **Smoothing** iterations of
**Smooth λ** toward the neighbor mean followed by **Inflate** back out, and
coarsened to the Face cap by quadric decimation (standing in for the flat and
dense coarsening). **Soma proxy** *sphere* substitutes Ultraliser's own
starting soma, an icosphere of the mean radius (its pull toward the neurites
is not reproduced), so the skeleton-tool reading of our soma sections can be
seen; *discs* is our reading. Ultraliser's default resolution is 5 voxels per
micron (0.2 µm; set Detail µm to 0.2 to see it); the auto grid here is finer,
sized from the annotations. Dual marching cubes and the MeshFix-based
watertightness repair are not reproduced; the block grid's contour is
watertight by construction.

Measured against the annotations (`sbfsem-measure`):

| cell | pathway | components | faces | build | peak MB | mean dev | exterior surface | exterior rims |
|---|---|---|---|---|---|---|---|---|
| c106 | Voxel remesh | 1 | 323,256 | 2.0 s | 414 | 0.092 µm | 0.088 µm | 0.123 µm |
| c106 | Convolution surface | 1 | 125,108 | 3.2 s | 277 | 0.276 µm | 0.274 µm | 0.221 µm |
| c106 | Ultraliser | 1 | 323,256 | 2.3 s | 506 | 0.092 µm | 0.088 µm | 0.124 µm |
| c118 | Voxel remesh | 1 | 400,000 | 6.8 s | 1,117 | 0.108 µm | 0.112 µm | 0.110 µm |
| c118 | Convolution surface | 1 | 168,884 | 3.8 s | 331 | 0.199 µm | 0.195 µm | 0.262 µm |
| c118 | Ultraliser | 1 | 400,000 | 8.0 s | 1,080 | 0.109 µm | 0.113 µm | 0.119 µm |

Ultraliser reproduces Voxel remesh's solid to the metric's resolution (it
is the same union, binarized and smoothed back); what it adds is the ring
texture the section terraces leave in a binary grid, and what it removes is
the crease at junctions only as far as the smoothing reaches. The
convolution surface is two to three times farther from the annotations,
almost all of it the soma's rounding and the tapered ends; it is the pathway
to pick when a smooth, publication-style whole cell matters more than
fidelity to the discs.

**Ring detail** (Adaptive ring + Taubin and Wrap, whose thin tubes and fit input
are adaptive tubes) sets the target spacing between ring
vertices in microns (default 0.35, clamped to 8–128 vertices per ring). Note
that no ring setting can remove the tube methods' self-intersections: a swept
tube through a wandering soma path folds through itself by construction, which
is why the surface shows impossible interpenetrating planes there. The voxel
pathway is the structural fix for somas; adaptive rings makes the tubes'
facets finer, not their topology sound.

**Wrap (cube fit)** is an experimental fourth pathway. It takes the
adaptive tube mesh of each fat cluster and fits a smooth outer envelope
through its vertices: axis-aligned cubes are laid where the mesh has
vertices, each cube fits a local plane with outlier rejection (samples more
than **Reject σ** standard deviations from the fit lose their vote,
**Refits** times over), and the blended fit is extracted as a single outer
surface — interior fold walls are detected against the z-clamped capsule
union of the annotation path and never fitted, and that union is also the
fit's floor, so the wrap is never thinner than the tubes it wraps. **Cube
size** sets the resolution and **Blend** the neighborhood reach.

Since the honesty pass, samples that stray past the z-clamped capsule union
(the vertical-ring bulges a wandering soma stack sweeps below its lowest
section) lose their vote, and an isolated fat annotation is sampled as its
coin, never its ball — so the wrap now ends where the annotations end, the
same discipline as Voxel remesh orig.

**Recommended settings**, from a parameter sweep on c1178 (the metric is
surface more than 1.5 µm outside every annotated disc — lower is more
honest):

| Cube size | Blend | Reject σ | Refits | verdict |
|---|---|---|---|---|
| **0.4** | **2.0** | **2** | **2** | the defaults — best honesty per second |
| 0.4 | 1.6–1.8 | 2 | 2 | marginally tighter, worth trying on a messy soma |
| 0.4 | 3.5 | — | — | avoid: smears the fit outward (~4× the stray surface, +7% volume) |
| 0.3 | 2.5 | — | — | slower and no more honest than 0.4 |
| 0.6 | 2.5 | — | — | visibly coarser (p99 excess 1.2 µm vs 0.7) |

Reject σ (1.5–3) and Refits (1–3) barely move the result on clean cells;
they are insurance for noisy junction data, so leave them at 2/2 unless a
junction looks torn.

### Adaptive rings

Every ring got a fixed 10 vertices regardless of radius, so a 10.9 µm soma was
a 10-sided prism with 6.9 µm facets while a dendrite 62× thinner got the same
10 points. Adaptive rings scales the count with the local radius (8–128, target
~0.35 µm between vertices).

Measured on c1178, soma faceting — mean angle between neighboring faces:

| | roughness | volume |
|---|---|---|
| off, no smoothing | 42.1° | 100% |
| off, Taubin ×2 | 39.3° | 98% |
| **on**, no smoothing | 24.4° | 106% |
| **on, Taubin ×2** | **19.8°** | 105% |

Turning it off reproduces the MATLAB geometry exactly, which is what the parity
tests assert. The volume rising above 100% is not an error: a polygon inscribed
in a circle under-estimates its area, so more points converge on the true
volume from below.

### Smoothing

**Taubin** is the default. It alternates a shrinking pass with a slightly
larger re-expanding one, so it attenuates facets without collapsing the mesh —
98% of the volume survives two iterations.

**Legacy (MATLAB)** is matGeom's `smoothMesh`, exactly what the original did: a
full-weight Laplacian that discards **37% of the volume on its first pass and
96% by the tenth**, and pulls the seams between tube segments apart by microns
because the segments are separate connected components. It is kept for parity,
not because it is useful. MATLAB skipped it entirely for the tube method;
Taubin runs on both.

More passes cost almost nothing — It is close to
free: the vertex adjacency is built once and each pass is a single sparse
multiply, so ten iterations cost about 2% more than one.

**Decimate** keeps that share of the mesh's triangles and collapses the rest.
The shape barely changes — what shrinks is the download and how much your
graphics card has to draw. A 10,000-annotation cell is 829,000 triangles at
100% and 249,000 at 30%. Reach for it when a cell is slow to appear, or when
you are showing several at once.

**The expensive choice is the method itself, not smoothing.** Cylinder (Line3)
fits a tangent frame per annotation and aligns each ring by Nelder-Mead, which
is roughly 25× the work of Tube: 17 s against 0.6 s for an 11,000-annotation
cell locally, and about five times that on the server. The panel estimates the
build time for the selected cells and warns when it runs long.

**Outline detail** appears for the closed-curve method and sets the rasterization
resolution. 0.05 µm is the default and is already finer than the 0.07-0.09 µm
section spacing; 0.1 µm makes a large pedicle roughly four times lighter to load,
and 0.025 µm is rarely worth the payload. Loading a whole cell traced with
outlines, or picking Hybrid or Closed curve for it from the technique picker or
a Defaults button, uses 0.25 µm (1 µm for vessels). The server holds the raster
only where the outlines are (up to 300 million voxels) and refuses a surface of
more voxel faces than it can build in the memory it gives builds: Closed curve
may have up to 20 million where that memory holds them (production's 9,000 MB
holds 18.4 million for a cell traced with outlines, 15.1 million for one of
discs, 10 million with Join gaps on), Hybrid and the library 10 million (up to
19 million triangles, about 6.8 GB of mesh being built). A pixel too fine is
coarsened to the finest one that fits (RPC1 c2628 has 2.3 million faces at
0.05 µm and 6.8 million at 0.025 µm, which builds in half a minute, is 170 MB to
download and 0.6 GB in the tab). The limit was 3 million until 2026-10-16 and 10
million until 2.71.0. Either change is announced in the viewport's upper right.

**Expert** lists one more size, **0.0125 µm (expert)**, for the finest a whole
traced cell is worth (2.71.0, at the request of a user who found RC1 c9025 most
faithful at the finest size the list had). It is minutes of the server and most of
its memory: c9025 at 0.0125 µm is 13.4 million voxel faces and 18.9 million
triangles, built on production in 96 s with the service at 4.3 GB at its peak
(the estimate says 6.5 GB and 141 s), and a 340 MB download that adds about 1.6 GB to the
browser on a Mac (the tab 0.6 to 0.7 GB, the GPU 0.9 to 1.1 GB), with **Join gaps** off (at the app's 5 µm, joining its bodies keeps the 10 million faces and needs more memory than the server gives; the row under the controls offers *Join gaps off*). Apply asks first for any outline build estimated at more
than half the memory the server gives builds, saying what each needs and what the
server is building now; such a build waits until the server's other builds and the
machine itself have its memory free (a heavy build also waits for the machine, as
the progress card says, since other programs can run there), and renders asked for
while it runs wait for it. Build them when the server is quiet: late in the day, or
after asking the lab. A typed size below 0.0125 µm builds at any level wherever it
fits.

Since 2026-10-16 a size is typed into the box as well as picked from the list
beside it (the arrow): anything from 0.005 µm (the native pixel of the Temporal
and Nasal volumes, MATLAB's own was 0.01) to 1 µm; Enter or leaving the box sets
it, Escape or anything it cannot read puts the size back, and ArrowUp and
ArrowDown step through the named sizes. As the size changes, the cost chip at the
end of the row shows the server's estimate for the selected cells before anything
is built — "≈ 9.6 M tri · 3.6 GB · 1 min 14 s" is RPC1 c2628 at 0.025 µm:
triangles, the server's memory (the build plus sending it) and the production
server's seconds; the reasoning, cell by cell, is in its hover. It turns amber
past a minute, past half the memory the server gives builds (such a build waits
for the others and runs alone) or past 512 MB in the browser, and red past a
limit, naming the finest size that fits. Besides the voxels and the faces, the
page has a limit of its own: a cell may add at most 2.4 GB to the browser, the
tab's memory and its GPU's (about 27 million triangles at 90 bytes each,
measured on RC1 c9025's 18.9 million: the tab grew by 0.6 to 0.7 GB and Chrome's
GPU process by 0.9 to 1.1 GB, which on a Mac is the machine's memory too). Until
2.75.0 the page counted 60 bytes a triangle, the tab's alone, and kept each
vertex twice; until 2.71.0 the limit was 500 MB of JSON text, the longest string
Chrome parses, which the page has not read since it began collecting meshes as
binary (2.15.0). Apply,
loading a cell and Render compare build each cell at the finest size that fits
*that* cell, so a small cell keeps a size a large one cannot, and a notice names
each cell and its size; when every selected cell ends at one size the box shows
it. The estimate is made from the outlines without building (`docs/api.md`,
`render-estimate`): the voxels exactly, the faces from one raster of the cell at
0.1 µm (or its last build) scaled as 1 / size in the planes and 1 / size² between
sections, within 2 % on c2628, c16137 and RC1 c410; the first estimate of a cell
takes a few seconds, the next a fraction of one. A Hybrid under Voxel remesh or
Ultraliser on a cell with traced outlines is one surface, its outlines drawn into
the discs' whole-cell sheet (2.7.0), and since 2.20.2 its estimate is that sheet's:
the memory the server's build queue gives it, planned as the build plans it, and the
triangles the build keeps (its Face cap and the outlines' own). Before, it was the
two halves' prices added: RPC1 c2628 at the default settings showed about 1 GB
where its build needs 2.8 GB.

**Decimate** thins
the finished mesh, which is the other lever if a render is slow to transfer;
an export (OBJ, PLY, STL, GLB) takes the file and not the page's copy.

**Color by IPL depth** shades each vertex by its stratification depth: blue at
the INL border, red at the GCL border. **Clip IPL depth** cuts the mesh at a
depth fraction, keeping the ON or OFF side. Both need the volume to have cached
IPL boundary markers, and both measure depth as Settings says (*IPL depth
measured*): along the layers' normals unless it is switched to the column.

### Settings that will not build as set

Since 2.18.0 the render panel says so before Apply. The controls to change turn
black with red text, and a row at the top of the panel says why, cell by cell, and
lists what to change, best first. Each fix is a button that puts its settings into
the controls; nothing is built until Apply, and Apply as set still builds (see the
row's last line). The server answers it from the selected cells' estimates
(`render-estimate`, `docs/api.md`), worked out the way the build works them out,
without building:

- **Closed curve and Hybrid: an Outline detail past a limit** (the raster's voxels, its
  voxel faces, the server's memory, the browser's memory). **Outline detail** is marked; the first
  fix is the finest size that fits every selected cell (each cell's own is named).
  When the limit is the server's memory and **Join gaps** or the smoothing (Smooth
  discs, Smooth outlines) is on, each of which only adds memory, it is marked too, and
  the fix with it off names the finer size that then fits. Applied as set, each cell
  is built at the finest size that fits it, as before, and a notice says which (with
  *Leave it unbuilt* in Settings, as set, which the server refuses).
- **Voxel remesh and Hybrid's one field: a typed Detail µm the build would
  contour coarser.** The whole-cell grid's voxel is held to the raw triangles the
  **Face cap** allows (three for each one kept, at most 10 million), to the field
  evaluations those allow, and to 0.02 µm, the finest a build takes. **Detail µm** is
  marked, and **Face cap** when a larger cap would help. The fixes: the least Face
  cap that builds the voxel as typed (to 10,000 triangles), Face cap 0 (every triangle
  kept, the 10 million budget), and the Detail µm the cap holds the cell to, each
  with the raw triangles and the build's memory (about 310 MB plus 0.445 MB for every
  1,000 raw triangles, and 0.37 MB more under a cap, which keeps a second copy to
  decimate). When no cap reaches the typed voxel, the finest any budget allows is
  named. An automatic Detail µm (0) the cap holds coarser than the cell's annotations
  ask is not marked, since that is what the cap is for; the cost chip's hover says
  which cap would build it at theirs.

On 2026-10-20, for example: RPC1 c430 under the default Voxel remesh is built at
0.076 µm, where its annotations ask for 0.040 µm (the default cap allows 1.2 million
raw triangles; c430 has about 2,000 µm² of surface); Face cap 1,460,000 builds it at
0.040 µm (4.4 million raw triangles decimated to 1.46 million, about 3.9 GB) and Face
cap 0 too (all 4.4 million kept, about 2.3 GB, as nothing is decimated),
and the finest any budget allows it is 0.030 µm. Inferior c1178 is built at 0.120 µm
under the default cap and can go no finer than 0.042 µm, where it fills the 10 million.

### When a render fails

A render can fail because of its settings: it builds nothing (a disc technique on a
cell whose annotations no link joins, or Closed curve on annotations narrower than
about two voxels), the server refuses it (an outline raster too fine), the build runs
out of the server's memory, or it breaks. Since 2.26.0 what happens next is chosen in
*Settings → Your settings → Rendering*, under **When settings cannot build a cell** (until
2.86.0 a checkbox called *expert render mode*, renamed when the render options gained an
Expert level of their own, which means something else; a browser that had it on has
*Leave it unbuilt* chosen).

**Build it with settings that work (the default).** It builds the cell again
with the next of these that may draw it, and the cell keeps the first that does:

1. what mends that failure in the same technique: the Outline detail the server says
   fits, an Outline detail twice as coarse or the default Detail µm and Face cap after
   running out of memory, a finer Outline detail (0.05 µm) when an outline method built
   nothing;
2. the technique's defaults (the ones you saved for it, else the recommended);
3. Voxel remesh, the app's default;
4. Hybrid, for a cell with traced outlines;
5. Closed curve at 0.25 µm (1 µm for vessels), which draws every annotation, linked
   or not, as its own disc or outline in its section, then at 0.05 µm.

Disc techniques draw nothing from annotations no link joins, so 2 and 3 are skipped
for a disc technique on such a cell (measured on 2026-10-21: one disc, or three
unlinked, built 0 faces under every disc technique; Closed curve drew a disc of radius
0.85 µm at 0.25 µm, and one of 0.26 µm only at 0.05 µm). A notice in the upper right
names the settings used and why (*c62511 is drawn with Closed curve volume, Voxel
0.05 µm: Voxel remesh orig built nothing (1 annotation, no links)*), and its **Build
as I set it** builds the cell with its own settings once, which then fail and are
marked as below. The cell's row shows `auto`, its hover saying the same, and the
render panel shows what the cell is drawn with. The cell keeps these settings until
its annotations change in Viking: loaded or refreshed with new data, it is built as
asked again (and falls back again if that still fails). A reload, a restored session,
an opened workspace and Undo keep them too, with the `auto` mark, the reason and the
settings it asked for (since 2.60.0; before, a reload kept the settings it was drawn
with as though it had asked for them); restored after its annotations changed, it is
built as asked. Applying settings to it asks anew. Only when nothing draws it does the banner say so: *no technique could build a
surface from c62511 (1 annotation, no links); load it again (↻) once more of it is
traced*. A failure that is not the settings' (the network, a restart) is never
answered with other settings; the banner says to try again. Render compare builds its
panes as set either way.

**Leave it unbuilt and mark its settings: settings are built as set**, even when a cell cannot be built with them. The
cell is left without a surface and the banner says so; while the render panel holds
those settings for the selected cell, the controls to change are marked black with red
text, under any technique, and the row at the top of the panel lists the same ways to
fix it, best first: the technique (**Method**, **Pathway**) for a build that came back
empty or broke, **Outline detail** for an outline raster refused or out of memory, **Detail µm**
and **Face cap** for a whole-cell field out of memory. A fix puts its settings into the
controls, and Apply builds them.
How long the server takes to say so, on production: 2.7 to 3.1 s for a cell's first
answer (c430, c1178), 0.7 to 0.9 s for each new Detail µm or Face cap, and nothing for
an answer already given; the marks appear when it comes. Render compare's options
panel marks a layer's settings the same way, for the cell the picker names, and a
fix there changes that layer only (*Render compare*).

A build cut short by a restart of the server (every deploy restarts it) is no longer
reported as one that ran out of memory with advice to ask for a coarser setting
(c1178 at 0.05 µm on 2026-10-20, a 1.2 GB build): the page waits out the restart and
asks for it again.

### Hybrid is one surface

Until 2.7.0 Hybrid built its two halves apart, the traced outlines as a Closed curve
surface and the discs as a Cylinder build, and laid them side by side. They met
wherever the annotator switched from one to the other, and there each kept its own
sheet: on Inferior c1178 (130 traced outlines over its soma, 2,304 discs) the soma's
top, drawn with discs above the last traced section, was a closed shell sitting on
the traced soma's flat top, and the process leaving the soma's left end was a disc
tube laid over the end of the traced stub. Five sheets in all, one of them 6 % of
the surface hidden inside another.

Under **Voxel remesh** (and Ultraliser) the outline raster is now a field like the
discs' own (`unify._CurveLeaf`: the same smoothed occupancy whose 0.5 level the
outline half's surface was, read at every point of the whole-cell grid), and the
union is contoured once. c1178 at Voxel 0.1 µm:

| | sheets | triangles | hidden surface | creases per µm² | build | peak memory |
|---|---|---|---|---|---|---|
| before (two halves) | 5 | 829,988 | 6.1 % | 0.370 | 6.7 s | 1,048 MB |
| one surface | 1 | 829,988 | 0.2 % | 0.196 | 7.0 s | 1,399 MB |

The outline half's own triangle count is added to the Face cap, so the cell keeps the
detail the two halves had; the grid is sized so the discs keep the voxel they would
have had alone, and an automatic Detail µm is never coarser than the Outline detail.
The mean deviation from the annotations rises by 0.009 µm because the hidden surface,
which sat among the annotations and scored about 0, is gone; the exterior figure
(`ext`) is unchanged. Convolution sums kernels, which a raster has none of, and the
piece pathways have no field, so under those Hybrid is still the two halves side by
side. Only a Hybrid build of a cell with traced outlines under Voxel remesh or
Ultraliser is built again; every other stored surface is kept.

The one field is contoured at the discs' voxel, which is often finer than the Voxel
size the outlines were rasterized at, so it can weigh far more than either half
alone: RPC1 c2628 (26 discs, 3,978 outlines) at the default settings contours at
0.052 µm, draws 2.66 million raw triangles where its outline half alone is 312,412,
and peaks at 2,921 MB. Until 2.19.3 the build gate weighed it by its outline raster
and its disc annotations, 783 MB. It now plans the field as the build does (the disc
annotations' pieces and the outline raster at the build's Outline detail) and weighs
the disc half at least at the sheet that plan draws, with the raster on top: c2628
3,293 MB, and at Voxel 0.1 µm (4,254 MB measured) 4,762. Planning makes the outline
raster once per cell and size in the server's web process, 0.1 to 1.4 s at 0.25 µm
on the cells measured; a raster too large to make there (20 million voxels, or
900,000 exposed faces) is weighed at the 10 million raw triangles any budget allows.

### Why disc tubes come out fatter than traced outlines

On a cell traced partly with outlines and partly with discs, a process often looks
fatter where the annotator switched to discs. Inferior c1178's process leaving the
soma's left end measures 4.5 to 5.2 µm² in cross-section where it is traced as
outlines, and 8 to 10.6 µm² in the Voxel remesh tube that carries on through its
discs. Measured, in three parts:

- **A disc is not drawn too big.** Over 212 places in Temporal, Inferior, Cped and RC1
  cells where a traced outline links to a disc within three sections, the disc's
  radius is 0.85 times the outline's half-width (its minor semi-axis), at every
  tilt of the process from 15° to 83°. Annotators size a circle to the process's
  width, not to its slanted, elongated profile.
- **A disc says nothing about height.** A tube through discs is round. Traced
  outlines of processes running in the section plane are 0.48 to 0.70 times as tall
  as they are wide (median, 1,209 such strips in four volumes); c1178's stub is
  2.8 µm wide and 2.0 µm tall. Part of that is real flattening and part is that the
  grazing sections at a process's top and bottom are hard to trace, so the outline
  is itself a low estimate. Neither the discs nor the render can tell which.
- **A tube takes the outer edge of every wobble.** It is the union of round cones
  from each disc to the next, so a center drawn 0.1 µm off or a radius 15 % too
  large in one section widens it there. A straight synthetic process drawn with that
  much wobble comes out 1.4 to 1.9 times its own cross-section; c1178's thin discs
  come out a median 1.27 times their own area (a quarter of them 1.85 times or more),
  c16137's and Temporal c118's 1.13 times.

**Smooth discs ×r** (called Disc avg until 2.9.0) reaches the tubes (Cylinder, Tube, and Hybrid's discs): each disc
is averaged with its neighbors along its chain over that many of its own radii before
the tubes are built, so the tube runs through the run of discs instead of around its
outliers. At 0.5: c1178's median falls from 1.27 to 1.11 times the disc's area,
c16137's from 1.13 to 1.09, c118's to 1.06, and the surface's distance from the
annotations stays the same or improves (c1178 0.177 → 0.168 µm, c16137 0.141 → 0.143,
c118 0.108 → 0.111), at the same build time. Past 1 it changes little more. On c1178's
left process under Hybrid the tube's median cross-section falls from 8.0 µm² to 6.7 at 0.5
and 6.4 at 1, against the traced stub's 4.5 to 4.8: from 1.7 to 1.4 times. The rest is
the two parts no setting can know (the discs there are 1.2 times the stub's half-width, and
round). It starts at 0, which draws the discs as annotated. Envelope σ does not reach this: it smooths
only the soma-scale bodies, not the tubes.

It moves the discs, in the render only (Viking keeps them as drawn), which is why it
stays off and its name says so. How far, at 0.5: 72 to 91 % of a cell's discs move, a
median 0.015 to 0.044 µm, 95 % of them under 0.10 to 0.20 µm (Inferior c1178, c16137,
c943, Temporal c118); soma discs a median 0.16 to 0.24 µm and at most 0.77 µm; radii
within 6 %. For scale, the section correction moves c1178's annotations a median
0.109 µm and at most 3.99 µm. Three kinds of operation reach a surface, and only the
first and the last move an annotation: the volume's registration and the correction
service (data corrections), every method's way of drawing a surface through the
annotations (no annotation moves), and Smooth discs and Smooth outlines (input
smoothing, off unless asked for). To smooth the surface alone, use **Smooth surface µm**
(*Averaging out the staircase*, below).

**Exact tubes °** (0 to 60, under Voxel remesh and Ultraliser; off by default) fixes the
third part in the builder, without moving a disc. A pair of discs on a stretch running
within that many degrees of straight through the sections is drawn as the hull of the
two discs, whose slice at each section is the disc exactly as annotated, instead of a
round cone, whose end balls reach a radius above and below; an oblique process keeps
its round cones, whose slice is already the ellipse a slanted round process makes.
Measured at 35° on eight cells (Inferior c943, c1178, c16137, c21768, c10912, Temporal
c118, c106, c160), Voxel remesh:

| | round cones (0) | Exact tubes 35° | 35° and Smooth surface 0.5 |
|---|---|---|---|
| tube through a steep disc, times its area (median; six cells with steep stretches) | 1.16 to 1.73 | 0.98 to 1.26 | |
| mean distance from the annotations, c160 / c21768 / c118, µm | 0.090 / 0.180 / 0.107 | 0.084 / 0.176 / 0.105 | — / 0.176 / 0.105 |
| creases per µm², c160 / c21768 / c118 | 0.10 / 0.15 / 0.13 | 0.37 / 0.32 / 0.27 | — / 0.17 / 0.16 |

The mean distance is the same or up to 7 % smaller on every cell but c106 (0.5 % larger),
the volume up to 1.3 % smaller, the build no slower. The cost is a ring of creases at
each section where one hull meets the next, up to 3.6 times as many; Smooth surface 0.5
takes most of them back out and keeps the closer fit. At 50° more pairs are hulls (c160's
steep tubes 0.95 times, mean distance 0.076 µm, creases 0.63). It is not the default for
the reason in the first part above: the discs are drawn at a process's width, so a tube
exact to its discs is about 0.72 of a round process's traced cross-section, and the round
cones' extra lands near the traced size on average. Exact tubes are closer to the
annotations, not necessarily to the cell.

**Tube depth µm** (0 to 5, under Voxel remesh, Ultraliser and Closed curve; since
2.49.0; the app starts at 0.25 µm since 2.209.0, 0.33 from 2.197.0, the library and the API at 0) sets how far a tube between two linked discs may reach above and
below its own axis. A disc says how wide a process is, never how deep, and the methods
read the depth two ways. Voxel remesh draws every tube round, as deep as it is wide, so
a fat process that crosses the sections at a slant rises a full radius above and below
its stacked discs: Inferior c1178's left process (discs 1.2 to 1.7 µm in radius on
sections 1185 to 1252, running 8 µm sideways over 6 µm) looks ballooned beside its
rings. Closed curve draws each link on its own two sections only, so a process that
climbs at a shallow angle comes out a ribbon two sections tall. Above 0 both methods
draw the same tube: as wide as its discs, at most this deep, and never thinner than the
discs themselves. A process no wider than twice the depth stays round; a wider one keeps
near its stacked discs. Under Hybrid it reaches the disc half (the traced outlines are
drawn as traced). It reaches the fat runs Voxel remesh builds as one field (the left
process is one), which Exact tubes does not.

Measured on c1178 at Voxel 0.25 µm, the depth of the surface through the middle of each
disc link, per width of its discs (a round tube is about 1):

| | Closed curve | Closed curve, 0.6 µm | Hybrid (Voxel remesh) | Hybrid, 0.6 µm |
|---|---|---|---|---|
| thin links climbing under 20° (150) | 0.44 | 0.89 | 1.01 | 1.00 |
| the left process (67 links) | 0.87 | 0.98 | 1.21 | 1.00 |

The app started at 0.33 µm in 2.197.0 (James's choice of 2026-12-17) and at 0.25 µm
since 2.209.0 (his choice of 2026-12-19). Measured against 0 and 0.33 with
`sbfsem-measure` (Closed curve at Outline detail 0.25 µm; Hybrid on a cell of discs alone
builds as Voxel remesh):

| cell | technique | bodies 0 / 0.25 / 0.33 | mean distance µm 0 / 0.25 / 0.33 | build s 0 / 0.25 |
|---|---|---|---|---|
| Inferior c943 | Voxel remesh | 1 / 1 / 1 | 0.260 / 0.181 / 0.197 | 0.5 / 0.4 |
| Inferior c943 | Closed curve | 6 / 7 / 6 | 0.107 / 0.134 / 0.158 | 0.1 / 0.2 |
| Inferior c16137 | Voxel remesh | 1 / 1 / 1 | 0.414 / 0.406 / 0.409 | 5.6 / 5.1 |
| Inferior c16137 | Closed curve | 98 / 52 / 50 | 0.093 / 0.095 / 0.098 | 1.3 / 2.1 |
| Inferior c16137 | Hybrid | 1 / 1 / 1 | 0.094 / 0.087 / 0.091 | 6.9 / 6.1 |
| Temporal c118 | Voxel remesh | 1 / 1 / 1 | 0.108 / 0.083 / 0.088 | 6.3 / 5.7 |
| Temporal c118 | Closed curve | 52 / 45 / 44 | 0.152 / 0.149 / 0.154 | 1.1 / 2.0 |
| RC1 c476 | Voxel remesh | 1 / 1 / 1 | 0.209 / 0.152 / 0.162 | 4.8 / 4.5 |
| RC1 c476 | Closed curve | 58 / 42 / 41 | 0.160 / 0.172 / 0.184 | 1.7 / 3.3 |
| RC1 c476 | Hybrid | 1 / 1 / 1 | 0.207 / 0.149 / 0.162 | 6.0 / 4.1 |

0.25 is closer to the annotations than 0.33 under every technique on every cell, and
Closed curve comes apart about as little. Screened Poisson moves 0.005 to 0.025 µm further
from the annotations than at 0 (c943 0.119 → 0.144, c476 0.125 → 0.144; at 0.33 it was
0.164 and 0.161); **Most accurate** keeps Tube depth at 0. A render saved before keeps the
Tube depth it was saved with (0 for one saved before 2.197.0, 0.33 for one saved since,
a shared Look file too); **Reset to default** and a new cell take 0.25.

With 0.6 µm, Closed curve comes apart less (c1178 42 → 32 separate bodies, Inferior
c16137, traced with discs alone, 98 → 50) and has half the creases (c1178 1.19 → 0.57
per µm²), and builds in 3.6 s instead of 1.7. Hybrid's mean distance from the
annotations falls from 0.157 to 0.135 µm and it stays one body. That distance is
measured to each disc in its own section plane, so it scores any depth as surface no
annotation drew (Closed curve's rises from 0.097 to 0.140 µm): it cannot say which depth
is right.

What it cannot know: annotators draw a disc at a process's width, and a round process
crossing the sections at a slant is longer in each section than it is wide. A depth
under a process's radius draws it flatter than a round process would be. Beside c1178's
left process its traced outlines (sections 1179 to 1184) measure 6.7 × 4.3 µm, the shape
a round process 4.3 µm wide makes crossing the sections at about 40°; there the round
tube is the closer of the two.

### Hover help that shows what a setting does

Hold the pointer over a render option (the label or its box) and its help shows a
short movie above the words: the same piece of a real cell built at a sweep of the
option's values, from smallest to largest and back, each frame the real surface with
its wireframe, under the technique the option belongs to (every other option at the
viewer's default). The value of the frame on screen is in its corner; the scale under
it marks that frame and, with a dot, the value the option is set to now; under it,
in words, what the smallest and the largest value do, and what the frame's build
measured: its triangles, its build time and its mean distance from the annotations.
The words below are the help as before, with the values that suit each volume and
Outline detail. With *reduce motion* set in the system, the frames are shown side by side,
still. In a window too short for the movie and the words (the render options' own
window, made small), the movie is drawn smaller, down to a little over half its width,
and left out only when even that will not fit. An option that acts differently
under different techniques has a movie built under each (2.67.0): the one shown is
the technique the panel is set to, and its caption names it, or says it stands for
it ("… · Voxel remesh; the same under Hybrid", where the option does the same to both
surfaces). Clip IPL has a drawing, and the technique picker a movie of the soma's top
of Inferior c1178 under each of the six techniques. The movies are made by
`tools/help_movies.py` from Temporal c118, Inferior c1178, RPC2 c774 and RPC1 c2628,
and made again with it when a technique changes how it builds.

### Averaging out the staircase (Closed curve)

A closed-curve surface is built a section at a time, and its steps show: a soma
drawn as a stack of discs of stepping radii comes out as a stack of plates, a
dendrite that runs along the section plane as a ribbon with a tooth on its rim
for every section, and every wobble of an annotator's rim from one section to
the next as a terrace. **Smooth discs ×r** and **Smooth outlines µm**, beside Outline detail,
average them out by moving the annotations first (in the render only; how far is in
each one's help and below); **Smooth surface µm** smooths the finished surface and
moves none. All three start at 0, which draws the annotations exactly as traced: the
surface this method always made, vertex for vertex.

- **Smooth discs ×r** (0 to 3; Closed curve, and since 2.7.0 the tubes of Cylinder,
  Tube and Hybrid: *Why disc tubes come out fatter than traced outlines*, above)
  is for a cell's discs. Each disc is
  averaged with the discs along its chain of links (its center and its radius,
  a local fit weighted by a Gaussian) over a window of that many of the disc's
  **own radii**, so the averaging follows the size: a 5 µm soma disc is
  averaged over microns of the chain and sheds its plates, a 0.2 µm dendrite
  disc over a section or two and keeps its course. The first and the last disc
  of a chain stay as traced, and a chain is cut where the radius jumps by more
  than 2.5 times, so a soma is never averaged into the dendrite that leaves it.
- **Smooth outlines µm** (0 to 2; Closed curve and Hybrid) is for traced outlines, and
  on its own control, so a cell with both (the soma traced, the dendrites
  discs: Inferior c1178) can have one averaged and not the other. Each outline
  becomes the average of its neighbors' outlines along its chain of links,
  point for point, over a window of that many **microns** along the chain.
  Microns, not sections, because a volume's sections are 70 nm apart (RC1, RC2)
  or 90 nm, and a length means the same in every volume: 0.25 µm is three or
  four sections of 70 nm. Under Hybrid it averages the outline half; Smooth discs
  averages the discs there, before their tubes are built.
  Since 2.156.0 a chain whose averaging would make the steps between its sections
  larger stays as traced (the pixels that differ between each outline and the next,
  counted at the build's Outline detail; more than 5 % more keeps the chain). Point
  for point is right for a hand-traced outline, which differs from its neighbors by
  the annotator's wobble. It is wrong for the long, lobed outlines a segmentation
  traces (webKnossos), where a lobe comes or goes from one section to the next: the
  points of one outline then pair with another part of the next, and the average cuts
  across the shape. On webKnossos c5163688 at 0.25 µm and Outline detail 0.2 µm the
  area between neighboring outlines doubled and the surface came out 20 % larger
  (14,481 → 17,439 µm²); with the guard 9,889 of its 13,205 averaged outlines keep
  their averaging and the surface is 14,463 µm². RPC1 c2628 keeps 3,234 of 3,270, and
  Inferior c1178 all 126, with the same surfaces as before.

The finished surface is then smoothed over the same length (Taubin smoothing,
so the cell does not shrink): each vertex takes the passes its own annotation
asks for, growing with the square of the length over the mesh's edge (at most
20), and none where the process is only a pixel or two across (under 1.6 mesh
edges; in full from 3), so a thin dendrite is never eroded. This second step is
what takes out the teeth: they are creases a pixel wide, where the contour
crosses from one section's footprint to the next, and no averaging of the
annotations reaches them.

**Smooth surface µm** (0 to 2, every method, since 2.9.0) is that second step alone:
the same per-vertex Taubin passes on the finished surface, none where a process is
a pixel or two across, and no annotation moved. On c16137 at Voxel 0.1 µm it takes
the creases per µm² from 1.08 to 0.78 at 0.1, 0.51 at 0.25 and 0.32 at 0.5 (Smooth
discs 1 reaches 0.45 by moving the discs), with the mean distance from the
annotations unchanged at 0.073 µm and no vertex moving more than 0.02, 0.05 and
0.06 µm. On c1178 under Hybrid at 0.1 µm: 0.196 → 0.161 at 0.1 and 0.108 at 0.5
(at most 0.09 and 0.31 µm); RC1 c410 under Hybrid at 0.25 µm: 0.626 → 0.527 at 0.1
and 0.380 at 0.5. The volume stays within 0.4 % and the build takes under a second to
3.5 s longer. A coarse Outline detail has long edges, so a small length is a single pass
(c1178 under Closed curve at 0.25 µm: 1.19 → 0.98 for any length up to 0.25). It takes
out fine grain, not steps in the tracing: c1178's traced soma keeps its plates, each
several sections tall, even at 1 µm (its movie shows it), and averaging those is what
Smooth discs and Smooth outlines do, by moving the annotations. Under
Voxel remesh it changes little, since Passes already smooths that surface (Temporal
c118 0.132 → 0.112 to 0.139). With Smooth discs or Smooth outlines on as well, both
smoothings run, theirs first.

Measured (Inferior c16137, a cell traced with discs; Inferior c1178, soma traced
and dendrites discs; RPC1 c2628, traced outlines). *Creases* is the length of
mesh edge where two triangles meet at more than 45°, per µm² of surface
(`sbfsem-measure`'s *creases* column); *ripple* is how far, in degrees, a vertex's
normal strays from the average normal within 0.15 µm of it, for the vertices
nearest an annotation more than 2 µm in radius, which is what the eye reads as
terraces in a shaded picture; *mean deviation* is `sbfsem-measure`'s distance
between the surface and the annotations, in µm. Timings are from a busy machine.

| Cell, Outline detail | Smooth discs, Smooth outlines | creases | ripple | mean deviation | triangles | build, peak memory |
|---|---|---|---|---|---|---|
| c16137, 0.1 µm | 0, 0 | 1.08 | 7.6° | 0.075 | 339,000 | 2 s, 338 MB |
|  | 0.5, 0 | 0.69 | 3.1° | 0.080 | 324,000 | 4 s, 434 MB |
|  | 1, 0 | 0.45 | 3.0° | 0.081 | 322,000 | 4 s, 456 MB |
|  | 2, 0 | 0.29 | 3.1° | 0.082 | 321,000 | 4 s, 454 MB |
| c16137, 0.05 µm | 0, 0 | 0.33 | 10.0° | 0.078 | 1.04 M | 6 s, 505 MB |
|  | 1, 0 | 0.03 | 4.1° | 0.084 | 975,000 | 8 s, 781 MB |
| c16137, 0.035 µm | 0, 0 | 0.70 | 11.9° | 0.078 | 1.92 M | 11 s, 757 MB |
|  | 1, 0 | 0.03 | 5.4° | 0.085 | 1.79 M | 22 s, 1,066 MB |
| c16137, 0.025 µm | 0, 0 | 2.26 | 14.5° | 0.078 | 3.49 M | 16 s, 1,177 MB |
|  | 1, 0 | 0.05 | 6.9° | 0.085 | 3.25 M | 34 s, 1,837 MB |
| c1178, 0.1 µm | 0, 0 | 0.84 | 11.4° | 0.085 | 1.11 M | 6 s, 569 MB |
|  | 1, 0 | 0.53 | 10.7° | 0.087 | 1.07 M | 9 s, 797 MB |
|  | 0.5, 0.25 | 0.20 | 5.1° | 0.095 | 1.05 M | 8 s, 810 MB |
|  | 1, 0.5 | 0.14 | 3.8° | 0.108 | 1.04 M | 11 s, 802 MB |
| c1178, 0.05 µm | 0, 0 | 0.53 | 15.3° | 0.078 | 3.37 M | 14 s, 1,096 MB |
|  | 1, 0.25 | 0.01 | 7.1° | 0.094 | 3.15 M | 27 s, 1,820 MB |
| c2628, 0.1 µm | 0, 0 | 1.76 | 14.8° | 0.111 | 1.18 M | 4 s, 794 MB |
|  | 0, 0.1 | 1.30 | 14.2° | 0.121 | 1.17 M | 7 s, 1,112 MB |
|  | 0, 0.25 | 0.69 | 11.5° | 0.138 | 1.13 M | 10 s, 1,122 MB |
|  | 0, 0.5 | 0.42 | 8.5° | 0.162 | 1.07 M | 10 s, 1,034 MB |
| c2628, 0.05 µm | 0, 0 | 1.83 | 18.5° | 0.055 | 3.41 M | 10 s, 1,360 MB |
|  | 0, 0.25 | 0.49 | 13.5° | 0.093 | 3.16 M | 23 s, 2,079 MB |
| c2628, 0.035 µm | 0, 0 | 1.82 | 20.6° | 0.042 | 5.93 M | 12 s, 1,977 MB |
|  | 0, 0.25 | 0.41 | 14.5° | 0.084 | 5.46 M | 41 s, 2,819 MB |
| c2628, 0.025 µm | 0, 0 | 1.97 | 23.3° | 0.034 | 10.10 M | 35 s, 3,222 MB |
|  | 0, 0.25 | 0.46 | 16.7° | 0.078 | 9.29 M | 83 s, 3,880 MB |

What to read in it:

- **Averaging takes out what a finer Outline detail cannot.** A finer raster follows
  the annotations more closely, and that is all it does: it does not smooth a
  terrace, it resolves it more sharply. c16137's ripple rises at every step (7.6°
  at 0.1 µm, 10.0° at 0.05, 11.9° at 0.035, 14.5° at 0.025) and its creases are
  fewest near 0.05 µm (1.08, 0.33, 0.70, 2.26 per µm²) and rise again below it, at
  3 to 10 times the triangles; c2628's deviation falls from 0.111 µm at 0.1 to
  0.055 at 0.05 and 0.034 at 0.025, while its ripple rises from 14.8° to 18.5° and
  23.3° and its creases stay at 1.8 to 2.0. With Smooth discs 1 the same c16137 is 3.0°
  at 0.1 µm, 4.1° at 0.05, 5.4° at 0.035 and 6.9° at 0.025, with 0.03 to 0.05
  creases at the three finer ones, and c2628 at 0.025 µm with Smooth outlines 0.25 has 0.46
  creases and 16.7° at a deviation of 0.078 µm: the two together keep the raster's
  fidelity and shed most of its terraces.
- **A strength of 1 for discs and 0.25 µm for outlines is a good first setting**
  (c16137 at 0.1 µm: creases 1.08 → 0.45, ripple 7.6° → 3.0°; c2628: 1.76 →
  0.69). Past 1 the discs gain little (2 gives 0.29), and 0.5 µm or more takes
  c2628's outlines 0.05 µm further from where they were traced.
- **It moves the surface off the annotations by a few hundredths of a µm, and
  that is the price**: the metric counts the wobble it removes as error. The
  worst-placed discs at strength 1 are the soma's plates, 0.3 to 0.45 µm off on a
  5 µm radius. The Render compare tab's error map shows where.
- **Thin processes are kept.** c16137 stays one body at every strength, and the
  volume changes by 4 % at most (c16137 −4 %, c1178 −1 %, c2628 +2 %); a process
  under about two pixels across is left as it was.
- **It costs time and memory**: a few seconds and about a third more memory at
  0.1 µm (c16137 2 s and 338 MB become 4 s and 456 MB). On a surface of millions
  of triangles the smoothing runs in slabs of the mesh, so its memory stays
  bounded, and it never spends more than 60 million vertex-passes (about half
  a minute on a quiet machine; RPC1 c2628 at 0.025 µm, 10 million triangles,
  builds in 35 s and 83 s with Smooth outlines 0.25 on a busy one): a larger cell takes
  proportionally fewer passes.

The controls are in the 3D render and in each Render compare pane, with the same
help. A setting is part of a surface's cache key only while it is above 0, so a
surface built before averaging existed is found again with both at 0.

#### Outline blur: the raster's own averaging

Before any of these, the method averages its raster: MATLAB's `smooth3`, a 3×3×3
box, takes each voxel as the mean of the 27 around it, in its own section and the
sections above and below, and the surface is drawn where that mean is one half. So
each outline is drawn as the mean of three sections, its edge pulled toward its
neighbors'; an outline that overlaps neither neighbor's is averaged away; and a
process under about a pixel and a half in radius breaks into beads (what Join gaps
mends). **Outline blur** (Expert, Closed curve, 2.74.0, asked for on 2026-12-12 to
render every section "without averaging or rounding") chooses it:

- **across 3 sections**, the default and MATLAB's;
- **within each section**: a 3×3 box in the section's plane, so the pixel steps
  of each outline are averaged and no section is mixed with another: each
  section's outline stands through its own section, with a step where the next
  differs;
- **none (as traced)**: the raster as drawn. Each outline stands through its own
  section to within half a pixel, with a step at every section and the pixel steps
  of its edge, the most creases of the three.

No annotation moves under any of them. Measured at Outline detail 0.05 µm with
Join gaps 5 µm (the mean distance from the traced outlines to the surface; how
many outlines have a point more than 0.25 µm from it; the triangles; creases per
µm², `meshdiff.crease_density`):

| Cell | across 3 sections | within each section | none |
|---|---|---|---|
| RC1 c9025 (2,634 outlines) | 0.051 µm, 378, 1.96 M, 1.4 | 0.028, 67, 2.46 M, 3.9 | 0.018, 0, 2.55 M, 13.2 |
| RC1 c9025 at 0.035 µm | 0.041, 284, 3.42 M, 1.4 | 0.018, 5, 4.39 M, 3.7 | 0.012, 0, 4.48 M, 14.1 |
| RC1 c410 (1,958) | 0.034, 51, 1.76 M, 0.6 | 0.019, 1, 2.04 M, 2.7 | 0.017, 1, 2.05 M, 10.7 |
| RPC1 c2628 (4,003) | 0.055, 654, 3.77 M, 1.5 | 0.032, 149, 4.62 M, 4.2 | 0.018, 1, 4.73 M, 14.3 |
| RPC1 c262 (1,279 outlines, 1,927 discs) | 0.034, 30, 1.35 M, 0.6 | 0.020, 1, 1.49 M, 2.7 | 0.017, 0, 1.50 M, 10.8 |
| Inferior c1178 (178 outlines, 2,254 discs) | 0.051, 37, 3.38 M, 0.5 | 0.028, 0, 3.95 M, 1.5 | 0.026, 0, 3.95 M, 6.9 |
| Inferior c16137 (194 outlines, 1,833 discs) | 0.057, 10, 1.31 M, 0.4 | 0.018, 1, 1.59 M, 1.9 | 0.017, 1, 1.60 M, 8.4 |

Discs gain as outlines do: each circle stands through its own section. Every cell
is one body under each blur but RPC1 c2628, five under the box, seven within each
section and two with none: the box breaks a thin process into beads, the section
box thins it further, and none keeps it whole (with Join gaps 5 µm).

Without the box the surface has 10 to 31 % more triangles (the cost chip counts
them, and the most voxel faces the server's memory holds comes down by as much)
and builds in about the same time. Screened Poisson at its closest (**Most
accurate**) is 0.018 µm on c9025, a smooth surface between the sections: none is
the closer of the two and the more literal, steps and all. Compare a surface with
the outlines as traced with the cell's Annotation wireframe **Averaging** at 0.
The surface's cache key names the blur only away from the box, so every surface
built before is found again.

### Long links, separate bodies and skipped sections (Closed curve)

Four more controls decide how far the Closed curve method reaches between
annotations. All four are in the render options' Connection step: Join gaps µm and
Follow links µm from Standard, Bridge skips µm and Curve links µm from Advanced
(until 2.56.0 the two bridges were in the More menu). They start at
0, 0, 1 and 5 µm, the values the method has always used, and at those values
the surface is the one it always made, vertex for vertex (the same cache key,
too: a surface built before the controls existed is found again).

#### Curve links µm: long links follow the chain instead of a straight band

A link between two discs is drawn as the straight, tapering run from one
circle to the other, on every section it crosses. Most links are short (Inferior
c1178: half step 0.24 µm or less, 95 % under 1.5 µm) and the straight run is the
process. A long one is a straight band, and a chain of them a zigzag with a
corner at every disc: c1178 has 211 links of 1 µm or more, and three that cross
22 untraced sections (914 to 936) 2.4 to 5.4 µm sideways, slanted bands from
one chain of discs to the next.

Above 0, every link whose discs are at least that many µm apart follows a curve
instead: a cubic through the two disc centers whose direction at each disc is
read from the chain on its far side (a Catmull-Rom spline with chordal knots, in
3D, so a run that leaves a chain climbing through the sections leaves it
climbing, then bends over to the next disc). Each section still gets the part of
the run within one section of its plane, as a straight run does; Z never turns
back between the two discs. What a curve may do is bounded, because a straight
run is never wrong by more than the annotations allow and a curve can be:

- it **passes through every disc center**, so no annotation moves;
- it stays **straight at a chain's end and at a branch**, where there is no one
  chain to read a direction from, and **where the chain turns back** by more
  than 90° at the disc (a hairpin or a jump: a curve through it would balloon);
  the direction on the far side is read from the first disc there at least the
  disc's own radius away, so the jitter of a stack climbing through the sections
  does not tilt it;
- it **never bends tighter than the process's own radius** there, as tight as a
  tube can turn without its inner side folding;
- it **keeps within a quarter of its length of the straight band**.

A curve that breaks a bound is drawn less curved, its tangents blended toward
the straight band's until it keeps them (23 of c1178's 163 curved links at 1 µm).

Measured (2026-10-16; *turn* is the angle between the two runs at a disc with two
links, at least one of them curved, as straight runs and as drawn; *strays* is how
far the curve gets from its straight band):

| Cell | Curve links | links that long | curved | ends kept straight (chain end, branch, hairpin) | turn at their discs, median | strays, median / largest |
|---|---|---|---|---|---|---|
| c1178 | 1 µm | 211 | 163 | 2, 81, 12 | 29.1° → 12.7° | 0.043 / 0.58 µm |
| c1178 | 0.5 µm | 449 | 381 | 7, 110, 41 | 33.5° → 18.8° | 0.021 / 0.58 µm |
| c16137 | 1 µm | 37 | 33 | 0, 18, 0 | 17.6° → 8.7° | 0.026 / 0.07 µm |
| c16137 | 0.5 µm | 409 | 395 | 5, 121, 5 | 23.1° → 7.3° | 0.019 / 0.11 µm |

What to read in it:

- **It moves the surface only along the long links.** c1178 at Voxel 0.1 µm:
  1,105,548 → 1,106,540 triangles, the mean deviation from the annotations 0.085
  µm both ways, creases 0.844 → 0.846 per µm², 2 bodies both ways; c16137 0.075 →
  0.076 µm. At 0.25 µm, where c1178's thin dendrites already break into beads, a
  curve can move a bead: 44 bodies become 46. Seen from above, c1178's two bands across the 22 untraced sections
  arch (the farther 0.32 µm off its chord) and their corner with the chain below
  rounds off; a chain turning at a disc between long links bends through it.
- **1 µm is a good first setting.** A link under 1 µm is under four radii of a
  typical 0.27 µm dendrite and reads as a joint rather than a band, and 95 % of
  them would stray under 0.05 µm, inside the finest default pixel. c16137's
  zigzags are links of 0.5 to 1 µm: 0.5 µm is the setting that reaches them.
- **The corners it keeps** are the branches and the hairpins: the 90th percentile
  of the turn at the discs stays near 116° on c1178.
- **It costs about a second** (c1178: 163 curves, 1 s of the build's 9), and
  nothing in memory.
- It works with Smooth discs: the discs are averaged first and the curves drawn
  through the averaged discs (c1178 at 0.1 µm, Smooth discs 1: creases 0.528 →
  0.529).

#### Join gaps µm: one cell, one body

A Closed curve surface can come apart into separate bodies, and in a wireframe
each is a shell of its own. The voxel grid is smoothed before it is contoured
(MATLAB's `smooth3`, a 3 × 3 × 3 average), which removes anything under about a
pixel and a half in radius: at Voxel 0.25 µm, the raster the app picks for a cell
with traced outlines, a 0.2 µm dendrite breaks into beads. What separates the
bodies, read off the annotations either side of each gap (2026-10-16):

| Cell, Outline detail | bodies | a thin process the smoothing removed | specks with no annotation of their own | linked outlines on adjacent sections that miss each other | unlinked in Viking | gaps under 1 µm / 2 µm |
|---|---|---|---|---|---|---|
| c1178, 0.25 µm | 44 | 42 (48 discs drawn with no surface at all) | — | — | 1 | 20 / 34 of 43 |
| c1178, 0.1 µm | 2 | — | — | — | 1 (0.43 µm) | 1 / 1 |
| c16137, 0.25 µm | 98 | 97 (123 discs with no surface) | — | — | — | 67 / 86 of 97 |
| c16137, 0.1 and 0.05 µm | 1 | — | — | — | — | — |
| RPC1 c2628, 0.25 µm | 70 | 61 | 8 | — | — | 63 / 67 of 69 |
| RPC1 c2628, 0.1 µm | 94 | 62 | 28 | 2 | 1 | 92 / 93 of 93 |

None is a skipped section or a link over its reach, so the two bridges below
cannot close them (c2628 at 0.25 µm is 70 bodies with Bridge skips 1 or 2 µm).
**Join gaps µm** joins every separate body up to that many µm from another with
a tie drawn into the voxel grid along the shortest crossing between their
surfaces, joined in the order of the shortest gaps first (the minimum spanning
tree, as Join gaps does for the voxel pathways), and contours the grid again where
the ties reach. A tie is a pixel and a half in radius at least, so the smoothing
keeps it, and 0.25 µm where the pixel is finer (the voxel pathways' tie); it
enters both bodies by two radii. A gap between two runs of sections (a stretch
left open in Z) is the bridges' business and is not tied, and a pair across one
never takes the place of a tie inside a run. The inner sheet of a cavity, a body
hollow inside, is part of that body and is never tied (a tie from it would run
through the wall and out of the cell).

Measured (`sbfsem-measure`, 2026-10-16; *mean deviation* is the distance between
the surface and the annotations, then its two halves: *surface*, surface no
annotation drew, and *annot*, annotations the surface does not reach):

| Cell, Outline detail | Join gaps | bodies | ties | mean deviation (surface / annot) | creases | triangles | peak memory |
|---|---|---|---|---|---|---|---|
| c1178, 0.25 µm | 0 | 44 | — | 0.100 (0.097 / 0.102) µm | 1.196 | 291,646 | 334 MB |
|  | 2 µm | 10 | 49 | 0.101 (0.100 / 0.101) | 1.189 | 301,260 | 433 MB |
|  | 5 µm | 1 | 58 | 0.098 (0.103 / 0.095) | 1.194 | 305,728 | 372 MB |
| c16137, 0.25 µm | 0 | 98 | — | 0.097 (0.064 / 0.190) | 2.130 | 73,464 | 251 MB |
|  | 2 µm | 12 | 127 | 0.118 (0.100 / 0.171) | 1.760 | 97,128 | 264 MB |
|  | 5 µm | 2 | 137 | 0.114 (0.108 / 0.130) | 1.759 | 102,936 | 290 MB |
| RPC1 c2628, 0.25 µm | 0 | 70 | — | 0.354 (0.033 / 0.368) | 1.729 | 312,464 | 567 MB |
|  | 2 µm | 3 | 113 | 0.280 (0.042 / 0.290) | 1.782 | 343,974 | 658 MB |
|  | 5 µm | 1 | 115 | 0.272 (0.043 / 0.282) | 1.784 | 345,486 | 655 MB |
| c1178, 0.1 µm | 0 | 2 | — | 0.085 (0.109 / 0.069) | 0.844 | 1,105,548 | 564 MB |
|  | 2 or 5 µm | 1 | 5 | 0.085 (0.108 / 0.069) | 0.844 | 1,106,248 | 824 MB |
| RPC1 c2628, 0.1 µm | 0 | 94 | — | 0.111 (0.029 / 0.115) | 1.761 | 1,184,600 | 741 MB |
|  | 2 µm | 1 (2: the metric counts a cavity's inner sheet) | 397 | 0.096 (0.040 / 0.099) | 1.498 | 1,326,164 | 1,259 MB |

What to read in it:

- **5 µm makes each of these cells one body at the raster the app picks for it**
  (c16137, which the app draws at 0.05 µm, is one body there already; at 0.25 µm
  it is 2, its last gap between 5 and 10 µm). 2 µm leaves c1178 at 10 bodies and c16137 at 12.
- **A tie is surface no annotation drew**, and the deviation says so: c16137's
  *surface* half rises from 0.064 to 0.108 µm. Where the ties run through
  processes the grid lost, the annotations they pass are reached again: c2628's
  *annot* half falls from 0.368 to 0.282 µm at 0.25 µm, and its mean from 0.354
  to 0.272.
- **It costs a contour of the blocks the ties reach** and the search for the
  gaps: c1178 at 0.1 µm (5 ties) about nothing, c2628 at 0.1 µm (397 ties) 2.5 s;
  and memory, because the first contour is kept for the second pass (c2628 at 0.1
  µm 741 → 1,259 MB, at 0.025 µm, 11 million triangles, 3,231 → 5,835 MB). The
  build gate prices it at 35 bytes a voxel of the raster; a cell traced from a
  segmentation, once its cost chip has counted it, at 260 bytes a triangle of the
  surface the chip expects (2.107.1).
- **The inner sheet of a cavity is not a body.** c2628 at 0.1 µm keeps 8 of them,
  8 to 128 triangles each, inside the cell; the measure tool counts the one more than
  0.3 µm from the outer sheet as a second body.
- **A finer Voxel keeps thin processes whole by itself**: c1178 is 2 bodies at 0.1
  µm and c16137 one, where they are 44 and 98 at 0.25 µm.

**The viewer starts at 5 µm** (since 2.6.2, the user's choice of 2026-10-16), so a
Closed curve cell is one body unless its pieces are farther apart than that; set it
to 0 to see the bodies as the grid makes them. The library and the API keep 0, as
MATLAB drew them (CLAUDE.md ground rule 1). A cell whose render was saved with Join
bodies at 0 keeps that setting; *Defaults to selected* (or *to all*) in the render
panel's menu gives it the 5 µm, unless you saved Closed curve technique defaults of
your own, which then win.
Other methods ignore the option, and it is left out of their cache keys, so their
stored surfaces are the ones served. The cost chip counts what joining adds (about
260 bytes a triangle and a third more time).

#### Bridge skips µm and Follow links µm

These were constants of the method until 2026-10-16. **Bridge skips µm** (1 µm):
where two traced sections are at most this far apart, the sections skipped between
them are filled by interpolating the two outlines; a longer skip stays open,
because a body invented across it would be a guess. 1 µm bridges 93 % of the
untraced runs in the 160 most-traced structures of the eight volumes (82 % are one
or two sections). It acts on traced outlines; a cell traced with discs alone has
its links drawn instead. **Follow links µm** (5 µm): a Viking link between two
annotations more than a section apart is followed through the sections between
them, a disc's run or the two outlines interpolated, when it spans at most this
much Z; a longer one is taken for a stray, and 0 follows none across a skip. A
link to the next section skips nothing and is always drawn (at 0 a disc-traced
dendrite used to fall into beads). The 1,597 section-skipping links of 18
surveyed cells span 0.56 µm or less, and c1178's longest cross 22 sections, 1.98
µm: Follow links 1.5 µm drops them, and c1178 at 0.1 µm is 5 bodies instead of 2.
Neither changes the body count of c1178, c16137 or c2628 upward of its default
(Bridge skips 3 µm on c1178 and 2 µm on c2628 build the same surface).

### Screened Poisson

**Screened Poisson** fits one surface to points taken from the annotations
themselves (Kazhdan and Hoppe, *Screened Poisson Surface Reconstruction*,
ACM TOG 32(3), 2013), where the other techniques blur a raster or a set of
tubes and contour it. It reads what Closed curve reads: each traced outline
as its outline, each disc as its circle, and each link through the sections
it crosses. Each section's outlines are united first, then sampled along
their edge. Each point carries a normal that leans by how the cell widens or
narrows to the next section, and lids are added where a section has nothing
above or below. The solver's grid is fine only where the annotations are, so
a thin process costs no more than its own surface.

It is the technique for cells whose processes are thinner than Closed
curve's raster can hold. RPC1 c262, traced in outlines with processes 0.1 to
0.5 µm across, measured (mean distance between surface and annotations, and
the pieces the surface came out in):

| Technique | Distance | Pieces | Build |
|---|---|---|---|
| Closed curve at 0.25 µm (what the app seeds it with) | 0.201 µm | 84 | 1.1 s |
| Hybrid at 0.25 µm | 0.139 µm | 106 | |
| Voxel remesh (reads every outline as a disc) | 0.260 µm | 1 | |
| Voxel remesh + MeshLab Poisson (given the finished surface) | 0.260 µm | 1 | |
| **Screened Poisson** | **0.026 µm** | **6** | **23 s (72 s on the server)** |

On Inferior c1178 (discs and outlines) it is one body at 0.071 µm (Voxel
remesh 0.593), on c943 (discs only) 0.119 µm in 2.5 s.

Cells built with Screened Poisson at the same time take turns at the
solver: it uses every core it can, and two solves sharing the cores took
twenty times as long as one after the other (Inferior c8232, 65 s alone,
1,207 s beside c4555). While another cell's solve has the cores, a build's
card says *waiting for the cores*.

| Control | Default | What it does |
|---|---|---|
| **Detail µm** | 0, automatic | The finest feature kept: the size of the solver's finest cell. Automatic is half the radius of the cell's thinnest annotations, at most 0.1 µm, made coarser if the surface would run past three times the Face cap (c262: 0.042 µm). Halving it draws about four times the triangles: c262 at 0.088 µm is 0.5 M triangles, 0.041 µm, 7 s. |
| **Fit α** | 4 | How strongly the surface is held to the points (the paper's screening weight; 0 is the unscreened method). c262: 0 → 0.032 µm, 1 → 0.025, 4 → 0.023, 8 → 0.022. A higher α also sharpens the ridges between sections, which are in the outlines themselves. |
| **Face cap** | 1,000,000 | The surface is decimated to it, and the automatic detail is held to three times it. c262: none (2.4 M) 0.023 µm, 1 M 0.026, 400 k 0.037 in 11 s. |

Smooth discs ×r, Smooth outlines µm, Curve links µm, Tube depth µm, Bridge
skips and Follow links apply as under Closed curve, and
Smooth surface µm as under every technique. Bridge skips decides only where
the lids go: each point's lean is read from the same surface up to 1 µm above
or below, whatever it is set to, so 3 µm builds the same surface as 1 on RPC2
c774, RPC1 c262 and c2628, and Inferior c1178. Tube depth's slices lie over the
outlines of the sections a link reaches, so the detail is planned without them
(2.64.0): before, they were counted in the surface the Face cap prices, and
Tube depth 0.66 µm coarsened c1178's detail from 0.078 to 0.133 µm and left it
in four pieces. With Tube depth 0.66 it is now one piece of 1 M triangles,
0.120 µm from the annotations, built in 29 s on this Mac (15 s before, at
706 k). It needs MeshLab on the server (as the MeshLab remesh does); where the
server lacks it, the preset is greyed out.

### MeshLab remeshing

**Finish** (Expert level, Triangles step, since 2.57.0) remeshes the finished surface with
[MeshLab](https://www.meshlab.net) (pymeshlab, on the server, in a process of
its own), after whatever technique built it. It changes the triangles, not
the accuracy: fidelity to the annotations is set by the technique, and the
Render compare tab's error map shows it.

| Mode | Knob | What it does | Measured (voxel2 meshes, disc metric) |
|---|---|---|---|
| isotropic remesh | **Edge µm** | Uniform, well-shaped triangles with edges about that long, kept within a tenth of an edge of the surface | Inferior c943 at 0.25 µm: 147,700 → 10,916 faces, 0.014 µm from the original, surface→annotation 0.549 → 0.558 µm, slivers 2.3 % → 0.9 %. RC1 c606: 400,000 → 360,285 faces, 0.043 µm, slivers 3.6 % → 0.6 % |
| quadric decimation | **Keep** | Collapses edges down to that share of the faces, keeping topology and normals | c943 at 25 %: 0.012 µm from the original, 0.549 → 0.547 µm. c606: 0.062 µm, annotation→surface 0.294 → 0.321 µm |
| screened Poisson (the library and the API only, since 2.57.0) | **Depth** | A new watertight surface fitted to the vertices and normals — the step applied to VikingMesh output before Blender | Gains nothing on these meshes and leaves 11 % slivers; depth 9 is too coarse for a large cell (c606: 0.097 µm from the original, surface→annotation 0.744 → 0.811 µm), depth 10 follows it (0.763). The **Screened Poisson** technique fits the annotations themselves instead (below) |

Isotropic is the one to use for an export to Blender or to software that
dislikes marching-cubes slivers; quadric is a better Decimate at the same
face count. Exports follow what is on screen, so an exported file is the
remeshed surface. Each job adds the child process's start-up (about 1.6 s)
to MeshLab's own time: c943 6 s in all, c606 30 s. Until 2.57.0 the pickers
offered *Voxel remesh + MeshLab isotropic / quadric / Poisson* as techniques;
a layer or a saved render that names one loads as Voxel remesh with that Finish
(the Poisson one with none).

The control is grayed out on a server without pymeshlab: it is an optional
extra (`pip install "sbfsem[meshlab]"`), GPL-3 and about 300 MB installed,
which `sbfsem` never imports — it runs it in a child process.

### Volumes

The volume menu lists **Inferior Monkey**, **Nasal Monkey**, **Temporal
Monkey** and **Cped**, plus the four Marc lab volumes **RC1**, **RC2**,
**RPC1** and **RPC2** (served from the same host as the Neitz volumes): RC1,
RPC1 and RPC2 are rabbit retina, RC2 is mouse (the Jones lab, 2026-12-17; an
RC2 SWC's `# CREATURE` line says `mouse` since 2.189.0). The
monkey volume names are display names; the identifiers used in API paths,
cache filenames and exported JSON are unchanged (`NeitzInferiorMonkey` and so
on), so links and previously exported files keep working.

Each volume was imaged with its own pixel size and section thickness, and
the viewer works in microns, so the Z spacing of every cell follows its own
volume: `Zum = section × thickness`. The values come live from each volume's
Viking `Scale` endpoint when a cell loads (an offline fallback table holds
the same numbers). As read on 2026-09-17:

| Volume | Pixel (nm) | Section thickness (nm) |
|---|---|---|
| Inferior Monkey | 7.5 | 90 |
| Nasal Monkey | 5.0 | 50 |
| Temporal Monkey | 7.5 | 75 |
| Cped | 5.315 | 50 |
| RC1, RC2, RPC1, RPC2 | 2.176 | 70 |

The MATLAB toolbox's offline table differed for three of these (Temporal
70, Cped 90, RC1 90), so a MATLAB-era render of an RC1 cell is 29 % taller
in Z than this tool's. Which value is right for a volume is a question for
the Viking database, not this viewer: it draws what Viking reports.

### Loading several cells at once

The Structure ID box speaks the same grammar as the Viking data export
portal, so a list that works there works here — typed, pasted, or imported
as a `.txt` file:

- **IDs and inclusive ranges**, in any mixture: `1178`, `4555, 8232, 1178`,
  `5-10`, `1176-1180, 4555`, `180 - 476` (spaces around the dash are fine,
  and so are the en dashes word processors substitute). Digits are the
  ASCII 0-9: an Arabic-Indic or full-width digit is reported as unreadable,
  by the box and by the server alike.
- **Labels.** Any entry containing a letter is matched as a case-insensitive
  substring of the volume's parent-structure labels — `CBb4w` loads every
  cell whose label contains it. Entries are separated by commas, semicolons,
  or new lines, never by spaces alone, so labels with spaces (`GC ON`,
  `yAC ON+OFF`) stay whole. What each label matched — and any entry that
  could not be read — is named in the status line; input is never silently
  dropped.

Cells load several at a time — six in flight, each a Viking round trip and
a mesh build the server queues on its own workers. While they load, the
**render queue** at the bottom left of the viewport lists what the 3D view is still
waiting on (2.103.0; a strip with one bar before): a title counting the tasks
done out of those asked for, then a line for each task under way and each one
waiting, by ID and label with what it is doing — fetching annotations, queued
on the server, waiting for server memory, building, downloading the surface,
drawing — and under them the whole queue's bar with its share done, the tasks
left and the time so far (`Overall 46 % · 2 tasks left · 4 s`). Every line has
a color of its own, dealt as it joins the queue (bright on the black view,
deeper on the light background), and a very thin bar of the same color under
it: the task's share done. Fetching, queuing and drawing move it by fixed
steps; the build moves it by its own stages and counts, and the download by the
bytes come; a phase with nothing to count shimmers. Text and bars are at half
opacity, on a faint backing, so the render shows through. Past eight lines the
rest are counted on one (`+ 12 more waiting`). While a cell builds, its line names the build's own stage and how far it has got — `contouring 1,609 of 2,512 · 2 s`, then tying gaps, smoothing, decimating (a cell already built at those settings comes back from the server's cache with no build at all). Meanwhile the cell's annotations are drawn as small dots in its color, so you can see where it is and its rough shape; the surface replaces them when it arrives. A cell the server already has built appears directly, without dots. A single cell, a link from
Viking and a restored session use the same queue, and so does everything else
that sends the server work for the 3D view: Apply (the cells waiting listed), a setting changed on one cell, Undo, an update from
Viking, and a cell's error map being measured (`c943 · error map`). A rebuild
the tab already holds says nothing. The title turns red if any task failed, and
the queue goes away a few seconds after the last task ends. **Stop** shows
whenever anything in the queue runs or waits, a rebuild and an error map as
well as a load or restore, and stops all of it; the render options have the
same **Stop** in their header, beside ⧉, in the page and in their own window.
The status line under the queue (above it on the other tabs) still shows the last message
and its history.

**When the server restarts.** The server keeps the cells it has loaded in memory, so a
restart (every update of the site) forgets them while your page still shows them. Since
2.203.0 the page notices: the first request about such a cell (Apply, a setting changed, the
annotations shown) loads it again by itself, from the same volume with the same correction
and registration setting and your manual moves, then asks again. The status line says so
(*The server restarted; c12868 loaded again*). Only if loading it again fails does the cell
fail, and the banner over the view says why (*the server no longer holds c12868 (it restarted
since this page loaded it), and loading it again failed (…)*) and what to do: reload the
page, which restores your session. Before, every request about the cell failed with *c12868
is not loaded with the setting off.1* and the banner said to try again in a moment, which
never helped.

**The failure banner says what to do.** A render that fails because of its settings marks
them in the Render settings with ways to fix them, at every level, Expert included. One that
fails for another reason says which and what to do: the page could not reach the server
(check the connection, then Apply or ↻); the service is restarting for an update (↻ in a
minute); the gateway gave up waiting (the Fast render, or a coarser Detail or Face cap); the
sign-in ran out (reload and sign in); the server is busy with other builds (wait a minute);
or anything else (↻ once, then reload and report the cell and its settings). The banner
stands past the docked column, which hid its first words before.

**One build per cell, the newest.** Change a cell's settings while it is
still building, and again, and the builds do not pile up: each change ends
the build before it at once, on the server too, and only the newest
settings are built. (Since 2.169.0; before, an older build was let go of
only at its next check, and could hold the server's build queue.) A build
another tab or another person is waiting for is never stopped for them:
it goes on for whoever still wants it, and is shared, not built twice.

A load into an empty viewer frames the view on the first thing of it to appear (a cell's dots or
its surface) and frames the whole scene when it ends. You can turn, pan and zoom the view while
the cells come in; once you have, the end of the load leaves the view where you put it, and
**Reset view** (or `m`) frames everything.

Since 2.26.1 any surface that lands in a view showing no cell frames it too, as Reset view
would: a load into a list that already holds a row, a fix applied to a cell whose first build
failed, a restored view that looks at none of its cells. Before, only a load into an empty list
framed, and a cell could be built, in the scene and out of sight until Reset view (Temporal
c162392, 2026-10-21). A view that shows any part of a cell (its surface, skeleton, rings or
dots) is never moved, nor one Held in Display. Since 2.30.2 a build that makes no surface frames
what it does draw the same way: a cell whose rings, nodes or skeleton are shown, built empty into
a view that shows no cell, is framed on them.

Since 2.31.1 **Reset view** (and `m`, and a viewpoint button on a view not yet framed) frames such
a cell too. A cell that shows no surface or skeleton of its own counts by its shown rings,
annotation wireframe, beside other cells' surfaces or with them hidden. Before,
the scene's extent left it out whenever any cell had a surface, so Reset view framed the others and
left it out of sight. A cell with a surface is still framed on that surface alone: its rings never
widen the view.

**Stop**, at the right of the strip, ends everything the queue lists at
once: no further cells start, and every cell of a load that is not drawn
yet — still fetching its annotations, or queued or building on the server —
is dropped from the list as its ✕ would drop it, and its queued build is
cancelled. Cells already on screen stay, and so does any cell that was in
the list before the load began, or whose settings you changed and applied
before the load drew it. A rebuild stops too (a setting changed,
Apply, Apply to all): the cells not started keep their new settings, and a
cell whose new surface was building keeps its settings and no surface; the
status line names them, and applying the settings again builds them. An
error map being measured stops, and says so. A build the server has already
started stops too, at its next step (measured on c1178: 0.5 to 1 s for a
Voxel remesh; a Screened Poisson solve is ended at once, its process
killed), and nothing of it is kept; the page also tells the server to let go
of everything this tab asked for, so the builds end there even if the page's
own word is lost. A build that another tab or window is waiting for keeps
going for that one. Until 2.169.0 Stop showed only for a load and stopped
only the load: a rebuild beside it went on building. The strip then reads
`Stopped · 37 of 207 cells loaded`. Ids that do not
exist in the chosen volume are named in the status line and the rest still
load. Two hundred cells per request is the cap. Built
meshes are kept on the server's disk, so loading the same cells again, or
restoring a session after a redeploy, skips the build entirely.

### Showing and selecting cells

Each row carries two controls, at opposite ends so they are never confused:

- the **eye** on the left (the **show** column) toggles visibility in the render, and nothing else;
- the box on the right (the **on** column) **selects** the cell: Apply and the other
  many-cell actions act on the selected cells. Shift-click extends from the last one you
  ticked; **Select all** and **Select none** sit over the list. Newly loaded cells arrive
  selected. (From 2.170.0 to 2.198.0 the list said *enable*: *Enable all*, *2 of 2 enabled*,
  **Apply to enabled**, **Align enabled somas**; since 2.199.0 it says *selected* again, the
  user's word. An annotation chosen in the 3D view is still called *chosen* or *selected
  annotation*, and Find's **Add selected** means the ticked rows of its table.)

**Quick picks for many cells** (since 2.166.0). **More ▸** beside **Select all**
opens them; they stay folded until then, and the browser keeps whether they are
open. **Change: Visible | Selected** says ("Shown" until 2.182.0; "Enabled" until 2.199.0) which of the two controls above they set:
the eyes or the boxes. A pick sets only that one, so hiding every cell never
changes what an Apply acts on, and selecting a volume never hides anything.

- **All**, **None** and **Invert** (every cell on goes off, every cell off goes on).
- **Isolate c…**: only the cell open in the list. Each cell's right-click menu (its
  row, its rail chip, its surface) has **Isolate ▸ Show only c…** and **Select only c…**.
- **Volume**: one of the volumes of the loaded cells. A cell is its volume and its
  ID, so c476 of RC1 and c476 of RC2 are never mixed up.
- **Label**: a term found anywhere in a cell's label, ignoring case, as Find and
  Load match it (`CBb3` picks CBb3, CBb3n and CBb3w). `*` and `?` match the whole
  label (`CBb?` is CBb3 or CBb4, not CBb3n); commas or semicolons separate terms,
  any of which may match. Enter in the box is **Only**.
- Volume and Label each have **Only** (those cells, and no other), **+** (those
  cells too) and **−** (not those cells).

The status line says how many cells are now shown or selected, and Undo takes a
pick back. With the list over the view (Compact), the picks are in the open
list, and the rail's chips follow.

**Clicking the row itself only opens or closes it** — it never changes which
cells are selected. That separation is the point: to copy cell B's settings onto A and
C, tick A and C, then open B and press Apply. Opening B leaves the selected cells
alone. One cell is open at a time; opening another closes the previous one,
since the panels are tall.

**Unloading is undoable.** The ✕ sits beside the selection box, so it stays
dim until you hover the row, and unloading offers an **Undo** in the status
line for twelve seconds. Reloading a cell is cheap, but its color and per-type
synapse settings exist nowhere else — the undo is what makes a mis-click
harmless rather than merely unlikely. The browser keeps the cell's surfaces
for the undo, so the cell comes back from them instead of being downloaded
again (on a local server, undoing the ✕ on c1178 took about 0.3 s where
downloading its surface again took 1.9 s, and **Unload all** then Undo of
c1178 and c21768 took about 0.6 s where it took 3.6 s). They are kept in a
bounded cache of up to about 100 MB of the tab's memory, the least recently
used going first (five or six large cells, or a few hundred small ones), and
they go when the cell is loaded again as other data, when **Open…** replaces the
workspace, or on **Rebuild all renders**.

### Per-cell display settings

An open cell carries an accent rail down its left edge, and its settings are
grouped into **Surface**, **Wireframe**, **Annotations**, **Annotation
wireframe**, **Skeleton**, **Synapses**, **Skeleton check**, **Registration**,
**Position shift** and **Manual moves**, each of which opens and closes on its own. They all
start shut: a closed section still says what is inside it — "colored by IPL
depth", "0.40 µm tubes", "3 of 5 types" — so the summary is readable without
opening anything. Which sections you opened is remembered per cell.


Every row in the Loaded list opens onto that cell's own display settings —
click anywhere on the row except the visibility checkbox or the ✕:

| Setting | Notes |
|---|---|
| Color by IPL depth | Disabled, with a note, in volumes that have no IPL boundary markers — Cped is one |
| Color | Hidden while depth shading is on, which replaces it |
| Opacity | Always available, including under depth shading — a depth-shaded cell still needs to be seen through |
| Show surface | The filled surface. On by default |
| Show wireframe | The triangle edges. Off by default |
| Show annotations | The raw Viking annotations, each in its section plane: a disc as a ring at exactly its radius, a traced outline (a closed curve or a polygon) as its outline. Color, opacity and stroke width below it. A cell loaded for the first time turns them on (2.103.0), as thin as they go: a 0.02 µm stroke, the slider's least, and one pixel tall (2.87.0; the stroke was 0.1 µm), in the opposite hue to its surface and not through it, with the surface fully opaque, so they show where they come out of the surface. A cell restored from a saved session, a workspace or a look keeps the settings it was saved with, and a cell loaded while another cell's panel is open starts from that cell's. **Depth**, in nanometers, gives each one a height along Z. It is the total height, centered on the section plane (70 nm is 35 nm above and 35 nm below); type any whole number up to 500. Whatever it is, an annotation is never less than one pixel tall on the screen, so seen edge-on (XZ, YZ), exactly where Z levels are read, each one stays a hairline at any zoom: 0 (the default, and the **one pixel** button) is that pixel alone, kept a pixel as you zoom, and face-on it draws exactly what the flat ribbon does. Since 2.40.0: before, 0 was the flat ribbon, and a workspace, session or look saved with 0 now gets the pixel. **flat** is the ribbon with no thickness, which vanishes edge-on; **one section** sets it to the volume's section thickness (70 nm on the rabbit volumes), so annotations on consecutive sections just touch and a missing section shows as a gap; anything between shows each section as a separate band. Any Depth costs what the default does: it is drawn on the ribbon's own triangles, its two edges moved apart along Z as you look, so a one-section or a typed Depth draws exactly as many triangles as one pixel (since 2.41.0; before, a Depth built a solid band of four times the triangles: on RPC1 c2628, 25.4 M against 6.4 M a frame, 18.9 ms against 2.7 face-on). Seen from any side it covers what such a band would: edge-on a section's full height, ring ends included, and at a slant the top and the near side together, as one slanted strip. Below opacity 1 an annotation now shows at the opacity set, as the one-pixel default always did, where a band's overlapping top and bottom made it look nearly opaque. Orthographic plus XZ1 is the clean way to read a stack of sections. On for a first load since 2.103.0 |
| Color, Hue turned from the surface | The annotations' color. **Hue turned from the surface** (2.103.0) draws them in the cell's own color turned round the color wheel by **Hue turn**, −180° to 180°: 180°, where it starts, is the opposite hue (a blue cell's annotations orange), the most contrast with the surface. The turn follows the cell's color when that changes, and copied to other cells each takes the same turn of its own color (below, *Apply this cell's visualization to*). A gray cell has no hue to turn, so its annotations are drawn lighter or darker instead, by up to 0.4 of the way at 180°. Picking a Color turns it off and keeps that color. A cell loaded for the first time starts with it on at 180° (or at the turn of the open cell it copies its look from) |
| Color by part | Each annotation in the color of its part of the cell (2.129.0): the **soma** violet, **thick** processes orange, **thin** ones teal, with a legend that counts each. The soma is the stack of annotations linked to the widest one whose centers lie within its radius and that are at least a third as wide, when that widest one is 1.5 µm or more in radius (a cell whose soma lies outside the volume has none). Thick is every other annotation at least *Thick from* in radius: automatic, twice the median radius of the annotations outside the soma (0.55 to 1.10 µm on six cells measured, 11 % to 35 % of their processes thick); untick *Thick from: automatic* to set it yourself, 0.05 to 5 µm. Nothing renders differently by part; the annotations' Color and Hue turn return when it is off |
| Through the surface | Draw the rings over the cell's own surface whatever of it is in front of them (off by default since 2.87.0; on before). Another cell's opaque surface in front of them still hides them, and a click there picks that cell (2.116.0; before, they were drawn over every cell). Off, a ring is hidden wherever the surface encloses it, and since each ring sits on the annotated rim, which the smoothed surface encloses by a few tens of nanometers, and a soma's top and bottom rings lie under its caps, an opaque soma then shows almost none of its annotations: turn it on to see them all, or lower the surface opacity to let depth sort them. A selected annotation and its red and blue markers are drawn over everything either way. On, a ring drawn over a part of the cell that lies in front of it is what the readout names and a click, a triple click or the right-click list picks there (2.101.0; before, a ring that began more than 2 µm behind the surface under the pointer was passed over, and the part in front was named: on c1178 at 15 µm, an annotation 6 µm away) |
| Show annotation wireframe | A wireframe made from the annotations alone, with no surface: every disc and traced outline as a ring in its section plane, lines along the linked annotations, and short ties where a branch leaves another annotation. Each ring is averaged with its neighbors along Z over a window whose width is **Averaging** times the ring's own radius r (0.50 by default), so a 9 µm soma ring is fitted over about 4.5 µm of Z while a 0.2 µm dendrite ring is fitted over 0.1 µm, a section or two; 0 draws the annotations exactly as traced. Rings never leave their section planes, and the first and last ring of each chain (a soma's top and bottom, a dendrite's tip) stay as annotated. **Fit**: *Quadratic* (the default) keeps a soma's dome and a taper and removes only faster wobble; *Mean* flattens anything curved in the window. **Size tolerance** keeps rings of different size from mixing; **Break at** is the radius ratio at which a link becomes a tie instead of a chain step (2.5 by default, so a soma never averages in the dendrite that leaves it). **Lines along** (12) and **Ring spacing** (0.5 µm; 0 draws every annotation) only change what is drawn. Color, opacity and Through the surface as for the annotations. Off by default |
| Show skeleton | The traced centerline, with its own color, width and opacity. Off by default |
| Through the surface (skeleton) | Draw the skeleton over the cell's own surface, so it shows inside the cell when it is opaque and a click there selects it (2.58.0). Another cell's opaque surface in front of it still hides it (2.116.0). Off by default: the surface hides the parts of the skeleton it covers, as before. Tubes drawn through show their near side only |
| Show synapses | A row per synapse type the cell has, each with its own shape, size, color and opacity (below) |
| Position shift | An arrow from where each annotation was to where it is drawn, for the section correction, the current transforms or both; every section or one slice at a time. See [Position shift](#position-shift-where-each-annotation-was-and-where-it-is-drawn). Off by default |
| Manual moves | Annotations moved by hand after the correction, kept under the cell's registration setting: the list, delete one or several, reset all, and an arrow for each. See [Moving an annotation by hand](#moving-an-annotation-by-hand) |

**Exporting the annotation wireframe.** While a cell's annotation wireframe is
on, right-click the cell (in the render or its Loaded row) → *Export
annotation wireframe* writes what is drawn, with the panel's settings, to
`c{id}-annotation-wire.{ext}`: Wavefront OBJ or PLY as line elements, STL as
thin rods (STL has no lines), a CSV or TSV table of edges, NumPy segments or
arrays, or HDF5. Every ring, line along and tie is one segment, in microns.
OBJ, PLY and HDF5 record the volume, the cell and the settings it was built
with. *Export wireframe* above it is the surface's triangle edges.

**Synapses are configured per type.** Under *Show synapses* each type the cell
has — `RibbonPost`, `ConvPost`, `GapJunction` and so on — gets its own row with
its count, a visibility checkbox, and its own **Shape**, **Size**, **Color** and
**Opacity**. So you can show ribbon inputs as large opaque spheres and
conventional inputs as fine translucent ovals in the same render, or hide a type
entirely. **⟲** on a row returns that type to the cell defaults; the button is
grayed when the type has no settings of its own. The cell defaults themselves
(Circle, 0.5 µm, each type's own Viking color, fully opaque) have no control: a
row is the only way to give a type anything else, and Apply this cell to
selected or all copies the rows.

**Surface, wireframe and skeleton are fully independent** — any combination of
the three, including none. They are separate objects sharing one geometry, not
one object in different modes, so a wireframe drawn over a translucent surface
shows the triangulation without hiding the shape. That combination is the
clearest way to see what **Decimate** actually did. The wireframe keeps full
opacity when the surface is faded, since reading structure through a
translucent surface is the case it exists for.

The skeleton's color, width and opacity are its own, deliberately independent
of the cell's: making a cell translucent to see the centerline inside it is the
main reason to draw one, and inheriting the cell's opacity made the line vanish
exactly then. With the cell at full opacity, tick the Skeleton section's
**Through the surface** instead: the skeleton is drawn over the surface, as the
annotations are, and the cell keeps its look. It goes through its own cell's surface
only: another cell's opaque surface in front of it hides it, as it would any other part
of the cell (2.116.0). A translucent cell in front hides nothing.

**Line width is in microns, not pixels.** WebGL ignores line thickness on
essentially every platform, so at width 0 the skeleton is a one-pixel line at
any zoom. Above 0 it is built as real tube geometry instead — affordable here,
since the largest skeleton is ~130,000 triangles against its cell mesh's
~830,000.

Two marker shapes are available. **Circle** is a sphere per synapse, as the
MATLAB `synapseSphere` drew them. **Oval** is an ellipsoid aligned to the
annotation's own axis: Viking stores each synapse as a `LINESTRING` — the
segment the annotator drew — and the oval is built at that segment's true
length and direction, so you can see which way each synapse faces. Real
annotations run 0.1–0.25 µm, so switching shape also moves Size to a sensible
thickness for it (0.5 µm round, 0.1 µm oval).

At the bottom of an open cell, **Apply this cell's visualization to…** **all cells**,
**selected cells** and **visible cells** (the eye open) copy that cell's color, opacity, depth shading and every
per-type synapse setting onto the others — the button names the count, so it is
always clear what is about to change. Under them, **Annotations: each cell's
surface hue turned** (2.103.0) says how the annotations' color goes: ticked,
each cell gets its own surface color turned by the degrees in the box beside it
(180°, the opposite hue, unless the open cell's annotations take another turn),
so every cell's annotations stand apart from its own surface; unticked, every
cell takes the color the open cell's annotations are drawn in now. It starts as
the open cell's own annotations are set and keeps what you choose for that cell
while the page is open. With more than one cell to rebuild, the cells waiting
are listed in the render queue. The Render panel's own Apply buttons do
the same for the mesh settings (method, smoothing, decimation), and leave each
cell's depth shading alone.

A change that needs new geometry from the server — synapse size or shape —
re-renders at once; color and opacity are a material change, and hiding
something is free.

Every slider has a number box beside it. Sub-0.1 µm synapse sizes are not
reachable by dragging a 200-pixel track, so type them instead. Slider changes
that cost a server request are held until you stop moving.

### Position shift: where each annotation was, and where it is drawn

The section correction and the current transforms move annotations by tenths
of a micrometer, which is invisible in a surface. The cell's **Position shift**
section (off by default) draws the move itself, over the cell as it is: an
arrow from where each annotation was to where it is drawn. It adds a layer and
changes nothing else: no geometry, no cached mesh, no default.

**Which two positions.** **Between** picks the pair:

- **Section correction** (the default): where the volume's current transforms
  put an annotation (where Viking draws it), then where Viking's section
  correction puts it. This is the before and after of the correction.
- **Current transforms**: the position Viking stored, then where the current
  transforms put it (the stos edits made since the annotation was saved).
- **Both**: stored, then corrected.

A pair is available only when that stage was applied to the cell and moved at
least one of its annotations; otherwise its entry is grayed, with the reason
as its hover help. A volume whose current transforms are not read here (RC1,
RC2, Nasal, Temporal) has the section correction alone, and no **Between**. If
the pair asked for cannot be shown, the next one that can is drawn and the chip
beside **Show position shift** says so (`16 shown · Transforms`, the reason first
in its hover), with thresholds that show something for as long as that is so.
When nothing moved, the chip reads `nothing moved` and the section offers to
turn the correction on: **Apply residual field**. Every control explains itself after a two-second hover,
most with a drawing.

**Pulled toward a soma** (since 2.23.0; since 2.42.0 only for a cell read from a
file saved under the curve fit, which Viking's service no longer runs). Under
**Curve fit** or **Field + fit**, the section also says which of the cell's
annotations Viking's curve fit pulled
toward a much wider linked one, the cell's own rows of the Settings tab's
[Correction log](#settings), whether the layer is on or not: *Curve fit
pulled 3 annotations toward one 4× as wide or wider:* followed by their Location IDs
(Inferior Monkey c1178 under Field + fit: 1328721, 2028495 and 690259). A Location ID
selects that annotation in the 3D view, drawn yellow; its hover says how far it moved,
toward which annotation, how far along the way and what moved with it. The shut section
counts them (`off · 3 pulled`). The ratio is the Correction log's *Wider by at least*,
kept in this browser (default 4×); changing it there changes what the cell panels list.
Nothing is shown for a cell with none, or under no correction or the residual field
alone.

**Outlines moved off** (since 2.36.0). A second line names the traced outlines the
correction moved off the outlines linked to them: *Curve fit moved 22 traced outlines
off the outlines linked to them:* followed by the first 12 Location IDs and how many
more the Settings tab's Correction log lists. The fit takes an outline's centroid as a
point of the process, so where an outline takes in a lobe or the base of a branch, the
next one is moved toward the lobe though their membranes line up (Inferior Monkey
c16137's soma outline on section 547 moved 0.58 µm toward section 546's lobe). The shut
section counts them too (`off · 3 pulled, 22 off`); the ratio does not change them.

**What is drawn.** One arrow per annotation that moved, in its section plane,
**Arrow width** pixels wide on the screen at any zoom (2.5 by default, 1 to 8),
with a filled head and a shaft that fades toward its tail, so which way it
points reads at a glance. (WebGL draws a line one pixel wide whatever it is
asked, so each arrow is drawn as triangles spread across the screen by the
graphics card.)
Its **head is on the annotation as it is drawn**, the ring you already see (for
**Section correction** and **Both**; for **Current transforms** the head is where
Viking draws the annotation, which differs from the ring on screen by the
section correction when that is applied), so only its tail is exaggerated. **Exaggerate** draws every tail that many times
farther back than the true shift: a tenth of a micrometer does not show beside
a 10 µm soma. It starts at **Auto**, 2.5 % of the cell's bounding-box diagonal
over the 95th percentile of the moves (×13 on c1178), between ×1 and ×100;
**Fit** returns to Auto. **Only a shift up to *Full color at* is exaggerated**
(since 2.6.3): past it the arrow grows at true scale, so an outlier is drawn as
the arrow of Full color at plus its true excess, and a longer shift is still a
longer arrow (on c1178 at Auto ×13, Full color at 0.56 µm, a 3.99 µm correction
is drawn 10.7 µm long, where it ran to 30 µm and across the view). An arrow is
also drawn no longer than 10 % of the diagonal, but a shift that is already
longer is drawn at its true length:
the three RC2 annotations corrected by about 159 µm are three long arrows, not
2,000 µm ones. A badge (`×13`) is always on the viewport chip when the
exaggeration is more than 1, and every number the section prints is the true
shift in micrometers. **Original rings** also draws each annotation where it
was, a ring at the arrow's tail (a closed curve's traced outline, moved by the
same amount), joined to the real one by the arrow.

There are arrows at annotations only, on purpose. Between annotations there is
nothing to draw: on c1178 a shift predicted from the other annotations within 3,
10 or 30 µm on the same section explains less of its variance than zero does
(-81, -87 and -39 %), so an interpolated field would show structure that is not
in the data.

**How many.** **Only shifts above** hides moves shorter than that, in true
micrometers (0.25 µm for every section, 0.05 µm for a slice; each keeps its own
value). Every section draws the strongest 2,000 at most (the facts line says
`strongest 2,000 of 5,321` when that bites); a slice keeps 15,000. Switching
**Between** to a pair that moves things by hundredths of a micrometer (the
current transforms) lowers the thresholds so it shows something, and switching
back gives yours back (within the page session; after a reload the lowered
value stays until you move it).

**One slice at a time.** Tick it to look at one section at a time, under one rule
for everything of the cell: **the slice is drawn at full strength, and the rest of
the cell at Outside the slice of its opacity.** The slice is the plane's section
and **Slice ± sections** either side of it (0 by default: the section alone). A
translucent plane marks that section, sized to its annotations (and the arrows drawn
on it) with a small margin, not to the whole cell. The colors are the markers': the
arrows and rings of the plane's own section in the selection's yellow, those of the
sections above it in red and those below it in blue (above is the upright view's:
higher sections, unless Flip Z is on). **Outside the slice** (0.05 by default; 0
hides it, 1 draws it as strong as the slice) applies to the other sections' arrows
and rings and to the cell's surface, annotation rings, annotation wireframe,
skeleton and synapses alike: past the slice they are drawn in the same faint red
above and blue below, and the surface keeps its own color only in the band the slice
cuts through it. Looking down Z, that leaves the slice's arrows over a trace of the
cell; from the side, the cell's band at that section between a red top and a blue
bottom. (These two controls replace *Sections each side*, which hid every section
past it, and *Off the plane*, which faded the sections inside it: two fades that
overlapped, so widening the window looked like it did nothing.) While
an annotation of the cell is selected, the plane's section turns pale yellow, so the
selected annotation's own arrow (full yellow, wider, edged) stays apart from the rest
of its section, and the selection's fade (**Others when selected**, hidden while the
slice is on) is not applied on
top. The section slider, the per-section chart (one dot per
annotation, the size of its shift against its section; click or drag across it)
and the chips for the sections where the annotations moved together (`939 · 6 ·
(-0.62, +0.65) µm`: section, annotations, mean move) set it. On the render:

| Key | Slice |
|---|---|
| `]` and `[` | one section up and down |
| `}` and `{` (shift) | ten sections |
| `PageUp` / `PageDown` | ten sections |
| `↑` / `↓` | one section (shift: ten), only while no annotation is selected |
| `Home` / `End` | the first and last section with a shown shift |

Up and down follow the view: `↑` is the higher section, the lower one under
Flip Z. With an annotation selected, `↑` and `↓` walk along its links as they
always did, and the slice follows the annotation (or the red or blue marker
moved last) to its section. With nothing selected and not in slice mode, they still pitch the view.
Stepping moves no camera, adds no undo step and is not saved: the slice is one
number per volume, and a key moves every volume in slice mode by the same
amount. **Look down Z** turns the view to XY1, where the arrows are the
two-dimensional vector field of the sections shown; **Y down** looks the same
way with Y running down the screen, the way an image is indexed. Only **Reset
view** re-frames; nothing in this section does.

**Color.** **Magnitude** runs a green, teal and violet ramp up to **Full color
at** (Auto is the 95th percentile of the moves), chosen to stay legible on the
dark and the light (Light background) viewport and apart from the highlight, error and
difference colors; **Direction** gives each angle a hue, so a section shifted
as a whole is one color; **Cell color** is the cell's own. **Through the
surface** and **Opacity** are as for the annotations.

**Legend.** While a cell draws the layer, a legend sits in the bottom right
corner of the render, above the chip: the pair (`Section correction`,
`registered → corrected`), the exaggeration (`×13`), and the colors: the ramp
with its ends and middle in µm (`≥0.56 µm` when some moves are longer than
**Full color at**), the direction wheel (+X to the right, +Y up, in the volume's
X and Y), or the cell's color. It follows the inverted viewport.

**Facts.** The chip beside **Show position shift** says how many arrows are
drawn (`429 shown`, `strongest 2,000`); its hover has
`429 of 2,183 moved shown · median 0.11 · 95% 0.56 · max 3.99 µm`, counted on
the annotations on screen, and the server's verdict on the links between
annotations of adjacent sections: `median step 0.237 to 0.182 µm · 65% shrank,
29% grew · over 1.5 µm 116 to 71`. The chip at the bottom of the
render (`Shifts · ×13 · section 939 (84.51 µm) ±5 · 53 shown`, with a stepper in
slice mode and an Off button) is there while a cell draws the layer; with
several cells it lists each one's exaggeration. Selecting an annotation adds
`shift 0.14 µm (+0.12, -0.08)` to the pick readout.

**The selected annotation's own arrow.** With an annotation selected (a triple
click: the yellow ring), its arrow is drawn in the selection's yellow, wider than
the rest, over a dark edge and over everything, with the ring where it was in the
same color while **Original rings** is on; the red marker's and the blue marker's arrows are drawn in red and
blue. **Arrows** and **Original rings** are the switches for these too: with the
rings off, no ring is drawn, the selection's included. It is drawn whatever **Only shifts above**, the 2,000 cap or the slice leave
out, at the exaggeration the layer uses (the badge). Every other arrow and ring is
drawn at **Others when selected** of its opacity (0.06 by default, almost nothing;
0 hides them, 1 leaves them as they are), until the selection goes. An annotation the pair did not
move has no arrow, and then nothing is dimmed. The marker table under the readout
has a **Shift µm** column: each marker's true shift, with X and Y in its hover. The
**↗** beside each row's Viking numbers shows that annotation in Viking (as the
right-click menu's Open in Viking does; Windows only).

The layer follows the cell's visibility, volume placement and Z range, Flip Z and
the orthographic camera. It is never picked, and adds nothing to the scene's
bounds. The settings are saved with the cell, travel with **Apply this cell to**
the others, and are undoable. The data are what the viewer already holds: the
shift of each annotation comes with `/nodes`.

### Moving an annotation by hand

Where Viking's section correction leaves an annotation off its neighbors, you can
move it further yourself. Nothing is written to Viking: a move is kept with the
cell in this page (and in its saved sessions), sent with each load of the cell,
and the server draws everything from a copy of the cell with the move applied --
the surface, the rings, the skeleton, exports and measurements.

**Start.** Select an annotation (a triple click on its ring), then press `g`, or
choose **Move annotation … by hand** in the right-click menu, or the ✥ in its row
of the marker table. The arrow keys move the marker they act on: the yellow
selection, or the red or blue marker chosen or moved last. A panel under the
marker table shows:

- where the annotation is, as moved: X, Y and Z in µm and its section (with
  Viking's section beside it after a Z move);
- how far it has been moved (ΔX, ΔY in µm, ΔZ in sections), and *not yet in the
  surface* until **Done** draws it;
- the viewport's axes: a small drawing of the volume's X (red), Y (green) and Z
  (blue) as the screen sees them, with Xp to the right and Yp up;
- the axis a step follows, and the step (0.01 to 1 µm, 0.05 by default);
- **Keep moves ⏎** and **Done: re-render ⇧⏎**, and how many moves the surface is
  behind (*The surface is 3 moves behind: Done draws them (one build)*).

| Key, in move mode | |
|---|---|
| `←` `→` | one step back or forward along the axis (Shift: ten steps; Alt: a tenth) |
| `1`–`7` | the axis: X, Y, Z, Xp, Yp, Zp, Shift |
| `b` | a box: the next drag picks every annotation of the cell inside it (Alt-drag: takes them out) |
| ⌘-click (Ctrl-click) | add an annotation to what a step moves, or take it out |
| `d` | the drag on or off: a drag over the view moves what a step moves, in the screen's plane |
| `s` | straighten what a step moves, toward the Target: a smooth curve through its neighbors along the skeleton, a straight line, or a drawn guide |
| `g` | draw a guide to line up what a step moves: an arrow (two clicks) or a curve (clicks, then `Enter`). (Outside move mode, `g` starts it.) |
| `Enter` | while a curve guide is being drawn: finish it; else keep the moves: the set starts over with the chosen annotation alone; nothing is built |
| `Shift+Enter` | done: leave move mode and draw the surface again, once, with every move kept |
| `Esc` | the first of: let go of an armed box; stop drawing a guide; put back a drag under way; put back a straightening (and take its guide off the view); back to the chosen annotation alone; done (as `Shift+Enter`) |

**The axes.** **X** and **Y** are the volume's. **Z** moves one section a step,
whatever the step size: an annotation is a disc or an outline in its section's
plane, never between two, so a Z move puts it on another section. **Xp**, **Yp**
and **Zp** are the viewport's: right on the screen, up it, and out of it toward
you. They move the annotation in its section plane, along the screen axis laid
flat into the plane (a full step whatever the view's tilt), and never off it:
where the axis points along Z (within about 14°: Yp seen from the side, Zp seen
from above) it moves nothing and says so; choose another, or **Z** to put the
annotation on another section. (Until 2026-10-20 such an axis stepped a section
at a time, which carried the annotation along its own process.) **Shift** follows the annotation's own shift, the arrow of the
pair Position shift draws (else the section correction): `→` carries on the way
the correction went, `←` goes back toward where it was.

**Moving several at once.** **Move** in the panel says what a step moves:

- **This one**: the chosen annotation, and any you add by hand (below);
- **Its section**: every annotation of the cell on the chosen one's section, for a
  section that is off as a whole;
- **Sections**: every annotation of the cell on the sections from and to (both
  included); **Red to blue** sets them to the sections between the red and blue
  markers, so ↑ and ↓ can mark the run first.

Any number more can be added by hand, or taken out, whatever the scope:

- **⌘-click** (Ctrl-click on Windows) on an annotation of the same cell adds it, and a
  second ⌘-click takes it out again. It takes the annotation a triple click would choose
  there: on a surface whose annotations are not drawn, the one the readout names. A
  ⌘-click on an annotation that Its section or Sections moves takes it out of the set.
  Once the set has moved, ⌘-click an annotation's pale ring (where its move puts it) to
  take it out. Its move stays, and so does its own ring, drawn there under the pale one:
  a second ⌘-click there puts it back. Where a chain's rings overlap, zoom in first: a
  ⌘-click takes the pale ring nearest the pointer, within 3 pixels. A ⌘-drag still turns
  the view.
- **A box**: press `b`, or **⬚ Box** in the panel, then drag over the view. The drag
  draws a dashed rectangle in the marker's color instead of turning the view, and every
  annotation of the cell whose center is inside it joins the set: through the surface,
  where the moves put them, and leaving out what the cell's Z range and the crop cut
  away. Hold Alt (Option) while you drag to take the annotations inside out instead. A
  box is used once (press `b` again for the next), and `Esc` lets go of an armed one.
- **Clear (Esc)** goes back to the chosen annotation alone: everything added or taken out
  by hand goes, and the scope is **This one** again. The annotation the panel moves always
  moves, and a set holds annotations of one cell.

**The set belongs to the chosen annotation.** Choose another annotation (a triple click on
its ring), or click on empty space to let go of the selection, and the set starts over:
the new one alone, on **This one**. The red and blue markers leave it as it is (Sections
takes its run from them), and so does the **Manual moves** section's **Apply**, which draws the cell again and puts the
same annotation back. (In 2.176.0 the picks were kept per cell, so a set picked for one
annotation moved again with the next one chosen, until the page was reloaded.)

Each annotation of the set gets the same step from where it already was, so earlier
moves stay apart. While a set holds more than one annotation its rings are drawn in
pale yellow where the moves put them, the panel counts them (`Moving 37 annotations
on sections 1103–1105 (2 added, 3 taken out by hand)`), and **Undo these moves**
takes the whole set back.

**Dragging with the pointer.** Press `d`, or **✥ Drag** in the panel (or **Drag to move**
in the right-click menu), and a drag over the view moves what a step moves, instead of
turning the view: the chosen annotation follows the pointer in the screen's plane (Xp and
Yp; Zp held), and the rest of the set by the same amount. It works in any orientation, so
first square the view to the sections: double-click the view cube's **+Z** or **−Z** face twice
(the viewpoints XY1 and XY2); seen
straight down Z the set stays on its sections. In a tilted view the screen's plane crosses
the sections, and a drag carries the set onto other ones, rounded to whole sections (the
status line says how far the screen is off the sections). A drag is held at the limits
(100 µm in X and Y, 50 sections), and the status line says so until it is moved back. `Esc` during a drag puts the set back where the drag
found it. While the drag is on, a click is still a click (a triple click chooses an
annotation, a click on empty space lets go), a drag with Shift, Ctrl, ⌘ or Alt held still
rolls or turns the view, the right drag pans and the wheel zooms. `d` again turns it off.
The moves are made at once, as a step's are, and kept with `Enter`.

**Straightening a zigzag.** Where the skeleton zigzags from one annotation to the next
(each a little to one side of the process, then to the other), pick the stretch (a box, ⌘-clicks,
**Its section** or **Sections**) and press `s`, or **〰 Straighten** in the panel (or **Straighten
these** in the right-click menu). Each picked annotation moves toward a smooth curve through its
neighbors along the skeleton, in X and Y on its own section; Z never changes. What stays put:

- the annotations just outside the stretch at each end (its *anchors*): the curve runs through
  them, and leaves each along the skeleton beyond it, so the stretch joins the rest smoothly;
- a picked branch point (three or more links): it splits the pick into runs, each straightened
  on its own;
- the end of a run that is a tip of the skeleton, and a picked annotation with no links.

The curve keeps bends longer than about two links (twice the stretch's typical distance from
one annotation to the next) and takes out shorter ones, so a dendrite's own curve survives even
a long pick while a zigzag goes. An annotation far off the others (a section drawn out of place,
a link that jumps) is believed less and less as the curve is fitted again, so it is brought back
instead of bending the curve toward it; the same holds for an anchor on such a section, and up
to three annotations beyond each anchor along the skeleton help place the curve. So a section
drawn out of place is fixed by choosing one of its annotations, **Its section**, then `s`.
On Nasal Monkey c8 as the app draws it (live registration), stretches of nine annotations that
zigzag went from 0.15–0.20 µm off the line between their neighbors, on average, to
0.01–0.02 µm, each annotation moving about 0.1 µm (at most 0.4 µm); section 1420, drawn 32 µm
off its neighbors, came back to 0.05 µm off them (27 of its 31 annotations moved).

Once you straighten, a row opens in the panel with **Target** and **Intensity**:

- **Target** says what the annotations go toward. **Smooth curve** (the default) is the curve
  above. **Straight line** is the line through the two anchors: where the run's sections climb
  (or fall) one way from anchor to anchor, as along a process running through the sections, each
  annotation goes where the line crosses its section, so the run lies on the line exactly; where
  they do not (a run lying in a section, or turning back in Z), each goes onto the line as seen
  from above. A line needs its two anchors apart; a run whose anchors sit at one place is held.
  **Guide** lines them up on an arrow or a curve you draw (below).
- **Intensity** sets how far, from 0 to 100 %, whichever the Target: 100 % all the way, 50 %
  half way, 0 % not at all. Moving it straightens again from where the annotations were before.

On the same c8 stretch of nine (0.150 µm off the line between their neighbors on average), the
Smooth curve left 0.016 µm, the Straight line 0.034 µm (it also takes out the stretch's own
gentle bend), and an arrow drawn beside it 0.042 µm.

**Lining up on a guide.** Press `g` (or **↗ Guide** in the panel, **Draw a guide to line them up**
in the right-click menu, or Target **Guide**), then click in the view. An **Arrow** takes two
clicks, where it starts and where it points; a **Curve** takes as many as you like, a smooth curve
through them, finished with `Enter` or a double click. A click while drawing chooses nothing, and
the view still turns, pans and zooms. As soon as the guide is drawn the picked annotations move
onto it, and it stays on the view with a handle at each point: drag a handle and they follow.
**Arrow | Curve** draws the other kind, **Draw again (g)** starts over, and `Esc` while drawing
lets go of it. What goes on the guide:

- **Centers**: each annotation's center;
- **Facing edge**: the edge of its disc facing the guide, so the discs line up beside it;
- **Left edge** or **Right edge**: that edge, left or right as you walk the guide from its
  first point to its last (to the arrow's head), so all the discs sit on one side of it.

A guide is drawn on the screen, so its depth is chosen for you: each click is placed on the plane
through the middle of the picked annotations, facing you. What matters is how the guide looks:
each annotation moves in X and Y on its own section (Z never changes) by the least that puts it on
the guide as you saw it when you drew it. So draw it looking along Z (the view cube's **+Z** or
**−Z**) for a stack of sections seen from above; in a tilted view it still works, and an
annotation whose section is seen edge-on (the guide crossing it along Z, as in a side view) is
held and the status line says so. **Intensity** applies to a guide too.

`Esc` (or **Put back**) undoes the straightening and takes the guide off the view, and anything
else (a step, a drag, a box, `Enter`, another annotation chosen) keeps it. The moves are ordinary
manual moves: drawn before the surface, listed in **Manual moves**, taken back by **Undo these
moves**, built at **Done**. The status line says how many moved, in how many runs, how far, and
what was held (*Straightened 9 annotations in 1 run: 0.141 µm on average, 0.432 µm at most*).

**Keep, then Done.** Move as many annotations and sets as you like, and draw the surface
once at the end. Each step is kept on the cell as it is made, and saved with the page at
once. `Enter` (**Keep moves ⏎**) ends a set: its moves stay, the set starts over with the
chosen annotation alone, and nothing is built, so choose the next annotation and go on.
**Done: re-render ⇧⏎** (`Shift+Enter`, `Esc` once there is nothing else to let go of, the
panel's ✕, or **Done: re-render** in the right-click menu) leaves move mode and builds the
surface again, once, with every move kept. Until then the panel says how many moves the
surface is behind, and so does the cell's **Manual moves** section (*3 · 3 not applied*).
A reload of the page, or leaving the tab, loses nothing: the cell comes back drawn with
every move kept. **Undo these moves** in move mode waits for Done too; the **Manual
moves** section's **Delete**, **Reset all** and **Apply** build at once.

**Drawn before the surface.** The annotations' rings are drawn where the moves put them
at once, and so are the yellow ring and the skeleton (when it is shown): its line through
a moved annotation bends to where the move puts it, step by step, and the arrows (Show
moves) run from where the correction drew each annotation to where it was moved. A triple
click or a ⌘-click takes an annotation where its ring is drawn now. Only the surface waits
for Done (or the section's **Apply**). On Inferior c1178 keeping a set took 1.6 ms and
drawing its 2,254 rings again at most 27 ms; Done drew the moved surface 0.9 s after
`Shift+Enter`, with three moves (2.180.0). The server applies the move set to the copy
of the cell it holds for the cell's registration setting -- no request to Viking
-- and the cell is drawn again; the selection and the markers follow their
annotations. While it builds, the cell stays on screen as it was, and each part
(surface, rings, skeleton) is replaced as its new one comes. Surfaces built with
an earlier set stay cached, so undoing a move draws its surface at once.

**Only the part that moved is built again** (Voxel remesh, Hybrid, Convolution,
Ultraliser: the techniques that contour the whole cell on one grid). When move
mode starts, the server keeps the grid the cell's surface was contoured on (built
in the background if the surface came from the cache); Apply builds the moved
copy on that same grid and contours again only the blocks whose field the moves
changed. The result is exactly what contouring every block on that grid gives, and
everywhere else the surface keeps its triangles, where a fresh build would have
moved all of them slightly (its grid follows the whole cell's area). On Inferior
c1178, one dendrite annotation moved: 2 of 2,456 blocks contoured again. A disc of
a soma that was built as one field moves that whole field (its level is fitted
to the whole soma), so all of the soma is contoured again. Grids are kept only for
cells move mode was started on or that have moves, at most 512 MB of them on the
server, the oldest let go first (`SBFSEM_GRID_CACHE_MB`); a cell nobody moves costs
nothing.

The steps after the contour are local too, where they can be. **Smoothing** (Taubin,
Smooth passes) is done again only for the vertices a few edges from a block that
changed; every other vertex keeps the place the last build smoothed it to, which is
the same, to the bit, as smoothing the whole surface. **Ties** (the wires that join
the surface's separate pieces) are the last build's when the surface still falls
into the same pieces, the change is inside one of them, and every other piece is
farther from it than the longest tie (**Join gaps µm**, 20 µm); otherwise the gaps are searched
again, as before. **Decimation** to the Face cap still runs on the whole surface: it
removes the cheapest edges across the whole cell until the count is reached, so
where it stops depends on every part of the cell, and a local version would leave a
seam of undecimated triangles around each move. On c1178 a reused Apply is
then about 1.5 s of building instead of 3.2 s (the result identical to tying and
smoothing the whole surface).

**Kept with the registration setting.** A move is made from where the cell's
Registration settings drew the annotation, so each cell keeps its moves under the
setting they were made under (Residual field correction with the current transforms
on, say; moves made under Curve fit or Field + fit before 2.42.0 are the residual
field's now, the latest move of an annotation kept). Switching the Registration settings draws the cell with that setting's
moves, if it has any, and keeps the others for when you switch back; the
**Manual moves** section says how many are kept under other settings.

**The list.** The cell's **Manual moves** section lists every move under its
current setting, newest first: Location ID (click: select it and look at it),
section, ΔX, ΔY and ΔZ; ✕ deletes one, the boxes and **Delete** delete several (a
click on a section number ticks every move on that section, Shift-click on a box ticks
the rows between it and the last one ticked),
**Reset all** deletes them all (the other settings' stay), **Apply** applies moves
not yet in the render, and **Move…** starts move mode. **Show moves** draws an
arrow for each moved annotation, from where the correction drew it to where it was
moved, at true scale: light gray, or the marker's color for a chosen one. Position
shift's arrows still end where the correction drew the annotation, so the two
read one after the other. The pick readout's and the marker table's Viking numbers
take a move back, as they take the correction back: they name Viking's own place.

A move is at most 100 µm in X and Y and 50 sections in Z, farther than any registration
error seen and short of a typo; the panel's Moved line names the limit on an axis that has
reached it. Moves travel with undo
and redo and with saved sessions, not with **Apply this cell to** (they are this
cell's annotations); the bulk SWC archive is built from each cell's plain copy.

### Visualizations: a cell's whole look at one pick

An open cell's second line is its **Look** (and, beside it since 2.114.0, its
**Render** list: *A render of a cell's own*, above): a dropdown of visualizations, each a
cell's whole look under one name -- the technique and every render option, the
surface's material and opacity, what is shown (surface, wireframe, annotations,
annotation wireframe, skeleton, synapses and each synapse type, Position shift,
manual move arrows) and every color, width and opacity of them. Choosing one draws
the cell so; what a visualization leaves out is the default, never what the cell
had. A cell keeps its own color (so a look given to many cells still tells them
apart), its Z range, its Registration settings and its manual moves. The dropdown
names the visualization the cell shows exactly, or says *Custom look*. What the
line used to say -- the volume, the technique, the label -- is the hover of the
line and of the volume tag.

The list starts with the lab's own looks, read from the workspaces saved on the
server, three that put one thing forward, and MATLAB's Golgi render:

| Visualization | What it is |
|---|---|
| App default | What a cell loaded for the first time has (2.103.0): Voxel remesh, a fully opaque surface, and the annotations on, in the opposite hue to the surface (*Hue turned from the surface* at 180°), not through it, so they show where they come out of the surface. Before 2.103.0 a surface at 0.92 and nothing else |
| James · Closed curve in clay, skeleton and rings | Closed curve at 0.125 µm (curved links, bodies joined within 0.25 µm), a clay surface at 0.35, the skeleton as 0.1 µm tubes, fine dark rings (James's workspaces of 2026-10-16; their Smooth discs and outlines are left off, since the app moves no annotation by default) |
| James · Hybrid in glass, colored by IPL depth | Hybrid under Voxel remesh colored by depth, a glass surface at 0.8, faint blue rings (2026-09-18) |
| James · Faint surface with synapses | a 0.16 surface colored by depth, postsynapses as 0.3 µm ovals, ribbon presynapses hidden (2026-08-29) |
| Crystal · Skeleton and rings, no surface | Hybrid, the surface hidden, the skeleton as lines and bright yellow rings (Crystal's RC2 workspaces and the shared ALLofUS ones) |
| Becca · Skeleton over the annotations | the skeleton as 0.08 µm tubes over the rings through a barely-there surface; Becca has no workspace saved here, so this one is put together from her skeleton work |
| Emphasis · Skeleton | 0.15 µm skeleton tubes over a faint matte ghost of the surface |
| Emphasis · Annotations | every ring at full strength through a faint surface |
| Emphasis · Annotation error service | what Viking's section correction did: Position shift on with each annotation's ring where it was, the rings where they are, a translucent surface, and manual move arrows |
| Golgi · Flat silhouette from above | MATLAB's `golgi.m`: the surface alone, solid and *Unlit*, seen straight down Z in 2D on a light background, like a Golgi-stained flatmount. It is the one look that also sets the page's view: it ticks Display's *Light background* and *2D*. Each cell keeps its color; make it black for MATLAB's black on white, or untick *Light background* and make it white |

**Your own.** *Save this cell's look as…* keeps the open cell's look under a name;
it is then in every cell's list under *Yours* (*Saved in this browser* with nobody
signed in), and saving under a name already there replaces it. *Manage, share and
import…* opens a small window with every visualization and a box for each:
**Delete** removes the ticked ones you saved, **Save to a file** saves the ticked
ones (or every one you saved) as a `.sbfsem-vis.json` file to send to someone, **Import from a file…** brings
in the looks of such a file (one of the same name is replaced), and **Apply to this
cell** applies the one ticked. A file holds only what differs from the defaults, so it
reads as what the look is, and names its Tube depth even at the default (version 3,
2.197.0). A file saved before names none and opens at Tube depth 0, the default it
was written against.

**From the render.** The right-click menu of a cell (on the render or its row) has
the same list under **Visualizations**. Choosing one draws that cell so and, with
more than one cell loaded, offers **Apply changes to…** where the menu was, as at the
foot of Render settings: a row **Appearance + render** and a row **Appearance only**, each
with **all cells**, **selected cells** (sel box ticked) and **visible cells** (eye open),
with their counts (2.198.0; 2.167.0 offered all and enabled (selected) only; before it,
**Apply "…" to all N cells** and, since 2.165.0, **Appearance only**):

- **Appearance + render** gives those cells the whole look: what is shown, colors,
  finish and opacity, and its render technique and options.
- **Appearance only** gives them the look's appearance and leaves each cell's render its
  own; the cell the look was chosen on goes back to the render it had, and no other
  surface is built again.

The cell the look was chosen on is always among the cells a choice acts on, so there is
no *this cell*; a group with no other cell in it is greyed out. An appearance+render choice
that would change the render of cells given a render of their own (one other than their
default, as the list marks them) asks once first, naming them: **Override** gives them
the look's render too, **Keep their render** gives them its appearance only. Any other
click (or Esc) takes the offer or the question away, and only the one cell changed.
Where the look changed that cell's render, **Keep c…'s render** gives it back its own
render with the look's appearance. The same offer, below the dropdown, follows a look
chosen from an open row's **Look** dropdown, with one cell loaded too (Keep c…'s render
alone). **Apply this cell's visualization to** at the foot of the cell
panel copies an open cell's appearance to all, the selected or the visible cells, each
keeping its own render (only IPL-depth coloring goes with it, and only the cells it
changes are built again).

Since 2.119.0 the looks you save are kept on the server under your sign-in, so
every computer you sign in on has them, and a delete on one reaches the others; the
browser keeps a copy (the Settings tab lists it as *Saved visualizations*; cleared,
it comes back from the server at the next start). The first time a browser meets
your sign-in, the looks it kept before join those on the server, a name once (the
server's when both have it). Files are for sharing with someone else. With nobody
signed in, the looks stay in the browser: save them to a file to keep them through a
reset or take them to another computer.

### Choosing a color

Every color swatch in the app opens the same picker, whatever the browser
(each used to open the browser's own: a small popup in Chrome and Edge, the
macOS color window in Firefox and Safari, which stays until closed by hand).
A hue and saturation wheel with a brightness slider under it; the old and the
new color side by side (click the old one to put it back); hex and R G B
fields; **⌖** picks a color from anywhere on the screen (Chrome and Edge
only, the browsers that offer it); **+** saves the color as a swatch, kept in
this browser (right-click a saved swatch to remove it). Below are the cell
palette and the colors already in use. The render follows as you drag. Click
anywhere else, or press Esc, to close it; arrow keys move the wheel's marker.

### Render settings are per cell

The Render panel is an editor, not a global switch. Changing a control does not
rebuild anything on its own — a mesh build is seconds of server time, so it
happens when you ask for it:

- **loading a neuron** gives it whatever the panel currently says;
- **Apply changes to… this cell** rebuilds the cell open in the panel;
- **… selected cells** rebuilds the cells whose sel box is ticked (called the
  enabled cells from 2.170.0 until 2.192.0, when the buttons were *Apply to enabled* and
  *Apply to all*);
- **… visible cells** rebuilds the cells shown in the render (their eye open);
- **… all cells** rebuilds every loaded neuron;
- **Rebuild all renders** re-fetches everything under each neuron's *own*
  settings, discarding the browser's mesh cache.

So a cone pedicle drawn as a closed-curve volume and a ganglion cell drawn as
Line3 cylinders can sit in the same scene, each in its correct place. A shut
row in the Loaded list shows a two-letter tag for the cell's volume (`im`, `rc1`,
…) whose tooltip names the technique and says when the cell is colored by IPL
depth; an open row spells out the volume and the technique under the cell's
number. Selecting a neuron loads its settings back into the panel, so the panel
always describes the cell you are looking at.

Each Apply button counts the cells it would act on (**selected cells (3)** when
three are ticked), and when every one of them already uses the panel's settings the
status line answers "Those cells already use these settings" and nothing is
rebuilt. The note above the buttons says whether the panel matches the ticked
cells ("matches c943", "2 of 3 differ"; hidden until 2.56.0). Exports use each
neuron's own method, so a `.stl` matches what is on screen rather than what the
panel happens to say.

### Navigation

Left-drag orbits, the wheel zooms, and **right-drag pans** (two-finger drag on a
trackpad). Orbiting has no stops: drag past straight up or straight down and the
view carries on over the top, turning the scene upside down if you keep going —
press `m` to set it the right way up again. Panning is in the plane of the
screen, so a neuron viewed edge-on still slides the way you expect.

The line at the top right of the render lists these drags and keys. When the
render is too narrow for it to sit beside the pick readout (under about 785 px
of render width: a window of about 1090 px with the cell list at its default
width), the line folds into a **?** at the top right; click it to open the
list under the readout, and its **✕** to fold it again. The **?** shows only
while the line is folded, at every width; the open line folds with its own
**✕** (2.159.0), so no **?** sits beside it. Folded, the pick readout keeps
to the width left beside the **?** and the view cube: a field too long for it
goes onto two lines (the cell, then its µm; the Location ID, then its volume),
the marker table scrolls sideways inside its own box, and the move panel's
lines wrap, so the page never scrolls sideways.

**Wheel zoom is aimed by the mouse pointer** (as in Autodesk Fusion 360): the
camera dollies along the ray under the pointer, so zooming in with the pointer
off-center pulls that part of the view toward the middle of the screen — the
further the pointer is from screen center, the more angled the zoom. With the
pointer dead center it is a straight in-and-out zoom. The keyboard `z`/`Z` zoom
stays centered.

**Zoom and pan are scaled by what the pointer is over.** Each wheel notch covers
5 % of the distance to the surface under the pointer, and a right-drag keeps the
surface you grabbed under the pointer, at any magnification — so you can keep
zooming toward a surface for as long as you like, and the view stays as quick
to pan and turn close up as it is from afar. Over empty space the wheel keeps
the step it had when the pointer left the cell, and within a quarter of a micron
of a surface the step stops shrinking and the wheel carries on through it. The
near clipping plane follows the zoom, so a surface is no longer cut open as you
approach it. (Before 2026-09-18 the step shrank against an invisible pivot
point: after a long zoom every notch, pan and turn crawled until you zoomed back
out.) Orthographic zoom is a magnification and was never affected.

**Single-axis rotation** holds a modifier during a left-drag, and every axis is
the *viewport's*, not the volume's — after a roll they follow the rolled
screen:

| Modifier + left-drag | Rotates about |
|---|---|
| shift | the axis coming out of the screen (roll) |
| ctrl | the screen-horizontal axis only (pitch) |
| ⌘ (alt on Windows/Linux) | the screen-vertical axis only (yaw) |

The MATLAB `RenderApp` keyboard navigation is preserved alongside it:

| Key | Action |
|---|---|
| arrows | azimuth and elevation, 5° per press (`↑` and `↓` step the Position shift slice instead while it is on and nothing is selected; with an annotation selected they walk along its links) |
| `g` | with an annotation selected: move it by hand ([Moving an annotation by hand](#moving-an-annotation-by-hand)); in move mode `←` `→` move it, `1`–`7` choose the axis, `b` and a drag pick every annotation in a box, `Enter` keeps a set's moves, `Shift+Enter` or `Esc` is done and draws the surface again |
| `q` `e` | roll about the view axis, 15° (shift, or `Q` `E`: 90°) |
| `z` / `Z` | zoom in / out |
| `m` | reset the view (since 2.26.1 wherever the focus is, not only after a click in the render; not while typing in a box or with a dropdown focused) |
| `1`–`5` | what every loaded cell shows (since 2.126.0; see [Show presets](#show-presets-keys-1-to-5)) |
| `[` `]` `PageUp` `PageDown` `Home` `End` | step the Position shift slice, while it is on |
| `p` | turn about the point under the pointer from now on, or about the middle of the view again (see below; also wherever the focus is) |
| `f` | full screen on or off (see below) |
| `c` | copy the picked point as “X Y Z downsample” for Viking's Goto Location (on a webKnossos cell, “X, Y, Z” for webKnossos's Position box); since 2.181.0 wherever the focus is, with the pointer over the view (see below) |
| `i` | copy the Location ID the readout names (the annotation under the pointer) for Viking's Goto Location ID (none on a webKnossos cell); since 2.181.0 wherever the focus is, with the pointer over the view |

### Show presets: keys 1 to 5

Since 2.126.0 the number keys switch, for every loaded cell at once, which of its
surface, its annotations and its skeleton are shown:

| Key | Shows |
|---|---|
| `1` | the skeleton |
| `2` | the skeleton and the annotations |
| `3` | the surface, the annotations and the skeleton |
| `4` | the surface and the annotations |
| `5` | the surface |

Nothing else changes: the wireframe, the annotation wireframe, the synapses and the
Position shift stay as each cell has them, so do its colors and widths, and a hidden
cell stays hidden. Each press is one step for Undo. The same five are in a cell's
right-click menu under **Show, every cell**, the one every cell shows now ticked.
The keys work in the 3D render only, and not while you type in a box, with a list or
menu open, or in move mode, where `1` to `7` choose the axis.

They draw at once because what they show is fetched ahead: a second after the last
cell is drawn, each cell's skeleton, and its annotations when they are off, is asked
for in the background, one cell at a time, and kept. On Inferior Monkey c1178 the
skeleton took 0.7 s to arrive the first time it was shown before; drawing it from
what is in hand takes 13 ms. The annotation wireframe and the synapse markers are not
fetched ahead (the presets do not show them); once shown, each is kept.

Since 2.149.0 a surface that neither shows nor is drawn as a wireframe is not built.
Load, restore or Apply with `1` or `2` on (or Show surface and Show wireframe both off)
and the server is asked for the skeleton and the annotations only; Apply says
*surface hidden, built when it or its wireframe is shown*. Press `3`, `4` or `5`, or
show the surface or the wireframe in the cell's panel, and it is built then, with the
settings the cell has. A surface this tab already holds is kept and shows at once.

### Where a turn pivots, and choosing the point

Every turn of the view pivots about one point: a drag with or without shift,
ctrl or ⌘/alt, its glide, the arrow keys, `q` and `e`, the view cube and the
viewpoint buttons. Unless you choose one, that point lies on the line through the
middle of the picture, at the depth of what is there, so whatever is in the middle
stays in the middle as you turn.

**The depth is measured again as a turn starts** (since 2.34.0) when it has plainly
gone off what is in the middle. The wheel keeps the depth of the last surface it was
over while you zoom over empty space, and Orthographic never moved it at all, so
zooming in past a thin process left the pivot behind it, and the next turn threw the
process out of the picture. Measured on Inferior Monkey c943, the pointer held still
80 px beside a thin process: after 17 wheel steps the process was 5.1 µm away and the
pivot 23.1 µm behind it, and a 60 px drag (about 32°) moved the process 1,561 px, off
the 1,134 px view; now the same drag moves it 144 px and it stays in view. A view
framed by Reset view is far inside the line (the pivot within a quarter of the
picture's half height of what is in the middle), so its turns are as they were.

**To keep something away from the middle in place while you turn, put the pivot on
it** — zoomed in on a process near the edge of a large view, a turn about the middle
swings it out of the picture:

- point at it and press **`p`**; or
- right-click it → **Rotate about this point (P)**; or
- tick **Pivot** in the toolbar, then click the point (the pointer is a crosshair until
  you do; `p` or `Esc` stops waiting).

On a cell the pivot goes to the middle of the annotation there, so a process turns
about its own axis; pointing at empty space just beside a thin process finds the
nearest annotation within 24 px. Close up on a soma, where that middle is more than a
quarter of the picture away from the point you pointed at, it is that point instead.
Setting it moves nothing.

While it is on, an amber ring marks the point (drawn over the render, and seen through
whatever is in front of it), the label
**Rotating about a point** sits under the view cube, and the Pivot box is ticked.
Every turn then keeps the point at the same pixel and the same distance (the browser
check measures 0.00 px of movement over a plain, shift, ctrl and alt drag, the arrow
keys, `q`, a cube turn, XY1 and a cube drag). Zooming in keeps it.

It turns off with `p`, `Esc` (after any selection: one `Esc` per thing), a click on
the label, unticking Pivot, **Reset view**, a jump to an annotation (a table row, a
Location ID, a Viking location; the jump puts its point in the middle, where turns
are about it anyway) and **Flatten IPL**; and by itself when the point leaves the
picture, when you zoom out to more than 4× the scale you set it at, or when its cell
is hidden. The status line says which. **Flip Z** and a volume placement carry it with
its cell. It belongs to the page: it is not saved with the session or a workspace,
and a reload starts without it. Render compare's panes have it too, one for every pane
with Sync cameras (see *The pivot point* under [Render compare](#render-compare)).

### Full screen

**Full screen**, under the end of the status line when it is pointed at (or `f` with the render
focused), fills the screen through the browser's Fullscreen API, on every tab. The
browser's own full screen does the same: **F11** in Chrome, Edge and Firefox on Windows
and Linux; on macOS **⌃⌘F** in Chrome, Edge and Safari and **⌘⇧F** (or ⌃⌘F) in Firefox;
recent macOS also has the globe/fn key with F. Since 2.86.0 the page is laid out in full
screen as in any window of that size, by its size tier (*The page's frame*, above): the
status line stays, and the cell list stays as its **◀** and **▶** left it (until then
full screen hid a title bar, moved the status line into the tab row and folded the cell
list). The line the page shows on entering full screen is taken back when it ends. Leave
with `f`, the button (*Exit full screen*), Esc (Fullscreen API only) or the browser's
shortcut. Safari with *Always Show Toolbar in Full
Screen* on keeps its toolbar, which the page cannot see past; the button
and `f` work there regardless.

### Dropdown lists in a virtual machine

On Windows and Linux, Chrome and Edge draw the list of a dropdown as a window
of its own, apart from the page. In some virtual machines that window does not
draw, draws in the wrong place or takes no clicks (reported from Chrome in a
Windows 11 ARM64 guest under Parallels on a Mac). macOS and Android use the
system menu instead and never show the fault.

**In-page dropdowns**, a checkbox in **Display & context**, draws the list
inside the page instead, where the page's own surface carries it. The dropdown
you see and click is still the browser's; only the list that opens from it is
replaced. A list opens with a click, and from the keyboard with **Space**,
**Enter**, **F4** or **Alt+↓ / Alt+↑**, exactly the keys that open the
browser's own. The arrow keys alone still step the value in place, as they do
in Chrome on Windows. In an open list ↑ ↓ Home End and Page Up/Down move,
letters jump to a row, **Enter**, **Space** or **Tab** pick, and **Esc** closes
only the list. A click on empty space or on the 3D view closes it without doing
what that click would have done (it will not pick a cell); a click on a button
or on another dropdown works at once, in the same click.

- **The default** is on in Chrome, Edge and other Chromium browsers on
  Windows, Linux and ChromeOS with a mouse or pen, and off on macOS. The box is
  remembered in this browser (`sbfsem:select-lists`). Tick it if lists draw
  blank, in the wrong place or ignore clicks; untick it to get the browser's own
  back.
- **Touch screens always use the system list**, whatever the box says, and
  Firefox and Safari keep their own lists (the box is hidden there).
- **What it does not cover:** the suggestions that drop down from a typed field
  (the edge-type box in Connectivity) and the small tooltips that appear when
  the pointer rests on a control are also drawn by the browser; if those
  misbehave in the same machine, say so.

If dropdowns still fail with the box ticked, these narrow it down, in order of
what each one teaches per minute:

1. **A 30-second test of the cause.** Paste this into Chrome's address bar
   inside the machine (it needs Chrome 135 or newer):
   `data:text/html,<select><option>One<option>Two<option>Three</select> <select><option>One<option>Two<option>Three</select><style>select:last-of-type,select:last-of-type::picker(select){appearance:base-select}</style>`.
   The left dropdown is the browser's, the right one draws its list inside the
   page. Left fails and right works: the separate window is the cause, and the
   in-page list is the fix. Both fail: the page itself is not being drawn
   properly, and no list can help; go to 3 to 6.
2. **Use the keyboard** meanwhile: Tab to a dropdown and press ↑ or ↓ (they
   change the value without a list on Windows), or type the first letters of the
   entry you want. The viewer listens to both `input` and `change`, so it
   behaves the same as a click.
3. **Parallels, View menu:** leave Coherence, and try Window or Full Screen.
4. **Chrome:** open `chrome://settings/system` and turn off *Use graphics
   acceleration when available*, then restart; or try another backend under
   `chrome://flags/#use-angle`.
5. **`chrome://version`** should say `(arm64)` on an ARM guest; an x64 Chrome
   running under emulation is a known source of this kind of trouble.
6. **Parallels, configuration:** turn the mouse setting "optimized for games"
   off, try the graphics settings without Retina, and update Parallels Desktop
   and Parallels Tools.

If the lists work at the 30-second test but not here, check which build the
browser loaded: a tab opened before an update runs the old page until it is
reloaded (`/api/build` shows the server's `assets` stamp).

### Undo and redo

**⌘Z / Ctrl+Z undoes and ⇧⌘Z / Ctrl+Y redoes** — up to 100 steps, covering
everything: loading and unloading cells, colors and per-cell display settings,
render settings, selection, the active tab, and **viewport moves** (every
finished drag, roll, single-axis rotation, zoom, or reset is one step). The
Undo/Redo buttons next to Reset view do the same. Undoing an unload brings the
cell back with its colors and settings intact; undoing a settings change reuses
the mesh cache, so stepping back is fast, and undoing a switch of **Viking's
current section transforms** or its **section correction** loads the cell again
under the earlier choice. A step puts back every Display & context setting as it
was, off as well as on: undoing a crop clears the crop (and Hold), undoing a volume
shift puts the volume back in its frame, undoing a boundary or vessel sheet hides it,
and undoing a Hide above/below restores the cell's Z range. The shortcuts work while
a checkbox, slider or dropdown has the focus (not in a text box, where they undo
typing), take one step per key press, and wait for a step that is still being applied.

**The pick readout** at the top left of the render follows the pointer: as the pointer moves over the view it names the
annotation nearest it, and changes as soon as another one is nearer. Nothing is
drawn to show which annotation that is; selecting (below) is for that. In the 3D
render it is the annotation nearest the point of the surface under the pointer (a
surface at least half opaque; the surfaces are opaque by default, 0.92 before 2.103.0), or a ring drawn in
front of that surface, of a cell shown as rings or a skeleton; over no cell, the
annotation nearest the pointer on the screen. A cell's annotations are fetched the first time the pointer
crosses the view with that cell shown. The readout names the cell and the
annotation's position in microns, then, after a separator, **Viking X Y Z
downsample** — the annotation's pixel and section coordinates as Viking stores it
(the section correction and any manual move taken back) plus the downsample the
view corresponds to (image pixels per screen pixel at that point; it follows the
view as you zoom) — and after another separator its **Location ID**, with the
volume it is numbered in. A click on the render leaves the readout to the pointer
(it still makes the clicked cell the selected row of the list). Moving the pointer
off the view leaves the readout as it was.
Left-click the Viking field to copy the four numbers for Viking's *Commands →
Goto Location*, or the Location ID field to copy the ID for *Annotation →
Goto Location ID*; `c`, with the pointer on the view, copies the Viking field of
the annotation under it, and `i` its Location ID. Since 2.181.0 the view need not be
clicked first: point at the annotation and press the key, wherever the keyboard focus
is (just after a click on a Skeleton check row, say), but not while typing in a box
(Load, Find), with a dropdown or a list focused, or with ⌘, Ctrl or Alt held. With
the pointer off the view the two keys copy nothing. The numbers are
space-separated (`5120 3810 371 2`): Viking's paste parser treats a comma as
a digit-group separator, so a comma-separated string arrived as `5120,` and
was refused. Right-click either field
to type or paste one instead: a Viking location (`X Y Z` or `X Y Z
downsample`; commas are accepted here) or a Location ID, and Enter flies the view there (a downsample
sets the zoom; in orthographic view it sets the ortho zoom). A Location ID a
loaded cell holds is answered from that cell, and the annotation is selected:
drawn yellow, as a triple click on its ring draws it (a ring at its radius when
the cell's annotations are hidden), and the readout and the marker table name
it. Any other is looked up in Viking, the view goes there, and the status line
names the cell it belongs to with a *Load* button if that cell is not loaded;
loading it from there selects the annotation too. Viking's *Show in SBFSEM-tools*
(`/open?…&location=N`) lands the same way: the cell loaded, the annotation
selected.

**Selecting an item: left triple click.** Triple-click an annotation ring or
outline, a skeleton or a synapse marker and it lights up — yellow
with a glow (cyan on a yellow cell) — and the status line names it, with its
volume. It is drawn at full strength as you choose it (a tube inside a glow three
times as wide) and settles within about a second and a half to a calmer one: the
tube four fifths as thick, the glow two thirds as wide and as bright. A ring that
is only redrawn (you zoomed) or previewed from a menu row is drawn settled, and
so is every ring when your system asks for reduced motion. **Over an opaque surface**
(the cell's surface shown at opacity 1, as a cell loads) an annotation's yellow, red or blue
ring is drawn solid, with its glow, only where it is in front of the surface, and **dashed**,
thinner and with no glow, where the surface is in front of it (since 2.160.0): turning the
view, the near side and the far side no longer look alike. A ring that lies a little under its
own surface on the near side (by up to half its radius, at most 1 µm) still counts as in front.
Under opacity 1, or with the surface hidden, the ring is drawn whole over everything, as
before. A skeleton branch and the Skeleton check's rings stay drawn over everything. Anything within six pixels of the pointer counts, so a one-pixel
skeleton line or a ring seen edge-on is easy to hit. The surface itself is never
selected: it is what everything else is drawn on. **A triple click on a cell's
surface or wireframe selects the annotation the readout names there** (the one
nearest that point of the surface), whether or not the cell's annotations are
shown (2.87.0): only the ones you choose are drawn, yellow first, then red or
blue (below), and *Show annotations* stays as it was. A traced outline is drawn
as its outline. Before 2.87.0 such a click selected nothing with the annotations
hidden, and on a wireframe it selected the whole wireframe. When more than one item is
under the pointer — an annotation and the skeleton, or a stack of
rings seen down Z — a small menu lists them, nearest first; each row lights its
item up as the mouse passes over it, and a click selects it. Items behind an
opaque surface are left out, except annotations and a skeleton drawn *Through the surface*
(an annotation however far behind it since 2.101.0), and those only behind their own cell's
surface: behind another cell's they are left out too (2.116.0).
A skeleton is selected one branch at a time.

**A selected annotation fills the pick readout** until the pointer reaches
another annotation. The readout at the top left of the render switches to the
annotation you selected: *Location ID N (volume)*, and the µm and *Viking X Y Z
downsample* of that annotation's own position as Viking stores it — so a click on
the ID, or `c`, copies exactly what Viking's *Goto Location ID* and *Goto
Location* take. When you choose a different annotation from the menu, the readout
names the one chosen. With markers (below), the readout names whichever was chosen
or moved last, in any color; the marker table keeps every marked annotation's
Location ID and Viking X Y Z, each a click to copy, while the readout follows the
pointer. Deselecting leaves the readout as it is.

**Deselecting.** Any of: press `Esc` (from anywhere on the 3D render tab; with
a menu open the first `Esc` closes the menu, and with red or blue markers each
`Esc` takes one, the one moved last first; a marker that holds a whole z-slice
goes back to its one annotation first); click once on empty space in the
render (a drag from empty space still only orbits, and a click on a cell or on a
ring keeps the selection); right-click → *Deselect*, on a cell or on empty
space; or the ✕ on the yellow row of the marker table. Selecting something else
replaces the selection, and a triple click where nothing can be selected clears
it. The status line reads *Selection cleared*.

**Markers above and below: red, yellow and blue.** The selected annotation is
drawn **yellow**: it is the reference. Two more annotations of the same volume can
be marked against it, one **red**, always on a section *above* the yellow one,
and one **blue**, always on a section *below* it. *Above* is toward the top of the
upright view, as for *Hide above*: higher sections, unless *Flip Z* is on (turning
Flip Z on or off swaps the two colors, because it swaps the two sides).

- **Triple-click another annotation** of the same volume: above the yellow one it
  becomes the red marker, below it the blue one (in place of a marker already
  there). One on the yellow one's own section becomes the yellow one, the red and
  blue staying where they are; the yellow one itself, or a marker, is drawn
  again as when it was chosen and becomes what the arrow keys act on (below). The
  chooser's title, and the right-click list, say so when several are under the
  pointer. A triple click offers the ring under the pointer and any ring about as
  near (within 1.5 px of it), not the rings of the neighboring sections a few
  pixels off: at a whole cell's zoom those are 2 to 5 px away, inside the 6 px a
  ring can be picked from, and it used to list six of them (2.8.1). Triple-click anything else — a skeleton,
  a synapse — and it replaces the selection as before, and the markers go.
- **`↑` / `↓`** step the marker moved last to the next annotation above or below
  along the cell's own Viking links; with no marker, the first press starts one
  from the yellow annotation, red going up and blue going down. **Click the yellow
  ring** (once, or a triple click, or its row's dot) and the next press starts a
  marker from the yellow again: `↓` adds the blue one while the red stays where you
  left it, and `↑` the red one beside it (in place of a red already there, as a
  triple click on a ring above does). A click on a red or blue ring makes that one
  the marker the arrows move. The status line says which one that is, and in the
  marker table its dot is outlined (on the yellow row: the arrows start a marker
  from it), in its row and, with the table folded to *Markers*, on that line (2.93.0).
- **A click on a yellow, red or blue ring is that ring** (2.87.0): anywhere on its
  drawn tube, or within 2 px of it, the nearest of the three, the yellow when two
  are as near. This counts for a click, a triple click and the readout, with the
  annotations shown or not; the right-click menu lists it first and keeps the rows
  under it, where another annotation sets a marker. Before, a click was measured
  against the plain rings under the tube, and at a whole cell's zoom, where the
  rings of neighboring sections lie 1 to 5 px apart, a click on the yellow named a
  ring a section or two off most of the time (7 to 21 of 240 points on the yellow's
  rim named the yellow, Inferior Monkey c943, a red marker a section above; 226 to
  240 of 240 now). The arrows then still moved the red marker, and `↓` walked it
  back onto the yellow, where it went, instead of adding the blue one. To choose a
  ring right beside a chosen one, step to it with the arrows, right-click there or
  zoom in. The walk follows
  the process: links are walked breadth first, never back past the section it
  started from, so a stretch that runs level before it climbs is followed; at a
  branch the nearest section wins, then the nearest in XY. Where nothing is linked
  further, the status line says so and the marker stays. The camera does not move.
- **A marker stepped onto the yellow annotation goes.** One that would pass the
  yellow annotation another way (another branch) changes color as it crosses, if
  it is the only marker; with both markers set it stops, and the status line says
  to step or remove the other one first. Pressing on after a marker went starts
  one on the other side.
- **`Shift`+`↑` / `↓`** move the yellow annotation itself the same way; a marker
  it lands on goes, one it passes changes color if the other side is free, and the
  move stops when a marker would end up level with it or both on one side.

**A whole z-slice.** With an annotation selected, the right-click menu has *Select
all annotations on z-slice S (same cell only)* and *Select all annotations on
z-slice S*. They act on the yellow annotation, or on the red or blue one when the
menu was opened on that ring (or on one of its z-slice), else on the one the arrow
keys act on; with a marker set the item names the color: *… z-slice S (red, same
cell only)*. The first takes every annotation of the annotation's own cell on its
section, the second every annotation of every loaded, shown cell of its volume on
that section, and draws them all in the annotation's color (a cell whose
annotations are not shown gets a ring at each annotation's radius). The annotation
itself stays the one the readout, the table, *Hide above / below* and *Move
annotation* go by; the table's Z reads *625 ×3* (three on section 625). The item
in force is ticked; choosing it again, or `Esc`, puts the marker back to its one
annotation.

The arrow keys then step **by section, not along the links**: to the next section
above or below that has annotations in the same scope (the cell, or the loaded
cells), and take all of them. From the yellow z-slice `↑` and `↓` start a red or
blue z-slice, as they start a marker from a single annotation; a red or blue
z-slice steps on a section at a time, and goes when it reaches the yellow one's
section; `Shift`+`↑` / `↓` move the yellow z-slice, which stops at a marker's
section and takes its place (z-slices meet; they never pass). The ring that carries
the readout after a step is one of the same cell, the nearest in XY to the one
before. A marker that is a single annotation still walks the links.

**The marker table.** Under the readout, whenever something is selected, a small
table has one row for each marker that is set — red, yellow, blue, top to bottom,
as they are drawn — each in its marker's color (cyan and pink on a yellow cell,
orange on a red one), in columns:

| Column | What it is |
|---|---|
| ● ▲ ▼ | Click the dot to draw the marker again as when it was chosen (and make it the one the arrow keys move); ▲ and ▼ step it, as `↑` and `↓` do (the yellow row's move the yellow annotation) |
| Cell | the cell the annotation belongs to |
| Location ID | Viking's ID of the annotation; click to copy it, for *Annotation → Goto Location ID* |
| Viking X Y Z | where Viking has it, a section correction taken back; click to copy it with the downsample the view is at there, for *Commands → Goto Location* |
| Z | its section; *×N* when the marker holds the whole z-slice (N annotations) |
| ΔZ | sections from the yellow annotation, plus above and minus below, as Viking counts them |
| ΔZ µm | the same in microns |
| Dist µm | the straight-line distance from the yellow annotation in the volume, X, Y and Z together |
| ✕ | remove the marker (on the yellow row: deselect) |

Each copy names the volume in the status line: an ID means nothing in another
volume. A selected skeleton branch, wireframe or synapse type has a yellow row
too, naming the annotation nearest the point picked. The column headings explain
themselves on a hover. With the arrow keys taken by the markers, `←`/`→` still
orbit.

**The right-click menu.** Right-click a cell in the render, or its row in the
Loaded list, for that cell's menu: Update, Remove, colors, *Hide above / below*,
the annotators, *Copy Location ID* and *Copy X Y Z*, *Open in Viking*,
the analyses and the exports.
In the render it opens **when you let go of the button**, and only if the pointer
has not moved more than 8 pixels since you pressed: a right-drag is the pan, and
it starts from a cell as well as from empty space. (macOS asks for the menu as the
button goes down; opening it there put it under the pointer of every pan that began
on a cell, and the pan stalled.)

*Which annotation.* A right click, a click and a triple click in the 3D render pick
the annotation the readout names under the pointer (since 2.44.0): on a surface, the
one nearest the point of the surface drawn there; on a ring in front of it, that
ring. Rings are drawn through the surfaces, so one behind the cell could lie a pixel
nearer the pointer than the ring under it; a ring that begins more than 2 µm behind
the surface drawn under the pointer is not offered. With the rings hidden, the menu is
still about that annotation (its title names it), so *Copy Location ID*, *Copy X Y Z*
(Viking's numbers with the downsample, as the Markers table copies them: the section
correction and any manual move taken back) and *Open in Viking* go to it.

*What counts as being on a cell.* The pointer does not have to be on the surface
exactly. A thin process is a pixel or two wide, so when nothing is under the pointer
a surface within 4 pixels counts; annotation rings, a skeleton branch and the
wireframe count within 6 pixels, as they do for a triple click, and so do the
annotation wireframe and the position-shift arrows. A cell drawn with only those,
its surface hidden, opens its menu like any other. What a crop or a *Hide above /
below* has cut away is not there to be clicked, an orthographic view clicks the
whole of the picture (also the part an orbit has carried behind the camera), and each
pane of **Render compare** opens the compared cell's menu, whichever of its layers (or
its annotations) is under the pointer, the cell listed once however many layers
meet there (a pane has no selection, so a row of its list only says what the menu is
about).

*More than one thing under the pointer.* When the click is over several things at
once — several annotation rings of one cell or of two, a skeleton branch, a synapse
type, the surface of one cell or of two translucent ones — **the same menu begins with
a list of them**, headed *Under the pointer*: nearest the pointer first, then the
specific before the general (an annotation, a branch, a synapse type, then the cell),
each named as the Select menu names it, with its cell, its section and its volume. A
cell is listed once, whether it is its surface or its wireframe that is under the
pointer, and a surface behind an opaque one is not under it. The row with the tick is
what the menu is about — the nearest, until you pick another — and the title says so
(`c1178 · annotation 40233 (Inferior Monkey)`); every item below the list is still
there. Rest the mouse on a row and its item lights up. Click it and it is selected,
as a triple click would select it (with an annotation already selected, another
annotation of the same volume becomes the **red** or **blue marker**), and the menu stays,
now about that row: *Open in Viking* goes to that annotation exactly, *Hide above /
below* are that annotation's, and the analyses, exports and annotators act on its
cell. A row for a cell's surface selects nothing; it only makes the menu about that
cell. With one thing under the pointer there is no list, and the menu is the one
there always was, its title naming the annotation or branch when that is what it is
about. `Esc` closes the menu and leaves the selection; the next `Esc` takes a
marker, and once they are gone, the selection.

**Hide above / Hide below.** With an annotation selected, right-click a cell of
the same volume (in the render or in the cell list): *Hide above annotation N
(section S)* and *Hide below …* hide that cell on one side of the annotation's
section. Use both, from two annotations, to show only the slab between two
sections. **With markers** *Hide above* goes by the red marker and *Hide below*
by the blue one (the yellow annotation standing in for a marker that is not
set), and the menu adds *Hide above red and below blue (keep D µm)*, which shows
only the slab between the two in one step; with the surface hidden, right-click
the rings and the cell's menu has the same items.
*Above* is toward the top of the upright view, so it follows *Flip Z*;
the annotation itself stays drawn. It is a hide, not a re-render: it is instant,
it applies to the cell's surface, wireframe, skeleton, annotations and synapses
together, other cells are untouched, clicks pass through the hidden part, exports
still contain the whole cell, and the range is saved with the session and with
undo. *Restore full render* in the same menu brings the cell back; if a cell is
hidden entirely, right-click empty space for *Restore full render of cN*.

**Skeleton check.** Each cell's panel has a *Skeleton check* section. *Check
the skeleton* reads the cell's annotations and links — nothing is changed, here
or in Viking — and lists what would mislead a path length, largest first.
Under it, the button **How to fix these in Viking ↗** opens the illustrated
[Viking fix tutorial](viking-skeleton-fixes.md) in a new tab: every click in Viking for each
kind, with drawings of each Viking move and clips of this panel, worked on c1178. The site serves it
to anyone signed in (since 2.195.0; from 2.186.0 the link went to the Markdown on the public copy).
Each open kind also has a small button to its own recipe, such as **How to fix loops in Viking ↗**
(for spokes, stubs and lamellae, why they need no fix in Viking):

| Kind | What it is | Where it is fixed |
|---|---|---|
| Loops | annotations linked in a ring; a skeleton file is a tree, so the export drops one link per loop (the row says which) and the ring reads as two parallel branches | Viking |
| Unlinked pieces | annotations no link joins to the piece holding the soma. The row names the nearest annotation of the cell, center to center, and where the piece most likely joins: its closest approach to any other piece (the cell or another unlinked piece), rim to rim, and, when pieces chain, which to link first. *Link first* on a row means other pieces join the cell through this one; *after 39658* means link the piece at 39658 first. The order is the pieces' minimum spanning tree from the cell, by how close each pair comes: the gap between the rims in X–Y combined with the Z between them, by stored radii. A join is moved to the annotations that face each other across the gap, so a link from a piece's end is not passed over for one two sections in. The row's Location is this piece's end of that link; the line drawn with it is the link, and *Open N in Viking* goes to its other end (since 2.175.0; before, only the nearest annotation of the cell, by centers) | Viking |
| Terminal marks | an annotation marked *Terminal* or *Off Edge* where the process does not end: one with two or more links (the process runs through it, or an end is linked twice, which the row tells apart), or an end within 1 µm, rim to rim in X–Y, of an annotation of another piece one or two sections away. Viking does not draw an annotation so marked on its neighbors' sections, so a break beside it is easy to miss there. The second kind draws the link that would join them (since 2.175.0) | Viking |
| Jumps | a link whose two annotations stand far apart, edge to edge, *for this cell* (4× the 90th percentile of its own gaps, at least 2 µm — an in-plane dendrite traced as circles microns apart is not flagged) | Viking |
| Hairpins | the path doubles back: at least twice the cable for the progress made | Viking |
| Spikes | one annotation far from the line of its neighbors | Viking |
| Spokes | a thin process is linked to the *center* of the wide profile it leaves, so its first link runs inside that profile; listed from 1 µm | the export |
| Stubs | a tip branch no longer than the radius of the annotation it branches from | the export |
| Lamellae | a traced profile at least twice as long as wide, or a stack of them linked on consecutive sections (a sheet, or a process lying flat); the skeleton passes through its center, and a chain along its long axis — built from the union of the stack's outlines, walked at the local thickness, trimmed by half the local width at each end, each node at the sections of the profiles containing it — would measure its cable differently. Listed when the change is 0.5 µm or more either way; the highlight draws the chain with the annotations. The detail gives the chain, what it replaces (every link inside the stack, and of every link leaving it the part inside the outlines), the net, how much of the chain lies beyond the outermost branch, and what an SWC written with the chain gains (`swc_lamellae`, under *Export*), the links joining the chain to the cell included | the export |

Click a row, or step with ◀ ▶: the view flies there, the annotations involved
light up with the links between them (through the surface, whatever layers are
shown), the pick readout takes the Location ID, and *Open in Viking* goes to
that annotation. An unlinked piece or a Terminal end beside another piece also
lights the annotation it most likely joins, with the link drawn, and *Open N in
Viking* goes there. To copy another annotation's Location ID, point at it in the view
and press `i` (`c` for its Viking X Y Z), with no click in the view first (since
2.181.0).

**Side view** (2.179.0). The open row of an unlinked piece or a Terminal mark also
draws the place seen from the side, so an annotator sees at a glance where to link
in Viking: the section number up the side and X or Y across, whichever the row's
annotations and the link's ends spread along more, looked along the other axis
through a slab only as thick as they are (at least 8 µm), so the cell's branches
behind them stay out. It shows twelve sections above and below the likely link (or
the mark and its links), the annotations reached from its ends along links within
12 µm in X–Y, and every other annotation of the cell in the same box, with the links
between them. The row's piece is red, another unlinked piece blue, the cell gray;
for a mark on the cell itself only the mark and what the row names with it are red.
Annotations marked Terminal or Off Edge are filled. The likely link is dashed green
with a ring at each end, and a piece that joins the cell through another (*after …*)
also draws the link to make first, while the two fit in 48 sections. The link's ends
(or the mark and its links) are named by Location ID, then up to six marked
annotations nearest them; hover any dot for its ID, section and mark. The key under
it names the pieces, and the line under that what it looks along. It is drawn from
the annotations and links the page already holds, laid out at the panel's width.
Loops, jumps, hairpins and spikes have no side view yet. An annotation error is fixed in Viking, once, for everyone:
fix it there, *Update* the cell here, and check again — the list is forgotten
when the cell's annotations change. [Fixing skeleton errors in
Viking](viking-skeleton-fixes.md) gives every click of each fix, kind by kind.
A misplaced annotation is listed once, by the first test that finds it, not
once per test. The line under the button gives
the cell's pieces, loops and cable length, with the **length from the rims**
beside it (hover for the detail, including the same correction computed from
stored radii instead of traced outlines). `Esc` lets go of the highlight.

A second line follows a few seconds later: **no shorter than N µm through every
annotation**. The cable length lies between two numbers. The path through the
annotation centers over-measures it, because every sideways wander of a center
from one section to the next — a hand-placed circle, a hand-traced outline,
section registration — is added in. The true centerline passes through every
annotated cross-section, so the *shortest* path that still passes inside every
annotation cannot exceed it. RPC1 c192: 769.4 µm through the centers, no shorter
than 602.4 µm. It is a bracket, not an estimate; where in it the truth lies is
one parameter (`swc_relax`, below), to be set against hand-traced branches.
If that request fails (a gateway timeout on a very large cell, say) the line
says so in red, with the reason, in place of "finding the shortest path…"; the
list above stands without it, and *Check again* asks for it again.
**Branch angles, tortuosity near a junction and the bearing on which a process
leaves one are not corrected** by this or by the length from the rims: a branch
still starts at the center of the profile it leaves.

**Who annotated this cell.** Right-click a cell in the render → *Return list of
annotators*. A panel opens at the pointer with one row per username: how many
annotations Viking attributes to them now, their share of the cell, how many
are **as placed** (never written again since they were created), how many are
**edits** (written well after creation — an hour by default), how many child
structures (synapses, boundaries) they created, and the first and last dates.
The cell's own creator carries a ★. *Copy* puts the table on the clipboard as
tab-separated text, which pastes into a spreadsheet as columns, with the lines
below it. The panel stays open while you read, select or copy from it, and
closes when the focus leaves it — a click anywhere else, `Esc`, or the ✕. It is
read live from Viking, not from the loaded copy of the cell, so it shows the
record as it stands now.

What it cannot tell you is who *placed* an annotation that somebody else later
moved. Viking stores one username per annotation — the last person to write it
— and no history: a mentor who corrects a student's annotation takes it over
entirely, and a student whose every annotation was corrected does not appear at
all. The **edits** column is as close as the record comes to "corrected
somebody's work", and it names only the corrector. Writes that are nobody's
annotating are separated out, and counted as **re-stamped** (hover the
**Edits** heading for the count, since 2.218.0) rather than as anyone's edits. Two signs give them away. One is tens
of annotations a minute under several usernames at once: a re-registration
writes every row. The other is edits made while the rest of the volume was
being rewritten by the hundred. A sweep such as Viking's Update Volume
Positions reaches one cell a few annotations a minute, often under one name,
so the cell alone cannot show it. For each stretch of later edits, the panel
asks Viking how many old annotations of other structures were rewritten at the
same time. People editing make 0 to 4 such rewrites a minute; bulk operations
make 38 to 2,336, and the panel draws the line at 20. On Inferior Monkey
c1178, 1,312 of 2,819 annotations are re-stamped in five bulk edits. Counting
them as corrections would have said that 58 % of the cell had been corrected;
the honest figure is 11 %.

**Open in Viking.** Right-click a cell in the render → *Open in Viking* starts
Viking on that volume and takes it to the annotation under the pointer (the
nearest one within 5 µm, the same rule as the Location ID field; when the menu's
*Under the pointer* list is about an annotation, exactly that one), or to the
point itself when no annotation is that close (at the zoom of your view, but
never farther out than downsample 32, Viking's own starting zoom: a whole-cell
view here would open Viking on a speck). From the cell list the same
item goes to the cell's largest annotation, its soma. It opens in a separate
browser tab, reused from one launch to the next, so the render stays where it
is; the first time, the browser asks whether it may open Viking. A Viking that
is already open goes to the place at once. One that is not yet running starts
with its own sign-in window (it remembers your account, so usually only the
password is asked), then opens the volume and goes to the place. The demo
volume has no such item: it is not a Viking volume.

Viking is a Windows program. On macOS or Linux the item does not open anything
at all: the status line says *Viking client can only be run on Windows.* On
Windows, the tab that opens is a page of ours that hands the link to the
operating system and then watches: a launch takes the focus away from it —
the browser's "Open Viking?" question does, and so does Viking's own window —
so a page that still has the focus six seconds later was handed `viking://`
and nothing answered, which means the client is not installed. It then says
so, with the installer's address
(`websvc.codepharm.net/Software/Viking/Viking-win-Setup.exe`), and withdraws
the notice if Viking turns up late after all. No browser can be asked directly
whether a program is installed; this is the only signal there is, and it is
read conservatively — if the focus is simply elsewhere, nothing is claimed.

**Viking or Viking Test.** The unsigned beta build installs beside the signed
client as *Viking Test* (its own Start-menu entry and its own link scheme,
`viking-test://`; the signed one keeps `viking://`), and the item can open
either. The page cannot ask Windows which of the two are installed, so it
learns from what answers: each launch notes whether its link took the focus
away from the tab, and the browser keeps that for the next click (in this
browser only, never sent to the server). Only on Windows; elsewhere nothing
here appears.

- *Only the signed Viking* (nothing new): the item opens it.
- *Only Viking Test:* the first open in a browser says the usual *Viking
  client is not installed.* — the signed link found no handler — and, under it,
  **Open in Viking Test**. One click on that (a click, because Chrome refuses a
  launch a page starts by itself seconds after it loaded) opens it there and is
  remembered: from then on the item opens Viking Test directly, with no
  question.
- *Both, and both have answered here:* the first open of each session asks
  **Open in which Viking?** and keeps the answer for the session; the next
  opens go straight there.
- **Choose Viking client…**, right under *Open in Viking* in the same menu
  (Windows only), asks on request and then opens there. It is also how a
  machine with both installed first tells the browser about the second one.
- *Neither:* *Viking did not open.*, with the signed installer's address. It
  says why that happens: Viking is not installed, or it has not been started
  on this computer yet, because Viking sets up its links the first time it
  runs. Starting it once from the Start menu fixes the second.

A program found not to answer is left alone for a week, then tried again, so
an install made since is noticed. Viking's own notes say the two share one
single-instance channel, so a link to the signed program reaches a Viking Test
that is already open on the same volume (not tested here).

### Your session is restored when you say so

The browser remembers which neurons you had loaded, their colors, visibility
and per-cell render settings, where the camera was pointing, which tab you were
on, and the state of the viewport toggles (axes, synapses, skeleton,
orthographic). When you come back, a banner at the top lists the cells it
would restore, by volume (`3 cells from your last visit (…): Inferior Monkey
c1178, c21768; RC1 c606`), and nothing is fetched until you choose:
**Restore** puts it all back, and the status line says how many neurons were
restored and when they were saved; **Discard** forgets them. The saved view goes
up first, so the cells come in where they were, and it turns, pans and zooms
while they do; a view you moved during the restore is kept at its end, and an
untouched one ends exactly as it was saved. Opening a saved workspace works the
same way. Until you choose,
the list is kept, so a tab closed without deciding loses nothing. The volume
and the panel settings come back either way.

A tab you cleared (*Clear all cells*, or the last cell removed) comes back
empty: no banner, and nobody else's cells.

**The tab you were on, fully (2.98.0).** The page opens on the tab you last used
(Render compare, Analyses, Settings …) whether or not you have pressed
Restore yet. Render compare is kept whole in the browser's own database a few
seconds after it changes and when you leave the page: its panes, every layer's
settings, the surfaces built, the error maps and Differences, and each pane's
camera. **Restore** puts it back at once, without building or measuring anything,
when its cell is among the cells restored; **Discard** forgets it too. Past 300 MB
of renders only the settings are kept, and the panes come back unbuilt for
**Compare** to build. Each tab keeps its own, and a new tab starts from the last
one kept by any tab. Settings → reset *Saved sessions* lets go of it.

**After a new version is deployed**, an open page shows a banner within 20 s
(*A new version … has been deployed*) with **Reload now**, and the reload restores
your session without asking. A page the browser showed from its own copy (a tab it
reopened at start-up, or Back) used to run that copy's older code with no banner at
all: the restored tab of 2026-10-22 had no GraphApp the day after it shipped. Since
2.30.1 such a page asks the server which version it serves and, when it is a newer
one, reloads itself once before drawing anything; if the reload still comes back old
(a cache between you and the server), the banner says so, and **Clear cached files and reload**
on the Settings tab is the way out. The Settings tab also shows the page's build
beside the server's.

With no saved session in the browser at all, as on a first visit, the banner
lists the cells already open on the server instead, which anyone using it may
have loaded: **Show them** or **Start empty**. They are never brought in without
asking, not even on the reload the new-version notice offers. **Show them** loads
them as a typed list does: a cell with an attached render starts with it, a cell
traced with closed curves starts as Hybrid or Closed curve, and the load strip
reports them with its Stop. Signed in with Viking, you are shown only cells of
volumes you may open.

This is per browser, not per account: it is stored locally, never sent to the
server, and does not follow you to another machine. **Each tab keeps its own
session**: two tabs can sit on different volumes with different cells, and
reloading one brings back that tab, not the other. A brand-new tab starts
from whichever tab saved last, so opening a second tab gives you a copy to
diverge from; a tab that has been closed for two weeks is forgotten. Restoring is quick because
the annotations are cached server-side; a neuron that took ~14s to fetch from
Viking comes back in about 0.1s. The meshes themselves are rebuilt, which is
the part you may wait on for a large cell.

If the server is updated while you are working, a banner appears offering a
reload. Your session is saved the moment it appears, so there is nothing to
lose by taking it — and dismissing it just defers the reload. That reload
restores without asking.

A neuron that can no longer be loaded (deleted in Viking, say) is skipped and
named in the status line rather than blocking the rest of the restore.

### Scripting the view

The page exposes `window.sbfsem` in the browser console:

```js
sbfsem.sceneInfo()                        // what is visible, the bounds, the camera
sbfsem.state.neurons                      // the loaded neurons and their colors
sbfsem.renderer.resetView()               // reframe
sbfsem.renderer.snapshotURL()             // the current view as a PNG data URL
await sbfsem.api.stratification('i', 943) // any API call, as JSON
```

Useful for scripted figure passes: set a camera angle, hide everything but one
neuron, take the picture (`snapshotURL`, or a screen capture), repeat.

## GraphApp (2.28.0 to 2.154.0)

From 2.28.0 the tab row's first tab had a second button, **GraphApp**: the same
cells, camera and zoom drawn as MATLAB SBFSEM-tools' GraphApp drew a neuron, on
black with no surface, with its own options under the view and *Open in GraphApp*
in the 3D render's right-click menu. It was taken out in 2.154.0, at the user's
word, to be replaced by quick-change visualizations. The
skeleton, the rings, the selection and the readout are all the 3D render's.

A session or workspace saved while GraphApp showed a cell alone (its *Isolate* or
*Open in GraphApp*) opens with every cell shown as it was before, as leaving
GraphApp did. GraphApp's options, kept in this browser, are listed under Settings →
this browser's saved items → *Other* until cleared.

## Render compare

One cell, rendered several ways at once. Pick the cell (listed with its
volume, since IDs are numbered per volume) and the number of panes (1–6), set
each pane's technique, and press **Compare**. The technique list is the 3D
render's [technique picker](#where-the-controls-live): Voxel remesh, Voxel
remesh orig, Convolution surface, Ultraliser, Original (MATLAB), Adaptive +
Taubin, Wrap (cube fit), Tube, Closed curve volume, Hybrid, and Voxel remesh
put through MeshLab (isotropic, quadric or Poisson; grayed out on a server
without pymeshlab). A pane draws up to four **layers** of the cell together
([below](#layers-several-renderings-in-one-pane)); a pane with one layer is the
pane this tab has always had: one rendering, its surface, wireframe and
opacity (**α**, applied live — turn it down to see the annotations and
wireframe inside the envelope). A pane can also be a **Difference**. The
cameras are locked together — orbiting any pane orbits all of them, so the eye
compares surfaces, not viewpoints. A pane's header starts with its number badge;
that number is what a Difference pane's dropdowns and legend refer to, and
double-clicking it makes the pane fill the grid (again, to put the grid back).
The layers' chips, **+**, the options arrow, the **shift** box and **⋯** follow.
A one-layer pane is yellow with a near-black wireframe, as it always was, and
its annotations, when its layer's box asks for them, are thin black lines; a
Difference brings its own colors. **Right-click a pane's cell
for the compared cell's menu** — *Open in Viking* at that point, the analyses, the
exports — whichever layer is under the pointer; *The right-click menu* under
3D render says what it holds.

### Layers: several renderings in one pane

A layer is one rendering of the cell: a technique with its own render options, a
color, an opacity, and switches for its surface, its wireframe and its error map.
A pane's layers are drawn together in one view, so two techniques — or one
technique tuned two ways, or a build before and after a change — can be read
against each other where they overlap. Up to four per pane.

- **Chips.** Each layer has a chip in the pane's header: a colored dot, the
  technique's short name and, in a pane with several layers, a word for its state
  (*not built*, *waiting*, *building*, *measuring*, *out of date*, *stopped*,
  *failed*). The dot is the layer's switch: click it to hide or show the layer
  (a hidden layer still builds, so it can be shown without waiting), shift-click
  to show only that layer, and again to show all of them. A hidden layer's dot is
  hollow; one that is painted with its error map shows a small ramp. Click the
  name to open the layer's **editor**. In a narrow pane the names drop away and
  a chip is its dot and a small arrow that opens the editor; the tooltips say the rest.
  The chips are one line (with one layer, beside the buttons; with several, or in a
  narrow pane, under them), and the header is the same height whatever state a layer
  is in. When the chips do not all fit, the state words shrink first, then the names
  (never below about three letters), and where even that does not fit every chip is
  its dot and a small arrow, as in a narrow pane. The pane's own state (below) is
  the first thing on that line: a word with one layer and room for it, else a dot in
  the state's color (gray, amber or red) whose tooltip says the word.
- **+** adds a render layer — a copy of the layer you were editing, in the next
  color and translucent, so changing one thing and pressing Compare is an A/B in
  one step. A Difference, or a pane with four layers, takes no more.
- **Annotations** are a layer's own (since 2.66.0; before, one overlay per pane
  from the **+** menu, with a chip of its own): the **annotations** box in the
  layer's editor draws the cell's raw annotations (discs as rings at their radius,
  traced outlines as their outlines) as black lines one pixel wide at any zoom,
  almost opaque and through the surface, so they mark every annotation without
  covering the surface or its error colors. They are the annotations of the
  layer's own copy of the cell, so two layers on two registrations draw each
  theirs; hiding the layer (its dot) hides them, and a Difference has none. Black
  lines show on a surface, not on the dark background around it.
- **Another cell, from any volume** (since 2.89.0): the editor's **Cell** list names
  the compared cell and every other cell the page has loaded, with its volume. A
  layer pointed at another cell builds and draws that cell, with its own
  annotations, where its volume's placement puts it (Display & context →
  Volumes, [Placing volumes](#placing-volumes)): an RC1 cell in one pane and an
  Inferior Monkey cell in the next, or both in one pane, each volume moved, turned
  and scaled as the 3D render draws it. Two volumes' cells usually sit hundreds of
  µm apart, and with **Sync cameras** on every pane shares one view: place them
  near each other first (**Side by side** or **Align selected somas**), or untick
  Sync cameras to frame each pane on its own cell. Choosing another cell takes off what the
  layer drew, and Compare builds the new one; a cell unloaded since says so on the
  layer. A Difference measures two renderings of the compared cell only, and says
  so when a pane it would measure shows another cell; the report (Report…) lists
  such a layer and draws only the compared cell's. Save… keeps which cell each
  layer shows and every volume's placement, and Open… loads the other cells first
  and puts the placements back.
- **The editor** (a popover under the chip; Esc or a click away closes it, and a click
  in its color picker is not a click away; on a short window the bottom row's editors
  and menus open above their header, or are cut short and scroll) has
  the layer's technique, **Color**, **α** with a **Ghost** button (0.15: a faint
  shape to read the other layers through), **show** (the dot's switch), **surface**, **wire**, **annotations**, **error**, ◀ ▶
  to move it earlier or later in the draw order, **Duplicate**, **Remove** (a
  pane keeps at least one layer), **Retry** when the layer failed, and **All
  options…**, which opens the layer's render options (below). Color, α and
  visibility are live: nothing rebuilds and nothing goes out of date.
- **Colors** come from a palette by *slot*, not by technique, so two layers of
  one technique still get two hues: yellow (the one every pane has always had),
  sky blue, pink and green. They stay apart for color-blind eyes (the least
  distance between any two, in CIEDE2000 under normal, protan, deutan and
  tritan vision, is 43.9 for two layers, 14.0 for three and 12.1 for four) and
  against the dark viewport; no fifth color cleared the others, which is why a
  pane holds four. The first layer keeps its near-black wireframe; any other
  color's wireframe is its own hue at 45 % brightness, so an edge says whose it is.
- **Overlap.** Layers are drawn in the order of their chips and keep it as you
  orbit; where two surfaces coincide the earlier one wins, and a later one shows
  only where it protrudes. The first layer is opaque and later ones start at 0.45,
  and a translucent layer does not hide what is behind it. This has an honest limit:
  blending translucent shells that cross each other is not exact from every
  angle (the hover text of **α** says so). To read such a picture, reorder the layers,
  use Ghost, hide one, or cut the pane with a Z range.
- **The view cube** (see *View cube* under the 3D render) sits in the grid's
  top-right corner, in whichever pane is there: the last of the top row, or the
  pane that fills the grid. It shows the focused pane's camera and turns every
  pane: with **Sync cameras** the focused pane turns and the rest follow it
  frame by frame; without it every pane turns to the same direction about its
  own pivot, keeping its own zoom, and a drag on the cube orbits each by the
  same amount. Its house resets the focused pane (with Sync, every pane
  follows) or, without Sync, each pane. The **View cube** box in the 3D
  render's toolbar shows or hides it here too.
- **The pivot point** (see [Where a turn pivots](#where-a-turn-pivots-and-choosing-the-point)
  under the 3D render) works in every pane: point at the cell in a pane and press
  **`p`**, or right-click it → **Rotate about this point (P)**. It goes to the middle of
  the annotation there, read from the copy of the cell each layer was built from, so a
  process turns about its own axis. With **Sync cameras** the panes share one camera, so
  they share one pivot: set in any pane, every pane turns about the same point and
  shows a ring on it; let go in one, every pane lets go. Without Sync each pane keeps
  its own, and `p` over a pane sets or lets go of that pane's alone; turning Sync on
  gives every pane the first drawn pane's pivot, or none. Drags in any pane, the cube's
  turns and drags, and XY1 keep the point at its pixel in each pane (the browser check
  measures 0.00 px of movement in each, Sync on and off). The label **Rotating about a point** sits under
  the view cube (in that pane's corner with the cube hidden); without Sync, when only
  some panes have one, it names them. A click on it, or `Esc`, lets go of every pane's.
  It also turns off with the pane's **Reset view** or the cube's house, and by itself as
  in the 3D render. Hiding a layer keeps it: the point is on the cell, which the other
  layers still draw.
- **⋯** is the pane's tool menu: **Reset view** (with Sync cameras every pane
  follows), **Maximize** / **Restore** (the
  other panes keep their layers and wait, with their rendering paused) and a
  **Z µm** range — two boxes, either may be blank — that cuts every layer and
  its annotations to the section of the cell between those two Z levels,
  in the volume's own microns. The boxes' hints show the extent of what is drawn.
- **The pane count** is 1 to 6. Panes are added and taken away at the end, so
  the panes you keep keep their layers, their settings and their surfaces
  (a taken-away pane stops its work; the others carry on).
- **The toolbar's Error toggle** ticks the error box of every solid layer in every
  pane, and clears them again; Compare measures the layers that need it. It is
  half-ticked when only some layers have it. (Its Annotations toggle went with the
  pane's overlay in 2.66.0: annotations are each layer's box.)
- **Render compare remembers how you left it**, for each person who signs in on
  this browser (the last 20), and sets itself up so the next time the page opens:
  the pane count, every pane's layers with their techniques, every render option,
  color, α and box (show, surface, wire, annotations, error), their registrations,
  which layer each pane was editing, a Difference's two panes and its pinned
  scale, the shift box and Z range of each pane, Sync cameras, the focused pane,
  a pinned error scale and the Position shift settings. It does not keep the
  camera, a pivot, a maximized pane or anything built: the layers wait, not built,
  for the next Compare. An option a later version no longer offers is dropped, and
  a technique the app no longer offers opens as Voxel remesh. Settings → This
  browser lists it under *Render compare settings*.

Compare builds every layer that is not current. **Up to three panes work at once;
the layers of a pane are built one after another**, in the order of their chips,
and a Difference waits for the surfaces it measures. The browser keeps the last
twelve meshes it downloaded, so a technique used by three layers (or by two panes
at the same moment) is built and downloaded once, and going back to a technique you
had a moment ago is instant. Another load of the cell, or another cell, starts
fresh.

### A layer's render options

Every technique layer carries the **whole set of render options** the 3D
render has — the same controls, with the same labels, help, ranges and
defaults, because both are built from one list. **All options…** in a layer's
editor, or the arrow (▾) in a pane's header, opens them in a **window of their
own** that floats over the panes and stays on top (since 2.70.0; until then a
strip that rose from the toolbar). It looks like the 3D render's Render options
panel: its header, the four level buttons, the steps (Technique, Detail and fit,
Connection, Triangles and finishing) and a foot with the cost chip, **OK** and
**More ▾**. It is **one layer's**: All options… opens it under that layer's chip,
the arrow under the arrow for the layer being edited in that pane, and its title
names the layer, with a dot in the layer's color ("Pane 3 — Wrap (cube fit)", or
"Pane 3 · layer 2 — Wrap (cube fit)" in a pane with several layers). Drag it by
its header anywhere in the window; it stays inside the page, also when a higher
level makes it taller, and its hover help opens on whichever side has room.

Every change goes into the layer as you make it. **OK**, **Esc**, or a **click
anywhere else** (another pane, another layer's chip, the toolbar, Compare)
closes it, and a value typed and not yet entered is kept first; the next
**Compare** builds the layer with the settings you chose. A click in its hover
help or in one of its own lists is not a click away. Since the window is the
layer's, focusing another pane or layer closes it rather than moving it there;
open that layer's own. The pane's arrow again closes it too, as do the layer
being removed and the pane becoming a Difference or going away when you lower
the pane count. A layer has its own options and never changes the 3D render's,
the cell's, or another layer's.

From the keyboard, Enter or Space on a pane's arrow opens the window and moves
focus to its technique; Tab walks the controls, and Esc or OK closes it and puts
focus back on what opened it (the arrow, or the layer's chip). A click away
leaves focus where you clicked.

- **The controls shown are the ones the pane's technique uses, at the 3D render
  panel's level, in its order** (since 2.59.0): Simple, Standard, Advanced and
  Expert are buttons under the window's title, and they are one setting with the
  3D render panel's, so picking a level in either changes both. At Simple a
  Voxel remesh layer shows Detail µm, Passes and Envelope σ; a setting away from
  its technique's default shows at any level, tagged with the level that holds
  it; the note after the controls says what the levels above would add (*5 more
  at Standard, 4 at Advanced, 1 at Expert*), less Clip IPL. The controls follow
  the 3D render panel's steps (Detail and fit, Connection, Triangles and
  finishing), and a technique's own appear with it, as there: Outline detail with
  Closed curve and Hybrid (and Smooth discs and Smooth outlines with Closed curve,
  Smooth outlines alone with Hybrid), Passes and Decimate grayed (with the reason
  in their help, from Advanced up) where the method ignores them. The panel's
  **More ▾** holds the render speeds and the bridges (until 2.59.0 it also held Finish, Order and
  the bridges' reaches, which are now in the row at their levels). **Clip IPL**
  is not here: it cuts the mesh after it is built and is applied only by the 3D
  render, so a pane never has one (and the 3D render's own clip is never carried
  into a pane).
- **Most accurate**, at Expert, is the 3D render panel's button (2.68.0) for this
  layer: Screened Poisson, Fit α 32, the automatic Detail with no Face cap, Bridge
  skips 1 µm and Follow links 5 µm, and nothing that moves an annotation or
  smooths the surface. It reads *Most accurate ✓* while the layer is set to it, is
  grayed on a server without MeshLab, and changes no other layer; Compare builds it.
- **Fast, Recommended and Best**, at the top of the window's **More ▾**, are the
  3D render panel's render speeds (2.79.0) for this layer. They change no other
  layer, and Compare builds them. Fast keeps a blood vessel at 1 µm.
- **The window's Technique** is the layer's technique picker, the same list as
  its editor's (less Difference), and picking one there is picking it in the
  editor.
- **The technique list is the 3D render's**, grouped the same way (Smooth, Held
  to the annotations, MATLAB), then Custom… and Difference. A Hybrid layer is
  built as the 3D render builds Hybrid for the compared cell: the one field, but a
  blood vessel's discs as Adaptive ring + Taubin tubes (seconds, where the field
  takes minutes); it is Hybrid by name either way.
- **Typing never rebuilds anything.** The layer's chip says *out of date*, the
  status line says to press Compare, and Compare rebuilds only the layers that
  are. What you type is kept inside the range the server accepts and shown back
  as it will be built when you leave the box (a blank box is the range's
  minimum, as in the 3D render).
- **The technique name follows the options.** Picking a technique fills the
  layer with that technique at *your saved technique defaults for it* (the ones
  *Save technique defaults* keeps in the 3D render), then you tune it. Changing
  the Method, Pathway or MeshLab mode in the window renames the layer to the
  named technique that now fits, or to *Custom…* when none does (Original with
  MeshLab on still reads Original, as in the 3D render). Picking *Custom…* from
  the editor's list opens the window on that layer.
- **The cost chip** beside the controls is the build-time estimate the 3D
  render shows, for this layer's technique on the cell the picker names.
- **Closed curve and Hybrid** work here, so a cell traced with closed curves
  (a blood vessel, a mixed cell) can be compared like any other. The default
  0.05 µm raster is too fine for a whole traced cell, so a pane whose Outline detail
  you have not set is given the one the 3D render would use for the cell
  (0.25 µm, 1 µm for vessels) when you press Compare, and the box shows it; the
  next cell gets its own, and a cell with no outlines the technique's usual one.
  A value you picked in the window (0.05 µm too), one *Use 3D render settings*
  or *Use this cell's settings* brought, or one saved as a technique default, is
  left alone. *Reset to technique defaults* and picking the technique again hand
  the choice back to the cell. The cost chip prices a pane at the raster it will
  build at.
- **Settings that will not build as set are marked here too** (since 2.19.1), as
  in the 3D render (*Settings that will not build as set*): a layer's Closed curve
  or Hybrid Outline detail past a limit for the cell the picker names, or its typed
  Detail µm the Face cap holds coarser, turns those controls black with red text,
  and a row at the foot of the window says why and lists the fixes, best first. A
  fix goes into that layer alone, as if typed: the other layers and panes and the
  3D render panel keep their settings, and nothing is built until Compare.
- **Panes keep everything** — layers, settings, surfaces — when you change the
  number of panes (panes come and go at the end); a window open on a pane that
  goes away closes. The layers and their settings are also kept across a reload
  (*Render compare remembers how you left it*, above); the surfaces are built
  again by Compare.

The window's **More ▾** ends with six bridges, each with a hover explanation:

| Bridge | What it does |
|---|---|
| **Use 3D render settings** | The layer takes what the 3D render panel shows now. The panel is not touched. |
| **Use this cell's settings** | The layer takes the render the cell was last built with in the 3D render tab. |
| **Send to 3D render** | Puts the layer's geometry options into the 3D render panel's controls (Clip IPL stays). Nothing is applied: press *Apply changes to… selected cells* there. |
| **Copy tuning to other layers** | Copies this layer's tuning — every knob but the technique, the MeshLab mode and Clip IPL — to each other technique layer (in this pane and the others), only the knobs *both* layers' techniques use (a knob either one hides or grays out is left as it is, so a Wrap layer's Cube size survives a copy from a Voxel remesh layer). The layers go out of date; nothing rebuilds. |
| **Reset to technique defaults** | Puts the layer's knobs back to your saved defaults for its technique, or the recommended values; the technique stays. |
| **Save as my technique defaults** | Keeps the layer's tuning as your defaults for its technique, in this browser — the same store the 3D render's picker and Defaults buttons read. |

A Difference's two sides are technique layers (any layer of the other panes,
since 2.173.0), so they carry exactly these options (and the Difference keeps
working as before). A Difference is a pane of its own: it takes no layers, and a pane that
has several cannot be set to Difference until you remove the others.

Every pane, a Difference pane too, has a **shift** checkbox in its header: it draws the
cell's [Position shift](#position-shift-where-each-annotation-was-and-where-it-is-drawn)
in that pane, independently of the surface. The settings of the layer are one
row below the panes, shown while some pane has its box ticked and shared by all
of them: the pair, **Only above**, the exaggeration (**Fit** is Auto), the
arrows' **Width**, **One slice ±N** with a stepper, the color and **Full color
at**, with a chip that says how many arrows are drawn (the facts in its hover).
Each pane that draws the layer has its own legend, top right (bottom right in the
pane that holds the view cube, above a Difference pane's scale). They start from the
compared cell's own settings and stay in Compare (changing them here does not
change the cell). Every ticked pane draws the same exaggeration, the same
scale and the same slice, and `]`, `[`, `PageUp`, `PageDown`, `Home`, `End` and
the arrow keys on any pane step the slice in all of them. Compare again after
changing the cell's Registration in the main tab: the arrows follow the new
copy of the cell.

### Registrations: one cell under several

Where Viking draws an annotation depends on its **registration**: at its stored
position, or through the volume's current section transforms, and then moved,
or not, by Viking's section correction, its residual field (see *Registration* in
the cell panel; Curve fit and Field + fit went with 2.42.0). Render compare can show the same
rendering of the cell under several registrations side by side, to see what
each does to the surface.

- **A layer's Registration** is in its editor, under Color: **As loaded** (the
  cell as the 3D render has it, your own moves included; the default) or any of
  the four registrations (two where the volume's transforms are not read
  here). Any other than As loaded is that registration's own copy of the cell,
  without moves, which the server loads the first time a layer asks for it and
  keeps beside the page's own. Changing it marks the layer out of date; Compare
  builds it. The chip says it first: `current+field · Voxel remesh`, so the
  panes stay told apart when the chips are cut short.
- **Registrations…** in the toolbar sets several up at once. It copies the layer
  being edited in the focused pane (its technique and every option) once per
  registration you tick, in a grid of the corrections (none, Residual field)
  by the positions (stored, current transforms), and
  puts them **one pane each** (up to six; the pane count follows) or as the
  **layers of that pane** (up to four, drawn over each other in the palette's
  colors). It starts with all four ticked: the stored positions, the current
  transforms, the transforms with the residual field, and the residual field on
  the stored positions. **Set up and compare** builds them at once.
  The choice is remembered in this browser.
- **Each layer is measured against its own registration**: its error map holds
  it to its own copy's annotations, its annotations box draws that copy's, a
  pane's Position shift arrows are its first layer's copy, and a Difference between two panes
  on different registrations holds each surface to its own. A copy whose
  correction the service did not apply (the service down) is drawn without it,
  and the status line and the layer's chip say so.

On Inferior c1178 the six registrations of the Original built in 13 s together
on a dev server, and loading a copy takes about as long as loading the cell.

### Progress, Stop, and what a failure looks like

Builds, error maps and Differences in this tab are background jobs on the
server, not one long web request, so none of them is cut off by the gateway's
five-minute limit as a bare "504" (they can still fail for their own reasons,
and the pane says which). Each pane shows its own
job on a **progress card** over the render — in a pane with several layers the
card names the one that is working ("Layer 2 · Original (MATLAB): Building
Original (MATLAB)") — what is happening ("Building Voxel
remesh + MeshLab isotropic", "Measuring against the annotations"), the
server's stage with a count when it has one ("contouring 412 of 1,830"), a
bar that fills only when the server counts (a MeshLab remesh does not, so the
bar just moves and the clock is the signal), the seconds elapsed on your own
clock so it keeps moving between updates, and a **Stop** button for that pane
(it stops all of the pane's layers, the ones still waiting too; a mesh another
pane is also waiting for keeps downloading for it).
A job still waiting for a worker or for server memory says so. A finished
surface on its way down says how much has come ("downloading the surface, 23
of 154 MB", the bar filling with it). If the server
stops answering, the card says "no answer for N s, retrying" and keeps trying
for a minute, then reports that contact was lost (the job may still finish on
the server; Retry looks again); a surface whose download kept breaking off is
reported as built and not downloaded, with its size. A restart that loses the job is noticed and the
job is started again once, if the cell is back: a mesh comes back from the
server's disk cache, but an error map or a Difference starts over from zero
(minutes, on a big cell).

The toolbar says where everything stands in one line — "3 of 6 panes ready,
pane 4 measuring, 41 s" (a layer of a pane with several is named: "pane 2
layer 3 building") — and **Compare** turns into **Stop all** while any
layer has work: every wait is abandoned and every job still queued on the
server is canceled. A job already running on the server cannot be
interrupted there; it finishes and its result is kept for a while, so pressing
Compare again soon after picks it up instead of repeating the work. Compare builds up to three panes at a time (a pane's layers one after another)
and leaves alone every layer that is already built with its current settings, so
after changing one knob it rebuilds only that layer (and any Difference that uses
it).

That line and the status line after it are one line high however much they say, so
a Compare starting, ending or failing never resizes the panes (a wrapped line used
to take 29 px from the grid and rescale every render in it). Where less than
760 px are left beside the controls (a window narrower than about 1,850 px) they
have a row of their own under the controls, which stays, empty, when there is
nothing to say; on a wider window they sit beside the controls.
What does not fit is cut with an ellipsis and is in full when you rest the pointer
on it; the summary keeps its words (the clock is at their end) and the status line
gives way first.

A layer is always in one of these states, a pane is as far from ready as its
worst layer, and the pane's header chip says the ones that need a word (in a pane
with several layers each layer's chip carries its own word too; where the chip has no
room for the word it is a dot in the state's color, gray, amber or red, and its tooltip
says the word):

- **waiting** — queued behind the layers before it in its pane, or behind the
  three panes that are working.
- **out of date** — you changed its technique or knob (or the cell, or the
  cell was loaded again) after it was built; a layer you just added counts too,
  until Compare builds it. The surface shown is the earlier
  build; the chip's tooltip says so. Press Compare to rebuild it. Ticking
  **error** on an out-of-date pane rebuilds it first with its new settings (the
  card says "Settings changed, rebuilding this pane"), then measures — you are
  never shown an error map of settings other than the ones on screen. A map is
  always measured on the surface the pane holds, even if you change a knob
  while it is being measured.
- **stopped** — you stopped it before it finished; what it showed before is
  still shown.
- **failed** — a **red banner** across the top of the pane gives the title,
  the server's message and the stage that was running ("Failed during
  MeshLab remesh"), with **Retry** and **Dismiss**. It stays until
  dismissed, in both themes. In a pane with several layers the failed layer's
  chip also turns red, with the message in its tooltip, and stays red when the
  next layer's progress card takes the banner's place; the banner comes back
  when the pane's work ends (the first failed layer's, and **Dismiss** shows the
  next failed layer's, so the status line never points at a banner that is not
  there). **Retry** in the layer's editor (or Compare) tries it again, and
  Dismiss clears it. A pane whose *build* failed shows no surface —
  never the previous build's, and none of the annotation rings of an earlier load of
  the cell or of another cell (the rings of this load, still true, stay). A pane
  whose error *measurement* failed keeps its
  surface; only the map is missing, the error box is cleared to match, and
  Retry measures again. A *Difference* that fails has no surface of its own
  and shows no map.

Unticking **error** while a map is being measured cancels the measurement.
The status line next to the toolbar never reports a success over a failure:
if any pane failed it says how many, in a red band.

### The 3D render's error map

Since 2.82.0 a cell in the 3D render can be held to its own annotations as Render
compare's error layers are: open the cell's panel, then **Error map** → **Show
error map**. The server measures the surface on screen (Inferior Monkey c943, 45,000
vertices, takes about 6 s), then paints it: red where the surface is too big
(outside the annotations), blue where it is too small (inside them, short of their
rims), faint where they agree, with the annotations' rims colored by how far the
surface is from them. The section's line says the result (*too big 82 % · too small
0 %*); a cell drawn cut or colored on the IPL (Clip IPL, Color by IPL depth) or on
the flattened IPL is left plain and the section says why, since the server would
measure the whole surface as it lies.

Its legend sits at the bottom left of the view, with the same three stages as
Render compare's (brief, full, a chip). Full, it has the color bar with the
distance drawn full red and blue (one for every cell showing its map: the largest
98th percentile, or a value you type), **Hide within**, and **Display**, the same
panel as Render compare's, sharing its look: set it in either place and both
follow. Its numbers are the selected cell's. Hide within, the scale typed, the open
panel and the stage are kept in the browser; whether a cell shows its map is kept
with the cell, so Undo, Redo and a restored session bring it back (painted again
from the map it has, not measured again).

**At a whole-cell zoom (2.120.0).** A dendrite a few pixels wide has no room for a
painted color. Four rows at the end of this legend's Display panel are for that view
(they are not in Render compare's panel):

- **Ribbon** draws the error along the cell's skeleton, a set number of screen
  pixels wide at every zoom (5 px to start). Each link takes the color of the error
  measured beside it, on the surface and at the annotations' rims, too big or too
  small, whichever is farther off; a link that agrees stays a faint line.
- **Ribbon by** colors each link by the **Mean** error beside it (the default) or
  by the **Worst** point. Worst finds every bad spot but colors most of a cell: on
  Inferior Monkey c1178, 38 % of the links are solid by the worst and 4.8 % by the
  mean.
- **Quiet** puts the cell's annotation rings and annotation wireframe away while it
  shows its map, without changing the cell's settings.
- **Overview look** sets all of it in one press: the ribbon on, Quiet on, the rims
  off, the agreeing surface a neutral gray, and orange (too big) against cyan (too
  small). **Reset** goes back.

A surface point more than about 4 µm from every link of the skeleton is not
counted, so a large soma's middle does not color its links.

**Up close (2.123.0).** Two more are for reading the error at one place:

- **Whiskers** (Display) draws a line from every rim point past the tolerance, in
  its annotation's section plane and square to its rim: outward where the surface
  is too big there, inward where it is too small, as many times the error as the
  slider says (×5 to start), in its side's color. A miss too small to see as a
  color reads as a length. The direction is the rim's own, not the line to the
  nearest surface, which under a cap lies above or below the section.
- **Section** (the button beside Display) opens the **Section view** at the bottom
  right of the 3D view: one section of the cell cut flat, as Viking shows it. It
  draws that section's annotations, the surface's cut through the same plane (the
  light line), and the two filled where they part in the map's colors: too big
  where the surface claims more than the annotation, too small where the
  annotation holds what the surface does not reach. It opens on the section
  farthest off, framed on that point. ◀ and ▶ go to the annotated section before
  and after, keeping the dendrite in view, and **Worst** goes back; drag to pan,
  scroll to zoom, double-click to fit the whole section. The section's cut is
  drawn in the 3D view as a white line; a click on the cell there brings its
  section to the panel, and a click on an annotation in the panel flies the 3D
  view to it. A loop of the cut with no annotation of that section in it (a link
  passing through, another branch) is left unfilled: nothing on that section
  holds it to anything.

**What the red means (2.130.0).** A dendrite is annotated every few sections, and
the measurement holds each point of the surface to its nearest annotation, taken
half a section gap thick. Between two annotations there is nothing to hold the
surface to, so it reads too big by about how far the next annotation is. The
legend says how much of a map that is: `between annotations 53 % of the surface
· 89 % of too big` on Inferior Monkey c1178. Two Display choices act on it:

- **Between**: *Own color* (the default since 2.134.0: that surface in the color
  beside it, green to start, as strong as its error would have been, so what is
  unsupported and what is wrong read apart), *As error* (colored like the rest)
  or *Agreeing* (drawn as where they agree, leaving the error on annotated
  sections). The ribbon follows: a link whose error is all between annotations
  is green.
- **Error in**: *µm*, or *× radius*: each distance over the radius of the
  annotation nearest it, so 0.1 µm on a dendrite 0.2 µm across reads stronger
  than 0.1 µm on a soma. The scale and Hide within are then shares of the
  radius; the tolerance and the numbers under the bar stay in µm.

Surface is called between annotations by its nearest annotation alone: a link's
surface counts however well it follows the line between its two annotations.

**The worst spots (2.139.0).** **Spots**, beside Display and Section, lists the
places that carry the most error on the cell under the button: up to 10, each
with a dot in the color of its side. Click a row to fly there; the Section view,
when open, goes to the section the spot lies on. (Until 2.157.0 the spots were
also drawn on the cell as numbered discs; they were taken out.) A spot on surface between annotated
sections says so and follows Display → Between: under *Own color* the spots on
annotated sections are listed first and those between annotations after them in
green; under *As error* they are listed by size; under *Agreeing* the ones
between annotations are left out. Hide within leaves out the spots it hides.

### Error maps: where a render and its annotations disagree

Every solid layer has an **error** box in its editor (and the toolbar's **Error**
toggle ticks them all). It draws the two distances
the *vs annotations* numbers are averages of, so you can see where a score
comes from instead of only comparing scores:

- **The surface is red where the render is too big and blue where it is too
  small** (2.63.0). The annotations are taken as a solid: every disc and traced
  outline filled, and as thick as half the gap between annotated sections above
  and below its plane, so a stack of them is one body. A vertex outside that
  solid is too big by its distance to it (a cap past the last annotated
  section, a tube fatter than its discs, a sweep through unannotated tissue). A
  vertex inside it is too small by its distance to the solid's nearest boundary
  (a body drawn thinner than its outlines). Surface buried inside the render
  itself (a tube inside the soma, one piece inside another in Original or Tube)
  cannot be seen; it is drawn as where they agree (faint gray) and not scored.
- **Points along every annotation's rim** are red where the render encloses the
  rim (the surface passes outside it) and blue where it does not (the render
  stops short of it), by their distance to the surface, drawn through the
  surface. These are the *annotation→surface* half: a dropped disc, a body drawn
  too thin, a branch the render cut light up blue.

Where they agree it is light gray and **faint** (since 2.70.0): 0.125 opaque, so
the red and blue stand out and can be read through the surface that agrees, from
any side; the rim points fade the same way. **Within the tolerance it counts as
agreeing** (since 2.72.0): ± half the gap between annotated sections (0.035 µm on
a 70 nm volume, 0.045 µm on Inferior's 90 nm), the error a perfect render still
shows between sections and the band the *within* share counts, is the faint gray
whatever its side, and the color starts at its edge. Past it the color deepens to
full red or full blue at the scale and beyond, and the opacity rises evenly to
solid half way there, so every color on the surface is error a perfect render
would not have. The legend's bar draws the same: faint in its middle, the
tolerance's band included.

**Hide within ±** (since 2.72.0), the slider under the color bar, keeps only the
worst of the map: drag it right and the surface and rim points nearer the
annotations than its value, on either side, become a ghost (0.04 opaque), so what
is left in color is at least that far off, still in its place on the cell; the
bar shows the hidden band as a dark gap with sharp edges. At the left it reads
*off* and hides nothing. It is one setting for every error layer, in microns (a
pinned scale moves the slider, not what it hides), changes the picture only (the
numbers are always of the whole surface), and is kept with the rest of Render
compare's settings. Dragging it rewrites the colors in place, so it follows the
pointer on large surfaces too.

**Worst spots** (since 2.73.0), the button at the end of that row, opens a list of
the places where the render is most wrong past the tolerance: up to ten, largest
first, no two within 2 µm, each with its side (a red dot too big, a blue dot too
small), the error it carries in µm³, how far off it is at worst, and the section
of the annotation that accounts for most of it (its hover names that annotation
with its volume). Too big is read from the surface (each vertex's area times its
distance past the tolerance); too small from the annotations' rims (each rim
point's stretch of rim times the slab it stands for, times its distance past the
tolerance), so a process the render leaves out, with no surface there at all, is
listed too. Click a row and the camera flies there and turns about it: the pivot's
ring marks the place, and with Sync cameras every pane goes with it, so you see the
same place in each rendering. Hide within leaves out the spots whose worst is
nearer than it. The list belongs to its pane (each error layer in it shows its
own), shows four rows and scrolls, and whether it is open is kept with the
settings. (In 2.152.0 the spots were also drawn in the pane as numbered discs;
they were taken out in 2.157.0.)

**By section** (since 2.76.0), the button beside Worst spots, opens a strip of the
render's error section by section, from the first annotated section to the last:
a red bar up for how far the render is too big on that section and a blue bar down
for how far it is too small, each the mean distance past the tolerance. Too big is
read from the surface (a vertex counts on the section of its nearest annotation, by
its area); too small from the rims (a rim point counts on its own annotation's
section), as Worst spots reads them. Every pane's strip has the same scale, the
tallest bar in any of them, given at the end of its readout. A gray block is a run
of sections with no annotation, such as Inferior Monkey's 916 to 935: the surface
that bridges it counts on the sections at its ends, so a render that bulges across
the hole shows a spike on each side. Point at a section to read its two means, the
share of each side past the tolerance and its farthest point; click it and every
pane flies to that point and turns about it, as a worst spot does. The strip
belongs to its pane, and whether it is open is kept with the settings.

**How much of the legend shows** (since 2.82.0). A pane's legend opens **brief**:
a line or two, the error and nothing to set (the share too big and too small past
the tolerance with their means, how much agrees, then the mean distance, its 95th
percentile and its farthest). The two arrows on the legend's top right edge show
more (**▴**: the full legend, with the color bar, Hide within, Display, By section
and Worst spots) or less (**▾**). Below brief the legend is **hidden**, all but a
chip at the bottom left of the pane with the overall error, the mean distance
between the render and its annotations both ways (*▴ error 0.197 µm*; a
Difference's mean |d|); click it to open the legend again. Each pane keeps its own,
with the rest of Render compare's settings.

**Display** (since 2.81.0), the first button in that row, opens a panel of how the
error is drawn, under the row. Every setting is one for every error map on the
page, in every pane and in the 3D render (since 2.82.0: the look is the
browser's, kept under Settings → *Error map look*), changes the picture only (the
numbers, Worst spots and By section are measured as before), is rewritten in
place as you drag, and is kept; **Reset** goes back to the look it starts with. In
a wide legend the panel sets its rows two to a line.

- **Colors**: **By side** (the default) draws too big in red and too small in
  blue. **By size** drops the side and draws the error ramp, light gray, amber
  half way and red at the scale, whichever side, for when how far off matters
  more than which way; the bar then runs from 0 at its left and its middle reads
  *off by, either side*.
- **Palette** (2.82.0): the three colors the error runs between, too small,
  agreeing and too big, as swatches to pick from; the bar follows. By size runs
  from the middle one to the last, through amber while the last is the default
  red, and has no too-small color.
- **Agreeing**: how opaque the surface is where it agrees, 12.5 % by default. At
  0 % only the error is drawn; at 100 % the whole surface is solid, as before
  2.68.0.
- **Solid from**: how far toward the scale the color turns solid, 50 % by default;
  the opacity rises evenly from Agreeing to solid there. Raise it to see more of
  how the error grows, lower it to make small errors stand out.
- **Hidden**: how opaque Hide within leaves what it hides, 4 % by default; 0 %
  takes it away.
- **Tolerance**: **±** the section gap (the default) counts as agreeing what is
  within half the gap between annotated sections, the error every render has, and
  starts the color past it; **None** starts the color at 0. The numbers keep the
  section gap either way.
- **Surface** (2.82.0): the error painted on the **Filled** surface (the
  default), on its **Wire**frame only, so what lies behind shows through, or
  **Both**. A layer's own Surface and Wire boxes still apply.
- **Opacity** (2.82.0): how opaque the whole error surface is, on top of the
  opacities above, 100 % by default; lower it to see the annotations and rims
  through the surface.
- **Lighting** (2.82.0): **Lit** (the default) shades the surface by the scene's
  lights; **Flat** draws every color as it is on the bar, with no light or shade.
- **Rims**: the samples along every annotation's rim, shown or not, as **Dots**
  or as a **Line** joining each annotation's samples around it (2.82.0); their
  **Size** in pixels, or the line's **Width** (3 by default, the same at every
  zoom); a **Stroke**, an outline this many pixels wide around every dot or along
  both sides of the line, in its own color (none by default: dark sets light rims
  off a light surface); and the **Rim color**, **By error** or **One color**, a
  color you pick, solid, to see where the annotations are. Rims are drawn through
  their own layer's surface, which is what swallows them, and since 2.116.0 another
  cell's opaque surface in front of them hides them.

A Difference pane's legend has the same button, with the settings it follows, set
there or in any error legend: **Palette** (A inside B, agreeing, A outside B: the
same three colors as the error maps' too small, agreeing and too big), Agreeing,
Solid from, and, since 2.83.0, **Surface**, **Opacity** and **Lighting**. It has no
Colors, Hidden, Tolerance or Rims: a Difference is always by side, and has no Hide
within, section gap or rims.

**All error layers share one scale**, so the same color means the same
microns in every layer: by default the largest 98th percentile among the
measured layers; type a value into the box at the right end of the color bar to
pin it (both ends follow, in every layer), clear it to go back to automatic. The
bar is shown once for a pane; under it each layer's own numbers (with a stripe in
the layer's color beside them when the pane has several layers). The first line
is the surface you can see on each side: the share of its area too big and the
mean distance there, the share too small and its mean, the share within ± half
the gap between annotated sections (the error a perfect render still shows
between sections), and the share buried inside the render. The second line is
the distances without their sides: surface→annotation, annotation→surface,
their pooled mean, the 95th percentile and the maximum. On Inferior c8232,
Voxel remesh is too big on 77 % of its surface (by 0.21 µm on average) and too
small on 3 %; Original is too big on 54 % (0.52 µm), too small on 34 %
(0.75 µm), and 44 % of it is buried. Turn **α** down to see rim points inside
the body; the **Annotations** toggle adds the annotations themselves, as thin
black lines. The Report…'s error pictures use the same colors.

The map is measured on the server the first time a pane's checkbox is
ticked (or on Compare, for panes that have it ticked) and kept until the
pane is rebuilt; changing a pane's settings dims its legend and marks the pane
out of date until the next Compare. The measurement result carries distances
only, not geometry: it is matched to the pane's own surface by the surface's
id before it is painted, and if the server's copy differs the surface is
fetched again once. Hover the legend's numbers for the explanation; the scale
box is reachable with the mouse. A cell traced as thousands of closed curves ships every k-th rim
point to the browser (at most 50,000; the legend's tooltip says which k) while
the numbers use all of them. RPC1 c2628, 3,978 outlines: 18 s.

### Difference panes

Set a pane's technique to **Difference** and choose which two layers to
measure: it renders layer A's mesh colored by the signed distance to layer B's
surface — red where A is outside B, blue where it is inside. Since 2.173.0 the
two sides are any two technique layers of the other panes, two layers of one
pane included: each dropdown lists *pane 1* for a pane of one layer and *pane 1
layer 2* for a layer of several. The quickest way to compare two layers you have
drawn together in one pane, where their surfaces overlap as speckle: click the
first layer's chip and press **Difference with layer 2** in its editor. A
Difference pane is added after the last (the Panes box follows), showing that
layer's surface colored by its distance to the other's, and the other's hidden;
it is measured at once when both are built, else at the next Compare. Asked
again for the same two layers, it uses that pane. **⇄ Swap** in the Difference's
editor turns it round, the other layer's surface colored by its distance to the
first: both ways are measured together (on c9556332's two Screened Poisson
surfaces of 500,000 vertices, 1.6 s one way and 2.9 s both, after builds of
about 140 s), so a measured Difference swaps at once. A Difference saved or
opened before 2.173.0 measures each pane's first layer, as it did. Where they agree
it is drawn as the error map by side is (since 2.78.0): the same light gray,
0.125 opaque at 0 and solid from half the scale, so the red and the blue read
through the surface that agrees and the two maps read the same way; the bar
under it shows the faint middle too. The color scale defaults to the 98th
percentile of |d| and can be pinned with the **±µm** box; the map colors the
surface and the wireframe alike, so a wireframe-only difference view works too.
Its **Display** button (since 2.81.0) sets how faint it is where they agree and
where the color turns solid, the error map's Agreeing and Solid from.
The report's PDF draws its difference pages solid, on white paper, as before.

A Difference is measured between the surfaces panes A and B hold. Each
dropdown leaves out the other's choice, so a pane is not measured against
itself; if the two ever resolve to the same pane, another technique pane
stands in for B. It refuses (the banner says why) when the layout has fewer
than two technique panes or when a source pane has no surface because it failed
or was never built.

The measurement is server-side and honest about its resolution: B's surface
is sampled area-weighted (deterministically, so a diff is reproducible) and
every vertex of A is measured against the samples through a k-d tree. The
legend reports mean |d|, RMS, 95th percentile and max in microns, plus the
sample spacing (~0.05 µm on a typical cell) — differences below that spacing
are sampling noise, not geometry. Its first line names the two sides (*pane 1 layer 1 against pane 1 layer
2: red where pane 1 layer 1 lies outside, blue inside*), and since 2.173.0 a line
under the numbers gives the area of A's surface farther than a threshold from
B's, outside and inside it (each vertex standing for a third of its
triangles), its share of A's area, and the volume each surface encloses and
their difference, A − B (exact for a closed surface). The threshold is the
editor's **differs > µm**; blank, it is the sample spacing. The implementation is pinned against
concentric analytic spheres in the test suite.

A second legend line holds each source rendering to the cell's **own
annotations** — the discs (and any closed-curve outlines), the closest thing
to ground truth a render can be measured against: `vs annotations: pane 1
0.25 · pane 2 0.87 µm mean |d|` — those two numbers, plus the first line's
mean |d| between the two surfaces, are the pane's three quantitative errors.
The legend always names the panes it actually measured; changing any setting
(the source dropdowns included) dims it and stamps it "Out of date — press
Compare to re-measure" until the next build. The deviation is measured in both
directions, because each direction sees a different failure: points sampled
on the rendered surface are measured to the nearest annotation (surface with
no annotated support — a soma cap ballooning past the last annotated
section, a sweep through unannotated tissue — scores here), and points on
every annotation's rim are measured to the rendered surface (annotations the
render failed to reach score here). All distances are absolute, so an
annotation poking outside the surface counts the same as surface ballooning
past an annotation — errors never cancel. Hover the line for the direction
split, the 95th percentile and max, and the **unsupported volume**: the mean
surface deviation times the surface area, a first-order estimate in µm³ of
the volume the render claims beyond any annotation's support. Closed-curve
outlines are shifted from their mosaic frame into the registered volume
frame by their own annotation's offset before measuring.

### Saving and opening a comparison

Since 2.84.0, **Save…** at the end of Render compare's toolbar writes everything
the tab holds, and **Open…** puts it all back, in this browser or another, a day
or a year later. Since 2.98.0 both use the server's **Save on server** and **Open
on server** windows (see *Saving a workspace on the server*): a Render compare is
saved in a folder there, beside the workspaces, and anyone signed in can open it
or send it on. **Download a copy** in the Save window still writes it to a file on
your computer (`.sbfcompare`), and **From this computer…** in the Open window
opens one. What it holds:

- the cell compared, the number of panes and what each one compares: every layer
  with its technique and all its options, its registration, color, opacity and
  boxes (Surface, Wire, Error, Annotations), and which layer each pane edits;
- what each layer built: its surface, its error map and a Difference's map, so
  nothing is built or measured again when it opens;
- the error settings: Hide within, the scale typed, the look of the Display panel
  (colors, opacities, surface, lighting, rims), and per pane how much of the legend
  shows, whether the Display panel, Worst spots and By section are open, and its
  Z range;
- the Position shift and its settings, Sync cameras, the pane in focus or
  maximized, and each pane's camera.

Saved as a file (Download a copy), Chrome and Edge ask where to save it; other browsers put it in your downloads,
named for the cell, the panes and the time (*c943 im compare 3 panes 2026-12-12
1405.sbfcompare*). Chrome can show the dialog and then refuse to write the file,
when File editing is blocked for the site (in its site settings, or by your
organization's policy on a managed computer): the file then goes to your
downloads instead, the status line says why, and Save… downloads from then on in
that browser. Clearing *Render compare Save… downloads* under Settings → this
browser's saved items brings the dialog back. The file holds the renders, so its size follows them: 1.3 MB
for Inferior Monkey c943 in three panes (Tube and Voxel remesh with their error
maps, and their Difference), and about 120 MB for a render of 7 million
triangles with its error map, which takes a few seconds to save. On the server one
may be up to 256 MB, and all of them together up to 20 GB; one that does not fit is
refused with the reason, and Download a copy still works.

**Open…** loads the cell first when it is not loaded, in its own volume. When the
cell's annotations have changed since the file was saved, or the cell is loaded
under another registration or section correction, the renders are shown as saved
but marked out of date, and **Compare** builds them again with the saved
settings. Opening sets the error look for the whole page, the 3D render's error
map included.

### The comparison report (PDF)

**Report…**, in Render compare's toolbar, makes a color PDF of what the panes
hold. Every *rendering* is one layer of a pane as it was built (its technique
with all of its settings); you choose:

- **Renderings**: every built layer is listed with what sets it apart from the
  others of its technique ("Face cap 100,000") and its triangles. A layer that
  is not built yet cannot be chosen (press Compare first); a layer whose panel
  was changed after it was built is marked, and measured as it was built.
  **vs annotations** gives a rendering its page against the cell's annotations.
- **Comparisons**: a box for every pair of the chosen renderings. Each pair is
  measured *both ways* (A against B and B against A), whether or not a
  Difference pane shows it. The quick picks: **All**, **None**, **Same
  technique** (one technique under different settings: what each setting
  does), **Across techniques**, **Panes** (the first layer of every pane against
  the others), **Within panes**, **Across registrations** (one technique with the
  same settings on two registrations: what each registration does to the
  surface) and **Differences on screen** (the pairs the Difference panes show). Up to 15 pairs every pair starts ticked; beyond, the
  panes, the layers within each pane and the Differences on screen.
- **Viewpoints**: **This view** (the panes' camera now; under Flip Z, mirrored
  as on screen), **XY1**, **XZ1** and **YZ1**, the viewer's named views. Every
  picture from one viewpoint is in the same frame on every page.
- **Sign**: **Exact (enclosure)**, what Difference panes use, or **Faster
  (normal)**, about four times faster and wrong where the nearest sample is on
  a piece buried in the other surface.
- **Include**: a picture of each pane as it is on screen, and the addendum.
  **Paper**: Letter or A4.

The dialog says how many pages and about how long; **Create PDF** makes it on
the server and saves it (`sbfsem-compare-c943-NeitzInferiorMonkey-2026-10-20.pdf`).
**Stop** ends it (the server stops at its next step). Closing the dialog does
not: the status line follows the report, and it is saved when it is done. The
server keeps the file for ten minutes (**Save again**). On Inferior c1178,
three renderings of 400,000, 194,000 and 77,000 triangles, three pairs and
three viewpoints took 79 s and made 34 pages (1.05 MB); a measurement a pane
already made costs nothing.

What is in it, in order (the PDF's bookmarks follow it, and every page number
in the contents, the tables and the matrices is a link):

1. **The cover**: the cell, its volume and copy (registration setting) or, for
   renderings of several registrations, each of them; when; the renderings, and
   the panes as they were on screen. Each rendering is held to its own
   registration's annotations, and a pair across two registrations holds each
   surface to its own.
2. **The summary**: every rendering's size and shape (triangles, area, volume,
   visual bodies) and its error against the annotations; with two or more
   registrations, a page comparing them (what each moved of the cell's own
   annotations, how far each link steps sideways between its sections at its
   positions, the sections that moved as one, the curve fit's pulls toward a
   soma, and what each does to what a section image shows: how much it changed
   the offset between two of the cell's annotations drawn on one section within
   5 µm, and between each synapse and the cell; with what those numbers can and
   cannot say); four **matrices** of
   the error between every pair (the symmetric mean distance, the Hausdorff
   distance, and, row against column, the mean signed distance and the 95th
   percentile); every pair **ranked**, most different first; charts of the
   error against the annotations and of volume, area, triangles and creases.
3. **One section per pane**: the pane as it was on screen and its layers; for
   each rendering a page of its **settings** (every option its technique uses;
   the ones changed from the technique's defaults in blue, the ones it ignores
   in gray) and its **shape**, and a page **against the annotations** (pictures
   colored by the distance to the nearest annotation on one scale for the whole
   report, the distribution, the error along Z with the section numbers, the
   rims inside and outside the render, and the worst places with their Location
   IDs and sections); then three pages for each **pair** it leads: pictures of
   both surfaces colored by their signed distance to each other and of where
   their outlines differ; every number both ways (mean, RMS, signed mean,
   percentiles, the share within 0.05 to 2 µm, the volume between them from
   the distances beside the volumes themselves) with their distributions and
   profiles along Z; and **where they differ**: the section cut where they
   disagree most with both surfaces' outlines over that section's annotations,
   close-ups of the worst places, and tables of the places by X, Y, Z and
   section.
4. **The addendum**: nine pages, each a definition with the formula the code
   computes and a figure of what it measures (distance to a surface and its
   sampling, the sign, weighting by area, the summary numbers, the volume from
   distances with an example computed as the report is made, the distance to a
   disc in its section plane, the pictures, and the limits).

Two first layers of different panes are both yellow on screen; where the
layers' colors do not tell every rendering apart, the report gives each its
own color and shows the screen's beside it.

## Network

One network per volume: cells in different volumes cannot be connected, and an
ID names a different cell in each. Pick the **Volume** (the list holds every
volume with a loaded cell) and click **Build network** to resolve the synaptic
partners of the cells loaded in it and draw the graph. The loaded cells are
outlined; their partners are not. Edges are weighted by the number of synapses
between the pair and colored by the type with the most of them; arrows point
from the presynaptic to the postsynaptic cell.

**Names** writes the cell ID, its Viking label, or both beside each node. The
parts of the graph that are not data — the label text and its halo, the ring on
a loaded cell, the selected edge — are the page's own ink and panel colors, so
they read on both themes and follow the system's light or dark setting while the
graph is open.

The **legend** under the graph lists every link type the build found, with its
color and its synapse count, so the colors are never a guess. Types are named
from the loaded cell's side: `ConvPost` is a conventional synapse onto it,
`RibbonPre` a ribbon synapse it makes (the Connectivity tab, which walks
several cells deep, names the presynaptic side instead). A link whose
Viking type has no pre and post side — a gap junction, an adherens junction
(`Desmosome`), a touch, or `Unknown` — is drawn dashed without an arrowhead,
because Viking's source and target for it are simply whichever end was
annotated first. Untick a type to leave it out; a cell's synaptic network
without its adherens junctions is one click. Weights, colors and arrows are
recomputed from the types that remain, and a partner left without a connection
disappears.

**Min weight** hides edges below a synapse count, which is how you find the real
structure in a dense graph. **Layout** switches between force-directed
(`cose`), concentric by degree, layered (`breadthfirst`) and simple geometric
layouts. Names, weight and hidden types are drawn from the answer already
fetched; only Build network asks Viking.

Hovering a node shows its ID, label and number of connections; hovering an edge
lists its synapses by type. Clicking a node puts its ID, with its volume, in
the Structure ID box, so you can walk outward from a neuron one partner at a
time.

## Connectivity

The Connectivity tab answers the question the Network tab's graph cannot once
it has more than a few dozen nodes: *which* cells connect to *which*, over
*how many* paths, and *through whom*. It implements the two overviews of
Kerzner et al., *Graffinity: Visualizing Connectivity in Large Graphs*
(EuroVis 2017), which the Marc lab used on RC1, over the synapse links in
Viking — for any volume this tool can open, fetched as the query needs them.

**The query** sits in a panel at the top that folds to one line once a query has
answered (since 2.85.0): the volume, the direction, the path length, the anchors
and the answer, so the matrix and the paths get its rows. A click on the line
opens it again. **ⓘ About** at its right end cites the paper.

Pick a volume and a **direction**. *Downstream* is
Graffinity's search: the loaded cells are the starts and paths follow synapses
out of them. *Upstream* anchors the loaded cells as the *ends* and walks
synapses backward — the query a ganglion cell needs, since every one of its
synapses is an input. **Path length** is 1 to 4 hops; **Include shorter
paths** also keeps paths that reach a matching end in fewer hops. The
**anchors** are the loaded cells in the volume, or every cell whose label
matches a pattern (`CBb.*`, `dM1.*`).

The row beneath is the path template: one box per node position and one per
hop. A node box takes a label pattern and a hop box a synapse-type pattern,
both whole-string, case-insensitive regular expressions — `DB4.*`,
`ConvPre|RibbonPre`, `.*parasol.*` — and an empty box means anything. Synapse
types use this tool's names for the presynaptic side (`ConvPre`,
`RibbonPre`, `BipConvPre`, `GABAPre`) and the undirected kinds
(`GapJunction`, `Desmosome`, `Touch`, `Unknown`); the box suggests them.
**`GlialAdjacency`** (2.163.0) is a glial contact, not a synapse: a link with a
Glial Adjacency (Viking type 267, RC1 and RPC1) at either end is one hop from
the neuron to the glial cell lying against its synapse, whichever end Viking
made the source. It is no chemical synapse, so a neuron's outputs and a hop's
input share leave it out; `GlialAdjacency` in a hop box, or `MC.*` as the end,
finds the glial cells. Since 2.164.0 a query can also start at a glial cell:
with `GlialAdjacency` in the hop box, a Müller cell finds the neurons it lies
against, downstream or upstream (RC1's c9025: 67 cells). A hop of any type
never steps out of a glial cell, so a default query is not routed through
Müller cells. Before, the hop took the synapse's type: 55 of the 89
output synapses of RC1's CBb3 c1637 went to Müller cells.
Paths never visit a neuron twice unless asked (see *Allow repeats*
below); Graffinity's own search allowed it, and a gap junction walked out
and back is not a two-hop connection.

Each hop costs two batched requests to Viking (the links of the frontier's
neurons, then the labels of the neurons they reach), whatever the frontier's
size, and what was fetched stays in the server's memory for the next query.
Measured on 2026-09-11 for Inferior Monkey c1178 (233 links): a two-hop
upstream query fetched 158 neurons and answered in 1.7 s; the same query
again, 0.1 s. **Limits** caps the paths kept and the neurons expanded per
hop (300 by default); when a cap bites the status line says so and what to
loosen.

**The connectivity matrix.** One row per start cell, one column per end
cell, and in each cell a **metric** of the paths connecting the pair: their
count, the shortest one's length, the number of synapses on the distinct
connections they use (a pair joined by three ribbon synapses scores 3 on a
one-hop query), or their **path strength** (below). Colors are stepped, as Graffinity's were: **Bins** sets how
many steps run from 1 to the top of the scale, **Max** sets that top (blank
follows the data; a lower value puts every larger cell in the darkest step
and the legend says `112+`), and **Scale** makes the steps equal in size or
equal in ratio. The legend under each table shows the steps and their
boundaries, each label with the fewest decimals that tells it from the next (a
scale up to 3 in six steps reads 1, 1.3, 1.7, 2, 2.3, 2.7, 3; one that tops out
at 1 is one step). **Group rows** or **columns by label** turns every `DB4 BC`
into one row (the union of its cells' paths, as in the paper's
aggregation); the ▸ beside a group opens it to show its members beneath.
**Order** keeps the query's order, sorts by label, or by row and column
totals.

**Path strength and input shares** (since 2.112.0). A path's **strength** is the
product of the synapse counts at each of its hops; a pair's is the sum over its
paths, Σ w·v. This is the cone sampling strength of Tsukamoto and Omi (2016),
*Front. Neuroanat.* 10:104 (PubMed 27833534, doi 10.3389/fnana.2016.00104),
from cones through ON bipolar cells to midget ganglion cells. It uses raw counts
and is not normalized. A path from a loaded cell through a bipolar cell it
gives 3 synapses to, which gives 5 to the end, has strength 15. **Input shares**,
ticked by default, also fetches the links of every cell a hop arrives at, so
each hop shows its share of that cell's input: the hop's synapses over every
chemical synapse the cell receives from a linked partner (unlinked synapses are
not in Viking's links and are left out). A gap junction, touch or desmosome has
no share. For the ends of a downstream query this is one more fetch: RC1 c476's
two-hop query (inhibitory, then ribbon) fetched 44 cells in 4.6 s. When the
neuron cap leaves some ends unfetched, the status line says how many lack a
share. Untick it for the query as before.

**The intermediate node table.** One row per neuron the paths pass through,
one column per (path length, position) pair, and a count in each: the hubs
of the query. The paper's example finding — a YAC amacrine cell carrying a
surprising number of the CBb-to-rod-bipolar paths — is a row near the top of
this table.

Hovering a cell in either view outlines the cells of the other that share
its paths. Clicking pins that outline — it stays through hovering, metric
changes and regrouping, for a screenshot — and lists the paths below; a
second click on the same cell, **Clear selection** or Escape unpins.

**The path list** is laid out as Graffinity's: one row per sequence of
cells, with **Hops** and **Freq** (how many distinct synapse-type
combinations join those cells in that order), **Strength** and **Input share**
(each hop's, `50 % → 1.5 %`), the most frequent first. The
▸ opens the row to the combinations, one per line under `Edge 1 … Edge n`,
and each of those opens to the structure IDs of every synapse behind every
hop, so any link can be checked in Viking. **List: Every path** shows the
flat form instead (`c86145 —RibbonPre→ c5560 dAC? —ConvPre ×13→ c1178`).
Every cell ID is a button that puts it, with its volume, in the Structure
ID box. **Matrix .csv** downloads the matrix as drawn, each row and column
named as on screen (`c1178 GC ON`; `DB4 BC (12)` for a group) and a 0 where a
pair has no path; **Paths .csv** the listed paths, one per row, with their
structure IDs, each hop's `TargetInput` and `InputShare`, and the path's
`Strength` last. A query may return up to 200,000 paths; nothing in the tab
breaks on a list that long.

Paths never visit a cell twice unless **Allow repeats** (under Limits) is
ticked, which restores Graffinity's own behavior — the way a cell linked to
itself, usually an annotation slip, shows up as a path.

## Stratification

IPL depth histograms for every visible neuron, overlaid. 0 is the INL/IPL border
and 1 the IPL/GCL border; the shaded margins beyond them hold annotations outside
the IPL.

The chart takes the tab's room and redraws at the size of its box (since 2.85.0;
it kept a 720 : 340 shape before, so a short window showed none of it). Under it,
**Statistics** is a table with a row per cell: n, median, mean, SEM, mode, outliers
and annotations outside the surfaces. It folds with a click to one line with the mode of
every cell charted (hover the line for the whole list when it is too long for the
window), and the browser remembers whether it is folded. In the chart, and in the PDF,
a triangle marks each cell's mode, the center of its fullest bin, all in one row near the
axis; hover one for its cell and depth. Both showed the median until 2.214.0.

**How depth is measured** (since 2.31.0). Each annotation's depth is measured
along the layers' normals: from the nearest point of the fitted INL surface and
of the fitted GCL surface, so a depth is a distance from the INL and the IPL's
thickness is measured square to the layers wherever they tilt. Before 2.31.0 it
was measured straight along Z, as MATLAB does: between the two surfaces' heights
above and below the annotation. No volume's layers are flat or parallel, and a
tilted IPL reads 1/cos(tilt) too thick along Z (on the five volumes with markers,
0.1 to 2.4 % at the median and up to 15 % in places); the depth as a percent of
the IPL moves by about 1 % or less for 95 % of points, and a cell's median by
0.2 % or less on the cells measured. *IPL depth measured* in Settings switches
back to the column, for comparing with a figure made before; the line under the
chart in the PDF, and the workbook, say which made their numbers. Hovering the chart's
depth axis says how depth was measured (a panel under the chart until 2.214.0) and gives
each shown volume's IPL thickness along the normals
(the median, the range of 90 % of it and where it is thinnest) and how much
thicker it reads along Z (`GET /api/volumes/{source}/ipl-thickness` has the
whole map). An annotation whose nearest point on a layer lies past the edge of
that layer's fit has no depth along the normal and counts as outside the
surfaces.

**Omit outliers** drops annotations more than 20% of IPL thickness outside the
layer. Turn it off to see where a neuron actually sits — a cell whose entire
profile is off-scale is usually outside the region where the boundary markers
were traced, not mis-analyzed. The statistics report how many annotations were
dropped as outliers and how many fell outside the fitted surfaces entirely (whole
numbers, not measurements). The tab draws when you open it if the cells shown, or
their data, are not the ones it was last drawn for, so right-clicking a cell and
choosing **Analysis > Stratification** shows a chart that has that cell in it, even
when it is hidden or was loaded after the chart; **Compute** draws it again on demand.

**Ticks every** sets where the depth axis' gridlines and labels go: from the INL (0 %)
to the GCL (100 %) every so many percent, 20 by default since 2.27.0 (it was 25). Any
step from 1 to 100 is taken; one that does not divide 100 ends with a shorter interval
(30 gives INL, 30, 60, 90, GCL), and when lines crowd, only every second or third is
labeled. It redraws the chart at once, without computing it again, and is kept in this
browser.

Two buttons save what the chart shows, made on the server from the same cells and
settings:

- **PDF…** asks whether to add the data on the pages after the chart: the statistics
  and each cell's binned counts (one or two pages), and every annotation's depth, cell
  by cell (it says about how many pages; past 20,000 annotations it points to the
  workbook instead). The first page is the chart itself, drawn as vectors with its text
  kept as text, on a page the size of the figure (8 × 4.6 in) so it can go straight into
  a figure, with one line under it: the bins, the soma, the outliers, the gridlines, how
  depth was measured, the version and when. The last choice is kept in this browser.
- **Data .xlsx** saves an Excel workbook. Its **Summary** sheet has a column pair per
  cell, each bin's center (percent of the IPL) and count, matched by bin number (each
  cell's bins span its own depths), then the statistics in percent (n, median, mean,
  SEM, the mode's bin center, outliers, outside the surfaces, soma left out), then the
  settings. A sheet per cell lists every annotation: Location ID, section, X, Y and Z
  (µm), radius, IPL depth (%), its depth from the INL border and the IPL's thickness
  through it (µm, measured the same way as the percent), and whether the chart counts
  it or why not (soma, outside surfaces, outlier).

## Saving a workspace on the server

**Save…** writes the current workspace — which cells are loaded, their colors,
every per-cell render and display setting (surface, wireframe, disc
annotations, skeleton, per-type synapse settings) and the toolbar controls —
into a named folder on the server. **Capture current viewport** (on by
default) also stores the camera position and zoom; opening such a document
returns the view to exactly that viewpoint, while one saved without it opens
framing the cells. Every save asks for a folder and name — clicking an
existing document fills in its name and the button becomes **Overwrite**.

**Open…** browses folders and documents, and selecting a document shows what is
inside it (cells, volume, save time, who made it, whether a viewport was
captured) before you commit. Opening replaces whatever is on screen; opening a
Render compare goes to the Render compare tab.

**The Save and Open windows (2.98.0).** Folders nest, up to eight deep: the bar
at the top shows where you are (*Saves › Lab › RC2*), each name in it goes back
up, ↑ goes up one, and **New folder** makes one inside the folder shown: type its
name in the box beside the button first (with the box empty, the button says so). One
list shows the folder's folders first and then its documents, workspaces and
Render compares together, with when each was **Created** (and by whom, on hover),
when it was last **Modified**, and its **Size**. Click a column's head to sort by
it, again to turn it around; the column you sorted by before sorts the ties, so
Created and then Name lists each day's documents by name. Drag the window's
lower-right corner to make it larger for long names. The size, the sort and the
folder each window was last in are kept on this computer (Settings → this
browser's saved items → *Save and Open windows*). ✕ deletes a document, after
asking, or an empty folder.

**Send… (2.98.0).** Pick a document in the Open window and press **Send…** to
give a copy to other people: type their names, separated by commas (anyone who
has opened the site since 2.98.0 is offered as you type; any other name a person
signs in with may be typed), and a note if you like. Each gets a copy of their
own, kept as it was sent: saving over the document later does not change what
they get. The next time they open the site, a banner at the top says who sent
what, with **Open in a new window**, **Later** (offered again at the next visit)
and **Dismiss**. It opens in a window of its own, which never writes the session
that Restore brings back: what they were doing stays theirs. Sending needs a
signed-in account; an item waits 90 days. A document saved by a newer version of the site than the page you
have open is not opened (since 2.60.0): the banner says so and asks you to reload
the page, and the cells on screen stay.

A workspace also keeps what the browser's own session leaves off at every page
load (since 2.77.0, workspace version 2): Display's **Flatten IPL** and **Mark
damaged sections** open as they were saved. It records how IPL depth was measured
but does not change Settings → *IPL depth measured*, which is this browser's: when
a flattened workspace was measured the other way, the status line says so. Expert
render mode, the technique and startup defaults, remembered renders and Looks are
this browser's too, and are not in a workspace. A document saved before 2.77.0
leaves Flatten IPL and the damaged marks as the page has them. The surfaces the
page already holds are kept across Open, so a cell the document names again at the
same settings is drawn without a new download.

The annotations themselves are *not* copied. They are already on the server's
cache, and a workspace records the volume and id, so a saved file is a couple
of kilobytes rather than megabytes.

Folders and document names accept letters, digits, spaces, dots, dashes and
underscores, must start with a letter or digit, and are at most 63 characters.
Everything is confined to one directory (`/srv/sbfsem/saves`), and paths are
re-checked after resolution rather than trusting the name check alone.

**Saved workspaces are shared, not per person.** Only signed-in people reach
the site, but every one of them can read, write and delete every saved
workspace and Render compare. The quotas — 1,000 folders at every depth
together, 200 documents in each, a workspace up to 5 MB and 200 MB of them in
all, a Render compare up to 256 MB and 20 GB of them in all, and never so that
the server's disk drops under 10 GB free — bound what the site can hold.

**Enter saves and Enter opens, once.** In the Save dialog's name and folder boxes
Enter presses **Save** (or **Create**, in the New folder box); a held key or a
second press while the first is still being written does nothing, so the document
is written once. The same goes for **Open…**. Each write goes to a temporary file of
its own beside the document and replaces it, so two saves of one name at the same
moment (two browser tabs) cannot fail each other: the later one wins.

## Annotations

The full annotation table for one neuron: location ID, parent, section, micron
coordinates, radius and the OffEdge / Terminal / Unique flags. "Cell body only"
excludes child-structure annotations. The filter box matches location IDs.
The x, y and z are where the cell is drawn. When Viking's current section
transforms or its section correction moved any annotation, three more columns
give the position Viking stored for each one (`x stored`, `y stored`) and how far
it was moved (`moved um`), so the table shows both ends of the move. The table
follows the cell it names and the setting it is drawn with: choosing
*Annotations table* from a cell's right-click menu shows that cell's, and
changing its Registration redraws it.

### Jumping to an annotation

Right-click any row for **Show location on render**: it switches to the 3D tab,
makes the cell visible and meshed if it is not already, and flies the camera to
that annotation, which ends up at the center of the view. The flight eases in and out
over about 1.5s rather than cutting, and picks its approach direction by casting
against the loaded meshes, so it does not end up inside the soma or behind a
dendrite. Press `m` to reset the view afterwards.

## Analyses

Per-neuron summary, morphometrics, a dendrite-diameter profile (mean diameter in
µm, each bar at its distance from the soma, binned 5 µm wide), export links, the linked-neurons report,
synapse distances, the input composition, reciprocal synapses, the network of the loaded cells
in numbers and, with more than one cell loaded, a table of every loaded cell for comparison across
volumes. The pane scrolls when the cards run past the bottom.

**Getting there.** Click the **Analyses** tab, or right-click a cell (its row in the list, or the
cell in the 3D view) and choose **Analysis › Analyses**, which also focuses that cell.

**The top of the tab (2.108.0):**

- **Cell** names the cell the tab describes, with its label and volume. Choose another here, or
  click it in the cell list: the two move together.
- **The index**, a button per analysis in two lines. **This cell** has Summary, Export,
  Morphology, Diameter, Branches, Linked neurons, Synapse distance, Density, Composition and
  Reciprocal. **Loaded cells** has Loaded cells, Compare groups, Network and Connectivity by
  type. A button opens its card and scrolls it to the top of the tab, even while the card is
  still waiting for the ones above it. It keeps the card in place as those fill, until you scroll
  or click the cards. **Compare groups** opens Loaded cells and its drawer. Loaded cells and
  Compare groups need two loaded cells. Hover a button for what the analysis answers.
- **Fold all** and **Open all**.

A **dotted underline** on a title or a column heading, here and in Settings, means hovering it explains it: what
the card or section is, how a number is counted, what a term means (since 2.216.0; many of these stood on the
page as notes). The figures have one hover each, saying what is drawn, across and up (since 2.218.0).

**The cards are in two groups, each under a heading.** *This cell* is about the focused cell
alone. *Loaded cells* is about every loaded cell: Loaded cells compares them all, whatever their
volume; Network of the loaded cells and Connectivity by type take the loaded cells of the focused
cell's volume, as the group's note says. Every card is on the tab from the start, and they fill one
after another; a card waiting its turn says so.

The summary card lists the cell's synapse structures by type. The type is
this tool's name (ConvPost, RibbonPre, GapJunction…) with the volume's own
name in parentheses where the two differ; a Viking type this tool has no
name for (PeriGJAdherens, Cistern…) is listed under the volume's name, and
is grouped with *Unknown* on the render, where the marker set is per local
type.

### Morphology

Every number on the Morphology card has its definition on hover, and **How
these are computed** under the card spells them all out. In short:

| Metric | Definition |
|---|---|
| Dendritic field area, equivalent diameter, perimeter | Convex hull of the cell-body annotations in the XY plane; the diameter is that of the circle of equal area. The axon is left out once you say where it starts on the Branches card |
| Field elongation | The ellipse with the hull's area moments: its major diameter over its minor (1 is round) |
| Surface area | Each cell-body annotation contributes `2·π·r·Δz`, one section of a disc's side (the MATLAB `surfaceArea`; not the mesh's area) |
| Total cable length | Straight-line distances between every pair of linked cell-body annotations, summed in 3-D: the traced centerline, exactly the skeleton the SWC export writes |
| Dendritic length | Total cable length minus links between two soma annotations (radius ≥ 80 % of the largest) |
| Dendritic length, in plane | The same measured in XY only. Section-to-section registration jitter adds Z steps that are not cable, so this is the conservative figure for comparing cells across volumes |
| Longest path from soma | Longest route along the skeleton from the soma annotation to any annotation |
| Branch points / tips | Annotations linked to more than two others / to exactly one other (soma excluded) |
| Fragments | Connected pieces of the annotation graph; more than one means Viking holds unlinked parts of the cell (lengths count them; paths from the soma cannot reach them) |
| I:E ratio | ConvPost ÷ RibbonPost, counted as synapse structures on the cell. Gap junctions, adherens, presynaptic sites and every other type play no part. A postsynapse is ribbon or conventional by its Viking tags, in any order; one whose tags do not say takes the type of the structure it is linked to, or is left out (see *Untagged postsynapses* below) |
| Untagged PSDs | Postsynapses whose Viking tags say neither ribbon nor conventional; "inferred" ones took their type from the linked structure and are in the counts above, the rest are in neither |
| Inhibitory fraction | ConvPost ÷ (ConvPost + RibbonPost), what the MATLAB `ieRatio` actually computed |
| Unfinished branches | Cell-body annotations with at most one link that are not tagged Terminal in Viking. Off Edge ends count (the branch continues beyond what was traced); a stranded single annotation counts; synapse annotations never do |
| Soma, soma volume | The largest annotation's major × minor diameters, and the volume of the soma's stack; see *Branches and field shape* below |
| Primary dendrites, segments, branch order, Sholl peak | From the Branches card, the axon left out |
| Synapses per 100 µm | The cell's inputs and outputs on its dendrites, each placed on the nearest link, per 100 µm of dendritic cable (the axon left out); the Loaded cells .csv gives them per µm. See *Synapse density and direction* below |

All lengths follow the centerline as annotated: a broad process traced as
large overlapping discs across several sections zigzags between their
centers, which inflates the 3-D length more than the in-plane one. No
smoothing or resampling is applied; the API is
`GET /api/neurons/{source}/{id}/morphometrics` (`?soma_fraction=0.8`).

### Loaded cells

With two or more cells loaded the **Loaded cells** card lists them all —
every volume together — with the Morphology metrics as columns. Headings
sort, hovering a heading shows the definition, a cell's ID selects it, and
**Download .csv** writes the table with a few extra columns (tips,
annotation count, soma radius, XYZ extent, the group) for a spreadsheet or a plot.

#### Compare groups

Added in 2.104.0. It puts the loaded cells in groups and tests each measure
between them, the **cell** being the unit: n counts cells, never synapses.

- **Group** is a column of the Loaded cells table. Type the same name on the
  cells that belong together ("ON parasol", "smooth"). It is kept in this
  browser for each cell and its volume, and goes into the .csv.
- **Group by** is *my groups* (the Group column; a row left blank is left
  out), *label* (each Viking label as written), *volume* or *class* (since
  2.117.0). Labels written differently for one type ("ON parasol RGC = 49080",
  "Parasol GC") make separate groups, so typed groups are the default. *Class*
  reads each cell's own label through its volume's label map, the one the Input
  composition card keeps in this browser. A label the map does not name falls
  back to the class its words name: GC, AC, BC, HC or PR. Name "ON parasol RGC =
  49080" *ON parasol* in the map, and every cell with that label joins the group
  *ON parasol*. A cell whose label names no class is left out, and the drawer
  lists it.
- **Measures**: tick the Morphology numbers to compare. A cell without a number
  (no soma found, say) is left out of that measure only.
- **Composition shares** (since 2.117.0) adds a second line of measures: each
  cell's share of its identified inputs from each partner class, and of its
  outputs onto each, in %. These are Input composition's numbers under the same
  label map. It asks Viking for every loaded cell's synapses, so it is off until
  ticked, and works for at most 50 cells.
- **Test**: *Mann–Whitney U* (does one group tend to be larger? It assumes
  nothing about the distribution, so it is the default), *Welch's t* (do the
  means differ? It does not assume equal spread) or *Kolmogorov–Smirnov* (do
  the distributions differ in any way?). With three or more groups,
  *Kruskal–Wallis* is shown first. Each pair follows it, up to 8 groups.

The tests table gives, for each measure and pair:

- the statistic and its p;
- **p (Holm)**, adjusted across the table for that test: read it when several
  measures or pairs are tested together. A row whose Holm's p is under 0.05 is
  in bold;
- the **effect size** with its 95 % interval: Cliff's δ (from −1, every value
  of B larger, to 1) for Mann–Whitney, Hedges' g (the difference of means in
  pooled SDs) for Welch's t, and D for Kolmogorov–Smirnov;
- the **difference** of medians or means (A minus B), with its interval.

The groups table gives each group's n, mean ± SD, CV, median and quartiles, and
the 95 % interval of its mean. Hover a row for its cells.

The intervals come from the bootstrap: 10,000 resamples of each group, from a
fixed seed, so the same numbers give the same answer. A group of fewer than 3
cells gets no interval, and a warning says its tests have little power. With
few cells this matters. Five ON parasols against two smooth monostratified cells
(Inferior Monkey) do not overlap at all: δ is −1 and the field diameters differ
by 103 µm. Yet Mann–Whitney's p is 0.095, the least it can be with 5 against 2,
and Welch's is 0.097.

**Tests .csv**, **Groups .csv** and **Both .xlsx** download the tables; the
.xlsx adds an About sheet defining every test.

**Every measure per group** (since 2.117.0) is there as soon as one group has a
cell, whether or not two can be tested. **Summary .xlsx** has four sheets:

- *By group*: a row per group, with the mean, SD, CV and n of every measure.
  This is the table a paper prints.
- *Summary*: a row per measure and group, with n, mean, SD, SEM, CV, median,
  quartiles, range and the cells.
- *Cells*: a row per cell, its volume first.
- *About*: how each number is made, and where each volume sits in the retina.

**By group .csv** is the first sheet alone. **Rows: each group**, beside the
Loaded cells card's *Download .csv*, shows the same groups on the page: a row
per group, each Morphology number as mean ± SD (hover for n and the CV).
*Each cell* puts the cells back.

From Python, on the Loaded cells .csv:

```python
import pandas as pd
from sbfsem.analysis import compare_stats as cs

cells = pd.read_csv("loaded-cells-morphometrics.csv")
result = cs.compare_table(cells, "group", ["equivalent_diameter_um", "dendritic_length_um"],
                          name="cell")
result.summary, result.tests, result.warnings
open("compare.xlsx", "wb").write(cs.comparison_to_xlsx(result))
```

`sbfsem.analysis.groups.summarize(cells, measures, group_by=...)` makes the
per-group summary, and `summary_to_xlsx` writes it.
`cs.contingency_test(counts)` tests a table of counts.
`cs.holm`, `cs.cliffs_delta`, `cs.hedges_g` and `cs.bootstrap_ci` are the
pieces. The API is `POST /api/stats/compare` ([api.md](api.md)).

### Branches and field shape

Added in 2.95.0. The card cuts the cell's skeleton into **segments** and
measures them, counts **Sholl** crossings, measures the **soma** and each
**primary dendrite**, and gives the **shape** of the dendritic field and of
each kind of synapse's. It works on the soma's shortest-path tree: the tree
along which the Synapse distance card measures paths.

- **The soma** is the largest cell-body annotation and the stack of
  annotations linked to it whose centers lie within its radius in XY and that
  are at least a third as wide. Viking somas are a disc or an outline per
  section, tapering slowly for about a radius up and down. A process leaving
  the soma is either outside that footprint or much thinner. This is not the
  80 % rule of the Morphology card's dendritic length, which keeps only the
  widest sections and would count the soma's own top and bottom as dendrites.
  - **Soma**: the largest annotation's major and minor diameters. For a traced
    outline these are the diameters of the ellipse with the same area moments.
    For a circle both are twice its radius.
  - **Soma volume**: each section's area (an outline's, or its circle's) times
    the section thickness, over the stack.
- **A segment** runs between the soma, branch points and tips. A primary
  dendrite's first segment starts where its first link leaves the soma
  annotation's profile (its circle, or its traced outline), not at its center.
  A loop in Viking is broken by the tree, and its two ends say `loop`.
  Unlinked fragments the soma cannot reach are in no segment; the card counts
  them and their cable as *Not reached*.
  - **Order** counts from the soma: 1 for a primary dendrite's first segment,
    one more past each branch point.
  - **Strahler** counts from the tips: 1 at a tip. A segment ending at a branch
    takes its children's highest order, plus 1 when two or more share it.
  - **Ends**: `branch`; `Terminal` or `OffEdge`, as tagged in Viking; `open`, a
    tip with neither tag (unfinished, or not said to be); or `loop`.
  - **Tortuosity** is length over chord in the section plane; the .csv also
    has it in 3-D.
- **Primary dendrites** are the processes leaving the soma.
  - **Diameter**: the median of the diameters 0.5 to 1.5 µm past where the
    process leaves the soma, sampled every 0.1 µm and interpolated between
    annotations (as Patterson et al. 2019 measured).
  - **Stub**: a process whose whole cable is shorter than 1.5 µm. It is
    listed but not counted.
  - **A soma that tapers into its dendrite gives a wide first reading.** On
    Inferior Monkey's ON midget c19698, the soma narrows over 40 sections into
    its main dendrite, which leaves the soma's footprint still 7 µm wide. The
    table names each one's first annotation to check.
- **Sholl** counts how often the processes cross circles in the section plane
  around the soma, 5 µm apart. This is the retina's usual view, en face.
  Choose **Spheres in 3-D** and another step in the card.
  - The soma's own links are left out, and a process counts from where it
    leaves the soma. Fragments are counted where they are.
  - The card gives the peak, the radius where it is first reached (the
    critical radius), the last circle crossed, and the ramification index
    (the peak over the primary dendrites).
- **Field shape** is the dendritic field's convex hull and the ellipse with
  its area moments: the major and minor diameters and their ratio, the
  *elongation*.
  - **Synapse fields**: the same hull around one point per synapse, for the
    inputs, the outputs and each synapse type. Each is given as a share of the
    dendritic field.
- **The axon.** Type the Location ID of the axon's first annotation past the
  soma in **Axon starts at**, or click it in the 3D view and press **Use
  chosen**.
  - That annotation and everything beyond it, away from the soma, is left out
    of the summary, Sholl, the field, and the Morphology card's field rows.
    In the top-down figure it is drawn gray.
  - It is kept in this browser per volume and cell. **Settings → Browser** lists
    it as *Axon starts and Branches settings*.
  - An axon Viking holds as a child structure is not a cell-body annotation,
    so it is never in any of this.

The card shows a summary, three figures and four tables:

- **Figures**: the Sholl curve; the skeleton seen from +Z, each segment
  colored by its order, with the field's hull dashed; and segment length by
  order.
- **Tables**: the primary dendrites, the segments by order, the synapse
  fields, and every segment (the first 300).

**Segments .csv** holds every segment, the volume named on each row.
**Every table .xlsx** has a sheet for each table plus Summary, Soma, Field and
About; About says what each column means. The figures download as SVG, or
as PNG and PDF from the API.

From Python:

```python
from sbfsem.analysis import branches as br

tree = br.arbor(neuron, axon=[553900])          # where the axon starts, if any
sholl = br.sholl(tree)                          # or mode="sphere", step_um=2
summary = br.branch_summary(tree, sholl)
field = br.field_shape(neuron, exclude=tree.axon_ids)
tree.segments.to_csv("segments.csv"); tree.primaries; tree.soma
br.branches_plot(tree, "topdown", field=field).savefig("topdown.pdf")
```

### Linked neurons

The `getAllLinkedNeurons` table: one row per synapse of the cell with the
partner neuron it links to (blank when Viking has no link for it), the
partner's label, the synapse type and structure ID, the direction (`pre`
when this cell is the presynaptic side, `post` the postsynaptic, `glial` for a
glial contact) and the synapse's position in microns. A glial contact
(2.163.0) is a link to or from a Glial Adjacency: on a glial cell, its Glial
Adjacency with the neuron whose synapse it lies against; on a neuron, its
synapse with the glial cell, which is no synaptic partner, so a synapse linked
to a glial cell alone is also listed as unlinked. **Synapses per partner**
counts them as `GlialAdjacency`. The summary line above it counts the synapses, how many are linked
and to how many distinct partners, and how many are unlinked.

**Order** offers the two orderings in use in the lab: by partner, as the
MATLAB function returned it, or by synapse type, label, partner and synapse,
as `getAllLinkedNeurons_sorted` (2025) wrote it. Click a column heading to
sort by it; the filter box keeps rows whose partner, label, type or synapse
ID contain what you type. **.csv** and **.xlsx** download the table in the
chosen order, named with the cell and its volume
(`c1178-NeitzInferiorMonkey-linked-neurons.xlsx`). The partners and their
labels are asked of Viking every time the table is shown, so a link made or
a cell labeled in Viking is in the next view. The count line's tooltip gives
the time Viking was asked. If Viking cannot be reached, a red line says the
table is the last answer it gave, and from when. The synapses are those of the
cell as loaded. When Viking has changed the cell since (its annotations, the
links between them, or its synapses), a red line says so. **↻ Viking** loads
the cell again from Viking, as the row's ↻ does, then shows the table.
**Synapses per partner** below collapses the table to one
row per partner and type. A partner ID is a button that puts it, with its
volume, in the Structure ID box.

**IPL depth (%)** (2.91.0) is each synapse's depth in the inner plexiform
layer: 0 % at the INL, 100 % at the GCL, below 0 or above 100 outside it. It
is measured as Settings → **IPL depth measured** says (along Z, or along the
layers' normals), and is blank in a volume with no IPL boundary markers. The
downloads carry it as `IPLDepth_pct`; so do the Synapse distance card's.

**Tagged?** says whether Viking's tags say what a postsynapse is: *Y*, *N*,
or *inferred*; it is blank (—) for every type whose Viking type alone decides
(a ribbon, a conventional presynapse, a gap junction). Rows of untagged
postsynapses are drawn in amber and inferred ones in italics; hovering the
cell shows the tags and what was inferred from what. The column sorts, and the
filter keeps `N`, `Y` or `inferred` rows when that is all it holds. The
**.csv**/**.xlsx** carry more columns after the MATLAB ones: `Tags`,
`TagStatus`, `SuggestedTag`, `LocationID` and `LabelDetails`.

**Label details** (2.189.0) says how each synapse's type was reached, in one
of four words; every table that lists synapses has it (this card, the Synapse
check, and the downloads of Synapse distance, Input composition, Synapse
density and direction, and NEURON's synapse .csv), as `LabelDetails` in a file
and `label_details` in the API:

| Label details | Meaning |
|---|---|
| labelled | Viking says what it is: its structure type, or for a postsynapse its tags |
| inferred from pre | an untagged postsynapse, typed from the presynaptic structure every one of its links agrees on |
| inferred from post | a structure typed from its postsynaptic partner; nothing is inferred that way today, as a presynaptic structure's Viking type always names its kind |
| unlabelled | neither its tags nor an agreeing link say what it is |

The library's MATLAB default counts an untagged postsynapse conventional
(`TagStatus` `assumed`); its label details still say *unlabelled*.

#### Untagged postsynapses

A Viking *Postsynapse* (PSD) is typed by its tags: `Ribbon` makes a ribbon
postsynapse (RibbonPost), `Conventional` a conventional one (ConvPost), with
`Bipolar` the bipolar conventional one, `GABA` a GABA one, `TA`/`NTA`/`mNTA`
the basal ones. Tags are read as a set, in any order and any case —
`Ribbon;Bipolar;Glutamate` and `Bipolar;Glutamate;Ribbon` are the same — and
qualifiers (`Glutamate`, `PR(cone)`, `Perisomal`, `DCV`…) do not decide.

MATLAB counted a PSD whose tags said neither — no tag at all, as on RC1's
early annotations, or `AC`, `Doubtful`, `Conventional;Ribbon` — as
conventional. This app does not assume:

1. **Inferred.** A PSD linked in Viking to a ribbon synapse takes RibbonPost,
   to a conventional synapse ConvPost, to a bipolar conventional synapse
   BipConvPost — when every structure it is linked to says the same thing.
   It is counted, and marked *inferred*.
2. **Untagged.** Anything else — no link, or links that disagree — is
   **UntaggedPost**, a type of its own: counted in neither the ribbon nor the
   conventional total, drawn as its own (pale gray) synapse type, and listed.

The line above the table counts them (*N PSDs untagged in Viking: … typed
from the linked structure, … of unknown kind*), and **Untagged PSDs (.csv)**
downloads them, one row each, to be put right in Viking: volume, synapse ID,
a Location ID (*Goto Location ID*) and Viking X Y Z (*Goto Location*), the
type used here, the tag status, the tags it has, the tag an inferred one is
missing, its label details, and the partner. Nothing is written to Viking by this tool. RC1
c606, for instance: 1,035 of its postsynapses have no tag; 257 are linked to
ribbons and 130 to conventional synapses; 649 are linked to nothing and need
the images. Its I:E ratio is 131 ÷ 261 = 0.50; counted as MATLAB did, it was 1,037 ÷ 4 = 259.

Two I/E numbers are reported: **I:E ratio** is `numInh / numExc`, and
**inhibitory fraction** is `numInh / (numInh + numExc)`. The MATLAB `ieRatio`
documented the first and computed the second; both are given so published values
can be matched either way.

### Synapse distance

How far each synapse of the cell is from a point on it: its soma, the first
branch point of its arbor, or an annotation you pick. The card is below Linked
neurons, one per cell, and shows a box plot of the distances by group, every
synapse a dot (as in Patterson et al. 2022, *Curr Biol* 32, Fig. 2C), a view
of the cell from above with its synapses, a table of the groups, and the files.

**From** is the point every distance is measured from:

- **Soma**: the cell's largest annotation, as MATLAB's `getSomaID` and the
  paper took it.
- **First branch point**: found from the soma along the arbor that holds the
  most synapses (the axon of a bipolar cell; the busiest dendrite of a
  ganglion cell). It is the first annotation outside the soma (radius under
  80 % of the soma's) with two or more branches that each lead to at least
  **Branch ≥** µm of cable (5 by default). A shorter spur is passed over. The
  line under the controls names it with its volume and Location ID, its
  section, how far it is from the soma along the skeleton and how long each
  of its branches is, with how many synapses each holds. A cell with no such
  point (a stub, a cell traced only near the soma) says so in red and is
  measured from the soma.
- **Location ID…**: any annotation of the cell itself. Type its Location ID
  (the 3D view's readout shows the one under the pointer), or click the
  annotation in the 3D view and then **Use chosen**. Several IDs, separated by
  commas, are each measured and are all in the table; the figures and the
  groups are for the first. This is the way to measure from where the thick
  branches part from the thin ones: no rule finds that point reliably (in the
  terminals of the two giant bipolar cells it was built for, the radii run
  from 0.2 to 0.8 µm with no clear step), so it is a person's pick. The view
  from above draws each link as wide as its annotations, which helps choose.

**Measure** is one of four distances, in microns; every row of the table
carries all four. The card opens on **Along the skeleton, smoothed**; the
library and the API keep MATLAB's raw path as their default:

| Measure | What it is |
|---|---|
| Along the skeleton | The path along the traced skeleton (the straight 3-D links between linked annotations, the skeleton the SWC export writes), from the point to where the synapse sits on it. MATLAB's `getSynapseSomaPathLength` (Sara Patterson, 2020) when the point is the soma |
| Along the skeleton, smoothed | The same path, with each link measured after the annotations' X and Y are averaged over 5 annotations on either side along each unbranched run. Branch points, tips and Z stay where they are, and a straight run keeps its length. Nothing is drawn at the averaged positions |
| Radial, in the section plane | A straight line in X and Y from the point to the synapse, Z ignored: the "radial distance" of Patterson et al. 2022. From a branch point at the foot of an axon that runs along Z, it is the sideways distance from that axon |
| Straight line, 3-D | A straight line in 3-D: MATLAB's `getSynapseSomaDistance` |

**Why the smoothed path.** Consecutive annotations of a process traced along Z
wander a little in X and Y from section to section, and every wander adds to a
path measured link by link. The section correction (the Registration
setting) takes much of it out, but not all. On Inferior c21768 the axon from
the soma to its first branch point measures 98.3 µm along the skeleton without
the correction and 58.3 µm with it; smoothed, 47.8 and 47.5 µm. A straight
line between the two is 42.2 µm, and no path can be shorter: the raw path is
1.38 times that with the correction and 2.33 times without it, the smoothed
one 1.13 times either way (c19235: 47.4 µm straight, 63.0 raw, 50.8
smoothed). Averaged over more annotations the length keeps falling slowly, as
real bends begin to straighten; the two settings' tracings agree from about
12 annotations on either side, at 47 to 48 µm, where the smoothed path
already sits. A synapse's
distance from the branch point changes by 7.2 µm at the median (12.8 at most)
between the two Registration settings along the raw skeleton, by 0.3 (1.2 at
most) along the smoothed one, and by 0.2 at most radially. On c19235: 4.3
(8.6), 0.2 (2.0), 0.2. So for a figure, use the smoothed path or the radial
distance, and say which; the raw path is there because it is MATLAB's
measure. From the branch point the raw path is longer than the smoothed one
by 4.5 µm at the median on c21768 and 1.3 µm on c19235; from the soma, by
12 to 13 µm.

**Where a synapse sits on the skeleton.** A synapse is its own annotation
(the one the rest of the app uses for it: the section nearest the middle of
the structure). The card places it on the nearest link of the cell's
skeleton, at the point of that link closest to it, and measures along the
skeleton to that point. MATLAB put it at the nearest annotation center
instead (`getNearestAnnotation`); the two differ by at most half a link. The
library's default is MATLAB's, and `placement="segment"` gives the card's. A
synapse on a piece of the cell that is not linked to the rest has no path
(the count line says how many; the Skeleton check lists the pieces); its
radial and straight distances are still measured.

**Only synapses past the point** keeps the synapses that are farther from the
soma than the point, on its side: "after axon branching". Synapses between
the soma and the point, and on other arbors of the soma, are left out of the
figures and the groups, and are in the table with *Downstream* FALSE. From the
soma every synapse is past it.

**Group by** sorts the dots into boxes:

- **Synapse type** counts each synapse once: *Ribbon output* (RibbonPre),
  *Conventional input* (ConvPost), *Conventional output* (ConvPre), *Ribbon
  input* (RibbonPost), *Gap junction*, and so on, in plain words.
- **Partner label** and **Partner class** count a synapse once for every
  partner it is linked to in Viking, so a ribbon dyad onto a ganglion cell and
  an amacrine cell is a dot in both groups. The partners and their labels are
  asked of Viking every time, as for Linked neurons. The class is read from
  the label's words: *GC* for a word ending in GC or for parasol, smooth,
  ganglion; *AC* for a word ending in AC or for amacrine, AII, A17; *BC* for a
  word ending in BC, DB1 to DB6, RC1's CBa… and CBb… (since 2.112.0) or bipolar;
  *HC* for H1, H2, horizontal; *PR*
  for cone, rod. A label naming none, or more than one, is *(unclassified)*,
  a partner with no label is *(no label)* when grouped by label, and a
  synapse with no partner is *(not linked)*; these groups come last.
- **Synapse type and partner class** / **label** split each type by partner.
- **My groups (pasted)**: groups you name, pasted from a spreadsheet (below).

Each box runs from the 25th to the 75th percentile with the median as its
line, and its whiskers reach the smallest and largest distance (the figure's
style). The table under the figures gives the same numbers: n, median,
quartiles and range.

**My groups.** When labels in Viking are not the groups of a paper ("SAC" and
"SAC (SSP)", or an amacrine label with someone's initials after it), paste the
groups instead. Choose **My groups (pasted)** under Group by, copy the cells
from the spreadsheet and paste them into the box, then **Apply**. The box
takes either layout, and says what it read before you apply it:

- **One row per ID**: the group's name in the first column and an ID in the
  next (or several IDs in one cell, separated by spaces, commas or
  semicolons). A first row with no IDs, a header, is skipped, and rows with
  the same name are one group. Typed by hand, `SAC: 19236, 19238` works too.
- **One column per group**: the group's name in the first row and its IDs
  below it.

Each ID is a Structure ID in the cell's volume, and there are two kinds:
**a synapse of this cell** (the table's `SynapseID`, the ID Viking shows for
the synapse) puts that synapse in the group; **a partner cell** puts in every
synapse of this cell linked to that partner. Both are numbered in one
sequence, so neither is mistaken for the other; a Location ID is not taken.
Copy only the group column and one ID column: a cell ID beside a synapse ID
on the same row would bring in all of that partner's synapses. A `c` before
an ID and Excel's thousands comma (`19,235`) are read as the number.

The line under the facts says how many IDs matched as synapses and as partner
cells, lists the IDs found on neither (a typo, another cell's synapse, an ID
in another volume) without stopping, and counts the synapses in more than one
group (each is a dot in every group it is in) and those in none. The ones in
none are left out of the plot unless **Show synapses in no group** is ticked,
which adds a gray box for them. Boxes are in the order pasted, and a group
with no synapses past the point is still listed, with n = 0.

The paste is kept in this browser for the cell (the last 50 cells), not on
the server: open the card again and it is there. Settings → This browser
lists it under *Synapse distance groups and colors*.

**Colors.** Each group in the table has a swatch: click it to choose a color,
or type a hex code (`#1f77b4`) in the box beside it. The box plot, the view
from above and the files take the new color. A color is kept in this browser
for the group's name on that volume, so "SAC" is the same red on every cell
of Inferior Monkey and under every grouping that has a group of that name. In
the paste, a cell holding a hex code sets that group's color (in the column
layout, a row of colors under the names). **Default colors** forgets the
colors chosen for the groups shown. Unchosen, synapse types keep the 3D
view's colors, partner classes theirs, and labels and pasted groups take a
palette of 18 colors in order, passing over any close to a color you chose;
groups with no partner, label, class or group are gray.

With your groups, the view from above colors each synapse by its group: one
in two groups is filled in the first's color and ringed in the second's, one
in none is small and gray.

**Positions.** The distances are between the annotations where this tab draws
them, so the tab's Registration setting (live registration and section
correction) decides; the line under the facts names it, and so do the files.

**Files**, named with the cell and its volume
(`c21768-NeitzInferiorMonkey-synapse-distances.xlsx`):

- **Table .csv** and **.xlsx**: one row per synapse, partner and point (the
  soma, the first branch point and each Location ID typed). Columns: the
  volume, cell and its label; the point and its Location ID; the synapse
  (structure ID, the Location ID of its annotation, Viking type, plain name,
  direction, tag status); the partner (ID, label, class, and how many partners
  the synapse has); the four distances (`PathDistance_um`,
  `SmoothedPathDistance_um`, `RadialDistance_um`, `StraightDistance_um`);
  `Downstream`; where it sits on the skeleton (`SkeletonLocationID`,
  `OffsetFromSkeleton_um`); its section and X, Y, Z in µm; and the positions.
  The .xlsx adds a summary sheet per point (the measure and grouping shown)
  and an About sheet: how each point was found, the positions, the version,
  and every column defined. With your groups, every row has a `Groups` column
  (the groups its synapse is in, separated by "; "), a **Groups** sheet lists
  each group with the IDs given, how many matched as synapses and as partners,
  those not found and the synapses counted, and a **Colors** sheet gives each
  group's color as a hex code and as a filled cell.
- **Box plot** and **Top-down** as .png, .pdf or .svg. The view from above is
  from +Z with X to the right and Y up, as the 3D view's XY1 view: the
  skeleton, the soma at its size, each synapse colored by type (the colors of
  the 3D view, or the ones you chose) or by your groups, the points marked in
  red, and a scale bar.

From Python:

```python
from sbfsem.analysis import synapse_distance as sd
from sbfsem.service.facade import SbfsemService

# The web app's settings; the library's own defaults are MATLAB's.
svc = SbfsemService(untagged_psd="infer", section_corrections="neighbor", live_registration=True)
svc.load_neuron(21768, "i")                      # Inferior Monkey
cell = svc.neuron(21768, "i")
table = sd.synapse_distances(cell, svc.links(21768, "i"),
                             references=("soma", "first_branch"), placement="segment")
branch = next(r for r in table.attrs["references"] if r.kind == "first_branch")
sd.distance_summary(table, metric="path_smoothed", group_by="type_partner_class",
                    reference=branch.location_id)
sd.distance_plot(table, metric="path_smoothed", group_by="type_partner_class",
                 reference=branch.location_id).savefig("c21768-box.pdf")
open("c21768.xlsx", "wb").write(sd.distances_to_xlsx(table))
```

`svc.synapse_distance_table(...)` does the same in one call and also returns
any warnings (no first branch point found, for one).

**Compare groups** (2.104.0), under the table, tests the groups shown against
each other on the measure shown. It uses the same tests, effect sizes,
intervals and Holm's correction as the Loaded cells card's (above). Here the
units are this cell's **synapses**: a small p says that, on this cell, one
group's synapses sit farther out than another's, not that this is true of the
cell type. A synapse in two groups (a dyad's two partners) is counted in
both, and a warning says those groups are not independent. The .xlsx adds a
Tests sheet per point; from Python, `sd.distance_tests(table, ...)` takes
`distance_summary`'s arguments.

The API is `GET /api/neurons/{source}/{id}/synapse-distances` and
`.../synapse-distances.{csv,xlsx,box.png,…}` ([api.md](api.md)).

### Synapse density and direction

Added in 2.97.0. How many synapses the cell has per µm of dendrite, by the
Input composition card's groups, along the path from the soma, by IPL depth and
seen from above; and which way each lies from a soma, with the Rayleigh test of
whether the directions lean one way.

- **Side** and **Group by** are the Input composition card's, with its label map
  and your groups. By partner class, label or cell a synapse counts once per
  partner (a contact); by synapse type or IPL stratum, once.
- Each synapse is placed on the nearest link of the cell and counted **on the
  soma**, **on the axon** (from where you say it starts on the Branches card) or
  **on the dendrites**. The density is the dendrites' count over the dendritic
  cable; **Per 100 µm, all cable** divides every synapse by all the cable.
- **By distance** draws the dendritic cable in each bin of path distance from
  the soma and each group's density there. **By depth** does the same by IPL
  depth. A bin with less than 5 µm of dendrite has no density drawn (one synapse
  on a micron of cable is a spike); the tables keep it.
- **The map** shows the dendritic cable and one group's synapses from above, in
  bins, smoothed as Patterson et al. (2020) did (Eilers and Goeman, λ = 1). The
  bin size and the smoothing are under **Bins, map and direction settings**.
- **Directions from this cell's soma**: each synapse's angle in the section
  plane, 0° along +X and counterclockwise, a polar histogram per group with the
  mean direction, and the Rayleigh test (n, mean angle, R, Z, p and the spread).
  The **Dendritic cable** row is the dendrites' own directions: a field that is
  not centered on the soma leans one way, and its synapses lean with it even when
  they are spread evenly along it. Compare a group's angle and R with this row;
  the polar figure draws it dashed.
- **Directions from each partner's soma**: the angle from the presynaptic (or
  postsynaptic) cell's soma to each contact, as Patterson et al. (2022) measured
  starburst inputs onto a recursive monostratified ganglion cell. A partner must be
  loaded (**Load N** loads the ones a row misses) and must have a soma: a piece of
  a partner whose largest annotation is under 5 µm across is a fragment of
  dendrite, and its contacts are left out. On c10912 (Inferior Monkey) the 41
  starburst partners' contacts give n = 183 and p = 2.5 × 10⁻⁵, but only 7 of those
  partners have a soma; their 88 contacts give a mean angle of 355.5°, R = 0.39,
  p = 1 × 10⁻⁶.

Downloads: the density table (.csv), every synapse with its group, region, path
distance, IPL depth and angle (.csv), every table with the definitions (.xlsx),
and each figure (.svg here; .png and .pdf from the API).

In Python:

```python
from sbfsem.analysis import composition as cp
from sbfsem.analysis import density as dn
from sbfsem.analysis.branches import arbor
from sbfsem.network.links import all_linked_neurons

tree = arbor(neuron)                      # axon=[location_id, ...] to leave it out
samples = dn.cable_samples(tree)
places = dn.synapse_places(neuron, tree, placement="segment")
inputs = cp.contacts(all_linked_neurons(neuron, client), side="input")
keyed = dn.keyed_contacts(inputs, places, group_by="class")
dn.density(keyed, dn.cable_totals(tree, samples), volume="Inferior Monkey", cell_id=neuron.id)
dn.rayleigh(dn.directions(keyed, soma_xy=neuron.get_soma_xyz())["Angle_deg"])
```

`svc.density_report(...)` and `svc.density_file(...)` do it all in one call. The API is
`GET`/`POST /api/neurons/{source}/{id}/density` and `.../density.{csv,xlsx,…}`
([api.md](api.md)).

### Input composition

What the cell's synapses connect to, as counts and shares: the number most
connectomics papers report for a cell ("74 % of its input is from bipolar
cells"). Added in 2.91.0. The card shows **Inputs** (the cell is postsynaptic:
every …Post type), **Outputs** (…Pre types), **Other contacts** (gap
junctions, touches, desmosomes) and **Glial contacts** (2.163.0: a glial cell's
Glial Adjacencies with the neurons, or a neuron's synapses with the glial cells
against them; never inputs or outputs), each with a line of totals, a bar and a
table. A side with nothing on it is left out.

**Group by**:

- **Partner class** (the default) is GC, AC, BC, HC or PR, read from the
  partner's Viking label, or the class your label map gives the label.
- **Partner label** is the label as it is.
- **Partner cell** is each partner cell on its own, as MATLAB's
  `plotLinkedNeurons` counted them. A partner ID is a button that puts it, with
  its volume, in the Structure ID box.
- **Synapse type** is the Viking type.
- **IPL stratum** is S1 to S5 (20 % of the IPL each, from the INL) at each
  synapse's depth, measured as Settings says. It needs the volume's IPL
  boundary markers.
- **My groups** are the groups pasted into the Synapse distance card for this
  cell. A synapse ID puts that synapse in a group, a partner cell ID every
  synapse with that cell. Groups may overlap.

What is counted depends on the grouping. Under the partner groupings a synapse
counts once per partner it is linked to (a *contact*), so a ribbon dyad onto
two cells counts twice. Under type and stratum each synapse counts once.

Each group has two shares:

- **% of all** is of everything on the side, the unknown groups included:
  `(unclassified)`, `(no label)`, `(not linked)`, `(outside the IPL)`,
  `(no depth)` and `(in no group)`, all in gray.
- **% of identified** leaves the unknown groups out, as most papers report it.

**Bars show the share** picks which of the two the bars draw. **By type**
counts each group's synapses per Viking type. The colors are kept in this
browser per volume, shared with the Synapse distance card.

**Partner labels and their classes** lists every partner label with what its
words say and what it is counted as. Type a class in **Your class** to say what
a label means: "S-ON" is a BC, say. Leave the box empty to go back to the
words, or type `-` for "this label names no class". The map is kept in this
browser for every cell of the volume, and labels match without regard to case
or spacing. **Copy map** puts it on the clipboard as a label, a tab and a
class per line. **Paste map…** adds lines in that form (or `label: class`) to
the map. **Forget map** clears it.

**Compare the loaded cells** (with more than one loaded) puts each cell's
shares side by side, with mean ± SD (n − 1), median and pooled (every cell's
count together). It compares by partner class, label, type or stratum (My
groups and Partner cell compare by partner class), each volume's cells under
its own label map. It also downloads as .csv and .xlsx. Since 2.104.0 a line
under it tests whether the cells' counts split differently across the groups.
Two cells and two groups get Fisher's exact test. A larger table gets χ², with
its p taken from 10,000 random tables with the same margins when an expected
count is under 5. Cramér's V is the effect size. The contacts of one cell are
not independent of each other, so a small p says that these cells differ, not
that their types do. With three or more cells of each type, compare their
shares in Loaded cells → Compare groups instead.

The downloads are **Table .csv**, **Table .xlsx** and each side's **bar** and
**pie** figures as .png and .svg. The .xlsx holds a sheet per side, the
counts by type, every synapse and partner with its class, depth and stratum,
your label map, and an About sheet defining every column.

From Python:

```python
from sbfsem.analysis import composition as comp

links = svc.links(19698, "i")
inputs = comp.contacts(links, "input", label_map={"S-ON": "BC"})
comp.composition(inputs, group_by="class")       # Group, Contacts, Share_pct, ShareOfIdentified_pct, ...
comp.synapses_per_partner(links)                 # MATLAB's plotLinkedNeurons
```

### Reciprocal synapses

The cell's outputs onto a partner that has an input back onto the cell close
by (2.91.0), MATLAB's `ReciprocalSynapses`. **Within** is how near the input
must be to the output, in µm: the least distance between the two synapses'
annotations, 0.5 µm by default after Tsukamoto & Omi (2016). The line above the
table also counts the partners the cell both gives synapses to and takes them
from at any distance. **Pairs .csv** saves the table with each synapse's
Location ID.

### Network of the loaded cells

The network the Network tab draws for the loaded cells of the selected cell's
volume, in numbers (2.91.0). It gives the cells, the directed connections
between them, the pieces, the density and the mean degree. For each cell it
lists **In** and **Out** (partner cells that synapse onto it and that it
synapses onto) and the synapses each way. A partner that is not loaded counts
only its synapses with the loaded cells. The loaded cells come first, in bold.

The downloads are:

- **Degrees .csv**: every cell's degrees.
- **Adjacency .csv**: synapses from the row's cell to the column's.
- **Edges .csv**: one row per connected pair, with the synapses' types.
- **Pajek .net**: the file MATLAB's `pajekNET` wrote.

### Connectivity by type

The loaded cells of the selected cell's volume and their partners, by class or
label (2.107.0). Rows are presynaptic groups and columns postsynaptic ones.
**Group by** is **class** (the class a label's words name, or the one your label
map on the Input composition card gives it) or **label** (each Viking label as
written).

A **connection** is a pair of cells with at least one chemical synapse from one to
the other, at least one of them loaded; gap junctions, touches and desmosomes are
not counted. A partner that is not loaded is known only through its synapses with
the loaded cells. A connection's synapses are counted on the target when it is
loaded, else on the source.

**Show** picks what the matrix shows:

- **Synapses** and **Connections**.
- **Synapses per connection**: the mean over the pair's connections.
- **Connection probability**: of the ordered pairs of two distinct loaded cells,
  the share that are connected. Only between two loaded cells can one tell that
  they are not connected, so the cell is blank without two.
- **Input fraction**: the share of each loaded target's input, every input synapse
  linked or not, that comes from the row's group. The mean over those targets.
- **Convergence**: how many cells of the row's group each loaded target receives
  connections from, the mean. **Divergence**: how many cells of the column's group
  each loaded presynaptic cell connects onto.

**A connection needs** is a threshold: the synapses a connection must have, from 1.
A single synapse may be an annotation error; watch how the numbers move as it
rises. The input fraction still divides by every input. Moving it counts again from
what the card has, without asking Viking.

Click a cell of the matrix for the pair in words (mean ± SD, median and most
synapses per connection; probability with its pairs; input fraction, convergence
and divergence with their n), a histogram of synapses per connection, and the
connections themselves with each one's share of its target's input.

**Shared partners** lists the partner cells on the side of the loaded cells' inputs
or outputs, of one group or any. It shows those **shared by two or more** loaded
cells, or **every partner**, with each loaded cell's synapses with each. The line
above the table pools every partner: how many, how many two or more cells share,
and each one's synapses with the loaded cells together. Papers that pool a few
cells report this number. Patterson et al. (2020) give 3.28 ± 2.64 ribbons from
each S-ON bipolar cell onto the two wide-field ganglion cells (n = 43). Inferior
Monkey's c4555 and c8232 with the group **sON BC** give 3.30 ± 2.68 (n = 43) here.
The **Jaccard** table gives each pair of loaded cells' shared partners over all the
partners either has.

The downloads are **Type pairs .csv**, **Connections .csv**, **Shared .csv**,
**Jaccard .csv** and **All .xlsx** (every table, the cells, and what each column
is), each at the threshold shown.

### Gap-junction coupling

The cells each loaded cell of the selected cell's volume is coupled to by gap
junctions, by class or label, and the coupled clusters they make (2.112.0). The
coupling graph is undirected. **Group by** is **class** or **label**, as on
Connectivity by type, with the same label map.

A **gap junction** is one link between a structure of each cell, counted once
though both cells list it. A partner that is not loaded is known only through its
gap junctions with the loaded cells. The line at the top counts the gap junctions
the loaded cells annotate, how many are linked to another cell, the coupled pairs
(and how many are between loaded cells), and the clusters.

- **The cells table**: each loaded cell's gap junctions, linked ones, partners and
  the gap junctions with them, how many of those partners are of its own group,
  and its cluster. A gap junction linked to the cell itself is counted apart.
- **Partners by group**: for each loaded group and partner group, the cells, how
  many are coupled to that group, the partners and gap junctions per cell
  (mean ± SD), gap junctions per pair, and, between two loaded cells, the share
  of pairs that are coupled. Only between loaded cells can one tell that two
  cells are not coupled.
- **Coupled pairs**: every pair, loaded cells first, with its gap junctions.
- **Coupled clusters**: cells joined by gap junctions, directly or through others,
  each with its cells, how many are loaded, its gap junctions and its groups.
  Partners not loaded are known only through the loaded cells, so a cluster is
  the least it can be.

RC1's AII amacrine cells c476 and c514 have 113 and 151 gap junctions, 39 coupled
pairs between them and their partners (the two are coupled by 20), and one
cluster of 32 cells: 13 AII amacrine cells and 19 ON cone bipolar cells
(RC1's CBb labels, read as *BC* since 2.112.0).

**Draw in Network** opens the Network tab on the volume with every link type but
the gap junctions left out. The downloads are **Cells .csv**, **Pairs .csv**,
**Groups .csv**, **Clusters .csv** (the volume first, as every ID travels with it),
**All .xlsx** (the four tables and what each column is) and **Pajek .net**, the
coupling graph for Pajek, Gephi or NetworkX.

### Motifs

The wiring among the loaded cells of the selected cell's volume, compared with
random networks, and the reciprocal pairs and output synapses of each loaded
cell with any partner (2.115.0). **Group by** is **class** or **label**, as on
Connectivity by type. **Synapses ≥** is the synapses a connection needs, one way.

**Motifs among the loaded cells** counts the pairs of loaded cells that are
connected, reciprocal and one-way, then every triple of loaded cells by the
connections among the three: the 16 triads of Holland and Leinhardt's census,
each with its picture. *Feed-forward* (030T) is A onto B, B onto C and A onto C.
Only connections between loaded cells count here: a partner that is not loaded
is not in the network.

**Random networks** are drawn to see whether a count is more or less than chance:

- **Same connections per cell** (the default) swaps the targets of two
  connections whose targets are of one group, ten swaps per connection: each
  cell keeps its connections in and out, and each connection the groups at its
  two ends (Milo et al. 2002, doi
  [10.1126/science.298.5594.824](https://doi.org/10.1126/science.298.5594.824)).
- **Same rate per group pair** connects each ordered pair of loaded cells at
  random with the rate its two groups have (Song et al. 2005, doi
  [10.1371/journal.pbio.0030068](https://doi.org/10.1371/journal.pbio.0030068)).

**×** is how many (200 to 10,000; fewer are drawn when there are many cells).
Each row then shows the random networks' mean ± SD, the ratio, z and a
two-sided p, Holm-corrected across the rows; a row that stands out is bold.
The comparison is **offered only when the loaded set is reconstructed enough**:
three cells or more, a connection among them, and every cell with **Linked ≥**
(50 % by default) of its synapses linked to a partner. Otherwise the card says
which cells fall short, and **Compare anyway** draws it, with a note that the
counts then describe these cells rather than the circuit. When no random network
differs from the loaded cells (few cells, or groups that leave no swap to make),
the card says so.

Below: the **loaded cells** (synapses linked, connections from and onto loaded
cells, partners and reciprocal partners of any kind); the **feed-forward triads**
by group and one by one; the **reciprocal pairs** of a loaded cell with any
partner, and the reciprocity by group pair (a partner not loaded shows only its
connections with the loaded cells, so this is the least it can be); and **output
synapses by partners**, how many partners each linked output synapse has (a
ribbon onto two is a dyad) and which groups together.

Viking is asked once. A change of **Synapses ≥**, the random networks, **×** or
**Linked ≥** counts again from the connections the page holds (RC1, nine cells:
22 s for the first answer, 0.26 s for 10,000 random networks after). **Group
by** asks again. RC1's rod bipolar cell c518 has 49 % of its linked ribbon
outputs onto two amacrine cells (the AII and A17 dyad); the AII c476 has 38 %
of its synapses linked, so a set with it is not compared unless asked.

The downloads are **Motifs .csv**, **Cells .csv**, **Feed-forward .csv**,
**Reciprocal .csv**, **Output partners .csv** (the volume first) and **All .xlsx**
(every table and what each column is).

### Mosaic

How one type of cell tiles the retina (2.128.0): each cell placed at its soma,
the density, the nearest neighbors and their regularity against random points,
the Voronoi domains, the density recovery profile and the fields' coverage.

**Cells** is **The loaded cells** of the selected cell's volume, or **A label
search**: every cell of the volume whose label matches, as Find searches, cells
only (*exactly* leaves out a label that only contains it: "GAC Aii" without
"GAC Aii?"). The search starts from the selected cell's own label and runs when
you press **Run**; the server loads the cells for the mosaic alone, without
adding them to the page, a few seconds a cell the first time and at once after.
The loaded cells run at once when three or more are loaded. **Sent from Advanced Find**
(since 2.190.0) is the cells [Advanced Find](#advanced-find)'s **Send to Mosaic** sent, kept per
volume in this browser and run at once when they come. **Stop** stops a run.
Every cell is drawn as the volume's defaults draw it (live registration and
section correction), so the somata share one frame.

A cell's **soma** is the centre of its largest cell-body annotation. A cell whose
largest annotation is under 5 µm across has no soma in the volume (a piece of
dendrite, or a cell whose soma lies past the volume's edge) and is left out; the
card names each. Its **field** is the convex hull of its annotations, the axon
left out where the Branches card says it starts.

**Window** is the region the cells were sampled from, since no volume carries
its own extent:

- **Somata's hull, grown** (the default): the convex hull of the somata, grown
  about its centre by √(n / (n − m)), m its corners (Ripley and Rasson 1977),
  because the hull of points is smaller than the region they came from;
- **Fields' hull**: wherever any of the cells was traced;
- **Corners you give**: x and y in µm in the volume's frame, a corner per line,
  as the pick readout shows positions.

The volume's edges are left out explicitly. A cell nearer the window's edge than
to its nearest neighbor has no nearest neighbor counted (its true one may lie
past the edge; *Edge* in the table). A Voronoi domain the edge cuts is not
measured. The density recovery profile counts only the area of each annulus
inside the window (Rodieck's edge correction).

The summary:

- **Density**: the cells over the window's area, per mm².
- **Nearest neighbor** mean ± SD, and its **regularity index**: the mean over
  the SD (Wässle and Riemann 1978). The **Voronoi domain** area and its index.
  Each index is compared with **Random patterns** (100, 1,000 or 10,000) of as
  many points, uniform in the same window, their edges treated the same way:
  random points give about 1.9 (Cook 1996), and p is the share of random
  patterns at least as regular.
- **Effective radius** and **Packing factor** from the profile (Rodieck 1991):
  the effective radius is the radius of a hole with the profile's dip below the
  mean; the packing factor is its square over the spacing of a hexagonal mosaic
  of this density, 0 for random points and 1 for a perfect hexagonal mosaic.
  **Profile bin µm** and **Bins** are the profile's; blank, the bin is a fifth of
  that spacing and the bins reach two and a half spacings.
- **Field diameter** (the circle of the hull's area), **Coverage (union)** (the
  fields' summed area over the area they cover together), **Coverage
  (density × area)** (Wässle, Peichl and Boycott 1981), **Window covered** and
  **Field diameter ÷ spacing** (the mean field diameter over the mean nearest
  neighbor). Fields at the volume's edge are cut by it, so coverage there is
  the least it can be.

The map shows the window, each cell's field (shaded) and Voronoi domain (dashed
where the edge cuts it) and its soma (hollow when nearer the edge than its
neighbor), +Y up. *Cells .csv*, *Profile .csv*, *All .xlsx* and the two figures
as SVG come from the finished run, kept on the server for ten minutes.

On RC1, the 74 cells labeled exactly "GAC Aii" give 38 with a soma: 791 per mm²
(Marc et al. 2014: 841), nearest neighbor 23.2 ± 3.9 µm away from the edge and
26.0 ± 6.1 µm over all 38 (Marc et al.: 30 ± 8), regularity index 6.0 against
1.95 for random points.

### Completeness

How finished the selected cell's tracing is (2.136.0). **Tips** counts its
tips by how they end: *Terminal* and *OffEdge* are Viking's tags (the process
ends there; it leaves the volume or the traced region), *open* is a tip with
neither, not finished or not said to be. A tip is an annotation linked to one
other or none; the soma, every annotation 5 µm across or more, is not one, and
a tip tagged both counts as OffEdge. *The open tips* lists each one: a click
selects it in the 3D view and flies there. The same line ("188 tips: 14
Terminal (7 %), 0 OffEdge (0 %), 174 open (93 %)") is written into every export
of the cell: the SWC's `TIPS` header, the JSON, a mesh file's notes and the
`.hoc`.

**Attachment** says what each synapse is linked to, inputs, outputs and other
contacts apart: a partner with its soma in the volume (an annotation of it 5 µm
across or more, asked of Viking now), a partner without (a piece of a cell whose
soma lies elsewhere or is not traced), or nothing. A synapse with several
partners counts once, as the best attached. *Tips .csv*, *Synapses .csv* (each
synapse's attachment and partners) and *All .xlsx* hold the tables.

On RC1 c476 (*GAC Aii*): 576 synapses, 22 % to a partner with its soma in the
volume, 29 % to one without, 49 % unlinked.

### Synapse check

Synapses to look at again in Viking (2.136.0), as the Skeleton check lists
annotations. Each row is one synapse and one problem:

- **Too few sections**: drawn in fewer sections than **At least sections**
  (2: the papers count a synapse seen in two sections or more).
- **Far from the cell**: none of its annotations within **Within µm of the
  cell** (1) of the edge of one of the cell's, in the section plane and across
  the sections between.
- **Duplicate**: another synapse to the same partner within **Duplicates within
  µm** (0.1), or both unlinked and of one type; each of the pair has a row.
- **Unlinked**: linked to no partner.

The thresholds are kept in this browser; **Check** (or Enter) runs again, and
**Show** picks one kind. A row's Location is the annotation to look at: a click
selects it in the 3D view (a synapse's is ringed where it is) and flies there.
*Synapse check .csv* has every row, with positions in µm.

## Advanced Find

**Advanced Find** (since 2.190.0; Settings → Volume Query from 2.183.0) finds cells in one or more Viking volumes (and webKnossos volumes, since 2.206.0) by how they were
annotated, how complete they look, how active they are, where they lie, how large they are and
what they connect to: every cell that is 95 % or more closed curves, say, or the cells that
were started and then left. **Every field is optional**: with none filled in (**Clear**), a
query lists every cell of the volumes chosen with every measure, so you can sort and filter the
table, or take the whole of it as a file.
The tab has two sides: **what to look for** on the left, in folds that say how many of their
fields are set, and **what was found** on the right. In a narrow window the search sits above
what it found.

- *Start from…*: a quick search or one you saved; **Save as…**, **Delete** and **Clear** beside it.
- *Search*: tick the volumes (webKnossos volumes too since 2.206.0: see
  [A webKnossos volume](#a-webknossos-volume-in-advanced-find) below), **Cells only** or **Every type** (glia, vessels and the rest too), and **Search**
  at the foot of the left side (or Enter in a box). **Stop** stops it. **Build again** asks Viking
  for everything though it reports nothing changed.
- *Near a cell* (since 2.190.0): a reference cell, by its volume and ID (or **Focused cell**, the
  cell focused in the 3D render; **✕** takes it away). A search that names one looks only in that
  cell's volume, since an ID is numbered per volume, and lists the nearest first.
  - **Measured** **across the retina** (X and Y, as seen from above) or **in 3-D** (the sections'
    depth too), for every distance below.
  - **Soma within … µm of its soma**: its soma that near the reference cell's soma. Blank: any
    distance, the Distance column filled either way.
  - **Soma inside its field, or within … µm**: its soma inside the reference cell's field (the
    convex hull of its annotations seen from above), or that far outside it; a negative margin
    asks for that far inside.
  - **Comes within … µm of it (closest approach)** (since 2.191.0): any of its annotations within that
    distance of any of the reference cell's, edge to edge, each annotation a disc in its section
    (blank: 10 µm; at most 100). It needs no soma, so it finds the cells the soma distances leave
    out. Viking is asked for every annotation around the reference cell's own, in tiles that
    follow it (Inferior c4283, a bipolar cell, within 3 µm: 1.6 s; c1178, a large ganglion
    cell, within 10 µm: about 24 s); the answer is kept until something in the volume changes, so the
    same search again is quick. Across the retina every section counts, so it asks several times
    what a search in 3-D asks; one that would ask for more than a million annotations is refused,
    with a word to measure in 3-D or ask a smaller distance. A traced outline counts as a disc of the radius Viking stores for it,
    about the circle of its area: where an outline is long and thin it reaches farther than that
    disc, so a gap measured from a traced outline (a traced soma, say) can read larger than it is,
    by up to about half the outline's length less its radius.
  - Any of the meanings may be ticked, or none; ticked, every one must hold.
  - A cell is placed by its **soma**: its widest annotation, when 5 µm across or more. A cell
    without one (most of a volume: 6,244 of Inferior's 7,505 cells on 2026-12-17) has no distance
    and is left out of a soma distance or a field; the line under the count says how many.
    Closest approach places a cell by its annotations instead.
  - The somata are placed **as the 3D render draws them**: through the volume's current section
    registration where its default is live (Nasal Monkey's stored positions are a median 58 µm
    off it), at Viking's stored positions otherwise; the section correction, which Viking answers
    one cell at a time, is not applied. The reference cell's field is drawn the same way.
  - Its columns (group *Near cell*): **Distance** (as the search measures it), **Distance across
    the retina**, **Distance in 3-D**, **Nearest** (1 for the nearest), **In its field** and **From
    its field** (negative inside; blank unless the field was asked for), **Depth from it** (its
    soma's IPL depth minus the reference cell's), and the **Synapses with it**, **From it** (the
    reference cell's outputs onto it), **To it** and **Gap junctions with it** (a glial contact is no
    synapse); with closest approach, **Closest approach** (µm, 0 where they touch; blank farther than
    the distance searched), **Nearest by approach**, and **Its closest annotation** and **Reference's
    closest annotation** (the two Location IDs, to find the spot in Viking). Any of them can be a
    condition, so *Synapses with it* at least 1 finds its partners near it. A search with closest
    approach lists the cells that come closest first.
- *Quick* (under *Start from…*): ready-made searches, each run at once and left in the form to change: **≥ 95 %
  closed curve**, **Looks finished** (a soma, one piece, score 80 or more), **Started, then
  left** (score under 40, at least 20 annotations, no edit for a year), **Barely started**,
  **Edited this month**, **Cut off at the edge**, **Whole, in the center**, **Large** and
  **Small** (the widest and narrowest tenth of the volume's cells), **Soma in the INL**, **in
  the GCL**, **in the IPL**, **Unlabeled, with a soma**, **Large, no synapses** and **Synapses,
  no partners**.
- *Saved*: **Save as…** keeps the whole form under a name in this browser
  (`sbfsem:volume-queries`; the form as you last left it is `sbfsem:volume-query`), and
  *Start from…* opens one again.
- *Name and label*: **Label** contains, is exactly, contains any of a comma-separated list, matches a
  regular expression, has any label or has none, each with **not**; spacing and case are
  ignored but for a pattern. **Notes** likewise. **Annotator**: anyone who last wrote one of its
  annotations, or made it. **IDs**: only these (in each volume chosen).
- *Measures*: **+ Condition** adds a measure between two values (either may be left blank), or
  between two **percentiles within its volume** (the top tenth by width is 90 to blank). Any
  number or date column can be a condition.
- *Where and what*: **Edge** (whole or cut off), **Region** (center, middle or periphery of the
  volume), **Soma layer** (INL, IPL, GCL, or why there is none), **Soma** and **Verified**, and
  the **Edge margin** that decides *cut off* (2 µm).
- *Columns ▾* (over the table): which measures the table shows, by group; the files have every one.
- The table shows the first 5,000 rows found; **Found N of M** counts them all, per volume.
  Click a heading to sort (all the rows are sorted again on the server when not all are shown).
- **Add to 3D render**: **+** on a row loads that cell of that volume. Tick rows (the box in the
  heading ticks them all) and **Add N to 3D render** loads them; with none ticked it loads every row
  shown. It asks first past 25 cells and takes at most 200 at once. **Load nearest N** (after a
  Near a cell search) loads the N that come closest, by closest approach when the search asked for
  it, else by their somata.
- **Send to Mosaic**: the rows ticked (or every row shown), three or more of one volume and at most
  500, become the cells of the Analyses tab's [Mosaic](#mosaic) card, under *Sent from Advanced
  Find*; the tab opens on the card for a cell of that volume (one loaded, else the first sent,
  loaded now).
- **Download ▾**: **Cells .csv**, **Excel .xlsx** (Cells, By label and About sheets; About says
  what was asked and, for Near a cell, where the somata were placed), **Averages by label .csv**,
  **JSON** (the rows, the averages and the query) and **IDs .txt** (the IDs found, one a line,
  under their volume's name). Each carries every row found, the volume beside every ID.
- **Averages by label** lists, for the rows found, each label's count of
  cells, the share with a soma and cut off, and the mean score, annotations, sections, closed
  curve share, pieces, widest annotation, width, synapses, partners and days since an edit.

**What each row measures**, from Viking's whole-volume groupings, with no cell loaded:

| Group | Columns |
|---|---|
| Identity | volume, ID, label, type, notes, Verified |
| Shape | annotations; discs, closed curves (Viking's CURVEPOLYGON), polygons, other shapes; closed curve %, outline % (closed curves and polygons), disc % |
| Completeness | score; sections, first and last; pieces (annotations − links: fewer when the skeleton has loops); Terminal and Off Edge marks; soma (an annotation 5 µm across or more); the label's cell count and mean score; annotations as a share of the label's median |
| Activity | created and its creator; last edit (the newest of its row, its annotations and its child structures, UTC) and days since; annotators, the top one and the list (Viking keeps each annotation's last writer only) |
| Where | edge and region; the box's gap to the volume's edge in X/Y and in Z; center offset (0 at the center, 1 at the edge, by the soma or else the box's center); the soma's layer, IPL depth and position; the box |
| Size | widest annotation (the soma's diameter when it has one), width, depth, box area, the radii summed |
| Connectivity | synapses, inputs, outputs, gap junctions, glial contacts (no synapse), other child structures; partners, input partners, output partners |

**The score** (0 to 100) is five parts of 20: a soma; one linked piece (20 ÷ pieces); and the
cell's annotations, sections and end marks (Terminal or Off Edge), each against the upper
quartile of its *peers*, at most the full part. Its peers are the cells of its label with a soma
when there are three or more (spacing and case ignored), else every cell of its volume with a
soma; *Compared with* says which. The formula is under the table, in *How the scores are worked out*. A label's median
cell may itself be half done, so the upper quartile earns the full part.

**Where the numbers come from, and their limits.** Positions in the table (the box, the edge
gaps, Soma X, Y and Z) are Viking's stored ones (as Settings → Volume alignment's Bounds; *Near a
cell* places the somata again, above), good to within the live registration's change; the
volume's extent is a box around all its annotations, so a cell near a corner the imaging did
not reach is not called cut off unless marked Off Edge. The soma's layer is measured in the
IPL boundary markers' own frame, and only in the volumes that have markers (Inferior, Nasal,
Temporal, RC1 and RC2; the others say *no markers*). The first query of a volume builds its
table from Viking: 30 s to 100 s for RC1 or Inferior from a Mac on 2026-12-17, as Viking was
busy. After that each query asks Viking whether anything changed (about a second) and, when it
did, asks again only for the cells that changed (about 14 s for RC1).

**Measure exactly** (since 2.184.0). The quick measures above say how much was drawn, not
whether it was finished. Under the count of what was found, **Measure exactly** loads the cells
found that are not measured yet (cells only), as the 3D render loads them (the volume's live
registration and section correction), and adds a group of columns, **Measured exactly**:

| Column | What it is |
|---|---|
| Exact score | the share of its tips marked Terminal or Off Edge (a tip is an annotation linked to only one other; the soma's are left out). A finished cell scores near 100 %. It sits beside the quick score, which stays for the cells not measured |
| Tips, Tips Terminal, Tips Off Edge, Open tips | how its processes end; an open tip is one nobody has ended |
| Cable length | its skeleton's length, every link center to center, µm |
| Skeleton problems, Loops, Jumps, Hairpins, Spikes | what the cell panel's Skeleton check would list to fix in Viking |
| Arbor IPL depth, Arbor spread | the median IPL depth of its annotations, the soma's left out, and their 25th to 75th percentile (volumes with IPL markers only) |
| Field area | its convex hull seen from above, µm² |
| Measured, Measured at | whether and when it was measured |

- Before it starts, the line beside the button says how many cells it would load and about how
  long it takes. It loads **at most 500 a run**, the first in the table's order, **two at a time**
  (James's choices of 2026-12-17, gentle on Viking): measured on Inferior, a cell took 0.3 s to
  1.9 s to load and up to 2 s to check, so 200 cells take about 2 to 7 minutes. Once the server
  has timed ten cells, the estimate is its own. **Stop** stops it between cells; what was
  measured is kept.
- A measurement is kept on the server for everyone (until it restarts) while the cell is unchanged: a cell edited in
  Viking since, or a change of the volume's registration or correction settings, shows blank
  again and is measured again by the next run. Run it again to measure the cells left over the
  500.
- The first run that measures something shows the Exact score, Open tips, Cable length,
  Skeleton problems, Arbor IPL depth and Field area columns; *Columns* has the rest. Any of them
  can be a condition, a sort or a percentile like the quick measures, and *Where and what* has
  **Measured** yes or no. A condition on a measured column finds only measured cells.
- Cells that could not be measured are named, with the reason, on the line beside the button.

### Mostly complete cells

Since 2.212.0, **Mostly complete cells** answers *which cells could I render whole?* It is the tick
beside *Cells only* and also the first quick search. It lists the cells likely to be whole, most likely
first, in every volume ticked, Viking's and webKnossos's alike. Each row gives the cell's volume and ID,
and **+** or **Add to 3D render** loads it. The same columns mean the same thing in every volume:

- **Likely complete** (0 to 100);
- **Ranked by**, which says how that volume's cells were ranked;
- **Soma** and its width;
- **Width** and **Depth**;
- for a webKnossos cell, **Cell volume** and **Cut off**.

Hover the tick for how each volume chosen ranks its cells. The tick can't be used with
**Near a cell**, which searches around one cell rather than a whole volume; a line under it says so.

- **A Viking volume** ranks by its cells' completeness score (*Score*: soma, one piece, and how many
  annotations, sections and end marks against its peers). A cell is listed when it has a soma, a score of
  at least 80, at most 2 linked pieces and at least 100 annotations. The last rule keeps out the
  placeholder cells of one annotation that score 80. The tip share that **Measure exactly** gives is shown
  but not required. RC1's annotators rarely mark tips Terminal, so on RC1 that share is low even for
  finished cells (c476 7 %, c514 20 %); on Inferior it follows the score (c1178 88 %, c16137 82 %).
  On 2026-12-21 the rule kept 220 of RC1's 18,101 rows and 371 of Inferior's 8,119.
- **A webKnossos volume** ranks by its **cell survey**. The survey reads the whole segmentation once, at
  the finest resolution whose whole box fits in 100 million voxels. For WkPrimateRetina that is
  64-64-8, 320 × 320 × 400 nm. webKnossos applies no agglomerate mapping that coarse, so the survey
  reads the raw supervoxels and asks webKnossos which agglomerate each belongs to (a few requests of a
  million each). It then measures each agglomerate of 50 µm³ or more:
  - its volume;
  - its widest point (a soma when 5 µm across or more);
  - how far its thick core (2 µm deep or more) spans: a span over 25 µm is a blood vessel, glia or cells
    merged, not one body;
  - how much of it touches the volume's edge or a hole with no data;
  - its box.

  Its **whole-cell score** gives five parts of 20 points:
  - soma: one soma and one body;
  - not cut;
  - volume, depth and width, each against the 90th percentile of the volume's segments with one soma.

  A segment is listed with one soma, one body and a score of at least 80.
  - The survey runs on the server as a job behind the build gate. On WkPrimateRetina it took 145 s and
    2.6 GB, priced at 2.8 GB.
  - Its table is kept on disk per dataset and mapping. A search reads that table and never the
    segmentation.
  - Under the results, each webKnossos volume has its line: when its survey was made and what it found,
    with **Make the cell survey** (or **Make it again** after the volume changes).
  - A volume with no survey yet lists only its traced cells, with no score.
  - On WkPrimateRetina the survey found 5,710,880 segments, listed 7,232 of 50 µm³ or more, 1,492 of them
    with one soma, and passed 348. The top dozen look like whole neurons by eye (a soma and its arbor).
  - c5163688, a blood vessel (16,545 µm³, its core spanning 84 µm), is left out. c1311001 reads as a soma
    alone in its agglomerate (636 µm³), so it scores 75 and is left out too.
  - A segmentation can split one cell or merge two, so render a cell and look before trusting it.

The survey is only made when a reader asks for it, and its job and table follow the volume's readers
like the rest of [A webKnossos volume](#a-webknossos-volume-in-advanced-find).

### Marking cells, and Confidence

Since 2.213.0 the lab can mark cells, and Advanced Find learns from the marks how likely a listed cell is
to be whole. **Likely complete** is a score: Viking's completeness score in a Viking volume, the cell
survey's whole-cell score in a webKnossos one. Neither is a probability, and the two cannot be compared.

- **Marking.** Each row has **✓** (Complete: a whole cell), **✗** (Incomplete) and **⊘** (Not one cell: a
  merge of cells, or a fragment of one). Press the pressed one again to clear the mark; its tip says who made it and when. In the 3D render, right-click a cell and use
  **Mark ▸**.
  - A mark is kept on the server for the volume and the cell's ID (an ID is numbered per volume).
  - Everyone who may read the volume sees the same marks and may mark: the calibration needs the lab's
    marks together. A webKnossos volume's marks are its readers' alone.
  - Every change is logged with who made it and when.
  - **Not one cell** counts as not complete for Confidence (the incomplete counts include it), and is
    kept as its own mark so a webKnossos cell survey can later learn its merges and fragments.
- **Confidence** is the probability that the cell is complete, with its 90 % interval: `62 (48–75)`.
  - It is learned from the volume's own marks once it has **10 marked Complete and 10 marked
    Incomplete**. Until then it is learned from every volume of the same kind together (all Viking
    volumes, or all webKnossos volumes; never the two together, as their scores differ).
  - With fewer than 10 of each even there, the cell reads **Uncalibrated**, not a number. Ten of each is
    about the fewest a fit on five measures can stand on, and lets every check below be measured on both
    kinds of mark.
  - **Calibrated on** says which marks it was learned from, with how many of each.
  - It reads the score and the row's few other measures: for a Viking cell its soma, pieces, annotations
    and Off Edge marks; for a webKnossos cell its soma, how much is cut off and its thick span.
  - Two fits are tried, a penalized logistic regression on those measures and a rising step of the score
    alone (isotonic). The one that guesses held-out marks better is used.
- **What it is worth** is the line under the results for each volume:
  - its **held-out Brier score** (the mean squared error of the probabilities on marks the fit did not
    see; 0 is perfect) against always guessing the share marked complete;
  - its **reliability**: for groups of held-out cells, the probability it gave against the share marked
    complete, with n.

  A fit no better than the guess says so: mark more cells.
- A mark refits at once. The rows keep their order until you sort or search again. **Confidence** sorts
  by its header, and filters under **Conditions** like any measure; **Mark** is a choice (Complete,
  Incomplete, Not one cell).

### A webKnossos volume in Advanced Find

Since 2.206.0 a webKnossos volume can be ticked beside Viking's, by the people allowed to read it (the
volume's readers; to anyone else Advanced Find shows no sign of it). A segmentation has no list of its cells:
webKnossos names none, and the dataset read here holds 16,138,739 agglomerates under *agglomerate_view_70*,
nearly all of them fragments. Asking webKnossos where each lies takes about 7 ms a segment (its volume
about 0.5 s), so listing them all would take more than a day. A webKnossos volume's search therefore lists:

- **the cells traced on this server**: every cell someone has loaded, whose section outlines the
  server keeps. These have every measure the outlines give: annotations (the outlines, all
  *polygons*), sections, pieces (the outlines joined by their links), the widest outline as a disc
  and the soma (5 µm across or more) and its position, the box, edge, region, width, depth, and
  **Cell volume** (µm³, the outlines' area times the depth each stands for). **Traced** says which
  they are.
- **the IDs typed under *IDs***, at most 200 not traced here in one search: webKnossos is asked for
  each one's bounding box (a few seconds), so its box, sections, edge and region are filled and the
  rest left blank until it is loaded. An ID that is not in the segmentation is named in the line
  above the table. A box is kept on the server, so the same ID again asks nothing.

What a segmentation cannot answer is **greyed out** while only webKnossos volumes are ticked, its reason
as the tip: Label, Notes and Verified (webKnossos names no cells), Annotator and the dates (no edit
history), the score, end marks and the label's averages (no Terminal or Off Edge marks, no labels), the
soma's layer (no IPL boundary markers), synapses and partners (the dataset has no connectome), and
**Measure exactly** (it reads the tips and marks people drew in Viking). **Near a cell** works differently
(below). With a Viking volume ticked too, these stay open, and the note under the volumes says which
of them leave the webKnossos rows out; the line above the table says it again after the search, and the
.xlsx's About sheet keeps it. **+**, **Add to 3D render** and the files work as for a Viking cell, the
volume beside every ID. **Send to Mosaic** places the webKnossos cells loaded in the 3D render: add them
first.

#### Near a cell in a webKnossos volume

Since 2.207.0 **Near a cell** offers a webKnossos volume too. A segmentation lists no cells, so
no soma can be placed against the reference cell's. Instead the server reads **the segmentation around the
reference cell** and lists **the segments that come within reach of it, in 3-D**. Any agglomerate ID
works as the reference, traced here or not.

- **Comes within … µm** is the distance, at most 5 µm (2 µm when left blank). It is always on, and always
  in 3-D: across the retina would read every section above and below the cell. *Soma within* and *inside
  its field* are greyed out, with their reason as the tip.
- The segmentation is read in blocks of 32³ voxels at 80 × 80 × 100 nm (mag 16-16-2 of WkPrimateRetina,
  the coarsest at which the agglomerate mapping applies). Every block within reach of one the cell touches
  is read, and each segment's nearest voxel is found by a distance transform.
- **Closest approach** is from voxel center to voxel center, less one voxel: 0 where they touch.
  **Volume within reach** (µm³) is how much of the segment lies within the distance.
- A segmentation is mostly fragments: about 8,000 segments lie within 2 µm of a small cell. **At least …
  µm³ of it within reach** (0.5 when left blank) leaves the fragments out, and the line above the table
  says how many. At most 500 are listed, those with most within reach.
- It takes about 15 s for a small cell within 2 µm (c1311001, 377 blocks), a minute or two within 5 µm,
  and about five minutes for a large cell (c5163688, 5,643 blocks within 2 µm). The answer is kept, so the
  same cell and distance again reads nothing.
- The search holds up to about 3 GB of the server's memory while it reads (1.1 GB for a small cell, 2.2 GB
  for c5163688). It waits for that memory as the 3D render's builds do, so it does not run on top of
  them; while it waits, the line above the table says *Waiting for server memory*.
- A row's box, sections, edge and region are blank unless the cell is traced here or its ID was typed
  in a search before: webKnossos is not asked, because a segment touching a cell is often a whole large
  agglomerate, whose box it is slow to give (281 around c1311001 took over two minutes). **Load nearest**
  and **+** load them.

## Settings

The last tab, set apart at the far end of the tab row. When the window is too narrow for
every tab (since 2.85.0), the row stays one line and the tabs that do not fit go into a
**»** menu at its end: Settings first, then the work tabs from the last one back. The tab
being shown, and 3D render, are never in it.

After Settings, **Tutorials / Guide ↗** (since 2.200.0) opens the [tutorials](tutorials/index.md)
in a new tab: Basics, Intermediate and Advanced, published with the public copy on GitHub
Pages. It is a link, not a tab: choosing it changes nothing on the page. Where the row has no
room it folds into the **»** menu right after Settings.

Since 2.86.0 the tab is in sections that fold to their title and a line saying what is in
them: **This server** at the top right (first, where the tab is narrow), **Your settings**
and **This browser** beside it, **Volumes**, **Render speeds** (since 2.97.0), the **Correction log** under them (**Volume Query**, there from 2.183.0, is the [Advanced Find](#advanced-find) tab since 2.190.0), and for a
site admin **Volume alignment** (since 2.113.0) and **Activity** (since 2.94.0). For an admin (since 2.99.1) the page is two columns
that stack on their own: This server with Activity under it on the right, at the same width,
and every other section on the left, as wide as that leaves; Activity's tables, lines and
buttons are smaller there and wrap to fit (in a window of its own, ⧉, it has the room). Each
opens or folds with a click on its title, and stays as you leave it. Below Spacious (*The
page's frame*) only This server, Your settings and Activity start open.

**Laid out as you like** (since 2.147.0). Each section's bar starts with a grip, **⠿**: drag
it to put the section anywhere in either column, or under both at the full width (a line
shows where it will go, and the full-width place shows while you drag). With the grip
focused, ↑ and ↓ move the section a place, ← and → to the column beside (→ from the right
column goes under both, ← back), Home and End to the top or bottom. The thin bar along a
section's foot sets how tall it is: drag it, or focus it and press ↑ or ↓ (20 px, 100 with
Shift); what does not fit scrolls inside, and a double-click puts it back to as tall as it
is. The bar between the columns sets their widths: drag it, or ← and → with it focused; a
double-click puts it back. All of it is kept in this browser (`sbfsem:settings-layout`) and
comes back the next time you open the site. **Reset layout**, beside *Fold all* and *Open
all*, puts every section, height and width back as the site lays them out (for a site admin
as above; for anyone else the two columns are Your settings and This browser on the left,
This server on the right, and the rest under both). Where the tab is narrow it is one
column, the right column's sections first, and the bar between the columns is hidden.

**The tab asks the server again only for what is on screen** (since 2.99.1): This server
every 5 s and Activity every 2 s, each only while the Settings tab is the one shown, the
page is visible (not a background browser tab or a minimized window) and that section is
open or in a window of its own. Fold a section, choose another tab or leave the page, and
its timer stops; open it or come back and it is read at once, then asked again on its timer.
Choosing the tab reads each section once, folded ones too, for their one-line summaries.
(The page as a whole still asks the server's version every 20 s, on every tab, to offer a
reload after a deploy.)

Since 2.94.0 each section's bar ends with a tag saying whose it is; hover it for more:

What a section is, and what each saved item under *This browser* holds, is the hover of its underlined name (since 2.216.0).

| Section | Tag | Whose |
|---|---|---|
| This server | everyone | the server everyone shares; its tools are an admin's and act for everyone |
| Your settings | you | your account, and your choices kept in this browser |
| This browser | this browser | what this browser cached and saved of the site |
| Volumes | everyone | the same for everyone who may open a volume; which volumes are listed is your account's, and Flip Z may also be set for yourself in Display & context |
| Volume alignment | everyone · admin | where each volume is drawn for everyone (since 2.113.0); only a site admin sees it, and its view's cells are kept in this browser |
| Render speeds | everyone | Fast, Recommended and Best for each kind of cell (since 2.97.0); a site admin may change them |
| Correction log | everyone's cells | every cell loaded on the server, by anyone, in the volumes you may open; its ratio is yours |
| Activity | everyone · admin | everyone's requests and builds; only a site admin sees it |

- **Your settings**
  - *Account*: who is signed in, with **Sign out** (in the title bar until 2.86.0), or that
    sign-in is off on this server.
  - *Rendering*: **Restore sessions with default renders (faster)**: when you come back to
    the site and press Restore, each cell is built with the default render settings, quick
    to build, instead of the settings it had when the session was saved. A cell with a
    render of its own (kept for it with *Remember* in its render options, or attached to it
    on the server) still starts with that, unless **Also for cells with a render of their
    own** is ticked too. Only the render settings change: the cells, their colors, opacity
    and visibility, and the view come back as saved, and the session is saved with the
    defaults from then on (to keep a cell's own settings for every load, *Remember* them).
    The defaults are your startup default (*Set as startup default*), else the app's,
    seeded for what each cell's annotations can render. Never changed by it: a workspace
    opened with *Files → Open…*, a Render compare file opened with *Open…*, and the reload
    after a new version is deployed or after a reset here: those come back exactly as
    saved. The status line says how many cells were restored with default renders.
    **When settings cannot build a cell**: *Build it with settings that work* (the default)
    or *Leave it unbuilt and mark its settings* (*When a render fails*; *expert render
    mode* until 2.86.0). **IPL depth measured**: along the layers' normals (the default) or
    straight along Z (MATLAB's column), for the Stratification tab and its files, Color by
    IPL depth, Clip IPL and a clipped export (*Stratification*); switching it measures
    again at once. Each is kept in this browser.
  - *Layout*: the size tier, Auto (the default) or chosen, and what the page measured,
    such as *1190 × 620 CSS px at 1.68× · Compact (auto)*.
- **This browser**
  - *This page* says whether the page you have is the build the server serves. When it is
    not ("This page was loaded as 2.7.1-…, and the server now serves 2.7.2-…"), reload;
    this is the first thing to look at when a fix seems not to have arrived. *Copy details*
    puts both builds, the browser, the window size and its tier on the clipboard for a bug
    report. *Clear cached files and reload* has the browser drop what it cached of the site
    (the page, its scripts and styles) and reloads. Your sessions, saved settings and
    sign-in stay, and the page comes back to this tab saying it was done.
  - *Saved in this browser* lists what the site keeps in your browser, by what it is for
    (saved sessions, render defaults and preferences, layout, saved colors, the
    Connectivity query, the dropdown style, the Viking programs seen), with its size. Tick
    what to reset and press *Reset the ticked items and reload*: it is removed from every
    tab of the site. Resetting saved sessions means the next load starts with no cells.
    This is the cure for a setting saved in the browser that keeps coming back wrong.
- **Volumes** (since 2.45.0) has a row for each volume you may open: what Viking calls it,
  who owns it (*Organization*, since 2.51.0 as Viking's Identity Server names it: the
  organizational unit of its volume tree that holds the volume, such as *Jones Lab* for RC1;
  hover says where the name came from, and what this server's own volume table says where
  the two differ; where Viking has not named it here, the volume table's) and the animal, the pixel size and section thickness in nm (Viking's *Scale*, as a
  load reads it; hover says when the stored one stands in), the section count where it is
  known, whether its current section transforms are read here and on by default, the
  section correction a load gets, its damaged sections (how many and the first runs; hover
  for all of them and the correction set they come from), its IPL thickness (*Measure*
  asks the server, about a second; a volume this page measured already shows it at once;
  *No markers* where the volume has no INL or GCL boundary markers), and whether it has
  traced cones or MATLAB's Custom transform. The scale and damaged sections are asked of
  Viking each time the tab is shown; *Check again* asks once more.

  Since 2.50.0 everyone sees a **Note** column too, and four of the columns are defaults a
  person may change for everyone. To change them you need *Review* on the volume in Viking,
  or to be a site admin. Then *Change defaults* turns those cells into controls:
  *Transforms* (whether a load draws cells through the volume's current section
  transforms; only where they are read here), *Correction* (Residual field or None),
  *Flip Z* and *Note*. A change is kept on the server at once, for everyone. A changed
  value is shown in the accent color, and its hover says who set it, when, and what is
  built in. ↺ beside it puts the built-in value back. Flip Z changes only for browsers
  that have not set it by hand on the volume. *Changes to the volumes' defaults* under the
  card lists every change, newest first, with who made it. The Volume menu's hover shows
  a volume's note. *Every parameter: JSON · CSV* opens the list of every parameter of a
  volume: what it means, its unit, where it comes from, and whether it can be changed here.
  That list is open without a sign-in, for Viking's developers to read.
  The *Placement* column shows where each volume is drawn for everyone; it is set in
  Volume alignment, by a site admin, and is read-only here (since 2.113.0).
  The **Retina** column (since 2.117.0) says where the volume sits in the retina:
  eccentricity in mm, quadrant, eye, and where those numbers come from (a paper, a
  notebook, a person). A Reviewer on the volume, or a site admin, sets it under
  *Change defaults* and keeps it for everyone with *Save*; ↺ empties it. No volume has
  one built in: the lab gives the numbers. Where the papers give a figure (Inferior
  Monkey about 1 to 1.5 mm inferior, Temporal Monkey about 2 mm temporal), an empty
  cell's hover shows it as a hint, not a value. Once set, every export of the volume's
  cells names it: the SWC header's `# RETINA` line, the cell JSON's `retina`, the notes
  of every mesh and wireframe file, and the About sheet of every analysis workbook.
  The *Flatten* column (since 2.124.0) is read-only too, set in Volume alignment by a site
  admin: *Tilt* with its angle, *Warp*, or — (warp, off until turned on); *· grid 8 × 8* after it where a grid is set for that way (since 2.133.0).
- **Volume alignment** (since 2.113.0; a site admin's) places each volume for everyone,
  Viking's and webKnossos's alike: what is saved here is where every person starts. On the
  left, a volume's nine degrees of freedom: *Move* (µm), *Turn* (°, about X, then Y, then
  Z, fixed axes) and *Scale* along X, Y and Z, about an *Anchor* in the volume's own µm;
  *Quarter turn* buttons turn it 90° about X, Y or Z; *Invert Z* mirrors it along its own Z
  (the sign of Scale Z); *Anchor at its cells' middle* turns and scales it about the middle
  of its cells on the view, without moving it. A change is a draft, drawn on the view at
  once. The two buttons under the boxes name the volume they act on (since 2.147.0):
  **Save for Volume RC1** (in the volume's color) keeps its changes, placement, Flatten IPL
  and grid, on the server, and everyone who opens the volume starts with them; **Discard
  changes** throws its changes away, back to what everyone sees. Each acts on the edited
  volume only: another volume's changes are kept until you save or discard them, and the
  line *Also not saved:* under the buttons names each such volume, a click editing it.
  *Its own frame* empties the boxes. The note box says why, and goes into the history under Volumes with your name. The
  table under them lists every volume, what everyone sees, what only you see and any draft not saved.
  **Save for me only** (since 2.188.0), beside Save, tries a placement out before anyone else
  gets it: the volume's draft, placement, Flatten IPL and grid, is kept on the server under
  your sign-in, and from then on your own 3D render, on every device you sign in on, draws the
  volume with it, exactly as a saved one is drawn: its Flatten IPL, its grid and your exports
  included. Everyone else keeps what they see now. While you keep one, the volume's button is
  marked *you*, the line above the boxes says **Only you see this**, the table's *Only you*
  column shows it, and the 3D render shows a violet chip, *Only you see RC1's placement*, while
  a cell of the volume is in view. Save then reads **Publish RC1 for everyone**: it makes yours
  everyone's, listed in the history under Volumes with your name and note as any save is, and
  drops yours; Save for Volume … with a new draft does the same. **Back to everyone's** drops
  yours, and you see what everyone sees again. A private save is not listed in the history:
  only what everyone sees is. Only a site admin may keep one, and the server draws it for that
  admin alone; an admin who stops being one sees everyone's again.
  On the right, a bare-bones view: add cells by volume and Structure ID (*Add*, up to 24
  cells, any volumes), each volume in one color, surfaces only, built at the Fast render
  speed. A cell is read as a copy of its own, so the 3D render's cells are left as they are.
  The list of cells is kept in this browser. Display only, like every placement: no surface
  is built again, and every measurement stays in the volume's own µm.
  **Flatten IPL** (since 2.124.0), under the boxes: *Off*, *Tilt* (with the angle it turns
  the volume) or *Warp*, greyed with the reason in a volume with no boundary markers. It is
  part of the volume's draft and saved with it: where it is Tilt or Warp, every person's
  Flatten IPL starts on for that volume and lays it flat that way. Two switches over the
  view: *IPL sheets* draws each volume's INL and GCL in its color, and *Flatten (preview)*
  draws each volume laid flat as its Flatten (the draft included) says, before it is saved.
  **Grid** (since 2.133.0), under Flatten IPL: where the markers lay a volume's IPL flat
  but not quite (sparse markers, a fold, a stretch they miss), a grid finishes the job. Choose a
  size (4 × 4 to 20 × 20; *None* takes it away) and a lattice of points is spread over the
  volume's markers, on both flat sheets. Turn on *Flatten (preview)* and *Grid handles*: the
  INL's points are orange, the GCL's blue, and the view frames them. Click a point to choose it
  (it turns white), and drag it up or down: it moves along the volume's own Z, and the volume's
  cells and sheets move with it at once. Or type the chosen point's *INL µm* and *GCL µm*. A
  cell between the sheets stretches with them; one beyond a sheet moves with that sheet. A grid
  that would bring the sheets within a tenth of their flat distance is refused, naming the
  point. A volume has one grid for Tilt and one for Warp, each drawn only while the volume is
  laid flat that way. The grid is part of the draft, and *Save for Volume …* keeps it: every
  person's flattened view of the volume, its exports and sheets included, is drawn with it.
  The drawing only: IPL depth and every statistic still come from the markers.

  **Each volume in its own color** (since 2.147.0). The volumes are a row of buttons, each in
  its color, the same color everywhere in the section: the button, the line down the boxes'
  side, *Editing …* over them (with *draft* while a change is not saved), the table, the
  cells' chips and the view. Choose another volume and the boxes flash in its color, so
  which numbers are whose is never in doubt. A click on a cell or a sheet in the view (not
  a drag) chooses its volume too. *Axes* draws the shared frame's X, Y and Z at its origin
  and each volume's own from its cells' middle, in its color, lettered: they turn, scale and
  mirror with the volume's placement, its draft included; the volume being edited is drawn
  solid, the others paler. *View cube*: the cube in the view's corner shows the edited
  volume's own axes, outlined in its color and named under it; a double-click on a face
  looks down that axis of the volume, and a drag on it turns the view. Under *Invert Z*, or
  a turn that turns the volume over, its top reads −Z.
  **Default cells** (since 2.147.0): each of Viking's volumes has its three most complete
  cells, those with the most annotations, named with their label and count in their chips'
  tips (webKnossos's volumes have none). The first time the section is opened in a browser,
  all of them are added, three for each volume, 24 in all. Choose a volume in the add row and its IDs box is filled
  with those of its three not in view yet, so *Add* is one click; choosing a volume with
  none of its cells in the view adds its three, and *Default cells* beside *Add* adds every
  one not there yet, up to the view's 24.

  **Full screen** (since 2.155.0). *⛶ Full screen* in the section's bar puts Volume
  alignment over the whole page, and over the whole screen where the browser allows (a
  browser that refuses, or the app's own pane, keeps its window): the boxes, the volumes
  table, the cells, the view's switches and the volumes in view in a column down the left,
  and the view as large as the rest, its cubes in one column beside it (on a 1440 × 900
  screen, about 970 × 820 px, from 650 × 440). Esc, *✕ Exit full screen*, folding the
  section or leaving the tab brings everything back where it was. A window narrower than
  760 px puts the view on top and the rest under it.

  **Many volumes at once** (since 2.147.0). Under the view, a row for each volume in it: its
  name (click to edit it), *Show*, *Opacity*, *Only* (that volume alone; *Show all* over the
  view brings the rest back), *Frame* (the view turned about its cells), how many of its
  cells are drawn, and what its box was made from. Over the view:
  - *Orthographic* draws without perspective, so sizes and depths compare across the view.
  - *Bounds* draws each volume's extent as a wire box in its color, made from every
    annotation in it and placed with the volume. A volume with no IPL or OPL boundary
    markers (Cped, RPC1, RPC2) has its box drawn in place of the sheets under *IPL sheets*.
  - *View cube*: *Each volume* (the default) is a smaller cube for every volume shown, in its
    color and named under it, the edited one ringed. Since 2.155.0 they stand in a column (two
    for six or more volumes) beside the drawing, never over it, as large as the column holds;
    *Edited volume* is one cube, full size, in the drawing's corner, for the volume in the boxes. Every cube
    works as the one cube does: double-click a face, edge or corner to
    look down that direction of its volume, drag to turn the view, use its arrows and its
    house; click a cube's name to edit its volume.
  - *Fade others* draws every volume but the edited one faint.
  - *Side by side* lays the volumes in a row along X, in list order, so they can be compared
    without overlapping; for the view only, nothing saved moves.

  These switches, and each volume's *Show* and *Opacity*, are kept in the browser.
- **Activity** (since 2.94.0; a site admin's, the names in `SBFSEM_ADMIN_USERS`) shows who
  is asking the server what, as it happens, asked every 2 s while it is open (*Pause* stops
  that, *Refresh* asks once). *People* has a line per person seen since the server started,
  the latest first: when last seen, their requests in the last five minutes (polls not
  counted), how many wait for an answer now, the builds they asked for that are running or
  waiting, the cells they asked about, and their last request; hover for their totals and
  how many were refused (4xx) or failed (5xx), and click a name to list only theirs.
  *Builds* lists every render, error map, difference, move grid and report running or
  waiting, oldest first, then the last 100 that ended: who asked (a build two people asked
  for is one build, naming both), what it is, its stage, what it waits for or how it ended,
  how long it ran or waited and its estimated peak memory. *Requests* lists those waiting
  for their answer, then the latest 300, newest first, with the time, who, the status, how
  long the server took to start answering, and the method, path and query. *Requests of*
  picks one person; *Show polls* adds what pages ask again on a timer (a build's progress,
  the build stamp, this tab's own, and each shown tab's minute check of its cells against
  Viking, `POST /api/neurons/freshness?timer=1`, since 2.158.0). A query value whose name says it is a secret shows as
  `(hidden)`. The server's own machine (the deploy scripts) is *this machine*.

  **Who is *not signed in*** (since 2.101.2). The build stamp (asked every 20 s by every
  open page), the health check and the sign-in pages need no sign-in, so the server never
  checked who asked them, and they counted as *not signed in*, which made that line look
  busy. Now the server reads whose sign-in the browser carries, without checking or
  renewing it, so a signed-in page's build stamp is that person's. *Not signed in* is left
  with real visitors and with pages whose sign-in has run out. For them the server also
  keeps the address each request came from and what its browser says it is (its
  `User-Agent`); a signed-in person's address is not kept. Their lines in *Requests* show
  the address in place of a name (hover for the browser), and **Not signed in, by
  address**, under *People*, has a line per address, the latest seen first (the last 50 of
  the 200 kept): when last seen; how many requests, how many the sign-in **turned away**
  (sent to the sign-in page, or answered 401) and how many were refused (a wrong password
  is a 401); what it asked, the latest first; and its browser in a few words (*Chrome 126 ·
  Windows*, *Bing's crawler*, *curl 8.4.0*, *zgrab (a scanner)*). Click an address for
  its requests. A request the sign-in turns away is now listed too, with the path it was
  after (`GET /.env`, `GET /.git/HEAD`): before, only the sign-in page it was sent to
  showed. A `User-Agent` is the sender's own word, so a bot can claim to be a browser: an
  address that asks only for `/.env` and `/.git/HEAD` from *Chrome 71 · Linux* is a scanner
  trying the paths that leak a server's passwords elsewhere. Here everything but the
  sign-in page, the build stamp and the health check needs a sign-in, so such an address
  was shown the sign-in page and nothing else.

  Since 2.96.0 it is **kept across restarts and deploys**: the server writes every answered
  request and every ended build to a file per day and keeps 90 days of them
  (`SBFSEM_ACTIVITY_DAYS`), and a restart reads back the people, the last 3,000 requests
  and the last 100 builds, so the lists carry on where they were. The live line says how
  long it is kept and since when. *Showing* picks a past day (in your time zone; the
  newest first, back to the first day kept): the same three lists for that day, read once
  from the server's files, with *Last seen* as the first and last time each person was
  seen that day, the builds that ended that day, and the day's last 2,000 requests. *Last
  5 min* and *Waiting* are live only, so a past day shows —. *Save day .jsonl* downloads
  the day shown (today while Live) whole, polls included, a JSON line per request and per
  build. Since 2.97.1 an admin's own polls (this tab's *This server* and *Activity*, every
  2 s while open) are live only: *Show polls* lists them while Live, the person's poll
  count includes them, but they are not written to the files, so a past day and its
  download leave them out. They were 39% of the lines on the files' first day.
- **Correction log** (since 2.86.0) has a line for each copy of a cell loaded on the
  server that you may see, oldest first: the time this server corrected it (local; hover
  for UTC; a copy corrected before 2.86.0 shows —), its volume and cell, the correction and
  copy, and what was found (hover for the whole note). The lines and the tables under them
  scroll in a box you can make taller by its corner. **Save .txt** saves the log as a text
  file (a line per cell with its time in UTC, then every pull and outline); **Save .csv** a
  row per cell. **⧉** moves the log into a window of its own, as it does every section
  (*Panels in windows of their own*, above). It lists the annotations Viking's section correction (Curve fit, or
  Field + fit) moved toward a much wider annotation linked to them, in every cell loaded on
  the server that you may see. Viking's service stopped running the curve fit on
  2026-10-27, and since 2.42.0 every cell is corrected by the residual field alone, so the
  log says that and lists no cell loaded now: only a cell read from a file saved under the
  fit before then is checked. A ticked *Viking's section correction* in a cell's
  Registration section is that residual field, not the fit (its chip says so since 2.94.0). Viking's curve fit (service 1.2.0) takes a soma's or a large
  outline's center as a point of the process, so a thin process leaving a soma is pulled
  about halfway to the soma's center: Inferior Monkey c1178's 1328721 (radius 0.74 µm)
  moved 10.6 µm toward the soma disc 1557441, 0.5 of the way. Each row gives the
  volume, cell, mode and service version, the annotation's Location ID and section, its
  radius and how far it moved, the wider annotation and its radius, how many times wider,
  how far along the line between them it moved (*Of the way*), and the annotations on its
  chain that moved with it. The fit puts the annotation on the line between its two
  neighbors, as far along it as its section is between theirs, so *Of the way* is near 0.5
  when they are a section either side and near a third, two thirds or three quarters when
  they are not (RC1 c410's 1567770 went 0.31 of the way to a soma two sections away). A
  Location ID selects that annotation in the 3D view (a cell this tab has not loaded goes
  to the Structure ID box instead, with its volume), and ↗ shows it in Viking. *Wider by at least* (default 4×, kept in this browser)
  sets which pulls are listed: a pull is listed only when the annotation it moved toward is
  at least that many times as wide as the one it moved. It does not change Viking's
  correction, which takes no such setting, and since 2.94.0 it is greyed out while no cell
  corrected with the curve fit is loaded. A pull is listed when the move points at the wider annotation, is longer
  than the annotation's diameter (and than 1 µm), and does not carry it past the wider one
  (since 2.22.1: of five such rows on production at 4×, four were tips beside a thin
  neighbor under 0.7 µm away and one a point drawn inside an outline, none this bug).
  Cells under the residual field alone are listed as not checked. The server's log names the pulls at 4× as each cell is loaded.

  A second table (since 2.36.0), **Traced outlines moved off the outlines linked to them**,
  lists for each cell the outlines the correction moved 0.25 µm or more although, where
  Viking draws them, at least 80 % of each (of the smaller of two) overlaps the outlines
  linked to it, by a move that took it at least 0.2 of the way off them. *Overlap* is the
  shared area where Viking draws it → moved by the correction; *Off* is the overlap lost
  as a share of what the same move takes from a circle of its area lying on a copy of
  itself (1: straight off); *Toward* and *Step* name the linked outline the move points at
  most and how far apart their centroids are; *Why* is **shape** (that outline's centroid
  steps away because its shape changes, a lobe or a branch taken in), **slide** (that
  outline is this one displaced) or **other** (no linked outline lies that way: the fit
  carried it along with the process, often after a pull toward a soma). A cell's first 10
  rows are shown, *Show all* the rest. A move that brings an outline onto its neighbors (a
  misregistered section the fit lined up) is never listed.
  A cell's own pulls are also listed in its panel's
  [Position shift](#position-shift-where-each-annotation-was-and-where-it-is-drawn) section,
  at this ratio.
- **This server** (at the top right) is asked again every 5 s while the tab is shown and
  this section open, and not while it is folded, another tab is chosen or the browser tab
  is hidden; its first line says when it last answered and how long it took. To an admin (the server lists them in
  `SBFSEM_ADMIN_USERS`; on a local checkout everyone is one) it shows the version, when it
  started and how long it has been up, its memory (with a line of the last 5 minutes), the
  machine (cores, load, free memory), the cells and surfaces it holds, its disk cache, its
  build processes and the build queue, and under *Builds by name* each build running or
  waiting (the cell, volume and technique, its stage and how long). Its buttons act for
  everyone using the server:
  *Clear surfaces in memory* (each is read again from the disk cache, or built, on its next
  request), *Clear surfaces in memory and on disk* (every cell is built from scratch),
  *Replace build processes* (builds running now finish first) and *Restart the server*
  (down for about 10 s; every open page is asked to reload and gets its session back;
  builds running are lost). Each asks first. Restart is offered only where systemd runs
  the server, since nothing else would start it again. Anyone else sees the version, the
  instance and when it started, and why the server's tools are not offered.

## Export

From the Analyses tab: `.swc` (morphology), `.json` (schema v2, round-trips),
`.dae` (COLLADA), `.stl`, `.obj`, `.ply` and `.glb`. The right-click menu on a
cell (in the render or its Loaded row) offers the same formats under *Export*,
and *SWC of every loaded … cell (.zip)*. Mesh formats use the cell's own render
settings -- its method and pathway, the Pixel size of a Closed curve or Hybrid
cell, and its Clip IPL when it has one -- so the file is the surface on screen.

An export is fetched before it is saved: the status line shows *Exporting …* and
then *Exported c1178.obj (3.2 MB)*. When the server cannot make the file (a
Closed curve at a Pixel size that needs more voxels than the server allows, a
surface left empty by the clip, a gateway timeout on a very large cell) nothing
is saved and the status line says why, in red, with the server's own words and,
for the voxel limit, the finest Pixel size that fits. The bulk archive draws
every cell the same way, so cells whose Registration or section-correction
choices differ are exported as separate archives (`RC1-swc-1.zip`,
`RC1-swc-2.zip`), as are more than 200 cells.

### NEURON

The Export card's **NEURON: .hoc** (2.136.0) writes the cell for the NEURON
simulator: a section per segment between branch points (the Branches card's),
`axon[i]` past where that card says the axon starts and `dend[i]` for the rest,
each annotation a 3-D point with its diameter in µm, and the soma a cylinder as
long as it is wide. Pieces the soma cannot reach are left out and named in the
file's header with the cable they hold. **synapses by section .csv** gives each
synapse's section and its position along it (0 to 1) for a point process, with
its partners. Load it in NEURON with `load_file("c476-RC1.hoc")`.

- **A synapse on a piece the soma cannot reach has no section:** its `Section`,
  `X` and both path columns are blank. On RC1 c476 that is 137 of 576 synapses,
  on the 187 µm of cable not linked to the soma; c514, fully linked, places all
  1,235. Link the pieces in Viking (the Skeleton check lists them) to place them.
- **Two path distances.** `PathDistance_um` is the Synapse distance card's, from
  the soma's center annotation along the links, through the soma's own stack of
  annotations. `NeuronPath_um` (2.140.0) is what NEURON's `distance()` gives from
  `soma(0.5)` to `Section(X)`: every dendrite starts at the soma's middle, so the
  stretch inside the soma is left out. On c476 it is 8.7 to 15.6 µm shorter.
- **Each section is one compartment** (NEURON's default `nseg = 1`); set `nseg`
  by your own rule, such as the d_lambda rule, before you simulate. NEURON's
  `distance()` measures to the middle of the compartment that holds `X`, so it
  matches `NeuronPath_um` only once the compartments are short: with one per
  section, `X` 0.1 and 0.9 give the same distance.
- **Checked in NEURON 9.0.2** (2.140.0) on RC1 c476 and c514 and a test cell
  with an axon: each loads as one tree rooted at the soma, the soma's area is
  4πr², each section is as long as the Branches card's segment (to 0.4 nm), each
  synapse lies a median 0.42 µm from its `Section(X)`, `NeuronPath_um` equals
  `distance()` to 6 nm with 2,001 compartments a section, and a 40 ms run with a synapse on each input fires the soma.

### Data snapshot

The Export card's **Data snapshot** (2.136.0) freezes the data behind a figure
in one zip: for this cell, or for every loaded cell, its annotations, their
links, its synapses and their partners as Viking has them now, with the setting
each was read under (correction and registration), what the page drew it with,
the build, and a manifest of every file's size and SHA-256. Who drew each
annotation is left out, because the zip is made to be published. Deposit it (on
Zenodo, for example) and cite its DOI beside the volume's paper: the checksums
show the files are the ones the figure used.

### SWC

The `.swc` is the annotation skeleton: one row per cell-body annotation
(`n T x y z R P`), breadth-first from the soma so every parent precedes its
children, coordinates and radius in microns in the registered volume frame.
The **type column `T` is the SWC type, not the Viking TypeCode**: the app
writes `1` soma (annotations with a radius at least 80 % of the largest) and
`3` dendrite for everything else, and the file header lists the codes it
contains (`# TYPE_CODES 1 soma, 3 dendrite`). The MATLAB exporter also typed
branch points `5` and end points `6`, the original 1990s SWC convention;
today's SWC specification reads those as "custom" and "unspecified neurite",
so tools such as NeuroM or navis would treat them as something other than
dendrite. That typing is still available: the API and the Python library
default to it (`swc_branch_types=true`, `write_swc(..., branch_types=True)`),
and the header then reads `# TYPE_CODES 1 soma, 3 dendrite, 5 branch point,
6 end point`. Branch points and tips are recoverable from the parent column
either way.

Closed-curve annotations appear in the SWC at their centroid with the radius
Viking stores for them, which is not what was traced; a cell annotated mostly
as closed curves (a Müller cell, a cone pedicle) is better measured from its
mesh than from its SWC.

**Export options.** The default file is the record of what was traced: one row
per annotation, at Viking's positions, with Viking's stored radius. Four
options change that, none of them the default, each asked for by adding it to
the export link (or to the bulk export's), and each described in the file's
header so that a figure can say which file it used:

| Option | What the file holds instead |
|---|---|
| `swc_relax=f` | every node moved toward its neighbors to shorten the path, never outside `f` of its own annotation (see *Skeleton check* above) |
| `swc_lamellae=true` | each lamella (a traced profile at least twice as long as wide, or a stack of them on consecutive sections) as the chain along its long axis, in place of its annotations. The chain's ends are tips: a flat end past the last branch counts as cable. Each link that left the stack now leaves the chain node nearest the annotation at its other end. Header: `LAMELLAE`, `LAMELLA_RULE`, and one `LAMELLA` line per stack with its Location IDs, sections and rows. Not with `swc_relax`. |
| `swc_sampling=sphere` | only the rows Bradley & Withers's minimal sphere network keeps (2016, eq. 1): along each unbranched path, from a kept row the next is the farthest of the unbroken run of rows whose spheres of radius R touch it. Tips, branch points, roots and both ends of each dropped link are kept. |
| `swc_radius=modal` | a closed curve's modal radius in R: its thickness, measured from the deepest point of its traced outline, the same thing on a circle and a crescent. A circle keeps its stored radius, and each closed curve's stored radius follows in the header as `R_STORED row r`. |

On RPC1 c192 as of 2026-09-21 (2,849 annotations): the default file is 2,849
rows and 764.36 µm of links; with lamellae 3,456 rows and 918.94 µm; sphere
sampled 1,167 rows and 688.39 µm. A lamella file is longer than the rule's
net in the Skeleton check suggests: the check counts no link inside an outline,
while the file must join each chain to the processes that continue above and
below its stack (on c192, 135.52 µm of joins, 109.10 µm of it inside the
outlines). The header gives both figures.

Note the COLLADA scale change: `unit/@meter` is `1e-6` here, where the MATLAB
class wrote `0.1` and the free function wrote `1`. Assets exported from the
MATLAB tool will not line up with assets exported from this one.
