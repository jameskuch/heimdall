"""What counts as a soma, one rule for every analysis that places a cell by its soma.

A cell's soma is its widest annotation when that is at least :data:`MIN_SOMA_UM` across;
a cell with no such annotation has no soma in the volume (it is a piece of dendrite, or
its body lies outside the imaged block).  The Completeness card (its tips leave the soma
out), the Synapse density card (a direction from a partner's soma), the Mosaic card (each
cell placed at its soma) and Advanced Find (the soma columns, Near a cell) all read this
value; before 2.191.0 each module kept its own copy.
"""
from __future__ import annotations

__all__ = ["MIN_SOMA_UM"]

#: A soma is at least this wide, µm.  On c10912's 41 starburst partners in Inferior
#: Monkey, the 7 with a soma are 7.8 to 9.6 µm across and the other 34 at most 2.0 µm.
MIN_SOMA_UM = 5.0
