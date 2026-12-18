# Synapse analyses: distance, density and inputs

*Advanced, 2 of 4.* Three questions about a cell's synapses, each answered by a card on the
**Analyses** tab:

- **Synapse distance**: how far is each synapse from the soma, or from a branch point you choose?
- **Synapse density and direction**: how many synapses per µm of dendrite, where along the dendrites,
  and do they lean one way from the soma?
- **Input composition**: what kinds of cells do the inputs come from?

!!! tip "Check the skeleton first"
    Distances and densities follow the skeleton. A synapse on an unlinked piece has no path to the
    soma, and a loop doubles a stretch of cable. Run the [Skeleton check](skeleton-check.md) first.

## Getting to the cards

Open the **Analyses** tab (or right-click a cell and choose **Analysis ▸ Analyses**). **Cell** at the top
names the cell the tab describes. Choose another there or click it in the cell list. The index under it has
a button for every card; a click opens that card and scrolls to it.

![The top of the Analyses tab for c1178: the Cell box, the index, and the first cards](../img/adv-analyses-top.webp)

The cards in **This cell** describe the focused cell; those in **Loaded cells** describe every loaded cell.
Every card has **⧉** to move it into a window of its own, which follows the focused cell.

## Synapse distance

![The Synapse distance card for c1178: a box plot by synapse type, the cell from above with its synapses, and the table](../img/adv-synapse-distance.webp)

1. **From** sets the point every distance is measured from:
    - **Soma**: the cell's largest annotation.
    - **First branch point**: the first annotation outside the soma where the arbor holding the most synapses
      splits into branches of at least **Branch ≥** µm. The line under the controls names it.
    - **Location ID…**: any annotation of the cell. Type its ID, or triple-click it in the 3D view and press
      **Use chosen**.
2. **Measure** chooses the distance:
    - **Along the skeleton, smoothed** (the default): the path along the links, with the sideways jitter
      between sections averaged out.
    - **Along the skeleton**: the raw path, MATLAB's `getSynapseSomaPathLength`.
    - **Radial, in the section plane**: a straight line in X and Y (as in Patterson et al. 2022).
    - **Straight line, 3-D**.

    For a figure, use the smoothed path or the radial distance, and say which.
3. **Group by** splits the synapses: by synapse type (as here), partner class, partner cell, or your own
   groups.

The box plot shows every synapse as a dot; the view from above shows where each sits on the cell, with the
soma and the point measured from. The table gives each group's n, median, quartiles and range. Under it:
**Table .csv** / **.xlsx** (every synapse, with all four distances), and the figures as PNG, PDF or SVG.
**Compare groups** tests the groups against each other (see [Statistics](statistics.md)).

## Synapse density and direction

![The density card for c1178: inputs per 100 µm of dendrite by partner class, and density along the path from the soma](../img/adv-density.webp)

- **Side** (inputs or outputs) and **Group by** are the same as Input composition's.
- Each synapse is placed on the nearest link and counted **on the soma**, **on the axon** or **on the
  dendrites**. **Per 100 µm of dendrite** is the dendrites' count over the dendritic cable.
- **By distance** plots the dendritic cable in each bin of path distance from the soma, and each group's
  density there. **By depth** does the same by depth in the inner plexiform layer.
- **The map** shows the cable and the synapses from above, smoothed.
- **Directions from this cell's soma**: each synapse's angle in the section plane, a polar histogram per
  group with its mean direction (red arrow), and the **Rayleigh test** of whether the directions lean one
  way. The dashed outline is what synapses spread evenly along the dendrites would give.

![Directions of c1178's inputs from its soma: all synapses, amacrine (AC) and bipolar (BC) inputs, each with n and the Rayleigh p](../img/adv-direction.webp)

To say where an axon starts (so it is left out of the dendrites), use **Axon starts at** on the Branches
card (next tutorial).

## Input composition

![Input composition for c1178: inputs by partner class](../img/adv-composition.webp)

- **Inputs** are the synapses onto the cell, **Outputs** the ones it makes, and **Other contacts** gap
  junctions, touches and adherens junctions.
- **Group by**: **Partner class** (GC, AC, BC, HC or PR, read from the partner's Viking label),
  **Partner label**, **Partner cell**, **Synapse type**, **IPL stratum** or your own groups.
- Each table gives the contacts (a synapse counted once per partner), **% of all** and **% of
  identified** (of the contacts whose partner has a class), the partner cells and the synapse types.
- *(no label)* counts partners with no Viking label; *(not linked)* synapses linked to no partner in Viking.
  When many partners are unlabeled, as here, read **% of identified** with care: it is 40 of 233 contacts.
- **Partner labels and their classes** is the label map. Give a label a class (*DB4 BC* is BC) and it
  counts from then on, in every card that groups by class. The map is kept in your browser, per volume.
- **Table .csv** / **.xlsx** and the bar and pie charts (PNG, SVG) download it.

**Next:** [Dendritic length, branching and field shape](dendrites.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
