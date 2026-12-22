"""Advanced Find's Mostly complete cells on a webKnossos volume: the cell survey (the whole segmentation
read once at a coarse resolution, its supervoxels mapped by the agglomerate file, every large segment
measured and ranked), kept on the server, and the search that lists it beside Viking's cells."""

from __future__ import annotations

import json
import time

import httpx
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from sbfsem.analysis import segment_survey as ss
from sbfsem.analysis import volume_query as vq
from sbfsem.core import external
from sbfsem.sources import webknossos as wk
from sbfsem_web.auth import UserStore

DATASET = "0123456789abcdef01234567"
TOKEN = "s3cr3t-sharing-token"
STORE = "https://data-store.example"
MAG = [64, 64, 8]
#: The stand-in at 64-64-8, ``[z, y, x]``: 2 × 2 × 4 blocks.
_Z, _Y, _X = np.mgrid[0:64, 0:64, 0:128]
#: A neuron: a soma 6.4 µm across (supervoxel 11) and a thin process (12), agglomerate 500.
SOMA = ((_X - 30) / 10) ** 2 + ((_Y - 20) / 10) ** 2 + ((_Z - 20) / 8) ** 2 <= 1
PROCESS = (_X >= 40) & (_X < 70) & (abs(_Y - 20) <= 1) & (abs(_Z - 20) <= 1)
#: A blood vessel along X through the whole volume (21 and 22 joined: 600): thick everywhere.
VESSEL = ((_Y - 46) / 9) ** 2 + ((_Z - 44) / 7.2) ** 2 <= 1
#: A soma the volume's edge cuts (31: 700); the box starts at X voxel 2.
CUT = ((_X - 6) / 8) ** 2 + ((_Y - 20) / 8) ** 2 + ((_Z - 48) / 6.4) ** 2 <= 1
SUPERVOXELS = np.zeros(_X.shape, dtype="<u4")
SUPERVOXELS[VESSEL] = np.where(_X[VESSEL] < 64, 21, 22)
SUPERVOXELS[SOMA] = 11
SUPERVOXELS[PROCESS & ~SOMA] = 12
SUPERVOXELS[CUT & ~VESSEL] = 31
for k in range(12):   # fragments, each its own agglomerate, far under the least listed
    x, y = 80 + 3 * k, 4
    SUPERVOXELS[30:32, y:y + 2, x:x + 2] = 41 + k
SUPERVOXELS[2:62, 2:62, 2] = np.where(SUPERVOXELS[2:62, 2:62, 2] == 0, 99, SUPERVOXELS[2:62, 2:62, 2])
#: A block the store has no data for (X 96 to 127, Y 0 to 31, Z 32 to 63, in 64-64-8 voxels).
MISSING = (96, 0, 32)
SUPERVOXELS[32:64, 0:32, 96:128] = 0
AGGLOMERATE = {11: 500, 12: 500, 21: 600, 22: 600, 31: 700, 99: 900}


def _varint(value: int) -> bytes:
    out = bytearray()
    while True:
        byte = value & 0x7F
        value >>= 7
        out.append(byte | (0x80 if value else 0))
        if not value:
            return bytes(out)


def _fake(seen: list[httpx.Request]):
    layer = f"/data/v16/datasets/{DATASET}/layers/segmentation/"
    box = {"topLeft": [2 * 64, 0, 0], "width": 126 * 64, "height": 64 * 64, "depth": 64 * 8}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path == f"/api/v16/datasets/{DATASET}":
            return httpx.Response(200, json={
                "dataStore": {"url": STORE},
                "dataSource": {"scale": {"factor": [5, 5, 50], "unit": "nanometer"}, "dataLayers": [{
                    "name": "segmentation", "elementClass": "uint32", "boundingBox": box,
                    "mags": [{"mag": m} for m in ([1, 1, 1], [8, 8, 1], MAG)]}]}})
        if path.startswith(layer) and request.url.params.get("token") != TOKEN:
            return httpx.Response(403, text="Access forbidden")
        if path == layer + "data":
            blocks, missing = [], []
            for i, ask in enumerate(json.loads(request.content)):
                assert ask["mag"] == MAG and "applyAgglomerate" not in ask, "the survey reads raw supervoxels"
                x, y, z = (p // m for p, m in zip(ask["position"], MAG, strict=True))
                if (x, y, z) == MISSING:
                    missing.append(i)
                    continue
                blocks.append(SUPERVOXELS[z:z + 32, y:y + 32, x:x + 32].tobytes())
            return httpx.Response(200, content=b"".join(blocks), headers={"MISSING-BUCKETS": json.dumps(missing)})
        if path == layer + "agglomerates/agglomerate_view_70/agglomeratesForSegments":
            assert request.headers["content-type"] == "application/x-protobuf"
            asked = wk.decode_longs(request.content)
            # Unpacked, as the datastore answers.
            return httpx.Response(200, content=b"".join(_varint(1 << 3) + _varint(AGGLOMERATE.get(int(i), int(i)))
                                                        for i in asked))
        return httpx.Response(404, text="Not Found")
    return handler


@pytest.fixture(autouse=True)
def _empty_registry():
    external.clear()
    wk.close_clients()
    yield
    external.clear()
    wk.close_clients()


def _volume():
    return external.register(external.ExternalVolume(
        name="WkRetina", kind="webknossos", display_name="Retina (webKnossos)", url="https://wk.example",
        dataset=DATASET, mapping="agglomerate_view_70", readers=("alice",), token=TOKEN))


def _client(seen):
    return wk.WebKnossosClient(_volume(), client=httpx.Client(transport=httpx.MockTransport(_fake(seen))))


def _requests(seen, route):
    return [r for r in seen if r.url.path.endswith("/" + route)]


# -- the pieces ---------------------------------------------------------------------------------

def test_the_survey_reads_the_finest_resolution_whose_box_fits():
    box = {"x0": 6528, "y0": 8384, "z0": 28, "x1": 38240, "y1": 39584, "z1": 2056}   # WkPrimateRetina's
    mags = [(2, 2, 1), (16, 16, 2), (32, 32, 4), (64, 64, 8), (128, 128, 16)]
    assert ss.survey_mag(mags, box) == (64, 64, 8)      # 61 M voxels; 32-32-4 would be 490 M
    assert ss.survey_mag(mags, box, max_voxels=4 * 10**9) == (16, 16, 2)
    assert ss.survey_mag(mags, None) == (128, 128, 16)
    assert ss.survey_peak_mb(box, (64, 64, 8)) == pytest.approx(2767, abs=1)   # fitted to 2,617 MB measured
    assert ss.survey_peak_mb(None, (64, 64, 8)) == ss.SURVEY_CAP_MB


def test_a_list_of_longs_is_written_packed_and_read_packed_or_not():
    values = [0, 1, 127, 128, 300, 53_632_338, 2**40]
    packed = wk.encode_longs(values)
    assert packed[0] == 0x0A and list(wk.decode_longs(packed)) == values
    unpacked = b"".join(_varint(1 << 3) + _varint(v) for v in values)
    assert list(wk.decode_longs(unpacked)) == values


def test_ids_are_counted_a_slab_at_a_time_as_a_whole_count_gives_them():
    rng = np.random.default_rng(3)
    volume = rng.integers(0, 50, size=(70, 8, 8)).astype("<u4")
    ids, counts = ss.count_ids(volume)
    u, c = np.unique(volume, return_counts=True)
    assert list(ids) == list(u[1:]) and list(counts) == list(c[1:])


# -- the client's survey ------------------------------------------------------------------------

def test_the_survey_finds_the_whole_cell_and_tells_a_vessel_and_a_cut_cell_from_it():
    seen: list[httpx.Request] = []
    table, about = _client(seen).survey()
    rows = table.set_index("ID")
    assert set(rows.index) == {500, 600, 700, 900}, "fragments under the least volume are not listed"
    assert about["mag"] == MAG and about["segments"] == 18 and about["rows"] == 4
    assert len(_requests(seen, "agglomeratesForSegments")) == 1
    asked = [b for r in _requests(seen, "data") for b in json.loads(r.content)]
    assert len(asked) == 16, "every block of the box read once"
    cell, vessel, cut = rows.loc[500], rows.loc[600], rows.loc[700]
    # The neuron: one soma 6.4 µm across, nothing cut, its box in the dataset's own frame.
    assert cell["HasSoma"] and cell["OneBody"] and cell["Cut_pct"] == 0
    assert 5.5 <= cell["SomaDiameter_um"] <= 7.2
    assert cell["X0_um"] == pytest.approx(20 * 0.32) and cell["X1_um"] == pytest.approx(70 * 0.32)
    assert cell["ZFirst"] == 12 * 8 and cell["SectionsSpanned"] == 17 * 8
    voxels = int(((SUPERVOXELS == 11) | (SUPERVOXELS == 12)).sum())
    assert cell["Voxels"] == voxels and cell["CellVolume_um3"] == pytest.approx(voxels * 0.32 * 0.32 * 0.4, abs=0.1)
    # The vessel: thick all along, its core spanning the volume; cut at both ends.
    assert vessel["HasSoma"] and not vessel["OneBody"] and vessel["CoreSpan_um"] > ss.CORE_SPAN_MAX_UM
    assert vessel["Cut_pct"] > 0
    # The soma at the box's edge is cut.
    assert cut["Cut_pct"] > 1
    score = table.set_index("ID")["Whole"]
    assert score.idxmax() == 500 and score[500] > score[700] > 0 and score[600] < score[500]


# -- kept on the server, and searched ---------------------------------------------------------

def test_a_survey_is_kept_per_dataset_and_mapping_and_ranks_the_search(tmp_path, monkeypatch):
    from sbfsem.service.volume_query import VolumeTables, WebKnossosCells

    seen: list[httpx.Request] = []
    client = _client(seen)
    monkeypatch.setattr(wk, "client_for", lambda volume: client)
    cells = WebKnossosCells(tmp_path / "outlines", tmp_path / "surveys")
    volume = external.lookup("WkRetina")
    path = cells.survey_path(volume)
    assert path.parts[-3:] == (DATASET, "agglomerate_view_70", f"survey-v{ss.SURVEY_VERSION}.csv.gz")
    assert cells.kept_survey(volume) is None
    tables = VolumeTables(lambda source: None, lambda v: None, segmentation=cells)
    plain, (about,) = tables.query(["WkRetina"], {"complete": True})
    assert plain.matched == 0 and about["segmentation"]["survey"] is None, "no survey: nothing ranked"
    made = tables.run_survey("WkRetina")
    assert made["rows"] == 4 and made["dataset"] == DATASET and path.is_file()
    assert tables.survey_weight_mb("WkRetina") == pytest.approx(ss.survey_peak_mb(
        client.layer_box(), tuple(MAG)))
    reads = len(_requests(seen, "data"))
    result, (about,) = tables.query(["WkRetina"], {"complete": True})
    assert len(_requests(seen, "data")) == reads, "a search reads the kept survey, never the segmentation"
    assert about["segmentation"]["survey"]["rows"] == 4
    rows = result.rows.set_index("ID")
    assert list(rows.index) == [500], "the vessel, the cut cell and the soma-less sheet are left out"
    row = rows.loc[500]
    assert row["RankedBy"] == vq.RANKED_BY_SURVEY and row["Likely_pct"] >= vq.COMPLETE_MIN_WHOLE
    assert row["HasSoma"] and row["Volume"] == "Retina (webKnossos)" and row["Source"] == "WkRetina"
    # Without Mostly complete cells the survey lists nothing of its own, and a named row takes its values.
    open_search, _ = tables.query(["WkRetina"], {})
    assert open_search.matched == 0
    # Made again: the file replaced, read again by the next search.
    tables.run_survey("WkRetina")
    assert cells.kept_survey(volume)[1]["rows"] == 4


def test_mostly_complete_keeps_viking_cells_by_their_score_pieces_and_size():
    t = pd.DataFrame({
        "ID": [1, 2, 3, 4, 5, 6], "RankedBy": [vq.RANKED_BY_VIKING] * 6,
        "HasSoma": [True, True, False, True, True, True], "Score": [95, 79, 99, 90, 85, 100],
        "Pieces": [1, 1, 1, 3, 2, 1], "Annotations": [2000, 900, 800, 700, 150, 1],
        "Likely_pct": [95, 79, 99, 90, 85, 100]})
    assert list(t[vq.complete_mask(t)]["ID"]) == [1, 5], "a placeholder of one annotation is not a cell"
    with pytest.raises(vq.QueryError, match="Near a cell"):
        vq.check_query({"complete": True, "near": {"source": "RC1", "id": 1}})
    with pytest.raises(vq.QueryError, match="true or false"):
        vq.check_query({"complete": "yes"})


# -- the route: its readers only, priced for the gate ---------------------------------------------

@pytest.fixture
def signed_in(monkeypatch, tmp_path):
    from sbfsem_web.app import create_app

    opened = []

    def make(readers):
        path = tmp_path / "sources.json"
        path.write_text(json.dumps({"webknossos": {"url": "https://wk.example", "volumes": [{
            "name": "WkRetina", "display_name": "Retina (webKnossos)", "dataset": DATASET,
            "mapping": "agglomerate_view_70", "readers": list(readers), "token": TOKEN}]}}), encoding="utf-8")
        auth_dir = tmp_path / "auth"
        UserStore(auth_dir / "users.json").add("alice", "sesame")
        monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
        monkeypatch.setenv("SBFSEM_SOURCES_FILE", str(path))
        monkeypatch.setenv("SBFSEM_CACHE_DIR", str(tmp_path / "cache"))
        client = TestClient(create_app())
        client.__enter__()
        opened.append(client)
        client.post("/login", data={"username": "alice", "password": "sesame", "next": "/"})
        return client

    yield make
    for client in opened:
        client.__exit__(None, None, None)


def _job(client, start):
    assert start.status_code == 200, start.text
    job_id = start.json()["job_id"]
    for _ in range(400):
        state = client.get(f"/api/mesh-jobs/{job_id}?wait=0.5").json()
        if state["status"] not in ("queued", "running"):
            return job_id, state
        time.sleep(0.02)
    raise AssertionError(f"the job did not finish: {state}")


def test_the_survey_job_is_the_volume_s_readers_alone_and_feeds_the_search(signed_in, monkeypatch):
    seen: list[httpx.Request] = []
    transport = httpx.MockTransport(_fake(seen))

    def client_for(volume):
        held = wk._clients.get(volume.name)
        if held is None or held.volume is not volume:
            held = wk._clients[volume.name] = wk.WebKnossosClient(volume, client=httpx.Client(transport=transport))
        return held

    monkeypatch.setattr(wk, "client_for", client_for)
    client = signed_in(("alice",))
    columns = client.get("/api/volume-query/columns").json()
    assert "Whole-cell score" in columns["segmentation"]["survey"] and columns["complete_text"]
    assert {"Likely_pct", "RankedBy", "Cut_pct", "CoreSpan_um"} <= {c["key"] for c in columns["columns"]}
    start = client.post("/api/volume-query/survey-job", json={"source": "WkRetina"})
    assert start.json()["weight_mb"] > 0
    _, state = _job(client, start)
    assert state["status"] == "done" and state["result"]["rows"] == 4, state
    _, state = _job(client, client.post("/api/volume-query-job", json={"sources": ["WkRetina"],
                                                                         "query": {"complete": True}}))
    found = state["result"]
    at = found["keys"].index("ID")
    assert [r[at] for r in found["rows"]] == [500] and found["volumes"][0]["segmentation"]["survey"]["rows"] == 4
    assert client.post("/api/volume-query/survey-job", json={"source": "RC1"}).status_code == 400

    other = signed_in(("jkuchen",))
    refused = other.post("/api/volume-query/survey-job", json={"source": "WkRetina"})
    assert refused.status_code == 404 and "Retina (webKnossos)" not in refused.text
    columns = other.get("/api/volume-query/columns").json()
    assert not {"Cut_pct", "CoreSpan_um"} & {c["key"] for c in columns["columns"]}
