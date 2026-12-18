# Links between annotations

*Intermediate, 2 of 4.* In Viking, a cell is a set of annotations joined by **links**, each link joining
two annotations of the same cell, usually on neighboring sections. The links are the cell's skeleton.
This tutorial shows how to see them, walk them, and read them as a table, and how to see the synapses that
link the cell to other cells.

## 1. Show the skeleton

Press <kbd>2</kbd> to show every loaded cell's **skeleton and annotations**, without the surface. Each
blue line is one link, from the center of one annotation to the center of the next. Press
<kbd>1</kbd> for the skeleton alone and <kbd>3</kbd> to put the surface back.

![c1178's skeleton (blue lines) through its annotation rings, key 2](../img/inter-skeleton-annotations.webp)

![The skeleton alone, key 1](../img/inter-skeleton-only.webp)

For one cell only, open its row in the cell list and its **Skeleton** section: **Show skeleton**, with
its own color, width and opacity.

Where the skeleton branches, an annotation is linked to more than two others; where it ends, to one. A
loop, a piece that is not linked to the rest, or a link that jumps far are mistakes to fix in Viking: the
[Skeleton check](../advanced/skeleton-check.md) finds them.

## 2. Walk along the links

Select an annotation with a triple click (see [Choose an annotation](select-annotation.md)), then press
<kbd>↑</kbd> or <kbd>↓</kbd>. The red or blue marker steps to the next annotation **along the cell's own
links**, above or below in Z, one press at a time. Where nothing is linked further, the status line says
so. A triple click on a skeleton line selects that branch.

## 3. Read the annotations as a table

The **Annotations** tab lists every annotation of one cell: its Location ID, the cell it belongs to
(*parent id*), its section, its position in µm, its radius, and Viking's **off edge**, **terminal** and
**unique** marks. When Viking's registration moved an annotation, **x stored**, **y stored** and
**moved um** say from where and how far.

![The Annotations tab for c1178](../img/inter-annotations-tab.webp)

- **Neuron** chooses the cell. **Cell body only** leaves out the synapses' own annotations.
- **Filter by location ID…** finds one row.
- Right-click a row and choose **Show location on render**: the 3D render flies to that annotation.

## 4. Links to other cells: synapses

A synapse is a **child structure** of the cell (a postsynaptic density, a ribbon, a gap junction…), and
Viking links it to the matching structure on the partner cell. To see the cell's synapses, open its row and
the **Synapses** section: tick the types to show. Each is drawn as a marker in its type's color, and the
section counts them.

To see **who** the partners are, go on to [the Network tab](network.md).

**Next:** [The Network tab: a cell's partners](network.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
