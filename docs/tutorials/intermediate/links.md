# Links between annotations

*Intermediate, 2 of 4.* A cell's annotations are joined by **links**; the links are its skeleton.

## See the links

<div class="step" markdown>
![Key 2: the skeleton through the rings](../img/links-key2.webp){ width="628" }

Press <kbd>2</kbd>.

1. A **link**: a line from one annotation's center to the next.
2. An **annotation**.
</div>

<div class="step" markdown>
![Key 1: the skeleton alone](../img/links-key1.webp){ width="600" }

1. <kbd>1</kbd>: the skeleton alone. <kbd>3</kbd> brings the surface back.
</div>

??? note "More: branches, tips and mistakes"
    An annotation linked to three or more others is a branch; linked to one, a tip. A loop, an unlinked
    piece or a long jump is a mistake to fix in Viking: [Check a cell's skeleton](../advanced/skeleton-check.md)
    finds them.

## One cell's skeleton

<div class="step" markdown>
![The Skeleton section of c1178's settings](../img/links-skeleton.webp){ width="344" }

Open the cell's row, then **Skeleton**.

1. **Show skeleton**.
2. **Through the surface**: draw it over an opaque surface.
3. Its color, width and opacity.
</div>

## Walk the links

Choose an annotation ([Choose an annotation](select-annotation.md)), then <kbd>↑</kbd> / <kbd>↓</kbd>:
the marker steps along the links, one press at a time.

## The annotations as a table

<div class="step" markdown>
![The Annotations tab for c1178](../img/links-table.webp){ width="720" }

1. **Neuron**: which cell.
2. **Cell body only**: leave out its synapses' annotations.
3. Find one Location ID.
4. **off edge**: Viking's mark where the cell leaves the volume.
5. **terminal**: a real end.
</div>

<div class="step" markdown>
![A row's right-click menu](../img/links-table-menu.webp){ width="336" }

1. Right-click a row: **Show location on render** flies the 3D view there.
</div>

## Synapses: links to other cells

<div class="step" markdown>
![The Synapses section](../img/links-synapses.webp){ width="344" }

1. **Show synapses**.
2. Each type: shape, size, color, opacity. The number is its count.
</div>

<div class="step" markdown>
![c1178 with its synapses](../img/links-synapses-view.webp){ width="640" }

1. Each synapse is a marker in its type's color.
</div>

Who is on the other side? [The Network tab](network.md).

**Next:** [The Network tab: a cell's partners](network.md)

<small>Walked through on release 2.199.0, 2026-12-18.</small>
