"""Volumes from outside Viking: the sources file, the webKnossos reader (a cell traced
into section outlines from the segmentation), and who may open them."""

from __future__ import annotations

import json
import logging
import struct
import time

import httpx
import networkx as nx
import numpy as np
import pytest
from fastapi.testclient import TestClient

from sbfsem.core import external
from sbfsem.core.external import ExternalVolume, NotFromViking, load_sources_file
from sbfsem.core.volumes import Volumes, validate_source
from sbfsem.sources import outlines as traced
from sbfsem.sources import webknossos as wk
from sbfsem_web.auth import UserStore

DATASET = "0123456789abcdef01234567"
TOKEN = "s3cr3t-sharing-token"
STORE = "https://data-store.example"


@pytest.fixture(autouse=True)
def _empty_registry():
    external.clear()
    wk.close_clients()
    yield
    external.clear()
    wk.close_clients()


def _sources(tmp_path, *, readers=("alice",), token=TOKEN, **extra) -> object:
    entry = {"name": "WkRetina", "display_name": "Retina (webKnossos)", "dataset": DATASET,
             "mapping": "agglomerate_view_70", "mesh_file": "meshfile_mag_2-2-1",
             "animal": "monkey", "lab": "Neitz", "readers": list(readers), "token": token, **extra}
    path = tmp_path / "sources.json"
    path.write_text(json.dumps({"webknossos": {"url": "https://wk.example", "volumes": [entry]}}),
                    encoding="utf-8")
    path.chmod(0o600)
    return path


def _stl(triangles) -> bytes:
    """A binary STL of ``triangles`` (each three corners), as webKnossos writes one."""
    out = bytearray(b"\0" * 80) + struct.pack("<I", len(triangles))
    for tri in triangles:
        out += struct.pack("<3f", 0, 0, 0)
        for corner in tri:
            out += struct.pack("<3f", *corner)
        out += b"\0\0"
    return bytes(out)


#: A tetrahedron in nanometers, one corner at (5000, 6000, 700).
CORNERS = [(5000, 6000, 700), (6000, 6000, 700), (5000, 7000, 700), (5000, 6000, 1700)]
TETRA = [(CORNERS[a], CORNERS[b], CORNERS[c]) for a, b, c in ((0, 2, 1), (0, 1, 3), (0, 3, 2), (1, 2, 3))]


#: The traced resolution's voxel (mag 8-8-1 of a 5 x 5 x 50 nm dataset), microns.
PX_UM, DZ_UM = 0.04, 0.05

#: The stand-in cell at mag 8-8-1, indexed [z, y, x]: an ellipsoid with a hole
#: through sections 16 to 24, and a box on sections 40 to 47 that the gap keeps apart.
_Z, _Y, _X = np.mgrid[0:64, 0:96, 0:96]
CELL = (((_X - 40) / 20) ** 2 + ((_Y - 40) / 15) ** 2 + ((_Z - 20) / 12) ** 2) <= 1
CELL &= ~(((_X - 40) ** 2 + (_Y - 40) ** 2 <= 16) & (_Z >= 16) & (_Z <= 24))
CELL |= (_X >= 70) & (_X < 80) & (_Y >= 70) & (_Y < 80) & (_Z >= 40) & (_Z < 48)
#: Its supervoxels, which the mapping joins into agglomerate 81; 7 is another cell.
SUPERVOXELS = np.where(CELL, np.where(_X < 40, 1001, 1002), 7).astype("<u4")
#: A block the segment index names that the store has no data for.
MISSING = (64, 0, 32)


def _segment_index(body: dict, segment: int) -> list[list[int]]:
    if segment != 81 or body["mag"] != [8, 8, 1] or body["cubeSize"] != [32, 32, 32]:
        return []
    corners = {(x, y, z) for z in range(0, 64, 32) for y in range(0, 96, 32) for x in range(0, 96, 32)
               if CELL[z:z + 32, y:y + 32, x:x + 32].any()}
    return [list(c) for c in sorted(corners | {MISSING})]


def _data(requests: list[dict], mapping: str) -> httpx.Response:
    blocks, missing = [], []
    for index, request in enumerate(requests):
        assert request["cubeSize"] == 32 and request["mag"] == [8, 8, 1] and not request["fourBit"]
        x, y, z = (p // m for p, m in zip(request["position"], request["mag"], strict=True))
        if (x, y, z) == MISSING:
            missing.append(index)
            continue
        block = SUPERVOXELS[z:z + 32, y:y + 32, x:x + 32]
        if request.get("applyAgglomerate") == mapping:
            block = np.where(np.isin(block, (1001, 1002)), 81, block).astype("<u4")
        blocks.append(block.tobytes())  # x fastest, as the datastore sends them
    return httpx.Response(200, content=b"".join(blocks),
                          headers={"MISSING-BUCKETS": json.dumps(missing)})


def _fake_webknossos(seen: list[httpx.Request], *, mesh=TETRA, dataset_status=200):
    layer = f"/data/v16/datasets/{DATASET}/layers/segmentation/"

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path == f"/api/v16/datasets/{DATASET}":
            if request.url.params.get("sharingToken") != TOKEN:
                return httpx.Response(404, json={"messages": [{"error": "could not be found or accessed"}]})
            return httpx.Response(dataset_status, json={
                "dataStore": {"url": STORE},
                "dataSource": {"scale": {"factor": [5, 5, 50], "unit": "nanometer"},
                               "dataLayers": [{"name": "color"}, {
                                   "name": "segmentation", "elementClass": "uint32",
                                   "mags": [{"mag": m} for m in ([1, 1, 1], [2, 2, 1], [4, 4, 1],
                                                                 [8, 8, 1], [16, 16, 2])]}]},
            })
        if path.startswith(layer) and request.url.params.get("token") != TOKEN:
            return httpx.Response(403, text="Access forbidden: No read access on dataset")
        if path.startswith(layer + "segmentIndex/"):
            return httpx.Response(200, json=_segment_index(json.loads(request.content),
                                                           int(path.rsplit("/", 1)[1])))
        if path == layer + "data":
            return _data(json.loads(request.content), "agglomerate_view_70")
        if path == f"/data/v16/datasets/{DATASET}/layers/segmentation/meshes/fullMesh.stl":
            body = json.loads(request.content)
            if body["segmentId"] == 404:
                return httpx.Response(400, text=f"no mesh for segment 404 (token={TOKEN})")
            return httpx.Response(200, content=_stl(mesh))
        return httpx.Response(404, text="Not Found")
    return handler


def _use_fake(monkeypatch, seen, **kwargs):
    transport = httpx.MockTransport(_fake_webknossos(seen, **kwargs))

    def client_for(volume):
        held = wk._clients.get(volume.name)
        if held is None or held.volume is not volume:
            held = wk._clients[volume.name] = wk.WebKnossosClient(
                volume, client=httpx.Client(transport=transport))
        return held

    monkeypatch.setattr(wk, "client_for", client_for)


# --- the sources file and the registry ----------------------------------------


def test_the_sources_file_names_volumes_and_their_readers(tmp_path):
    (volume,) = load_sources_file(_sources(tmp_path, scale_nm=[5, 5, 50]))
    assert volume.kind == "webknossos" and volume.url == "https://wk.example"
    assert volume.readers == ("alice",) and volume.token == TOKEN
    assert volume.scale_nm == (5.0, 5.0, 50.0) and volume.scale_from == "file"
    assert TOKEN not in repr(volume)


def test_a_token_can_come_from_the_environment(tmp_path):
    (volume,) = load_sources_file(_sources(tmp_path, token="env:WK_TOKEN"), env={"WK_TOKEN": "from-env"})
    assert volume.token == "from-env"


@pytest.mark.parametrize("name", ["i", "RC2", "Inferior Monkey", "x", "has space", "1abc"])
def test_a_name_that_is_viking_s_or_unusable_is_refused(name):
    with pytest.raises(ValueError):
        external.register(ExternalVolume(name=name, kind="webknossos", display_name=name,
                                         url="https://wk.example", dataset=DATASET))


def test_registered_volumes_answer_as_volumes_do():
    assert external.external_volumes() == []
    with pytest.raises(ValueError):
        Volumes.from_str("WkRetina")
    volume = external.register(ExternalVolume(
        name="WkRetina", kind="webknossos", display_name="Retina", url="https://wk.example",
        dataset=DATASET, aliases=("wkr",)))
    assert Volumes.from_str("wkretina") is volume and Volumes.from_str("WKR") is volume
    assert validate_source("wkr") == "WkRetina"
    assert Volumes.from_str("i") is Volumes.NeitzInferiorMonkey
    assert volume.source == "WkRetina" and not volume.is_odata and volume.viking_name is None
    with pytest.raises(NotFromViking):
        _ = volume.service_root


# --- reading webKnossos -------------------------------------------------------


def test_stl_corners_are_welded():
    vertices, faces = wk.parse_stl(_stl(TETRA))
    assert vertices.shape == (4, 3) and faces.shape == (4, 3)
    assert {tuple(v) for v in vertices} == {tuple(map(float, c)) for c in CORNERS}


def test_a_reply_that_is_not_a_binary_stl_is_refused():
    with pytest.raises(wk.WebKnossosError):
        wk.parse_stl(b"solid nothing\nendsolid\n")


@pytest.mark.parametrize("scale, expected", [
    ({"factor": [5, 5, 50], "unit": "nanometer"}, (5.0, 5.0, 50.0)),
    ({"factor": [0.005, 0.005, 0.05], "unit": "micrometer"}, (5.0, 5.0, 50.0)),
    ([11.24, 11.24, 28], (11.24, 11.24, 28.0)),
])
def test_the_voxel_size_is_read_in_nanometers(scale, expected):
    got = wk.scale_from_dataset({"dataSource": {"scale": scale}})
    assert np.allclose(got, expected, rtol=1e-12)


def test_a_cell_s_surface_is_read_in_microns_with_the_token_kept_out_of_errors(monkeypatch, tmp_path, caplog):
    (volume,) = load_sources_file(_sources(tmp_path))
    external.register(volume)
    seen: list[httpx.Request] = []
    _use_fake(monkeypatch, seen)
    client = wk.client_for(volume)
    with caplog.at_level(logging.INFO, logger="httpx"):
        mesh = client.mesh(81)
    assert volume.scale_nm == (5.0, 5.0, 50.0) and volume.scale_from == "webknossos"
    assert mesh.n_vertices == 4 and len(mesh.faces) == 4
    assert np.allclose(mesh.vertices.min(axis=0), [5.0, 6.0, 0.7], rtol=1e-9)
    assert mesh.meta["technique"] == "source"
    sent = json.loads(seen[-1].content)
    assert sent == {"segmentId": 81, "lod": 0, "meshFileName": "meshfile_mag_2-2-1",
                    "mappingName": "agglomerate_view_70", "mappingType": "HDF5"}
    assert TOKEN not in caplog.text
    with pytest.raises(wk.WebKnossosError) as failed:
        client.mesh(404)
    assert failed.value.status == 400 and TOKEN not in str(failed.value)


def test_without_a_token_the_error_says_so(monkeypatch, tmp_path):
    (volume,) = load_sources_file(_sources(tmp_path, token=""))
    external.register(volume)
    _use_fake(monkeypatch, [])
    with pytest.raises(wk.WebKnossosError, match="no sharing token"):
        wk.client_for(volume).dataset()


# --- a cell traced into section outlines ---------------------------------------


def _requests(seen, route):
    """The requests to the segmentation layer's ``route`` (``data``, ``segmentIndex``)."""
    layer = "/layers/segmentation/"
    return [r for r in seen if layer + route in r.url.path
            and r.url.path.split(layer)[1].split("/")[0] == route]


def _loaded(monkeypatch, tmp_path, seen, **sources):
    (volume,) = load_sources_file(_sources(tmp_path, **sources))
    external.register(volume)
    _use_fake(monkeypatch, seen)
    return volume


def test_a_cell_is_traced_into_linked_section_outlines(monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    reports: list[tuple] = []
    neuron = wk.load_cell(volume, 81, report=lambda *args: reports.append(args))

    # How far it is, in blocks (rows of a large cell differ tenfold), from none to all.
    blocks = len(_segment_index({"mag": [8, 8, 1], "cubeSize": [32] * 3}, 81))
    assert reports[0] == (traced.TRACE_STAGE, 0, blocks) and reports[-1] == (traced.TRACE_STAGE, blocks, blocks)
    assert [r[1] for r in reports] == sorted(r[1] for r in reports) and len(reports) >= 3

    # Traced at 8-8-1, the finest voxel 30 nm or wider; the mapping applied to every block.
    (index,) = _requests(seen, "segmentIndex")
    assert json.loads(index.content) == {"mag": [8, 8, 1], "cubeSize": [32, 32, 32],
                                         "mappingName": "agglomerate_view_70"}
    asked = [b for r in _requests(seen, "data") for b in json.loads(r.content)]
    assert asked and all(b["applyAgglomerate"] == "agglomerate_view_70" for b in asked)
    assert len(asked) == len(_segment_index({"mag": [8, 8, 1], "cubeSize": [32] * 3}, 81))

    nodes, geometries = neuron.nodes, neuron.geometries
    assert (nodes["TypeCode"] == 4).all() and neuron.has_closed_curves
    assert len(geometries) == len(nodes) and geometries["Registered"].all()
    # One outline per region per section; a voxel or two at the ellipsoid's tips is left out.
    sections = set(nodes["Z"].tolist())
    counts = CELL.sum(axis=(1, 2))
    assert {z for z in range(64) if counts[z] >= 10} <= sections <= {z for z in range(64) if counts[z]}
    assert nodes.groupby("Z").size().max() == 1
    # Z is the section; Zum its depth.
    assert np.allclose(geometries["Zum"], geometries["Z"] * DZ_UM, rtol=1e-12)
    # The hole is a ring of its own, inside the outline, on exactly its sections.
    holes = {int(z) for z, curve in zip(geometries["Z"], geometries["Curve"], strict=True) if len(curve) == 2}
    assert holes == set(range(16, 25))
    # Linked along each run, never across the gap between them.
    assert len(neuron.edges) == len(nodes) - 2
    assert nx.number_connected_components(neuron.graph()) == 2

    # Microns in the dataset's frame: voxel i spans [i, i + 1) of 40 nm.
    points = np.concatenate([ring for curve in geometries["Curve"] for ring in curve])
    ys, xs = np.nonzero(CELL.any(axis=0))
    assert np.allclose(points.min(axis=0), [xs.min() * PX_UM, ys.min() * PX_UM], atol=0.021)
    assert np.allclose(points.max(axis=0), [(xs.max() + 1) * PX_UM, (ys.max() + 1) * PX_UM], atol=0.021)
    # The outlines hold the voxels' volume, to the simplification's half voxel.
    truth = CELL.sum() * PX_UM * PX_UM * DZ_UM
    assert neuron.analysis["traced_from"]["volume_um3"] == pytest.approx(truth, rel=0.03)
    # Radius is the outline's own: the disc of the same area.
    first = geometries.sort_values("ID").iloc[0]
    area = traced.shapely.Polygon(first["Curve"][0], first["Curve"][1:]).area
    assert nodes.sort_values("ID").iloc[0]["Rum"] == pytest.approx(np.sqrt(area / np.pi), rel=1e-9)
    assert neuron.viking["Label"] == "Agglomerate 81"


def test_traced_outlines_are_kept_and_read_once(monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    cache = tmp_path / "outlines"
    first = wk.load_cell(volume, 81, cache_dir=cache)
    reads = len(_requests(seen, "data"))
    (kept,) = cache.rglob("81.npz")
    again = wk.load_cell(volume, 81, cache_dir=cache)
    assert len(_requests(seen, "data")) == reads and len(_requests(seen, "segmentIndex")) == 1
    assert again.nodes[["Z", "Xum", "Yum", "Rum"]].equals(first.nodes[["Z", "Xum", "Yum", "Rum"]])
    assert len(again.edges) == len(first.edges)
    wk.load_cell(volume, 81, cache_dir=cache, refresh=True)
    assert len(_requests(seen, "segmentIndex")) == 2
    # Kept under what they were traced from: another mapping is another file.
    other = ExternalVolume(**{**volume.__dict__, "mapping": "agglomerate_view_5"})
    assert wk.outlines_path(cache, other, 81, (8, 8, 1)) != kept
    assert wk.outlines_path(cache, volume, 81, (16, 16, 2)) != kept
    # A file of another trace version is traced again, not read.
    outlines = traced.OutlineSet.load(kept)
    assert outlines is not None and len(outlines) == len(first.nodes)
    monkeypatch.setattr(traced, "TRACE_VERSION", traced.TRACE_VERSION + 1)
    assert traced.OutlineSet.load(kept) is None
    kept.write_bytes(b"not an npz")
    assert traced.OutlineSet.load(kept) is None


def test_rings_are_joined_by_their_winding_into_the_even_odd_region():
    """A square with a hole, an island in the hole, a hole in the island, and a square
    apart: each counterclockwise ring a shell, each clockwise ring a hole of the
    smallest shell around it -- the region the overlay of the rings made (until
    TRACE_VERSION 2), to the bit, and the voxels' own area."""
    from skimage.measure import find_contours

    image = np.zeros((40, 60), dtype=np.uint8)
    image[2:38, 2:38] = 1          # the square
    image[8:32, 8:32] = 0          # its hole
    image[12:28, 12:28] = 1        # an island in the hole
    image[17:23, 17:23] = 0        # a hole in the island
    image[5:15, 45:55] = 1         # a square apart
    image[20, 45] = 1              # a voxel touching nothing (even diagonally)
    padded = np.pad(image, 1)
    rings = [np.column_stack([c[:, 1] - 1 + 0.5, c[:, 0] - 1 + 0.5]) for c in find_contours(padded, 0.5)]
    polygons = traced._assemble(rings)
    assert sorted(len(p.interiors) for p in polygons) == [0, 0, 1, 1]
    assert all(p.is_valid for p in polygons)
    overlay = traced.shapely.symmetric_difference_all([traced.shapely.Polygon(r) for r in rings])
    assert traced.shapely.union_all(polygons).symmetric_difference(overlay).area == pytest.approx(0, abs=1e-12)
    # The voxels' area, less the corners a contour at 0.5 cuts (an eighth of a voxel each).
    whole = sum(p.area for p in polygons)
    assert image.sum() - 2 < whole < image.sum()
    # No ring, or only holes (never from a contour, but harmless): nothing.
    assert traced._assemble([]) == []
    assert traced._assemble([rings[0][::-1]]) == []


def test_a_load_stops_between_rows_when_asked(monkeypatch, tmp_path):
    from sbfsem import progress

    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    with progress.stoppable(lambda: True), pytest.raises(progress.Stopped):
        wk.load_cell(volume, 81)
    # The index was asked; not one block was read.
    assert _requests(seen, "segmentIndex") and not _requests(seen, "data")


def test_whether_a_cell_is_traced_is_whether_its_outlines_are_kept(monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    cache = tmp_path / "outlines"
    assert not wk.is_traced(volume, 81, cache_dir=cache)
    wk.load_cell(volume, 81, cache_dir=cache)
    assert wk.is_traced(volume, 81, cache_dir=cache) and not wk.is_traced(volume, 82, cache_dir=cache)
    reads = len(seen)
    assert wk.is_traced(volume, 81, cache_dir=cache) and len(seen) == reads  # the document read once


def test_a_cell_the_index_or_the_mapping_does_not_find_is_refused(monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    with pytest.raises(wk.WebKnossosError) as missing:
        wk.load_cell(volume, 404)
    assert missing.value.status == 404 and TOKEN not in str(missing.value)
    # Read without the mapping, the blocks hold its supervoxels, not agglomerate 81.
    external.clear()
    wk.close_clients()
    bare = _loaded(monkeypatch, tmp_path, seen, mapping=None)
    with pytest.raises(wk.WebKnossosError, match="no voxel of it.*trace_mag"):
        wk.load_cell(bare, 81)


def test_the_traced_resolution_is_the_finest_30_nm_voxel_or_the_one_named(tmp_path):
    mags = [(1, 1, 1), (2, 2, 1), (4, 4, 1), (8, 8, 1), (16, 16, 2)]
    assert wk.choose_trace_mag(mags, (5, 5, 50)) == (8, 8, 1)
    assert wk.choose_trace_mag(mags, (40, 40, 50)) == (1, 1, 1)
    assert wk.choose_trace_mag(mags[:2], (5, 5, 50)) == (2, 2, 1)  # none wide enough: the coarsest
    assert wk.choose_trace_mag(mags, (5, 5, 50), wanted=(16, 16, 2)) == (16, 16, 2)
    with pytest.raises(wk.WebKnossosError, match="not one of the layer's resolutions"):
        wk.choose_trace_mag(mags, (5, 5, 50), wanted=(3, 3, 1))
    (volume,) = load_sources_file(_sources(tmp_path, trace_mag=[16, 16, 2]))
    assert volume.trace_mag == (16, 16, 2)
    for bad in ([8, 8], [8, 0, 1], "8-8-1"):
        with pytest.raises(ValueError, match="trace_mag"):
            load_sources_file(_sources(tmp_path, trace_mag=bad))


def test_a_traced_cell_s_surfaces_are_kept_under_what_it_was_traced_from(monkeypatch, tmp_path):
    from sbfsem.core.structure import Neuron
    from sbfsem.service.facade import _external_token, _source_token

    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    neuron = wk.load_cell(volume, 81)
    token = _external_token(neuron)
    assert token and token.startswith("source:")
    other = ExternalVolume(**{**volume.__dict__, "mapping": "agglomerate_view_5"})
    assert _source_token(other, neuron) != _source_token(volume, neuron)
    # A Viking cell's key is as it was.
    assert _external_token(Neuron(943, "RC1")) is None


def test_a_build_worker_takes_the_volume_a_cell_brings(monkeypatch, tmp_path):
    """A build-pool worker never read the sources file."""
    import pickle

    from sbfsem.service.facade import _adopt_volume

    seen: list[httpx.Request] = []
    volume = _loaded(monkeypatch, tmp_path, seen)
    neuron = pickle.loads(pickle.dumps(wk.load_cell(volume, 81)))
    external.clear()
    _adopt_volume(neuron)
    assert external.lookup("WkRetina") is neuron.volume


# --- the web app --------------------------------------------------------------


@pytest.fixture()
def signed_in(monkeypatch, tmp_path):
    """Sign-in on and alice signed in; the sources file is up to each test."""
    from sbfsem_web.app import create_app

    def make(sources_path):
        auth_dir = tmp_path / "auth"
        UserStore(auth_dir / "users.json").add("alice", "sesame")
        monkeypatch.setenv("SBFSEM_AUTH_DIR", str(auth_dir))
        monkeypatch.setenv("SBFSEM_SOURCES_FILE", str(sources_path))
        client = TestClient(create_app())
        client.__enter__()
        client.post("/login", data={"username": "alice", "password": "sesame", "next": "/"})
        return client

    made: list[TestClient] = []
    yield lambda path: made.append(make(path)) or made[-1]
    for client in made:
        client.__exit__(None, None, None)


def _mesh_from_job(client, source, cell, query="method=voxel2"):
    job = client.get(f"/api/neurons/{source}/{cell}/mesh-job?{query}")
    assert job.status_code == 200, job.text
    for _ in range(120):
        state = client.get(f"/api/mesh-jobs/{job.json()['job_id']}?wait=0.5").json()
        if state["status"] in ("done", "failed"):
            return state
        time.sleep(0.02)
    raise AssertionError(f"the mesh job did not finish: {state}")


def _load_by_job(client, source, cell):
    """POST /api/neurons for a cell read from its source: 202 and a job, followed to
    its end; then the same request, answered from the copy the server now holds."""
    started = client.post("/api/neurons", json={"id": cell, "source": source})
    assert started.status_code == 202, started.text
    job = started.json()
    assert job["kind"] == "load" and job["job_id"]
    for _ in range(120):
        state = client.get(f"/api/mesh-jobs/{job['job_id']}?wait=0.5").json()
        if state["status"] not in ("queued", "running"):
            break
        time.sleep(0.02)
    assert state["status"] == "done", state
    assert state["result"] == {"loaded": True, "id": cell, "source": source}
    detail = client.post("/api/neurons", json={"id": cell, "source": source})
    assert detail.status_code == 200, detail.text
    return detail


def test_a_reader_sees_the_volume_loads_a_cell_and_gets_its_surface(signed_in, monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    _use_fake(monkeypatch, seen)
    client = signed_in(_sources(tmp_path))
    listed = {v["name"]: v for v in client.get("/api/volumes").json()}
    assert "NeitzInferiorMonkey" in listed
    volume = listed["WkRetina"]
    assert volume["kind"] == "webknossos" and volume["surface"] == "segmentation"
    assert volume["is_odata"] is False and volume["default_correction"] == "off"
    # Nothing of Viking's: the cell panel shows no Registration, Position shift, Manual
    # moves or Synapses, and Find has no labels to list (2.118.0).
    assert volume["provides"] == []
    assert set(listed["NeitzInferiorMonkey"]["provides"]) == {"synapses", "registration", "manual_moves", "labels"}
    assert TOKEN not in json.dumps(volume)
    # Its own frame, like every volume's until one is set (2.92.0: the key is there too).
    assert volume["placement"] is None
    assert client.app.state.service.builtin_volume_settings("WkRetina")["placement"] is None

    # Read from webKnossos for the first time: a job, which a proxy's limit on one
    # request cannot cut off (2.102.0).
    detail = _load_by_job(client, "WkRetina", 81)
    summary = detail.json()["summary"]
    assert summary["id"] == 81 and summary["label"] == "Agglomerate 81"
    assert summary["n_nodes"] == summary["n_curve_annotations"] > 0
    assert summary["n_disc_annotations"] == 0
    assert summary["traced_um"] == pytest.approx(PX_UM, rel=1e-12)  # the page seeds Closed curve finer
    assert summary["copy_tag"] == "off.0"
    traced_reads = len(_requests(seen, "data"))
    assert traced_reads > 0
    # Held, or traced on disk once let go: one request, nothing read from the source.
    assert client.delete("/api/neurons/WkRetina/81").status_code == 200
    again = client.post("/api/neurons", json={"id": 81, "source": "WkRetina"})
    assert again.status_code == 200 and again.json()["summary"]["n_nodes"] == summary["n_nodes"]
    assert len(_requests(seen, "data")) == traced_reads
    # A refresh reads it again, as a job of its own.
    refreshed = client.post("/api/neurons", json={"id": 81, "source": "WkRetina", "refresh": True})
    assert refreshed.status_code == 202 and refreshed.json()["job_id"]
    for _ in range(120):
        if client.get(f"/api/mesh-jobs/{refreshed.json()['job_id']}?wait=0.5").json()["status"] == "done":
            break
    assert len(_requests(seen, "data")) == 2 * traced_reads
    traced_reads = len(_requests(seen, "data"))

    # Built here from the outlines, by the technique asked for; webKnossos is not asked again.
    ys, xs = np.nonzero(CELL.any(axis=0))
    zs = np.nonzero(CELL.any(axis=(1, 2)))[0]
    state = _mesh_from_job(client, "WkRetina", 81, "method=closedcurve&pathway=original&pixel_size_um=0.02")
    assert state["status"] == "done", state
    box = state["mesh"]["bounding_box_um"]
    assert box[0] == pytest.approx(xs.min() * PX_UM, abs=0.1)
    assert box[1] == pytest.approx((xs.max() + 1) * PX_UM, abs=0.1)
    assert box[2] == pytest.approx(ys.min() * PX_UM, abs=0.1)
    assert box[5] == pytest.approx((zs.max() + 1) * DZ_UM, abs=0.15)
    # Voxel remesh builds too, each outline a disc of its area (narrower than an ellipse).
    state = _mesh_from_job(client, "WkRetina", 81, "method=cylinder&pathway=voxel2")
    assert state["status"] == "done", state
    assert state["mesh"]["n_faces"] > 100
    assert len(_requests(seen, "data")) == traced_reads
    assert not any(r.url.path.endswith("fullMesh.stl") for r in seen)

    fresh = client.get("/api/neurons/WkRetina/81/freshness")
    assert fresh.status_code == 200 and fresh.json()["stale"] is False
    # What only Viking can answer is refused, with what the volume lacks.
    for route in ("annotators", "last-modified", "linked-neurons"):
        refused = client.get(f"/api/neurons/WkRetina/81/{route}")
        assert refused.status_code == 400, (route, refused.text)
        assert "webknossos volume" in refused.json()["detail"]
    assert not any("odata" in str(r.url).lower() for r in seen)


def test_a_site_admin_places_a_webknossos_volume_and_changes_nothing_else(signed_in, monkeypatch, tmp_path):
    # 2.113.0: a volume from outside Viking keeps its fixed defaults, but where it is drawn
    # is a site admin's to set, as for any volume.
    from sbfsem_web.api import admin

    monkeypatch.setenv("SBFSEM_VOLUME_SETTINGS_DIR", str(tmp_path / "vs"))
    monkeypatch.delenv(admin.ADMIN_ENV, raising=False)
    client = signed_in(_sources(tmp_path))
    placed = {"t": [40, 0, 0], "r": [0, 0, 90]}
    refused = client.put("/api/volumes/WkRetina/settings", json={"changes": {"placement": placed}})
    assert refused.status_code == 403 and "site admin" in refused.json()["detail"]
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    other = client.put("/api/volumes/WkRetina/settings", json={"changes": {"flip_z": True}})
    assert other.status_code == 404 and "but where it is drawn (placement, flatten, flatten_grid)" in other.json()["detail"]
    answer = client.put("/api/volumes/WkRetina/settings", json={"changes": {"placement": placed}})
    assert answer.status_code == 200, answer.text
    listed = {v["name"]: v for v in client.get("/api/volumes").json()}
    assert listed["WkRetina"]["placement"]["t"] == [40.0, 0.0, 0.0] and listed["WkRetina"]["may_place"] is True
    # Its other defaults are as fixed as before.
    assert listed["WkRetina"]["default_correction"] == "off" and listed["WkRetina"]["default_registration"] is False


def test_anyone_else_finds_no_such_volume(signed_in, monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    _use_fake(monkeypatch, seen)
    client = signed_in(_sources(tmp_path, readers=("jkuchen",)))
    assert "WkRetina" not in {v["name"] for v in client.get("/api/volumes").json()}
    assert client.post("/api/neurons", json={"id": 81, "source": "WkRetina"}).status_code == 404
    assert client.get("/api/neurons/WkRetina/81").status_code == 404
    assert client.get("/api/neurons/WkRetina/81/mesh-job?method=voxel2").status_code == 404
    assert client.get("/api/volumes/WkRetina/facts").status_code == 404
    assert client.get("/api/volumes/WkRetina/extent").status_code == 404
    assert seen == []


def test_with_no_sign_in_only_this_machine_may_open_it(monkeypatch, tmp_path):
    """A dev server's own browser is on this machine; a test client is not."""
    from sbfsem_web import sources
    from sbfsem_web.app import create_app

    monkeypatch.setenv("SBFSEM_SOURCES_FILE", str(_sources(tmp_path)))
    with TestClient(create_app()) as client:
        assert "WkRetina" not in {v["name"] for v in client.get("/api/volumes").json()}
        assert client.post("/api/neurons", json={"id": 81, "source": "WkRetina"}).status_code == 404
        monkeypatch.setattr("sbfsem_web.api.admin._loopback", lambda request: True)
        assert "WkRetina" in {v["name"] for v in client.get("/api/volumes").json()}
    assert sources.external.external_volumes() == []  # forgotten when the app stops


def test_an_unreadable_sources_file_leaves_viking_s_volumes_served(monkeypatch, tmp_path):
    from sbfsem_web.app import create_app

    bad = tmp_path / "sources.json"
    bad.write_text("{not json", encoding="utf-8")
    monkeypatch.setenv("SBFSEM_SOURCES_FILE", str(bad))
    with TestClient(create_app()) as client:
        names = {v["name"] for v in client.get("/api/volumes").json()}
    assert "NeitzInferiorMonkey" in names and "WkRetina" not in names


def _job(client, start):
    assert start.status_code == 200, start.text
    job_id = start.json()["job_id"]
    for _ in range(200):
        state = client.get(f"/api/mesh-jobs/{job_id}?wait=0.5").json()
        if state["status"] not in ("queued", "running"):
            return job_id, state
        time.sleep(0.02)
    raise AssertionError(f"the job did not finish: {state}")


def test_advanced_find_s_webknossos_volume_is_its_readers_alone(signed_in, monkeypatch, tmp_path):
    """James's word of 2026-12-18 ("only for me"): Advanced Find on a webKnossos volume answers the
    accounts its ``readers`` name and nobody else, a site admin included, and says nothing about it."""
    from sbfsem_web import sources
    from sbfsem_web.api import admin

    seen: list[httpx.Request] = []
    _use_fake(monkeypatch, seen)
    monkeypatch.setenv("SBFSEM_CACHE_DIR", str(tmp_path / "cache"))
    monkeypatch.setenv(admin.ADMIN_ENV, "alice")
    client = signed_in(_sources(tmp_path))
    _load_by_job(client, "WkRetina", 81)   # traced, so the volume's search lists it
    mine = client.get("/api/volume-query/columns").json()
    assert "segmentation" in mine and {"Traced", "CellVolume_um3"} <= {c["key"] for c in mine["columns"]}
    job_id, state = _job(client, client.post("/api/volume-query-job", json={"sources": ["WkRetina"], "query": {}}))
    assert state["status"] == "done", state
    found = state["result"]
    assert found["matched"] == 1 and found["volumes"][0]["segmentation"]["traced"] == 1
    assert client.get(f"/api/volume-query-files/{job_id}/xlsx").status_code == 200

    # The same server, the volume now James's alone: alice, a site admin, finds nothing of it.
    sources.configure(_sources(tmp_path, readers=("jkuchen",)))
    columns = client.get("/api/volume-query/columns").json()
    assert "segmentation" not in columns and "webKnossos" not in json.dumps(columns)
    assert client.get(f"/api/mesh-jobs/{job_id}").status_code == 404, "an answer already made is not read back"
    assert client.get(f"/api/volume-query-files/{job_id}/xlsx").status_code == 404
    for body in ({"sources": ["WkRetina"]}, {"sources": ["RC1", "WkRetina"]}, {"sources": ["RC1"], "measure": True,
                 "query": {"near": {"source": "WkRetina", "id": 81, "within_um": 10}}},
                 {"sources": ["WkRetina"], "query": {"near": {"source": "WkRetina", "id": 81, "in": "3d",
                                                              "closest": True, "closest_um": 2}}}):
        refused = client.post("/api/volume-query-job", json=body)
        assert refused.status_code == 404 and "WkRetina" in refused.json()["detail"], body
        assert "Retina (webKnossos)" not in refused.text
    assert client.post("/api/mosaic-job", json={"source": "WkRetina", "cells": [81, 82, 83]}).status_code == 404


def test_a_webknossos_near_search_reserves_its_peak_through_the_build_gate(signed_in, monkeypatch, tmp_path):
    """Stage 2 (the oversight session's word of 2026-12-18): a segmentation's Near a cell is priced from
    the blocks it will read and waits on the gate the mesh builds wait on; its reservation is let go of
    when it ends, failed or stopped, as a build's is."""
    import threading

    from sbfsem import progress
    from sbfsem.analysis import segment_near as sn
    from sbfsem.analysis import volume_query as vq
    from sbfsem.service.volume_query import WebKnossosCells

    _use_fake(monkeypatch, [])
    monkeypatch.setenv("SBFSEM_CACHE_DIR", str(tmp_path / "cache"))
    from sbfsem_web.jobs import MeshJobStore

    client = signed_in(_sources(tmp_path))
    price = sn.near_peak_mb(1000)
    # Two workers, room under the gate for one search: the second waits for memory, not for a thread.
    store = client.app.state.mesh_jobs = MeshJobStore(workers=2, memory_mb=price + 100.0, available_mb=lambda: None)
    asked: list[tuple[int, float]] = []
    started, stop_seen = threading.Event(), threading.Event()

    def near_blocks(self, volume, ref_id, reach_um):
        asked.append((ref_id, reach_um))
        return 1000

    def near(self, volume, ref_id, reach_um):
        if ref_id == 13:
            raise vq.QueryError("webKnossos did not answer")
        started.set()
        try:
            while True:   # a long read, stopped at its next step
                progress.check_stop()
                time.sleep(0.01)
        finally:
            stop_seen.set()

    monkeypatch.setattr(WebKnossosCells, "near_blocks", near_blocks)
    monkeypatch.setattr(WebKnossosCells, "near", near)
    body = {"sources": ["WkRetina"], "query": {"near": {"source": "WkRetina", "id": 13, "in": "3d", "closest": True,
                                                        "closest_um": 2}}}
    assert price == pytest.approx(1260.0)

    # A failed search: priced, run, and its reservation let go of.
    job_id, state = _job(client, client.post("/api/volume-query-job", json=body))
    assert state["status"] == "error" and asked == [(13, 2.0)]
    assert store.get(job_id).weight_mb == pytest.approx(price)
    assert store.load()["running_mb"] == 0

    # A running search holds its price; another waits for memory beside it; a stop lets go of both.
    body["query"]["near"]["id"] = 14
    first = client.post("/api/volume-query-job", json=body).json()["job_id"]
    second = None
    try:
        assert started.wait(10)
        assert store.load()["running_mb"] == round(price)
        second = client.post("/api/volume-query-job", json=body).json()["job_id"]
        for _ in range(200):
            if store.get(second).waiting == "memory":
                break
            time.sleep(0.02)
        assert store.get(second).waiting == "memory", "the second waits on the gate rather than stacking"
    finally:
        if second:
            client.delete(f"/api/mesh-jobs/{second}")
        client.delete(f"/api/mesh-jobs/{first}")
    assert stop_seen.wait(10)
    for _ in range(200):
        if store.get(first).status == "cancelled" and store.load()["running_mb"] == 0:
            break
        time.sleep(0.02)
    assert store.get(first).status == "cancelled" and store.get(second).status == "cancelled"
    assert store.load()["running_mb"] == 0
    store.close()
