"""Named JSON documents stored on the server, under one confined directory.

Every path this module produces is built from a validated name and then checked
again against the base directory after resolution, because a single validation
regex is one typo away from a directory traversal.  Sign-in is optional (the
built-in user list and the Viking Identity Server are each off unless
configured, and a local checkout runs open), and anyone who is signed in may
write: the quotas below are the only thing bounding what one caller can
write, so they are enforced, not advisory.
"""

from __future__ import annotations

import json
import logging
import os
import re
import shutil
import threading
import unicodedata
import uuid
import zlib
from collections.abc import AsyncIterator, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

log = logging.getLogger(__name__)

__all__ = ["CellRenderStore", "LibraryStore", "SaveStore", "SaveError", "NameError_", "QuotaError"]

#: Letters, digits, space, dot, dash, underscore; must start with a letter or
#: digit so nothing can be a dotfile, and short enough for any filesystem.
_NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9 ._-]{0,62}$")

#: Reserved on Windows, where creating one of these fails in confusing ways.
#: Harmless on the Linux server, but the app is developed on other platforms.
_RESERVED = frozenset({
    "con", "prn", "aux", "nul",
    *(f"com{i}" for i in range(1, 10)),
    *(f"lpt{i}" for i in range(1, 10)),
})

#: Bounds on what one anonymous caller can consume.  Folders nest (2.98.0): at most
#: ``MAX_DEPTH`` deep, ``MAX_FOLDERS`` of them at every depth together.
MAX_FOLDERS = 1000
MAX_DEPTH = 8
MAX_FILES_PER_FOLDER = 200
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 200 * 1024 * 1024
#: A saved Render compare (2.98.0, comparefile.js): its renders and error maps run to a
#: hundred megabytes and more, so it has bounds of its own (the user's choice of
#: 2026-12-15: 256 MB a file, 20 GB in all), and one is refused that would leave the
#: disk under ``MIN_FREE_BYTES``.
MAX_COMPARE_BYTES = 256 * 1024 * 1024
MAX_COMPARE_TOTAL_BYTES = 20 * 1024 * 1024 * 1024
MIN_FREE_BYTES = 10 * 1024 * 1024 * 1024

#: The kinds of document kept, and the suffix each is kept under.
KINDS = {"workspace": ".json", "compare": ".sbfcompare"}
#: What starts a Render compare file once its gzip is undone (comparefile.js ``MAGIC``).
COMPARE_MAGIC = b"SBFCMP01"
#: Each folder's record of when its documents and folders were made, and by whom: a
#: name no document or folder can take (names start with a letter or digit).
INDEX = ".index.json"


class SaveError(Exception):
    """Base for anything the caller did wrong."""


class NameError_(SaveError):
    """A folder or file name that will not be accepted."""


class QuotaError(SaveError):
    """A limit that would be exceeded."""


@dataclass(frozen=True)
class Entry:
    name: str
    bytes: int
    modified: str
    files: int | None = None  # folders only


@dataclass(frozen=True)
class Item:
    """A folder or a document as the nested listing gives it (2.98.0)."""

    name: str
    kind: str            # "folder", "workspace" or "compare"
    bytes: int
    created: str
    modified: str
    by: str | None = None
    files: int | None = None     # folders: the documents directly in it
    folders: int | None = None   # folders: the folders directly in it


def _write_atomic(path: Path, body: bytes) -> None:
    """Write ``body`` to ``path`` so that a reader sees the old file or the new one.

    The bytes go to a temporary file of this writer's own beside the target and
    replace it.  The temporary name used to be the same for every writer of a
    document (``<name>.json.tmp``): two saves of one document in flight at once
    (a held Enter, a double click on Save) wrote the same file, and the second
    ``replace`` found it already gone and failed with a 500.  Now each writer
    has its own, and the later replace simply wins.
    """
    tmp = path.with_name(f"{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        tmp.write_bytes(body)
        tmp.replace(path)
    except BaseException:
        tmp.unlink(missing_ok=True)
        raise


def _dumps(document: object, *, indent: int | None = None) -> bytes:
    """A document as JSON bytes, or a :class:`SaveError` saying why it cannot be.

    ``allow_nan=False`` makes the encoder refuse a NaN or an infinity (JSON
    cannot hold them); that used to escape as a bare ValueError and an HTTP 500.
    """
    try:
        return json.dumps(document, indent=indent, allow_nan=False).encode("utf-8")
    except (ValueError, TypeError) as exc:
        raise SaveError(f"This cannot be saved as JSON ({exc})") from exc


def _validate(name: str, what: str) -> str:
    """Return `name` if it is a safe single path component."""
    raw = (name or "").strip()
    # Normalise first: a decomposed character can pass a regex and then compare
    # differently once the filesystem has its say.
    raw = unicodedata.normalize("NFC", raw)
    if not _NAME.match(raw):
        raise NameError_(
            f"{what} names may use letters, digits, spaces, dots, dashes and "
            "underscores, must start with a letter or digit, and be at most "
            "63 characters"
        )
    # Belt and braces: the regex already excludes these, but a `..` folder is
    # the failure that matters, so it is worth naming explicitly.
    if raw in (".", "..") or "/" in raw or "\\" in raw or raw.endswith("."):
        raise NameError_(f"{what} name is not allowed: {name!r}")
    if raw.split(".")[0].lower() in _RESERVED:
        raise NameError_(f"{name!r} is a reserved device name on Windows")
    return raw


def _parts(path: str | Iterable[str] | None) -> tuple[str, ...]:
    """A folder path (``"a/b"``, or its names) as validated names; ``()`` is the top."""
    if path is None:
        return ()
    raw = path.split("/") if isinstance(path, str) else list(path)
    parts = tuple(_validate(p, "Folder") for p in raw if str(p).strip())
    if len(parts) > MAX_DEPTH:
        raise NameError_(f"Folders nest at most {MAX_DEPTH} deep")
    return parts


def _stamp_of(path: Path) -> str:
    """When a file was made, where the filesystem says (macOS), else when it was last written."""
    st = path.stat()
    born = getattr(st, "st_birthtime", None)
    return datetime.fromtimestamp(born if born else st.st_mtime, UTC).isoformat(timespec="seconds")


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def is_compare_file(head: bytes) -> bool:
    """Whether ``head`` (the first bytes of a file) starts a saved Render compare: gzip
    around ``SBFCMP01`` (comparefile.js), or the bytes ungzipped."""
    if head[:2] == b"\x1f\x8b":
        try:
            head = zlib.decompressobj(wbits=31).decompress(head, len(COMPARE_MAGIC))
        except zlib.error:
            return False
    return head[:len(COMPARE_MAGIC)] == COMPARE_MAGIC


class SaveStore:
    """Documents under ``base``, in user-named folders that nest (2.98.0; one level before).

    A workspace is JSON (``<name>.json``), a Render compare is the file comparefile.js
    writes (``<name>.sbfcompare``).  Each folder's ``.index.json`` says when each of its
    documents and folders was made, and by whom; a document from before it is dated by
    the file.  The one-level methods (``list_folders``, ``write``, ...) are the
    ``/api/saves`` routes', kept as they were; the nested ones (``listing``,
    ``write_doc``, ``put_compare``, ...) are ``/api/store``'s.
    """

    def __init__(self, base: str | os.PathLike[str]):
        self.base = Path(base).resolve()
        self._index_lock = threading.Lock()

    def ensure_base(self) -> None:
        self.base.mkdir(parents=True, exist_ok=True)

    # -- path safety -------------------------------------------------------
    def _folder_path(self, folder: str) -> Path:
        path = (self.base / _validate(folder, "Folder")).resolve()
        # Re-check after resolution. Symlinks and normalisation happen here,
        # not in the regex, so this is the check that actually holds.
        if path != self.base and self.base not in path.parents:
            raise NameError_("folder resolves outside the save directory")
        return path

    def _file_path(self, folder: str, name: str) -> Path:
        stem = _validate(name.removesuffix(".json"), "File")
        path = (self._folder_path(folder) / f"{stem}.json").resolve()
        if self.base not in path.parents:
            raise NameError_("file resolves outside the save directory")
        return path

    # -- reading -----------------------------------------------------------
    def total_bytes(self) -> int:
        return self._total(".json")

    def list_folders(self) -> list[Entry]:
        self.ensure_base()
        out = []
        for d in sorted(self.base.iterdir()):
            if not d.is_dir() or d.name.startswith("."):
                continue
            files = [f for f, kind in self._documents(d) if kind == "workspace"]
            out.append(Entry(
                name=d.name,
                bytes=sum(f.stat().st_size for f in files),
                modified=_stamp(d),
                files=len(files),
            ))
        return out

    def list_files(self, folder: str) -> list[Entry]:
        path = self._folder_path(folder)
        if not path.is_dir():
            raise SaveError(f"No folder named {folder!r}")
        return [
            Entry(name=f.stem, bytes=f.stat().st_size, modified=_stamp(f))
            for f, kind in sorted(self._documents(path)) if kind == "workspace"
        ]

    def read(self, folder: str, name: str) -> dict:
        path = self._file_path(folder, name)
        if not path.is_file():
            raise SaveError(f"No saved document named {name!r}")
        try:
            return json.loads(path.read_text("utf-8"))
        except ValueError as exc:  # JSONDecodeError and UnicodeDecodeError are both ValueErrors
            # A half-written file from before saves were atomic, or one edited by hand.
            raise SaveError(f"{name!r} is not a readable document ({exc})") from exc

    # -- writing -----------------------------------------------------------
    def create_folder(self, folder: str) -> Entry:
        self.ensure_base()
        path = self._folder_path(folder)
        if path.exists():
            raise SaveError(f"A folder named {path.name!r} already exists")
        if self._all_folders() >= MAX_FOLDERS:
            raise QuotaError(f"At most {MAX_FOLDERS} folders")
        path.mkdir()
        self._note(self.base, "folders", path.name, None)
        return Entry(name=path.name, bytes=0, modified=_stamp(path), files=0)

    def write(self, folder: str, name: str, document: dict) -> Entry:
        path = self._file_path(folder, name)
        if not path.parent.is_dir():
            raise SaveError(f"No folder named {folder!r}")

        body = _dumps(document, indent=1)
        if len(body) > MAX_FILE_BYTES:
            raise QuotaError(
                f"{len(body) // 1024} kB exceeds the {MAX_FILE_BYTES // 1024} kB limit"
            )
        existing = path.stat().st_size if path.is_file() else 0
        if self.total_bytes() - existing + len(body) > MAX_TOTAL_BYTES:
            raise QuotaError(
                f"The save directory is full ({MAX_TOTAL_BYTES // 1024 // 1024} MB)"
            )
        if not path.is_file() and len(self._documents(path.parent)) >= MAX_FILES_PER_FOLDER:
            raise QuotaError(f"At most {MAX_FILES_PER_FOLDER} documents per folder")

        # Write beside the target and replace, so an interrupted write cannot
        # leave a half-written document where a good one used to be.
        _write_atomic(path, body)
        self._note(path.parent, "files", f"workspace:{path.stem}", None)
        return Entry(name=path.stem, bytes=len(body), modified=_stamp(path))

    def delete(self, folder: str, name: str) -> None:
        path = self._file_path(folder, name)
        if not path.is_file():
            raise SaveError(f"No saved document named {name!r}")
        path.unlink()
        self._note(path.parent, "files", f"workspace:{path.stem}", None, keep=False)

    def delete_folder(self, folder: str) -> None:
        self.delete_folder_at(folder)

    # -- nested folders and kinds of document (2.98.0) ----------------------
    def _dir(self, path: str | Iterable[str] | None) -> Path:
        out = self.base.joinpath(*_parts(path)).resolve()
        if out != self.base and self.base not in out.parents:
            raise NameError_("folder resolves outside the save directory")
        return out

    def _doc(self, path: str | Iterable[str] | None, name: str, kind: str) -> Path:
        suffix = KINDS.get(kind)
        if suffix is None:
            raise SaveError(f"No kind of document named {kind!r}; the kinds are {', '.join(KINDS)}")
        stem = _validate(name.removesuffix(suffix), "File")
        out = (self._dir(path) / f"{stem}{suffix}").resolve()
        if self.base not in out.parents:
            raise NameError_("file resolves outside the save directory")
        return out

    def _existing_dir(self, path: str | Iterable[str] | None) -> Path:
        out = self._dir(path)
        if not out.is_dir():
            raise SaveError(f"No folder named {'/'.join(_parts(path))!r}")
        return out

    @staticmethod
    def _documents(folder: Path) -> list[tuple[Path, str]]:
        """``(file, kind)`` for each document directly in ``folder``."""
        out = []
        for f in folder.iterdir():
            if f.name.startswith(".") or not f.is_file():
                continue
            for kind, suffix in KINDS.items():
                if f.name.endswith(suffix):
                    out.append((f, kind))
        return out

    @staticmethod
    def _subfolders(folder: Path) -> list[Path]:
        return [d for d in folder.iterdir() if d.is_dir() and not d.name.startswith(".")]

    def _read_index(self, folder: Path) -> dict:
        try:
            data = json.loads((folder / INDEX).read_text("utf-8"))
        except (OSError, ValueError):
            return {"files": {}, "folders": {}}
        if not isinstance(data, dict):
            return {"files": {}, "folders": {}}
        return {"files": dict(data.get("files") or {}), "folders": dict(data.get("folders") or {})}

    def _note(self, folder: Path, section: str, key: str, by: str | None, *, keep: bool = True) -> None:
        """Record in ``folder``'s index that ``key`` was made now by ``by`` (a first write
        only: an overwrite keeps when it was made), or forget it (``keep`` false)."""
        with self._index_lock:
            index = self._read_index(folder)
            entries = index[section]
            if keep and key not in entries:
                entries[key] = {"created": _now(), "by": by}
            elif not keep:
                entries.pop(key, None)
            else:
                return
            _write_atomic(folder / INDEX, _dumps(index, indent=1))

    def _total(self, suffix: str) -> int:
        """The bytes of every document of a kind, at every depth; never what is under a name
        that starts with a dot (an index, a write in flight, the inbox of 2.98.0's Send)."""
        if not self.base.exists():
            return 0
        return sum(f.stat().st_size for f in self.base.rglob(f"*{suffix}")
                   if f.is_file() and not any(p.startswith(".") for p in f.relative_to(self.base).parts))

    def _all_folders(self) -> int:
        if not self.base.exists():
            return 0
        return sum(1 for d in self.base.rglob("*") if d.is_dir() and not any(
            p.startswith(".") for p in d.relative_to(self.base).parts))

    def listing(self, path: str | Iterable[str] | None = None) -> dict:
        """A folder's folders and documents: ``{"path", "folders": [Item], "files": [Item]}``,
        each by name.  The top (``""``) holds folders, and any document left there."""
        folder = self._existing_dir(path) if _parts(path) else self.base
        self.ensure_base()
        index = self._read_index(folder)
        folders, files = [], []
        for d in sorted(self._subfolders(folder), key=lambda p: p.name.lower()):
            noted = index["folders"].get(d.name) or {}
            docs = self._documents(d)
            folders.append(Item(
                name=d.name, kind="folder", bytes=sum(f.stat().st_size for f, _ in docs),
                created=noted.get("created") or _stamp_of(d), modified=_stamp(d), by=noted.get("by"),
                files=len(docs), folders=len(self._subfolders(d)),
            ))
        for f, kind in sorted(self._documents(folder), key=lambda x: x[0].name.lower()):
            stem = f.name.removesuffix(KINDS[kind])
            noted = index["files"].get(f"{kind}:{stem}") or {}
            files.append(Item(
                name=stem, kind=kind, bytes=f.stat().st_size, created=noted.get("created") or _stamp_of(f),
                modified=_stamp(f), by=noted.get("by"),
            ))
        return {"path": "/".join(_parts(path)), "folders": folders, "files": files}

    def create_folder_at(self, path: str | Iterable[str] | None, name: str, *, by: str | None = None) -> Item:
        parent = self._existing_dir(path) if _parts(path) else self.base
        self.ensure_base()
        target = self._dir([*_parts(path), name])
        if target.exists():
            raise SaveError(f"A folder named {target.name!r} already exists here")
        if self._all_folders() >= MAX_FOLDERS:
            raise QuotaError(f"At most {MAX_FOLDERS} folders")
        target.mkdir()
        self._note(parent, "folders", target.name, by)
        return Item(name=target.name, kind="folder", bytes=0, created=_now(), modified=_stamp(target),
                    by=by, files=0, folders=0)

    def delete_folder_at(self, path: str | Iterable[str] | None) -> None:
        parts = _parts(path)
        if not parts:
            raise SaveError("The top of the saves cannot be deleted")
        folder = self._existing_dir(parts)
        if any(p.name != INDEX for p in folder.iterdir()):
            raise SaveError("The folder is not empty")
        (folder / INDEX).unlink(missing_ok=True)
        folder.rmdir()
        self._note(folder.parent, "folders", folder.name, None, keep=False)

    def _writable_folder(self, path: str | Iterable[str] | None) -> Path:
        if not _parts(path):
            raise SaveError("Documents are kept in folders: open or create one first")
        return self._existing_dir(path)

    def read_doc(self, path: str | Iterable[str] | None, name: str) -> dict:
        target = self._doc(path, name, "workspace")
        if not target.is_file():
            raise SaveError(f"No saved workspace named {name!r}")
        try:
            return json.loads(target.read_text("utf-8"))
        except ValueError as exc:
            raise SaveError(f"{name!r} is not a readable document ({exc})") from exc

    def write_doc(self, path: str | Iterable[str] | None, name: str, document: dict, *,
                  by: str | None = None) -> Item:
        folder = self._writable_folder(path)
        target = self._doc(path, name, "workspace")
        body = _dumps(document, indent=1)
        if len(body) > MAX_FILE_BYTES:
            raise QuotaError(f"{len(body) // 1024} kB exceeds the {MAX_FILE_BYTES // 1024} kB limit")
        existing = target.stat().st_size if target.is_file() else 0
        if self._total(".json") - existing + len(body) > MAX_TOTAL_BYTES:
            raise QuotaError(f"The save directory is full ({MAX_TOTAL_BYTES // 1024 // 1024} MB of workspaces)")
        if not target.is_file() and len(self._documents(folder)) >= MAX_FILES_PER_FOLDER:
            raise QuotaError(f"At most {MAX_FILES_PER_FOLDER} documents per folder")
        _write_atomic(target, body)
        stem = target.name.removesuffix(".json")
        self._note(folder, "files", f"workspace:{stem}", by)
        return self._item(folder, target, "workspace")

    def _item(self, folder: Path, target: Path, kind: str) -> Item:
        stem = target.name.removesuffix(KINDS[kind])
        noted = self._read_index(folder)["files"].get(f"{kind}:{stem}") or {}
        return Item(name=stem, kind=kind, bytes=target.stat().st_size,
                    created=noted.get("created") or _stamp_of(target), modified=_stamp(target), by=noted.get("by"))

    def compare_path(self, path: str | Iterable[str] | None, name: str) -> Path:
        """The file of a saved Render compare, for the route to send as it is."""
        target = self._doc(path, name, "compare")
        if not target.is_file():
            raise SaveError(f"No saved Render compare named {name!r}")
        return target

    def compare_room(self, path: str | Iterable[str] | None, name: str, size: int | None) -> Path:
        """Check a Render compare of ``size`` bytes (``None``: not said) may be written, before
        any of it is read; answers the file it goes to."""
        folder = self._writable_folder(path)
        target = self._doc(path, name, "compare")
        if size is not None:
            self._compare_fits(folder, target, size)
        return target

    def _compare_fits(self, folder: Path, target: Path, size: int, *, on_disk: bool = False) -> None:
        """Refuse a Render compare of ``size`` bytes past the bounds; ``on_disk``: its bytes
        are already written beside the target, so the disk's free space has them taken."""
        mb = 1024 * 1024
        if size > MAX_COMPARE_BYTES:
            raise QuotaError(f"{size // mb} MB exceeds the {MAX_COMPARE_BYTES // mb} MB limit for a "
                             "saved Render compare")
        existing = target.stat().st_size if target.is_file() else 0
        if self._total(".sbfcompare") - existing + size > MAX_COMPARE_TOTAL_BYTES:
            raise QuotaError(f"The saved Render compares are full ({MAX_COMPARE_TOTAL_BYTES // mb // 1024} GB)")
        if shutil.disk_usage(self.base).free - (0 if on_disk else size) < MIN_FREE_BYTES:
            raise QuotaError("The server's disk is too full to keep this Render compare")
        if not target.is_file() and len(self._documents(folder)) >= MAX_FILES_PER_FOLDER:
            raise QuotaError(f"At most {MAX_FILES_PER_FOLDER} documents per folder")

    def put_compare(self, path: str | Iterable[str] | None, name: str, chunks: Iterable[bytes], *,
                    by: str | None = None) -> Item:
        """Write a Render compare from ``chunks``, beside the target first and then over it;
        refused, with nothing kept, past the bounds or when it is not a Render compare."""
        folder, target, tmp = self._compare_tmp(path, name)
        try:
            with open(tmp, "wb") as fh:
                size = 0
                for chunk in chunks:
                    size = self._compare_chunk(fh, chunk, size)
            return self._compare_finish(folder, target, tmp, size, by)
        finally:
            tmp.unlink(missing_ok=True)

    async def put_compare_stream(self, path: str | Iterable[str] | None, name: str,
                                 chunks: AsyncIterator[bytes], *, by: str | None = None) -> Item:
        """:meth:`put_compare` from the request's body as it arrives (``request.stream()``)."""
        folder, target, tmp = self._compare_tmp(path, name)
        try:
            with open(tmp, "wb") as fh:
                size = 0
                async for chunk in chunks:
                    size = self._compare_chunk(fh, chunk, size)
            return self._compare_finish(folder, target, tmp, size, by)
        finally:
            tmp.unlink(missing_ok=True)

    def _compare_tmp(self, path: str | Iterable[str] | None, name: str) -> tuple[Path, Path, Path]:
        folder = self._writable_folder(path)
        target = self._doc(path, name, "compare")
        return folder, target, target.with_name(f".{target.name}.{uuid.uuid4().hex}.tmp")

    @staticmethod
    def _compare_chunk(fh, chunk: bytes, size: int) -> int:
        size += len(chunk)
        if size > MAX_COMPARE_BYTES:
            raise QuotaError(f"More than the {MAX_COMPARE_BYTES // 1024 // 1024} MB limit for a "
                             "saved Render compare")
        fh.write(chunk)
        return size

    def _compare_finish(self, folder: Path, target: Path, tmp: Path, size: int, by: str | None) -> Item:
        with open(tmp, "rb") as fh:
            if not is_compare_file(fh.read(64 * 1024)):
                raise SaveError("This is not a saved Render compare (comparefile.js writes them)")
        self._compare_fits(folder, target, size, on_disk=True)
        tmp.replace(target)
        self._note(folder, "files", f"compare:{target.name.removesuffix('.sbfcompare')}", by)
        return self._item(folder, target, "compare")

    def delete_doc(self, path: str | Iterable[str] | None, name: str, kind: str) -> None:
        target = self._doc(path, name, kind)
        if not target.is_file():
            raise SaveError(f"No saved document named {name!r}")
        target.unlink()
        self._note(target.parent, "files", f"{kind}:{target.name.removesuffix(KINDS[kind])}", None, keep=False)

    def copy_out(self, path: str | Iterable[str] | None, name: str, kind: str) -> Path:
        """The file of any document, for a copy to be sent (2.98.0's Send)."""
        target = self._doc(path, name, kind)
        if not target.is_file():
            raise SaveError(f"No saved document named {name!r}")
        return target


def _stamp(path: Path) -> str:
    return datetime.fromtimestamp(path.stat().st_mtime, UTC).isoformat(timespec="seconds")


#: An attached render is one options dict; anything bigger is not a render.
MAX_RENDER_BYTES = 8 * 1024
#: Viking numbers structures as 32-bit database keys.
MAX_CELL_ID = 2**31 - 1
#: Attached renders on the server, in all.  Nobody attaches a render to this many
#: cells; the cap is what stops an anonymous caller's id loop filling the disk.
MAX_ATTACHED_RENDERS = 5000


class CellRenderStore:
    """Render settings attached to individual cells, on the server.

    One small JSON file per ``(source, cell id)`` under a confined directory,
    separate from :class:`SaveStore` so attached renders never appear in the
    workspace Open dialog.  The source is validated against the same name
    rules as save folders; the id must be a positive integer, so no path can
    escape the base.
    """

    def __init__(self, base: str | os.PathLike[str]):
        self.base = Path(base).resolve()

    def ensure_base(self) -> None:
        self.base.mkdir(parents=True, exist_ok=True)

    def _path(self, source: str, neuron_id: int) -> Path:
        folder = _validate(str(source), "Source")
        if isinstance(neuron_id, bool) or not 0 < int(neuron_id) <= MAX_CELL_ID:
            raise NameError_(f"{neuron_id!r} is not a structure ID")
        path = (self.base / folder / f"c{int(neuron_id)}.json").resolve()
        if self.base not in path.parents:
            raise NameError_("cell render path resolves outside its directory")
        return path

    def get(self, source: str, neuron_id: int) -> dict | None:
        try:
            path = self._path(source, neuron_id)
        except NameError_:
            return None  # not a structure ID, so nothing is attached to it
        if not path.is_file():
            return None
        try:
            with path.open("r", encoding="utf-8") as fh:
                doc = json.load(fh)
        except (OSError, json.JSONDecodeError):
            return None
        return doc if isinstance(doc, dict) else None

    def set(self, source: str, neuron_id: int, render: dict) -> None:
        body = _dumps(render)
        if len(body) > MAX_RENDER_BYTES:
            raise QuotaError("attached render exceeds the size of any real "
                             "render option set")
        path = self._path(source, neuron_id)
        if not path.is_file() and len(list(self.base.rglob("c*.json"))) >= MAX_ATTACHED_RENDERS:
            raise QuotaError(f"At most {MAX_ATTACHED_RENDERS} cells can have a render attached")
        path.parent.mkdir(parents=True, exist_ok=True)
        _write_atomic(path, body)

    def delete(self, source: str, neuron_id: int) -> bool:
        try:
            path = self._path(source, neuron_id)
        except NameError_:
            return False
        if not path.is_file():
            return False
        path.unlink()
        return True


#: A library document (a material or a gradient) is a handful of numbers.
MAX_LIBRARY_BYTES = 16 * 1024
MAX_LIBRARY_DOCS = 500


class LibraryStore:
    """Named JSON documents shared by every user, one flat confined directory.

    Backs the material and gradient libraries: anything one person saves is
    visible to everyone, which is what a shared lab tool wants for "the felt
    look" or "the strata gradient we use in figures".  Names follow the save
    rules, so nothing can escape ``base``; documents carry who saved them and
    when, filled in by the route.
    """

    def __init__(self, base: str | os.PathLike[str]):
        self.base = Path(base).resolve()

    def ensure_base(self) -> None:
        self.base.mkdir(parents=True, exist_ok=True)

    def _path(self, name: str) -> Path:
        stem = _validate(name.removesuffix(".json"), "Library entry")
        path = (self.base / f"{stem}.json").resolve()
        if path.parent != self.base:
            raise NameError_("library entry resolves outside its directory")
        return path

    def list(self) -> list[dict]:
        if not self.base.is_dir():
            return []
        docs = []
        for path in sorted(self.base.glob("*.json"), key=lambda p: p.name.lower()):
            try:
                with path.open("r", encoding="utf-8") as fh:
                    doc = json.load(fh)
            except (OSError, json.JSONDecodeError):
                continue
            if isinstance(doc, dict):
                docs.append(doc)
        return docs

    def get(self, name: str) -> dict | None:
        path = self._path(name)
        if not path.is_file():
            return None
        try:
            with path.open("r", encoding="utf-8") as fh:
                doc = json.load(fh)
        except (OSError, json.JSONDecodeError):
            return None
        return doc if isinstance(doc, dict) else None

    def set(self, name: str, doc: dict) -> dict:
        path = self._path(name)
        doc = {**doc, "name": path.stem}
        body = _dumps(doc)
        if len(body) > MAX_LIBRARY_BYTES:
            raise QuotaError("library entry is larger than any real material or gradient")
        self.base.mkdir(parents=True, exist_ok=True)
        if not path.exists() and len(list(self.base.glob("*.json"))) >= MAX_LIBRARY_DOCS:
            raise QuotaError(f"the library holds at most {MAX_LIBRARY_DOCS} entries")
        _write_atomic(path, body)
        return doc

    def delete(self, name: str) -> bool:
        path = self._path(name)
        if not path.is_file():
            return False
        path.unlink()
        return True
