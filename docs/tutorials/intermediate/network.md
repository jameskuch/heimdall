# The Network tab: a cell's partners

*Intermediate, 3 of 4.* The cells a loaded cell makes synapses with, as a graph.

## Build it

<div class="step" markdown>
![The Network tab's toolbar](../img/net-tools.webp){ width="760" }

Load the cell (here c1178), open **Network**.

1. **Volume**: one network per volume.
2. **Build network**.
3. **Layout**: force, concentric, layered, circle, grid.
4. How many neurons and connections are drawn.
5. **⋯** more options.
</div>

<div class="step" markdown>
![c1178's network: 158 neurons, 157 connections](../img/net-graph.webp){ width="760" }

1. A **circle** is a cell (ID and label). The loaded cell is outlined.
2. A **line** is the synapses between two cells: thicker for more, colored by type, arrow from pre to post.
</div>

## Keep the strong connections

<div class="step" markdown>
![⋯ open](../img/net-more.webp){ width="219" }

1. **Min weight**: leave out pairs with fewer synapses.
2. **Names**: ID, label, or both.
</div>

<div class="step" markdown>
![Min weight 3](../img/net-min3.webp){ width="760" }

1. c1178 with its strongest partners.
2. 16 neurons, 15 connections.
3. **Link types**: untick a type to leave it out.
</div>

??? note "More: the types"
    **ConvPost** is a conventional synapse onto the loaded cell, **RibbonPost** a ribbon synapse onto it,
    **…Pre** one it makes. Gap junctions have no direction: dashed, no arrowhead.

## Explore

<div class="step" markdown>
![Hovering a partner](../img/net-hover.webp){ width="760" }

1. **Hover** a circle (or a line).
2. Its name and connections, here.
</div>

**Click** a circle to put its ID in the Load box. Only **Build network** asks Viking again.

**Next:** [The Connectivity tab: paths through the circuit](connectivity.md)

<small>Walked through on release 2.207.0, 2026-12-18.</small>
