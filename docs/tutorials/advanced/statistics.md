# Compare groups of cells: statistics

*Advanced, 4 of 4.* Put loaded cells into groups (ON parasol, smooth monostratified, …), see every measure
per group, and test whether the groups differ. The **cell** is the unit: *n* counts cells, never synapses.

## 1. Load the cells

Load every cell you want to compare, from any volume (see
[Choose a volume and load a cell](../basics/load-a-cell.md)). To keep the computer quick, press
<kbd>1</kbd> in the 3D render before loading many cells: with only the skeleton shown, no surfaces are
built, and the measurements need none.

## 2. The Loaded cells card

With two or more cells loaded, the **Analyses** tab's **Loaded cells** card lists them all, every volume
together, with the Morphology numbers as columns (see [Dendritic length](dendrites.md)). Click a heading to
sort, and hover it for its definition. **Download .csv** writes the table for a spreadsheet.

![The Loaded cells card: eight Inferior Monkey cells, each given a group](../img/adv-loaded-cells.webp)

**Type a group** in each cell's **Group** box. The same name puts cells together; a cell left blank is left
out of the tests. Here: three ipRGCs, two midget bipolar cells and two ON parasols. The groups are kept in
your browser.

**Rows: each group** shows one row per group instead, each number as mean ± SD (hover for n and CV).

## 3. Compare groups

Open **Compare groups** under the table (or press **Compare groups** in the index).

![Compare groups: the measures ticked, the tests table and the groups table](../img/adv-compare-groups.webp)

1. **Group by**: **my groups** (the Group column), **label** (each Viking label as written), **volume**, or
   **class** (each label through the label map of the Input composition card: GC, AC, BC, …).
2. **Measures**: tick the numbers to compare. **Composition shares** adds each cell's share of inputs from
   each partner class.
3. **Test**:
    - **Mann–Whitney U** (the default): does one group tend to be larger? It assumes nothing about the
      distribution.
    - **Welch's t**: do the means differ? It does not assume equal spread.
    - **Kolmogorov–Smirnov**: do the distributions differ in any way?
    - With three or more groups, **Kruskal–Wallis** comes first, then each pair.

### Reading the tests table

| Column | Meaning |
|---|---|
| **n** | cells in each group |
| **Statistic**, **p** | the test's statistic and its p |
| **p (Holm)** | p adjusted for testing several measures and pairs at once. Read this one. A row whose Holm p is under 0.05 is bold |
| **Effect size [95 % CI]** | Cliff's δ (−1 to 1) for Mann–Whitney, Hedges' g for Welch's t, D for Kolmogorov–Smirnov, ε² for Kruskal–Wallis; the interval from 10,000 bootstrap resamples |
| **Difference A − B** | the difference of medians or means, with its interval |

The **groups table** under it gives each group's n, mean ± SD, CV, median and quartiles, and the 95 %
interval of its mean.

!!! warning "Small groups"
    A group of fewer than 3 cells gets no interval, and a warning says its tests have little power. In the
    picture, every ipRGC is larger than every midget bipolar cell (Cliff's δ = 1), yet Mann–Whitney's p is
    0.2: with 3 against 2 cells, no p can be smaller. Report the effect size and its interval with p.

### Downloads

- **Tests .csv**, **Groups .csv** and **Both .xlsx** (with an About sheet defining every test).
- **Summary .xlsx**: every measure per group, as a paper prints it (*By group*), the full summary with SEM,
  range and the cells, and a sheet per cell. **By group .csv** is its first sheet.

## 4. Other comparisons

- **Synapse distance** has its own **Compare groups**: it tests the synapse groups of one cell against each
  other (here the synapse is the unit).
- **Connectivity by type**, **Gap-junction coupling**, **Motifs** and **Mosaic** (index: **Loaded cells**)
  compare the loaded cells' wiring and spacing. Hover each index button for the question it answers; the
  [User guide](../../user-guide.md#analyses) explains each.

From Python, the same tests run on the Loaded cells .csv: see *Compare groups* in the
[User guide](../../user-guide.md#compare-groups).

**You have finished the tutorials.** The [User guide](../../user-guide.md) covers everything else, tab by
tab.

<small>Walked through on release 2.199.0, 2026-12-18.</small>
