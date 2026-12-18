# The cell list

*Basics, 3 of 4.* The column on the left is where you manage the cells you loaded: show and hide them,
color them, open their settings, and choose which ones a change applies to.

## A cell's row

![A row of the cell list](../img/basics-cell-panel.webp)

From left to right, each row has:

| Control | What it does |
|---|---|
| **▸ / ▾** | Opens or closes the cell's own settings (a click anywhere on the row does the same) |
| **Eye** | Shows or hides the cell in the 3D render. Nothing else changes |
| **Color dot** | The cell's color. Change it with **Change Color** in the right-click menu, or in the open row's **Surface** section |
| **c1178** | The cell's ID. Hover the row for its volume, how it is rendered and its label |
| **◆** | Shown when the cell has a render of its own (settings that differ from the rest). Hover it for which |
| **im, rc1, …** | The volume's short name |
| **↻** | Fetches the cell from Viking again, after someone has edited it there |
| **Box** (the **On** column) | **Selects** the cell. *Apply changes to… selected cells* and the other many-cell actions act on the selected cells. A new cell arrives selected |
| **✕** | Unloads the cell. The status line offers **Undo** for a few seconds |

The eye and the box are at opposite ends on purpose: one is about what you **see**, the other about
what a change **applies to**. Clicking the row itself never changes either.

## A cell's settings

Open a row and its settings appear under it. **Look** applies a saved appearance in one pick, and
**Render** a saved render. The sections below each start closed, and each says in one word what is in it:

- **Surface**, **Wireframe**: the cell's built surface, filled or as triangle edges.
- **Error map**: where the surface and the annotations disagree.
- **Annotations**: Viking's annotations, each drawn as a ring (a disc) or an outline in its section.
- **Annotation wireframe**: the annotations' rings joined into a wire mesh.
- **Skeleton**: the links between annotations, drawn as lines (see
  [Links between annotations](../intermediate/links.md)).
- **Synapses**: the cell's synapses as markers, by type.
- **Skeleton check**: finds loops, unlinked pieces and other things to fix in Viking (see
  [Check a cell's skeleton](../advanced/skeleton-check.md)).
- **Registration**, **Position shift**, **Manual moves**: where the annotations are drawn, how far
  Viking's registration moves them, and moves you make by hand.

**Apply this cell's visualization to…** at the bottom copies this cell's look to all, the selected or
the visible cells.

## Many cells at once

Above the list:

- **Select all**, **Select none**: tick or untick every box.
- **↻**: fetches every loaded cell's render again.
- **More ▸**: quick picks. **Change: Visible | Selected** chooses whether the picks set the eyes or the
  boxes. Then **All**, **None**, **Invert**, **Isolate** (only the open cell), or every cell of a
  **Volume** or whose **Label** contains a term, each with **Only**, **+** (these too) and **−** (not
  these).
- **Clear all cells**: unloads every cell (Undo brings them back).

![More ▸ opened over the list](../img/basics-more-menu.webp)

At the foot of the list, *8 of 8 selected · Check Viking*: **Check Viking** asks Viking now whether any
loaded cell was edited there. (The app also asks by itself every minute while the tab is shown.)

## The right-click menu

Right-click a cell's row, or the cell itself in the 3D render, for everything you can do with that cell:
update it from Viking, remove it, show only it, change its color or transparency, apply a Look or a saved
render, color it by IPL depth (**Color by strata**), open it in Viking, jump to its analyses
(**Analysis ▸**) or export it (**Export ▸**).

![The right-click menu of c1178's row](../img/basics-row-menu.webp)

## The two panels under the list

The bar at the foot of the list opens two panels over the list, one at a time:

- **Display & context**: what is drawn around the cells and how: a light background, **Flip Z**, the
  surfaces' material and color map, the scale bar, the layer boundaries and other volumes for context,
  viewpoints and axis limits.

![Display & context open over the list](../img/basics-display-panel.webp)

- **Render settings**: how the selected cells' surfaces are built. **Technique** picks the method
  (Voxel remesh is the default); the levels **Simple**, **Standard**, **Advanced** and **Expert** show more
  options. The chip at the bottom estimates the cost (triangles, memory, time) before you build. **Apply
  changes to…** builds them for this cell, all, the selected or the visible cells.

![Render settings open over the list](../img/basics-render-panel.webp)

A press anywhere off a panel folds it again. **⧉** moves a panel into a window of its own (handy on a
second screen); **⇥** docks both in a column beside the list.

## Hiding the list

**◀** at the top right of the list hides it, and the render takes the room; the strip left at the window's
edge brings it back. The **pin** beside it chooses whether the list sits beside the view or floats over it.
On a small screen the list floats over the view and folds to a rail of cell chips.

**Next:** [What the 3D render shows](3d-render.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
