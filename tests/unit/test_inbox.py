"""Send a saved workspace or Render compare to someone (2.98.0).

Each recipient gets a copy of their own (a hard link where the mount allows one), seen
at their next visit; nobody else can read it, and the sender's later saves do not
change what was sent.
"""

from __future__ import annotations

import gzip
import json
import os
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from sbfsem_web import inbox as inbox_module
from sbfsem_web.app import create_app
from sbfsem_web.inbox import KEEP_DAYS, Inbox, InboxError
from sbfsem_web.saves import QuotaError, SaveStore


@pytest.fixture
def store(tmp_path):
    saves = SaveStore(tmp_path / "saves")
    saves.ensure_base()
    saves.create_folder_at("", "Lab")
    saves.write_doc("Lab", "run", {"cells": [943]}, by="alice")
    return saves


def test_a_send_reaches_each_person_once_and_a_save_over_it_later_does_not_change_it(store):
    inbox = Inbox(store)
    out = inbox.send("alice", ["Bob", "bob ", "carol"], "Lab", "run", "workspace", "have a look")
    assert out["sent"] == ["Bob", "carol"]
    [item] = inbox.items("BOB")
    assert (item.sender, item.kind, item.name, item.note, item.opened) == ("alice", "workspace", "run",
                                                                           "have a look", None)
    store.write_doc("Lab", "run", {"cells": [943, 1178]})
    path, _ = inbox.payload("bob", item.id)
    assert json.loads(path.read_text("utf-8")) == {"cells": [943]}, "what was sent stays as it was sent"
    assert inbox.items("dave") == []
    with pytest.raises(InboxError):
        inbox.payload("dave", item.id)


def test_the_inbox_is_never_listed_or_counted_among_the_saves(store):
    inbox = Inbox(store)
    before = store.total_bytes()
    inbox.send("alice", ["bob"], "Lab", "run", "workspace")
    assert [f.name for f in store.listing("")["folders"]] == ["Lab"]
    assert store.total_bytes() == before
    assert [f.name for f in store.list_folders()] == ["Lab"]


def test_opened_dismissed_and_let_go_after_the_days_kept(store):
    inbox = Inbox(store)
    inbox.send("alice", ["bob"], "Lab", "run", "workspace")
    [item] = inbox.items("bob")
    assert inbox.mark_opened("bob", item.id).opened
    inbox.dismiss("bob", item.id)
    assert inbox.items("bob") == []
    old = datetime.now(UTC) - timedelta(days=KEEP_DAYS + 1)
    inbox.send("alice", ["bob"], "Lab", "run", "workspace", now=old)
    assert inbox.items("bob") == []
    assert not any(inbox.base.rglob("*.payload"))


def test_a_send_that_cannot_reach_everyone_reaches_nobody(store, monkeypatch):
    inbox = Inbox(store)
    monkeypatch.setattr(inbox_module, "MAX_ITEMS_PER_PERSON", 1)
    inbox.send("alice", ["carol"], "Lab", "run", "workspace")
    with pytest.raises(QuotaError, match="carol"):
        inbox.send("alice", ["bob", "carol"], "Lab", "run", "workspace")
    assert inbox.items("bob") == []
    for bad in ([], ["a/b"], ["x" * 101], ["\x07"]):
        with pytest.raises(InboxError):
            inbox.send("alice", bad, "Lab", "run", "workspace")
    with pytest.raises(InboxError, match="note"):
        inbox.send("alice", ["bob"], "Lab", "run", "workspace", "n" * 501)


def test_where_no_link_can_be_made_the_file_is_copied(store, monkeypatch):
    def no_link(*_args):
        raise OSError(18, "Invalid cross-device link")

    monkeypatch.setattr(os, "link", no_link)
    inbox = Inbox(store)
    inbox.send("alice", ["bob"], "Lab", "run", "workspace")
    [item] = inbox.items("bob")
    path, _ = inbox.payload("bob", item.id)
    assert json.loads(path.read_text("utf-8")) == {"cells": [943]}


def test_people_are_whoever_has_visited_and_the_built_in_accounts(store):
    inbox = Inbox(store)
    inbox.seen("Alice")
    inbox.seen("bob")
    assert inbox.people(["carol", "alice"]) == ["Alice", "bob", "carol"]


# -- the routes ------------------------------------------------------------
@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SBFSEM_SAVE_DIR", str(tmp_path / "saves"))
    monkeypatch.setenv("SBFSEM_OFFLINE", "1")
    with TestClient(create_app()) as c:
        yield c


def test_with_no_sign_in_everyone_is_local_and_can_send_to_themselves(client):
    client.post("/api/store/folders", json={"path": "", "name": "Lab"})
    body = gzip.compress(b"SBFCMP01" + os.urandom(64))
    client.put("/api/store/file", params={"path": "Lab", "name": "cmp", "kind": "compare"}, content=body,
               headers={"Content-Type": "application/octet-stream"})
    sent = client.post("/api/inbox/send", json={"path": "Lab", "name": "cmp", "kind": "compare",
                                               "to": ["local"], "note": "for later"})
    assert sent.status_code == 200, sent.text
    got = client.get("/api/inbox").json()
    assert got["me"] == "local"
    [item] = got["items"]
    assert (item["kind"], item["name"], item["sender"], item["note"]) == ("compare", "cmp", "local", "for later")
    file = client.get(f"/api/inbox/{item['id']}/file")
    assert file.content == body and file.headers["content-type"] == "application/octet-stream"
    assert client.post(f"/api/inbox/{item['id']}/opened", json={}).json()["opened"]
    assert client.delete(f"/api/inbox/{item['id']}").status_code == 204
    assert client.get("/api/inbox").json()["items"] == []
    assert "local" in client.get("/api/inbox/people").json()["people"]


def test_the_routes_refuse_what_another_page_could_send_unasked(client):
    client.post("/api/store/folders", json={"path": "", "name": "Lab"})
    client.put("/api/store/file", params={"path": "Lab", "name": "w"}, json={})
    r = client.post("/api/inbox/send", content=json.dumps({"path": "Lab", "name": "w", "to": ["local"]}),
                    headers={"Content-Type": "text/plain"})
    assert r.status_code == 400
    assert client.get("/api/inbox").json()["items"] == []
    assert client.get("/api/inbox/not-an-id/file").status_code == 400


def test_with_sign_in_on_a_caller_with_none_has_no_inbox():
    """The server's own loopback skips the sign-in; it is nobody, not "local"."""
    from types import SimpleNamespace

    from sbfsem_web.api.inbox import LOCAL, me

    def request(user, login):
        auth = SimpleNamespace(enabled=login)
        app = SimpleNamespace(state=SimpleNamespace(auth=auth, viking=SimpleNamespace(enabled=False)))
        return SimpleNamespace(state=SimpleNamespace(user=user), app=app)

    assert me(request(None, False)) == LOCAL
    assert me(request(None, True)) is None
    assert me(request(" bob ", True)) == "bob"
