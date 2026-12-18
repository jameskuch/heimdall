# Choose a volume and load a cell

*Basics, 2 of 4.* By the end you will have a cell drawn in the 3D render, and you will know three
ways to name the cells you want.

## 1. Choose the volume

The **Volume** box at the top of the cell list holds every volume your sign-in may read: Inferior,
Nasal and Temporal Monkey, RC1, RC2, RPC1, RPC2, Cped and any others your lab has added.

Pick the one your cell is in. **This matters:** structure and Location IDs are numbered per volume, so
c74420 in RC2 and c74420 in Inferior Monkey are different structures. Everything the app shows or
copies carries the volume with the ID.

## 2. Load a cell by its ID

Type the cell's Structure ID in the **Load** box and press **Load** (or Enter).

![The Load box with 1178 typed](../img/basics-load-typed.webp)

The cell appears in the list at once, and the status line and the progress list under it say what is
under way: the annotations come from Viking first, then the surface is built. Most cells take a few
seconds; a very large cell can take longer the first time, and is quicker afterward because the server
keeps the surface.

![c1178 loaded: its row in the list, the cell drawn in the 3D render, and the progress list saying Loaded 1 cell](../img/basics-loaded.webp)

## 3. Load several cells at once

The Load box takes more than one ID. Separate them with commas, semicolons or new lines (a space alone does
not separate, so a label such as *ON parasol* stays whole), or give a range:

| You type | You get |
|---|---|
| `1178` | c1178 |
| `943, 4283, 8232` | three cells |
| `5000-5010` | every cell numbered 5000 to 5010 |
| `ON parasol` | every cell whose label contains *ON parasol* |

![The Load box with seven IDs typed](../img/basics-load-several.webp)

![Eight Inferior Monkey cells loaded, each in its own color](../img/basics-several-loaded.webp)

The box reads a list the way the Viking data export portal does, so a list that works there works here.
What each entry matched, and anything that could not be read, is named on the status line. A cell that is
already loaded keeps its settings when you load it again.

## 4. Find cells by their label

When you do not know the ID, search the labels:

1. Press **▸** beside **Load** to open **Find** and **Files**.
2. Type part of a label in **Search by label…** and press **Find**. The search ignores case and finds
   the term anywhere in the label.
3. The table lists every match with its ID, label and type. The **Label** menu above it shows one label
   at a time, with its count.
4. Click a row to load that cell, tick some rows and press **Add selected**, or press **Add all**.
   **Download .csv** saves the list.

![Find: "parasol" in Inferior Monkey, 27 matches under 15 labels](../img/basics-find.webp)

Press **Find** with nothing typed to list every label in the volume, with how many structures carry
each.

A row for a synapse (a child structure) loads the cell it belongs to. Nothing loads until you ask.

!!! tip "Your cells come back"
    The next time you open the app, it offers to restore the cells you had: **Restore** or **Discard**
    in the banner at the top.

**Next:** [The cell list](cell-list.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
