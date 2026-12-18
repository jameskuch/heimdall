# The page at a glance

*Basics, 1 of 4.* What every part of the page is for, so the other tutorials can name them.

![The page with one cell loaded, its parts numbered](../img/basics-frame.webp)

1. **Volume.** The dataset you work in: Inferior Monkey, RC1, RC2 and so on. A cell's ID means
   something only inside its volume, so choose the volume first (next tutorial).
2. **Load.** Type a cell's ID, several IDs or a label, and press **Load**. The small **▸** beside it
   opens **Find** (search labels) and **Files** (open and save).
3. **The cell list.** One row for each loaded cell. A click on the row opens the cell's own
   settings. See [The cell list](cell-list.md).
4. **Display & context | Render settings.** The bar at the foot of the cell list. **Display &
   context** holds how the scene is drawn: the background, materials and color maps, the scale bar, the
   layer boundaries and other volumes for context, viewpoints and axis limits. **Render settings** holds
   how a cell's surface is built from its annotations. Each opens over the cell list. Its **⧉** moves it
   into a window of its own, and **⇥** docks both in a column beside the list.
5. **The tabs.** **3D render** is where you start. The others are **Render compare** (renders side by
   side), **Network** and **Connectivity** (who connects to whom), **Stratification** (depth in
   the inner plexiform layer), **Annotations** (the cell's annotations as a table), **Analyses**
   (measurements and statistics), **Advanced Find** (search whole volumes) and **Settings**. When the
   window is narrow, the last tabs fold into **»**.
6. **The readout.** As you move the pointer over a cell, this line names the annotation nearest the
   pointer: its cell, its position in µm, where Viking has it (*X Y Z downsample*) and its
   **Location ID**. Click a value to copy it.
7. **The status line.** What the app is doing and what it last did: *loading*, *building*,
   *ready*, or the answer to what you just clicked. **▾** at its left lists the last 50 messages.
   While cells load, a progress list hangs under it.
8. **The view cube.** It shows which way you are looking. Double-click a face, edge or corner to look
   from there, or drag it to turn the view.
9. **The toolbar.** Axes and view-cube switches, **Pivot**, **Orthographic**, **Undo** and **Redo**,
   **Reset view**, and the six straight-on views (XY1 … YZ2) plus **3D**. In a narrow window what
   has no room goes into a **⋯** at its end.
10. **» and Tutorials / Guide ↗.** The tabs that do not fit go into the **»** menu. Here it holds
    **Settings** and **Tutorials / Guide ↗**, which ends the tab row in a wider window and opens
    these tutorials in a new tab.

!!! tip "Hover for help"
    Rest the pointer on any control to read what it does. The 3D view has its own hint: the **?** at
    its top right lists the mouse moves and keys.

**Next:** [Choose a volume and load a cell](load-a-cell.md).

<small>Walked through on release 2.199.0, 2026-12-18; the picture retaken with Tutorials / Guide for 2.200.0.</small>
