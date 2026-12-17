from __future__ import annotations

import contextlib
import io
import json
import time

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from sbfsem.io.legacy_json import read_legacy_json
from sbfsem_web.app import create_app


@pytest.fixture(scope="module")
def client(request):
    app = create_app()
    fixture = request.path.parents[1] / "fixtures" / "i943.json"
    with TestClient(app) as test_client:
        app.state.service.offline = True
        app.state.service.add_neuron(read_legacy_json(fixture))
        yield test_client


def test_health(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok"


def test_build_identifies_the_running_process(client):
    """Browsers poll this to notice a redeploy; it must always be complete."""
    body = client.get("/api/build").json()
    assert set(body) == {"version", "assets", "instance", "started_at", "meshlab"}
    assert isinstance(body["meshlab"], bool)     # can this server run the MeshLab option
    assert body["instance"] and len(body["instance"]) == 12
    assert body["assets"].startswith(body["version"])
    assert body["started_at"] > 0
    # Stable within one process, or every poll would announce a fake redeploy.
    assert client.get("/api/build").json()["instance"] == body["instance"]


@pytest.mark.parametrize("setting, expected", [
    (None, 12), ("40", 40), (" 7 ", 7), ("0", 12), ("-3", 12), ("many", 12), ("", 12),
])
def test_the_in_memory_mesh_cache_size_is_a_setting(monkeypatch, setting, expected):
    """The deployment guide tells operators to raise it; there was no way to."""
    if setting is None:
        monkeypatch.delenv("SBFSEM_MESH_CACHE_SIZE", raising=False)
    else:
        monkeypatch.setenv("SBFSEM_MESH_CACHE_SIZE", setting)
    with TestClient(create_app()) as c:
        assert c.app.state.service._mesh_cache_size == expected


@pytest.mark.parametrize("name, setting, attribute, expected", [
    ("SBFSEM_MESH_CACHE_RAM_MB", None, "_mesh_cache_bytes", 1024 * 1024 * 1024),
    ("SBFSEM_MESH_CACHE_RAM_MB", "256", "_mesh_cache_bytes", 256 * 1024 * 1024),
    ("SBFSEM_MESH_CACHE_RAM_MB", "lots", "_mesh_cache_bytes", 1024 * 1024 * 1024),
    ("SBFSEM_ODATA_CACHE_MB", None, "budget_bytes", 4096 * 1024 * 1024),
    ("SBFSEM_ODATA_CACHE_MB", "512", "budget_bytes", 512 * 1024 * 1024),
    ("SBFSEM_ODATA_CACHE_MB", "0", "budget_bytes", None),
])
def test_the_caches_megabytes_are_settings(monkeypatch, name, setting, attribute, expected):
    if setting is None:
        monkeypatch.delenv(name, raising=False)
    else:
        monkeypatch.setenv(name, setting)
    with TestClient(create_app()) as c:
        service = c.app.state.service
        owner = service._answers if attribute == "budget_bytes" else service
        assert getattr(owner, attribute) == expected


def test_build_instance_changes_between_processes():
    """A restart must be visible to clients even when no file changed."""
    ids = set()
    for _ in range(2):
        with TestClient(create_app()) as c:
            ids.add(c.get("/api/build").json()["instance"])
    assert len(ids) == 2


def test_mesh_job_flow(client):
    """A build started as a job delivers the same mesh the direct GET does."""
    import time

    params = "?method=cylinder&pathway=original&smooth_iterations=0"
    start = client.get(f"/api/neurons/i/943/mesh-job{params}").json()
    assert start["status"] in ("queued", "running", "done")

    job = None
    for _ in range(150):  # a tiny cell builds in well under this
        job = client.get(f"/api/mesh-jobs/{start['job_id']}").json()
        if job["status"] in ("done", "error"):
            break
        time.sleep(0.2)
    assert job["status"] == "done", job.get("detail")
    assert job["mesh"]["n_faces"] > 0
    assert job["seconds"] >= 0

    direct = client.get(f"/api/neurons/i/943/mesh{params}").json()
    assert direct["n_faces"] == job["mesh"]["n_faces"]

    # The same request joins the same (finished) job rather than rebuilding.
    again = client.get(f"/api/neurons/i/943/mesh-job{params}").json()
    assert again["job_id"] == start["job_id"]

    assert client.get("/api/mesh-jobs/nope").status_code == 404
    assert client.delete(f"/api/mesh-jobs/{start['job_id']}").json() == {"cancelled": False}


def test_a_job_poll_can_wait_for_the_job_to_end(client):
    """`?wait=` holds the poll until the job ends (or about a second), so the page hears of a
    finished build at once; the wait holds no thread and blocks no other request."""
    import threading

    jobs = client.app.state.mesh_jobs
    release = threading.Event()
    job = jobs.submit(("test-wait", time.time()), lambda: release.wait(10) and {"n_faces": 0},
                      kind="grid")
    answers = {}

    def poll():
        t0 = time.perf_counter()
        answers["body"] = client.get(f"/api/mesh-jobs/{job.id}?wait=1").json()
        answers["seconds"] = time.perf_counter() - t0

    waiting = threading.Thread(target=poll)
    waiting.start()
    time.sleep(0.2)
    # The event loop is free while the poll waits: another request answers at once.
    t0 = time.perf_counter()
    assert client.get("/api/health").status_code == 200
    assert time.perf_counter() - t0 < 0.5
    assert waiting.is_alive()
    release.set()
    waiting.join(5)
    assert answers["body"]["status"] == "done" and answers["body"]["result"] == {"n_faces": 0}
    assert answers["seconds"] < 1.0

    # Still running at the end of the wait: answered after about a second (more is held to 1).
    hold = threading.Event()
    slow = jobs.submit(("test-wait-slow", time.time()), lambda: hold.wait(10), kind="grid")
    t0 = time.perf_counter()
    body = client.get(f"/api/mesh-jobs/{slow.id}?wait=30").json()
    assert body["status"] == "running" and 0.9 < time.perf_counter() - t0 < 2.0
    # Without `wait`, as before: at once.
    t0 = time.perf_counter()
    assert client.get(f"/api/mesh-jobs/{slow.id}").json()["status"] == "running"
    assert time.perf_counter() - t0 < 0.5
    hold.set()
    assert client.get(f"/api/mesh-jobs/{slow.id}?wait=1").json()["status"] == "done"
    assert client.get(f"/api/mesh-jobs/{slow.id}?wait=-1").status_code == 422
    assert client.get("/api/mesh-jobs/nope?wait=1").status_code == 404

    # A render followed the page's way, waiting and asking for the binary, ends with the binary.
    from sbfsem_web.mesh_binary import MEDIA_TYPE

    start = client.get("/api/neurons/i/943/mesh-job?method=cylinder&pathway=original"
                       "&smooth_iterations=0&reduce_fraction=0.9").json()
    accept = {"Accept": f"{MEDIA_TYPE}, application/json"}
    for _ in range(60):
        reply = client.get(f"/api/mesh-jobs/{start['job_id']}?wait=1", headers=accept)
        if reply.headers["content-type"].startswith(MEDIA_TYPE):
            break
        assert reply.json()["status"] in ("queued", "running"), reply.json().get("detail")
    assert reply.headers["content-type"].startswith(MEDIA_TYPE)


def test_grid_job_keeps_the_cells_grid_once(client):
    """Move mode asks for the whole-cell grid: built once in a job of its own, then kept;
    a technique with no whole-cell grid says so."""
    import time

    def finished(path):
        start = client.get(path).json()
        for _ in range(300):
            job = client.get(f"/api/mesh-jobs/{start['job_id']}").json()
            if job["status"] in ("done", "error"):
                return job
            time.sleep(0.2)
        return job

    params = "?method=cylinder&pathway=voxel2&voxel2_um=0.2&smooth_iterations=0"
    job = finished(f"/api/neurons/i/943/grid-job{params}")
    assert job["status"] == "done" and job["kind"] == "grid" and job["mesh"] is None, job.get("detail")
    assert job["result"]["ready"] is True and job["result"]["built"] is True
    # The cell's render on that grid needs no second build of the grid.
    assert client.app.state.service.prepare_grid(
        943, "i", method="cylinder", pathway="voxel2", voxel2_um=0.2, smooth_iterations=0,
    )["built"] is False
    none = finished("/api/neurons/i/943/grid-job?method=cylinder&pathway=original")
    assert none["result"]["ready"] is False and "no whole-cell grid" in none["result"]["reason"]


def test_resolve_structures_endpoint(client):
    """The ExportPortal grammar over HTTP: numeric input needs no OData."""
    body = client.post(
        "/api/volumes/i/resolve-structures",
        json={"text": "5-7; 12, 12\nbad-token 9"},
    ).json()
    # "bad-token 9" holds a letter, so the whole entry is one label term --
    # its 9 belongs to the label, not to the numeric IDs.
    assert body["ids"] == [5, 6, 7, 12]
    assert body["numeric_ids"] == [5, 6, 7, 12]
    assert [entry["term"] for entry in body["labels"]] == ["bad-token 9"]
    assert body["invalid"] == []

    refused = client.post("/api/volumes/i/resolve-structures", json={"text": 7})
    assert refused.status_code == 422


def test_index_and_static(client):
    assert client.get("/").status_code == 200
    assert client.get("/static/js/app.js").status_code == 200
    assert client.get("/static/js/session.js").status_code == 200
    assert client.get("/static/js/ids.js").status_code == 200
    assert client.get("/static/js/colormaps.js").status_code == 200
    assert client.get("/static/js/colormap-tables.js").status_code == 200
    assert client.get("/static/js/render-schema.js").status_code == 200
    assert client.get("/static/js/renderoptions.js").status_code == 200
    assert client.get("/static/js/renderform.js").status_code == 200
    assert client.get("/static/js/renderestimate.js").status_code == 200
    assert client.get("/static/js/compare.js").status_code == 200
    assert client.get("/static/js/comparelayers.js").status_code == 200
    assert client.get("/static/js/compareoptions.js").status_code == 200
    assert client.get("/static/js/connectivity.js").status_code == 200
    assert client.get("/static/js/linkedneurons.js").status_code == 200
    assert client.get("/static/js/selectpicker.js").status_code == 200
    assert client.get("/static/vendor/three/three.module.min.js").status_code == 200
    assert client.get("/static/vendor/three/three.core.min.js").status_code == 200
    assert client.get("/static/vendor/cytoscape.esm.min.mjs").status_code == 200


def test_in_page_dropdowns_are_wired_in(client):
    """The in-page dropdown list (selectpicker.js) is installed, switchable and styled.

    Its behavior is checked in a browser by tools/check_dropdowns.py and, for the
    pure half, by tests/js/test_selectpicker.mjs; this pins the wiring that the
    browser check cannot see from a server: the import and the call in app.js,
    the Display checkbox with its help text (a title would open a native tooltip
    window, the thing the list exists to avoid), and the stylesheet block.
    """
    app = client.get("/static/js/app.js").text
    assert "import { installSelectPicker } from './selectpicker.js';" in app
    assert app.count("installSelectPicker()") == 1
    # After the color picker, so both capture listeners are in before any control is used.
    assert app.index("installColorPicker({") < app.index("installSelectPicker()")

    page = client.get("/").text
    assert page.count('id="opt-page-selects"') == 1
    label = page[page.rindex("<label", 0, page.index('id="opt-page-selects"')):
                 page.index("</label>", page.index('id="opt-page-selects"'))]
    assert "data-help=" in label and "title=" not in label
    assert "In-page dropdowns" in label
    assert "Display" in page[page.rindex('<div class="panel-group">', 0, page.index("opt-page-selects")):]

    css = client.get("/static/css/app.css").text
    for selector in (".sel-pop", ".sel-opt.active", ".sel-live", 'select[aria-expanded="true"]'):
        assert selector in css, selector
    # Under the help panel (60), so a row's description shows, over the menus it opens from.
    assert "z-index: 59" in css[css.index(".sel-pop {"):css.index(".sel-opt, .sel-head")]

    module = client.get("/static/js/selectpicker.js").text
    assert "sbfsem:select-lists" in module
    assert "export function installSelectPicker" in module
    # The popover API's top layer would paint over the help panel.
    assert "showPopover" not in module


def test_index_must_be_revalidated(client):
    """A heuristically cached index.html carries yesterday's version stamp,
    which faithfully loads yesterday's app -- the one stale link that defeats
    all the stamping downstream of it."""
    response = client.get("/")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-cache"


def test_static_modules_must_be_revalidated(client):
    """A deploy must not leave a browser running new app.js on old modules.

    Only the URLs written into index.html carry the asset version; the ES
    modules app.js imports do not, so without revalidation a returning
    browser silently runs a half-updated app.
    """
    for path in ("/static/js/app.js", "/static/js/render3d.js", "/static/css/app.css"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-cache"
        assert response.headers.get("etag")

    # Revalidation is cheap: an unchanged asset is a 304 with no body.
    etag = client.get("/static/js/render3d.js").headers["etag"]
    again = client.get("/static/js/render3d.js", headers={"If-None-Match": etag})
    assert again.status_code == 304
    assert not again.content


def test_volumes(client):
    volumes = client.get("/api/volumes").json()
    names = {v["name"] for v in volumes}
    assert "NeitzInferiorMonkey" in names
    # Which volumes the viewer offers "Viking's current section transforms" for.
    has = {v["name"]: v["has_transforms"] for v in volumes}
    assert has["NeitzInferiorMonkey"] is True and has["RPC1"] is True
    assert has["RC1"] is False and has["RC2"] is False
    assert client.get("/api/volumes/i").json()["volume_scale"] == [7.5, 7.5, 90.0]
    assert client.get("/api/volumes/not-a-volume").status_code == 404
    # The Settings tab's Volumes card asks each volume for what Viking says of it.
    facts = client.get("/api/volumes/demo/facts").json()
    assert (facts["name"], facts["scale_nm"], facts["scale_from"]) == ("DemoVolume", [7.5, 7.5, 90.0], "stored")
    assert facts["damaged_listed"] is False and "not a Viking volume" in facts["damaged_note"]
    assert client.get("/api/volumes/not-a-volume/facts").status_code == 404


def test_neuron_endpoints(client):
    detail = client.get("/api/neurons/i/943").json()
    assert detail["summary"]["label"] == "ON mBC"
    assert client.get("/api/neurons/i/999").status_code == 404

    nodes = client.get("/api/neurons/i/943/nodes").json()
    assert len(nodes) == 190
    assert len(client.get("/api/neurons/i/943/nodes?cell_only=false").json()) == 199
    assert len(client.get("/api/neurons/i/943/edges").json()) == 194


def test_mesh_endpoints(client):
    mesh = client.get("/api/neurons/i/943/mesh").json()
    assert mesh["n_faces"] > 0
    assert len(mesh["faces"]) == mesh["n_faces"] * 3
    glb = client.get("/api/neurons/i/943/mesh.glb")
    assert glb.headers["content-type"] == "model/gltf-binary"
    assert glb.content[:4] == b"glTF"
    syn = client.get("/api/neurons/i/943/synapses/RibbonPost/mesh").json()
    assert syn["n_faces"] > 0


def test_boundary_mesh_endpoint(client):
    """The context sheets RenderApp drew under a neuron."""
    body = client.get("/api/volumes/i/boundary/GCL/mesh").json()
    assert body["n_faces"] > 0
    assert len(body["vertices"]) == body["n_vertices"] * 3
    # Decimation is a real reduction, not a no-op.
    coarse = client.get("/api/volumes/i/boundary/GCL/mesh?decimate=8").json()
    assert 0 < coarse["n_faces"] < body["n_faces"]
    assert client.get("/api/volumes/i/boundary/NOPE/mesh").status_code == 400
    # A volume with no boundary markers says so rather than 500ing.
    assert client.get("/api/volumes/NeitzCped/boundary/GCL/mesh").status_code == 400


def test_vessel_mesh_endpoint_offline(client):
    """Offline the vessel query yields nothing; the route must still answer."""
    response = client.get("/api/volumes/i/vessels/mesh")
    assert response.status_code in (200, 502)
    if response.status_code == 200:
        assert response.json()["n_faces"] >= 0


def test_mesh_diff_endpoint(client):
    body = {
        "a": {"smooth_iterations": 0},
        "b": {"smooth_iterations": 1},
        "samples": 10_000,
    }
    data = client.post("/api/neurons/i/943/mesh-diff", json=body).json()
    assert data["mesh"]["n_vertices"] > 0
    assert len(data["mesh"]["vertex_data"]) == data["mesh"]["n_vertices"]
    assert data["mean_abs_um"] > 0
    assert data["sample_spacing_um"] > 0
    assert data["scale_um"] > 0

    assert client.post("/api/neurons/i/999/mesh-diff", json=body).status_code == 404
    bad = {"a": {"pathway": "bogus"}}
    assert client.post("/api/neurons/i/943/mesh-diff", json=bad).status_code == 422


def test_meshlab_is_a_render_option_and_a_capability(client):
    """`/api/build` says whether this server can honor it; the mesh routes
    validate it; without pymeshlab the refusal is a 400 that says why."""
    from sbfsem.geometry import meshlab

    assert client.get("/api/build").json()["meshlab"] is meshlab.available()
    assert client.get("/api/neurons/i/943/mesh?meshlab=laplacian").status_code == 422
    assert client.get("/api/neurons/i/943/mesh?meshlab=isotropic&meshlab_edge_um=9").status_code == 422
    response = client.get("/api/neurons/i/943/mesh?smooth_iterations=0&meshlab=qem&meshlab_fraction=0.5")
    if meshlab.available():
        plain = client.get("/api/neurons/i/943/mesh?smooth_iterations=0").json()
        assert response.status_code == 200
        assert response.json()["n_faces"] == pytest.approx(plain["n_faces"] * 0.5, rel=0.05)
    else:
        assert response.status_code == 400
        assert "sbfsem[meshlab]" in response.json()["detail"]


def test_mesh_deviation_endpoint(client):
    """One rendering against the cell's annotations, per vertex and per rim point."""
    data = client.post("/api/neurons/i/943/mesh-deviation", json={"smooth_iterations": 0}).json()
    mesh = data["mesh"]
    assert mesh["n_vertices"] > 0 and len(mesh["vertex_data"]) == mesh["n_vertices"]
    assert min(mesh["vertex_data"]) >= 0                      # absolute distances
    assert len(data["rim_xyz"]) == 3 * len(data["rim_um"]) > 0
    assert data["n_rims"] >= len(data["rim_um"]) and data["rim_stride"] >= 1
    assert data["scale_um"] > 0
    assert data["deviation"]["n_discs"] > 0
    # The rim layer's mean is the metric's annotation_um when nothing was thinned.
    if data["rim_stride"] == 1:
        assert sum(data["rim_um"]) / len(data["rim_um"]) == pytest.approx(
            data["deviation"]["annotation_um"], abs=1e-3)

    assert client.post("/api/neurons/i/999/mesh-deviation", json={}).status_code == 404
    assert client.post("/api/neurons/i/943/mesh-deviation",
                       json={"pathway": "bogus"}).status_code == 422


def test_export_formats(client):
    for fmt, marker in [
        ("swc", b"# ORIGINAL_SOURCE"),
        ("json", b'"schema"'),
        ("dae", b"COLLADA"),
        ("obj", b"v "),
    ]:
        response = client.get(f"/api/neurons/i/943/export/{fmt}")
        assert response.status_code == 200, fmt
        assert marker in response.content, fmt
    assert client.get("/api/neurons/i/943/export/stl").content[:5] not in (b"", None)
    assert client.get("/api/neurons/i/943/export/xyz").status_code == 400


def test_an_exported_file_is_named_for_its_volume_as_well_as_its_cell(client):
    """c943 is another cell in every volume (ground rule 11); the linked-neurons files and
    the bulk archive already said which, and a single cell's file did not."""
    for fmt in ("swc", "json", "obj"):
        response = client.get(f"/api/neurons/i/943/export/{fmt}")
        assert response.headers["content-disposition"] == (
            f'attachment; filename="c943-NeitzInferiorMonkey.{fmt}"'), fmt
    wire = client.get("/api/neurons/i/943/export/obj", params={"wireframe": "true"})
    assert wire.headers["content-disposition"] == (
        'attachment; filename="c943-NeitzInferiorMonkey-wireframe.obj"')


def test_exports_take_the_closed_curve_pixel_size_the_screen_shows(client, monkeypatch):
    """A Closed curve or Hybrid cell shown at 0.25 um exported at the 0.05 um
    default: the route never took ``pixel_size_um``, so the file was another
    (twenty-fold larger) mesh than the one on screen.  Every mesh export and
    ``mesh.glb`` hand it to the mesh build now, bounded like the mesh route."""
    service = client.app.state.service
    seen = []
    real = service.mesh_object

    def spy(neuron_id, source, **kwargs):
        seen.append(kwargs)
        return real(neuron_id, source, **kwargs)

    monkeypatch.setattr(service, "mesh_object", spy)
    for path in ("export/obj", "export/stl", "export/dae", "export/ply", "mesh.glb"):
        base = f"/api/neurons/i/943/{path}?method=curvemesh"
        seen.clear()
        assert client.get(f"{base}&pixel_size_um=0.25").status_code == 200, path
        assert [kw["pixel_size_um"] for kw in seen] == [0.25], path
        seen.clear()
        assert client.get(base).status_code == 200, path
        assert [kw["pixel_size_um"] for kw in seen] == [0.05], path   # the default, as before
        for bad in ("0", "-1", "1.5"):
            assert client.get(f"{base}&pixel_size_um={bad}").status_code == 422, (path, bad)


def test_the_routes_take_the_closed_curve_averaging_and_bound_it(client, monkeypatch):
    """``curve_avg_discs`` (a multiple of each disc's radius) and ``curve_avg_paths`` (microns)
    reach the build from the mesh route, the mesh job, the exports and the glTF, are off
    when left out, and are refused outside what the controls offer (0 to 3 and 0 to 2)."""
    service = client.app.state.service
    seen = {"render": [], "object": []}
    real_render, real_object = service.render_mesh, service.mesh_object

    def spy_render(neuron_id, source, **kwargs):
        seen["render"].append(kwargs)
        return real_render(neuron_id, source, **kwargs)

    def spy_object(neuron_id, source, **kwargs):
        seen["object"].append(kwargs)
        return real_object(neuron_id, source, **kwargs)

    monkeypatch.setattr(service, "render_mesh", spy_render)
    monkeypatch.setattr(service, "mesh_object", spy_object)
    base = "/api/neurons/i/943/mesh?method=closedcurve&pixel_size_um=0.25"
    plain = client.get(base)
    averaged = client.get(f"{base}&curve_avg_discs=1&curve_avg_paths=0.2")
    assert plain.status_code == averaged.status_code == 200
    assert (seen["render"][0]["curve_avg_discs"], seen["render"][0]["curve_avg_paths"]) == (0.0, 0.0)
    assert (seen["render"][1]["curve_avg_discs"], seen["render"][1]["curve_avg_paths"]) == (1.0, 0.2)
    assert plain.json()["vertices"] != averaged.json()["vertices"], "the surface is averaged"
    for path in ("export/obj", "export/stl", "mesh.glb"):
        seen["object"].clear()
        url = f"/api/neurons/i/943/{path}?method=closedcurve&pixel_size_um=0.25"
        assert client.get(f"{url}&curve_avg_discs=0.5&curve_avg_paths=0.1").status_code == 200, path
        assert (seen["object"][0]["curve_avg_discs"], seen["object"][0]["curve_avg_paths"]) == (0.5, 0.1), path
        seen["object"].clear()
        assert client.get(url).status_code == 200
        assert (seen["object"][0]["curve_avg_discs"], seen["object"][0]["curve_avg_paths"]) == (0.0, 0.0), path
    started = client.get(f"{base}&curve_avg_discs=1".replace("/mesh?", "/mesh-job?"))
    assert started.status_code == 200 and started.json()["job_id"]
    for _ in range(600):                                    # a job is not left running behind the test
        status = client.get(f"/api/mesh-jobs/{started.json()['job_id']}").json()["status"]
        if status in ("done", "failed", "cancelled"):
            break
        time.sleep(0.1)
    assert status == "done"
    for query in ("curve_avg_discs=-0.1", "curve_avg_discs=3.1", "curve_avg_paths=-1", "curve_avg_paths=2.1"):
        assert client.get(f"{base}&{query}").status_code == 422, query
        assert client.get(f"/api/neurons/i/943/export/obj?{query}").status_code == 422, query


def test_exports_cut_a_clipped_render_as_the_mesh_route_does(client):
    """A cell clipped on screen (Clip IPL, to isolate its ON or OFF arbors) was
    exported whole: the export routes never took the clip.  They take the mesh
    route's ``clip_z``, ``clip_ipl`` and ``keep_above`` now, and the file holds
    the surface the viewer shows."""
    base = "/api/neurons/i/943"
    z_lo, z_hi = client.get(f"{base}/mesh?smooth_iterations=0").json()["bounding_box_um"][4:6]
    cut = (z_lo + z_hi) / 2

    def vertices(path, query):
        body = client.get(f"{base}/{path}?smooth_iterations=0{query}")
        assert body.status_code == 200, (path, query, body.text[:200])
        return sum(1 for line in body.content.splitlines() if line.startswith(b"v "))

    whole = vertices("export/obj", "")
    whole_ply = len(client.get(f"{base}/export/ply?smooth_iterations=0").content)
    for keep in ("true", "false"):
        query = f"&clip_z={cut}&keep_above={keep}"
        shown = client.get(f"{base}/mesh?smooth_iterations=0{query}").json()["n_vertices"]
        assert 0 < shown < whole, keep
        assert vertices("export/obj", query) == shown, keep           # the file is the surface on screen
        # whatever the format: the file of the cut surface is smaller than the whole one's
        assert len(client.get(f"{base}/export/ply?smooth_iterations=0{query}").content) < whole_ply, keep
    # the cached mesh behind it is not cut by an export: the next one is whole again
    assert vertices("export/obj", "") == whole
    # the other mesh routes too
    cut_glb = client.get(f"{base}/mesh.glb?smooth_iterations=0&clip_z={cut}").content
    assert 0 < len(cut_glb) < len(client.get(f"{base}/mesh.glb?smooth_iterations=0").content)
    # the wireframe export is cut too (it is a second branch of the route, with its own call
    # of the mesh builder): the cut wireframe has fewer vertices and edges than the whole
    def wire_counts(query):
        body = client.get(f"{base}/export/obj?smooth_iterations=0&wireframe=true{query}")
        assert body.status_code == 200, (query, body.text[:200])
        lines = body.content.splitlines()
        return (sum(1 for ln in lines if ln.startswith(b"v ")),
                sum(1 for ln in lines if ln.startswith(b"l ")))

    whole_wire = wire_counts("")
    for keep in ("true", "false"):
        cut_wire = wire_counts(f"&clip_z={cut}&keep_above={keep}")
        assert 0 < cut_wire[0] < whole_wire[0], (keep, cut_wire, whole_wire)
        assert 0 < cut_wire[1] < whole_wire[1], (keep, cut_wire, whole_wire)
    # a cut that leaves nothing is the empty-mesh 400, as for any export
    assert client.get(f"{base}/export/obj?clip_ipl=0.5").status_code == 400
    # ... and which side of the stratification cut is kept decides which: i943 lies on the
    # far side of 0.5, so the other side keeps all of it.  Without this a clip_ipl that
    # always kept the upper side (or an export that dropped keep_above) passed.
    assert vertices("export/obj", "&clip_ipl=0.5&keep_above=false") == whole
    assert client.get(f"{base}/export/obj?smooth_iterations=0&clip_ipl=0.5&keep_above=true"
                      ).status_code == 400
    assert client.get(f"{base}/export/obj?smooth_iterations=0&wireframe=true&clip_ipl=0.5"
                      ).status_code == 400, "the wireframe export is cut by the IPL clip too"
    assert wire_counts("&clip_ipl=0.5&keep_above=false") == whole_wire
    # and the SWC and JSON exports, which are not meshes, still ignore it
    assert client.get(f"{base}/export/swc?clip_z={cut}").status_code == 200


def test_the_export_routes_declare_the_views_clip_as_the_mesh_route_does(client):
    """The clip is a fifth declaration, beside the schema's four (``_export_clip``):
    the export routes take it, how its IPL depth is measured and the flattened
    IPL, with the type, default and bounds the mesh route gives them, and nothing
    else of the schema's ``view`` fields (depth coloring is a look, not
    geometry).  A clip bound or name changed on one side and not the other fails
    here, naming the parameter."""
    from sbfsem.service import render_schema as schema

    paths = client.get("/openapi.json").json()["paths"]

    def declared(path):
        return {p["name"]: p["schema"] for p in paths[path]["get"]["parameters"]}

    mesh = declared("/api/neurons/{source}/{neuron_id}/mesh")
    clip_keys = {"clip_ipl", "keep_above", "clip_z", "ipl_method", "ipl_flatten", "ipl_flatten_by", "ipl_grid"}
    view_keys = {f.key for f in schema.FIELDS if f.scope == "view"}
    assert clip_keys <= view_keys, "the clip is still a view field of the schema"
    assert clip_keys <= set(mesh), "and the mesh route still takes all three"
    for path in ("/api/neurons/{source}/{neuron_id}/export/{fmt}",
                 "/api/neurons/{source}/{neuron_id}/mesh.glb"):
        taken = declared(path)
        assert set(taken) & view_keys == clip_keys, (
            path, "takes", sorted(set(taken) & view_keys), "of the view fields")
        for key in sorted(clip_keys):
            # same type and default as the mesh route; description and title are prose
            plain = {k: v for k, v in taken[key].items() if k not in ("title", "description")}
            mine = {k: v for k, v in mesh[key].items() if k not in ("title", "description")}
            assert plain == mine, (path, key, plain, mine)
    # the schema's own defaults are the routes' defaults
    for key in clip_keys:
        field = next(f for f in schema.FIELDS if f.key == key)
        assert mesh[key].get("default") == field.default, key


def test_closed_curve_export_is_the_mesh_of_the_pixel_size_asked_for(request):
    """The size of the failure, end to end: c90000's closed-curve volume is
    about 3.9k faces at 0.25 um and about 78k at the 0.05 um default."""
    fixture = request.path.parents[1] / "fixtures" / "i90000_closedcurve.json"
    app = create_app()
    with TestClient(app) as local:
        app.state.service.offline = True
        app.state.service.add_neuron(read_legacy_json(fixture))

        def faces(query):
            body = local.get(f"/api/neurons/i/90000/export/obj?method=closedcurve{query}").content
            return sum(1 for line in body.splitlines() if line.startswith(b"f "))

        coarse, fine = faces("&pixel_size_um=0.25"), faces("")
    assert fine > 20_000
    assert coarse < fine / 10


def test_a_closed_curve_build_over_the_voxel_limit_is_a_400_on_every_export_route(request):
    """The mesh route said why (the finest pixel that fits); the exports answered a bare 500."""
    fixture = request.path.parents[1] / "fixtures" / "i90000_closedcurve.json"
    app = create_app()
    with TestClient(app) as local:
        app.state.service.offline = True
        app.state.service.add_neuron(read_legacy_json(fixture))
        base = "/api/neurons/i/90000"
        for path in ("mesh", "export/obj", "export/stl", "export/glb", "export/dae", "mesh.glb"):
            got = local.get(f"{base}/{path}?method=closedcurve&pixel_size_um=0.0005")
            assert got.status_code == 400, (path, got.status_code)
            assert "voxel" in got.json()["detail"].lower() or "pixel" in got.json()["detail"].lower(), path


def test_smooth_iterations_has_one_range_on_every_route(client):
    """Zero to fifty on the mesh, mesh-job, export, diff and render-prefs routes
    alike; the mesh route had no bound at all, and the diff body stopped at 10."""
    from pydantic import ValidationError

    from sbfsem_web.api.routes import MeshOptionsBody

    for bad in ("-1", "51"):
        assert client.get(f"/api/neurons/i/943/mesh?smooth_iterations={bad}").status_code == 422, bad
        assert client.get(
            f"/api/neurons/i/943/mesh-job?smooth_iterations={bad}").status_code == 422, bad
        assert client.get(
            f"/api/neurons/i/943/export/obj?smooth_iterations={bad}").status_code == 422, bad
    for good in ("0", "50"):
        assert client.get(f"/api/neurons/i/943/mesh?smooth_iterations={good}").status_code == 200, good
    assert client.get("/api/neurons/i/943/mesh-job?smooth_iterations=50").status_code == 200

    assert MeshOptionsBody(smooth_iterations=50).smooth_iterations == 50
    assert MeshOptionsBody(smooth_iterations=0).smooth_iterations == 0
    for bad_value in (51, -1):
        with pytest.raises(ValidationError):
            MeshOptionsBody(smooth_iterations=bad_value)
    assert client.post("/api/neurons/i/943/mesh-deviation-job",
                       json={"smooth_iterations": 51}).status_code == 422
    assert client.post("/api/neurons/i/943/mesh-diff-job",
                       json={"a": {"smooth_iterations": 51}}).status_code == 422


def test_analysis_endpoints(client):
    assert client.get("/api/neurons/i/943/hull").json()["area_um2"] > 0
    assert client.get("/api/neurons/i/943/ie-ratio").json()["n_excitatory"] == 2
    assert client.get("/api/neurons/i/943/surface-area").json()["values"][0] > 0
    assert client.get("/api/neurons/i/943/dendrite-diameter").json()["rows"]
    assert client.get("/api/neurons/i/943/open-ended").json()["extra"]["location_ids"]
    strat = client.get("/api/neurons/i/943/stratification?omit_outliers=false")
    assert strat.status_code == 200
    assert strat.json()["stats"]["n"] == 190


def test_import_roundtrip(client, request):
    fixture = request.path.parents[1] / "fixtures" / "i943.json"
    with fixture.open("rb") as fh:
        response = client.post("/api/neurons/import", files={"file": ("i943.json", fh)})
    assert response.status_code == 200
    assert response.json()["summary"]["id"] == 943


def test_import_rejects_junk(client):
    response = client.post(
        "/api/neurons/import", files={"file": ("bad.json", b"{not json")}
    )
    assert response.status_code == 400


def test_offline_load_reports_cleanly(client):
    response = client.post("/api/neurons", json={"id": 1234, "source": "i"})
    assert response.status_code == 502
    assert "Viking" in response.json()["detail"]


def test_json_responses_never_contain_nan(client):
    body = client.get("/api/neurons/i/943/stratification").text
    assert "NaN" not in body
    json.loads(body)


def test_the_json_backstop_walks_a_result_only_when_it_holds_a_non_finite_number(monkeypatch):
    """The walk that replaces NaN was half the cost of every response and found
    nothing in nearly all of them: the encoder refuses a NaN by itself."""
    import sbfsem_web.json_response as jr

    walks = []
    real = jr.sanitize
    monkeypatch.setattr(jr, "sanitize", lambda value: walks.append(value) or real(value))
    clean = {"a": [1.5, 2, (3.25, None)], "b": {"c": "é", "d": True}}
    assert jr.SafeJSONResponse(clean).body == json.dumps(
        clean, ensure_ascii=False, separators=(",", ":")).encode()
    assert walks == []
    odd = {"a": [1.5, float("nan")], "b": {"c": float("inf"), "d": -float("inf")}}
    assert json.loads(jr.SafeJSONResponse(odd).body) == {"a": [1.5, None], "b": {"c": None, "d": None}}
    assert walks[0] is odd and not any(w is clean for w in walks)


def test_every_analysis_endpoint_returns_strict_json(client):
    """NaN and Infinity are not valid JSON; JSON.parse rejects both."""
    import json as _json

    paths = [
        "/api/health",
        "/api/volumes",
        "/api/volumes/i",
        "/api/neurons",
        "/api/neurons/i/943",
        "/api/neurons/i/943/nodes",
        "/api/neurons/i/943/edges",
        "/api/neurons/i/943/skeleton",
        "/api/neurons/i/943/mesh",
        "/api/neurons/i/943/synapses/RibbonPost/mesh",
        "/api/neurons/i/943/hull",
        "/api/neurons/i/943/ie-ratio",
        "/api/neurons/i/943/morphometrics",
        "/api/neurons/i/943/surface-area",
        "/api/neurons/i/943/dendrite-diameter",
        "/api/neurons/i/943/open-ended",
        "/api/neurons/i/943/closed-curves",
        "/api/neurons/i/943/stratification",
        "/api/neurons/i/943/stratification?omit_outliers=false",
        "/api/neurons/i/943/synapse-soma-distance/RibbonPost",
        "/api/neurons/i/943/synapse-soma-distance/GapJunction",
    ]
    for path in paths:
        response = client.get(path)
        assert response.status_code == 200, f"{path} -> {response.status_code}"
        assert "NaN" not in response.text, path
        assert "Infinity" not in response.text, path
        _json.loads(response.text)


def test_skeleton_check_endpoint(client):
    body = client.get("/api/neurons/i/943/skeleton/check").json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert set(body["counts"]) == {"loop", "fragment", "terminal", "jump", "hairpin", "spike", "spoke", "stub",
                                   "lamella"}
    assert sum(body["counts"].values()) == len(body["problems"])
    summary = body["summary"]
    assert summary["n_annotations"] > 0 and summary["section_thickness_um"] == pytest.approx(0.09)
    assert summary["rim_corrected_length_um"] <= summary["total_length_um"]
    for problem in body["problems"]:
        assert problem["anchor_id"] in problem["location_ids"] and problem["fix"] in ("viking", "export")
    assert client.get("/api/neurons/i/999999/skeleton/check").status_code == 404


class _FakeProvenance:
    """A volume that answers the provenance queries and the rewrite counts, and
    nothing else.  It notes whether each read came past the disk cache."""

    CREATED = "2019-04-01T12:00:00+00:00"
    LATER = "2019-04-08T12:00:00+00:00"
    PROVENANCE_SELECT = "ID,ParentID,Username,Created,LastModified,TypeCode,Z"

    def __init__(self):
        self._fresh = False
        self.reads = []          # True for a read made inside fresh()
        self.windows = []

    @contextlib.contextmanager
    def fresh(self):
        self._fresh = True
        try:
            yield
        finally:
            self._fresh = False

    def count_rewrites(self, start, end, created_before):
        self.windows.append((start, end, created_before))
        return 0

    def fetch_child_provenance(self, structure_id):
        self.reads.append(self._fresh)
        return [{"ID": 77, "TypeID": 35, "Username": "jk  ", "Label": "",
                 "Created": self.CREATED, "LastModified": self.CREATED}]

    def fetch_location_provenance(self, structure_id):
        self.reads.append(self._fresh)
        return [
            {"ID": 1, "ParentID": structure_id, "Username": "sarastokes ",
             "Created": self.CREATED, "LastModified": self.CREATED},
            {"ID": 2, "ParentID": structure_id, "Username": "jk ",
             "Created": self.CREATED, "LastModified": self.LATER},
        ]

    def fetch_location_provenance_by_parents(self, ids, batch_size=None):
        self.reads.append(self._fresh)
        return [{"ID": 3, "ParentID": 77, "Username": "jk ",
                 "Created": self.CREATED, "LastModified": self.CREATED}]

    def get_structure(self, structure_id):
        self.reads.append(self._fresh)
        return {"ID": structure_id, "Username": "sarastokes  "}


def test_a_cell_loaded_again_gets_a_new_mesh_job(client):
    """A finished job is kept ten minutes and shared by requests for the same
    render.  A cell loaded again (another registration setting, an update from
    Viking) must not be handed the surface built before: on 2026-09-23
    c21768's surface stayed put while its annotations moved up to 11 um."""
    import time
    from pathlib import Path

    params = "method=cylinder&pathway=original&smooth_iterations=0"
    first = client.get(f"/api/neurons/i/943/mesh-job?{params}").json()
    for _ in range(200):
        if client.get(f"/api/mesh-jobs/{first['job_id']}").json()["status"] == "done":
            break
        time.sleep(0.05)
    again = client.get(f"/api/neurons/i/943/mesh-job?{params}").json()
    assert again["job_id"] == first["job_id"]      # the same copy shares its finished job
    fixture = Path(__file__).resolve().parents[1] / "fixtures" / "i943.json"
    client.app.state.service.add_neuron(read_legacy_json(fixture))   # loaded again
    fresh = client.get(f"/api/neurons/i/943/mesh-job?{params}").json()
    assert fresh["job_id"] != first["job_id"]


def test_annotators_endpoint(client):
    """Shares of the cell's annotations, cell and children together, live."""
    svc = client.app.state.service
    saved = svc._clients.get("NeitzInferiorMonkey")
    fake = svc._clients["NeitzInferiorMonkey"] = _FakeProvenance()
    try:
        body = client.get("/api/neurons/i/943/annotators").json()
        # Live: every read went past the disk cache, which never expires.
        assert fake.reads and all(fake.reads)
        # The one later write is a session, and the rest of the volume was asked
        # about it; a quiet volume leaves it a revision.
        assert len(fake.windows) == 1
        assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
        assert body["annotations"] == 3 and body["on_cell"] == 2 and body["on_children"] == 1
        assert body["n_children"] == 1 and body["owner"] == "sarastokes"
        assert body["tolerance_s"] == 3600.0
        by = {a["username"]: a for a in body["annotators"]}
        assert by["jk"]["annotations"] == 2 and by["jk"]["structures"] == 1
        assert by["jk"]["revisions"] == 1 and body["revisions"] == 1
        assert by["sarastokes"]["as_placed"] == 1
        assert sum(a["fraction"] for a in body["annotators"]) == pytest.approx(1.0)
        # The tolerance is the caller's: a week is long enough to forgive that edit.
        loose = client.get("/api/neurons/i/943/annotators?tolerance_s=1209600").json()
        assert loose["revisions"] == 0 and loose["tolerance_s"] == 1209600.0
    finally:
        if saved is not None:
            svc._clients["NeitzInferiorMonkey"] = saved
        else:
            svc._clients.pop("NeitzInferiorMonkey", None)
    assert client.get("/api/neurons/i/999999/annotators").status_code == 404


def test_annotators_reports_an_unreachable_viking_rather_than_guessing(client):
    """The suite runs offline; a volume that cannot be asked is a 502, not an
    empty table that would read as "nobody annotated this"."""
    assert client.get("/api/neurons/i/943/annotators").status_code == 502


def test_bulk_swc_export(client):
    import io
    import zipfile

    response = client.get("/api/neurons/i/export-bulk/swc?ids=943&pattern=cell_{id}")
    assert response.status_code == 200 and response.headers["content-type"] == "application/zip"
    with zipfile.ZipFile(io.BytesIO(response.content)) as archive:
        assert sorted(archive.namelist()) == ["cell_943.swc", "manifest.csv"]
        swc = archive.read("cell_943.swc").decode()
        manifest = archive.read("manifest.csv").decode().splitlines()
    assert "# SECTION_THICKNESS_UM 0.0900" in swc and "# DROPPED_LINKS 0 " in swc
    assert "# OPTIONS branch_types=false" in swc
    assert manifest[0].startswith("structure_id,volume,label,file") and "cell_943.swc" in manifest[1]
    relaxed = client.get("/api/neurons/i/export-bulk/swc?ids=943&swc_relax=0.5&bracket=true")
    with zipfile.ZipFile(io.BytesIO(relaxed.content)) as archive:
        assert "# POSITIONS relaxed f=0.50 bound=outline:" in archive.read("c943.swc").decode()
        header, row = archive.read("manifest.csv").decode().splitlines()[:2]
    cells = dict(zip(header.split(","), row.split(","), strict=True))
    assert float(cells["length_floor_um"]) < float(cells["total_length_um"])
    assert cells["options"] == ("branch_types=false lamellae=false radius=stored "
                                "sampling=annotations relax=0.50 relax_bound=outline")
    assert int(cells["swc_rows"]) > 0 and float(cells["swc_length_um"]) > 0
    # The export options, and one position setting for every cell of an archive.
    options = client.get("/api/neurons/i/export-bulk/swc?ids=943&swc_sampling=sphere"
                         "&swc_radius=modal&swc_lamellae=true&live_registration=false"
                         "&section_corrections=off")
    assert options.status_code == 200
    with zipfile.ZipFile(io.BytesIO(options.content)) as archive:
        text = archive.read("c943.swc").decode()
        header, row = archive.read("manifest.csv").decode().splitlines()[:2]
    cells = dict(zip(header.split(","), row.split(","), strict=True))
    assert cells["options"] == "branch_types=false lamellae=true radius=modal sampling=sphere"
    assert "# SAMPLING sphere: " in text and "# R_COLUMN modal: " in text
    assert "lamellae=true" in text and "sampling=sphere" in text
    assert client.get("/api/neurons/i/export-bulk/swc?ids=943&section_corrections=sideways"
                      ).status_code == 400
    single = client.get("/api/neurons/i/943/export/swc?swc_sampling=sphere&swc_radius=modal")
    assert single.status_code == 200 and "# SAMPLING sphere: " in single.text
    assert "# R_COLUMN modal: " in single.text
    assert client.get("/api/neurons/i/943/export/swc?swc_relax=0.5&swc_lamellae=true"
                      ).status_code == 400
    assert client.get("/api/neurons/i/943/export/swc?swc_sampling=thin").status_code == 422
    assert client.get("/api/neurons/i/943/export/swc?swc_radius=mean").status_code == 422
    single = client.get("/api/neurons/i/943/export/swc?swc_relax=1&swc_relax_bound=radius")
    assert "# POSITIONS relaxed f=1.00 bound=radius:" in single.text
    assert client.get("/api/neurons/i/943/export/swc?swc_relax=0.5&swc_relax_bound=hull").status_code == 422
    assert client.get("/api/neurons/i/943/export/swc?swc_relax=2").status_code == 422
    for bad in ("ids=abc", "ids=", "ids=943&pattern=nothing", "ids=943&pattern=../c{id}",
                "ids=" + ",".join(str(i) for i in range(201))):
        assert client.get(f"/api/neurons/i/export-bulk/swc?{bad}").status_code in (400, 422), bad


def test_morphometrics_endpoint(client):
    body = client.get("/api/neurons/i/943/morphometrics").json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert body["total_length_um"] > body["dendritic_length_um"] > 0
    assert body["n_tips"] > 0 and body["n_branch_points"] > 0
    # The floor under the cable length costs seconds, so it is on request.
    assert body["length_floor_um"] is None
    bracketed = client.get("/api/neurons/i/943/morphometrics?bracket=true").json()
    assert 0 < bracketed["length_floor_um"] < bracketed["total_length_um"]
    assert bracketed["length_floor_by_radius_um"] > 0
    # The rim-corrected length is reported beside the uncorrected one.
    assert body["rim_corrected_length_um"] == pytest.approx(
        body["total_length_um"] - body["spoke_length_um"])
    assert len(body["extent_um"]) == 3
    assert client.get("/api/neurons/i/943/morphometrics?soma_fraction=0").status_code == 422


def test_swc_export_branch_typing_is_a_switch(client):
    default = client.get("/api/neurons/i/943/export/swc").text
    plain = client.get("/api/neurons/i/943/export/swc?swc_branch_types=false").text
    types = lambda text: {int(line.split()[1]) for line in text.splitlines()  # noqa: E731
                          if line and not line.startswith("#")}
    assert {5, 6} <= types(default)
    assert types(plain) == {1, 3}
    assert "# TYPE_CODES" in plain


def test_bad_parameters_are_rejected_not_crashed(client):
    assert client.get("/api/neurons/i/943/mesh?reduce_fraction=5").status_code == 422
    assert client.get("/api/neurons/i/943/stratification?num_bins=0").status_code == 422
    assert client.get("/api/network?source=i&ids=abc").status_code == 422
    assert client.get("/api/neurons/i/943/tortuosity?location_a=1&location_b=2").status_code == 400
    assert client.post("/api/neurons", json={"source": "i"}).status_code == 422
    assert client.post("/api/neurons", json={"id": 943, "source": "i",
                                             "section_corrections": "sideways"}).status_code == 422


def test_a_load_body_reads_a_string_flag_as_the_boolean_it_spells(client, monkeypatch):
    """``bool("false")`` is true: a flag sent as text used to switch the option on."""
    seen = {}

    def load(neuron_id, source, **options):
        seen.update(options, neuron_id=neuron_id, source=source)
        raise ValueError("stop here")

    monkeypatch.setattr(client.app.state.service, "load_neuron", load)
    body = {"id": 943, "source": "i", "refresh": "false", "include_synapses": "false",
            "live_registration": "false", "check_fresh": "false", "transform": "None"}
    assert client.post("/api/neurons", json=body).status_code == 400
    assert seen["refresh"] is False and seen["include_synapses"] is False
    assert seen["live_registration"] is False and seen["transform"] == "None"
    assert seen["neuron_id"] == 943 and seen["source"] == "NeitzInferiorMonkey"
    # What was already true stays true: defaults, and null read as false.
    seen.clear()
    client.post("/api/neurons", json={"id": 943})
    assert seen["include_synapses"] is True and seen["refresh"] is False
    assert seen["live_registration"] is None and seen["transform"] == "Standard"
    assert seen["source"] == "NeitzInferiorMonkey"
    seen.clear()
    client.post("/api/neurons", json={"id": 943, "include_synapses": None, "refresh": None})
    assert seen["include_synapses"] is False and seen["refresh"] is False
    # A flag that is neither is refused, not guessed at.
    assert client.post("/api/neurons", json={"id": 943, "refresh": "maybe"}).status_code == 422
    assert client.post("/api/neurons", json={"id": 943, "source": None}).status_code == 404


def test_an_unknown_method_is_a_400_on_the_mesh_and_export_routes(client):
    for path in ("/api/neurons/i/943/mesh", "/api/neurons/i/943/export/stl",
                 "/api/neurons/i/943/mesh.glb", "/api/neurons/i/943/mesh-job"):
        r = client.get(path, params={"method": "bogus"})
        if path.endswith("mesh-job"):
            # A job reports it on its poll, as it reports every build that cannot run.
            assert r.status_code == 200
            job = r.json()["job_id"]
            for _ in range(100):
                poll = client.get(f"/api/mesh-jobs/{job}").json()
                if poll["status"] != "queued" and poll["status"] != "running":
                    break
                time.sleep(0.05)
            assert poll["status"] == "error" and "method must be one of" in poll["detail"]
        else:
            assert r.status_code == 400 and "method must be one of" in r.json()["detail"], path


def test_the_web_app_corrects_by_the_field_unless_asked_otherwise(client):
    # Viking's service removed its curve fit as a default on 2026-10-27 (1.5.0): the
    # residual field on every volume, ending the user's decisions of 2026-09-24 (the
    # fit) and 2026-10-20 (field + fit on the Neitz lab's volumes).  The library's own
    # default stays off.
    assert client.app.state.service.correction_mode == "neighbor"


def test_the_web_app_corrects_every_volume_by_the_field(client):
    # A cell is drawn through the current section transforms and corrected by the
    # field; the page learns each volume's default from /api/volumes.
    svc = client.app.state.service
    volumes = {v["name"]: v for v in client.get("/api/volumes").json()}
    for name in ("NeitzInferiorMonkey", "NeitzNasalMonkey", "NeitzTemporalMonkey", "NeitzCped"):
        assert svc.default_correction(name) == "neighbor"
        assert volumes[name]["lab"] == "Neitz"
        assert volumes[name]["default_correction"] == "neighbor"
        assert volumes[name]["default_registration"] is True
    for name in ("RC1", "RC2", "RPC1", "RPC2"):
        assert volumes[name]["lab"] == "Marc"
        assert volumes[name]["default_correction"] == "neighbor"


def test_the_volume_list_says_which_volumes_start_flipped(client):
    # The page starts RC2 with Flip Z on until it is set by hand there.
    # Since 2.124.0 Flatten IPL too, off where no site admin chose how the volume is flattened.
    volumes = {v["name"]: v for v in client.get("/api/volumes").json()}
    assert volumes["RC2"]["display_defaults"] == {"flip_z": True, "ipl_flatten": False}
    for name in ("NeitzInferiorMonkey", "RC1", "RPC1", "RPC2", "DemoVolume"):
        assert volumes[name]["display_defaults"] == {"flip_z": False, "ipl_flatten": False}, name


def test_an_old_environment_naming_a_retired_mode_is_the_field(monkeypatch):
    """A server whose environment still names curvefit or all (the unit, secrets.env)
    corrects by the field: no request carries 2 or 3."""
    from fastapi.testclient import TestClient

    from sbfsem_web.app import create_app

    monkeypatch.setenv("SBFSEM_SECTION_CORRECTIONS", "curvefit")
    monkeypatch.setenv("SBFSEM_SECTION_CORRECTIONS_NEITZ", "all")
    app = create_app()
    with TestClient(app) as old:
        svc = old.app.state.service
        assert svc.default_correction("RC1") == svc.default_correction("NeitzCped") == "neighbor"


def test_a_load_naming_a_retired_mode_is_accepted(client):
    """A saved session, Look or API caller from before 2026-10-27 may send curvefit or
    all: never a 422 for that."""
    svc = client.app.state.service
    svc.offline = True
    for name in ("curvefit", "all", "CurveFit", "Field + fit", True, "neighbor", "off"):
        r = client.post("/api/neurons", json={"id": 987654321, "source": "i",
                                              "section_corrections": name})
        assert r.status_code != 422, (name, r.text)
    assert client.post("/api/neurons", json={"id": 1, "source": "i",
                                             "section_corrections": "sideways"}).status_code == 422


def test_index_stamps_asset_urls(client):
    """A changed asset must not be served from a browser's cache."""
    import re

    from sbfsem import __version__
    from sbfsem_web.app import asset_version

    html = client.get("/").text
    assert "__SBFSEM_VERSION__" not in html
    version = asset_version()
    assert version.startswith(f"{__version__}-")
    assert f"/static/js/app.js?v={version}" in html
    assert f"/static/css/app.css?v={version}" in html
    assert client.get(f"/static/js/app.js?v={version}").status_code == 200
    # Every asset reference carries a stamp.
    for match in re.findall(r'"/static/(?:js|css)/[^"]+"', html):
        assert "?v=" in match, match


def test_asset_version_tracks_file_changes():
    """Editing a served file changes the cache key, even at the same version.

    Skipped against a hardened install, where the package tree is root-owned and
    read-only on purpose — the staleness this guards against is a development
    concern, and assets that cannot change cannot go stale.
    """
    import os

    from sbfsem_web.app import STATIC_DIR, asset_version

    target = STATIC_DIR / "js" / "app.js"
    if not os.access(target, os.W_OK):
        pytest.skip("package tree is read-only (production install)")

    before = asset_version()
    original = target.stat().st_mtime_ns
    try:
        os.utime(target, ns=(original + 1_000_000_000, original + 1_000_000_000))
        assert asset_version() != before
    finally:
        os.utime(target, ns=(original, original))
    assert asset_version() == before


# -- saved documents -------------------------------------------------------
@pytest.fixture
def save_client(tmp_path, monkeypatch):
    monkeypatch.setenv("SBFSEM_SAVE_DIR", str(tmp_path / "saves"))
    monkeypatch.setenv("SBFSEM_OFFLINE", "1")
    with TestClient(create_app()) as c:
        yield c


def test_saves_round_trip(save_client):
    assert save_client.get("/api/saves").json() == []
    assert save_client.post("/api/saves", json={"name": "Project A"}).status_code == 201

    doc = {"schema": 1, "neurons": [{"id": 1178}]}
    put = save_client.put("/api/saves/Project A/run one", json=doc)
    assert put.status_code == 200
    assert put.json()["name"] == "run one"

    assert [f["name"] for f in save_client.get("/api/saves/Project A").json()] == ["run one"]
    assert save_client.get("/api/saves/Project A/run one").json() == doc

    folders = save_client.get("/api/saves").json()
    assert folders[0]["name"] == "Project A" and folders[0]["files"] == 1

    assert save_client.delete("/api/saves/Project A/run one").status_code == 204
    assert save_client.get("/api/saves/Project A").json() == []


@pytest.mark.parametrize("name", [
    "../etc", "..", ".", "/etc/passwd", "a/b", "a\\b", ".hidden", "",
    "con", "x" * 64,
])
def test_saves_reject_unsafe_folder_names(save_client, name, tmp_path):
    """Traversal and reserved names are refused, and nothing lands outside."""
    r = save_client.post("/api/saves", json={"name": name})
    assert r.status_code == 400, f"{name!r} was accepted"
    base = tmp_path / "saves"
    strays = [p for p in tmp_path.rglob("*") if p != base and base not in p.parents]
    assert not strays, strays


@pytest.mark.parametrize("name", ["../escape", "..", "a/b", ".env", "x" * 64])
def test_saves_reject_unsafe_document_names(save_client, name):
    """Any status but 2xx is fine: some of these never reach the handler.

    A literal ``..`` in the path is normalised away by the HTTP layer before
    routing, which is a rejection in its own right; the encoded case below is
    the one that reaches the name validation.
    """
    save_client.post("/api/saves", json={"name": "Safe"})
    r = save_client.put(f"/api/saves/Safe/{name}", json={"x": 1})
    assert r.status_code >= 400, f"{name!r} was accepted"


@pytest.mark.parametrize("encoded", ["%2e%2e%2fescape", "%2e%2e", "a%2fb", "%2e env"])
def test_saves_reject_percent_encoded_traversal(save_client, encoded, tmp_path):
    """Encoded separators survive routing, so validation has to catch them."""
    save_client.post("/api/saves", json={"name": "Safe"})
    r = save_client.put(f"/api/saves/Safe/{encoded}", json={"x": 1})
    assert r.status_code >= 400, f"{encoded!r} was accepted"
    base = tmp_path / "saves"
    strays = [p for p in tmp_path.rglob("*") if p != base and base not in p.parents]
    assert not strays, strays


def test_saves_reject_encoded_traversal_in_folder(save_client, tmp_path):
    r = save_client.put("/api/saves/%2e%2e/doc", json={"x": 1})
    assert r.status_code >= 400
    base = tmp_path / "saves"
    assert not [p for p in tmp_path.rglob("*") if p != base and base not in p.parents]


def test_saves_enforce_the_size_limit(save_client):
    """The quota is the only bound on an unauthenticated writer, so it must hold."""
    save_client.post("/api/saves", json={"name": "Big"})
    huge = {"blob": "x" * (6 * 1024 * 1024)}
    r = save_client.put("/api/saves/Big/huge", json=huge)
    assert r.status_code == 507
    assert save_client.get("/api/saves/Big").json() == []


def test_an_oversize_document_is_refused_before_it_is_read(save_client, monkeypatch):
    """nginx lets 64 MB through for the neuron upload; the saves are capped at 5 MB, and
    the declared length decides without the route parsing the body."""
    from sbfsem_web.saves import SaveStore

    save_client.post("/api/saves", json={"name": "Big"})
    reached = []
    monkeypatch.setattr(SaveStore, "write", lambda *args, **kw: reached.append(args))
    body = b'{"blob": "' + b"x" * (6 * 1024 * 1024) + b'"}'
    r = save_client.put("/api/saves/Big/huge", content=body, headers={"content-type": "application/json"})
    assert r.status_code == 507 and "6144 kB exceeds the 5120 kB limit" in r.json()["detail"]
    assert reached == []
    # The folder route is capped the same way, and a small one still goes through.
    r = save_client.post("/api/saves", content=body, headers={"content-type": "application/json"})
    assert r.status_code == 507
    monkeypatch.undo()
    assert save_client.put("/api/saves/Big/small", json={"x": 1}).status_code == 200


def test_the_size_cap_is_on_the_body_as_sent_and_says_so(save_client):
    """The declared-length check cannot know what the store will write, so its limit is on
    the request body as sent, and its message says what the limit is on.  A document that
    the store keeps at 2.8 MB, pretty-printed past 5 MB, is refused (a script's problem:
    the viewer sends compact JSON); the same document sent compact is stored."""
    import json

    save_client.post("/api/saves", json={"name": "Pretty"})
    document = {"rows": [[i, i + 1, i + 2] for i in range(60_000)]}
    from sbfsem_web.saves import MAX_FILE_BYTES, _dumps

    stored = len(_dumps(document, indent=1))
    padded = json.dumps(document, indent=10).encode("utf-8")
    compact = json.dumps(document, separators=(",", ":")).encode("utf-8")
    assert stored < MAX_FILE_BYTES < len(padded) and len(compact) < stored, (stored, len(padded))
    headers = {"content-type": "application/json"}
    refused = save_client.put("/api/saves/Pretty/doc", content=padded, headers=headers)
    assert refused.status_code == 507
    detail = refused.json()["detail"]
    assert f"{len(padded) // 1024} kB exceeds the {MAX_FILE_BYTES // 1024} kB limit" in detail
    assert "request body as sent" in detail and "compact" in detail
    assert save_client.put("/api/saves/Pretty/doc", content=compact, headers=headers).status_code == 200
    assert save_client.get("/api/saves/Pretty/doc").json() == document
    # And the other way, which only the store can judge, by what it writes: nested lists are
    # small compact and large indented (every level of every chain starts a line of its own).
    chain: list = []
    for _ in range(400):
        chain = [chain]
    nested = {"chains": [chain] * 50}
    body = json.dumps(nested, separators=(",", ":")).encode("utf-8")
    assert len(body) < MAX_FILE_BYTES < len(_dumps(nested, indent=1)), (len(body), len(_dumps(nested, indent=1)))
    refused = save_client.put("/api/saves/Pretty/nested", content=body, headers=headers)
    assert refused.status_code == 507 and "request body as sent" not in refused.json()["detail"]


def test_a_document_json_cannot_hold_is_a_400_not_a_500(save_client):
    """A client other than the browser's (whose JSON.stringify writes null) can send NaN."""
    save_client.post("/api/saves", json={"name": "Odd"})
    r = save_client.put("/api/saves/Odd/nan", content=b'{"x": NaN}',
                        headers={"content-type": "application/json"})
    assert r.status_code == 400 and "JSON" in r.json()["detail"]
    assert save_client.get("/api/saves/Odd").json() == []


def test_a_corrupt_saved_document_is_a_400_that_names_it(save_client, tmp_path):
    save_client.post("/api/saves", json={"name": "Old"})
    save_client.put("/api/saves/Old/good", json={"x": 1})
    (tmp_path / "saves" / "Old" / "torn.json").write_text('{"x": [1, 2', encoding="utf-8")
    (tmp_path / "saves" / "Old" / "binary.json").write_bytes(b"\xff\xfe\x00")
    for name in ("torn", "binary"):
        r = save_client.get(f"/api/saves/Old/{name}")
        assert r.status_code == 400 and f"'{name}' is not a readable document" in r.json()["detail"], name
    assert save_client.get("/api/saves/Old/good").json() == {"x": 1}
    assert [f["name"] for f in save_client.get("/api/saves/Old").json()] == ["binary", "good", "torn"]


def test_saves_writing_to_a_missing_folder_is_a_clean_error(save_client):
    r = save_client.put("/api/saves/Nope/doc", json={"x": 1})
    assert r.status_code == 400
    assert "folder" in r.json()["detail"].lower()


def test_render_prefs_roundtrip(client, tmp_path, swap_state):
    """A render attached to a cell persists on the server and comes back with
    the cell's detail, so every future load starts from it."""
    from sbfsem_web.saves import CellRenderStore

    swap_state(client.app.state, "cell_renders", CellRenderStore(tmp_path / "cell-renders"))

    assert client.get("/api/neurons/i/943/render-prefs").json() == {"render": None}
    put = client.put("/api/neurons/i/943/render-prefs",
                     json={"pathway": "voxel", "tie_um": 15})
    assert put.status_code == 200
    stored = put.json()["render"]
    assert stored["pathway"] == "voxel" and stored["tie_um"] == 15.0

    got = client.get("/api/neurons/i/943/render-prefs").json()["render"]
    assert got["pathway"] == "voxel"
    detail = client.get("/api/neurons/i/943").json()
    assert detail["attached_render"]["pathway"] == "voxel"

    assert client.delete("/api/neurons/i/943/render-prefs").json() == {"removed": True}
    assert client.get("/api/neurons/i/943/render-prefs").json() == {"render": None}
    assert client.get("/api/neurons/i/943").json()["attached_render"] is None

    # Junk options are rejected by the same validation the mesh endpoint uses.
    assert client.put("/api/neurons/i/943/render-prefs",
                      json={"pathway": "bogus"}).status_code == 422


def test_an_attached_render_keeps_the_cut_and_the_strata_coloring(client, tmp_path, swap_state):
    """The viewer sends its whole render; the body used to be the diff's, which
    leaves the view's own options out, so a Clip IPL came back as no clip."""
    from sbfsem_web.saves import CellRenderStore

    swap_state(client.app.state, "cell_renders", CellRenderStore(tmp_path / "cell-renders"))
    sent = {"pathway": "voxel", "clip_ipl": 0.4, "keep_above": False, "color_by_strata": True,
            "clip_z": 12.5}
    stored = client.put("/api/neurons/i/943/render-prefs", json=sent).json()["render"]
    for key, value in sent.items():
        assert stored[key] == value, key
    assert client.get("/api/neurons/i/943").json()["attached_render"]["clip_ipl"] == 0.4
    # A cut that is off stays out of the document (a null would read as a value),
    # and the mesh options' own bounds still apply.
    off = client.put("/api/neurons/i/943/render-prefs", json={"clip_ipl": None, "clip_z": None}).json()
    assert "clip_ipl" not in off["render"] and "clip_z" not in off["render"]
    assert off["render"]["keep_above"] is True and off["render"]["color_by_strata"] is False
    assert client.put("/api/neurons/i/943/render-prefs",
                      json={"smooth_iterations": 51}).status_code == 422


def test_an_attached_render_needs_a_structure_id_and_a_bounded_number_of_them(
        client, tmp_path, monkeypatch, swap_state):
    from sbfsem_web import saves
    from sbfsem_web.saves import CellRenderStore

    swap_state(client.app.state, "cell_renders", CellRenderStore(tmp_path / "cell-renders"))
    for bad in ("0", "-5", str(2**31)):
        for method in ("get", "put", "delete"):
            kwargs = {"json": {}} if method == "put" else {}
            r = getattr(client, method)(f"/api/neurons/i/{bad}/render-prefs", **kwargs)
            assert r.status_code == 422, (method, bad)
    assert not list((tmp_path / "cell-renders").rglob("*.json"))
    # Past the cap a new cell is refused as the saves are (507); a cell that has
    # one may still replace it.
    monkeypatch.setattr(saves, "MAX_ATTACHED_RENDERS", 2)
    for cell in (1, 2):
        assert client.put(f"/api/neurons/i/{cell}/render-prefs", json={}).status_code == 200
    assert client.put("/api/neurons/i/3/render-prefs", json={}).status_code == 507
    assert client.put("/api/neurons/i/2/render-prefs", json={"tie_um": 5}).status_code == 200


def test_colormap_tables_js_is_generated_from_the_registry():
    """The app colors from the same MATLAB tables the library ships.

    Regenerate with ``python -m sbfsem.util.colormaps > src/sbfsem_web/static/js/colormap-tables.js``.
    """
    from importlib import resources

    from sbfsem.util.colormaps import js_tables_source

    shipped = resources.files("sbfsem_web").joinpath("static", "js", "colormap-tables.js")
    assert shipped.read_text(encoding="utf-8") == js_tables_source()


def test_locate_finds_a_loaded_annotation_and_404s_an_unknown_one(client):
    """The pick readout's Goto Location ID: a loaded cell answers for its own
    annotations in its micron frame; an id nobody knows is a 404 (offline
    here, so Viking cannot be asked)."""
    nodes = client.get("/api/neurons/i/943/nodes").json()
    node = nodes[0]
    found = client.get(f"/api/volumes/i/locations/{node['id']}").json()
    assert found["loaded"] is True
    assert found["structure_id"] == 943
    assert found["xyz_um"] == pytest.approx(node["xyz_um"])
    assert len(found["viking"]) == 3 and all(isinstance(v, int) for v in found["viking"])
    assert client.get("/api/volumes/i/locations/987654321").status_code == 404


def test_voxel2_pathway_is_accepted_everywhere(client, tmp_path, swap_state):
    """The fifth pathway passes the same validation as the others: the mesh
    endpoint, attached renders and the diff body."""
    from sbfsem_web.saves import CellRenderStore

    swap_state(client.app.state, "cell_renders", CellRenderStore(tmp_path / "cell-renders"))
    put = client.put("/api/neurons/i/943/render-prefs",
                     json={"pathway": "voxel2", "voxel2_um": 0.1, "voxel2_faces": 0})
    assert put.status_code == 200
    stored = put.json()["render"]
    assert stored["pathway"] == "voxel2" and stored["voxel2_um"] == 0.1
    assert stored["voxel2_faces"] == 0
    assert client.put("/api/neurons/i/943/render-prefs",
                      json={"pathway": "voxel2", "voxel2_um": 5}).status_code == 422
    started = client.get("/api/neurons/i/943/mesh-job?pathway=voxel2&voxel2_um=0.2")
    assert started.status_code == 200


# -- linked neurons and connectivity, with Viking faked --------------------
class _FakeViking:
    """Answers the link queries the report and a connectivity query make."""

    def __init__(self):
        self.calls = []

    # getAllLinkedNeurons: one row per synapse in either orientation, so the
    # right one is picked whatever the synapse's type.
    def fetch_structure_links(self, ids, batch_size=None):
        rows = []
        for sid in ids:
            rows.append({"SourceID": sid, "TargetID": 9000 + sid,
                         "Source": {"ID": sid, "ParentID": 943},
                         "Target": {"ID": 9000 + sid, "ParentID": 555}})
            rows.append({"SourceID": 8000 + sid, "TargetID": sid,
                         "Source": {"ID": 8000 + sid, "ParentID": 777},
                         "Target": {"ID": sid, "ParentID": 943}})
        return rows

    def get_labels(self, ids):
        return {555: "ON parasol", 777: "AC"}

    # Connectivity: c943 -ConvPre-> c555 -RibbonPre-> c777
    def fetch_links_by_parent_structures(self, ids, batch_size=None):
        self.calls.append(sorted(ids))
        links = [
            {"SourceID": 1, "TargetID": 2, "Bidirectional": False,
             "Source": {"ID": 1, "ParentID": 943, "TypeID": 34, "Tags": ""},
             "Target": {"ID": 2, "ParentID": 555, "TypeID": 35, "Tags": ""}},
            {"SourceID": 3, "TargetID": 4, "Bidirectional": False,
             "Source": {"ID": 3, "ParentID": 555, "TypeID": 73, "Tags": ""},
             "Target": {"ID": 4, "ParentID": 777, "TypeID": 35, "Tags": ""}},
        ]
        ids = set(ids)
        return [r for r in links
                if r["Source"]["ParentID"] in ids or r["Target"]["ParentID"] in ids]

    # Completeness (2.136.0): c555 has a soma in the volume, c777 does not.
    def structures_with_wide_annotation(self, ids, min_radius):
        self.calls.append(("wide", sorted(ids), round(min_radius, 3)))
        return {555} & set(ids)

    def get_structures_brief(self, ids):
        labels = {943: "GC", 555: "ON parasol", 777: "AC"}
        return {i: {"label": labels.get(i, ""), "type_id": 1, "parent_id": None} for i in ids}

    def query_labels(self, search=None):
        return [{"ID": 943, "Label": "GC", "TypeID": 1},
                {"ID": 555, "Label": "ON parasol", "TypeID": 1}]

    # The report asks whether the cell changed since it was loaded: a Viking
    # without the freshness action, whose per-cell fallback cannot answer either.
    def structure_freshness(self, ids, *, depth=0):
        from sbfsem.io.odata import ODataError
        raise ODataError("no such action")

    @contextlib.contextmanager
    def fresh(self):
        yield

    def get_last_annotations(self, structure_id, n=1):
        from sbfsem.io.odata import ODataError
        raise ODataError("not answered")


@pytest.fixture
def faked_viking(client):
    svc = client.app.state.service
    fake = _FakeViking()
    saved = svc._clients.get("NeitzInferiorMonkey")
    svc._clients["NeitzInferiorMonkey"] = fake
    # Links are cached on the neuron; start each test from Viking.
    neuron = svc.neuron(943, "i")
    neuron.links = None
    svc._link_graphs.clear()
    yield fake
    neuron.links = None
    if saved is not None:
        svc._clients["NeitzInferiorMonkey"] = saved
    else:
        svc._clients.pop("NeitzInferiorMonkey", None)


def test_linked_neurons_report(client, faked_viking):
    body = client.get("/api/neurons/i/943/linked-neurons").json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert body["order"] == "neuron"
    assert body["n_synapses"] >= 1
    assert body["n_linked"] == body["n_synapses"] - body["n_unlinked"]
    assert body["n_partners"] >= 1
    row = body["rows"][0]
    assert set(row) == {"neuron_id", "synapse_id", "synapse_type", "neuron_label",
                        "direction", "synapse_xyz_um", "tags", "tag_status",
                        "suggested_tag", "label_details", "location_id", "synapse_shift_um", "ipl_depth_pct"}
    assert row["synapse_shift_um"] is None  # no section correction on this cell
    # Inferior has IPL boundary markers: each synapse has a depth, by the method asked.
    assert body["has_depth"] is True and body["ipl_method"] == "column"
    assert all(r["ipl_depth_pct"] is None or isinstance(r["ipl_depth_pct"], float) for r in body["rows"])
    normal = client.get("/api/neurons/i/943/linked-neurons?ipl_method=normal").json()
    assert normal["ipl_method"] == "normal"
    assert client.get("/api/neurons/i/943/linked-neurons?ipl_method=sideways").status_code == 422
    assert body["partners"][0]["count"] >= 1
    # When Viking was asked (every request), that it answered, and that whether
    # the cell changed since its load could not be told here.
    assert body["asked_at"] and body["answered_from"] is None and body["freshness"] is None
    # The sorted-script ordering is a query away.
    typed = client.get("/api/neurons/i/943/linked-neurons?order=type").json()
    assert typed["order"] == "type"
    assert [r["synapse_type"] for r in typed["rows"]] == sorted(
        r["synapse_type"] for r in typed["rows"])
    assert client.get("/api/neurons/i/943/linked-neurons?order=random").status_code == 422
    assert client.get("/api/neurons/i/99999999/linked-neurons").status_code == 404


def test_linked_neurons_downloads(client, faked_viking):
    csv = client.get("/api/neurons/i/943/linked-neurons.csv")
    assert csv.status_code == 200
    assert csv.headers["content-type"].startswith("text/csv")
    # The volume travels with the ID in the filename (ground rule 11).
    assert 'filename="c943-NeitzInferiorMonkey-linked-neurons.csv"' in csv.headers["content-disposition"]
    assert csv.text.splitlines()[0].startswith("NeuronID,SynapseID,SynapseType,NeuronLabel,")
    # The MATLAB columns keep their places; the depth comes last.
    assert csv.text.splitlines()[0].endswith(",LocationID,LabelDetails,IPLDepth_pct")

    xlsx = client.get("/api/neurons/i/943/linked-neurons.xlsx?order=type")
    assert xlsx.status_code == 200
    assert xlsx.headers["content-type"].startswith("application/vnd.openxmlformats")
    assert xlsx.content[:2] == b"PK"
    assert client.get("/api/neurons/i/943/linked-neurons.txt").status_code == 400


def test_composition_endpoint(client, faked_viking):
    """What c943's synapses connect to, by partner class, inputs and outputs apart."""
    base = "/api/neurons/i/943/composition"
    body = client.get(base).json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert body["group_by"] == "class" and body["has_depth"] is True
    sides = {s["side"]: s for s in body["sides"]}
    assert set(sides) == {"input", "output", "other", "glial"}
    for side in sides.values():
        assert side["n_contacts"] == sum(g["contacts"] for g in side["groups"])
        known = [g for g in side["groups"] if g["identified"]]
        assert side["n_identified"] == sum(g["contacts"] for g in known)
        if known:
            assert abs(sum(g["share_of_identified_pct"] for g in known) - 100.0) < 1e-6
        for g in side["groups"]:
            assert g["color"].startswith("#") and sum(g["by_type"].values()) == g["contacts"]
    # The fake's labels: "AC" reads as AC, "ON parasol" as GC (parasol is a ganglion cell word).
    assert {x["label"]: x["counted"] for x in body["labels"]} == {"AC": "AC", "ON parasol": "GC"}
    # A label map names a class for a label, whatever its case and spacing.
    mapped = client.post(base, json={"label_map": {"on  PARASOL": "ON parasol GC"}}).json()
    seen = {g["group"] for s in mapped["sides"] for g in s["groups"]}
    assert "ON parasol GC" in seen and "GC" not in seen
    assert next(x for x in mapped["labels"] if x["label"] == "ON parasol")["mapped"] == "ON parasol GC"
    # A class named like the unknown groups is refused.
    assert client.post(base, json={"label_map": {"AC": "(not linked)"}}).status_code == 400
    # By partner, a group per cell with its ID; by stratum, the unit is the synapse.
    partners = client.get(base + "?group_by=partner").json()
    assert all(g["partner_id"] for s in partners["sides"] for g in s["groups"] if g["identified"])
    strata = client.get(base + "?group_by=stratum").json()
    assert all(s["unit"] == "synapse" for s in strata["sides"])
    # A person's groups by partner ID; an ID that is neither a synapse nor a partner is listed.
    grouped = client.post(base, json={"group_by": "group",
                                      "groups": [{"name": "the AC", "ids": [777]},
                                                 {"name": "nobody", "ids": [123456]}]}).json()
    assert grouped["ids_not_found"] == [123456]
    assert client.get(base + "?group_by=shape").status_code == 422
    assert client.get("/api/neurons/i/99999999/composition").status_code == 404


def test_composition_downloads(client, faked_viking):
    base = "/api/neurons/i/943/composition"
    csv = client.get(base + ".csv")
    assert csv.status_code == 200 and csv.headers["content-type"].startswith("text/csv")
    assert 'filename="c943-NeitzInferiorMonkey-composition.csv"' in csv.headers["content-disposition"]
    assert csv.text.splitlines()[0] == ("Side,Group,Identified,Contacts,Synapses,Partners,Share_pct,"
                                        "ShareOfIdentified_pct,PartnerID,PartnerLabel")
    xlsx = client.post(base + ".xlsx", json={"label_map": {"AC": "amacrine"}})
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"
    import openpyxl
    book = openpyxl.load_workbook(io.BytesIO(xlsx.content))
    assert {"Inputs", "Outputs", "Other contacts", "Contacts", "Label map", "About"} <= set(book.sheetnames)
    bar = client.get(base + ".bar.png?side=other")
    assert bar.status_code == 200 and bar.content[:4] == b"\x89PNG"
    assert "c943-NeitzInferiorMonkey-other-composition-bar.png" in bar.headers["content-disposition"]
    assert client.get(base + ".pie.svg").headers["content-type"].startswith("image/svg")
    assert client.get(base + ".txt").status_code == 400


def test_composition_of_several_cells(client, faked_viking):
    body = client.post("/api/composition/cells", json={
        "cells": [{"source": "i", "id": 943}, {"source": "i", "id": 99999999}], "side": "other"}).json()
    assert [c["neuron_id"] for c in body["cells"]] == [943, 99999999]
    assert body["cells"][0]["error"] == "" and "not loaded" in body["cells"][1]["error"]
    assert body["share"] == "share_of_identified_pct" and body["unit"] == "contact"
    for row in body["rows"]:
        assert len(row["values"]) == 1
        if row["identified"]:
            assert row["pooled_pct"] == pytest.approx(row["values"][0])
    # Each cell is answered from the copy the page names, as ?copy= does for one cell.
    tag = client.get("/api/neurons/i/943").json()["summary"]["copy_tag"]
    held = client.post("/api/composition/cells", json={"cells": [{"source": "i", "id": 943, "copy": tag}]})
    assert held.status_code == 200 and held.json()["cells"][0]["error"] == ""
    csv = client.post("/api/composition/cells.csv", json={"cells": [{"source": "i", "id": 943}]})
    assert csv.status_code == 200 and csv.text.startswith("Group,Identified,NeitzInferiorMonkey c943,")
    # One cell: nothing to test the counts against.
    assert held.json()["test"] is None
    assert client.post("/api/composition/cells", json={"cells": []}).status_code == 422
    assert client.post("/api/composition/cells", json={
        "cells": [{"source": "i", "id": 943}], "group_by": "group"}).status_code == 422


def test_type_connectivity_endpoints(client, faked_viking):
    """Connectivity by type (2.107.0): the cells, every connection, the tables at a
    threshold, then the tables again and the files from the rows the page holds."""
    body = client.post("/api/connectivity/types", json={
        "source": "i", "cells": [{"id": 943}, {"id": 99999999}]}).json()
    assert body["source"] == "NeitzInferiorMonkey" and body["group_by"] == "class"
    cells = {c["neuron_id"]: c for c in body["cells"]}
    assert cells[943]["error"] == "" and cells[943]["label"] == "ON mBC" and cells[943]["group"] == "BC"
    assert "not loaded" in cells[99999999]["error"]
    conns = body["connections"]
    assert conns and all(c["pre_id"] == 943 or c["post_id"] == 943 for c in conns)
    for c in conns:
        if c["post_id"] == 943:
            assert c["counted_on"] == "post" and c["post_inputs"] == cells[943]["inputs"]
            assert c["input_fraction"] == pytest.approx(c["synapses"] / cells[943]["inputs"])
        else:
            assert c["counted_on"] == "pre" and c["input_fraction"] is None
    tables = body["tables"]
    assert tables["threshold"] == 1 and tables["cells"] == [943] and tables["groups"][0] == "BC"
    total = sum(p["synapses"] for p in tables["pairs"])
    assert total == sum(c["synapses"] for c in conns)
    assert tables["max_synapses"] == max(c["synapses"] for c in conns)
    # One loaded cell: no pair of loaded cells to test, nothing shared.
    assert all(p["pairs_tested"] == 0 for p in tables["pairs"]) and tables["shared"] == []
    assert tables["partners"]["shared"] == 0 and tables["shared_min_cells"] == 2
    every = client.post("/api/connectivity/types", json={"source": "i", "cells": [{"id": 943}],
                                                         "shared_min_cells": 1}).json()["tables"]
    assert len(every["shared"]) == every["partners"]["n"] == len({c["pre_id"] for c in conns if c["post_id"] == 943})
    assert every["partners"]["synapses_mean"] == pytest.approx(
        sum(s["synapses"] for s in every["shared"]) / len(every["shared"]))

    held = {"source": "i", "cells": body["cells"], "connections": conns, "threshold": 2}
    again = client.post("/api/connectivity/types/tables", json=held).json()
    assert again["threshold"] == 2
    assert sum(p["connections"] for p in again["pairs"]) == sum(c["synapses"] >= 2 for c in conns)
    csv = client.post("/api/connectivity/types/tables.csv", json={**held, "table": "connections"})
    assert csv.status_code == 200 and csv.text.startswith("Volume,PreID,PreLabel,PreGroup")
    assert "NeitzInferiorMonkey-type-connectivity-2-connections.csv" in csv.headers["content-disposition"]
    book = client.post("/api/connectivity/types/tables.xlsx", json=held)
    assert book.status_code == 200 and book.content[:2] == b"PK"
    assert client.post("/api/connectivity/types/tables.pdf", json=held).status_code == 400
    # A connection that touches no loaded cell was not sent by this page.
    stray = {**held, "connections": [{**conns[0], "pre_id": 5, "post_id": 6}]}
    assert client.post("/api/connectivity/types/tables", json=stray).status_code == 400
    assert client.post("/api/connectivity/types", json={"source": "i", "cells": [{"id": 99999999}]}).status_code == 400
    assert client.post("/api/connectivity/types", json={"source": "i", "cells": [{"id": 943}],
                                                        "threshold": 0}).status_code == 422
    by_label = client.post("/api/connectivity/types", json={"source": "i", "cells": [{"id": 943}],
                                                            "group_by": "label"}).json()
    assert by_label["cells"][0]["group"] == "ON mBC"


def test_coupling_endpoints(client, faked_viking):
    """Gap-junction coupling (2.112.0): every table keyed by its columns, a cell
    that cannot be read listed with why, and the workbook and Pajek files."""
    from sbfsem.network.coupling import CELL_COLUMNS, CLUSTER_COLUMNS, GROUP_COLUMNS, PAIR_COLUMNS

    body = client.post("/api/connectivity/coupling", json={
        "source": "i", "cells": [{"id": 943}, {"id": 99999999}]}).json()
    assert body["source"] == "NeitzInferiorMonkey" and body["types"] == ["GapJunction"]
    assert body["columns"] == {"cells": CELL_COLUMNS, "pairs": PAIR_COLUMNS, "groups": GROUP_COLUMNS,
                               "clusters": CLUSTER_COLUMNS}
    # c943 has ribbon inputs and no gap junction: one cell, coupled to nothing.
    assert [c["CellID"] for c in body["cells"]] == [943]
    assert body["cells"][0]["Annotated"] == 0 and body["cells"][0]["Group"] == "BC"
    assert body["pairs"] == [] and body["clusters"] == []
    assert body["missing"][0]["neuron_id"] == 99999999 and "not loaded" in body["missing"][0]["error"]
    held = {"source": "i", "cells": [{"id": 943}], "group_by": "label"}
    by_label = client.post("/api/connectivity/coupling", json=held).json()
    assert by_label["group_by"] == "label" and by_label["cells"][0]["Group"] == "ON mBC"
    book = client.post("/api/connectivity/coupling.xlsx", json=held)
    assert book.status_code == 200 and book.content[:2] == b"PK"
    assert "NeitzInferiorMonkey-coupling-1-cells.xlsx" in book.headers["content-disposition"]
    net = client.post("/api/connectivity/coupling.net", json=held)
    assert net.status_code == 200 and net.text.startswith('*Vertices 1\n1 "c943 ON mBC"\n*Edges')
    assert client.post("/api/connectivity/coupling.pdf", json=held).status_code == 400
    assert client.post("/api/connectivity/coupling", json={
        "source": "i", "cells": [{"id": 99999999}]}).status_code == 400
    assert client.post("/api/connectivity/coupling", json={**held, "group_by": "partner"}).status_code == 422


def test_motifs_endpoints(client, faked_viking):
    """Motifs (2.115.0): every table keyed by its columns, the comparison held back
    for one cell, the tables again from the page's rows with nothing asked of
    Viking, and the workbook."""
    from sbfsem.network import motifs as M

    body = client.post("/api/connectivity/motifs", json={
        "source": "i", "cells": [{"id": 943}, {"id": 99999999}]}).json()
    assert body["source"] == "NeitzInferiorMonkey" and body["null"] == "swap" and body["samples_asked"] == 1000
    assert body["columns"]["cells"] == M.CELL_COLUMNS and body["columns"]["motifs"] == M.MOTIF_COLUMNS
    assert body["columns"]["synapse_partners"] == M.SYNAPSE_PARTNER_COLUMNS
    # One cell: nothing to compare, and the answer says why.
    assert not body["ready"] and not body["compared"] and body["samples"] == 0
    assert any("three or more" in w for w in body["why"])
    assert [r["Motif"] for r in body["motifs"]][:3] == ["connections", "reciprocal", "one-way"]
    assert body["motifs"][0]["Observed"] == 0 and body["motifs"][0]["NullMean"] is None
    cell = body["cells"][0]
    assert cell["CellID"] == 943 and cell["Synapses"] >= cell["SynapsesLinked"] > 0
    assert body["connections"] and all(943 in (c["PreID"], c["PostID"]) for c in body["connections"])
    assert body["missing"][0]["neuron_id"] == 99999999

    held = {"source": "i", "cells": body["cells"], "connections": body["connections"], "threshold": 2,
            "null": "pairs", "samples": 50}
    again = client.post("/api/connectivity/motifs/tables", json=held)
    assert again.status_code == 200, again.text
    tables = again.json()
    assert tables["threshold"] == 2 and tables["null"] == "pairs" and tables["synapse_partners"] == []
    partners = {c["PreID"] if c["PostID"] == 943 else c["PostID"] for c in body["connections"] if c["Synapses"] >= 2}
    assert partners and tables["cells"][0]["Partners"] == len(partners)
    book = client.post("/api/connectivity/motifs/tables.xlsx", json={
        **held, "synapse_partners": body["synapse_partners"], "partner_sets": body["partner_sets"]})
    assert book.status_code == 200 and book.content[:2] == b"PK"
    assert "NeitzInferiorMonkey-motifs-1-cells-2.xlsx" in book.headers["content-disposition"]
    assert client.post("/api/connectivity/motifs/tables.csv", json=held).status_code == 400
    stray = {**held, "connections": [{**body["connections"][0], "PreID": 1, "PostID": 2}]}
    assert client.post("/api/connectivity/motifs/tables", json=stray).status_code == 400
    assert client.post("/api/connectivity/motifs", json={
        "source": "i", "cells": [{"id": 943}], "null": "erdos"}).status_code == 422
    assert client.post("/api/connectivity/motifs", json={
        "source": "i", "cells": [{"id": 943}], "samples": 0}).status_code == 422


def test_reciprocal_synapses_endpoint(client, faked_viking):
    body = client.get("/api/neurons/i/943/reciprocal-synapses").json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert body["search_radius_um"] == 0.5
    assert body["n_reciprocal_partners"] == len({p["partner_id"] for p in body["pairs"]})
    for pair in body["pairs"]:
        assert pair["distance_um"] <= 0.5 and pair["partner_id"] in body["partners_both_ways"]
    assert client.get("/api/neurons/i/943/reciprocal-synapses?search_radius_um=2").json()[
        "search_radius_um"] == 2.0
    assert client.get("/api/neurons/i/943/reciprocal-synapses?search_radius_um=0").status_code == 422
    assert client.get("/api/neurons/i/99999999/reciprocal-synapses").status_code == 404


def test_network_numbers_and_files(client, faked_viking):
    body = client.get("/api/network/numbers?source=i&ids=943").json()
    assert body["loaded"] == [943]
    assert {"n_nodes", "n_edges", "n_components", "density"} <= set(body["summary"])
    rows = {r["NeuronID"]: r for r in body["degrees"]}
    assert rows[943]["Loaded"] is True and rows[943]["Label"] == "ON mBC"
    assert all(r["Degree"] == r["InDegree"] + r["OutDegree"] for r in rows.values())
    assert not any(r["Loaded"] for k, r in rows.items() if k != 943)
    for fmt, head in (("degrees.csv", "NeuronID,Label,Loaded,InDegree"),
                      ("adjacency.csv", "From \\ To,Label,c"), ("edges.csv", "SourceID,SourceLabel,"),
                      ("net", "*Vertices ")):
        answer = client.get(f"/api/network.{fmt}?source=i&ids=943")
        assert answer.status_code == 200, fmt
        assert answer.text.startswith(head), (fmt, answer.text[:60])
        assert "NeitzInferiorMonkey-network-1-cells" in answer.headers["content-disposition"]
    assert client.get("/api/network.gml?source=i&ids=943").status_code == 400
    assert client.get("/api/network/numbers?source=i&ids=99999999").status_code == 404
    assert client.get("/api/network/numbers?source=i&ids=x").status_code == 422


def test_synapse_distances_endpoint(client, faked_viking):
    base = "/api/neurons/i/943/synapse-distances"
    # c943 (a fragment) has no branch of 5 µm: the first branch point is left out and said so.
    short = client.get(f"{base}?reference=soma,first_branch&figures=false").json()
    assert [r["kind"] for r in short["references"]] == ["soma"]
    assert "no branch point" in short["warnings"][0]
    # The bare API keeps MATLAB's defaults; the card asks for the smoothed path itself.
    assert short["metric"] == "path" and short["placement"] == "annotation"
    body = client.get(f"{base}?reference=soma,first_branch&at=first_branch&placement=segment"
                      "&metric=radial&group_by=type_partner_class&min_branch_um=1").json()
    assert body["source"] == "NeitzInferiorMonkey" and body["neuron_id"] == 943
    kinds = [r["kind"] for r in body["references"]]
    assert kinds == ["soma", "first_branch"]
    branch = body["references"][1]
    assert body["reference_location_id"] == branch["location_id"]
    assert branch["path_from_soma_um"] > 0 and len(branch["children"]) >= 2
    assert body["metric"] == "radial" and body["placement"] == "segment"
    assert body["n_synapses"] >= 1 and body["groups"]
    # Every partner is the faked Viking's: ON parasol (GC) or AC.
    assert {g["group"].split(" → ")[1] for g in body["groups"]} <= {"GC", "AC", "(not linked)"}
    row = body["rows"][0]
    assert {"path_um", "smoothed_path_um", "radial_um", "straight_um", "downstream",
            "partner_label", "partner_class", "location_id", "skeleton_location_id"} <= set(row)
    assert body["box_png"] and body["topdown_png"]
    assert "Viking's stored volume positions" in body["positions"]
    # A Location ID of the cell; then one that is not the cell's.
    location = branch["children"][0]["location_id"]
    picked = client.get(f"{base}?reference=soma,{location}&at={location}&figures=false").json()
    assert picked["reference_location_id"] == location and picked["box_png"] == ""
    assert picked["references"][1]["kind"] == "location"
    assert client.get(f"{base}?reference=soma,1").status_code == 400
    assert client.get(f"{base}?reference=axon").status_code == 400
    assert client.get(f"{base}?metric=colour").status_code == 422
    assert client.get("/api/neurons/i/99999999/synapse-distances").status_code == 404
    # The groups compared, the synapse as the unit (2.104.0).
    tests = body["tests"]
    assert tests["unit"] == "synapse" and tests["n_boot"] == 2000
    assert [g["group"] for g in tests["summary"]] == [g["group"] for g in body["groups"]]
    assert [g["n"] for g in tests["summary"]] == [g["n"] for g in body["groups"]]
    assert any("this cell only" in line for line in tests["about"])
    present = [g for g in body["groups"] if g["n"]]
    if len(present) >= 2:
        assert {t["test"] for t in tests["tests"]} >= {"Mann–Whitney U", "Welch's t"}


def test_compare_groups_endpoint_and_files(client):
    measures = [
        {"name": "dendritic_length_um", "groups": [
            {"name": "ON parasol", "values": [410.0, 455.5, 398.2, None, 430.1],
             "members": ["c5035 (Inferior)", "c5063 (Inferior)", "c5370 (Inferior)",
                         "c18269 (Inferior)", "c21392 (Inferior)"]},
            {"name": "smooth", "values": [1210.0, 1405.2], "members": ["c7889 (Inferior)",
                                                                       "c1321 (Inferior)"]}]},
        {"name": "n_tips", "groups": [
            {"name": "ON parasol", "values": [40, 52, 47, 44, 39]},
            {"name": "smooth", "values": [21, 18]}]},
    ]
    body = client.post("/api/stats/compare", json={"measures": measures, "n_boot": 500}).json()
    assert body["unit"] == "cell" and body["n_boot"] == 500 and body["seed"] == 0
    rows = {(r["measure"], r["group"]): r for r in body["summary"]}
    # The missing value and its cell are left out.
    assert rows[("dendritic_length_um", "ON parasol")]["n"] == 4
    assert "c18269" not in rows[("dendritic_length_um", "ON parasol")]["members"]
    assert rows[("dendritic_length_um", "smooth")]["mean_ci_low"] is None
    assert [t["test"] for t in body["tests"]][:3] == ["Mann–Whitney U", "Welch's t",
                                                      "Kolmogorov–Smirnov"]
    mw = [t for t in body["tests"] if t["test"] == "Mann–Whitney U"]
    assert len(mw) == 2 and all(t["p_holm"] >= t["p"] for t in mw)
    assert any("smooth: 2 cells" in w for w in body["warnings"])
    assert any("Holm" in line for line in body["about"])
    csv = client.post("/api/stats/compare.csv?table=summary", json={"measures": measures})
    assert csv.status_code == 200 and csv.text.startswith("measure,group,n,mean,")
    assert 'filename="compare-groups-summary.csv"' in csv.headers["content-disposition"]
    xlsx = client.post("/api/stats/compare.xlsx", json={"measures": measures, "n_boot": 200})
    import openpyxl
    book = openpyxl.load_workbook(io.BytesIO(xlsx.content))
    assert book.sheetnames == ["Groups", "Tests", "About"]
    assert client.post("/api/stats/compare.txt", json={"measures": measures}).status_code == 400
    assert client.post("/api/stats/compare", json={"measures": []}).status_code == 422
    assert client.post("/api/stats/compare", json={"measures": measures, "n_boot": 50}).status_code == 422
    twice = [measures[0], measures[0]]
    assert client.post("/api/stats/compare", json={"measures": twice}).status_code == 400
    big = [{"name": "x", "groups": [{"name": "a", "values": [1.0] * 6000},
                                    {"name": "b", "values": [2.0] * 6000}]}]
    assert client.post("/api/stats/compare", json={"measures": big}).status_code == 422


def test_group_summary_files_name_each_volume_and_its_retina_position(client, monkeypatch):
    """C2 (2.117.0): every measure per group, from numbers the page measured."""
    body = {
        "group_by": "class",
        "measures": [{"name": "length", "label": "Dendritic length (µm)", "family": "Morphology"},
                     {"name": "in_BC", "label": "Inputs from BC (%)", "family": "Composition"}],
        "cells": [
            {"volume": "NeitzInferiorMonkey", "id": 943, "label": "ON parasol", "group": "GC",
             "values": {"length": 410.0, "in_BC": 61.0}},
            {"volume": "NeitzInferiorMonkey", "id": 944, "label": "ON parasol", "group": "GC",
             "values": {"length": 455.0, "in_BC": None}},
            {"volume": "RC1", "id": 476, "label": "AII", "group": "AC", "values": {"length": 80.0}},
        ],
    }
    wide = client.post("/api/stats/summary.csv", json=body)
    assert wide.status_code == 200, wide.text
    assert wide.text.splitlines()[0].startswith("Group,Cells,Volumes,Dendritic length (µm) mean")
    assert 'filename="summary-by-class-by_group.csv"' in wide.headers["content-disposition"]
    cells = client.post("/api/stats/summary.csv?table=cells", json=body).text.splitlines()
    assert cells[0] == "Volume,CellID,Label,Group,Dendritic length (µm),Inputs from BC (%)"
    assert cells[3].startswith("RC1,476,AII,AC,80,")
    monkeypatch.setattr(client.app.state.service, "retina_of", lambda src: (
        {"eccentricity_mm": 1.25, "quadrant": "inferior", "eye": "", "source": "notebook"}
        if src == "NeitzInferiorMonkey" else None))
    xlsx = client.post("/api/stats/summary.xlsx", json=body)
    import openpyxl
    book = openpyxl.load_workbook(io.BytesIO(xlsx.content))
    assert book.sheetnames == ["By group", "Summary", "Cells", "About"]
    about = {r[0]: r[1] for r in book["About"].iter_rows(min_row=2, values_only=True)}
    assert about["Retina position, NeitzInferiorMonkey"] == "1.25 mm eccentricity, inferior (from: notebook)"
    assert "Retina position, RC1" not in about
    assert client.post("/api/stats/summary.txt", json=body).status_code == 400
    assert client.post("/api/stats/summary.csv?table=tests", json=body).status_code == 422
    assert client.post("/api/stats/summary.csv", json={**body, "group_by": "eye"}).status_code == 422
    unknown = {**body, "cells": [{**body["cells"][0], "volume": "Nowhere"}]}
    assert client.post("/api/stats/summary.csv", json=unknown).status_code == 404


def test_label_classes_follow_the_label_map_then_the_label_s_words(client):
    answer = client.post("/api/labels/classes", json={
        "labels": {"RC1": ["GAC Aii", "CBb5", "ON parasol GC", "", "Mystery"]},
        "label_maps": {"RC1": {"gac aii": "AII"}}})
    assert answer.status_code == 200, answer.text
    assert answer.json()["classes"]["RC1"] == {
        "GAC Aii": "AII", "CBb5": "BC", "ON parasol GC": "GC", "": "(no label)", "Mystery": "(unclassified)"}
    too_many = {"labels": {"RC1": ["x"] * 5001}}
    assert client.post("/api/labels/classes", json=too_many).status_code == 422


def test_exports_name_the_volume_s_retina_position_when_it_has_one(client, monkeypatch):
    url = "/api/neurons/NeitzInferiorMonkey/943/export/swc"
    plain = client.get(url)
    assert plain.status_code == 200 and "# RETINA" not in plain.text
    monkeypatch.setattr(client.app.state.service, "retina_of", lambda src: {
        "eccentricity_mm": 1.5, "quadrant": "inferior", "eye": "", "source": ""})
    assert "# RETINA 1.5 mm eccentricity, inferior\n" in client.get(url).text
    as_json = client.get("/api/neurons/NeitzInferiorMonkey/943/export/json").json()
    assert as_json["retina"]["eccentricity_mm"] == 1.5
    # A mesh says it where its format has room, and its file name stays the same.
    obj = client.get("/api/neurons/i/943/export/obj")
    assert obj.status_code == 200
    assert "# retina 1.5 mm eccentricity, inferior\n" in obj.text.split("\nv ", 1)[0]
    assert obj.headers["content-disposition"] == 'attachment; filename="c943-NeitzInferiorMonkey.obj"'
    wire = client.get("/api/neurons/i/943/export/obj", params={"wireframe": "true"})
    assert "# retina 1.5 mm eccentricity, inferior" in wire.text[:2000]


def test_synapse_distances_downloads(client, faked_viking):
    base = "/api/neurons/i/943/synapse-distances"
    query = "?reference=soma,first_branch&at=first_branch&placement=segment&min_branch_um=1"
    csv = client.get(f"{base}.csv{query}")
    assert csv.status_code == 200 and csv.headers["content-type"].startswith("text/csv")
    # The volume travels with the ID (ground rule 11).
    assert 'filename="c943-NeitzInferiorMonkey-synapse-distances.csv"' in csv.headers["content-disposition"]
    assert csv.text.splitlines()[0].startswith("Volume,CellID,CellLabel,Reference,ReferenceLocationID,")
    xlsx = client.get(f"{base}.xlsx{query}")
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"
    import openpyxl
    sheets = openpyxl.load_workbook(io.BytesIO(xlsx.content)).sheetnames
    assert {"Tests Soma", "Tests First branch"} <= set(sheets)
    png = client.get(f"{base}.box.png{query}")
    assert png.content.startswith(b"\x89PNG")
    assert 'c943-NeitzInferiorMonkey-synapse-distances-box.png' in png.headers["content-disposition"]
    assert client.get(f"{base}.topdown.pdf{query}").content.startswith(b"%PDF")
    assert b"<svg" in client.get(f"{base}.topdown.svg{query}").content
    assert client.get(f"{base}.gif{query}").status_code == 400


def test_synapse_distances_named_groups_and_colors(client, faked_viking):
    """2.54.0: a person's own groups (synapse or partner cell IDs) and colors, by POST."""
    import io

    from openpyxl import load_workbook

    base = "/api/neurons/i/943/synapse-distances"
    plain = client.post(base, json={"reference": "soma", "placement": "segment", "figures": False,
                                    "downstream_only": False}).json()
    assert plain["named_groups"] == [] and plain["ids_not_found"] == []
    assert all(g["color"].startswith("#") and len(g["color"]) == 7 for g in plain["groups"])
    rows = plain["rows"]
    synapse = rows[0]["synapse_id"]
    partner = next(r["partner_id"] for r in rows if r["partner_id"] is not None)
    body = {"reference": "soma", "placement": "segment", "group_by": "group",
            "downstream_only": False, "show_ungrouped": True,
            "groups": [{"name": "Mine", "ids": [synapse]}, {"name": "Partner", "ids": [partner]},
                       {"name": "Nobody", "ids": [1]}],
            "colors": {"Mine": "#123456", "Ribbon output": "#abc"}}
    answer = client.post(base, json=body).json()
    assert answer["group_by"] == "group" and answer["show_ungrouped"]
    named = {g["name"]: g for g in answer["named_groups"]}
    assert named["Mine"]["synapse_ids"] == 1 and named["Mine"]["synapses"] == 1
    assert named["Partner"]["partner_ids"] == 1 and named["Partner"]["synapses"] >= 1
    assert named["Nobody"]["not_found"] == [1] and answer["ids_not_found"] == [1]
    shown = {g["group"]: g for g in answer["groups"]}
    # The groups in the order given, an empty one with n = 0, the rest last.
    assert list(shown)[:3] == ["Mine", "Partner", "Nobody"] and shown["Nobody"]["n"] == 0
    assert shown["Mine"]["color"] == "#123456"
    assert answer["box_png"] and answer["topdown_png"]
    assert any("Mine" in r["groups"] for r in answer["rows"] if r["synapse_id"] == synapse)

    # The downloads carry them: the table's Groups column, the workbook's sheets, the figures.
    header = client.post(f"{base}.csv", json=body).text.splitlines()[0]
    assert header.endswith(",Groups")
    xlsx = client.post(f"{base}.xlsx", json=body)
    book = load_workbook(io.BytesIO(xlsx.content))
    assert {"Groups", "Colors"} <= set(book.sheetnames)
    assert ("Mine", "#123456") in set(book["Colors"].iter_rows(min_row=2, max_col=2, values_only=True))
    assert 'c943-NeitzInferiorMonkey-synapse-distances.xlsx' in xlsx.headers["content-disposition"]
    assert client.post(f"{base}.box.png", json=body).content.startswith(b"\x89PNG")
    assert client.post(f"{base}.topdown.svg", json=body).status_code == 200

    # What is refused, and why.
    assert client.post(base, json={**body, "colors": {"Mine": "red"}}).status_code == 400
    assert "at least one group" in client.post(base, json={**body, "groups": []}).json()["detail"]
    assert client.post(base, json={**body, "group_by": "colour"}).status_code == 422
    assert client.post(base, json={**body, "groups": [{"name": "", "ids": [1]}]}).status_code == 422
    assert client.post(base, json={**body, "groups": [{"name": "x", "ids": [0]}]}).status_code == 400
    many = [{"name": f"g{k}", "ids": list(range(1, 201))} for k in range(101)]   # 20,200 IDs
    assert client.post(base, json={**body, "groups": many}).status_code == 400
    assert client.post(f"{base}.gif", json=body).status_code == 400


def test_connectivity_query_endpoint(client, faked_viking):
    body = client.post("/api/connectivity/query", json={
        "source": "i", "hops": 2, "start_ids": [943],
    }).json()
    assert body["source"] == "NeitzInferiorMonkey"
    assert body["direction"] == "downstream" and body["anchors"] == [943]
    assert body["n_paths"] == 1
    assert body["paths"][0][0::2] == [943, 555, 777]
    assert body["matrix"] == {"rows": [943], "cols": [777], "cells": [[[0]]]}
    assert body["node_table"]["columns"] == ["2:1"]
    assert body["node_table"]["rows"][0]["id"] == 555
    assert body["nodes"]["555"]["label"] == "ON parasol"
    assert [e["type"] for e in body["edges"]] == ["ConvPre", "RibbonPre"]
    # The end's links are fetched too (2.112.0), for each hop's input share.
    assert body["expanded"] == 3 and faked_viking.calls == [[943], [555], [777]]
    assert body["graph_nodes"] == 3 and body["graph_synapses"] == 2
    assert body["input_shares"] is True and body["inputs_unknown"] == 0
    assert all(e["chemical"] for e in body["edges"])
    assert {n: body["nodes"][n]["inputs"] for n in ("943", "555", "777")} == {"943": 0, "555": 1, "777": 1}

    # Every query asks Viking for all it needs (2026-11-20): a link made since
    # is in the next one.  The graph was kept from query to query until then.
    again = client.post("/api/connectivity/query", json={
        "source": "i", "hops": 2, "start_ids": [943], "input_shares": False}).json()
    assert again["expanded"] == 2 and again["n_paths"] == 1 and again["input_shares"] is False
    assert again["nodes"]["777"]["inputs"] is None and again["nodes"]["555"]["inputs"] == 1
    assert faked_viking.calls == [[943], [555], [777], [943], [555]]
    size = client.get("/api/connectivity/i/graph").json()
    assert size == {"nodes": 3, "edges": 2, "expanded": 2, "synapses": 2}

    # Upstream from the end, with a label-pattern anchor set.
    up = client.post("/api/connectivity/query", json={
        "source": "i", "hops": 1, "direction": "upstream", "start_pattern": "ON.*"}).json()
    assert up["anchors"] == [555] and up["paths"][0][0::2] == [943, 555]

    # Refresh, as an older page sends it, changes nothing: every query is one.
    fresh = client.post("/api/connectivity/query", json={
        "source": "i", "hops": 1, "start_ids": [943], "refresh": True}).json()
    assert fresh["expanded"] == 2  # c943, and c555 for its input
    assert fresh["allow_repeats"] is False
    loop = client.post("/api/connectivity/query", json={
        "source": "i", "hops": 2, "start_ids": [943], "allow_repeats": True}).json()
    assert loop["allow_repeats"] is True and loop["n_paths"] == 1  # nothing to repeat here


def test_connectivity_query_rejects_bad_input(client, faked_viking):
    post = lambda body: client.post("/api/connectivity/query", json=body)  # noqa: E731
    assert post({"source": "i", "hops": 2}).status_code == 422  # no anchors
    assert post({"source": "i", "hops": 9, "start_ids": [1]}).status_code == 422
    assert post({"source": "i", "hops": 2, "min_hops": 3, "start_ids": [1]}).status_code == 422
    assert post({"source": "i", "hops": 2, "start_ids": [1], "direction": "sideways"}).status_code == 422
    bad = post({"source": "i", "hops": 1, "start_ids": [943], "node_patterns": ["(", ""]})
    assert bad.status_code == 400 and "pattern" in bad.json()["detail"]


def test_each_tab_is_answered_from_its_own_copy_of_a_cell(client):
    """The page names the copy it loaded (``?copy=``, from the summary's
    ``copy_tag``); two settings of one cell get two answers, and a tab
    unloading its copy leaves the other's."""
    from pathlib import Path

    import pytest

    fixture = Path(__file__).resolve().parents[1] / "fixtures" / "i943.json"
    moved = read_legacy_json(fixture)
    moved.nodes["Xum"] += 5.0
    moved.registration_status = {"requested": True, "applied": True}
    client.app.state.service.add_neuron(moved)

    plain = client.get("/api/neurons/i/943/nodes?copy=off.0").json()
    shifted = client.get("/api/neurons/i/943/nodes?copy=off.1").json()
    assert shifted[0]["xyz_um"][0] - plain[0]["xyz_um"][0] == pytest.approx(5.0)
    assert client.get("/api/neurons/i/943").json()["summary"]["copy_tag"] == "off.1"
    assert client.get("/api/neurons/i/943?copy=off.0").json()["summary"]["copy_tag"] == "off.0"

    assert client.delete("/api/neurons/i/943?copy=off.0").status_code == 200
    gone = client.get("/api/neurons/i/943/nodes?copy=off.0")
    assert gone.status_code == 404
    assert "is not loaded with the setting off.0" in gone.json()["detail"]
    assert client.get("/api/neurons/i/943/nodes?copy=off.1").status_code == 200


def test_a_load_with_manual_moves_names_its_copy_and_a_bad_move_is_a_400(client):
    """Manual moves (2026-10-19) travel with the load, by the setting they were made
    under; the copy they make is named in ``copy_tag`` and answers ``?copy=``."""
    plain_body = {"id": 943, "source": "i", "section_corrections": "off", "live_registration": False,
                  "check_fresh": False}
    assert client.post("/api/neurons", json=plain_body).json()["summary"]["copy_tag"] == "off.0"
    first = client.get("/api/neurons/i/943/nodes?copy=off.0").json()[0]
    body = {**plain_body, "manual_moves": {"off.0": [{"id": first["id"], "dx_um": 0.5, "dz": 1}]}}
    answer = client.post("/api/neurons", json=body)
    assert answer.status_code == 200, answer.text
    summary = answer.json()["summary"]
    tag = summary["copy_tag"]
    assert tag.startswith("off.0.m") and summary["manual_moves"]["n_moved"] == 1
    moved = {n["id"]: n for n in client.get(f"/api/neurons/i/943/nodes?copy={tag}").json()}
    row = moved[first["id"]]
    assert row["xyz_um"][0] == pytest.approx(first["xyz_um"][0] + 0.5)
    assert row["z_section"] == first["z_section"] + 1 and row["manual_dz"] == 1
    plain = {n["id"]: n for n in client.get("/api/neurons/i/943/nodes?copy=off.0").json()}
    assert plain[first["id"]]["manual_shift_um"] is None
    body["manual_moves"] = {"off.0": [{"id": first["id"], "dx_um": 5000}]}
    assert client.post("/api/neurons", json=body).status_code == 400
    body["manual_moves"] = {"off.0": "everything"}
    assert client.post("/api/neurons", json=body).status_code == 422
    # Back to the plain copy for the tests that follow.
    body.pop("manual_moves")
    assert client.post("/api/neurons", json=body).json()["summary"]["copy_tag"] == "off.0"


def test_api_answers_are_never_stored_by_a_browser_or_a_proxy(client):
    """Every request asks Viking again; nothing between may answer it from before
    (2026-11-20).  A route that names its own policy keeps it."""
    assert client.get("/api/volumes").headers["cache-control"] == "no-cache"
    assert client.get("/api/neurons/i/943/linked-neurons.txt").headers["cache-control"] == "no-cache"


def test_without_viking_the_organization_is_the_volume_tables(client):
    volumes = {v["name"]: v for v in client.get("/api/volumes").json()}
    for name, lab in (("NeitzInferiorMonkey", "Neitz"), ("RC1", "Marc")):
        assert (volumes[name]["organization"], volumes[name]["organization_from"],
                volumes[name]["lab"]) == (lab, "table", lab), name
    assert (volumes["DemoVolume"]["organization"], volumes["DemoVolume"]["organization_from"]) == (None, None)


# -- a cell's parts: soma, thick and thin (2.129.0) ----------------------------
def test_parts_endpoint(client):
    """c943's widest annotation is 0.85 µm: no soma; the rest split at twice the median."""
    body = client.get("/api/neurons/i/943/parts").json()
    assert body["neuron_id"] == 943
    assert body["soma"] == [] and body["soma_radius_um"] is None
    assert body["thick_um"] == body["auto_thick_um"] > 0
    assert body["counts"] == {"soma": 0, "thick": len(body["thick"]), "thin": len(body["thin"])}
    assert body["thick"] and body["thin"] and not set(body["thick"]) & set(body["thin"])
    lower = client.get(f"/api/neurons/i/943/parts?thick_um={body['auto_thick_um'] / 2}").json()
    assert lower["auto_thick_um"] == body["auto_thick_um"]
    assert len(lower["thick"]) > len(body["thick"])
    assert sorted(lower["thick"] + lower["thin"]) == sorted(body["thick"] + body["thin"])
    assert client.get("/api/neurons/i/943/parts?thick_um=0").status_code == 422


# -- branches, Sholl, soma and field shape (2.95.0) ---------------------------
def test_completeness_endpoint(client, faked_viking):
    """c943's tips and what its synapses attach to: c555 has its soma in the volume."""
    body = client.get("/api/neurons/i/943/completeness").json()
    assert body["volume"] == "NeitzInferiorMonkey" and body["cell_id"] == 943 and body["from_viking"]
    s = body["summary"]
    assert s["tips"] == s["tips_terminal"] + s["tips_offedge"] + s["tips_open"] > 0
    assert s["edge"].startswith(f"{s['tips']} tips: ")
    assert len(body["tips"]) == s["tips"] and {t["Kind"] for t in body["tips"]} <= {"Terminal", "OffEdge", "open"}
    sides = {r["Side"]: r for r in body["attachment"]}
    # c943's two inputs come from c777, with no soma in the volume; its two other contacts are
    # linked to c555 and c777 both, and count once, as the best attached: c555's soma.
    assert sides["all"]["Synapses"] == s["synapses"] == 4
    assert [sides[k]["Synapses"] for k in ("input", "output", "other")] == [2, 0, 2]
    assert (sides["input"]["WithoutSoma"], sides["other"]["WithSoma"]) == (2, 2)
    assert sides["output"]["WithSoma_pct"] is None and s["with_soma_pct"] == 50.0
    assert (sides["all"]["Partners"], sides["all"]["PartnersWithSoma"]) == (2, 1)
    # One batched query, its radius 5 µm across in the volume's pixels.
    wide = [c for c in faked_viking.calls if c and c[0] == "wide"]
    scale = client.app.state.service.neuron(943, "i").volume_scale[0]
    assert len(wide) == 1 and wide[0][1] == [555, 777] and wide[0][2] == round(2500 / scale, 3)
    tips = client.get("/api/neurons/i/943/completeness/tips.csv")
    assert tips.status_code == 200 and tips.text.startswith("Volume,CellID,LocationID")
    assert 'filename="c943-NeitzInferiorMonkey-completeness-tips.csv"' in tips.headers["content-disposition"]
    book = client.get("/api/neurons/i/943/completeness/xlsx")
    assert book.status_code == 200 and book.content[:2] == b"PK"
    assert client.get("/api/neurons/i/943/completeness/nope").status_code == 400
    assert client.get("/api/neurons/i/99999/completeness").status_code == 404


def test_synapse_check_endpoint(client, faked_viking):
    base = "/api/neurons/i/943/synapse-check"
    body = client.get(base).json()
    assert body["thresholds"] == {"min_sections": 2, "max_gap_um": 1.0, "duplicate_um": 0.1}
    assert body["synapses"] > 0 and set(body["counts"]) == {"one-section", "far", "duplicate", "unlinked"}
    assert body["flagged"] == len({r["SynapseID"] for r in body["rows"]})
    assert all(r["Volume"] == "NeitzInferiorMonkey" and r["CellID"] == 943 for r in body["rows"])
    loose = client.get(f"{base}?min_sections=1&max_gap_um=50").json()
    assert loose["counts"]["one-section"] == 0 and loose["counts"]["far"] == 0
    assert client.get(f"{base}?min_sections=0").status_code == 422
    csv = client.get(f"{base}.csv?min_sections=1")
    assert csv.status_code == 200 and csv.text.startswith("Volume,CellID,Kind")


def test_neuron_hoc_export(client, faked_viking):
    hoc = client.get("/api/neurons/i/943/hoc/hoc")
    assert hoc.status_code == 200 and hoc.text.isascii()
    assert 'filename="c943-NeitzInferiorMonkey.hoc"' in hoc.headers["content-disposition"]
    text = hoc.text
    assert text.startswith("// c943 in NeitzInferiorMonkey") and "create soma\n" in text
    created = int(text.split("create dend[")[1].split("]")[0])
    assert text.count("connect dend[") == created and "create axon[" not in text
    branches = client.get("/api/neurons/i/943/branches?figures=false").json()
    assert created == branches["summary"]["n_segments"]
    syn = client.get("/api/neurons/i/943/hoc/synapses.csv")
    assert syn.status_code == 200 and syn.text.startswith("Volume,CellID,SynapseID,LocationID")
    rows = syn.text.strip().splitlines()[1:]
    assert len(rows) == 4 and all(",dend[" in r or ",soma," in r for r in rows)
    assert client.get("/api/neurons/i/943/hoc/nope").status_code == 400


def test_data_snapshot(client, faked_viking):
    import hashlib
    import io
    import json
    import zipfile

    reply = client.post("/api/snapshot", json={
        "cells": [{"source": "i", "id": 943, "settings": {"render": {"technique": "voxel2"}}}],
        "note": "Figure 3"})
    assert reply.status_code == 200 and reply.headers["content-type"] == "application/zip"
    assert "NeitzInferiorMonkey-c943-snapshot-" in reply.headers["content-disposition"]
    archive = zipfile.ZipFile(io.BytesIO(reply.content))
    manifest = json.loads(archive.read("manifest.json"))
    assert manifest["note"] == "Figure 3" and manifest["build"]["name"] == "SBFSEM-tools"
    cell = manifest["cells"][0]
    assert (cell["volume"], cell["id"]) == ("NeitzInferiorMonkey", 943)
    assert cell["settings"] == {"render": {"technique": "voxel2"}} and cell["annotations"] > 0
    assert cell["drawn_with"]["tips"]
    for f in cell["files"]:
        assert hashlib.sha256(archive.read(f["path"])).hexdigest() == f["sha256"]
    assert "NeitzInferiorMonkey" in manifest["volumes"]
    assert client.post("/api/snapshot", json={"cells": []}).status_code == 422
    assert client.post("/api/snapshot", json={"cells": [{"source": "i", "id": 99999}]}).status_code == 404


def test_branches_endpoint(client):
    body = client.get("/api/neurons/i/943/branches").json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert body["sholl_mode"] == "plane" and body["sholl_step_um"] == 5.0
    summary = body["summary"]
    assert summary["n_segments"] == len(body["segments"]) > 0
    assert summary["max_branch_order"] == max(s["order"] for s in body["segments"])
    assert summary["sholl_peak"] == max(p["intersections"] for p in body["sholl"])
    assert body["soma"]["n_annotations"] >= 1 and body["soma"]["volume_um3"] > 0
    assert body["field"]["area_um2"] == pytest.approx(
        client.get("/api/neurons/i/943/hull").json()["area_um2"])
    assert body["field"]["elongation"] >= 1
    assert body["sholl_png"] and body["topdown_png"] and body["lengths_png"]
    assert {p["primary_id"] for p in body["primaries"]} == {s["primary_id"] for s in body["segments"]}
    light = client.get("/api/neurons/i/943/branches?tables=false&figures=false").json()
    assert light["segments"] == [] and light["sholl"] == [] and light["sholl_png"] == ""
    assert light["summary"] == summary
    sphere = client.get("/api/neurons/i/943/branches?sholl_mode=sphere&sholl_step_um=2"
                        "&figures=false").json()
    assert sphere["sholl_mode"] == "sphere" and sphere["sholl"][0]["radius_um"] == 2.0


def test_branches_leave_out_the_axon_a_person_names(client):
    body = client.get("/api/neurons/i/943/branches?figures=false").json()
    biggest = max(body["primaries"], key=lambda p: p["cable_um"])
    start = biggest["first_location_id"]
    without = client.get(f"/api/neurons/i/943/branches?figures=false&axon={start},%2099999999").json()
    assert without["axon"] == [start, 99999999] and without["axon_not_found"] == [99999999]
    assert without["n_axon_annotations"] > 0
    assert without["summary"]["n_segments"] == body["summary"]["n_segments"] - biggest["segments"]
    assert all(s["axon"] for s in without["segments"] if s["primary_id"] == biggest["primary_id"])
    hull = client.get(f"/api/neurons/i/943/hull?axon={start}").json()
    assert hull["n_left_out"] == without["n_axon_annotations"]
    assert hull["area_um2"] == pytest.approx(without["field"]["area_um2"])
    soma = body["soma"]["location_id"]
    assert client.get(f"/api/neurons/i/943/branches?axon={soma}").status_code == 400
    assert client.get("/api/neurons/i/943/branches?axon=12;3").status_code == 422
    many = ",".join(str(i) for i in range(1, 60))
    assert client.get(f"/api/neurons/i/943/hull?axon={many}").status_code == 400


def test_branches_downloads(client):
    csv = client.get("/api/neurons/i/943/branches.csv")
    assert csv.status_code == 200
    assert 'filename="c943-NeitzInferiorMonkey-branches.csv"' in csv.headers["content-disposition"]
    assert csv.text.splitlines()[0].startswith("Volume,CellID,SegmentID,ParentSegmentID")
    xlsx = client.get("/api/neurons/i/943/branches.xlsx")
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"
    for kind in ("sholl", "topdown", "lengths"):
        png = client.get(f"/api/neurons/i/943/branches.{kind}.png")
        assert png.status_code == 200 and png.content[:4] == b"\x89PNG", kind
    svg = client.get("/api/neurons/i/943/branches.sholl.svg")
    assert svg.headers["content-type"].startswith("image/svg+xml")
    assert client.get("/api/neurons/i/943/branches.box.png").status_code == 400
    assert client.get("/api/neurons/i/1/branches").status_code == 404


def test_density_endpoint(client, faked_viking):
    reply = client.get("/api/neurons/i/943/density")
    assert reply.status_code == 200, reply.text
    body = reply.json()
    assert body["neuron_id"] == 943 and body["source"] == "NeitzInferiorMonkey"
    assert body["side"] == "input" and body["group_by"] == "class" and body["unit"] == "contact"
    cable = body["cable"]
    assert cable["whole_um"] == pytest.approx(cable["dendritic_um"] + cable["axon_um"] + cable["soma_um"])
    every = body["groups"][-1]
    assert every["group"] == "All synapses"
    assert every["count"] == every["dendrite"] + every["soma"] + every["axon"]
    assert every["per_um"] == pytest.approx(every["dendrite"] / cable["dendritic_um"])
    near = [b for b in body["by_distance"] if b["group"] == "All synapses"]
    assert sum(b["count"] for b in near) <= every["dendrite"]
    assert body["directions"][-1]["group"] == "All synapses"
    assert body["distance_png"] and body["map_png"] and body["polar_png"]
    # The morphology card's numbers come with the branches.
    summary = client.get("/api/neurons/i/943/branches?figures=false&tables=false").json()["summary"]
    assert summary["dendritic_cable_um"] == pytest.approx(cable["dendritic_um"])
    assert summary["input_density_per_um"] == pytest.approx(
        every["dendrite"] / cable["dendritic_um"], rel=1e-6) or every["count"] == 0


def test_density_by_type_from_partners_and_with_the_axon_left_out(client, faked_viking):
    by_type = client.get("/api/neurons/i/943/density?group_by=type&side=output&figures=false").json()
    assert by_type["unit"] == "synapse" and by_type["side"] == "output"
    # Nothing else is loaded, so no partner has a soma to measure from.
    partners = client.get("/api/neurons/i/943/density?direction_from=partner&figures=false").json()
    assert partners["direction_from"] == "partner"
    assert len(partners["partners_missing"]) == partners["n_partners"]
    assert partners["directions"][-1]["n"] == 0
    branches = client.get("/api/neurons/i/943/branches?figures=false").json()
    start = max(branches["primaries"], key=lambda p: p["cable_um"])["first_location_id"]
    whole = client.get("/api/neurons/i/943/density?figures=false").json()
    without = client.get(f"/api/neurons/i/943/density?figures=false&axon={start}").json()
    assert without["axon"] == [start]
    assert without["cable"]["axon_um"] > 0
    assert without["cable"]["dendritic_um"] == pytest.approx(
        whole["cable"]["dendritic_um"] - without["cable"]["axon_um"])
    assert client.get("/api/neurons/i/943/density?angle_bin_deg=25").status_code == 400
    assert client.get("/api/neurons/i/943/density?side=sideways").status_code == 422
    assert client.get("/api/neurons/i/1/density").status_code == 404


def test_density_downloads(client, faked_viking):
    csv = client.get("/api/neurons/i/943/density.csv")
    assert csv.status_code == 200
    assert 'filename="c943-NeitzInferiorMonkey-input-density.csv"' in csv.headers["content-disposition"]
    assert csv.text.startswith("Volume,CellID,Side,Group")
    rows = client.get("/api/neurons/i/943/density.synapses.csv")
    assert 'input-density-synapses.csv"' in rows.headers["content-disposition"]
    assert "Angle_deg" in rows.text.splitlines()[0]
    book = client.post("/api/neurons/i/943/density.xlsx",
                       json={"side": "output", "group_by": "label", "label_map": {"x": "GC"}})
    assert book.status_code == 200
    sheets = pd.read_excel(io.BytesIO(book.content), sheet_name=None)
    assert {"Density", "By distance", "Rayleigh", "Synapses", "About"} <= set(sheets)
    for kind in ("distance", "map", "polar"):
        figure = client.get(f"/api/neurons/i/943/density.{kind}.svg")
        assert figure.status_code == 200 and figure.content.lstrip().startswith(b"<?xml")
    assert client.get("/api/neurons/i/943/density.bogus").status_code == 400


def test_density_from_partners_leaves_out_those_with_no_soma(client, faked_viking):
    svc = client.app.state.service
    partners = client.get("/api/neurons/i/943/density?direction_from=partner&figures=false").json()
    if not partners["n_partners"]:
        pytest.skip("the faked links name no partner")
    pid = partners["partners_missing"][0]
    # A partner loaded as one thin annotation: a piece of dendrite.
    piece = pd.DataFrame([(1, pid, 10.0, 10.0, 100, 0.5)],
                         columns=["ID", "ParentID", "VolumeX", "VolumeY", "Z", "Radius"])
    piece["X"], piece["Y"] = piece["VolumeX"], piece["VolumeY"]
    from sbfsem.core.structure import Neuron
    svc.add_neuron(Neuron(pid, "i", nodes=piece, edges=pd.DataFrame(columns=["ID", "A", "B"]),
                          volume_scale=(5.0, 5.0, 90.0)))
    try:
        again = client.get("/api/neurons/i/943/density?direction_from=partner&figures=false").json()
        assert pid in again["partners_without_soma"] and pid not in again["partners_missing"]
        wide = client.get("/api/neurons/i/943/density?direction_from=partner&figures=false"
                          "&min_soma_um=0").json()
        assert pid not in wide["partners_without_soma"]
    finally:
        svc.unload_neuron(pid, "i")


def _mosaic_neuron(cell_id: int, x: float, y: float, *, soma_r: float = 5.0):
    """A cell for the mosaic: a soma at (x, y) µm and four dendrites 20 µm out."""
    import pandas as pd

    from sbfsem.core.structure import Neuron

    rows = [(cell_id * 10, cell_id, x, y, 20, soma_r)]
    rows += [(cell_id * 10 + k, cell_id, x + dx, y + dy, 20, 0.5)
             for k, (dx, dy) in enumerate([(20, 0), (0, 20), (-20, 0), (0, -20)], start=1)]
    nodes = pd.DataFrame(rows, columns=["ID", "ParentID", "VolumeX", "VolumeY", "Z", "Radius"])
    nodes["X"], nodes["Y"] = nodes["VolumeX"], nodes["VolumeY"]
    nodes["OffEdge"] = False
    nodes["Terminal"] = False
    nodes["TypeCode"] = 1
    edges = pd.DataFrame([(cell_id, cell_id * 10, cell_id * 10 + k) for k in range(1, 5)], columns=["ID", "A", "B"])
    return Neuron(cell_id, "RC1", nodes=nodes, edges=edges, volume_scale=(1000.0, 1000.0, 1000.0),
                  viking={"Label": "GAC Aii"})


def _mosaic_done(client, start):
    import time

    assert start.status_code == 200, start.text
    job_id = start.json()["job_id"]
    for _ in range(300):
        job = client.get(f"/api/mesh-jobs/{job_id}?wait=1").json()
        if job["status"] not in ("queued", "running"):
            break
        time.sleep(0.05)
    assert job["status"] == "done", job
    return job_id, job["result"]


def test_a_mosaic_runs_as_a_job_and_its_files_name_the_volume(client, monkeypatch):
    """C1 (2.128.0): the cells drawn as the volume's defaults draw them, placed at their
    somata; a cell with no soma here is said so; the files come from the finished job."""
    svc = client.app.state.service
    grid = {i + 1: (30.0 * (i % 3), 30.0 * (i // 3)) for i in range(9)}

    def drawn(volume, _client, structure_id, want, live, **_kw):
        if structure_id == 99:
            return _mosaic_neuron(99, 15.0, 15.0, soma_r=1.0)
        return _mosaic_neuron(structure_id, *grid[structure_id])

    monkeypatch.setattr(svc, "_drawn_unshared", drawn)
    monkeypatch.setattr(svc, "client", lambda source: None)
    monkeypatch.setattr(svc, "retina_of", lambda src: {"eccentricity_mm": 2.0, "quadrant": "temporal",
                                                        "eye": "", "source": "notebook"})
    job_id, result = _mosaic_done(client, client.post("/api/mosaic-job", json={
        "source": "RC1", "cells": [*grid, 99], "samples": 20, "axon": {"3": [31]}}))
    s = result["summary"]
    assert s["cells"] == 9 and s["nnd_mean_um"] == pytest.approx(30.0)
    assert result["left_out"] == [{"Volume": "RC1", "CellID": 99, "Label": "GAC Aii",
                                   "Why": "no soma here: its largest annotation is 2.0 µm across"}]
    assert {c["CellID"] for c in result["cells"]} == set(grid)
    assert next(c for c in result["cells"] if c["CellID"] == 3)["AxonLeftOut"] == 1
    assert result["map_png"] and result["profile_png"] and len(result["window"]) >= 3
    csv = client.get(f"/api/mosaic-files/{job_id}/cells.csv")
    assert csv.status_code == 200 and 'filename="RC1-mosaic-9-cells-cells.csv"' in csv.headers["content-disposition"]
    assert csv.text.splitlines()[0].startswith("Volume,CellID,Label,SomaX_um,SomaY_um")
    import openpyxl
    book = openpyxl.load_workbook(io.BytesIO(client.get(f"/api/mosaic-files/{job_id}/xlsx").content))
    about = {r[0]: r[1] for r in book["About"].iter_rows(min_row=2, values_only=True)}
    assert about["Retina position"] == "2 mm eccentricity, temporal (from: notebook)"
    assert client.get(f"/api/mosaic-files/{job_id}/map.svg").headers["content-type"].startswith("image/svg+xml")
    assert client.get(f"/api/mosaic-files/{job_id}/notes.txt").status_code == 404
    assert client.get("/api/mosaic-files/nosuchjob/xlsx").status_code == 404


def test_a_mosaic_of_a_label_search_takes_cells_only(client, monkeypatch):
    svc = client.app.state.service
    monkeypatch.setattr(svc, "_drawn_unshared", lambda volume, _c, sid, want, live, **_kw: _mosaic_neuron(
        sid, 40.0 * (sid % 2), 40.0 * (sid // 2)))
    monkeypatch.setattr(svc, "client", lambda source: type("C", (), {"ids_by_label": staticmethod(
        lambda label, exact_match=False: [{"ID": i, "TypeID": 1, "Label": label} for i in range(1, 7)]
        + [{"ID": 50, "TypeID": 28, "Label": label}])})())
    _, result = _mosaic_done(client, client.post("/api/mosaic-job", json={
        "source": "RC1", "label": "GAC Aii", "exact": True, "samples": 10}))
    assert result["summary"]["cells"] == 6
    assert result["label"] == "GAC Aii" and result["exact"] is True and result["skipped_types"] == 1


@pytest.mark.parametrize(("body", "detail"), [
    ({"source": "RC1", "cells": [1, 2, 3], "label": "x"}, "one of them"),
    ({"source": "RC1"}, "one of them"),
    ({"source": "RC1", "cells": [1, 2]}, "at least three"),
    ({"source": "RC1", "cells": [1, 2, 3], "window": "polygon"}, "needs its corners"),
])
def test_a_mosaic_that_cannot_run_is_refused(client, body, detail):
    response = client.post("/api/mosaic-job", json=body)
    assert response.status_code == 400 and detail in response.json()["detail"]
    assert client.post("/api/mosaic-job", json={"source": "RC1", "cells": [1, 2, 3], "window": "eye"}).status_code == 422
