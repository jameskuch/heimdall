# Check a cell's skeleton

*Advanced, 1 of 5.* Loops, unlinked pieces and jumps change every length the app measures. Find them, then
fix them in Viking.

## Run the check

<div class="step" markdown>
![The Skeleton check's results for c1178](../img/skel-results.webp){ width="336" }

Open the cell's row, then **Skeleton check**, and press **Check the skeleton**. Nothing changes in Viking.

1. **Check again** after a fix.
2. **How to fix these in Viking ↗**: the illustrated guide.
3. Annotations, pieces, loops, cable length.
4. **◀ ▶** step through every place.
5. One kind, with its count.
6. That kind's recipe in the guide.
7. One place: click it.
</div>

## Go to a place

<div class="step" markdown>
![A loop's row, open](../img/skel-row.webp){ width="336" }

1. Click a row: it opens and says what was found.
2. **Open in Viking** at that annotation.
</div>

<div class="step" markdown>
![The loop lit in the 3D view, key 2](../img/skel-row-3d.webp){ width="760" }

1. The view flies there and lights the annotations in yellow. Key <kbd>2</kbd> hides the surface.
</div>

<div class="step" markdown>
![An unlinked piece: its side view](../img/skel-unlinked.webp){ width="336" }

1. **Open 39655 in Viking**: the annotation the piece most likely joins.
2. The side view: the piece in red, the link to make dashed green.
</div>

## What each kind means

| Kind | Fix in Viking |
|---|---|
| **Loops**: annotations linked in a ring | [recipe](../../viking-skeleton-fixes/index.html#fix-loop) |
| **Unlinked pieces**: not joined to the soma's piece | [recipe](../../viking-skeleton-fixes/index.html#fix-fragment) |
| **Terminal marks** where the process goes on | [recipe](../../viking-skeleton-fixes/index.html#fix-terminal) |
| **Jumps**: a link between far annotations | [recipe](../../viking-skeleton-fixes/index.html#fix-jump) |
| **Hairpins**: the path doubles back | [recipe](../../viking-skeleton-fixes/index.html#fix-hairpin) |
| **Spikes**: one annotation off the line | [recipe](../../viking-skeleton-fixes/index.html#fix-spike) |
| **Spokes**, **Stubs**, **Lamellae** | none: [the export handles them](../../viking-skeleton-fixes/index.html#fix-export) |

**[The illustrated guide: Fixing skeleton errors in Viking](../../viking-skeleton-fixes/index.html)**
([plain text](../../viking-skeleton-fixes.md)).

## Check again

After fixing, press **↻** on the cell's row, then **Check again**. Fix unlinked pieces first: until then
their synapses have no path to the soma.

**Next:** [Straighten a zigzag, and line annotations up on a guide](straighten.md)

<small>Walked through on release 2.207.0, 2026-12-18.</small>
