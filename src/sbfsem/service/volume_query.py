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

**Measure exactly** (2.184.0): :meth:`VolumeTables.measure` loads the cells a query found, at
most :data:`~sbfsem.analysis.volume_query.MEASURE_MAX` a run, two at a time, and keeps each
cell's :func:`~sbfsem.analysis.volume_query.measure_cell` under what it was measured from: its
freshness (the row's last edit and annotation count) and the volume's registration and correction
settings.  A measurement whose cell has changed since is not shown, and is measured again.
"""

from __future__ import annotations

import json
import logging
import threading
import time
from collections import OrderedDict
from collections.abc import Callable, Iterable, Mapping
from concurrent.futures import ThreadPoolExecutor, as_completed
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
#: The most cells' measurements kept (the oldest let go first): a few hundred bytes each.
MEASURED_KEPT = 50_000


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

    def __init__(self, client: Callable[[Any], ODataClient], boundaries: Callable[[Any], Any], *,
                 measure_one: Callable[[Any, int], Mapping[str, Any]] | None = None,
                 settings: Callable[[Any], Any] = lambda volume: None,
                 place_somata: Callable[[Any, pd.DataFrame, tuple[float, float, float]],
                                        tuple[pd.DataFrame, str]] | None = None,
                 field_of: Callable[[Any, int], Any] | None = None):
        self._client = client
        self._boundaries = boundaries
        self._kept: dict[str, _Kept] = {}
        self._locks: dict[str, threading.Lock] = {}
        self._guard = threading.Lock()
        #: ``measure_one(volume, id)``: one cell's measured columns; ``settings(volume)``: what
        #: else a measurement depends on (the registration and correction it was loaded with).
        self._measure_one = measure_one
        self._settings = settings
        #: ``(source, id) -> (stamp, values)``, oldest first.
        self._measured: OrderedDict[tuple[str, int], tuple[Any, dict[str, Any]]] = OrderedDict()
        #: Seconds each measured cell took (one worker's own time), the last 200.
        self._timings: list[float] = []
        #: Near cell: ``place_somata(volume, somata, scale_nm)`` gives ``(ID, X_um, Y_um, Z_um)`` and the
        #: frame in words; ``field_of(volume, id)`` the reference cell's field corners (µm, X/Y) or None.
        self._place_somata = place_somata or _stored_somata
        self._field_of = field_of
        #: ``source -> (built_at, settings, somata, frame)``; ``(source, id) -> (stamp, field)``.
        self._somata: dict[str, tuple[float, str, pd.DataFrame, str]] = {}
        self._fields: OrderedDict[tuple[str, int], tuple[Any, Any]] = OrderedDict()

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
        """Run ``query`` over the tables of ``sources``, building any not kept, each row with what
        Measure exactly measured of it while it still holds."""
        near = query.get("near") or None
        if near:
            # The reference cell's volume is the one searched: an ID is numbered per volume.
            sources = [near["source"]]
        tables, abouts = [], []
        for source in sources:
            table, about = self.table(source, rebuild=rebuild)
            table = vq.with_measures(table, self._valid(about["source"], table))
            if near:
                ref = self.near_ref(about["source"], int(near["id"]), table, near)
                table = vq.with_near(table, ref, in_3d=near.get("in") == "3d")
                about = {**about, "near": {"id": ref.id, "frame": ref.frame,
                                           "has_soma": bool((ref.somata["ID"] == ref.id).any()),
                                           "has_field": ref.field_xy is not None,
                                           "no_soma": int((~table["ID"].isin(ref.somata["ID"]) & (table["TypeID"] == 1)
                                                           & (table["ID"] != ref.id)).sum())}}
            tables.append(table)
            abouts.append(about)
        if near:   # the volume as the tables name it ("inferior" is Inferior's key)
            query = {**query, "near": {**near, "source": abouts[0]["source"]}}
        return vq.run_query(tables, query), abouts

    # -- Near cell ---------------------------------------------------------------------------

    def somata(self, source: str) -> tuple[pd.DataFrame, str]:
        """``(ID, X_um, Y_um, Z_um)`` of every soma of a kept table, placed as the 3D render
        draws the volume, and the frame in words; kept with the table and its settings."""
        kept = self._kept[source]
        volume = self.volume(source)
        settings = repr(self._settings(volume))
        held = self._somata.get(source)
        if held and held[0] == kept.built_at and held[1] == settings:
            return held[2], held[3]
        progress.report(f"{volume.info.display_name}: placing the somata")
        sx, sy, sz = kept.survey.scale_nm
        placed, frame = self._place_somata(volume, vq.somata_of(kept.survey), (float(sx), float(sy), float(sz)))
        self._somata[source] = (kept.built_at, settings, placed, frame)
        return placed, frame

    def near_ref(self, source: str, ref_id: int, table: pd.DataFrame, near: Mapping[str, Any]) -> vq.NearRef:
        """What a Near cell query places its volume's cells against: the somata, the reference
        cell's field when the query asks for it, and the volume's links between cells."""
        rows = table[table["ID"].astype(int) == ref_id]
        volume = self.volume(source)
        if rows.empty:
            raise vq.QueryError(f"c{ref_id} is not a structure of {volume.info.display_name}")
        somata, frame = self.somata(source)
        has_soma = bool((somata["ID"] == ref_id).any())
        if near.get("soma", True) and near.get("within_um") is not None and not has_soma:
            raise vq.QueryError(f"c{ref_id} of {volume.info.display_name} has no soma (no annotation "
                                f"{MIN_SOMA_UM:g} µm across): search inside its field instead")
        field = None
        if near.get("field") and self._field_of is not None:
            stamp = (str(rows["LastEdit"].iat[0]), int(rows["Annotations"].iat[0]), repr(self._settings(volume)))
            with self._guard:
                held = self._fields.get((source, ref_id))
            if held and held[0] == stamp:
                field = held[1]
            else:
                progress.report(f"loading c{ref_id} for its field")
                field = self._field_of(volume, ref_id)
                with self._guard:
                    self._fields[(source, ref_id)] = (stamp, field)
                    while len(self._fields) > 200:
                        self._fields.popitem(last=False)
            if field is None:
                raise vq.QueryError(f"c{ref_id} of {volume.info.display_name} has fewer than three annotations: "
                                    "it has no field to search inside")
        return vq.NearRef(source=source, id=ref_id, somata=somata, field_xy=field,
                          partners=self._kept[source].survey.partners, frame=frame)

    # -- Measure exactly --------------------------------------------------------------------

    def _stamp(self, source: str, row: Mapping[str, Any]) -> Any:
        """What a cell's measurement is good for: its last edit and annotation count, and the
        volume's registration and correction settings."""
        return (str(row.get("LastEdit")), int(row.get("Annotations") or 0), repr(self._settings(Volumes.from_str(source))))

    def _valid(self, source: str, table: pd.DataFrame) -> dict[int, dict[str, Any]]:
        with self._guard:
            held = {i: v for (s, i), v in self._measured.items() if s == source}
        if not held:
            return {}
        settings = repr(self._settings(Volumes.from_str(source)))
        out = {}
        for row in table[table["ID"].isin(list(held))][["ID", "LastEdit", "Annotations"]].to_dict(orient="records"):
            stamp, values = held[int(row["ID"])]
            if stamp == (str(row.get("LastEdit")), int(row.get("Annotations") or 0), settings):
                out[int(row["ID"])] = values
        return out

    def seconds_per_cell(self) -> tuple[float, float]:
        """Low and high seconds one cell takes, from the runs timed here, else the library's."""
        with self._guard:
            times = list(self._timings)
        if len(times) < 10:
            return vq.MEASURE_SECONDS
        mean = sum(times) / len(times)
        return (round(0.75 * mean, 2), round(1.5 * mean, 2))

    def to_measure(self, rows: pd.DataFrame) -> pd.DataFrame:
        """The rows Measure exactly would measure, in their order: cells not measured yet."""
        if rows.empty or "Measured" not in rows:
            return rows.iloc[0:0]
        return rows[(rows["TypeID"] == 1) & ~rows["Measured"].astype(bool)]

    def measure(self, sources: Iterable[Any], query: Mapping[str, Any], *, rebuild: bool = False
                ) -> tuple[vq.QueryResult, list[dict[str, Any]], dict[str, Any]]:
        """Measure exactly: the cells ``query`` finds that are not measured yet, the first
        :data:`~sbfsem.analysis.volume_query.MEASURE_MAX` in the query's order, two at a time;
        then the query again with them.  Reports ``measuring cells`` to :mod:`sbfsem.progress` and
        stops between cells when asked.  Returns the result, the tables' abouts and what the run
        did: ``asked``, ``measured``, ``failed`` (Volume, ID, Why), ``left`` (found but over the
        cap) and ``seconds``."""
        if self._measure_one is None:
            raise ValueError("Measure exactly is not available here")
        sources = list(sources)
        result, _ = self.query(sources, query, rebuild=rebuild)
        todo = self.to_measure(result.rows)
        left = max(0, len(todo) - vq.MEASURE_MAX)
        todo = todo.head(vq.MEASURE_MAX)
        jobs = [(str(r["Source"]), int(r["ID"]), str(r["Volume"]), self._stamp(str(r["Source"]), r))
                for r in todo.to_dict(orient="records")]
        failed: list[dict[str, Any]] = []
        measured = 0
        start = time.time()

        def one(job):
            source, structure_id = job[0], job[1]
            t0 = time.time()
            values = dict(self._measure_one(Volumes.from_str(source), structure_id))
            return values, time.time() - t0

        progress.report("measuring cells", 0, len(jobs))
        with ThreadPoolExecutor(max_workers=vq.MEASURE_WORKERS) as pool:
            futures = {pool.submit(one, job): job for job in jobs}
            for done, future in enumerate(as_completed(futures), start=1):
                source, structure_id, volume_name, stamp = futures[future]
                try:
                    values, seconds = future.result()
                except (ODataError, ValueError, KeyError, OSError) as exc:
                    failed.append({"Volume": volume_name, "Source": source, "ID": structure_id,
                                   "Why": str(exc) or type(exc).__name__})
                else:
                    measured += 1
                    with self._guard:
                        self._measured[(source, structure_id)] = (stamp, values)
                        self._measured.move_to_end((source, structure_id))
                        while len(self._measured) > MEASURED_KEPT:
                            self._measured.popitem(last=False)
                        self._timings = (self._timings + [seconds])[-200:]
                progress.report("measuring cells", done, len(jobs))
                if progress.stop_requested():
                    for f in futures:
                        f.cancel()
                    progress.check_stop()
        seconds = time.time() - start
        log.info("Volume Query: measured %d of %d cells in %.1f s, %d failed", measured, len(jobs), seconds,
                 len(failed))
        result, abouts = self.query(sources, query)
        run = {"asked": len(jobs), "measured": measured, "failed": failed, "left": int(left),
               "seconds": round(seconds, 1)}
        return result, abouts, run


def _stored_somata(volume, somata: pd.DataFrame, scale_nm) -> tuple[pd.DataFrame, str]:
    """The somata at Viking's stored positions (``VolumeX``/``VolumeY``): a volume read without its
    section transforms."""
    sx, sy, sz = (float(v) / 1000.0 for v in scale_nm)
    out = pd.DataFrame({"ID": somata["ID"].astype(int), "X_um": somata["VolumeX"] * sx,
                        "Y_um": somata["VolumeY"] * sy, "Z_um": somata["Z"] * sz})
    return out, "at Viking's stored positions"


#: The most rows a poll's answer carries for the panel to draw (the files carry every row found).
SHOWN_ROWS = 5000


@dataclass
class VolumeQueryAnswer:
    """A finished query: what the poll says (:meth:`meta`) and its files (:meth:`file`)."""

    result: vq.QueryResult
    abouts: list[dict[str, Any]]
    query: Mapping[str, Any]
    columns: list[str] | None = None
    #: The cells Measure exactly would measure now (found, not measured, cells only), and the
    #: seconds one cell takes, low and high.
    to_measure: int = 0
    seconds_per_cell: tuple[float, float] = vq.MEASURE_SECONDS
    #: What a run of Measure exactly did (:meth:`VolumeTables.measure`), when this answer is one.
    measure_run: dict[str, Any] | None = None

    def meta(self) -> dict[str, Any]:
        keys = [c.key for c in vq.COLUMNS if c.key in self.result.rows.columns or not len(self.result.rows)]
        shown = self.result.rows.head(SHOWN_ROWS)
        return {
            "matched": self.result.matched, "total": self.result.total, "shown": int(len(shown)),
            "keys": keys, "rows": vq.rows_json(shown, keys),
            "summary": self.result.summary.astype(object).where(self.result.summary.notna(), None)
            .to_dict(orient="records"),
            "per_volume": self.result.per_volume, "volumes": self.abouts, "score_text": vq.SCORE_TEXT,
            "exact_score_text": vq.EXACT_SCORE_TEXT,
            "measure": {"to_measure": int(self.to_measure), "cap": vq.MEASURE_MAX, "workers": vq.MEASURE_WORKERS,
                        "measured": int(self.result.rows["Measured"].sum()) if "Measured" in self.result.rows else 0,
                        "estimate_s": [round(x) for x in vq.measure_estimate(
                            min(self.to_measure, vq.MEASURE_MAX), self.seconds_per_cell)]},
            "measure_run": self.measure_run,
        }

    def file(self, name: str) -> tuple[bytes, str, str]:
        """``(bytes, media type, file name)`` of ``cells.csv``, ``labels.csv``, ``xlsx``, ``json`` or
        ``ids.txt``."""
        stem = "advanced-find-" + "-".join(a["source"] for a in self.abouts)
        near = [a for a in self.abouts if a.get("near")]
        if near:
            stem += f"-near-c{near[0]['near']['id']}"
        made = [("Volumes", ", ".join(a["volume"] for a in self.abouts)),
                ("Query", repr(dict(self.query))),
                *[(f"{a['volume']} table", f"built {a['built']} UTC from Viking") for a in self.abouts],
                *[("Near cell", f"c{a['near']['id']} of {a['volume']}; somata placed {a['near']['frame']}; "
                   f"{a['near']['no_soma']} cells of the volume have no soma and are not placed")
                  for a in near]]
        if name == "cells.csv":
            return vq.to_csv(self.result.rows, self.columns).encode("utf-8"), "text/csv", f"{stem}-cells.csv"
        if name == "labels.csv":
            return self.result.summary.to_csv(index=False).encode("utf-8"), "text/csv", f"{stem}-labels.csv"
        if name == "xlsx":
            return (vq.to_xlsx(self.result, columns=self.columns, made=made),
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", f"{stem}.xlsx")
        if name == "json":
            keys = self.columns or [c.key for c in vq.COLUMNS if c.key in self.result.rows.columns]
            rows = vq.rows_json(self.result.rows, keys)
            ordered = list(vq._ordered(self.result.rows, keys).columns)
            body = {"query": dict(self.query), "found": self.result.matched, "of": self.result.total,
                    "volumes": self.abouts, "columns": ordered,
                    "cells": [dict(zip(ordered, r, strict=True)) for r in rows],
                    "by_label": self.result.summary.astype(object).where(self.result.summary.notna(), None)
                    .to_dict(orient="records")}
            return (json.dumps(body, indent=1, default=str).encode("utf-8"), "application/json", f"{stem}.json")
        if name == "ids.txt":
            lines = []
            for volume, group in self.result.rows.groupby("Volume", sort=False):
                lines.append(f"# {volume}")   # an ID always travels with its volume
                lines.extend(str(int(i)) for i in group["ID"])
            return ("\n".join(lines) + "\n").encode("utf-8"), "text/plain", f"{stem}-ids.txt"
        raise ValueError(f"No file {name!r}: cells.csv, labels.csv, xlsx, json or ids.txt")
