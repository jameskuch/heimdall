"""Volumes from outside Viking: the sources file, the webKnossos reader, and who may open them."""

from __future__ import annotations

import json
import logging
import struct
import time

import httpx
import numpy as np
import pytest
from fastapi.testclient import TestClient

from sbfsem.core import external
from sbfsem.core.external import ExternalVolume, NotFromViking, load_sources_file
from sbfsem.core.volumes import Volumes, validate_source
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


def _fake_webknossos(seen: list[httpx.Request], *, mesh=TETRA, dataset_status=200):
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        path = request.url.path
        if path == f"/api/v16/datasets/{DATASET}":
            if request.url.params.get("sharingToken") != TOKEN:
                return httpx.Response(404, json={"messages": [{"error": "could not be found or accessed"}]})
            return httpx.Response(dataset_status, json={
                "dataStore": {"url": STORE},
                "dataSource": {"scale": {"factor": [5, 5, 50], "unit": "nanometer"},
                               "dataLayers": [{"name": "color"}, {"name": "segmentation"}]},
            })
        if path == f"/data/v16/datasets/{DATASET}/layers/segmentation/meshes/fullMesh.stl":
            if request.url.params.get("token") != TOKEN:
                return httpx.Response(403, text="Access forbidden: No read access on dataset")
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


def _mesh_from_job(client, source, cell):
    job = client.get(f"/api/neurons/{source}/{cell}/mesh-job?method=voxel2").json()
    for _ in range(200):
        state = client.get(f"/api/mesh-jobs/{job['job_id']}").json()
        if state["status"] in ("done", "failed"):
            return state
        time.sleep(0.02)
    raise AssertionError("the mesh job did not finish")


def test_a_reader_sees_the_volume_loads_a_cell_and_gets_its_surface(signed_in, monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    _use_fake(monkeypatch, seen)
    client = signed_in(_sources(tmp_path))
    listed = {v["name"]: v for v in client.get("/api/volumes").json()}
    assert "NeitzInferiorMonkey" in listed
    volume = listed["WkRetina"]
    assert volume["kind"] == "webknossos" and volume["surface"] == "source"
    assert volume["is_odata"] is False and volume["default_correction"] == "off"
    assert TOKEN not in json.dumps(volume)
    # Its own frame, like every volume's until one is set (2.92.0: the key is there too).
    assert volume["placement"] is None
    assert client.app.state.service.builtin_volume_settings("WkRetina")["placement"] is None

    detail = client.post("/api/neurons", json={"id": 81, "source": "WkRetina"})
    assert detail.status_code == 200, detail.text
    body = detail.json()
    assert body["summary"]["id"] == 81 and body["summary"]["n_nodes"] == 0
    assert body["summary"]["label"] == "Agglomerate 81"
    assert body["summary"]["copy_tag"] == "off.0"

    state = _mesh_from_job(client, "WkRetina", 81)
    assert state["status"] == "done", state
    mesh = state["mesh"]
    assert mesh["n_faces"] == 4 and mesh["n_vertices"] == 4
    # [x min, x max, y min, y max, z min, z max], microns.
    assert np.allclose(mesh["bounding_box_um"], [5.0, 6.0, 6.0, 7.0, 0.7, 1.7], rtol=1e-6)
    asked = [r for r in seen if r.url.path.endswith("fullMesh.stl")]
    assert len(asked) == 1
    # Read once: a second render of the cell is the one held.
    assert _mesh_from_job(client, "WkRetina", 81)["status"] == "done"
    assert len([r for r in seen if r.url.path.endswith("fullMesh.stl")]) == 1

    fresh = client.get("/api/neurons/WkRetina/81/freshness")
    assert fresh.status_code == 200 and fresh.json()["stale"] is False
    # What only Viking can answer is refused, with what the volume lacks.
    for route in ("annotators", "last-modified", "linked-neurons"):
        refused = client.get(f"/api/neurons/WkRetina/81/{route}")
        assert refused.status_code == 400, (route, refused.text)
        assert "webknossos volume" in refused.json()["detail"]
    assert not any("odata" in str(r.url).lower() for r in seen)


def test_anyone_else_finds_no_such_volume(signed_in, monkeypatch, tmp_path):
    seen: list[httpx.Request] = []
    _use_fake(monkeypatch, seen)
    client = signed_in(_sources(tmp_path, readers=("jkuchen",)))
    assert "WkRetina" not in {v["name"] for v in client.get("/api/volumes").json()}
    assert client.post("/api/neurons", json={"id": 81, "source": "WkRetina"}).status_code == 404
    assert client.get("/api/neurons/WkRetina/81").status_code == 404
    assert client.get("/api/neurons/WkRetina/81/mesh-job?method=voxel2").status_code == 404
    assert client.get("/api/volumes/WkRetina/facts").status_code == 404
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
