# Choose an annotation

*Intermediate, 1 of 4.* Pick one annotation of a cell, read where it is, mark the annotations above and
below it, and take it to Viking.

## 1. Triple-click a ring

Every annotation is drawn as a ring (or a traced outline) in its own section. **Triple-click** one and it
lights up yellow: that is the **selected annotation**. The status line names it, with its volume and
section, and the readout and a small **marker table** under it show its Location ID and Viking position.

<figure markdown>
![A triple click selects an annotation; ↑ and ↓ add red and blue markers](../img/clip-select.webp)
<figcaption>A triple click selects Location 39492 (yellow). <kbd>↑</kbd> marks the annotation above it
in red, a click on the yellow ring and <kbd>↓</kbd> mark the one below in blue.</figcaption>
</figure>

A triple click on the cell's **surface** selects the annotation the readout names there, the one nearest
that point, even with the annotations hidden. When several things are under the pointer (a stack of rings
seen end on, or a ring and the skeleton), a small menu lists them, nearest first: hover a row to light it,
click to choose it.

![c1178 with Location 39492 selected: the yellow ring, the readout and the marker table](../img/inter-select-yellow.webp)

!!! tip "Rings over an opaque surface"
    A ring that lies behind the surface is drawn **dashed**, and solid where it is in front. To see every
    ring, open the cell's **Annotations** section and tick **Through the surface**, or lower the surface's
    opacity.

## 2. Mark the annotations above and below

With an annotation selected:

- <kbd>↑</kbd> steps a **red** marker to the next annotation *above* along the cell's own links;
  <kbd>↓</kbd> steps a **blue** marker *below*. Press again to keep walking. At a branch the nearest
  section wins.
- **Triple-click** another annotation of the same volume: above the yellow it becomes red, below it blue.
- A **click on the yellow ring** makes the next arrow press start a new marker from the yellow.
- A **click on a red or blue ring** makes that one the marker the arrows move.

![Red above, yellow, blue below, and the marker table](../img/inter-markers.webp)

The **marker table** lists every marked annotation in its color: cell, volume, Location ID, Viking
position, section (Z), the steps and µm between it and the yellow (ΔZ), the distance, and how far
registration shifts it. In each row:

| | |
|---|---|
| **▲ ▼** | step that marker up or down (the arrow keys do the same) |
| **Location ID**, **Viking X Y Z** | click to copy, for Viking's *Goto Location ID* and *Goto Location* |
| **↗** | **Show in Viking**: opens that annotation in Viking (the first time, it asks which Viking) |
| **✕** | removes the marker (Esc removes the last one moved) |

**▾ Markers** folds the table to one line; **⧉** puts it in a window of its own.

## 3. Deselect

Press <kbd>Esc</kbd> (each press takes off one marker, then the selection), click once on empty space,
or right-click and choose **Deselect**.

## 4. Take an annotation to Viking

Three ways, from quickest:

1. **↗** in the marker table opens the annotation in Viking.
2. Point at the annotation and press <kbd>i</kbd> to copy its Location ID (or <kbd>c</kbd> for its
   position), then in Viking use **Annotation → Goto Location ID** (or **Commands → Goto Location**) and
   paste.
3. Right-click the cell and choose **Open in Viking**.

It also works the other way: right-click the readout's **Location ID** field, paste a Location ID and press
Enter. A loaded cell's annotation is selected; otherwise the view goes there and the status line offers to
load its cell.

**Next:** [Links between annotations](links.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
