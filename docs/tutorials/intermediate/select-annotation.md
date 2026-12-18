# Choose an annotation

*Intermediate, 1 of 4.* Pick one annotation, mark the ones above and below it, and take it to Viking.

<figure markdown>
![A triple click selects an annotation; ↑ and ↓ add red and blue markers](../img/clip-select.webp)
<figcaption>Triple-click · <kbd>↑</kbd> red above · <kbd>↓</kbd> blue below.</figcaption>
</figure>

## Triple-click a ring

<div class="step" markdown>
![The pointer on a ring of c1178](../img/sel-triple.webp){ width="548" }

1. **Triple-click** a ring, or the surface over it.
</div>

<div class="step" markdown>
![The Select menu: two rings under the pointer](../img/sel-menu.webp){ width="462" }

1. Several rings under the pointer? A **Select** menu lists them, nearest first.
2. Click the one you want.
</div>

<div class="step" markdown>
![Location 39492 chosen](../img/sel-chosen.webp){ width="760" }

1. The chosen ring turns **yellow**.
2. The **marker table** lists it.
3. The readout names its Location ID.
</div>

??? note "More: rings behind the surface"
    A ring behind an opaque surface is drawn dashed. To see every ring, tick **Through the surface** in the
    cell's Annotations section, or lower the surface's opacity.

## Mark above and below

<div class="step" markdown>
![Red above, yellow, blue below, seen from the side](../img/sel-markers.webp){ width="534" }

1. <kbd>↑</kbd>: a **red** marker on the annotation above, along the cell's links.
2. The **yellow**: the one you chose.
3. <kbd>↓</kbd>: a **blue** marker below.
</div>

Press again to keep walking. Click a ring to make it the one the arrows move.

## The marker table

<div class="step" markdown>
![The marker table with three markers](../img/sel-table.webp){ width="662" }

1. **▲ ▼** step that marker.
2. **Location ID**: click to copy.
3. **Viking X Y Z**: click to copy.
4. **↗** opens it in Viking.
5. **✕** removes the marker.
6. **▾ Markers** folds the table.
7. **⧉** moves it into a window.
</div>

## Right-click: hide, deselect

<div class="step" markdown>
![The right-click menu with markers set](../img/sel-rightclick.webp){ width="441" }

1. **Hide** the cell above red and below blue: just the slab between them stays.
2. **Deselect**. <kbd>Esc</kbd> takes off one marker at a time.
</div>

## To Viking

| Do | Then in Viking |
|---|---|
| **↗** in the marker table | opens there |
| point, <kbd>i</kbd> | **Annotation → Goto Location ID**, paste |
| point, <kbd>c</kbd> | **Commands → Goto Location**, paste |

??? note "More: from Viking to here"
    Right-click the readout's **Location ID**, paste an ID and press Enter. A loaded cell's annotation is
    selected; otherwise the view goes there and the status line offers to load its cell.

**Next:** [Links between annotations](links.md)

<small>Walked through on release 2.199.0, 2026-12-18.</small>
