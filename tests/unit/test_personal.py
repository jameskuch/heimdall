"""Named renders and saved Looks kept on the server under the person's sign-in (2.119.0).

The user's report of 2026-12-16: they were kept in each browser alone, and moved between
computers by exporting and importing a file.  Each person now has one document per kind
on the server; a write names the revision it was made on, so a second computer's write in
between is a conflict the page resolves, never a loss.
"""

from __future__ import annotations

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from sbfsem_web import personal as personal_module
from sbfsem_web.app import create_app
from sbfsem_web.personal import MAX_DOC_BYTES, Conflict, PersonalError, PersonalStore
from sbfsem_web.saves import QuotaError, SaveStore


@pytest.fixture
def store(tmp_path):
    saves = SaveStore(tmp_path / "saves")
    saves.ensure_base()
    return PersonalStore(saves)


def test_each_person_has_their_own_document_of_each_kind(store):
    assert store.read("alice", "named-renders").value == {}
    assert store.read("alice", "looks").value == []
    assert store.read("alice", "looks").rev == 0
    kept = store.write("Alice", "named-renders", {"RC2/1178": [{"name": "fine soma", "options": {}}]}, 0)
    assert kept.rev == 1
    # The same person however the sign-in spells their name; nobody else.
    assert store.read("ALICE ", "named-renders").value == {"RC2/1178": [{"name": "fine soma", "options": {}}]}
    assert store.read("bob", "named-renders").value == {}
    store.write("alice", "looks", [{"name": "dim"}], 0)
    assert set(store.read_all("alice")) == {"named-renders", "looks", "cell-renders"}
    # Remembered renders (2.125.0): an object of cells, as the browser keeps them.
    store.write("alice", "cell-renders", {"RC2:1178": {"method": "cylinder", "voxel2_um": 0.2}}, 0)
    assert store.read("alice", "cell-renders").value == {"RC2:1178": {"method": "cylinder", "voxel2_um": 0.2}}
    with pytest.raises(PersonalError):
        store.write("alice", "cell-renders", [], 1)
    assert store.read_all("alice")["looks"].value == [{"name": "dim"}]


def test_a_write_made_on_an_old_revision_is_a_conflict_that_carries_what_is_kept(store):
    store.write("alice", "looks", [{"name": "one"}], 0)
    store.write("alice", "looks", [{"name": "one"}, {"name": "two"}], 1)
    with pytest.raises(Conflict) as caught:
        store.write("alice", "looks", [{"name": "three"}], 1)
    assert caught.value.current.rev == 2
    assert caught.value.current.value == [{"name": "one"}, {"name": "two"}]
    assert store.read("alice", "looks").value == [{"name": "one"}, {"name": "two"}], "nothing was lost"


def test_the_store_refuses_the_wrong_type_an_unknown_kind_a_bad_revision_and_too_much(store, monkeypatch):
    with pytest.raises(PersonalError):
        store.write("alice", "looks", {"not": "a list"}, 0)
    with pytest.raises(PersonalError):
        store.write("alice", "named-renders", [], 0)
    with pytest.raises(PersonalError):
        store.write("alice", "workspaces", [], 0)
    for rev in (None, -1, "0", True, 1.0):
        with pytest.raises(PersonalError):
            store.write("alice", "looks", [], rev)
    with pytest.raises(PersonalError):
        store.write("a/b", "looks", [], 0)
    monkeypatch.setattr(personal_module, "MAX_DOC_BYTES", 100)
    with pytest.raises(QuotaError):
        store.write("alice", "looks", [{"name": "x" * 200}], 0)
    assert store.read("alice", "looks").rev == 0


def test_a_document_that_cannot_be_read_as_its_kind_reads_as_empty(store):
    store.write("alice", "looks", [{"name": "one"}], 0)
    path = next(store.base.glob("*/looks.json"))
    path.write_text('{"rev": 3, "value": {"wrong": "type"}}', "utf-8")
    kept = store.read("alice", "looks")
    assert (kept.value, kept.rev) == ([], 3)


def test_the_personal_documents_are_never_listed_or_counted_among_the_saves(tmp_path):
    saves = SaveStore(tmp_path / "saves")
    saves.ensure_base()
    saves.create_folder_at("", "Lab")
    before = saves.total_bytes()
    PersonalStore(saves).write("alice", "looks", [{"name": "x" * 1000}], 0)
    assert [f.name for f in saves.listing("")["folders"]] == ["Lab"]
    assert [f.name for f in saves.list_folders()] == ["Lab"]
    assert saves.total_bytes() == before


def test_the_limit_is_four_megabytes():
    assert MAX_DOC_BYTES == 4 * 1024 * 1024


# -- the routes ------------------------------------------------------------
@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SBFSEM_SAVE_DIR", str(tmp_path / "saves"))
    monkeypatch.setenv("SBFSEM_OFFLINE", "1")
    with TestClient(create_app()) as c:
        yield c


def test_the_routes_keep_a_persons_documents_and_answer_a_stale_write_with_what_is_kept(client):
    got = client.get("/api/personal").json()
    assert got["me"] == "local"
    assert got["items"]["named-renders"] == {"value": {}, "rev": 0, "updated": None}
    assert got["items"]["looks"]["value"] == []
    assert got["items"]["cell-renders"] == {"value": {}, "rev": 0, "updated": None}
    named = {"RC2/1178": [{"name": "export", "options": {"technique": "voxel2"}, "saved": "2026-12-16T00:00:00Z"}]}
    put = client.put("/api/personal/named-renders", json={"value": named, "rev": 0})
    assert put.status_code == 200, put.text
    assert put.json()["rev"] == 1
    assert client.get("/api/personal").json()["items"]["named-renders"]["value"] == named
    stale = client.put("/api/personal/named-renders", json={"value": {}, "rev": 0})
    assert stale.status_code == 409
    assert stale.json()["current"]["value"] == named
    assert stale.json()["current"]["rev"] == 1
    assert client.get("/api/personal").json()["items"]["named-renders"]["value"] == named


def test_the_routes_refuse_what_another_page_could_send_unasked_and_what_is_not_kept(client):
    import json

    r = client.put("/api/personal/looks", content=json.dumps({"value": [], "rev": 0}),
                   headers={"Content-Type": "text/plain"})
    assert r.status_code == 400
    assert client.put("/api/personal/workspaces", json={"value": [], "rev": 0}).status_code == 400
    assert client.put("/api/personal/looks", json={"rev": 0}).status_code == 400
    assert client.put("/api/personal/looks", json={"value": {}, "rev": 0}).status_code == 400
    assert client.get("/api/personal").json()["items"]["looks"]["rev"] == 0


def test_with_sign_in_on_a_caller_with_none_keeps_nothing(tmp_path):
    """The server's own loopback skips the sign-in: it is nobody, so the page keeps them in the
    browser alone."""
    from sbfsem_web.api.personal import personal_items, personal_write

    saves = SaveStore(tmp_path / "saves")
    saves.ensure_base()
    app = SimpleNamespace(state=SimpleNamespace(auth=SimpleNamespace(enabled=True),
                                                viking=SimpleNamespace(enabled=False),
                                                personal=PersonalStore(saves)))
    request = SimpleNamespace(state=SimpleNamespace(user=None), app=app,
                              headers={"content-type": "application/json"})
    assert personal_items(request) == {"me": None, "items": {}}
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as caught:
        personal_write(request, "looks", {"value": [], "rev": 0})
    assert caught.value.status_code == 403
