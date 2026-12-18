# Check a cell's skeleton

*Advanced, 1 of 4.* Every length, branch count and path distance the app measures follows the cell's
skeleton: its annotations and the links between them. A loop, a piece left unlinked or a link that jumps
across the volume changes those numbers. The **Skeleton check** lists such places, largest first, so they
can be fixed in Viking before you measure.

## 1. Run the check

1. Load the cell and open its row in the cell list.
2. Open the **Skeleton check** section and press **Check the skeleton**. Nothing is changed, here or in
   Viking.

![The Skeleton check section before it runs](../img/adv-skel-section.webp)

The check reads the cell's annotations and links and lists what it found, by kind. On c1178 it found 22
places to look at in Viking:

![The Skeleton check's results for c1178: loops, unlinked pieces, Terminal marks and spikes](../img/adv-skel-results.webp)

The line under the buttons sums the cell up: its annotations, how many pieces they form, how many loops,
the cable length, and the shortest path through every annotation (a floor under the true length).

## 2. What each kind means

| Kind | What it is | Fix |
|---|---|---|
| **Loops** | annotations linked in a ring. A skeleton is a tree, so a ring reads as two parallel branches | in Viking |
| **Unlinked pieces** | annotations that no link joins to the piece holding the soma. The row names where the piece most likely joins, and which to link first when pieces chain | in Viking |
| **Terminal marks** | an annotation marked *Terminal* or *Off Edge* where the process does not end | in Viking |
| **Jumps** | a link whose two annotations stand far apart, for this cell | in Viking |
| **Hairpins** | the path doubles back on itself | in Viking |
| **Spikes** | one annotation far off the line of its neighbors | in Viking |
| **Spokes**, **Stubs**, **Lamellae** | how wide profiles and short tips are joined; nothing is wrong in Viking | handled by the export |

## 3. Go to each place

Click a row, or step through all of them with **◀ ▶**. The 3D view flies there and lights up the
annotations involved, with the links between them; the readout takes the Location ID, and the text under the
row says what was found.

![A loop in c1178 at section 1094: eight annotations linked in a ring, lit yellow](../img/adv-skel-row.webp)

- **Open in Viking** under the row opens Viking at that annotation. For an unlinked piece, **Open N in
  Viking** goes to the annotation it most likely joins.
- Or point at an annotation in the 3D view and press <kbd>i</kbd> to copy its Location ID, then use
  Viking's **Annotation → Goto Location ID**.
- For an unlinked piece or a Terminal mark, a **side view** under the row draws the place section by
  section, as Viking will show it, with the link to make dashed green.
- Press <kbd>2</kbd> to hide the surface: breaks and odd links are easier to see on the skeleton and
  annotations alone.

## 4. Fix it in Viking

**How to fix these in Viking ↗** under **Check the skeleton**, and the small **How to fix … in Viking ↗**
under each kind, open the illustrated guide: every click in Viking for each kind, with drawings of each
Viking move and clips of this panel, worked through on c1178.

**[Open the illustrated guide: Fixing skeleton errors in Viking](../../viking-skeleton-fixes/index.html)**
(also as [plain text](../../viking-skeleton-fixes.md)).

Its recipes, one per kind:
[loops](../../viking-skeleton-fixes/index.html#fix-loop),
[unlinked pieces](../../viking-skeleton-fixes/index.html#fix-fragment),
[Terminal marks](../../viking-skeleton-fixes/index.html#fix-terminal),
[jumps](../../viking-skeleton-fixes/index.html#fix-jump),
[hairpins](../../viking-skeleton-fixes/index.html#fix-hairpin),
[spikes](../../viking-skeleton-fixes/index.html#fix-spike), and
[why spokes, stubs and lamellae need no fix](../../viking-skeleton-fixes/index.html#fix-export).

## 5. Check again

After fixing in Viking, press **↻** on the cell's row (or **Check Viking** under the list) to fetch it
again, then **Check again**. Fix the unlinked pieces first: until a piece is linked, nothing on it can be
reached from the soma, and its synapses have no path distance.

**Next:** [Synapse analyses: distance, density and inputs](synapse-analyses.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
