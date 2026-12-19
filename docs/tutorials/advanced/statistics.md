# Compare groups of cells: statistics

*Advanced, 5 of 5.* Put cells into groups and test whether they differ. The **cell** is the unit.

Load the cells first, any volumes. Press <kbd>1</kbd> before: with only skeletons shown, no surfaces are
built.

## The Loaded cells card

<div class="step" markdown>
![The Loaded cells card: seven cells, each given a group](../img/st-cells.webp){ width="760" }

1. **Download .csv**.
2. **Rows**: each cell, or each group (mean ± SD).
3. **Group**: type a name. The same name puts cells together; blank is left out.
4. Click a heading to sort; hover it for its definition.
</div>

## Compare groups

<div class="step" markdown>
![Compare groups: the choices](../img/st-setup.webp){ width="760" }

1. **Group by**: my groups, label, volume or class.
2. Tick the **measures**.
3. **Summary .xlsx**: every measure per group, as a paper prints it.
4. **Test**: Mann–Whitney U (default), Welch's t, Kolmogorov–Smirnov. Three groups or more: Kruskal–Wallis
   first.
</div>

<div class="step" markdown>
![The tests table](../img/st-tests.webp){ width="760" }

1. **p (Holm)**: adjusted for many tests. Read this one.
2. **Effect size** and its 95 % interval (bootstrap).
3. **Difference A − B**.
</div>

!!! warning "Small groups"
    Fewer than 3 cells: no interval, and a warning. Here every ipRGC is larger than every midget bipolar
    cell (Cliff's δ = 1), yet p is 0.2: 3 against 2 cells cannot give less. Report the effect size.

<div class="step" markdown>
![The groups table and downloads](../img/st-groups.webp){ width="760" }

1. Each group's mean ± SD.
2. The 95 % interval of the mean.
3. **Tests .csv**, **Groups .csv**.
4. **Both .xlsx**, with an About sheet defining every test.
</div>

??? note "More: other comparisons"
    **Synapse distance** has its own Compare groups (the synapse is the unit there). **Connectivity by
    type**, **Coupling**, **Motifs** and **Mosaic** compare the loaded cells' wiring and spacing: see the
    [User guide](../../user-guide.md#analyses).

**You have finished the tutorials.** The [User guide](../../user-guide.md) covers everything else.

<small>Walked through on release 2.207.0, 2026-12-18.</small>
