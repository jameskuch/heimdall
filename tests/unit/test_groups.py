"""Per-type summaries across cells (2.117.0, the analysis plan's C2): sbfsem.analysis.groups."""

from __future__ import annotations

import io
import math

import numpy as np
import pandas as pd
import pytest

from sbfsem.analysis import compare_stats
from sbfsem.analysis import groups as G

MEASURES = [
    {"name": "dendritic_length_um", "label": "Dendritic length (µm)", "family": "Morphology"},
    {"name": "inputs_from_BC_pct", "label": "Inputs from BC (%)", "family": "Composition"},
]


def _cells():
    return [
        {"volume": "RC1", "id": 476, "label": "GAC Aii", "group": "AII",
         "values": {"dendritic_length_um": 100.0, "inputs_from_BC_pct": 60.0}},
        {"volume": "RC1", "id": 514, "label": "GAC Aii", "group": "AII",
         "values": {"dendritic_length_um": 140.0, "inputs_from_BC_pct": None}},
        {"volume": "RC1", "id": 518, "label": "RodBC", "group": "Rod BC",
         "values": {"dendritic_length_um": 30.0, "inputs_from_BC_pct": 0.0}},
        {"volume": "NeitzInferiorMonkey", "id": 476, "label": "AII", "group": "AII",
         "values": {"dendritic_length_um": 120.0, "inputs_from_BC_pct": 40.0}},
        {"volume": "RC1", "id": 9, "label": "", "group": "",
         "values": {"dendritic_length_um": 5.0, "inputs_from_BC_pct": "n/a"}},
    ]


def test_describe_matches_compare_groups_statistics():
    values = [3.0, 1.0, 4.0, 1.0, 5.0, 9.0]
    d = G.describe(values)
    result = compare_stats.compare_groups({"A": values, "B": [2.0, 7.0, 1.0]}, n_boot=100)
    row = result.summary[result.summary["group"] == "A"].iloc[0]
    for ours, theirs in (("Mean", "mean"), ("SD", "sd"), ("SEM", "sem"), ("CV_pct", "cv_pct"),
                         ("Median", "median"), ("Q1", "q1"), ("Q3", "q3"), ("Min", "min"), ("Max", "max")):
        assert d[ours] == pytest.approx(row[theirs], rel=1e-12), ours
    assert d["n"] == 6


def test_describe_leaves_out_what_is_not_a_number_and_says_so_with_nan():
    assert G.describe([None, float("nan"), "x", True])["n"] == 0
    one = G.describe([2.5, None])
    assert one["n"] == 1 and one["Mean"] == 2.5 and math.isnan(one["SD"]) and math.isnan(one["CV_pct"])
    zero = G.describe([-1.0, 1.0])
    assert zero["Mean"] == 0 and math.isnan(zero["CV_pct"]), "no CV for a mean of 0"


def test_summarize_groups_cells_across_volumes_the_cell_the_unit():
    s = G.summarize(_cells(), MEASURES, group_by="mine")
    assert s.groups == ["AII", "Rod BC"] and s.ungrouped == 1
    aii = s.summary[(s.summary["Measure"] == "dendritic_length_um") & (s.summary["Group"] == "AII")].iloc[0]
    assert aii["n"] == 3 and aii["Mean"] == pytest.approx(120.0) and aii["SD"] == pytest.approx(20.0)
    assert aii["CV_pct"] == pytest.approx(100 * 20 / 120)
    # The same ID in two volumes is two cells, each named with its volume.
    assert aii["Cells"] == "c476 (RC1); c514 (RC1); c476 (NeitzInferiorMonkey)"
    share = s.summary[(s.summary["Measure"] == "inputs_from_BC_pct") & (s.summary["Group"] == "AII")].iloc[0]
    assert share["n"] == 2 and share["Mean"] == pytest.approx(50.0), "c514 has no share: left out of n"
    assert share["Cells"] == "c476 (RC1); c476 (NeitzInferiorMonkey)"
    assert list(s.summary.columns) == G.SUMMARY_COLUMNS


def test_the_by_group_table_is_a_row_per_group():
    s = G.summarize(_cells(), MEASURES)
    assert list(s.by_group["Group"]) == ["AII", "Rod BC"]
    assert list(s.by_group.columns[:3]) == ["Group", "Cells", "Volumes"]
    aii = s.by_group.iloc[0]
    assert aii["Cells"] == 3 and aii["Volumes"] == "RC1, NeitzInferiorMonkey"
    assert aii["Dendritic length (µm) mean"] == pytest.approx(120.0)
    assert aii["Inputs from BC (%) n"] == 2
    rod = s.by_group.iloc[1]
    assert math.isnan(rod["Dendritic length (µm) SD"]) and rod["Dendritic length (µm) n"] == 1


def test_the_cells_table_keeps_every_cell_its_volume_first():
    s = G.summarize(_cells(), MEASURES)
    assert list(s.cells.columns) == [*G.CELL_ID_COLUMNS, "Dendritic length (µm)", "Inputs from BC (%)"]
    assert len(s.cells) == 5 and s.cells.iloc[4]["Group"] == ""
    assert math.isnan(s.cells.iloc[4]["Inputs from BC (%)"])


def test_groups_sort_as_a_reader_would():
    cells = [{"volume": "V", "id": i, "group": g, "values": {"x": 1.0}}
             for i, g in enumerate(["Type 10", "type 2", "Type 1"], start=1)]
    assert G.summarize(cells, ["x"]).groups == ["Type 1", "type 2", "Type 10"]


def test_bad_input_is_refused():
    with pytest.raises(ValueError, match="group_by"):
        G.summarize(_cells(), MEASURES, group_by="species")
    with pytest.raises(ValueError, match="twice"):
        G.summarize(_cells(), [*MEASURES, MEASURES[0]])
    with pytest.raises(ValueError, match="no measure"):
        G.summarize(_cells(), [])
    with pytest.raises(ValueError, match="no cell"):
        G.summarize([], MEASURES)
    with pytest.raises(ValueError, match="given twice"):
        G.summarize([*_cells(), _cells()[0]], MEASURES)
    with pytest.raises(ValueError, match="not a number"):
        G.summarize([{"volume": "V", "id": "c1", "values": {}}], MEASURES)
    with pytest.raises(ValueError, match="at most"):
        G.summarize([{"volume": "V", "id": 1, "group": "x" * 201, "values": {}}], MEASURES)


def test_the_files():
    s = G.summarize(_cells(), MEASURES, group_by="class")
    book = pd.read_excel(io.BytesIO(G.summary_to_xlsx(s, made=[("Made", "now")])), sheet_name=None)
    assert list(book) == ["By group", "Summary", "Cells", "About"]
    about = dict(zip(book["About"]["Item"], book["About"]["Value"], strict=True))
    assert about["Made"] == "now" and about["Grouped by"].startswith("each cell's class")
    assert "1 in no group" in about["Cells"]
    assert G.summary_to_csv(s).splitlines()[0].startswith("Group,Cells,Volumes,Dendritic length (µm) mean")
    assert G.summary_to_csv(s, "cells").splitlines()[0] == "Volume,CellID,Label,Group,Dendritic length (µm),Inputs from BC (%)"
    with pytest.raises(ValueError, match="table"):
        G.summary_to_csv(s, "tests")
    assert np.isfinite(book["Summary"]["Mean"].iloc[0])
