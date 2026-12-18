# Dendritic length, branching and field shape

*Advanced, 3 of 4.* How long is the cell's dendritic tree, how does it branch, and how big and what shape is
its field? Two cards on the **Analyses** tab answer this: **Morphology** gives the numbers, and **Branches and
field shape** shows how they are made.

All of them follow the skeleton, so run the [Skeleton check](skeleton-check.md) first: an unlinked piece
is left out of every path from the soma, and a loop adds cable twice.

## The Morphology card

![The Morphology card for c1178](../img/adv-morphology.webp)

Hover any name for its definition; **How these are computed** under the card spells them all out. The ones
asked about most:

| Number | What it is |
|---|---|
| **Total cable length** | Every link between two linked annotations, as a straight line in 3-D, summed: the skeleton the SWC export writes |
| **Cable length from the rims** | Total cable length without the part of each thin process's first link that runs inside the wide profile it leaves (a *spoke*); the amount taken off is in brackets |
| **Dendritic length** | Total cable length without the links inside the soma |
| **Dendritic length, in plane** | The same in X and Y only. Small jumps in Z between sections are not cable, so this is the conservative figure for comparing cells across volumes |
| **Longest path from soma** | The longest route along the skeleton from the soma to any annotation |
| **Branch points / tips** | Annotations linked to more than two others / to exactly one |
| **Dendritic field area**, **Equivalent diameter** | The convex hull of the annotations seen from above, and the diameter of a circle of the same area |
| **Field elongation** | The hull's major diameter over its minor (1 is round) |
| **Sholl peak** | The most crossings of circles 5 µm apart around the soma, and where |
| **Synapses per 100 µm** | Inputs and outputs on the dendrites per 100 µm of dendritic cable |
| **Fragments** | How many pieces the annotations form; more than one means unlinked parts |
| **Unfinished branches** | Ends with at most one link that are not marked Terminal in Viking |

All lengths follow the centerline as annotated, with no smoothing.

## The Branches and field shape card

![The Branches and field shape card for c1178: the summary, the Sholl curve, and the branches seen from above colored by branch order](../img/adv-branches.webp)

The card cuts the skeleton into **segments** between the soma, branch points and tips, and measures them.

- **Soma**: the largest annotation's diameters and the volume of the soma's stack of sections.
- **Primary dendrites**: the processes leaving the soma, each with its diameter 0.5 to 1.5 µm out, its
  segments, tips, cable and highest branch order. The table names each one's first annotation, to check.
- **Branch order** counts from the soma (1 for a primary dendrite's first segment, one more past each
  branch point); **Strahler** order counts from the tips.
- **Tips**: how each branch ends: *Terminal* or *OffEdge* as marked in Viking, *open* (unmarked), or at a
  *loop*.
- **Sholl**: crossings of circles around the soma, every **5** µm by default. **Sholl** chooses circles in
  the section plane (the retina seen en face) or spheres in 3-D, and **every** the step.
- **Dendritic field** and **Field shape**: the hull's area and diameter, and its ellipse.
- **Not reached**: annotations and cable the soma cannot reach (unlinked pieces).

The figures: the Sholl curve; the skeleton seen from above, each segment colored by its order, with the
field's hull dashed; and segment length by order. The tables below give the primary dendrites, the segments
by order, the synapse fields, and every segment. **Segments .csv** and **Every table .xlsx** download them.

### Leave the axon out

For a cell with an axon, type the Location ID of the axon's first annotation past the soma in **Axon starts
at**, or triple-click it in the 3D view and press **Use chosen**. That annotation and everything beyond it
is left out of the summary, the Sholl count, the field and the Morphology card's field numbers, and drawn
gray from above. The app remembers it for that cell in your browser.

## Diameter along the dendrites

The **Dendrite diameter** card (button **Diameter** in the index) plots the mean diameter of the cell's
annotations in 5 µm bins of distance from the soma.

## Exporting the skeleton

The **Export** card downloads the cell as **.swc** (the skeleton, for NEURON, neuTube or the Allen tools),
mesh files (**.obj**, **.stl**, **.ply**, **.glb**, **.dae**), **.json**, a NEURON **.hoc** with its synapses
by section, and a **data snapshot** of the cell in one zip.

**Next:** [Compare groups of cells: statistics](statistics.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
