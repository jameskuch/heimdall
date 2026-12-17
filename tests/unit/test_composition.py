"""What a cell's synapses connect to (sbfsem.analysis.composition), on link
tables small enough to count by hand."""

from __future__ import annotations

import io
import math

import numpy as np
import pandas as pd
import pytest

from sbfsem.analysis import composition as C


def _links(rows) -> pd.DataFrame:
    return pd.DataFrame(rows, columns=["NeuronID", "SynapseID", "SynapseType", "NeuronLabel",
                                       "Direction"])


# A bipolar-like cell: three ribbon outputs (one a dyad onto a ganglion and an
# amacrine cell, one onto an unlabeled cell, one linked to nothing), and five
# inputs (two conventional from one amacrine cell, one ribbon from an "S-ON"
# cell, one from an "AC/BC?" cell, one linked to nothing), and a gap junction.
LINKS = _links([
    (900, 501, "RibbonPre", " ON parasol  GC", "pre"),
    (901, 501, "RibbonPre", "wf AC", "pre"),
    (904, 502, "RibbonPre", "", "pre"),
    (None, 503, "RibbonPre", "", "pre"),
    (902, 601, "ConvPost", "SAC", "post"),
    (902, 602, "ConvPost", "SAC", "post"),
    (903, 603, "RibbonPost", "S-ON", "post"),
    (905, 604, "ConvPost", "AC/BC?", "post"),
    (None, 605, "ConvPost", "", "post"),
    (906, 701, "GapJunction", "AII", "post"),
])


def test_sides_come_from_the_synapse_type():
    assert C.side_of("RibbonPre") == "output" and C.side_of("BipConvPre") == "output"
    assert C.side_of("ConvPost") == "input" and C.side_of("UntaggedPost") == "input"
    assert C.side_of("GapJunction") == "other" and C.side_of("Touch") == "other"
    assert C.side_of("not a type") == "other"


def test_partner_classes_the_map_first_then_the_words():
    mapping = C.normalize_label_map({"S-ON": "BC", "  wf   ac ": "wide-field AC", "AII": ""})
    assert mapping == {"s-on": "BC", "wf ac": "wide-field AC", "aii": ""}
    assert C.classify_partner("s-on", mapping) == "BC"
    assert C.classify_partner("WF AC", mapping) == "wide-field AC"
    assert C.classify_partner("AII", mapping) == C.UNCLASSIFIED     # mapped to no class
    assert C.classify_partner("SAC", mapping) == "AC"               # the words
    assert C.classify_partner("S-ON") == C.UNCLASSIFIED             # no map, no class word
    assert C.classify_partner("AC/BC?") == C.UNCLASSIFIED           # two classes
    assert C.classify_partner("") == C.NO_LABEL
    assert C.classify_partner(float("nan")) == C.NO_LABEL
    with pytest.raises(ValueError, match="kept for partners with no class"):
        C.normalize_label_map({"x": "(not linked)"})


@pytest.mark.parametrize("depth, stratum", [
    (0.0, "S1"), (19.99, "S1"), (20.0, "S2"), (59.9, "S3"), (80.0, "S5"), (100.0, "S5"),
    (-0.1, C.OUTSIDE_IPL), (100.5, C.OUTSIDE_IPL), (float("nan"), C.NO_DEPTH), (None, C.NO_DEPTH),
])
def test_strata_are_fifths_of_the_ipl(depth, stratum):
    assert C.stratum_of(depth) == stratum


def test_contacts_a_dyad_twice_an_unlinked_synapse_once():
    out = C.contacts(LINKS, side="output", volume="NeitzInferiorMonkey", cell_id=100)
    assert list(out.columns) == C.CONTACT_COLUMNS
    assert list(out["SynapseID"]) == [501, 501, 502, 503]
    # A link table without LabelDetails leaves it blank; one with it carries it through.
    assert set(out["LabelDetails"]) == {""}
    tagged = LINKS.assign(LabelDetails="inferred from pre")
    assert set(C.contacts(tagged, side="output")["LabelDetails"]) == {"inferred from pre"}
    assert list(out["PartnersOfSynapse"]) == [2, 2, 1, 0]
    assert list(out["PartnerClass"]) == ["GC", "AC", C.NO_LABEL, C.NO_PARTNER]
    # Labels are kept with their spacing collapsed.
    assert out["PartnerLabel"].iloc[0] == "ON parasol GC"
    assert set(out["Volume"]) == {"NeitzInferiorMonkey"} and set(out["CellID"]) == {100}
    assert list(C.contacts(LINKS, side="other")["SynapseID"]) == [701]
    with pytest.raises(ValueError, match="side must be"):
        C.contacts(LINKS, side="both")


def test_inputs_by_class_shares_of_all_and_of_the_identified():
    table = C.composition(C.contacts(LINKS, side="input"), group_by="class")
    rows = table.set_index("Group")
    # Five inputs: two from the SAC (AC), the rest unknown in three ways.
    assert list(table["Group"]) == ["AC", C.UNCLASSIFIED, C.NO_PARTNER]
    assert rows.loc["AC", "Contacts"] == 2 and rows.loc["AC", "Partners"] == 1
    assert rows.loc["AC", "Share_pct"] == pytest.approx(40.0)
    assert rows.loc["AC", "ShareOfIdentified_pct"] == pytest.approx(100.0)
    assert rows.loc[C.UNCLASSIFIED, "Contacts"] == 2           # "S-ON" and "AC/BC?"
    assert math.isnan(rows.loc[C.UNCLASSIFIED, "ShareOfIdentified_pct"])
    assert table.attrs["unit"] == "contact"
    assert {k: table.attrs[k] for k in ("n_contacts", "n_synapses", "n_linked", "n_unlinked",
                                        "n_partners", "n_identified", "n_total")} == {
        "n_contacts": 5, "n_synapses": 5, "n_linked": 4, "n_unlinked": 1, "n_partners": 3,
        "n_identified": 2, "n_total": 5}
    # With the map, "S-ON" is a bipolar cell: 2 AC, 1 BC of 3 identified.
    mapped = C.composition(C.contacts(LINKS, side="input", label_map={"s-on": "BC"}))
    shares = dict(zip(mapped["Group"], mapped["ShareOfIdentified_pct"], strict=True))
    assert shares["AC"] == pytest.approx(200 / 3) and shares["BC"] == pytest.approx(100 / 3)


def test_outputs_count_a_dyad_per_partner_but_a_type_per_synapse():
    by_class = C.composition(C.contacts(LINKS, side="output"), group_by="class")
    assert by_class.attrs["n_total"] == 4 and by_class.attrs["n_synapses"] == 3
    assert by_class.set_index("Group").loc["GC", "Share_pct"] == pytest.approx(25.0)
    by_type = C.composition(C.contacts(LINKS, side="output"), group_by="type")
    assert by_type.attrs["unit"] == "synapse"
    row = by_type.set_index("Group").loc["RibbonPre"]
    assert row["Synapses"] == 3 and row["Contacts"] == 4 and row["Share_pct"] == pytest.approx(100.0)
    long = C.composition_by_type(C.contacts(LINKS, side="input"), group_by="class")
    assert set(map(tuple, long[["Group", "SynapseType", "Count"]].to_numpy())) == {
        ("AC", "ConvPost", 2), (C.UNCLASSIFIED, "RibbonPost", 1), (C.UNCLASSIFIED, "ConvPost", 1),
        (C.NO_PARTNER, "ConvPost", 1)}


def test_by_label_and_by_partner():
    label = C.composition(C.contacts(LINKS, side="output"), group_by="label")
    assert list(label["Group"]) == ["ON parasol GC", "wf AC", C.NO_LABEL, C.NO_PARTNER]
    partner = C.composition(C.contacts(LINKS, side="input"), group_by="partner")
    first = partner.iloc[0]
    assert first["Group"] == "c902" and first["PartnerID"] == 902 and first["PartnerLabel"] == "SAC"
    assert first["Contacts"] == 2
    assert partner["Identified"].tolist() == [True, True, True, False]


def test_named_groups_may_overlap_and_list_the_ungrouped():
    frame = C.contacts(LINKS, side="input", groups={"from 902": [902], "two synapses": [601, 603],
                                                    "empty": [1]})
    # Listed by type (ribbon inputs first), then synapse.
    assert dict(zip(frame["SynapseID"], frame["Groups"], strict=True)) == {
        603: "two synapses", 601: "from 902; two synapses", 602: "from 902", 604: "", 605: ""}
    table = C.composition(frame, group_by="group", keep_empty_groups=True)
    rows = table.set_index("Group")
    assert list(table["Group"]) == ["from 902", "two synapses", "empty", C.NO_GROUP]
    assert rows.loc["from 902", "Contacts"] == 2 and rows.loc["two synapses", "Contacts"] == 2
    assert rows.loc["empty", "Contacts"] == 0
    # 601 is in both groups: 3 contacts identified, and the shares add up past 100 %.
    assert table.attrs["n_identified"] == 3
    assert rows.loc["from 902", "ShareOfIdentified_pct"] == pytest.approx(200 / 3)
    with pytest.raises(ValueError, match="needs groups"):
        C.composition(C.contacts(LINKS, side="input"), group_by="group")


class _Boundaries:
    """IPL depth as a fraction: z / 10 µm."""

    def micron2ipl(self, xyz, method="column"):
        return np.asarray(xyz, dtype=float)[:, 2] / 10.0


def test_depth_and_strata():
    links = LINKS.assign(SynapseX_um=0.0, SynapseY_um=0.0,
                         SynapseZ_um=[1.0, 1.0, 5.0, 9.9, 3.0, np.nan, 12.0, 0.5, 2.5, 6.0])
    deep = C.add_ipl_depth(links, _Boundaries())
    assert deep["IPLDepth_pct"].iloc[0] == pytest.approx(10.0)
    assert math.isnan(deep["IPLDepth_pct"].iloc[5])
    frame = C.contacts(deep, side="input")
    assert dict(zip(frame["SynapseID"], frame["Stratum"], strict=True)) == {
        601: "S2", 602: C.NO_DEPTH, 603: C.OUTSIDE_IPL, 604: "S1", 605: "S2"}
    table = C.composition(frame, group_by="stratum")
    assert list(table["Group"]) == ["S1", "S2", C.OUTSIDE_IPL, C.NO_DEPTH]
    assert table.set_index("Group").loc["S2", "ShareOfIdentified_pct"] == pytest.approx(200 / 3)
    # No boundaries (a volume without markers): no depth, and no strata to group by.
    flat = C.add_ipl_depth(links, None)
    assert flat["IPLDepth_pct"].isna().all()
    with pytest.raises(ValueError, match="needs each synapse's IPL depth"):
        C.composition(C.contacts(flat, side="input"), group_by="stratum")


def test_compare_cells_the_cell_the_unit_and_pooled():
    one = C.composition(C.contacts(LINKS, side="input", label_map={"s-on": "BC"}))
    two = C.composition(C.contacts(_links([
        (950, 801, "RibbonPost", "DB4", "post"), (950, 802, "RibbonPost", "DB4", "post"),
        (951, 803, "ConvPost", "AII", "post"), (952, 804, "ConvPost", "", "post"),
    ]), side="input"))
    table = C.compare_cells({"Inferior c1": one, "Inferior c2": two})
    rows = table.set_index("Group")
    # c1: AC 2/3, BC 1/3; c2: BC 2/3, AC 1/3 (AII).
    assert rows.loc["AC", "Inferior c1"] == pytest.approx(200 / 3)
    assert rows.loc["AC", "Inferior c2"] == pytest.approx(100 / 3)
    assert rows.loc["AC", "Mean_pct"] == pytest.approx(50.0)
    assert rows.loc["AC", "SD_pct"] == pytest.approx(np.std([200 / 3, 100 / 3], ddof=1))
    assert rows.loc["AC", "Pooled_pct"] == pytest.approx(50.0)      # 3 of 6 identified
    assert rows.loc["AC", "Cells"] == 2
    assert math.isnan(rows.loc[C.NO_LABEL, "Inferior c1"]) and math.isnan(rows.loc[C.NO_LABEL, "Pooled_pct"])
    all_share = C.compare_cells({"a": one, "b": two}, share="Share_pct").set_index("Group")
    assert all_share.loc[C.NO_LABEL, "a"] == 0.0 and all_share.loc[C.NO_LABEL, "b"] == pytest.approx(25.0)
    with pytest.raises(ValueError, match="different units"):
        C.compare_cells({"a": one, "b": C.composition(C.contacts(LINKS, side="input"), group_by="type")})
    # The counts tested: identified groups (AC, BC) only, 2 × 2 so Fisher's exact test.
    test = C.compare_test({"Inferior c1": one, "Inferior c2": two})
    assert test["test"] == "Fisher's exact" and test["unit"] == "contact"
    assert test["rows"] == ["Inferior c1", "Inferior c2"] and set(test["columns"]) == {"AC", "BC"}
    assert test["n"] == 6 and 0 < test["p"] <= 1
    every = C.compare_test({"a": one, "b": two}, identified_only=False)
    assert C.NO_LABEL in every["columns"] and every["n"] > test["n"]


def test_synapses_per_partner_is_matlabs_plot_linked_neurons():
    counts = C.synapses_per_partner(LINKS)
    # Most first, 0 for the synapses linked to none, ties in partner order.
    assert list(counts.index) == [0, 902, 900, 901, 903, 904, 905, 906]
    assert list(counts) == [2, 2, 1, 1, 1, 1, 1, 1]
    assert C.synapses_per_partner(LINKS, "ConvPost").to_dict() == {902: 2, 0: 1, 905: 1}


def test_colors_figures_and_files():
    table = C.composition(C.contacts(LINKS, side="input", label_map={"s-on": "BC"}))
    colors = C.composition_colors(table, colors={"BC": "#000"})
    assert colors["BC"] == "#000000" and colors[C.NO_PARTNER] == "#7f7f7f"
    assert colors["AC"].startswith("#") and colors["AC"] != colors["BC"]
    for kind in ("bar", "pie"):
        fig = C.composition_plot(table, kind=kind, title="c100")
        assert C.figure_bytes(fig, "png")[:4] == b"\x89PNG"
    with pytest.raises(ValueError):
        C.composition_plot(table, kind="donut")
    csv = C.composition_to_csv(table)
    assert csv.splitlines()[0] == ",".join(C.COMPOSITION_COLUMNS)
    frame = C.contacts(LINKS, side="input")
    book = C.composition_to_xlsx({"Inputs": table}, contacts_table=frame,
                                 by_type=C.composition_by_type(frame), label_map={"s-on": "BC"},
                                 about={"Cell": "c100"})
    import openpyxl

    sheets = openpyxl.load_workbook(io.BytesIO(book)).sheetnames
    assert sheets == ["Inputs", "By type", "Contacts", "Label map", "About"]
