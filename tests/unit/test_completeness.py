"""Completeness, the synapse check, the NEURON export and the data snapshot
(the analysis plan's D4, D2, D5 and D6), on the hand-made cell of test_branches."""
from __future__ import annotations

import hashlib
import io
import json
import re
import tempfile
import zipfile
from datetime import UTC, datetime
from pathlib import Path

import pandas as pd
import pytest
from test_branches import CELL, LINKS, SYNAPSES, _neuron

from sbfsem.analysis import branches as B
from sbfsem.analysis import completeness as C
from sbfsem.export import hoc as H
from sbfsem.export.json_v2 import neuron_to_dict
from sbfsem.export.snapshot import FORMAT, SnapshotCell, snapshot_zip


def _links(rows):
    return pd.DataFrame([{"NeuronID": n, "SynapseID": s, "SynapseType": t, "NeuronLabel": "x"} for s, n, t in rows])


LINKED = _links([(501, 900, "ConvPost"), (502, 901, "ConvPost"), (503, None, "ConvPost"), (504, 901, "RibbonPre")])


# -- tips (D4) ---------------------------------------------------------------------
def test_tips_are_the_ends_of_processes_not_the_soma():
    t = C.tips(_neuron())
    # 5 (the thin process), 13 Terminal, 15 OffEdge, 21, 31 and the fragment's two ends;
    # the soma's own sections (1, and 3 below it, 9 µm across) are not tips.
    assert sorted(t.table["LocationID"]) == [5, 13, 15, 21, 31, 40, 41]
    assert t.counts == {"Terminal": 1, "OffEdge": 1, "open": 5}
    assert t.share("open") == pytest.approx(500 / 7)
    assert C.edge_text(_neuron()) == "7 tips: 1 Terminal (14 %), 1 OffEdge (14 %), 5 open (71 %)"


def test_a_tag_mid_process_is_counted_apart_and_both_tags_read_as_offedge():
    from test_branches import OFF_EDGE, TERMINAL

    OFF_EDGE.add(13)      # 13 is Terminal too: OffEdge wins
    TERMINAL.add(11)      # 11 is a branch point: not a tip
    try:
        t = C.tips(_neuron())
    finally:
        OFF_EDGE.discard(13)
        TERMINAL.discard(11)
    assert t.counts == {"Terminal": 0, "OffEdge": 2, "open": 5}
    assert t.tagged_not_tips == 1


def test_every_export_of_the_cell_names_its_tips():
    from sbfsem.export.swc import write_swc

    assert neuron_to_dict(_neuron())["tips"] == {"n": 7, "Terminal": 1, "OffEdge": 1, "open": 5}
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "c.swc"
        write_swc(_neuron(), path)
        text = path.read_text(encoding="utf-8")
    assert "# TIPS 7 tips: 1 Terminal (14 %), 1 OffEdge (14 %), 5 open (71 %);" in text


# -- attachment (D4) ----------------------------------------------------------------
def test_each_synapse_counts_once_as_its_best_attached_partner():
    links = pd.concat([LINKED, _links([(502, 900, "ConvPost")])], ignore_index=True)  # 502: two partners
    c = C.completeness(_neuron(), links, {900})
    by = c.attachment.set_index("Side")
    assert by.loc["input", ["Synapses", "WithSoma", "WithoutSoma", "Unlinked"]].tolist() == [3, 2, 0, 1]
    assert by.loc["output", ["Synapses", "WithSoma", "WithoutSoma"]].tolist() == [1, 0, 1]
    assert by.loc["all", "WithSoma_pct"] == pytest.approx(50.0)
    assert by.loc["all", ["Partners", "PartnersWithSoma"]].tolist() == [2, 1]
    assert pd.isna(by.loc["other", "WithSoma_pct"])
    s = c.summary()
    assert s["synapses"] == 4 and s["unlinked_pct"] == pytest.approx(25.0) and s["tips"] == 7
    import openpyxl

    book = openpyxl.load_workbook(io.BytesIO(C.completeness_to_xlsx(c, made=[("Made", "now")])))
    assert book.sheetnames == ["Summary", "Tips", "Attachment", "Synapses", "About"]


# -- the synapse check (D2) --------------------------------------------------------------
def test_the_synapse_check_lists_each_problem_once_per_synapse():
    check = C.check_synapses(_neuron(), LINKED)
    assert "LabelDetails" in check.rows.columns and (check.rows["LabelDetails"] != "").all()
    # Every synapse here is drawn in one section, and 503 has no partner.
    assert check.counts() == {"one-section": 4, "far": 0, "duplicate": 0, "unlinked": 1}
    assert check.flagged() == 4 and check.synapses == 4
    assert check.rows.iloc[-1][["Kind", "SynapseID", "LocationID"]].tolist() == ["unlinked", 503, 5003]
    assert C.check_synapses(_neuron(), LINKED, min_sections=1).counts()["one-section"] == 0


def test_far_and_duplicate_synapses_are_found():
    synapses = {**SYNAPSES,
                505: (5005, 8, 40, 20, 35, "Conventional"),       # 40 µm from any annotation
                506: (5006, 8.05, 1, 20, 35, "Conventional")}     # 0.05 µm from 501, the same partner
    neuron = _neuron(synapses=synapses)
    links = pd.concat([LINKED, _links([(505, 902, "ConvPost"), (506, 900, "ConvPost")])], ignore_index=True)
    check = C.check_synapses(neuron, links, min_sections=1)
    rows = check.rows
    far = rows[rows["Kind"] == "far"]
    assert far["SynapseID"].tolist() == [505] and far["Value"].isna().all()
    dup = rows[rows["Kind"] == "duplicate"].set_index("SynapseID")["Value"].to_dict()
    assert dup == {501: 506, 506: 501}
    near = C.check_synapses(neuron, links, min_sections=1, max_gap_um=50)
    assert near.counts()["far"] == 0
    # A partner of its own each: not a duplicate.
    other = pd.concat([LINKED, _links([(506, 903, "ConvPost")])], ignore_index=True)
    assert C.check_synapses(neuron, other, min_sections=1).counts()["duplicate"] == 0
    with pytest.raises(ValueError, match="at least 1"):
        C.check_synapses(neuron, links, min_sections=0)


def test_the_gap_to_the_cell_is_measured_to_an_annotations_edge():
    # 503 sits 1 µm off the -X dendrite's annotation 20 (radius 1 µm): no gap.
    synapses = {601: (6001, -10, 2.5, 20, 35, "")}   # 2.5 µm off 20's centre, 1.5 µm past its edge
    neuron = _neuron(synapses=synapses)
    check = C.check_synapses(neuron, None, min_sections=1, max_gap_um=1.0)
    assert check.rows["Kind"].tolist() == ["far"]
    assert check.rows["Value"].iloc[0] == pytest.approx(1.5)
    assert C.check_synapses(neuron, None, min_sections=1, max_gap_um=1.6).rows.empty


# -- NEURON (D5) -------------------------------------------------------------------------
def test_the_hoc_has_a_section_per_segment_connected_as_the_tree():
    neuron = _neuron()
    tree = B.arbor(neuron, axon=[30])
    text = H.hoc_text(tree, header=H.header_lines(neuron, tree, made=[("Made", "now")]))
    assert "create soma\ncreate dend[5]\ncreate axon[1]\n" in text
    sections = re.findall(r"^(\w+(?:\[\d+\])?) \{\n  pt3dclear\(\)\n((?:  pt3dadd\(.*\)\n)+)\}", text, re.M)
    assert [name for name, _ in sections] == ["soma", "dend[0]", "dend[1]", "dend[2]", "axon[0]", "dend[3]",
                                              "dend[4]"]
    points = {name: [tuple(map(float, p.split(", "))) for p in re.findall(r"pt3dadd\((.*)\)", body)]
              for name, body in sections}
    # The soma: a cylinder along X as long as it is wide, through its centre.
    assert points["soma"] == [(-5.0, 0.0, 20.0, 10.0), (5.0, 0.0, 20.0, 10.0)]
    # The +X dendrite leaves the soma at its edge, at its first annotation's diameter.
    assert points["dend[1]"] == [(5.0, 0.0, 20.0, 2.0), (8.0, 0.0, 20.0, 2.0), (16.0, 0.0, 20.0, 1.6)]
    connects = re.findall(r"^connect (\S+)\(0\), (\S+)$", text, re.M)
    assert ("dend[3]", "dend[1](1)") in connects and ("dend[4]", "dend[1](1)") in connects
    assert ("axon[0]", "soma(0.5)") in connects
    assert "// Left out: 2 annotations the soma's tree never reaches (6.0 um of cable)" in text
    assert text.isascii()
    assert "// Axon from Location 30" in text


def test_each_synapse_gets_its_section_and_place_along_it():
    neuron = _neuron()
    tree = B.arbor(neuron)
    raw = H.synapse_sections(neuron, tree, links=LINKED)
    assert list(raw.columns) == H.SYNAPSE_COLUMNS
    assert set(raw["LabelDetails"]) <= {"labelled", "inferred from pre", "unlabelled"}
    assert (raw["LabelDetails"] != "").all()
    table = raw.set_index("SynapseID")
    names = H.section_names(tree)
    plus_x = names[int(tree.segments.loc[tree.segments["EndLocationID"] == 11, "SegmentID"].iloc[0])]
    # 501 at (8, 1): on annotation 10, 3 µm into the 11 µm from the soma's edge to 11.
    assert table.loc[501, ["Section", "X"]].tolist() == [plus_x, pytest.approx(3 / 11)]
    assert table.loc[501, "PartnerIDs"] == "900" and table.loc[503, "PartnerIDs"] == ""
    assert table.loc[504, "Region"] == "dendrite"
    # NEURON's distance() from soma(0.5): the parents' lengths and the way along, nothing
    # inside the soma. 502 is halfway along a 16 µm child of the 11 µm +X section; the
    # card's path also runs the 5 µm from the soma's center to its edge.
    assert table.loc[501, "NeuronPath_um"] == pytest.approx(3.0)
    assert table.loc[502, "NeuronPath_um"] == pytest.approx(11.0 + 8.0)
    assert (table["PathDistance_um"] - table["NeuronPath_um"]).tolist() == pytest.approx([5.0] * 4)


# -- the snapshot (D6) --------------------------------------------------------------------
def test_a_snapshot_holds_each_cells_data_and_a_manifest_that_checks_it():
    neuron = _neuron()
    neuron.nodes["Username"] = "someone"
    cell = SnapshotCell("RC1", 100, "test GC", neuron.nodes, neuron.edges, neuron.synapses, LINKED,
                        "2026-12-16T10:00:00Z", len(neuron.nodes), {"copy": "neighbor.1"},
                        {"render": {"technique": "voxel2"}})
    data = snapshot_zip([cell], made_utc=datetime(2026, 12, 16, 12, 0, tzinfo=UTC),
                        build={"name": "SBFSEM-tools", "version": "test"},
                        volumes={"RC1": {"scale_nm_per_px": [2.18, 2.18], "section_nm": 70.0}})
    archive = zipfile.ZipFile(io.BytesIO(data))
    names = archive.namelist()
    assert names == ["RC1-c100/annotations.csv", "RC1-c100/annotation_links.csv", "RC1-c100/synapses.csv",
                     "RC1-c100/partners.csv", "manifest.json", "manifest.csv", "README.txt"]
    manifest = json.loads(archive.read("manifest.json"))
    assert manifest["format"] == FORMAT and manifest["made_utc"] == "2026-12-16T12:00:00Z"
    c = manifest["cells"][0]
    assert c["volume"] == "RC1" and c["id"] == 100 and c["settings"] == {"render": {"technique": "voxel2"}}
    for f in c["files"]:
        assert hashlib.sha256(archive.read(f["path"])).hexdigest() == f["sha256"]
    nodes = pd.read_csv(io.BytesIO(archive.read("RC1-c100/annotations.csv")))
    assert len(nodes) == len(CELL) + len(SYNAPSES) and {"ID", "ParentID", "Xum", "Rum"} <= set(nodes.columns)
    assert "Username" not in nodes.columns
    assert len(pd.read_csv(io.BytesIO(archive.read("RC1-c100/annotation_links.csv")))) == len(LINKS)
    assert "Structure and Location IDs are numbered per volume" in archive.read("README.txt").decode()
    # The same data at the same time gives the same bytes.
    again = snapshot_zip([cell], made_utc=datetime(2026, 12, 16, 12, 0, tzinfo=UTC),
                         build={"name": "SBFSEM-tools", "version": "test"},
                         volumes={"RC1": {"scale_nm_per_px": [2.18, 2.18], "section_nm": 70.0}})
    assert again == data
    with pytest.raises(ValueError, match="at least one cell"):
        snapshot_zip([], made_utc=datetime.now(UTC), build={}, volumes={})
