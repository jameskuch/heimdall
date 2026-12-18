# The Network tab: a cell's partners

*Intermediate, 3 of 4.* Draw the cells a loaded cell makes synapses with, as a graph.

## 1. Build the network

1. Load the cell (or cells) you are interested in. Here: Inferior Monkey c1178.
2. Open the **Network** tab.
3. Check the **Volume** in the toolbar along the bottom (one network per volume: cells of different
   volumes cannot be connected), and press **Build network**.

The app asks Viking for every synapse of the loaded cells and the cell on its other side, then draws the
graph:

![c1178's network: 158 neurons, 157 connections](../img/inter-network.webp)

- Each **circle** is a cell, named by its ID and Viking label. The loaded cells are outlined.
- Each **line** is the synapses between two cells. It is thicker for more synapses and colored by the
  synapse type with the most of them. Arrows point from the presynaptic cell to the postsynaptic cell.
- The toolbar says how many neurons and connections are drawn.

## 2. Find the strong connections

A busy graph is easier to read when weak connections are left out:

1. Press **⋯** at the right end of the toolbar.
2. Set **Min weight** to 3: only pairs joined by 3 or more synapses stay.
3. **Names** chooses ID, label or both.

![Min weight 3: 16 neurons, 15 connections, and the Link types legend](../img/inter-network-minweight.webp)

**Link types** under the graph lists every synapse type the build found, with its color and count:
**ConvPost** is a conventional synapse onto the loaded cell, **RibbonPost** a ribbon synapse onto it,
**…Pre** a synapse it makes. Untick a type to leave it out. Gap junctions and other links with no direction
are drawn dashed, without an arrowhead.

## 3. Explore

- **Hover** a circle for its ID, label and number of connections; hover a line for its synapses by type.
- **Click** a circle to put its ID in the Load box, so you can load a partner and walk outward one cell at
  a time.
- **Layout** switches the arrangement: force-directed, concentric, layered or simple geometric layouts.

Min weight, names and types redraw at once; only **Build network** asks Viking again.

**Next:** [The Connectivity tab: paths through the circuit](connectivity.md).

<small>Walked through on release 2.199.0, 2026-12-18.</small>
