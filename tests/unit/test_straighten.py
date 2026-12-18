"""Straighten (sbfsem.core.straighten): a jagged stretch's picked annotations moved toward a
smooth curve, as manual moves.

The cases below are also kept in tests/fixtures/straighten_cases.json, which
tests/js/test_straighten.mjs holds the browser's twin (static/js/straighten.js) to.
After changing the math, write them again with

    python tests/unit/test_straighten.py --write
"""

from __future__ import annotations

import json
import math
import statistics
import sys
from pathlib import Path

import pytest

from sbfsem.core.straighten import (
    MIN_LINK_UM,
    REACH_LINKS,
    chain_length,
    jaggedness,
    straighten,
)

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "straighten_cases.json"
SECTION_UM = 0.09


def _zigzag(n=13, amp=0.15, step_z=1, bend=0.0):
    """A process running in Z, one annotation a section, its X off by ±amp alternately; IDs 1..n,
    linked in a line.  `bend` curves it gently in Y (um per section squared)."""
    xyz = {}
    for k in range(n):
        x = 1.0 + (amp if k % 2 else -amp) + 0.02 * k
        y = 2.0 + bend * k * k
        xyz[k + 1] = (x, y, k * step_z * SECTION_UM)
    links = [(k, k + 1) for k in range(1, n)]
    return xyz, links


def _branch():
    """A Y: a trunk 1..7, a branch point 4 with a side branch 10..13, each zigzagging."""
    xyz = {}
    for k in range(1, 8):
        xyz[k] = (0.12 * (1 if k % 2 else -1), 0.0, k * SECTION_UM)
    for j, k in enumerate(range(10, 14), start=1):
        xyz[k] = (0.3 * j, 0.1 * (1 if j % 2 else -1), 4 * SECTION_UM)
    links = [(k, k + 1) for k in range(1, 7)] + [(4, 10), (10, 11), (11, 12), (12, 13)]
    return xyz, links


def _moved(xyz, result):
    return {i: (p[0] + result.moves.get(i, (0, 0))[0], p[1] + result.moves.get(i, (0, 0))[1], p[2])
            for i, p in xyz.items()}


def test_a_zigzag_is_straightened_and_the_anchors_stay():
    xyz, links = _zigzag()
    pick = list(range(3, 12))                     # 2 and 12 are the anchors
    r = straighten(xyz, links, pick)
    assert sorted(r.moves) == pick
    assert not r.held
    assert len(r.runs) == 1 and r.runs[0].anchors == (2, 12)
    after = _moved(xyz, r)
    chain = list(range(2, 13))
    before_off = statistics.mean(jaggedness(xyz, chain))
    after_off = statistics.mean(jaggedness(after, chain))
    assert before_off > 0.25 and after_off < 0.06 * before_off
    assert chain_length(after, chain) < chain_length(xyz, chain)
    # The curve runs through the anchors, 2 and 12, both on the zigzag's + side, so no annotation
    # moves more than the swing (2 * amp, and the drift).  Nothing outside the run moves.
    assert max(math.hypot(*m) for m in r.moves.values()) < 0.36
    for i in (1, 2, 12, 13):
        assert after[i] == xyz[i]


def test_z_never_changes():
    xyz, links = _zigzag(step_z=3)
    r = straighten(xyz, links, range(1, 14))
    for i, p in _moved(xyz, r).items():
        assert p[2] == xyz[i][2]
    assert all(len(m) == 2 for m in r.moves.values())


def test_strength_scales_the_moves_and_zero_moves_nothing():
    xyz, links = _zigzag()
    full = straighten(xyz, links, range(3, 12), 1.0)
    half = straighten(xyz, links, range(3, 12), 0.5)
    none = straighten(xyz, links, range(3, 12), 0.0)
    for i, (dx, dy) in full.moves.items():
        assert half.moves[i] == pytest.approx((dx / 2, dy / 2), abs=1e-12)
        assert none.moves[i] == (0.0, 0.0)
    # Out of range or not a number: clamped, nothing moved for NaN.
    assert straighten(xyz, links, range(3, 12), 2.0).moves == full.moves
    assert all(m == (0.0, 0.0) for m in straighten(xyz, links, range(3, 12), float("nan")).moves.values())


def test_a_gentle_curve_survives_while_the_zigzag_goes():
    flat, links = _zigzag(n=21, amp=0.0, bend=0.004)
    r = straighten(flat, links, range(3, 20))
    # Nothing jagged to take away: the curve (Y up by 0.004 k^2, 1.6 um over the run) barely moves.
    assert max(math.hypot(*m) for m in r.moves.values()) < 0.03
    zig, _ = _zigzag(n=21, amp=0.15, bend=0.004)
    r = straighten(zig, links, range(3, 20))
    after = _moved(zig, r)
    ys = [after[i][1] - flat[i][1] for i in range(3, 20)]
    assert max(abs(v) for v in ys) < 0.05          # the bend in Y is where it was (3 % of it at most)
    assert statistics.mean(jaggedness(after, list(range(2, 21)))) < 0.03


def _jumped(off_y=-32.0, sections=(7,)):
    """A straight process up Z, one annotation a section (IDs 1..13), with the annotations on
    `sections` drawn `off_y` um away: a misregistered section, as Nasal Monkey c8's 1420 (2026-12-18)."""
    xyz = {k: (5.0 + 0.01 * k, 3.0 + (off_y if k in sections else 0.0), k * SECTION_UM) for k in range(1, 14)}
    return xyz, [(k, k + 1) for k in range(1, 13)]


def test_a_misregistered_section_moves_back_alone():
    xyz, links = _jumped()
    r = straighten(xyz, links, range(3, 12))
    after = _moved(xyz, r)
    assert abs(after[7][1] - 3.0) < 0.05, after[7]               # back on the line, 32 um
    assert max(math.hypot(*r.moves[i]) for i in r.moves if i != 7) < 0.05   # its neighbors stay
    # Picked alone (Its section, on one process): the same.
    one = straighten(xyz, links, [7])
    assert abs(xyz[7][1] + one.moves[7][1] - 3.0) < 0.05


def test_two_misregistered_sections_in_a_row_move_back_together():
    xyz, links = _jumped(off_y=26.0, sections=(6, 7))
    r = straighten(xyz, links, range(3, 12))
    after = _moved(xyz, r)
    assert abs(after[6][1] - 3.0) < 0.1 and abs(after[7][1] - 3.0) < 0.1
    assert max(math.hypot(*r.moves[i]) for i in r.moves if i not in (6, 7)) < 0.1


def test_a_long_reach_lays_a_run_on_the_line_through_its_anchors():
    # Anchors on a line: with a reach of many links, the run lies about on that line.
    xyz = {1: (0.0, 0.0, 0.0), 2: (1.0, 0.0, 0.1), 3: (2.3, 0.4, 0.2), 4: (2.8, -0.5, 0.3),
           5: (4.0, 0.0, 0.4), 6: (5.0, 0.0, 0.5)}
    links = [(1, 2), (2, 3), (3, 4), (4, 5), (5, 6)]
    r = straighten(xyz, links, [2, 3, 4, 5], reach_links=50)
    after = _moved(xyz, r)
    assert abs(after[3][1]) < 0.02 and abs(after[4][1]) < 0.02
    with pytest.raises(ValueError):
        straighten(xyz, links, [3], reach_links=0)


def test_an_anchor_on_a_misregistered_section_is_not_followed():
    # The stretch 3..9 picked; its anchor 10 is on a section drawn 32 um away.
    xyz, links = _jumped(sections=(10,))
    r = straighten(xyz, links, range(3, 10))
    assert max(math.hypot(*m) for m in r.moves.values()) < 0.05
    assert 10 not in r.moves


def test_a_branch_point_is_held_and_splits_the_runs():
    xyz, links = _branch()
    r = straighten(xyz, links, [2, 3, 4, 5, 6, 10, 11, 12])
    assert r.held == {4: "branch"}
    assert 4 not in r.moves
    runs = {tuple(run.ids): run.anchors for run in r.runs}
    assert runs == {(2, 3): (1, 4), (5, 6): (4, 7), (10, 11, 12): (4, 13)}


def test_a_single_pick_between_two_anchors_moves_toward_them():
    xyz, links = _zigzag()
    r = straighten(xyz, links, [7])
    assert list(r.moves) == [7] and r.runs[0].anchors == (6, 8)
    before = jaggedness(xyz, [6, 7, 8])[0]
    after = jaggedness(_moved(xyz, r), [6, 7, 8])[0]
    assert after < 0.5 * before


def test_separate_runs_tips_loops_and_unknown_ids():
    xyz, links = _zigzag()
    r = straighten(xyz, links, [1, 2, 3, 7, 8, 13, 999])
    assert r.held == {1: "tip", 13: "tip", 999: "unknown"}
    assert sorted(r.moves) == [2, 3, 7, 8]
    assert sorted(tuple(run.ids) for run in r.runs) == [(1, 2, 3), (7, 8), (13,)]
    # A ring of four, every one picked: no way in or out, left as it is.
    ring = {1: (0.0, 0.0, 0.0), 2: (1.0, 0.1, 0.0), 3: (1.0, 1.0, 0.0), 4: (0.1, 1.0, 0.0), 5: (5.0, 5.0, 0.0)}
    r = straighten(ring, [(1, 2), (2, 3), (3, 4), (4, 1)], [1, 2, 3, 4, 5])
    assert r.held == {1: "loop", 2: "loop", 3: "loop", 4: "loop", 5: "unlinked"} and not r.moves


def test_two_annotations_at_one_place_do_not_divide_by_zero():
    xyz, links = _zigzag()
    xyz[7] = xyz[6]
    r = straighten(xyz, links, range(3, 12))
    assert all(math.isfinite(v) for m in r.moves.values() for v in m)
    assert MIN_LINK_UM > 0 and REACH_LINKS > 0


# -- the browser's twin ------------------------------------------------------------------

def _cases():
    zig, zl = _zigzag()
    bent, bl = _zigzag(n=21, amp=0.15, bend=0.004)
    br, brl = _branch()
    out = []
    for name, xyz, links, pick, strength in [
        ("zigzag", zig, zl, list(range(3, 12)), 1.0),
        ("zigzag-half", zig, zl, list(range(3, 12)), 0.5),
        ("zigzag-zero", zig, zl, list(range(3, 12)), 0.0),
        ("single", zig, zl, [7], 1.0),
        ("runs-tips", zig, zl, [1, 2, 3, 7, 8, 13, 999], 1.0),
        ("bent", bent, bl, list(range(3, 20)), 0.8),
        ("branch", br, brl, [2, 3, 4, 5, 6, 10, 11, 12], 1.0),
        ("whole", br, brl, list(br), 1.0),
        ("jump", *_jumped(), list(range(3, 12)), 1.0),
        ("jump-two", *_jumped(off_y=26.0, sections=(6, 7)), list(range(3, 12)), 1.0),
    ]:
        r = straighten(xyz, links, pick, strength)
        out.append({
            "name": name,
            "xyz": {str(i): list(p) for i, p in xyz.items()},
            "links": [list(link) for link in links],
            "picked": pick,
            "strength": strength,
            "moves": {str(i): list(m) for i, m in sorted(r.moves.items())},
            "held": {str(i): why for i, why in sorted(r.held.items())},
            "runs": [{"ids": run.ids, "free": run.free, "anchors": list(run.anchors)} for run in r.runs],
        })
    return out


def test_the_fixture_is_current():
    want = json.loads(FIXTURE.read_text(encoding="utf-8"))
    got = _cases()
    assert [c["name"] for c in got] == [c["name"] for c in want]
    for g, w in zip(got, want, strict=True):
        assert g["held"] == w["held"] and g["runs"] == w["runs"], g["name"]
        for i, m in g["moves"].items():
            assert m == pytest.approx(w["moves"][i], abs=1e-12), (g["name"], i)


if __name__ == "__main__" and "--write" in sys.argv:
    FIXTURE.write_text(json.dumps(_cases(), indent=1) + "\n", encoding="utf-8")
    print(f"wrote {FIXTURE}")
