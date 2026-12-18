# Synapse analyses: distance, density and inputs

*Advanced, 2 of 4.* Where a cell's synapses are, how dense, and from whom. Run the
[Skeleton check](skeleton-check.md) first: distances follow the skeleton.

## The Analyses tab

<div class="step" markdown>
![The top of the Analyses tab](../img/an-top.webp){ width="760" }

1. **Cell**: the cell the tab describes. A click in the cell list changes it too.
2. **This cell**: a button per card; a click opens it.
3. **Loaded cells**: cards about every loaded cell.
4. **Fold all** / **Open all**.
</div>

Every card has **⧉** to move it into a window of its own.

## Synapse distance

<div class="step" markdown>
![Synapse distance's controls](../img/sd-controls.webp){ width="760" }

1. **From**: the soma, the first branch point, or any Location ID.
2. **Measure**: along the skeleton (smoothed or raw), radial in the plane, or straight in 3-D.
3. **Group by**: synapse type, partner class, partner cell, your groups.
4. Only the synapses past the point.
</div>

<div class="steps-row" markdown>
<div class="step" markdown>
![The box plot](../img/sd-box.webp){ width="516" }

Each dot is a synapse.
</div>
<div class="step" markdown>
![From above](../img/sd-topdown.webp){ width="591" }

Where each sits on the cell; ▲ is the point measured from.
</div>
</div>

<div class="step" markdown>
![The table and downloads](../img/sd-table.webp){ width="760" }

1. Each group: n, median, quartiles, range. Click a color to change it.
2. **Table .csv**: every synapse, all four distances.
3. The figures as PNG, PDF or SVG.
4. **Compare groups**.
</div>

<div class="step" markdown>
![Compare groups open](../img/sd-compare.webp){ width="760" }

1. **Test**: Mann–Whitney U, Welch's t or Kolmogorov–Smirnov.
2. **p (Holm)**: read this one.
3. **Effect size** with its 95 % interval.
</div>

## Synapse density and direction

<div class="step" markdown>
![Density's controls](../img/dens-controls.webp){ width="760" }

1. **Side**: inputs, outputs, other contacts.
2. **Group by**.
3. **Directions from** this cell's soma, or each partner's.
4. Bins, map and direction settings.
</div>

<div class="step" markdown>
![Inputs per 100 µm of dendrite](../img/dens-table.webp){ width="760" }

1. Synapses **on the dendrites**, per 100 µm of dendritic cable.
2. On the soma, counted apart.
</div>

<div class="step" markdown>
![Density by path distance from the soma](../img/dens-distance.webp){ width="760" }

Top: the dendritic cable in each bin. Bottom: synapses per µm there.
</div>

<div class="step" markdown>
![Directions from the soma](../img/dens-direction.webp){ width="760" }

1. Each group's directions: the red arrow is the mean, the dashed outline what an even spread would give.
2. The **Rayleigh test**: a small p means they lean one way.
</div>

## Input composition

<div class="step" markdown>
![Input composition](../img/comp-top.webp){ width="760" }

1. **Group by**: partner class, label, cell, synapse type, IPL stratum.
2. Bars as a share of all, or of identified.
3. **% of all** contacts.
4. **% of identified**: of the partners with a class.
</div>

<div class="step" markdown>
![The label map](../img/comp-map.webp){ width="760" }

1. A label's class (here *dAC?* is AC). Type to change it.
2. **Your class** overrides what the label's words say.
3. **Copy map** to share it.
</div>

??? note "More: contacts and unlabeled partners"
    A synapse counts once per partner (a *contact*). *(no label)*: partners with no Viking label;
    *(not linked)*: synapses linked to no partner. With many unlabeled partners, read % of identified with
    care.

**Next:** [Dendritic length, branching and field shape](dendrites.md)

<small>Walked through on release 2.199.0, 2026-12-18.</small>
