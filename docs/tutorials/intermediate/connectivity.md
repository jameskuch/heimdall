# The Connectivity tab: paths through the circuit

*Intermediate, 4 of 4.* Follow synapses several steps: which cells reach which, by how many paths, through
whom.

## Ask the question

<div class="step" markdown>
![The Query panel](../img/cx-query.webp){ width="760" }

1. **Volume**.
2. **Direction**: **Downstream** follows outputs; **Upstream** walks back through inputs (for a ganglion
   cell).
3. **Path length**: 1 to 4 hops.
4. **Anchors**: the loaded cells, or a label pattern.
5. The template: a label per cell, a synapse type per hop. Empty is anything.
6. **Input shares**: each hop's share of what its cell receives.
7. **Run query**.
</div>

A first query asks Viking hop by hop: about 3 minutes here. Again, it is quick.

## Read the matrix

<div class="step" markdown>
![The matrix: inputs to c1178, two hops](../img/cx-matrix.webp){ width="760" }

1. **Metric**: path count, shortest length, synapses, or path strength.
2. **Group rows by label**.
3. **Order**.
4. A square: paths from that row's cell to the column's. Click it.
</div>

<div class="step" markdown>
![Rows grouped by label](../img/cx-grouped.webp){ width="760" }

1. Seven **DB4 BC**s in one row; **▸** opens it.
2. Together, 10 paths to c1178.
3. Grouping on.
</div>

## Follow the paths

<div class="step" markdown>
![The paths from c22509 to c1178](../img/cx-paths.webp){ width="760" }

1. **▸** opens a path to its synapse types and Structure IDs.
2. The cells along it; click one to put it in the Load box.
3. **Strength**: the synapse counts along it, multiplied.
4. **Input share** at each hop.
5. **Paths .csv**.
6. **Clear selection** (or <kbd>Esc</kbd>).
</div>

??? note "More"
    **Intermediate nodes**, the strip at the right edge, lists the cells the paths pass through. The tab
    follows Graffinity (Kerzner et al., EuroVis 2017).

**Next level:** [Check a cell's skeleton](../advanced/skeleton-check.md)

<small>Walked through on release 2.207.0, 2026-12-18.</small>
