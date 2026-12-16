"""The grid on a flattened IPL, drawn by the server (the volume-alignment plan's stage 3).

A site admin's ``flatten_grid`` moves the flattened Z after the flattening, only while the
volume is flattened the way its ``flatten`` names; ``ipl_grid=none`` leaves it off (Settings
→ Volume alignment draws a draft itself).  The math is ``sbfsem.core.flatgrid``'s
(tests/unit/test_flatgrid.py); here, where it is applied and how it is kept.
"""

from __future__ import annotations

import numpy as np
import pytest

from sbfsem.analysis.boundary import load_ipl_boundaries, load_ipl_tilt
from sbfsem.core.flatgrid import FlatGrid
from sbfsem.geometry.mesh import Mesh

SOURCE = "NeitzInferiorMonkey"


def _service(tmp_path):
    from sbfsem.service.facade import SbfsemService
    from sbfsem.service.volume_settings import VolumeSettingsStore

    store = VolumeSettingsStore(tmp_path / "vs")
    return SbfsemService(offline=True, volume_settings=store), store


def _grid(frame, inl=2.0, gcl=2.0, n=3) -> dict:
    """A grid over the frame's extent with every INL offset ``inl`` and GCL offset ``gcl``."""
    return {"nx": n, "ny": n, "x_um": frame["x_um"], "y_um": frame["y_um"],
            "inl_um": [[inl] * n for _ in range(n)], "gcl_um": [[gcl] * n for _ in range(n)]}


def _set(svc, store, changes):
    store.change(SOURCE, changes, builtin=svc.builtin_volume_settings(SOURCE), user="a")


MESH = Mesh(np.array([[100.0, 100, 50], [110, 100, 50], [100, 110, 50]]), np.array([[0, 1, 2]]))


def test_the_flatten_frame_spans_the_markers_in_each_way(tmp_path):
    svc, _ = _service(tmp_path)
    b = load_ipl_boundaries(SOURCE)
    markers = np.vstack([b.inl.marker_xyz_um(), b.gcl.marker_xyz_um()])
    warp = svc.flatten_frame(SOURCE, "warp")
    assert warp["by"] == "warp" and warp["inl_z_um"] == 0.0
    assert warp["gcl_z_um"] == pytest.approx(svc.flat_thickness_um(SOURCE), abs=1e-4)
    assert warp["x_um"][0] <= markers[:, 0].min() and warp["x_um"][1] >= markers[:, 0].max()
    assert warp["y_um"][0] <= markers[:, 1].min() and warp["y_um"][1] >= markers[:, 1].max()
    assert all(float(v).is_integer() for v in (*warp["x_um"], *warp["y_um"]))
    tilt = svc.flatten_frame(SOURCE, "tilt")
    turned = load_ipl_tilt(SOURCE).apply(markers)
    assert tilt["gcl_z_um"] == pytest.approx(load_ipl_tilt(SOURCE).gcl_z_um, abs=1e-4) and tilt["gcl_z_um"] < 0
    assert tilt["tilt_deg"] == pytest.approx(12.82, abs=0.01)
    assert tilt["x_um"][0] <= turned[:, 0].min() and tilt["x_um"][1] >= turned[:, 0].max()
    with pytest.raises(ValueError, match="no IPL boundary markers"):
        svc.flatten_frame("rpc1", "warp")


def test_a_grid_moves_the_flattened_z_only_while_its_way_is_the_volumes(tmp_path):
    svc, store = _service(tmp_path)
    frame = svc.flatten_frame(SOURCE, "tilt")
    tilted = load_ipl_tilt(SOURCE).apply(MESH.vertices)
    before = svc.flatten_token(SOURCE)
    # Kept for tilt while the volume is not flattened by tilt: not drawn.
    _set(svc, store, {"flatten_grid": {"tilt": _grid(frame)}})
    flat = svc.flatten(MESH, SOURCE, ipl_flatten_by="tilt")
    np.testing.assert_allclose(flat.vertices, tilted)
    assert "grid" not in flat.meta["ipl_flatten"]
    # Its way: drawn, everything moved by 2 µm (the same offset on both sheets).
    _set(svc, store, {"flatten": "tilt"})
    assert svc.flatten_token(SOURCE) != before
    flat = svc.flatten(MESH, SOURCE)
    np.testing.assert_allclose(flat.vertices, tilted + [0.0, 0.0, 2.0])
    assert flat.meta["ipl_flatten"]["grid"] == "3 × 3" and flat.meta["ipl_flatten"]["by"] == "tilt"
    assert "mesh_id" not in flat.meta
    np.testing.assert_allclose(svc.flatten_points(MESH.vertices, SOURCE), tilted + [0.0, 0.0, 2.0])
    assert svc.flat_note(SOURCE, ipl_method="normal")["grid"] == "3 × 3"
    # Left off when asked, and never under the other way.
    np.testing.assert_allclose(svc.flatten(MESH, SOURCE, ipl_grid="none").vertices, tilted)
    assert "grid" not in svc.flat_note(SOURCE, ipl_method="normal", ipl_grid="none")
    warped = svc.flatten(MESH, SOURCE, ipl_flatten_by="warp")
    assert "grid" not in warped.meta["ipl_flatten"]


def test_a_grid_stretches_between_the_sheets_under_warp(tmp_path):
    svc, store = _service(tmp_path)
    frame = svc.flatten_frame(SOURCE, "warp")
    thickness = frame["gcl_z_um"]
    _set(svc, store, {"flatten": "warp", "flatten_grid": {"warp": _grid(frame, inl=1.0, gcl=3.0)}})
    flat = svc.flatten_points(MESH.vertices, SOURCE, ipl_method="normal")
    bare = svc.flatten_points(MESH.vertices, SOURCE, ipl_method="normal", ipl_grid="none")
    f = np.clip(bare[:, 2] / thickness, 0.0, 1.0)
    np.testing.assert_allclose(flat[:, 2], bare[:, 2] + 1.0 + 2.0 * f)
    np.testing.assert_array_equal(flat[:, :2], bare[:, :2])


def test_an_all_zero_grid_is_no_grid(tmp_path):
    svc, store = _service(tmp_path)
    frame = svc.flatten_frame(SOURCE, "tilt")
    _set(svc, store, {"flatten": "tilt", "flatten_grid": {"tilt": _grid(frame, 0.0, 0.0)}})
    assert svc.flat_grid(SOURCE, "tilt") is None
    assert "grid" not in svc.flatten(MESH, SOURCE).meta["ipl_flatten"]


def test_a_grid_that_closes_the_gap_is_refused_against_the_ways_sheets(tmp_path):
    svc, _ = _service(tmp_path)
    frame = svc.flatten_frame(SOURCE, "warp")
    thickness = frame["gcl_z_um"]
    closing = _grid(frame, inl=0.0, gcl=0.0)
    closing["inl_um"][1][1] = round(thickness * 0.95, 2)
    with pytest.raises(ValueError, match="warp grid: At point 2, 2"):
        svc.check_flatten_grid(SOURCE, {"warp": closing})
    # Under tilt the GCL lies below the INL here, so raising the INL opens the gap.
    svc.check_flatten_grid(SOURCE, {"tilt": {**closing, **{k: svc.flatten_frame(SOURCE, "tilt")[k]
                                                            for k in ("x_um", "y_um")}}})
    svc.check_flatten_grid(SOURCE, None)


@pytest.fixture(scope="module")
def client(request, tmp_path_factory):
    from fastapi.testclient import TestClient

    from sbfsem.io.legacy_json import read_legacy_json
    from sbfsem_web.app import create_app

    mp = pytest.MonkeyPatch()
    root = tmp_path_factory.mktemp("grid")
    mp.setenv("SBFSEM_AUTH_DIR", str(root / "no-auth"))
    mp.setenv("SBFSEM_VOLUME_SETTINGS_DIR", str(root / "vs"))
    fixture = request.path.parents[1] / "fixtures" / "i943.json"
    app = create_app()
    with TestClient(app) as c:
        app.state.service.add_neuron(read_legacy_json(fixture))
        yield c
    mp.undo()


def test_a_saved_grid_reaches_the_volume_list_the_mesh_and_the_sheets(client):
    frame = client.get("/api/volumes/i/flatten-frame?by=tilt").json()
    assert frame["by"] == "tilt" and frame["tilt_deg"] == pytest.approx(12.82, abs=0.01)
    assert client.get("/api/volumes/rpc1/flatten-frame").status_code == 400
    grid = _grid(frame, inl=1.5, gcl=-2.0)
    saved = client.put("/api/volumes/i/settings",
                       json={"changes": {"flatten": "tilt", "flatten_grid": {"tilt": grid}}})
    assert saved.status_code == 200, saved.text
    try:
        listed = next(v for v in client.get("/api/volumes").json() if v["name"] == SOURCE)
        assert listed["flatten_grid"]["tilt"]["inl_um"][0][0] == 1.5
        tilt = load_ipl_tilt(SOURCE)
        plain = client.get("/api/neurons/i/943/mesh").json()
        p = tilt.apply(np.asarray(plain["vertices"], dtype=float).reshape(-1, 3))
        moved = FlatGrid.from_dict(grid).apply(p, tilt.gcl_z_um)
        flat = client.get("/api/neurons/i/943/mesh?ipl_flatten=true&ipl_flatten_by=tilt").json()
        assert flat["ipl_flatten_grid"] == "3 × 3"
        np.testing.assert_allclose(np.asarray(flat["vertices"], dtype=float).reshape(-1, 3), moved, atol=3e-4)
        # The page's token for the grid draws the same; none draws the bare tilt.
        named = client.get("/api/neurons/i/943/mesh?ipl_flatten=true&ipl_flatten_by=tilt&ipl_grid=g0123abcd").json()
        assert named["vertices"] == flat["vertices"]
        bare = client.get("/api/neurons/i/943/mesh?ipl_flatten=true&ipl_flatten_by=tilt&ipl_grid=none").json()
        assert bare["ipl_flatten_grid"] is None
        np.testing.assert_allclose(np.asarray(bare["vertices"], dtype=float).reshape(-1, 3), p, atol=3e-4)
        assert client.get("/api/neurons/i/943/mesh?ipl_flatten=true&ipl_grid=G0123").status_code == 422
        # The GCL sheet moves by the GCL offsets, the skeleton as the surface.
        raw = client.get("/api/volumes/i/boundary/GCL/mesh").json()
        sheet = client.get("/api/volumes/i/boundary/GCL/mesh?ipl_flatten=true&ipl_flatten_by=tilt").json()
        r = tilt.apply(np.asarray(raw["vertices"], dtype=float).reshape(-1, 3))
        np.testing.assert_allclose(np.asarray(sheet["vertices"], dtype=float).reshape(-1, 3),
                                   FlatGrid.from_dict(grid).apply(r, tilt.gcl_z_um), atol=3e-4)
        skel = client.get("/api/neurons/i/943/skeleton?ipl_flatten=true&ipl_flatten_by=tilt").json()
        bare_skel = client.get("/api/neurons/i/943/skeleton?ipl_flatten=true&ipl_flatten_by=tilt&ipl_grid=none").json()
        assert skel["segments"] != bare_skel["segments"]
        export = client.get("/api/neurons/i/943/export/obj?ipl_flatten=true&ipl_flatten_by=tilt&ipl_grid=none")
        assert export.status_code == 200
    finally:
        cleared = client.put("/api/volumes/i/settings", json={"changes": {"flatten": None, "flatten_grid": None}})
        assert cleared.status_code == 200 and cleared.json()["values"]["flatten_grid"] is None


def test_a_grid_that_cannot_be_kept_is_refused_with_the_reason(client):
    frame = client.get("/api/volumes/i/flatten-frame?by=warp").json()
    closing = _grid(frame, inl=0.0, gcl=0.0)
    closing["inl_um"][2][0] = round(frame["gcl_z_um"] * 0.95, 2)
    refused = client.put("/api/volumes/i/settings", json={"changes": {"flatten_grid": {"warp": closing}}})
    assert refused.status_code == 400 and "At point 1, 3" in refused.json()["detail"]
    bad = client.put("/api/volumes/i/settings", json={"changes": {"flatten_grid": {"bend": closing}}})
    assert bad.status_code == 400 and "tilt or warp only" in bad.json()["detail"]
    none = client.put("/api/volumes/rpc1/settings", json={"changes": {"flatten_grid": {"warp": _grid(frame)}}})
    assert none.status_code == 400 and "no IPL boundary markers" in none.json()["detail"]
