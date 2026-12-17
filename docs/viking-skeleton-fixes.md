# Fixing skeleton errors in Viking

The *Skeleton check* in a cell's panel lists what in the cell's annotations would
mislead a path length or a skeleton export: loops, unlinked pieces, Terminal marks
that hide a break, jumps, hairpins and spikes, which are **fixed in Viking**, and spokes, stubs and lamellae, which are
**for the export** and need nothing from an annotator. SBFSEM-tools cannot write to
Viking, so every fix is made by hand in Viking. This page gives, for each kind the
check lists, how to decide what is wrong and every click of the fix, then a worked
list for Inferior Monkey c1178.

Each fix takes five steps:

1. **Find it** in SBFSEM-tools: run the check, click the row.
2. **Go there** in Viking: the Location ID from the row.
3. **Decide** from the EM what is wrong. The check finds shapes in the annotation
   graph; only the images say which link or annotation is the mistake.
4. **Fix it** in Viking with the moves of section 2.
5. **Check it** in SBFSEM-tools: fetch the cell again and run the check again.

The Viking steps were read from Viking's own source (branch `Net4.8`, release
1.2.158 of 2026-12-07 and the test builds after it); where a menu item was renamed
since, both names are given. Press **F1** with the pointer over anything in Viking to
list every gesture it offers there: use it to check a step on your own version.

## 1. Find it in SBFSEM-tools

1. Load the cell (type its ID in *Load: ID, range or label* under the volume, then
   **Load**).
2. In the cell list, click the **▶** at the left of the cell's row to open its panel.
3. Click **Skeleton check**, then **Check the skeleton**. Nothing is changed, here
   or in Viking.
4. The list opens with the kinds to fix in Viking: *Loops*, *Unlinked pieces*,
   *Terminal marks*, *Jumps*, *Hairpins*, *Spikes*. Each header says how many there are and
   *fix in Viking*; *Spokes*, *Stubs* and *Lamellae* say *for the export*.
5. Click a row (or step with **◀ ▶**). The view flies there and lights up the
   annotations involved, with the links between them. The text under the row names
   the Location IDs and what was found; hover the row for the same text.
6. **Open in Viking** under the row opens the volume in Viking at that Location. An
   unlinked piece, or a Terminal end beside another piece, also draws the link that
   most likely joins it and offers **Open N in Viking** for its other end. If
   it does not land, copy the Location ID instead: point at the annotation in the
   3D view and press `i` (no click in the view first), or right-click it and, in
   the menu's *Copy* row, click *Location ID …*. *X Y Z* beside it copies the place
   as Viking's X, Y, Z and downsample (also `c`).
7. Under an unlinked piece's or a Terminal mark's row, a **side view** draws the
   place as Viking will show it section by section (since 2.179.0): the section
   number up the side, X or Y across, the row's piece in red, another unlinked piece
   in blue, the cell in gray, the annotations marked Terminal or Off Edge filled, and
   the link to make dashed green with a ring at each end. A piece that waits on
   another (*after …*) also draws the link to make first. The Location IDs to type
   in Viking are named beside their dots; hover any dot for its ID and section. It is
   the figure of the worked list below, drawn for every such row.

Press `2` in the 3D view to show only the skeleton and the annotations; it makes
breaks and odd links easy to see. `5` puts the surface back.

## 2. The Viking moves

### Before you start

- **Rights:** every move below needs *Annotate* on the volume. Only splitting or
  merging whole cells (not needed here) needs *Review*.
- **Every edit saves at once.** There is no Save button and no "discard changes".
  If a save fails, Viking says *Change not saved* and puts the annotation back.
- **Undo is partial.** `Ctrl+Z` undoes moves, reshapes and the Terminal and Off Edge
  marks (up to 50, this session only). It does **not** undo adding, deleting, linking
  or unlinking. Write down the IDs before you delete or unlink.
- **`Del` does not delete.** It hides the annotation under the pointer for a while
  (`Insert` brings it back). Delete is in the right-double-click menu.
- **Pen Mode off.** `Num *` or `Shift+8` toggles it, and it changes every drag below.
- **The pointer chooses.** Keys and menus act on the annotation under the pointer;
  right double-click opens the menu of whatever is nearest.

### Go to an annotation

1. Press **F12**. (Menu: *Annotation → Goto Location* in 1.2.158; *Annotation → Go to
   Location ID* from 1.2.160.)
2. Type the Location ID and press **Enter**.
3. Viking goes to its section and centers on it. *Location ID … was not found in
   volume …* means the ID is from another volume: IDs are numbered per volume.

`Ctrl+G` (*Commands → Go To Location*; *Go to X, Y, Z* from 1.2.160) takes a place
instead: paste what *X Y Z* copied in SBFSEM-tools.

### Step through sections, and read what is drawn

- **`=`** (the Plus key) steps up one section, **`-`** down one; with **Shift**, ten.
  Sections the volume does not have are skipped: in Inferior Monkey, `=` on section
  915 goes to 936.
- Annotations on the section above or below are drawn as **blue circles with an up or
  down arrow**. A **white line** is a link to an annotation on the next section that
  does not overlap; an **arrow inside a circle** is a link to one that overlaps.
- An annotation marked **Terminal** or **Off Edge** (or tagged Untraceable or
  Varicosity Cap) is **not drawn on its neighbors' sections**. To link to it, work
  from its own section.
- An open end (fewer than two links, no end mark) has its ID drawn in **orange**.

### The three zones of a circle

With Pen Mode off, where you press on a circle decides what a left-drag does. The
cursor changes to show which:

| Where you press | What the drag does |
|---|---|
| The middle (inside 44 % of the radius) | **Move** the annotation |
| The ring between 44 % and 88 % of the radius | **Link** to another annotation |
| The rim (the outer eighth) | **Resize** the circle |

### Link: join two annotations of the cell

The two must be on different sections, one of them on the section shown and the other
on the section directly above or below it.

1. Go to annotation A (F12). Step with `=` or `-` until A's section is shown and B is
   drawn as a blue circle on the next section.
2. Put the pointer in **A's link ring**; the cursor changes to the link cursor.
3. Press the left button and **drag onto B's blue circle**. The line turns **green**
   over a valid target, **red** with *Cannot link: …* over one that is not.
4. Release over B. The link is saved.

> **Release only over the cell's own annotation.** Released over another cell's
> annotation, Viking does not refuse: it makes a *structure link* between the two
> cells, as for a synapse. If that happens, delete it from the structure's
> *Properties → Links* page (Viking 1.2.159 and later) or ask a reviewer.

Viking refuses a link between two annotations on one section, one to itself, and one
that already exists (*Link refused*, *No link was made: …*).

**Across a gap of several sections:**

- If the process is visible on the sections in between, **Add** an annotation on
  each (below), then link the last one to the far end. This is almost always right.
- If the sections in between are damaged or blank: in the **Sections** tab on the
  left, right-click the section you are on → **Properties** → **General**, set
  *Reference Above* (or *Below*) to the far annotation's section and click **OK**. The
  far annotation is now drawn as adjacent: link to it, then set the reference back.
- In Inferior Monkey, sections 915 and 936 are already neighbors: the volume has no
  sections 916–935.
- Do not press `Shift+=` and then **Enter** to bridge a gap: that places one
  annotation ten sections away, linked straight across.

### Unlink: remove one link

1. Go to one end of the link, on its own section.
2. **Right double-click the link**: its white line, or, where the two circles overlap,
   the arrow inside the circle.
3. Choose **Delete Link**. There is no confirmation.
4. If the line is still drawn, the delete failed without a message: press **F5** to
   reload the section and try again.

**A link that skips a section may not be drawn**: Viking draws a link only when both
its ends are loaded, which means the section shown and the ones next to it. To remove
one (the loops at c1178's sections
1029–1031 and 1109–1111 are of this kind), either set the far section as this
section's *Reference Above* or *Below* first, as for a link across a gap, delete it,
and set the reference back; or, from 1.2.160, right double-click the annotation →
**Links**, which lists every link of the annotation, drawn or not, each with **Delete
Link**. Leave **Split structure** in the
link's menu alone: it makes two cells and needs *Review*.

### Move or resize

- **Circle:** left-drag from its **middle** and release on the profile. While dragging,
  the mouse wheel changes its size (`Shift`+wheel slowly). Left-drag the **rim** to
  resize. `Ctrl+Z` undoes either.
- **Outline (closed curve):** left-drag a **vertex** to move it; left-drag near the
  middle, or `Shift`+left-drag, to move the whole outline. `Ctrl`+click on the edge
  adds a vertex, `Ctrl`+click on a vertex removes it. **`Ctrl`+click inside, off the
  edge, cuts a hole**: `Ctrl`+click the hole to remove it.

### Delete an annotation

1. Right double-click the annotation.
2. Choose **Delete**, the last item. There is no confirmation, and no undo.
3. **Its links go with it, and its neighbors are not relinked.** If it was in the
   middle of a chain, **Link** the two neighbors.

Viking refuses to delete a cell's last annotation unless you are its last editor or a
reviewer, because that would delete the cell.

### Add: a new annotation linked to an existing one

To place one linked to a particular annotation A on the next section:

1. Go to the section where the new annotation goes, next to A's section. A is drawn
   there as a blue circle with an arrow.
2. Press the left button **on the arrow inside A's blue circle** (the cursor becomes a
   cross).
3. **Drag** to the profile, roll the **wheel** to size the circle, and **release** to
   place it. It is linked to A and saved.

To go on tracing from the annotation you just placed: step to the next section and
press **Enter** (or **F3**, or left-click on empty tissue). A new annotation linked to
the last one *you placed* starts at the pointer. Only placing sets "the last one":
F12 and `Ctrl+G` clear it, and `Backspace` goes back to it. Never use `C` or `Shift+C`
to repair a cell: they start a new cell.

### Terminal and Off Edge

- **Terminal**, where you see the process end: point at the annotation and press
  **`Shift+X`**, or right double-click → **Terminal** (checked when set; choose it
  again to clear it).
- **Off Edge**, where the process leaves the volume: right double-click → **Off
  Edge**. It has no key.
- **Untraceable**, where the tissue goes on but you lose the process: point at it and
  press `Shift+U`.
- `Ctrl+Z` undoes Terminal and Off Edge.

### An annotation that belongs to another cell

Viking cannot move an annotation to another cell. **Delete** it here and place it
again on the right cell (*Add*, from that cell's own annotation). *Merge Structures*
and *Split structure* are for whole cells and need *Review*: leave them to a reviewer.

### See all of a cell's annotations

Right double-click any of its annotations → **Properties** → the **Locations** tab
lists every annotation with its ID, X, Y and section; double-click a row to go there.
**Unmarked process terminals**, in the same menu, lists the open ends by section.
**Open in sbfsem-tools** opens the cell in SBFSEM-tools.

## 3. Decide, then fix: one recipe per kind

The recipes name the Viking moves of section 2 (**Link**, **Unlink**, **Move**,
**Delete**, **Add**, **Terminal**, **Off Edge**). Before any of them, go to the
Location from the row and step a few sections up and down to see the process in
the EM.

### Loops: annotations linked in a ring

A skeleton file is a tree, so a ring loses one of its links on export and the
process reads as two parallel branches. The row names the ring's annotations and
says *the export drops the link a–b*: that is the link a file leaves out, **not** a
suggestion of which link is wrong.

What to look for, and the fix:

| What you see in the EM | Fix |
|---|---|
| A link that skips a section, beside a chain through that section (a triangle: 1029–1030–1031 plus 1029–1031) | **Unlink** the skipping link. |
| Two neighboring processes, cross-linked (two columns joined at both ends) | Keep the links that follow each process; **Unlink** the one that crosses between them. |
| One profile annotated twice on a section (two overlapping circles, both linked) | **Delete** the extra annotation (its links go with it), then **Link** the one left to whatever lost a link. |
| A process that really splits and joins again | Leave it. Rare; the export keeps it as two branches. |

### Unlinked pieces: annotations joined to nothing that holds the soma

The row names the piece's annotations and where it most likely joins: the
annotation of the cell or of another piece that its own annotations come closest
to, rim to rim, and how far (in X–Y, and how many sections apart). The row's
Location is this piece's end of that link, and the link is drawn in the view;
**Open N in Viking** goes to its other end. (The row also keeps the nearest
annotation of the cell center to center, which is often not where the piece joins.)
A piece usually belongs to the cell and lost, or never had, the link where it
leaves the cell.

| What you see in the EM | Fix |
|---|---|
| The piece's end and the cell are the same process on neighboring sections | **Link** the end to the cell's annotation on the next section. If the end is marked Terminal, clear it (**Terminal**). |
| The same, with sections between them where the profile is visible but not annotated | **Add** an annotation on each section in between, then **Link** the chain end to end. |
| The profile cannot be followed across the sections in between (a fold, a missing section) | **Link** the two ends across the gap. |
| A single small annotation inside another annotation's profile on the same section (a stray click) | **Delete** it. |
| The piece is another cell's process | **Delete** it and place it again on the right cell (Viking cannot move an annotation to another cell), or tell whoever traces that cell. |

Pieces can chain: a piece may touch another piece, not the cell. The check then
says which to link first. *Link first* on a row means other pieces join the cell
through this one; *after 39658* means the piece at 39658 must be linked first.
Link in that order and check again. If the row ends *Viking links only across
sections*, the closest annotation is on the piece's own section: a stray click
inside that annotation's profile, or a branch to link on the next section.

### Terminal marks: an end mark where the process does not end

Viking does not draw an annotation marked **Terminal** or **Off Edge** on its
neighbors' sections. A wrong mark therefore hides a break: stepping past it, a
tracer sees nothing to link to. The check lists two kinds; the row says which.

| The row says | What you see in the EM | Fix |
|---|---|---|
| *linked to 2 annotations … the process runs through it* | The process goes on through the annotation | Clear the mark (**Terminal**, or **Off Edge**, again). |
| *an end with all its links on one side* | The process ends here, but two annotations of the next section are linked to it | Keep the mark; **Unlink** the link that does not follow the process (it is usually also in a loop). |
| *an end … and N lies … one or two sections away* | The end and N are one process | Clear the mark and **Link** the end to N (across a gap, as in section 2). |
| the same | The process really ends there, beside another of the cell's processes | Leave it. |

### Jumps: linked annotations far apart

A link whose two annotations stand far apart edge to edge, compared with this cell's
own links. Usually one annotation is in the wrong place or linked to the wrong
neighbor.

| What you see in the EM | Fix |
|---|---|
| One annotation is off its profile (a click on the wrong spot) | **Move** it onto the profile. |
| The link joins two different processes | **Unlink** it, then **Link** each end to the annotation of its own process on the next section. |
| The process really runs within one section from one spot to the other | **Add** annotations along it on that section and **Link** them in a chain. |

### Hairpins: the path doubles back

At least twice the cable for the progress made, along an unbranched stretch.

| What you see in the EM | Fix |
|---|---|
| Annotations linked out of order (A–C–B–D along the process) | **Unlink** the out-of-order links and **Link** the annotations in order. |
| Two processes side by side, linked as one | **Unlink** where the path jumps between them, and **Link** each to its own process. |
| The process really turns back | Leave it. |

### Spikes: one annotation off the line of its neighbors

| What you see in the EM | Fix |
|---|---|
| The annotation is off its profile | **Move** it onto the profile. If it is on the wrong process altogether, **Delete** it and **Add** one on the right profile, linked to both neighbors. |
| It sits on the profile, and the step is in the alignment: next to missing or badly registered sections (Inferior Monkey has no sections 916–935) | Nothing to fix in Viking. |
| It is where a branch leaves, and the branch is not linked | **Link** the branch. |

### Spokes, stubs and lamellae: nothing to do in Viking

These are not annotation errors; they come from reading a stack of profiles as a
center line, and the export accounts for them. Do not change annotations for them.

- **Spoke:** a thin process is linked to the *center* of the wide profile it leaves
  (often the soma), so its first link runs inside that profile.
- **Stub:** a tip branch no longer than the radius of the annotation it leaves: a
  bump on the surface rather than a branch.
- **Lamella:** a profile at least twice as long as it is wide, or a stack of them;
  the skeleton passes through its center.

## 4. Check it in SBFSEM-tools

Within a minute of a change in Viking, the status line says *c1178 was edited in
Viking (seen at …); ↻ on its row fetches it again*. Then:

1. Click **↻** on the cell's row (*Refresh c1178 from Viking*).
2. Open **Skeleton check** again and click **Check the skeleton**. The old list is
   forgotten as soon as the cell's annotations change.
3. The fixed item is gone. A new one can appear where a fix made a new shape (a
   link that joins a piece can close a loop elsewhere): look at it the same way.

## Worked list: Inferior Monkey c1178

Checked 2026-12-16 from Viking's live data, drawn as the viewer draws Inferior Monkey
(live registration and the section correction): 2,432 annotations, 2,430 links,
**6 pieces**, 4 loops, 974 µm of cable. The check lists 22 items to fix in Viking:
the 15 below, numbered as at first, and since 2.175.0 seven Terminal marks (#16–22).
The *likely fix* below comes from the positions alone; confirm each in the EM first.

**The biggest problem is one dendrite cut off from the cell.** The 42-annotation
piece and the 197-annotation piece are one continuous process, about 100 µm of
cable, a tenth of the cell. It is joined to nothing at two places, and at both an
end annotation is marked *Terminal* where it should be linked instead. Two links
put it back:

![c1178: the cut-off dendrite and the two links that join it](img/c1178-junction.png)

This figure was drawn by hand for this page. Since 2.179.0 the Skeleton check draws
the same side view under the row of the piece at 95154 (sections 1071 to 1121, both
links dashed), and under the rows of the piece at 39658 and its Terminal mark (the
one link to 39655).

### Unlinked pieces (do these first)

| # | Piece | Sections | What the positions show | Likely fix |
|---|---|---|---|---|
| 1 | 42 annotations, at **39658** (the row says *link first*) | 1085–1108 | Its top end **39658** (section 1108, marked Terminal) lies against the cell's **39655** (section 1109), 0.26 µm apart edge to edge. | Link 39658 to 39655 and clear 39658's Terminal. On section 1108 the cell's own 39654 is 2.3 µm away and does not overlap 39658, so 39655 is most likely a branch point. |
| 2 | 197 annotations, at **95154** (the row says *after 39658*): a whole dendrite, 85 µm | 978–1090 | **95154** (section 1083) lies under piece 1's **1335614** (1085) and **1335615** (1086), their circles overlapping in X–Y. Section 1084 has no annotation there. 95154 links instead to **1339233** (1084), 4.9 µm sideways, which is how the rest of the dendrite hangs on. | Do #1 first. On section 1084, if the profile is there, place an annotation on it and link it to 95154 and 1335614; if not, link 95154 to 1335614 directly. Keep 95154–1339233 if the EM shows the process running across section 1084 from one spot to the other. |
| 3 | 6 annotations, at 981080 | 835–839 | A thin process (radius 0.1–0.2 µm, about 2 µm of cable) beside the cell's 981074 and 981075 (sections 836, 835). Both its ends are marked Terminal. | Find where it leaves the thick process, clear the Terminal mark at that end and link it there. If it is another cell's, delete it and place it again on that cell, or tell whoever traces it. |
| 4 | 1 annotation, **1307960** | 1099 | A small circle (radius 0.29 µm) overlapping the edge of the cell's 51504 (radius 1.0 µm) on the same section, under 51505 (1100). | Inside 51504's profile: delete it. A small branch starting there: link it to its parent on the next section. |
| 5 | 1 annotation, **1339239** (marked Terminal) | 1123 | 0.6 µm from the cell's **39632** (1121); nothing on 1122 at that spot. | Link 1339239 to 39632 (on 1122, add an annotation first if the profile is visible). |

### Loops

| # | Sections | What the positions show | Likely fix |
|---|---|---|---|
| 6 | 1109–1111 | Soma outlines **2028485** (1109), **39957** (1110), **2028486** (1111) are linked in a chain *and* 2028485 is linked straight to 2028486, past section 1110. | Remove the link 2028485–2028486. |
| 7 | 1029–1031 | The same: **1335248** (1029) is linked to 1335384 (1030), which links to **1335250** (1031), and 1335248 also links straight to 1335250. | Remove the link 1335248–1335250. |
| 8 | 869–871 | Two columns 3 µm apart: **1714822** (869) and **1714819** (870); **1714826** (870) and **1714821** (871). They are cross-linked twice: 1714822–1714826 and 1714819–1714821. 1714822 is marked Terminal, yet has two links. | Remove one cross link: most likely 1714822–1714826, which leaves 1714822 the tip it is marked as. The EM decides which. |
| 9 | 1090–1094 (in piece #1) | Two chains about 2 µm apart (39680, 39681, 1557608; 39679, 1728202, 1728203, 1557607), joined at both ends: **39683** (1094) to both 1557608 and 1557607, and **39680** (1091) to **39679** (1090). | Two separate processes joined twice: remove the join that does not follow a process in the EM. |

The row for a loop says *the export drops the link a–b*. That is only the link a
tree-shaped file leaves out; it is **not** a suggestion of which link is wrong. In
items 6 and 7 it names a link that is right.

### Spikes

| # | Annotation | Section | What the positions show | Likely fix |
|---|---|---|---|---|
| 10–12 | **224563**, **224560**, **224559** | 913–914 | Next to sections 916–935, which the volume does not have: Viking goes from 915 straight to 936. Three links cross the gap, 22 section numbers each, stepping 2.4 to 5.4 µm sideways: 49506–224559, 224563–224564 and 224619–980963. | Usually nothing to fix: the step is the alignment either side of the missing sections. Check only that each link across the gap joins the same process on both sides. |
| 13–14 | **1339233**, **39694** | 1084–1085 | The 4.9 µm step from 95154 in #2. | Settled with #2. |
| 15 | **1286439** | 748 | 1.9 µm from the mean of its neighbors along the path (radius 0.46 µm). | If it sits on the process in the EM, leave it; if not, move it onto the profile. |

### Terminal marks

Listed by the check since 2.175.0, right after the unlinked pieces.

| # | Annotation | Section | What the check says | Likely fix |
|---|---|---|---|---|
| 16 | **981080** | 836 | Terminal, an end of piece #3; the cell's 981075 (835) overlaps it. | Settled with #3. |
| 17 | **39658** | 1108 | Terminal, the top end of piece #1; the cell's 39655 (1109) lies 0.26 µm from it. | Settled with #1. |
| 18 | **1339239** | 1123 | Terminal, a single annotation; the cell's 39632 (1121) overlaps it, two sections down. | Settled with #5. |
| 19 | **1714822** | 869 | Terminal, with both its links on section 870 (1714819, 1714826), in loop #8. | Settled with #8. |
| 20 | **39868** | 993 | Off Edge, yet linked to 39867 (992) and 39869 (994), in piece #2. | Clear Off Edge if the process goes on. |
| 21 | **40278** | 1087 | Terminal, yet linked to 1286230 (1086) and 40277 (1088). | Clear Terminal if the process goes on. |
| 22 | **1328438** | 1248 | Off Edge, yet linked to 1328437 (1247) and 1328439 (1249). | Clear Off Edge if the process goes on. |

### Every click for the first three fixes

Items 1 and 2 put the cut-off dendrite back. Item 6 removes a link that Viking may not draw.

#### Every click for #1: link 39658 to 39655

1. In Viking, with Inferior Monkey open, press **F12**, type `39658`, press **Enter**.
   Viking shows section 1108, centered on 39658.
2. Press **`=`** to see section 1109: the cell's 39655 should sit on the same profile.
   Press **`-`** to come back to 1108.
3. Point at 39658 and press **`Shift+X`** to clear its Terminal mark (right double-click
   it: *Terminal* is no longer checked). It is not an end, and an end-marked annotation
   is not drawn from its neighbors' sections.
4. On section 1108, 39655 is drawn as a blue circle with an up arrow, just beside
   39658. Put the pointer in **39658's link ring** (between its middle and its rim),
   press the left button and drag onto 39655's blue circle. Release when the line is
   green.

#### Every click for #2: link 95154 to 1335614

1. Press **F12**, type `95154`, press **Enter**. Viking shows section 1083.
2. Press **`=`** to go to section 1084. 95154 is drawn there as a blue circle with a
   down arrow. Is the process's profile at that spot on 1084?
3. **If it is:** press the left button on the **arrow inside 95154's blue circle**,
   drag onto the profile, roll the wheel to fit it, and release. The new annotation is
   on 1084, linked to 95154. Now 1335614 (section 1085) is drawn as a blue circle with
   an up arrow: drag from the **new annotation's link ring** onto it and release on
   green.
4. **If it is not** (a fold, a damaged spot): go back to 1083 (`-`). In the
   **Sections** tab on the left, right-click section 1083 → **Properties** →
   **General**, set *Reference Above* to 1085, click **OK**. 1335614 is now drawn as
   adjacent: drag from **95154's link ring** onto it and release on green. Then set
   *Reference Above* back to 1084.
5. On 1084, look at the link from 95154 to 1339233, 4.9 µm away. Keep it if the
   process runs across section 1084 between the two spots. Do not unlink it otherwise
   until you know where the rest of the dendrite (everything below 1339233) joins the
   cell, or it will be cut off again.

Then in SBFSEM-tools, **↻** on c1178's row and **Check the skeleton**: the cell
should be 4 pieces, not 6.

#### Every click for #6: unlink 2028485 from 2028486

1. Press **F12**, type `2028485`, press **Enter** (section 1109, a soma outline).
2. From Viking 1.2.160: right double-click 2028485 → **Links** → the row for 2028486
   (section 1111) → **Delete Link**.
3. In 1.2.158: the link to section 1111 may not be drawn on 1109. In the **Sections**
   tab, right-click 1109 → **Properties** → **General**, set *Reference Above* to 1111,
   click **OK**. Right double-click the link (where the outlines overlap it is the up arrow
   inside 2028485's outline) → **Delete Link**. Set *Reference Above* back to 1110.

Item 7 is the same with 1335248 (section 1029) and 1335250 (1031).

### Seen on c1178 but not listed by the check

Until 2.175.0 the check did not list Terminal marks, and named only the nearest
annotation of the cell for an unlinked piece: piece #2's said 1233012, 15 µm away,
where its join is to piece #1, overlapping. Both are listed now (#16–22, and the
pieces' rows). Still not listed:

- **Links whose circles do not overlap:** 274 of the 2,430 links join circles on
  neighboring sections that do not touch in X–Y. Most are processes running in the
  plane of the section, traced one circle per section; they are not errors, but they
  draw a zigzag skeleton. The widest steps (edge to edge): 39470–39471 (sections
  1086–1085, 4.2 µm), 1286577–1286578 (635–634, 4.0 µm), 39437–51504 (1100–1099,
  3.6 µm), 39467–1335907 (1089–1090, 3.4 µm), 981055–981070 (841–840, 3.0 µm). Where
  the EM shows one process, add annotations along it on the section it runs in.
- Under Viking's own positions (no section correction), the check also lists a
  hairpin at 1329256 (sections 1217–1224) and spikes at 1715738 and 1715739 (938,
  937, just past the gap). They are small; look at them if time allows.
