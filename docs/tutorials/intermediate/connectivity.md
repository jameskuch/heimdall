# The Connectivity tab: paths through the circuit

*Intermediate, 4 of 4.* The Network tab shows one step out from a cell. The Connectivity tab follows
synapses **several steps**, and answers *which cells connect to which, by how many paths, and through
whom*. It follows Graffinity (Kerzner et al., EuroVis 2017).

## 1. Ask the question

Open the **Connectivity** tab. The **Query** panel at the top holds the question:

![The Query panel: Inferior Monkey, Upstream, 2 hops, the loaded cells as anchors](../img/inter-connectivity-query.webp)

| Field | Meaning |
|---|---|
| **Volume** | The volume to search |
| **Direction** | **Downstream**: the loaded cells are the starts, and paths follow their outputs. **Upstream**: the loaded cells are the ends, and paths walk back through their inputs (the question to ask of a ganglion cell, whose synapses are all inputs) |
| **Path length** | 1 to 4 hops. **Include shorter paths** keeps paths that arrive in fewer |
| **Anchors** | The loaded cells, or every cell whose label matches a pattern such as `CBb.*` |
| **The template row** | One box per cell along the path (a label pattern) and one per hop (a synapse type such as `ConvPre` or `RibbonPre`). Empty means anything |
| **Input shares** | Also fetches each cell's inputs, so each hop shows its share of what that cell receives |

Press **Run query**. Each hop asks Viking for the links of every cell reached so far, so a first query can
take a minute or more; the server keeps what it fetched, and the same query again is quick. Here, upstream
two hops from c1178 took about three minutes the first time.

## 2. Read the matrix

When the query answers, its panel folds to one line, and the **connectivity matrix** fills the tab: one row
for each start cell, one column for each end cell, and in each square the paths between them.

![The matrix: inputs to c1178 two synapses away](../img/inter-connectivity-matrix.webp)

- **Metric** chooses what a square counts: the number of paths, the shortest path's length, the synapses
  on them, or the **path strength** (the product of the synapse counts along each path, summed).
- **Group rows by label** merges every cell with the same label (all *DB4 BC*s into one row), with **▸** to
  open the group. The legend under the matrix shows the color steps.

![Rows grouped by label: seven DB4 bipolar cells reach c1178 by 10 two-hop paths](../img/inter-connectivity-grouped.webp)
- **Order** sorts by label or by totals. **Bins**, **Max** and **Scale** set the color steps, and
  **Matrix .csv** downloads the matrix as drawn; where the row is too narrow they are under **⋯**.

## 3. Follow the paths

**Click a square** to list its paths in the **Paths** panel at the bottom:

![The paths from c22509 (DB4 BC) to c1178: through two diffuse amacrine cells](../img/inter-connectivity-paths.webp)

Each row is one sequence of cells, with its **Hops**, **Freq** (how many combinations of synapse types
join them), **Strength** and **Input share** at each hop. **▸** opens a row to its synapse types and then to
the Structure IDs of every synapse, so each link can be checked in Viking. Every cell ID is a button that
puts it in the Load box. **Paths .csv** downloads the list.

The **Intermediate nodes** strip at the right edge lists the cells the paths pass through: the hubs of the
question. **Clear selection** or Esc unpins a square.

**Next level:** [Check a cell's skeleton](../advanced/skeleton-check.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
