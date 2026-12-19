# Choose a volume and load a cell

*Basics, 2 of 4.* Get a cell into the 3D render.

## Choose the volume

<div class="step" markdown>
![The Volume list](../img/load-volume.webp){ width="363" }

1. Pick the **Volume** your cell is in.
</div>

??? note "More: why the volume matters"
    Structure and Location IDs are numbered per volume: c74420 in RC2 and c74420 in Inferior Monkey are
    different structures. Everything the app shows or copies carries the volume with the ID.

## Load one cell

<div class="step" markdown>
![1178 typed in the Load box](../img/load-id.webp){ width="363" }

1. Type the cell's ID: `1178`.
2. Press **Load** (or Enter).
</div>

<div class="step" markdown>
![c1178 loaded](../img/load-loaded.webp){ width="760" }

1. Its row in the cell list.
2. The cell, drawn in the 3D render.
3. The status line follows the loading and building.
</div>

## Load several cells

<div class="step" markdown>
![Three IDs typed, separated by commas](../img/load-several.webp){ width="363" }

1. Separate IDs with commas, semicolons or new lines. `5000-5010` is a range; `ON parasol` a label.
</div>

## Find cells by label

<div class="step" markdown>
![Find: parasol in Inferior Monkey](../img/load-find.webp){ width="352" }

1. **▸** opens Find.
2. Type part of a label.
3. **Find**.
4. One label at a time, with its count.
5. Click a row to load that cell.
6. **Add all** loads every match.
</div>

??? note "More"
    - Find with nothing typed lists every label in the volume.
    - A synapse's row loads the cell it belongs to.
    - Next time you open the app, a banner offers to restore your cells.

**Next:** [The cell list](cell-list.md)

<small>Walked through on release 2.207.0, 2026-12-18.</small>
