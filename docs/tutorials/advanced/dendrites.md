# Dendritic length, branching and field shape

*Advanced, 3 of 4.* How long the tree is, how it branches, how big its field. Run the
[Skeleton check](skeleton-check.md) first.

## The Morphology card

<div class="step" markdown>
![The Morphology card for c1178](../img/morph-card.webp){ width="448" }

Hover any name for its definition.

1. **Total cable length**: every link, straight in 3-D, summed.
2. **Dendritic length**: without the links inside the soma.
3. **Dendritic field area**: the hull seen from above.
4. **Branch points / tips**.
</div>

??? note "More: which length to report"
    **Dendritic length, in plane** leaves out the small Z jumps between sections: the conservative figure
    across volumes. **Cable length from the rims** leaves out the part of each first link inside the wide
    profile it leaves. **How these are computed** under the card defines them all.

## Branches and field shape

<div class="step" markdown>
![The Branches card's controls and summary](../img/br-controls.webp){ width="760" }

1. **Sholl**: circles in the section plane, or spheres in 3-D.
2. **every** µm.
3. **Axon starts at**: a Location ID; it and beyond are left out.
4. **Use chosen**: the annotation you triple-clicked.
5. Soma, primary dendrites, branch order, tips, field.
</div>

<div class="steps-row" markdown>
<div class="step" markdown>
![The Sholl curve](../img/br-sholl.webp){ width="615" }

Crossings at each distance from the soma.
</div>
<div class="step" markdown>
![From above, by branch order](../img/br-topdown.webp){ width="615" }

Each segment colored by its branch order; the field's hull dashed.
</div>
</div>

Under the figures: primary dendrites, segments by order, synapse fields. **Segments .csv** and **Every
table .xlsx** download them.

## Export

<div class="step" markdown>
![The Export card](../img/exp-card.webp){ width="490" }

1. **.swc**: the skeleton, for NEURON, neuTube or the Allen tools.
2. Meshes: **.obj**, **.stl**, **.ply**, **.glb**, **.dae**.
3. **.hoc** for NEURON, with its synapses by section.
4. **Data snapshot**: the cell in one zip.
</div>

**Next:** [Compare groups of cells: statistics](statistics.md)

<small>Walked through on release 2.199.0, 2026-12-18.</small>
