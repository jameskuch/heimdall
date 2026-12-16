"""The server's saves in folders that nest, with Render compares among them (2.98.0).

The Save on server and Open on server windows list one folder at a time: its
folders, then its documents, each with when it was made.  A Render compare is kept
as the bytes comparefile.js writes (gzip around ``SBFCMP01``), up to 256 MB each and
20 GB in all, and never so that the server's disk drops under 10 GB free.
"""

from __future__ import annotations

import asyncio
import gzip
import json
import os
import shutil
from collections import namedtuple

import pytest
from fastapi.testclient import TestClient

from sbfsem_web import saves as saves_module
from sbfsem_web.app import create_app
from sbfsem_web.saves import (
    INDEX,
    MAX_DEPTH,
    NameError_,
    QuotaError,
    SaveError,
    SaveStore,
    is_compare_file,
)


def _compare_bytes(n: int = 0) -> bytes:
    """A stand-in Render compare: what comparefile.js writes starts so.  ``n`` bytes that
    do not compress follow, so the file is about that big."""
    return gzip.compress(b"SBFCMP01" + (12).to_bytes(4, "little") + b'{"doc":null}' + os.urandom(n))


# -- the store -------------------------------------------------------------
def test_folders_nest_and_each_listing_is_one_folder(tmp_path):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "Project A", by="alice")
    store.create_folder_at("Project A", "c1178", by="bob")
    store.create_folder_at("Project A/c1178", "renders")
    store.write_doc("Project A/c1178", "run one", {"cells": [1178]}, by="bob")

    top = store.listing("")
    assert [f.name for f in top["folders"]] == ["Project A"]
    assert top["folders"][0].folders == 1 and top["folders"][0].files == 0
    assert top["folders"][0].by == "alice"

    inner = store.listing("Project A/c1178")
    assert inner["path"] == "Project A/c1178"
    assert [f.name for f in inner["folders"]] == ["renders"]
    assert [(f.name, f.kind, f.by) for f in inner["files"]] == [("run one", "workspace", "bob")]
    assert store.read_doc(["Project A", "c1178"], "run one") == {"cells": [1178]}


def test_a_document_keeps_when_it_was_made_when_it_is_saved_again(tmp_path):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "runs")
    first = store.write_doc("runs", "c943", {"v": 1}, by="alice")
    index = json.loads((tmp_path / "runs" / INDEX).read_text("utf-8"))
    index["files"]["workspace:c943"]["created"] = "2026-01-02T03:04:05+00:00"
    (tmp_path / "runs" / INDEX).write_text(json.dumps(index), "utf-8")
    again = store.write_doc("runs", "c943", {"v": 2}, by="bob")
    assert again.created == "2026-01-02T03:04:05+00:00", "an overwrite is not a new document"
    assert again.by == "alice"
    assert first.kind == again.kind == "workspace"


def test_the_index_is_never_listed_and_a_document_from_before_it_is_dated_by_its_file(tmp_path):
    (tmp_path / "old").mkdir()
    (tmp_path / "old" / "saved before.json").write_text("{}", "utf-8")
    store = SaveStore(tmp_path)
    listing = store.listing("old")
    assert [(f.name, f.by) for f in listing["files"]] == [("saved before", None)]
    assert listing["files"][0].created  # the file's own date
    store.write_doc("old", "new one", {})
    names = [f.name for f in store.listing("old")["files"]]
    assert names == ["new one", "saved before"]
    assert [f.name for f in store.list_files("old")] == ["new one", "saved before"], "the old routes too"
    assert store.total_bytes() == sum(f.stat().st_size for f in (tmp_path / "old").glob("[!.]*.json"))


def test_folders_nest_at_most_eight_deep_and_no_name_climbs_out(tmp_path):
    store = SaveStore(tmp_path)
    path = ""
    for depth in range(MAX_DEPTH):
        store.create_folder_at(path, f"d{depth}")
        path = f"{path}/d{depth}".lstrip("/")
    with pytest.raises(NameError_, match="nest at most"):
        store.create_folder_at(path, "one too many")
    for bad in ("..", "a/../..", ".hidden", "x\\y"):
        with pytest.raises(SaveError):
            store.listing(bad)
    with pytest.raises(SaveError):
        store.write_doc("d0", "../escape", {})


def test_a_folder_is_deleted_only_when_empty_and_documents_never_sit_at_the_top(tmp_path):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "a")
    store.create_folder_at("a", "b")
    with pytest.raises(SaveError, match="not empty"):
        store.delete_folder_at("a")
    store.delete_folder_at("a/b")
    assert store.listing("a")["folders"] == []
    store.delete_folder_at("a")
    assert store.listing("")["folders"] == []
    with pytest.raises(SaveError, match="in folders"):
        store.write_doc("", "loose", {})
    with pytest.raises(SaveError, match="cannot be deleted"):
        store.delete_folder_at("")


def test_a_render_compare_is_kept_as_its_bytes_and_listed_beside_workspaces(tmp_path):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "compares")
    body = _compare_bytes(100_000)
    item = store.put_compare("compares", "c1178 techniques", [body[:5000], body[5000:]], by="alice")
    assert (item.kind, item.bytes, item.by) == ("compare", len(body), "alice")
    store.write_doc("compares", "c1178 techniques", {"cells": [1178]})
    kinds = [(f.name, f.kind) for f in store.listing("compares")["files"]]
    assert sorted(kinds) == [("c1178 techniques", "compare"), ("c1178 techniques", "workspace")]
    assert store.compare_path("compares", "c1178 techniques").read_bytes() == body
    store.delete_doc("compares", "c1178 techniques", "compare")
    assert [f.kind for f in store.listing("compares")["files"]] == ["workspace"]
    assert not [p for p in (tmp_path / "compares").iterdir() if p.name.endswith(".tmp")]


def test_only_a_render_compare_is_kept_as_one(tmp_path):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "c")
    assert is_compare_file(_compare_bytes()) and is_compare_file(b"SBFCMP01rest")
    for bad in (b"", b"not a compare", gzip.compress(b"<html>"), b"\x1f\x8bbroken"):
        assert not is_compare_file(bad)
        with pytest.raises(SaveError, match="not a saved Render compare"):
            store.put_compare("c", "bad", [bad])
    assert list((tmp_path / "c").iterdir()) == [], "nothing is left of a refused file"


def test_a_render_compare_past_its_bounds_is_refused_and_leaves_nothing(tmp_path, monkeypatch):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "c")
    monkeypatch.setattr(saves_module, "MAX_COMPARE_BYTES", 1000)
    with pytest.raises(QuotaError, match="limit"):
        store.put_compare("c", "big", [_compare_bytes(), b"y" * 2000])
    with pytest.raises(QuotaError, match="limit"):
        store.compare_room("c", "big", 5000)
    monkeypatch.setattr(saves_module, "MAX_COMPARE_BYTES", 10**9)
    monkeypatch.setattr(saves_module, "MAX_COMPARE_TOTAL_BYTES", 100)
    with pytest.raises(QuotaError, match="full"):
        store.put_compare("c", "total", [_compare_bytes(200)])
    monkeypatch.setattr(saves_module, "MAX_COMPARE_TOTAL_BYTES", 10**12)
    usage = namedtuple("usage", "total used free")
    monkeypatch.setattr(shutil, "disk_usage", lambda _p: usage(100, 90, saves_module.MIN_FREE_BYTES + 10))
    with pytest.raises(QuotaError, match="disk"):
        store.compare_room("c", "disk", 50)
    assert list((tmp_path / "c").iterdir()) == []


def test_a_streamed_render_compare_is_the_same_as_one_from_chunks(tmp_path):
    store = SaveStore(tmp_path)
    store.create_folder_at("", "c")
    body = _compare_bytes(70_000)

    async def chunks():
        for i in range(0, len(body), 4096):
            yield body[i:i + 4096]

    item = asyncio.run(store.put_compare_stream("c", "streamed", chunks(), by="carol"))
    assert item.bytes == len(body) and item.by == "carol"
    assert store.compare_path("c", "streamed").read_bytes() == body


def test_the_folder_count_is_over_every_depth(tmp_path, monkeypatch):
    store = SaveStore(tmp_path)
    monkeypatch.setattr(saves_module, "MAX_FOLDERS", 3)
    store.create_folder_at("", "a")
    store.create_folder_at("a", "b")
    store.create_folder_at("a/b", "c")
    with pytest.raises(QuotaError, match="At most 3 folders"):
        store.create_folder_at("", "d")


# -- the routes ------------------------------------------------------------
@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SBFSEM_SAVE_DIR", str(tmp_path / "saves"))
    monkeypatch.setenv("SBFSEM_OFFLINE", "1")
    with TestClient(create_app()) as c:
        yield c


def test_the_routes_make_list_read_and_delete_in_nested_folders(client):
    assert client.post("/api/store/folders", json={"path": "", "name": "Lab"}).status_code == 201
    assert client.post("/api/store/folders", json={"path": "Lab", "name": "RC2"}).status_code == 201
    put = client.put("/api/store/file", params={"path": "Lab/RC2", "name": "run", "kind": "workspace"},
                     json={"cells": [74420]})
    assert put.status_code == 200 and put.json()["kind"] == "workspace"
    listing = client.get("/api/store", params={"path": "Lab/RC2"}).json()
    assert [f["name"] for f in listing["files"]] == ["run"]
    assert {"created", "modified", "bytes", "by"} <= listing["files"][0].keys()
    top = client.get("/api/store").json()
    assert [(f["name"], f["folders"]) for f in top["folders"]] == [("Lab", 1)]
    assert client.get("/api/store/file", params={"path": "Lab/RC2", "name": "run"}).json() == {"cells": [74420]}
    assert client.delete("/api/store/file", params={"path": "Lab/RC2", "name": "run"}).status_code == 204
    assert client.delete("/api/store/folders", params={"path": "Lab/RC2"}).status_code == 204
    assert client.get("/api/store", params={"path": "Lab/RC2"}).status_code == 400


def test_a_render_compare_goes_up_and_comes_back_as_its_bytes(client):
    client.post("/api/store/folders", json={"path": "", "name": "Compares"})
    body = _compare_bytes(50_000)
    params = {"path": "Compares", "name": "c943", "kind": "compare"}
    put = client.put("/api/store/file", params=params, content=body,
                     headers={"Content-Type": "application/octet-stream"})
    assert put.status_code == 200, put.text
    assert put.json()["bytes"] == len(body)
    got = client.get("/api/store/file", params=params)
    assert got.status_code == 200 and got.content == body
    assert got.headers["content-type"] == "application/octet-stream"


def test_the_routes_refuse_what_another_page_could_send_unasked(client):
    client.post("/api/store/folders", json={"path": "", "name": "F"})
    plain = {"Content-Type": "text/plain"}
    assert client.post("/api/store/folders", content=json.dumps({"path": "", "name": "G"}),
                       headers=plain).status_code == 400
    assert client.put("/api/store/file", params={"path": "F", "name": "w"}, content="{}",
                      headers=plain).status_code == 400
    assert client.put("/api/store/file", params={"path": "F", "name": "c", "kind": "compare"},
                      content=_compare_bytes(), headers=plain).status_code == 400
    assert [f["name"] for f in client.get("/api/store").json()["folders"]] == ["F"]


def test_a_workspace_over_its_bound_is_refused_before_it_is_read(client):
    client.post("/api/store/folders", json={"path": "", "name": "F"})
    big = json.dumps({"pad": "x" * (saves_module.MAX_FILE_BYTES + 10)})
    r = client.put("/api/store/file", params={"path": "F", "name": "w"}, content=big,
                   headers={"Content-Type": "application/json"})
    assert r.status_code == 507


def test_a_render_compare_that_does_not_fit_is_refused_with_why(client, monkeypatch):
    client.post("/api/store/folders", json={"path": "", "name": "F"})
    monkeypatch.setattr(saves_module, "MAX_COMPARE_BYTES", 100)
    r = client.put("/api/store/file", params={"path": "F", "name": "c", "kind": "compare"},
                   content=_compare_bytes(500), headers={"Content-Type": "application/octet-stream"})
    assert r.status_code == 507 and "limit" in r.json()["detail"]
    r = client.put("/api/store/file", params={"path": "F", "name": "c", "kind": "compare"},
                   content=b"not one", headers={"Content-Type": "application/octet-stream"})
    assert r.status_code == 400


def test_the_old_one_level_routes_still_work_beside_the_new_ones(client):
    assert client.post("/api/saves", json={"name": "Old"}).status_code == 201
    assert client.put("/api/saves/Old/doc", json={"a": 1}).status_code == 200
    listing = client.get("/api/store", params={"path": "Old"}).json()
    assert [(f["name"], f["kind"]) for f in listing["files"]] == [("doc", "workspace")]
    assert [f["name"] for f in client.get("/api/saves").json()] == ["Old"]
    assert [f["name"] for f in client.get("/api/saves/Old").json()] == ["doc"]
