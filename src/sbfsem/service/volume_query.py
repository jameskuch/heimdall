"""Settings → Volume Query on the server: each volume's table, built from Viking's whole-volume
groupings (:mod:`sbfsem.analysis.volume_query`) and kept while Viking says nothing changed.

A table is keyed by its volume's :meth:`~sbfsem.io.odata.ODataClient.survey_fingerprint` (how
many annotations, LocationLinks and StructureLinks, and the newest annotation and structure):
each query asks for it again (five small questions, about a second).  When it differs, the table
is brought up to date: the structures whose freshness (Viking's StructureFreshnessBatch, depth
1: the newest of the structure's row, its annotations and its child structures, and how many)
moved are asked again, and the small whole-volume groupings (links, marks, children, partners)
asked whole; past :data:`UPDATE_MAX` changed structures, or older than :data:`MAX_AGE_S`, it is
built again whole.  Only one build per volume runs at a time; a second query waits for it.

The groupings are asked one after another, each split into ID ranges asked side by side: asked
all at once Viking slowed every one of them (RC1's numeric summary 77 s against 5.7 s alone,
2026-12-17).
"""

from __future__ import annotations

import logging
import threading
import time
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

import pandas as pd

from .. import progress
from ..analysis import volume_query as vq
from ..analysis.completeness import MIN_SOMA_UM
from ..core.external import ExternalVolume
from ..core.volumes import Volumes
from ..io.odata import ODataClient, ODataError

log = logging.getLogger(__name__)

#: The longest a table is kept without being built again, whatever the fingerprint says
#: (days since an edit move on, and Viking's freshness is read when it is built).
MAX_AGE_S = 6 * 3600.0
#: The most changed structures a table is brought up to date for; more, and it is built again.
UPDATE_MAX = 2000


def _pid(row: Mapping[str, Any]) -> int | None:
    try:
        return int(row["ParentID"])
    except (KeyError, TypeError, ValueError):
        return None


#: The groupings kept per structure, cut to the top-level structures (a synapse's own rows are
#: not a row of the table): RC1's 138,000 rows of each become 18,000.
_PER_STRUCTURE = ("shapes", "locations", "links", "end_marks", "annotators", "wide")


def _top_only(got: dict[str, Any], top: set[int]) -> None:
    for key in _PER_STRUCTURE:
        if key in got:
            got[key] = [r for r in got[key] if _pid(r) in top]


@dataclass
class _Kept:
    table: pd.DataFrame
    survey: vq.Survey
    fingerprint: Mapping[str, Any]
    built_at: float
    seconds: float
    has_boundaries: bool


class VolumeTables:
    """Each volume's Volume Query table, built when first asked and kept while it holds.

    ``client(source)`` gives the volume's :class:`ODataClient`; ``boundaries(source)`` its
    fitted IPL boundaries (raising when it has none)."""

    def __init__(self, client: Callable[[Any], ODataClient], boundaries: Callable[[Any], Any]):
        self._client = client
        self._boundaries = boundaries
        self._kept: dict[str, _Kept] = {}
        self._locks: dict[str, threading.Lock] = {}
        self._guard = threading.Lock()

    def _lock(self, source: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(source, threading.Lock())

    @staticmethod
    def volume(source):
        volume = Volumes.from_str(source)
        if isinstance(volume, ExternalVolume):
            raise ValueError(f"{volume.display_name} is a {volume.kind} volume: Volume Query reads Viking's "
                             "annotations, which it has none of")
        return volume

    def table(self, source, *, rebuild: bool = False) -> tuple[pd.DataFrame, dict[str, Any]]:
        """``(table, about)`` for a volume: kept, or built now (reported to :mod:`sbfsem.progress`)."""
        volume = self.volume(source)
        client = self._client(volume)
        with self._lock(volume.source):
            progress.report(f"{volume.info.display_name}: asking Viking what changed")
            fingerprint = client.survey_fingerprint()
            kept = self._kept.get(volume.source)
            young = kept is not None and not rebuild and time.time() - kept.built_at < MAX_AGE_S
            if kept is not None and young and dict(kept.fingerprint) == dict(fingerprint):
                return kept.table, self._about(volume, kept, how="kept")
            start = time.time()
            survey = self.update(volume, client, kept.survey, fingerprint) if kept is not None and young else None
            how = "updated"
            if survey is None:
                survey = self.survey(volume, client, fingerprint)
                how = "built"
            progress.report(f"{volume.info.display_name}: building the table")
            table = vq.survey_table(survey)
            kept = _Kept(table=table, survey=survey, fingerprint=fingerprint, built_at=time.time(),
                         seconds=time.time() - start, has_boundaries=survey.boundaries is not None)
            self._kept[volume.source] = kept
            log.info("Volume Query: %s %s, %d rows in %.1f s", volume.source, how, len(table), kept.seconds)
            return table, self._about(volume, kept, how=how)

    def survey(self, volume, client: ODataClient, fingerprint: Mapping[str, Any]) -> vq.Survey:
        """Every grouping the table needs, asked one after another."""
        name = volume.info.display_name
        scale = client.get_scale()
        min_radius_px = (MIN_SOMA_UM / 2.0) * 1000.0 / float(scale[0])
        steps: list[tuple[str, str, Callable[[], Any]]] = [
            ("structures", "structures", client.survey_structures),
            ("shapes", "annotation shapes", client.survey_shapes),
            ("locations", "sections, boxes and radii", client.survey_locations),
            ("links", "links", client.survey_links),
            ("end_marks", "Terminal and Off Edge marks", client.survey_end_marks),
            ("annotators", "annotators", client.survey_annotators),
            ("wide", "somata", lambda: client.survey_wide_annotations(min_radius_px)),
            ("children", "synapses", client.survey_children),
            ("partners", "partners", client.survey_partners),
            ("extent", "the volume's extent", client.annotation_extent),
            ("type_names", "structure types", client.structure_type_names),
        ]
        got: dict[str, Any] = {}
        total = len(steps) + 2
        for k, (key, words, ask) in enumerate(steps):
            progress.report(f"{name}: {words}", k, total)
            progress.check_stop()
            got[key] = ask()
        progress.report(f"{name}: last edits", len(steps), total)
        ids = [int(r["ID"]) for r in got["structures"] if r.get("ID") is not None]
        try:
            freshness = client.structure_freshness(ids, depth=1)
        except ODataError as exc:   # an older Viking without the action: the structures' own rows
            log.info("Volume Query: %s has no freshness batch (%s)", volume.source, exc)
            freshness = {}
        _top_only(got, set(ids))
        progress.report(f"{name}: IPL boundaries", len(steps) + 1, total)
        boundaries = None
        if volume.info.has_boundary:
            try:
                boundaries = self._boundaries(volume)
            except (ValueError, OSError, ODataError) as exc:
                log.info("Volume Query: %s boundaries not read (%s)", volume.source, exc)
        return vq.Survey(source=volume.source, volume_name=name, scale_nm=(float(scale[0]), float(scale[1]),
                                                                         float(scale[2])), freshness=freshness,
                         boundaries=boundaries, fingerprint=fingerprint, **got)

    def update(self, volume, client: ODataClient, old: vq.Survey,
               fingerprint: Mapping[str, Any]) -> vq.Survey | None:
        """``old`` brought up to date, or None when too much changed (build it whole)."""
        name = volume.info.display_name
        progress.report(f"{name}: what changed")
        structures = client.survey_structures()
        ids = [int(r["ID"]) for r in structures if r.get("ID") is not None]
        try:
            freshness = client.structure_freshness(ids, depth=1)
        except ODataError:
            return None
        before = old.freshness
        changed = {i for i in ids if freshness.get(i) != before.get(i)}
        gone = set(before) - set(ids)
        if len(changed) > UPDATE_MAX or not before:
            return None
        scale = old.scale_nm
        min_radius_px = (MIN_SOMA_UM / 2.0) * 1000.0 / float(scale[0])
        ask = sorted(changed)
        steps: list[tuple[str, str, Callable[[], Any]]] = [
            ("shapes", "annotation shapes", lambda: client.survey_shapes(ask)),
            ("locations", "sections, boxes and radii", lambda: client.survey_locations(ask)),
            ("annotators", "annotators", lambda: client.survey_annotators(ask)),
            ("wide", "somata", lambda: client.survey_wide_annotations(min_radius_px, ask)),
        ]
        whole: list[tuple[str, str, Callable[[], Any]]] = [
            ("links", "links", client.survey_links),
            ("end_marks", "Terminal and Off Edge marks", client.survey_end_marks),
            ("children", "synapses", client.survey_children),
            ("partners", "partners", client.survey_partners),
        ]
        got: dict[str, Any] = {"structures": structures}
        drop = changed | gone
        total = len(steps) + len(whole)
        for k, (key, words, fetch) in enumerate(steps):
            progress.report(f"{name}: {words} ({len(changed)} changed)", k, total)
            progress.check_stop()
            got[key] = [r for r in getattr(old, key) if _pid(r) not in drop] + (fetch() if ask else [])
        for k, (key, words, fetch) in enumerate(whole, start=len(steps)):
            progress.report(f"{name}: {words}", k, total)
            progress.check_stop()
            got[key] = fetch()
        _top_only(got, set(ids))
        return vq.Survey(source=old.source, volume_name=old.volume_name, scale_nm=old.scale_nm, freshness=freshness,
                         extent=old.extent, type_names=old.type_names, boundaries=old.boundaries,
                         fingerprint=fingerprint, **got)

    @staticmethod
    def _about(volume, kept: _Kept, *, how: str) -> dict[str, Any]:
        return {"source": volume.source, "volume": volume.info.display_name, "rows": int(len(kept.table)),
                "built": datetime.fromtimestamp(kept.built_at, UTC).isoformat(timespec="seconds"),
                "build_seconds": round(kept.seconds, 1), "how": how, "reused": how == "kept",
                "has_boundaries": kept.has_boundaries, "fingerprint": dict(kept.fingerprint)}

    def query(self, sources: Iterable[Any], query: Mapping[str, Any], *, rebuild: bool = False
              ) -> tuple[vq.QueryResult, list[dict[str, Any]]]:
        """Run ``query`` over the tables of ``sources``, building any not kept."""
        tables, abouts = [], []
        for source in sources:
            table, about = self.table(source, rebuild=rebuild)
            tables.append(table)
            abouts.append(about)
        return vq.run_query(tables, query), abouts


#: The most rows a poll's answer carries for the panel to draw (the files carry every row found).
SHOWN_ROWS = 5000


@dataclass
class VolumeQueryAnswer:
    """A finished query: what the poll says (:meth:`meta`) and its files (:meth:`file`)."""

    result: vq.QueryResult
    abouts: list[dict[str, Any]]
    query: Mapping[str, Any]
    columns: list[str] | None = None

    def meta(self) -> dict[str, Any]:
        keys = [c.key for c in vq.COLUMNS if c.key in self.result.rows.columns or not len(self.result.rows)]
        shown = self.result.rows.head(SHOWN_ROWS)
        return {
            "matched": self.result.matched, "total": self.result.total, "shown": int(len(shown)),
            "keys": keys, "rows": vq.rows_json(shown, keys),
            "summary": self.result.summary.astype(object).where(self.result.summary.notna(), None)
            .to_dict(orient="records"),
            "per_volume": self.result.per_volume, "volumes": self.abouts, "score_text": vq.SCORE_TEXT,
        }

    def file(self, name: str) -> tuple[bytes, str, str]:
        """``(bytes, media type, file name)`` of ``cells.csv``, ``labels.csv`` or ``xlsx``."""
        stem = "volume-query-" + "-".join(a["source"] for a in self.abouts)
        made = [("Volumes", ", ".join(a["volume"] for a in self.abouts)),
                ("Query", repr(dict(self.query))),
                *[(f"{a['volume']} table", f"built {a['built']} UTC from Viking") for a in self.abouts]]
        if name == "cells.csv":
            return vq.to_csv(self.result.rows, self.columns).encode("utf-8"), "text/csv", f"{stem}-cells.csv"
        if name == "labels.csv":
            return self.result.summary.to_csv(index=False).encode("utf-8"), "text/csv", f"{stem}-labels.csv"
        if name == "xlsx":
            return (vq.to_xlsx(self.result, columns=self.columns, made=made),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", f"{stem}.xlsx")
        raise ValueError(f"No file {name!r}: cells.csv, labels.csv or xlsx")
