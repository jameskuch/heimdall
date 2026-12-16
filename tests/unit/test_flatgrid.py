"""The flattened IPL's grid (sbfsem.core.flatgrid, the volume-alignment plan's stage 3).

The cases below are also kept in tests/fixtures/flatgrid_cases.json, which
tests/js/test_flatgrid.mjs holds the browser's twin (static/js/flatgrid.js) to.
After changing the math, write them again with

    python tests/unit/test_flatgrid.py --write
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import numpy as np
import pytest

from sbfsem.core.flatgrid import (
    GRID_MAX,
    MIN_GAP_FRACTION,
    OFFSET_MAX_UM,
    FlatGrid,
    FlatGridError,
    clean_grids,
    grid_for,
)

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "flatgrid_cases.json"


def _rows(nx, ny, fn):
    return [[round(fn(i, j), 2) for i in range(nx)] for j in range(ny)]


#: Grids every case is drawn with: none moved, all moved alike, a varied 3 × 4, a 2 × 2, and one
#: whose sheets close under warp.
GRIDS = {
    "zero": {"nx": 4, "ny": 4, "x_um": [0.0, 30.0], "y_um": [0.0, 30.0],
             "inl_um": _rows(4, 4, lambda i, j: 0.0), "gcl_um": _rows(4, 4, lambda i, j: 0.0)},
    "uniform": {"nx": 3, "ny": 3, "x_um": [-10.0, 10.0], "y_um": [-10.0, 10.0],
                "inl_um": _rows(3, 3, lambda i, j: 2.5), "gcl_um": _rows(3, 3, lambda i, j: 2.5)},
    "varied": {"nx": 3, "ny": 4, "x_um": [100.0, 160.0], "y_um": [-40.0, 50.0],
               "inl_um": _rows(3, 4, lambda i, j: 1.5 * i - 0.75 * j),
               "gcl_um": _rows(3, 4, lambda i, j: -2.0 + 0.5 * i * j)},
    "corner": {"nx": 2, "ny": 2, "x_um": [0.0, 1.0], "y_um": [0.0, 2.0],
               "inl_um": [[0.0, 4.0], [0.0, 0.0]], "gcl_um": [[-3.0, 0.0], [0.0, 6.0]]},
    # The INL raised to within 2 µm of a warp's GCL: refused under warp, not under tilt.
    "closing": {"nx": 2, "ny": 3, "x_um": [0.0, 20.0], "y_um": [0.0, 20.0],
                "inl_um": [[0.0, 0.0], [28.0, 0.0], [0.0, 0.0]], "gcl_um": [[0.0, 0.0], [0.0, 0.0], [0.0, 0.0]]},
}

#: The flat GCL sheet's height each grid is drawn over: a warp's thickness, and a tilt's GCL
#: plane under the INL (Inferior Monkey's, 2.124.0).
SHEETS = {"warp": 30.0, "tilt": -27.46}

#: Points (µm, flattened): inside and outside the lattice, between, on and beyond both sheets.
POINTS = [
    [0.0, 0.0, 0.0], [15.0, 15.0, 15.0], [130.0, 5.0, 12.0], [130.0, 5.0, -12.0], [101.0, -39.0, 45.0],
    [175.0, 80.0, 31.0], [50.0, -100.0, -30.0], [0.5, 1.0, 7.5], [0.25, 1.5, -5.0], [3.0, 3.0, 1e3],
]


def _cases() -> list[dict]:
    out = []
    for name, raw in GRIDS.items():
        grid = FlatGrid.from_dict(raw)
        for way, gcl in SHEETS.items():
            moved = grid.apply(POINTS, gcl)
            try:
                grid.check_gap(gcl)
                gap_ok = True
            except FlatGridError:
                gap_ok = False
            out.append({"name": f"{name}-{way}", "grid": grid.as_dict(), "gcl_z_um": gcl,
                        "points": POINTS, "moved": moved.tolist(), "gap_ok": gap_ok})
    return out


def test_zero_grid_moves_nothing():
    grid = FlatGrid.from_dict(GRIDS["zero"])
    assert grid.is_zero
    np.testing.assert_array_equal(grid.apply(POINTS, 30.0), np.asarray(POINTS, dtype=float))


def test_uniform_offsets_shift_every_point_alike():
    grid = FlatGrid.from_dict(GRIDS["uniform"])
    moved = grid.apply(POINTS, 30.0)
    np.testing.assert_allclose(moved[:, 2] - np.asarray(POINTS)[:, 2], 2.5)
    np.testing.assert_array_equal(moved[:, :2], np.asarray(POINTS)[:, :2])


def test_the_sheets_move_by_their_offsets_and_z_between_them_stretches():
    raw = {"nx": 2, "ny": 2, "x_um": [0.0, 10.0], "y_um": [0.0, 10.0],
           "inl_um": [[1.0, 1.0], [1.0, 1.0]], "gcl_um": [[4.0, 4.0], [4.0, 4.0]]}
    grid = FlatGrid.from_dict(raw)
    z = np.array([-5.0, 0.0, 10.0, 20.0, 30.0, 40.0])
    pts = np.column_stack([np.full(6, 5.0), np.full(6, 5.0), z])
    moved = grid.apply(pts, 20.0)[:, 2]
    # Below the INL shifted by 1; the INL at 0 to 1; midway 10 to 10 + 1 + 3 * 0.5; the GCL at
    # 20 to 24; above it shifted by 4.
    np.testing.assert_allclose(moved, [-4.0, 1.0, 12.5, 24.0, 34.0, 44.0])


def test_a_tilts_gcl_below_the_inl_stretches_the_same_way():
    raw = {"nx": 2, "ny": 2, "x_um": [0.0, 10.0], "y_um": [0.0, 10.0],
           "inl_um": [[0.0, 0.0], [0.0, 0.0]], "gcl_um": [[-2.0, -2.0], [-2.0, -2.0]]}
    moved = FlatGrid.from_dict(raw).apply([[5.0, 5.0, -10.0], [5.0, 5.0, -20.0], [5.0, 5.0, 3.0]], -20.0)[:, 2]
    np.testing.assert_allclose(moved, [-11.0, -22.0, 3.0])


def test_offsets_are_bilinear_and_clamped_to_the_lattice_edge():
    grid = FlatGrid.from_dict(GRIDS["corner"])
    d_inl, d_gcl = grid.offsets([0.5, -3.0, 9.0], [1.0, -3.0, 9.0])
    np.testing.assert_allclose(d_inl, [1.0, 0.0, 0.0])
    np.testing.assert_allclose(d_gcl, [0.75, -3.0, 6.0])


def test_nan_z_stays_nan():
    grid = FlatGrid.from_dict(GRIDS["uniform"])
    moved = grid.apply([[0.0, 0.0, math.nan], [math.nan, 0.0, 1.0]], 30.0)
    assert math.isnan(moved[0, 2])
    assert moved[1, 2] == pytest.approx(3.5)


def test_a_grid_that_closes_the_gap_is_refused():
    raw = {"nx": 2, "ny": 2, "x_um": [0.0, 1.0], "y_um": [0.0, 1.0],
           "inl_um": [[0.0, 0.0], [0.0, 28.0]], "gcl_um": [[0.0, 0.0], [0.0, 0.0]]}
    grid = FlatGrid.from_dict(raw)
    with pytest.raises(FlatGridError, match="point 2, 2"):
        grid.check_gap(30.0)
    # Under a GCL below the INL the same offsets open the gap.
    grid.check_gap(-30.0)
    edge = {**raw, "inl_um": [[0.0, 0.0], [0.0, 30.0 * (1 - MIN_GAP_FRACTION)]]}
    FlatGrid.from_dict(edge).check_gap(30.0)


@pytest.mark.parametrize("bad, words", [
    ({**GRIDS["zero"], "nx": 1}, "nx takes 2"),
    ({**GRIDS["zero"], "ny": GRID_MAX + 1}, "ny takes 2"),
    ({**GRIDS["zero"], "nx": 4.5}, "whole number"),
    ({**GRIDS["zero"], "nx": True}, "whole number"),
    ({**GRIDS["zero"], "x_um": [5.0, 5.0]}, "low to high"),
    ({**GRIDS["zero"], "y_um": [0.0, math.inf]}, "finite"),
    ({**GRIDS["zero"], "inl_um": [[0.0] * 4] * 3}, "4 rows of 4"),
    ({**GRIDS["zero"], "gcl_um": [[0.0] * 4] * 3 + [[0.0, 0.0, 0.0, OFFSET_MAX_UM + 1]]}, "at most"),
    ({**GRIDS["zero"], "gcl_um": [[0.0] * 4] * 3 + [[0.0, 0.0, 0.0, "1"]]}, "a number"),
    ({**GRIDS["zero"], "extra": 1}, "has no extra"),
    ([1, 2], "an object"),
])
def test_bad_grids_are_refused_with_the_reason(bad, words):
    with pytest.raises(FlatGridError, match=words):
        FlatGrid.from_dict(bad)


def test_offsets_are_kept_to_a_hundredth_of_a_micron():
    raw = {**GRIDS["zero"], "inl_um": _rows(4, 4, lambda i, j: 0.0)}
    raw["inl_um"][1][2] = 1.23456
    raw["gcl_um"] = [[-0.001] * 4 for _ in range(4)]
    kept = FlatGrid.from_dict(raw).as_dict()
    assert kept["inl_um"][1][2] == 1.23
    assert kept["gcl_um"][0][0] == 0.0
    assert math.copysign(1.0, kept["gcl_um"][0][0]) == 1.0


def test_the_setting_keeps_a_grid_per_way():
    assert clean_grids(None) is None
    assert clean_grids({}) is None
    assert clean_grids({"tilt": None}) is None
    kept = clean_grids({"warp": GRIDS["varied"]})
    assert set(kept) == {"warp"}
    assert grid_for(kept, "warp").nx == 3
    assert grid_for(kept, "tilt") is None
    with pytest.raises(FlatGridError, match="not column"):
        clean_grids({"column": GRIDS["zero"]})
    with pytest.raises(FlatGridError, match="tilt grid: nx"):
        clean_grids({"tilt": {**GRIDS["zero"], "nx": 30}})
    with pytest.raises(FlatGridError, match="way: grid"):
        clean_grids([GRIDS["zero"]])


def test_blank_grids_are_zero():
    grid = FlatGrid.blank(5, 3, (0, 10), (-2, 2))
    assert grid.is_zero and grid.inl_um.shape == (3, 5)


def test_the_fixture_has_a_closed_gap():
    assert [c["gap_ok"] for c in _cases() if c["name"].startswith("closing")] == [False, True]


def test_fixture_matches():
    assert FIXTURE.exists(), "run: python tests/unit/test_flatgrid.py --write"
    kept = json.loads(FIXTURE.read_text(encoding="utf-8"))
    made = _cases()
    assert [c["name"] for c in kept] == [c["name"] for c in made]
    for k, m in zip(kept, made, strict=True):
        assert k["grid"] == m["grid"], k["name"]
        assert k["gap_ok"] == m["gap_ok"], k["name"]
        np.testing.assert_allclose(np.asarray(k["moved"], dtype=float), np.asarray(m["moved"], dtype=float),
                                   rtol=0, atol=1e-9, err_msg=k["name"])


if __name__ == "__main__":
    if "--write" in sys.argv:
        FIXTURE.write_text(json.dumps(_cases(), indent=1) + "\n", encoding="utf-8")
        print(f"wrote {FIXTURE}")
