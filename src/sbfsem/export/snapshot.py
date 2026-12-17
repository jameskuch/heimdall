"""A frozen data snapshot behind a figure (the analysis plan's D6).

One zip holds, for each cell, the annotations as they were read from Viking
and drawn (IDs, Viking's own coordinates and the µm the figure used), the links
between them, the cell's synapses and each synapse's partner, with the newest
annotation's time, the build that read them and the settings the page drew them
with.  ``manifest.json`` and ``manifest.csv`` name every file with its size and
SHA-256, so a deposit (Zenodo, a lab server) can be checked against them.
"""
from __future__ import annotations

import csv
import hashlib
import io
import json
import zipfile
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from datetime import datetime
from typing import Any

import numpy as np
import pandas as pd

__all__ = ["FORMAT", "SnapshotCell", "snapshot_zip"]

#: What ``manifest.json`` says the archive is; raised when its layout changes.
FORMAT = "sbfsem-snapshot/1"

FILES = {
    "annotations.csv": "Every annotation of the cell and of its synapses, a row each: Viking's ID; "
                       "ParentID (the cell, or the synapse it belongs to); TypeCode; VolumeX and "
                       "VolumeY, the volume position Viking stores (pixels); X and Y, its place in "
                       "its own section's image (pixels; 0 for a shape that is not a circle or an "
                       "outline); Z, the section; Radius (pixels); Xum, Yum, Zum and Rum, where the "
                       "figure placed it (µm, after the registration and correction the manifest "
                       "names); CorrDXnm and CorrDYnm, the correction's move (nm); Created and "
                       "LastModified (UTC); and the tags.  Who drew each annotation is left out: "
                       "account names are people's, and the archive is made to be public.",
    "annotation_links.csv": "The links between annotations (ID: whose link; A, B: Location IDs).",
    "synapses.csv": "The cell's child structures (synapses, gap junctions, ...): ID, TypeID, tags, "
                    "the type as read here (LocalName), and how it was reached (LabelDetails: "
                    "labelled, inferred from pre, inferred from post or unlabelled).",
    "partners.csv": "Each synapse and the cell it is linked to (NeuronID), from Viking's "
                    "StructureLinks when the snapshot was made; a synapse linked to nothing has a "
                    "row with no NeuronID.",
}


@dataclass
class SnapshotCell:
    volume: str
    id: int
    label: str
    nodes: pd.DataFrame
    edges: pd.DataFrame
    synapses: pd.DataFrame
    partners: pd.DataFrame | None
    #: The newest of the cell's annotations and its structure row (UTC), and how many annotations.
    newest_utc: str | None
    annotations: int
    #: The setting the cell was drawn with: correction and registration.
    drawn_with: Mapping[str, Any] = field(default_factory=dict)
    #: What the page drew it with (render options, colors), as the page sent it.
    settings: Mapping[str, Any] | None = None

    @property
    def folder(self) -> str:
        return f"{self.volume}-c{self.id}"


#: Columns never written: Viking account names (who last wrote an annotation) are
#: people's, and a snapshot is made to be deposited in public.
PRIVATE_COLUMNS = frozenset({"Username", "UserName", "CreatedBy", "LastModifiedBy"})


def _scalar_columns(frame: pd.DataFrame) -> pd.DataFrame:
    """The columns a CSV can hold: arrays, lists and dicts left out, and account names."""
    keep = []
    for column in frame.columns:
        if column in PRIVATE_COLUMNS:
            continue
        values = frame[column].dropna()
        if values.empty or not values.map(lambda v: isinstance(v, (list, tuple, dict, set, np.ndarray))).any():
            keep.append(column)
    return frame[keep]


def _csv(frame: pd.DataFrame | None) -> bytes:
    if frame is None:
        frame = pd.DataFrame()
    return _scalar_columns(frame).to_csv(index=False, lineterminator="\n").encode("utf-8")


def snapshot_zip(cells: Sequence[SnapshotCell], *, made_utc: datetime, build: Mapping[str, Any],
                 volumes: Mapping[str, Mapping[str, Any]], note: str = "") -> bytes:
    """The archive's bytes (module docstring).  ``volumes`` holds each volume's
    facts (scale, section thickness, where it sits in the retina)."""
    if not cells:
        raise ValueError("A snapshot needs at least one cell")
    stamp = made_utc.replace(microsecond=0)
    when = (stamp.year, stamp.month, stamp.day, stamp.hour, stamp.minute, stamp.second)
    entries: list[tuple[str, bytes]] = []
    listed: list[dict[str, Any]] = []
    for cell in cells:
        files = {
            "annotations.csv": _csv(cell.nodes), "annotation_links.csv": _csv(cell.edges),
            "synapses.csv": _csv(cell.synapses), "partners.csv": _csv(cell.partners),
        }
        described = []
        for name, data in files.items():
            path = f"{cell.folder}/{name}"
            entries.append((path, data))
            described.append({"path": path, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()})
        listed.append({
            "volume": cell.volume, "id": cell.id, "label": cell.label, "annotations": cell.annotations,
            "synapses": int(len(cell.synapses)), "newest_annotation_utc": cell.newest_utc,
            "drawn_with": dict(cell.drawn_with), "settings": cell.settings, "files": described,
        })
    manifest = {
        "format": FORMAT, "made_utc": stamp.isoformat().replace("+00:00", "Z"), "build": dict(build),
        "note": note, "volumes": {k: dict(v) for k, v in volumes.items()}, "cells": listed,
        "files": FILES,
    }
    rows = io.StringIO()
    writer = csv.writer(rows, lineterminator="\n")
    writer.writerow(["Path", "Bytes", "SHA256", "Volume", "CellID"])
    for c in listed:
        for f in c["files"]:
            writer.writerow([f["path"], f["bytes"], f["sha256"], c["volume"], c["id"]])
    readme = "\n".join([
        "A data snapshot behind a figure, made by SBFSEM-tools.",
        "",
        f"Made {manifest['made_utc']} by {build.get('name', 'sbfsem')} {build.get('version', '')}.",
        f"Cells: {', '.join(f'c{c.id} ({c.volume})' for c in cells)}.",
        "Structure and Location IDs are numbered per volume: each ID goes with its volume.",
        "",
        "manifest.json: every cell, when its newest annotation was made, how it was drawn, and each",
        "file with its size and SHA-256; manifest.csv lists the files again.",
        "",
        *[f"<volume>-c<id>/{name}: {text}" for name, text in FILES.items()],
        "",
        "To cite it, deposit this zip (Zenodo, a lab server) and cite its DOI beside the volume's paper.",
        *([f"Note: {note}"] if note else []),
        "",
    ])
    entries += [("manifest.json", json.dumps(manifest, indent=1, default=str).encode("utf-8")),
                ("manifest.csv", rows.getvalue().encode("utf-8")), ("README.txt", readme.encode("utf-8"))]
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path, data in entries:
            info = zipfile.ZipInfo(path, date_time=when)
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, data)
    return out.getvalue()
