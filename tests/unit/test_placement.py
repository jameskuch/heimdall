"""A volume's placement in the world frame (sbfsem.core.placement, track T1): the order of
the turns and the scale, the anchor, a mirroring scale, the kept form, and the cases the
browser's twin (static/js/placement.js) is held to.

After a deliberate change to the math, write the cases again with

    python tests/unit/test_placement.py --write

and tests/js/test_placement.mjs checks the browser against them.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pytest

from sbfsem.core.placement import IDENTITY, Placement, PlacementError, clean_placement

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "placement_cases.json"

#: Points every case maps: the origin, the unit axes and an off-axis point, µm.
POINTS = [[0.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0], [12.5, -7.25, 40.0]]

CASES = {
    "identity": {},
    "translation": {"t": [10.0, -20.0, 5.5]},
    "turn about x": {"r": [90.0, 0.0, 0.0]},
    "turn about y": {"r": [0.0, 90.0, 0.0]},
    "turn about z": {"r": [0.0, 0.0, 90.0]},
    "x then z": {"r": [90.0, 0.0, 90.0]},
    "three turns": {"r": [30.0, 45.0, 60.0]},
    "scale": {"s": [2.0, 1.0, 0.5]},
    "scale before turn": {"s": [1.0, 1.0, 3.0], "r": [90.0, 0.0, 0.0]},
    "anchor": {"anchor": [10.0, 20.0, 30.0], "r": [0.0, 0.0, 90.0], "s": [2.0, 2.0, 2.0], "t": [1.0, 2.0, 3.0]},
    "mirror z": {"s": [1.0, 1.0, -1.0]},
    "everything": {"t": [100.0, 0.0, -50.0], "r": [10.0, -20.0, 30.0], "s": [-1.0, 2.0, 1.0],
                   "anchor": [5.0, -5.0, 2.0]},
}


def _cases() -> list[dict]:
    out = []
    for name, raw in CASES.items():
        p = Placement.from_dict(raw)
        out.append({
            "name": name, "placement": raw, "matrix": p.as_dict()["matrix"],
            "determinant": p.determinant, "identity": p.is_identity, "scaled": p.scaled,
            "points": POINTS, "world": p.apply(POINTS).tolist(),
        })
    return out


# --- the order and the anchor -------------------------------------------------


def test_the_identity_moves_nothing_and_is_the_default():
    assert IDENTITY.is_identity and not IDENTITY.scaled and not IDENTITY.mirrors
    np.testing.assert_array_equal(IDENTITY.matrix(), np.eye(4))
    np.testing.assert_array_equal(IDENTITY.apply(POINTS), POINTS)
    # An anchor or a note alone moves nothing either.
    assert Placement(anchor=(5, 6, 7), note="pivot set").is_identity


def test_the_turns_are_about_x_then_y_then_z_about_the_fixed_axes():
    # x then z: (1, 0, 0) is untouched by x and goes to +y by z; reversed it would go to +z.
    p = Placement(r=(90, 0, 90))
    np.testing.assert_allclose(p.apply([1, 0, 0]), [0, 1, 0], atol=1e-12)
    np.testing.assert_allclose(p.apply([0, 1, 0]), [0, 0, 1], atol=1e-12)
    # A positive turn is counterclockwise looking down the axis (right-handed).
    np.testing.assert_allclose(Placement(r=(0, 0, 90)).apply([1, 0, 0]), [0, 1, 0], atol=1e-12)
    np.testing.assert_allclose(Placement(r=(90, 0, 0)).apply([0, 1, 0]), [0, 0, 1], atol=1e-12)
    np.testing.assert_allclose(Placement(r=(0, 90, 0)).apply([0, 0, 1]), [1, 0, 0], atol=1e-12)
    r = Placement(r=(30, 45, 60)).rotation()
    np.testing.assert_allclose(r @ r.T, np.eye(3), atol=1e-12)
    assert np.linalg.det(r) == pytest.approx(1.0)


def test_the_scale_comes_before_the_turn():
    # A volume three times as deep, turned 90° about x: its depth axis becomes −y, three times long.
    p = Placement(s=(1, 1, 3), r=(90, 0, 0))
    np.testing.assert_allclose(p.apply([0, 0, 1]), [0, -3, 0], atol=1e-12)
    np.testing.assert_allclose(p.apply([0, 1, 0]), [0, 0, 1], atol=1e-12)


def test_the_anchor_stays_put_and_the_translation_follows():
    p = Placement(anchor=(10, 20, 30), r=(0, 0, 90), s=(2, 2, 2), t=(1, 2, 3))
    np.testing.assert_allclose(p.apply([10, 20, 30]), [11, 22, 33], atol=1e-12)
    # One µm along x from the anchor: twice as long, turned to +y.
    np.testing.assert_allclose(p.apply([11, 20, 30]), [11, 24, 33], atol=1e-12)
    m = p.matrix()
    np.testing.assert_allclose(m @ [11, 20, 30, 1], [11, 24, 33, 1], atol=1e-12)


def test_a_mirror_has_a_negative_determinant_and_two_mirrors_do_not():
    assert Placement(s=(1, 1, -1)).mirrors and Placement(s=(1, 1, -1)).determinant == -1
    assert not Placement(s=(-1, 1, -1)).mirrors
    assert np.linalg.det(Placement(s=(-2, 1, 1), r=(10, 20, 30)).matrix()) == pytest.approx(-2.0)


def test_invert_undoes_apply():
    p = Placement(t=(100, 0, -50), r=(10, -20, 30), s=(-1, 2, 1), anchor=(5, -5, 2))
    pts = np.array(POINTS)
    np.testing.assert_allclose(p.invert(p.apply(pts)), pts, atol=1e-9)


# --- what is kept --------------------------------------------------------------


def test_the_kept_form_round_trips_and_its_matrix_is_made_again():
    p = Placement(t=(1.5, 0, 0), r=(0, 0, 45), s=(1, 1, 1.4), anchor=(3, 4, 5), note=" IPL\nratio ")
    kept = p.as_dict()
    assert kept["note"] == "IPL ratio" and kept["method"] == "typed"
    back = Placement.from_dict(json.loads(json.dumps(kept)))
    assert back == p
    # A matrix sent with it is not trusted: the numbers make it.
    lied = {**kept, "matrix": np.eye(4).tolist()}
    assert Placement.from_dict(lied).as_dict()["matrix"] == kept["matrix"]


def test_the_identity_is_kept_as_nothing():
    assert clean_placement(None) is None
    assert clean_placement({}) is None
    assert clean_placement({"t": [0, 0, -0.0], "anchor": [1, 2, 3]}) is None
    assert clean_placement({"s": [1, 1, 2]})["s"] == [1.0, 1.0, 2.0]


@pytest.mark.parametrize("raw, said", [
    ({"t": [1, 2]}, "three numbers"),
    ({"t": "1,2,3"}, "three numbers"),
    ({"r": [0, 0, True]}, "three numbers"),
    ({"t": [float("nan"), 0, 0]}, "finite"),
    ({"t": [2e6, 0, 0]}, "within"),
    ({"r": [400, 0, 0]}, "within"),
    ({"s": [0, 1, 1]}, "between"),
    ({"s": [1, 1, 5000]}, "between"),
    ({"method": "landmarks"}, "method"),
    ({"note": "x" * 501}, "500"),
    ({"shear": [1, 0, 0]}, "not shear"),
    ([1, 2, 3], "an object"),
])
def test_a_bad_placement_says_why(raw, said):
    with pytest.raises(PlacementError, match=said):
        clean_placement(raw)


# --- the browser's twin ------------------------------------------------------------


def test_the_cases_the_browser_is_held_to_are_current():
    assert FIXTURE.exists(), "run: python tests/unit/test_placement.py --write"
    kept = json.loads(FIXTURE.read_text(encoding="utf-8"))
    made = _cases()
    assert [c["name"] for c in kept] == [c["name"] for c in made]
    for k, m in zip(kept, made, strict=True):
        assert k["placement"] == m["placement"]
        np.testing.assert_allclose(k["matrix"], m["matrix"], atol=1e-12, err_msg=k["name"])
        np.testing.assert_allclose(k["world"], m["world"], atol=1e-9, err_msg=k["name"])
        assert (k["determinant"], k["identity"], k["scaled"]) == (m["determinant"], m["identity"], m["scaled"])


if __name__ == "__main__":
    if "--write" in sys.argv:
        FIXTURE.write_text(json.dumps(_cases(), indent=1) + "\n", encoding="utf-8")
        print(f"wrote {FIXTURE}")
