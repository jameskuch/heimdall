"""The parts of a cell (sbfsem.analysis.parts): its soma, thick and thin
annotations, on the branch tests' cell and on one with no soma."""

from __future__ import annotations

import pytest

from sbfsem.analysis import parts as P
from tests.unit.test_branches import CELL, _neuron


def test_the_soma_is_the_stack_and_the_rest_split_at_twice_the_median():
    parts = P.cell_parts(_neuron())
    # The soma: 1 (5.0 µm) and the two sections linked above and below it, as soma_of has it.
    assert parts.soma == [1, 2, 3]
    assert parts.soma_radius_um == pytest.approx(5.0)
    # The rest: 1.0, 0.5, 1.0, 0.8, 0.5, 0.4, 0.5, 0.4, 1.0, 0.6, 0.5, 0.4, 0.3, 0.3; median 0.5.
    assert parts.auto_thick_um == pytest.approx(1.0)
    assert parts.thick_um == pytest.approx(1.0)
    assert parts.thick == [4, 10, 20]
    assert set(parts.thin) == set(CELL) - {1, 2, 3, 4, 10, 20}


def test_a_synapse_annotation_has_no_part():
    parts = P.cell_parts(_neuron())
    every = set(parts.soma) | set(parts.thick) | set(parts.thin)
    assert every == set(CELL)
    assert not every & {5001, 5002, 5003, 5004}


def test_a_threshold_given_is_used_and_the_automatic_one_still_reported():
    parts = P.cell_parts(_neuron(), thick_um=0.6)
    assert parts.thick_um == pytest.approx(0.6)
    assert parts.auto_thick_um == pytest.approx(1.0)
    assert parts.thick == [4, 10, 11, 20, 21]
    out = parts.to_dict()
    assert out["counts"] == {"soma": 3, "thick": 5, "thin": len(CELL) - 8}


def test_a_cell_whose_widest_annotation_is_under_the_soma_scale_has_no_soma():
    thin = {k: (x, y, z, min(r, 1.2)) for k, (x, y, z, r) in CELL.items()}
    parts = P.cell_parts(_neuron(cell=thin))
    assert parts.soma == []
    assert parts.soma_radius_um is None
    assert len(parts.thick) + len(parts.thin) == len(CELL)


def test_the_automatic_threshold_is_rounded_and_never_zero():
    assert P.auto_thick_um([0.26, 0.27, 0.28]) == pytest.approx(0.55)
    assert P.auto_thick_um([]) == pytest.approx(P.THICK_STEP_UM)
    assert P.auto_thick_um([0.0, 0.0]) == pytest.approx(P.THICK_STEP_UM)
    assert pytest.approx(1.5) == P.SOMA_MIN_RADIUS_UM
