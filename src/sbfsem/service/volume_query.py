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

**Near a cell** (Advanced Find, 2.190.0): every soma of the volume placed as the 3D render draws
it (``place_somata``), and the reference cell's field (``field_of``).  **Closest approach**
(2.191.0): the annotations of other cells around the reference cell's own, asked of Viking in the
tiles :func:`~sbfsem.analysis.volume_query.reach_boxes` covers them with, placed the same way as
the somata, and the nearest edge to edge (:func:`~sbfsem.analysis.volume_query.closest_approach`);
kept while the volume's fingerprint and settings hold.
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
from pathlib import Path
from typing import Any, Protocol

import numpy as np
import pandas as pd

from .. import progress
from ..analysis import calibration as cal
from ..analysis import segment_near as sn
from ..analysis import volume_query as vq
from ..analysis.soma import MIN_SOMA_UM
from ..core.external import ExternalVolume
from ..core.volumes import Volumes
from ..io.odata import ODataClient, ODataError, TooManyRows
from .cell_marks import MARK_WORDS

log = logging.getLogger(__name__)

#: The longest a table is kept without being built again, whatever the fingerprint says
#: (days since an edit move on, and Viking's freshness is read when it is built).
MAX_AGE_S = 6 * 3600.0
#: The most changed structures a table is brought up to date for; more, and it is built again.
UPDATE_MAX = 2000
#: The most cells' measurements kept (the oldest let go first): a few hundred bytes each.
MEASURED_KEPT = 50_000
#: The closest-approach answers kept (reference, distance and mode), the oldest let go first.
CLOSEST_KEPT = 20
#: The webKnossos segments' boxes kept (each a few numbers), the oldest let go first.
BOXES_KEPT = 20_000
#: A segmentation's Near a cell searches kept (each a table of every segment found, at most a few MB).
SEG_NEAR_KEPT = 20

#: The most annotations one closest approach search asks of Viking (each held as a row while it is
#: measured, a few hundred bytes).  Inferior c1178, a large ganglion cell, within 10 µm in 3-D asks
#: 398,825 (2026-12-17); across the retina, where every section counts, a cell that large asks more.
CLOSEST_MAX_ANNOTATIONS = 1_000_000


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


class SegmentationSource(Protocol):
    """What Advanced Find reads of a webKnossos volume (the service's, a stand-in in tests)."""

    def traced(self, volume) -> Mapping[int, Mapping[str, Any]]:
        """ID → :func:`~sbfsem.analysis.volume_query.outline_summary` of every cell traced here."""

    def boxes(self, volume, ids: list[int]) -> Mapping[int, tuple[float, ...] | None]:
        """ID → ``(x0, y0, z0, x1, y1, z1)`` in the finest voxels, None when not in the segmentation."""

    def frame(self, volume) -> tuple[tuple[float, float, float], Mapping[str, float] | None, str]:
        """The voxel size (nm), the segmentation's box in the same voxels, and what a cell is called."""

    def near(self, volume, ref_id: int, reach_um: float) -> tuple[pd.DataFrame, Mapping[str, Any]]:
        """Every segment within ``reach_um`` of ``ref_id`` in 3-D
        (:func:`~sbfsem.analysis.segment_near.segment_near`'s table and what was read)."""

    def near_blocks(self, volume, ref_id: int, reach_um: float) -> int | None:
        """How many blocks :meth:`near` would read, or None when it cannot be told."""

    # Mostly complete cells (2.212.0); a source without them has no cell survey.
    def kept_survey(self, volume) -> tuple[pd.DataFrame, Mapping[str, Any]] | None:
        """The volume's cell survey kept on the server, and what it was made from; None when none is."""

    def run_survey(self, volume) -> Mapping[str, Any]:
        """Make the volume's cell survey again and keep it; what it was made from."""

    def survey_weight_mb(self, volume) -> float:
        """The cell survey's expected peak memory, MB, for the build gate."""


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
                 field_of: Callable[[Any, int], Any] | None = None,
                 segmentation: SegmentationSource | None = None,
                 marks: Any = None):
        self._client = client
        #: The lab's Complete and Incomplete marks (:class:`~sbfsem.service.cell_marks.CellMarkStore`), or
        #: None: no Confidence.
        self.marks = marks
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
        #: A webKnossos volume's cells (traced here, and the boxes of named IDs); None: Viking's only.
        self._segmentation = segmentation
        #: ``(source, id) -> box or None`` (None: not in the segmentation), the oldest let go first.
        self._boxes: OrderedDict[tuple[str, int], tuple[float, ...] | None] = OrderedDict()
        #: A segmentation's Near a cell, by (source, reference, reach): the segmentation does not change.
        self._seg_near: OrderedDict[tuple[str, int, float], tuple[pd.DataFrame, dict[str, Any]]] = OrderedDict()
        self._field_of = field_of
        #: ``source -> (built_at, settings, somata, frame)``; ``(source, id) -> (stamp, field)``.
        self._somata: dict[str, tuple[float, str, pd.DataFrame, str]] = {}
        self._fields: OrderedDict[tuple[str, int], tuple[Any, Any]] = OrderedDict()
        #: Closest approach: ``(source, id, reach, in_3d) -> (stamp, found, about)``, the last few.
        self._closest: OrderedDict[tuple[str, int, float, bool], tuple[Any, pd.DataFrame, dict[str, Any]]] = OrderedDict()

    def _lock(self, source: str) -> threading.Lock:
        with self._guard:
            return self._locks.setdefault(source, threading.Lock())

    def volume(self, source):
        """The volume ``source`` names, refused when Advanced Find cannot search it: a volume from
        outside Viking other than a webKnossos segmentation this server reads."""
        volume = Volumes.from_str(source)
        if isinstance(volume, ExternalVolume) and (volume.kind != "webknossos" or self._segmentation is None):
            raise ValueError(f"{volume.display_name} is a {volume.kind} volume: Advanced Find reads Viking's "
                             "annotations and webKnossos segmentations, not this source")
        return volume

    @staticmethod
    def is_segmentation(volume) -> bool:
        """A volume whose cells are segments of a segmentation (webKnossos), not Viking's structures."""
        return isinstance(volume, ExternalVolume)

    def segmentation_table(self, source, ids: Iterable[int] = (), *, most: int | None = None,
                           bare: Iterable[int] = (), complete: bool = False) -> tuple[pd.DataFrame, dict[str, Any]]:
        """A webKnossos volume's table: the cells traced on this server and the IDs ``ids`` names
        (at most :data:`~sbfsem.analysis.volume_query.SEGMENT_IDS_MAX` not traced here), each one's
        box asked of webKnossos once and kept (:func:`~sbfsem.analysis.volume_query.segmentation_table`);
        and ``bare``, rows whose box is not asked (taken from the kept boxes when known).  Every row takes
        the volume's kept cell survey's values; with ``complete`` (Mostly complete cells) every segment of
        the survey is a row too."""
        volume = self.volume(source)
        seg = self._segmentation
        assert seg is not None   # volume() refuses a segmentation without one
        start = time.time()
        name = volume.display_name
        progress.report(f"{name}: the cells traced on this server")
        traced = dict(seg.traced(volume))
        wanted = sorted({int(i) for i in ids if int(i) > 0} - set(traced))
        most = vq.SEGMENT_IDS_MAX if most is None else most
        if len(wanted) > most:
            raise vq.QueryError(f"{name}: at most {most} IDs not traced on this server in one search "
                                f"(this one names {len(wanted)}): webKnossos is asked for each one's box")
        with self._guard:
            known = {i: self._boxes[(volume.source, i)] for i in wanted if (volume.source, i) in self._boxes}
        ask = [i for i in wanted if i not in known]
        if ask:
            progress.report(f"{name}: asking webKnossos where {len(ask)} segment(s) lie")
            got = dict(seg.boxes(volume, ask))
            with self._guard:
                for i in ask:
                    self._boxes[(volume.source, i)] = got.get(i)
                    self._boxes.move_to_end((volume.source, i))
                while len(self._boxes) > BOXES_KEPT:
                    self._boxes.popitem(last=False)
            known.update({i: got.get(i) for i in ask})
        with self._guard:
            known.update({int(i): self._boxes[(volume.source, int(i))] for i in bare
                          if (volume.source, int(i)) in self._boxes and int(i) not in traced})
        boxes = {i: b for i, b in known.items() if b is not None}
        missing = sorted(i for i, b in known.items() if b is None and i in wanted)
        scale_nm, extent, kind_label = seg.frame(volume)
        kept_survey = self.kept_survey(volume)
        survey_table, survey_about = kept_survey if kept_survey is not None else (None, None)
        table = vq.segmentation_table(source=volume.source, volume_name=name, scale_nm=scale_nm, extent=extent,
                                      traced=traced, boxes=boxes, kind_label=kind_label,
                                      bare=[int(i) for i in bare if int(i) not in traced],
                                      survey=survey_table, survey_rows=complete)
        seconds = time.time() - start
        log.info("Advanced Find: %s segmentation table, %d traced, %d named, %d not in it, %.1f s", volume.source,
                 len(traced), len(boxes), len(missing), seconds)
        about = {"source": volume.source, "volume": name, "rows": int(len(table)),
                 "built": datetime.fromtimestamp(time.time(), UTC).isoformat(timespec="seconds"),
                 "build_seconds": round(seconds, 1), "how": "segmentation", "reused": False, "has_boundaries": False,
                 "fingerprint": {}, "kind": volume.kind, "segmentation": {
                     "traced": len(traced), "named": len(boxes), "asked": len(ask), "missing": missing,
                     "text": vq.SEGMENTATION_LIST_TEXT, "survey": dict(survey_about) if survey_about else None}}
        return table, about

    # -- Mostly complete cells: a segmentation's cell survey ------------------------------------

    def kept_survey(self, volume) -> tuple[pd.DataFrame, Mapping[str, Any]] | None:
        """A webKnossos volume's cell survey as kept on the server, or None (none made yet, or a source
        that cannot make one)."""
        seg = self._segmentation
        kept = getattr(seg, "kept_survey", None)
        return kept(volume) if kept is not None and self.is_segmentation(volume) else None

    def survey_weight_mb(self, source) -> float:
        """The peak a cell survey of ``source`` is priced at for the build gate."""
        volume = self.volume(source)
        seg = self._segmentation
        price = getattr(seg, "survey_weight_mb", None)
        if not self.is_segmentation(volume) or price is None:
            raise ValueError(f"{volume.display_name} is not a segmentation: a cell survey reads a webKnossos volume")
        return float(price(volume))

    def run_survey(self, source) -> dict[str, Any]:
        """Make ``source``'s cell survey again and keep it on the server (a job's work: minutes)."""
        volume = self.volume(source)
        seg = self._segmentation
        run = getattr(seg, "run_survey", None)
        if not self.is_segmentation(volume) or run is None:
            raise ValueError(f"{volume.display_name} is not a segmentation: a cell survey reads a webKnossos volume")
        about = dict(run(volume))
        return {"source": volume.source, "volume": volume.display_name, **about}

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
            volume = self.volume(source)
            if self.is_segmentation(volume):
                if near:
                    table, about = self.segmentation_near(volume.source, near)
                    tables.append(table)
                    abouts.append(about)
                    continue
                table, about = self.segmentation_table(volume.source, query.get("ids") or (),
                                                       complete=bool(query.get("complete")))
                table = vq.with_measures(table, {})
                conflicts = vq.segmentation_conflicts(query)
                if conflicts:
                    about = {**about, "left_out": conflicts}
                tables.append(table)
                abouts.append(about)
                continue
            table, about = self.table(source, rebuild=rebuild)
            table = vq.with_measures(table, self._valid(about["source"], table))
            if near:
                ref = self.near_ref(about["source"], int(near["id"]), table, near)
                table = vq.with_near(table, ref, in_3d=near.get("in") == "3d")
                about = {**about, "near": {"id": ref.id, "frame": ref.frame,
                                           "has_soma": bool((ref.somata["ID"] == ref.id).any()),
                                           "has_field": ref.field_xy is not None,
                                           "no_soma": int((~table["ID"].isin(ref.somata["ID"]) & (table["TypeID"] == 1)
                                                           & (table["ID"] != ref.id)).sum()),
                                           **({"closest": ref.closest_about} if ref.closest_about else {})}}
            tables.append(table)
            abouts.append(about)
        if near:   # the volume as the tables name it ("inferior" is Inferior's key)
            query = {**query, "near": {**near, "source": abouts[0]["source"]}}
        tables, abouts = self.with_confidence(tables, abouts)
        return vq.run_query(tables, query), abouts

    # -- the marks and Confidence (2.213.0) ------------------------------------------------------

    def kind_of(self, source) -> str | None:
        """``viking`` or ``webknossos``: which kind of source's marks a volume's Confidence is learned
        with; None for a volume Advanced Find does not search (or no longer knows)."""
        try:
            volume = self.volume(source)
        except (ValueError, KeyError):
            return None
        return "webknossos" if self.is_segmentation(volume) else "viking"

    def kept_rows(self, source: str, ids: Iterable[int]) -> pd.DataFrame:
        """The rows of ``ids`` from what the server already holds of ``source`` (its kept table, or a
        webKnossos volume's kept cell survey), with no build and no question to Viking or webKnossos."""
        ids = [int(i) for i in ids]
        if not ids:
            return pd.DataFrame()
        kept = self._kept.get(source)
        if kept is not None:
            return kept.table[kept.table["ID"].isin(ids)]
        try:
            volume = self.volume(source)
        except (ValueError, KeyError):
            return pd.DataFrame()
        survey = self.kept_survey(volume) if self.is_segmentation(volume) else None
        if survey is None:
            return pd.DataFrame()
        frame = survey[0]
        frame = frame[frame["ID"].isin(ids)]
        return pd.DataFrame({"ID": frame["ID"].astype(int), "Likely_pct": pd.to_numeric(frame["Whole"], errors="coerce"),
                             "HasSoma": frame["HasSoma"].astype(bool), "Cut_pct": frame["Cut_pct"],
                             "CoreSpan_um": frame["CoreSpan_um"], "RankedBy": vq.RANKED_BY_SURVEY})

    def _marked(self, source: str, name: str, table: pd.DataFrame | None) -> pd.DataFrame:
        """``source``'s marked cells with the measures to fit on: from ``table`` (this search's) where it
        has them, else from what the server holds, else as last seen; ``Complete`` and ``Volume`` beside."""
        assert self.marks is not None
        marks = self.marks.marks(source)
        if not marks:
            return pd.DataFrame()
        ids = set(marks)
        rows: dict[int, dict[str, Any]] = {}
        fresh: dict[int, dict[str, Any]] = {}
        if table is not None and len(table):
            for r in table[table["ID"].isin(list(ids))].to_dict(orient="records"):
                rows[int(r["ID"])] = r
                fresh[int(r["ID"])] = r
        rest = ids - set(rows)
        if rest:
            for r in self.kept_rows(source, rest).to_dict(orient="records"):
                rows[int(r["ID"])] = r
                fresh[int(r["ID"])] = r
        if fresh:
            self.marks.keep_features(source, fresh)
        for i, held in self.marks.features(source).items():
            if i in ids and i not in rows:
                rows[i] = dict(held.get("values") or {})
        out = []
        for i, entry in marks.items():
            row = {k: rows.get(i, {}).get(k) for k in ("Likely_pct", "HasSoma", "Pieces", "Annotations",
                                                       "OffEdgeMarks", "Cut_pct", "CoreSpan_um")}
            out.append({"ID": i, "Volume": name, "Complete": entry["mark"] == "complete", **row})
        return pd.DataFrame(out)

    def calibrations(self, tables: dict[str, pd.DataFrame | None]) -> dict[str, cal.Calibration]:
        """``source -> Calibration`` for each of ``tables`` (this search's table, or None): the volume's
        own marks when it has :data:`~sbfsem.analysis.calibration.MIN_PER_CLASS` of each, else every
        volume of its kind's, else Uncalibrated."""
        if self.marks is None:
            return {}
        kinds = {s: self.kind_of(s) for s in {*tables, *self.marks.volumes()}}
        marked: dict[str, pd.DataFrame] = {}
        for source, kind in kinds.items():
            if kind is None:
                continue
            try:
                name = self.volume(source).display_name
            except (ValueError, KeyError, AttributeError):
                name = source
            marked[source] = self._marked(source, name, tables.get(source))
        pooled: dict[str, cal.Calibration] = {}
        for kind in {k for s, k in kinds.items() if s in tables and k}:
            frames = [m for s, m in marked.items() if kinds[s] == kind and len(m)]
            pool = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=["Complete", "Volume"])
            pooled[kind] = cal.fit(pool, kind, scope="kind", on=cal.KIND_WORDS[kind])
        out = {}
        for source in tables:
            kind = kinds.get(source)
            if kind is None:
                continue
            own = marked.get(source)
            name = own["Volume"].iat[0] if own is not None and len(own) else source
            fitted = cal.fit(own if own is not None and len(own) else pd.DataFrame(columns=["Complete", "Volume"]),
                             kind, scope="volume", on=str(name))
            out[source] = cal.choose(fitted, pooled.get(kind))
        return out

    def apply_confidence(self, table: pd.DataFrame, source: str, fit: cal.Calibration | None) -> pd.DataFrame:
        """``table`` with its marks and its Confidence columns (:data:`~sbfsem.analysis.volume_query.CONFIDENCE_KEYS`)."""
        t = table.copy()
        marks = self.marks.marks(source) if self.marks is not None else {}
        ids = t["ID"].astype(int).to_numpy() if len(t) else np.zeros(0, dtype=int)
        t["Mark"] = [MARK_WORDS.get(marks.get(int(i), {}).get("mark", ""), "") for i in ids]
        t["MarkedBy"] = [marks.get(int(i), {}).get("by", "") for i in ids]
        t["MarkedAt"] = [marks.get(int(i), {}).get("at", "") for i in ids]
        if fit is None:
            for k in ("Confidence_pct", "ConfidenceLow_pct", "ConfidenceHigh_pct"):
                t[k] = np.nan
            t["CalibratedOn"] = ""
            return t
        p, lo, hi = fit.predict(t)
        t["Confidence_pct"], t["ConfidenceLow_pct"], t["ConfidenceHigh_pct"] = p, lo, hi
        scored = pd.to_numeric(t["Likely_pct"], errors="coerce").notna() if "Likely_pct" in t else False
        t["CalibratedOn"] = np.where(scored, fit.text, "")
        return t

    def with_confidence(self, tables: list[pd.DataFrame], abouts: list[dict[str, Any]]
                        ) -> tuple[list[pd.DataFrame], list[dict[str, Any]]]:
        """Each table with its marks and Confidence, each about with its ``calibration``."""
        if self.marks is None or not tables:
            return tables, abouts
        by_source = {str(a["source"]): t for t, a in zip(tables, abouts, strict=True)}
        fits = self.calibrations(by_source)
        out_t, out_a = [], []
        for t, a in zip(tables, abouts, strict=True):
            fit = fits.get(str(a["source"]))
            out_t.append(self.apply_confidence(t, str(a["source"]), fit))
            out_a.append({**a, "calibration": fit.summary() if fit is not None else None})
        return out_t, out_a

    def rescore(self, rows: pd.DataFrame, abouts: list[dict[str, Any]]
                ) -> tuple[pd.DataFrame, list[dict[str, Any]]]:
        """A finished search's rows with the marks and Confidence as they stand now (a mark just made
        refits its volume's and its kind's): no table is built again; the rows keep their order."""
        if self.marks is None or rows.empty:
            return rows, abouts
        sources = [str(a["source"]) for a in abouts]
        fits = self.calibrations(dict.fromkeys(sources))
        parts = []
        for source, group in rows.groupby("Source", sort=False):
            parts.append(self.apply_confidence(group, str(source), fits.get(str(source))))
        out = pd.concat(parts).loc[rows.index] if parts else rows
        new_abouts = [{**a, "calibration": fits[str(a["source"])].summary() if str(a["source"]) in fits else None}
                      for a in abouts]
        return out, new_abouts

    # -- Near cell ---------------------------------------------------------------------------

    def near_weight_mb(self, source, near: Mapping[str, Any]) -> float | None:
        """The peak memory a query's Near a cell will take, for the build gate it waits on: for a
        segmentation's, from the blocks it will read (:func:`~sbfsem.analysis.segment_near.near_peak_mb`),
        little when its answer is kept; None for a Viking volume's (the query's own price holds)."""
        volume = self.volume(source)
        if not self.is_segmentation(volume) or not near.get("closest"):
            return None
        reach = min(float(near.get("closest_um") or 0.0), sn.NEAR_MAX_UM)
        with self._guard:
            if (volume.source, int(near["id"]), round(reach, 3)) in self._seg_near:
                return None
        seg = self._segmentation
        assert seg is not None
        return sn.near_peak_mb(seg.near_blocks(volume, int(near["id"]), reach))

    def segmentation_near(self, source, near: Mapping[str, Any]) -> tuple[pd.DataFrame, dict[str, Any]]:
        """A webKnossos volume's Near a cell (James's "B", stage 2, 2026-12-18): the segments within
        ``near["closest_um"]`` of the reference cell in 3-D, read from the segmentation around it
        (:func:`~sbfsem.analysis.segment_near.segment_near`), those with at least ``min_um3`` within
        reach (:func:`~sbfsem.analysis.segment_near.keep_near`), each a row of
        :meth:`segmentation_table`, with ``Closest_um``, ``ClosestRank`` and ``NearVolume_um3``."""
        volume = self.volume(source)
        name = volume.display_name
        seg = self._segmentation
        assert seg is not None
        ref_id = int(near["id"])
        if near.get("within_um") is not None or near.get("field"):
            raise vq.QueryError(f"{name}: {vq.SEGMENTATION_UNAVAILABLE['Distance_um' if near.get('within_um') is not None else 'InField']}")
        if not near.get("closest"):
            raise vq.QueryError(f"{name}: Near a cell in a segmentation finds the segments that come within reach of the "
                                "cell: tick Comes within, and give the distance")
        if near.get("in", "xy") != "3d":
            raise vq.QueryError(f"{name}: Near a cell in a segmentation measures in 3-D only (across the retina would "
                                "read every section above and below the cell)")
        reach = float(near["closest_um"])
        if reach > sn.NEAR_MAX_UM:
            raise vq.QueryError(f"{name}: Near a cell in a segmentation reaches at most {sn.NEAR_MAX_UM:g} µm")
        min_um3 = float(near["min_um3"]) if near.get("min_um3") is not None else sn.NEAR_MIN_UM3
        key = (volume.source, ref_id, round(reach, 3))
        with self._guard:
            held = self._seg_near.get(key)
            if held is not None:
                self._seg_near.move_to_end(key)
        if held is not None:
            found, read = held[0], {**held[1], "kept": True}
        else:
            progress.report(f"{name}: reading the segmentation within {reach:g} µm of c{ref_id}")
            found, got = seg.near(volume, ref_id, reach)
            read = {**dict(got), "kept": False}
            with self._guard:
                self._seg_near[key] = (found, dict(got))
                while len(self._seg_near) > SEG_NEAR_KEPT:
                    self._seg_near.popitem(last=False)
        kept, counts = sn.keep_near(found, min_um3=min_um3)
        # The segments' boxes are not asked: a segment touching a cell is often a whole large agglomerate,
        # whose box webKnossos is slow to give (281 around c1311001 timed out at 120 s).
        table, about = self.segmentation_table(volume.source, [ref_id], bare=kept["ID"].astype(int).tolist())
        table = vq.without_near(table)
        at = kept.set_index("ID")
        ids = pd.Index(table["ID"].astype(int))
        table["Closest_um"] = at["Closest_um"].reindex(ids).to_numpy(dtype=float)
        table["NearVolume_um3"] = at["NearVolume_um3"].reindex(ids).to_numpy(dtype=float)
        table["ClosestRank"] = table["Closest_um"].rank(method="min")
        about = {**about, "near": {
            "id": ref_id, "frame": "from the segmentation's voxels", "has_soma": False, "has_field": False,
            "no_soma": 0, "segmentation": {
                "within_um": reach, "min_um3": min_um3, **counts, "listed": int(len(kept)), **read,
                "text": vq.SEGMENTATION_NEAR_TEXT}}}
        log.info("Advanced Find: %s near c%d within %g µm: %d segments, %d listed, %s blocks, %.1f s", volume.source,
                 ref_id, reach, counts["within"], len(kept), read.get("blocks"), float(read.get("seconds") or 0.0))
        return table, about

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
        closest, closest_about = None, None
        if near.get("closest"):
            closest, closest_about = self.closest(source, ref_id, float(near["closest_um"]), in_3d=near.get("in") == "3d",
                                      table=table)
        return vq.NearRef(source=source, id=ref_id, somata=somata, field_xy=field,
                          partners=self._kept[source].survey.partners, frame=frame, closest=closest,
                          closest_about=closest_about)

    def closest(self, source: str, ref_id: int, reach_um: float, *, in_3d: bool, table: pd.DataFrame
                ) -> tuple[pd.DataFrame, dict[str, Any]]:
        """Every top-level structure of ``table`` that comes within ``reach_um`` of cell ``ref_id``,
        nearest first (:func:`~sbfsem.analysis.volume_query.closest_approach`), and what was asked:
        ``boxes``, ``annotations``, ``seconds``.  Kept while the volume's fingerprint and settings
        hold: another cell traced near it changes the fingerprint, not the reference."""
        kept = self._kept[source]
        volume = self.volume(source)
        key = (source, int(ref_id), round(float(reach_um), 3), bool(in_3d))
        stamp = (repr(sorted(dict(kept.fingerprint).items())), repr(self._settings(volume)))
        with self._guard:
            held = self._closest.get(key)
        if held and held[0] == stamp:
            return held[1], {**held[2], "kept": True}
        start = time.time()
        client = self._client(volume)
        sx, sy, sz = (float(v) / 1000.0 for v in kept.survey.scale_nm)
        progress.report(f"asking Viking for c{ref_id}'s annotations")
        mine = [r for r in client.fetch_locations(int(ref_id)) if r.get("VolumeX") is not None]
        if not mine:
            raise vq.QueryError(f"c{ref_id} of {volume.info.display_name} has no annotations to come close to")
        xy = np.array([[float(r["VolumeX"]) * sx, float(r["VolumeY"]) * sy] for r in mine])
        z = np.array([int(r["Z"]) for r in mine])
        r_um = np.array([float(r.get("Radius") or 0.0) * sx for r in mine])
        boxes, wide = vq.reach_boxes(xy, z, r_um, float(reach_um), in_3d=in_3d, z_um=sz)

        def px(b):
            return (b[0] / sx, b[1] / sx, b[2] / sy, b[3] / sy, b[4], b[5])

        progress.report(f"asking Viking for the annotations within {float(reach_um):g} µm of c{ref_id} "
                        f"({len(boxes)} tiles)")
        try:
            rows = client.locations_in_boxes([px(b) for b in boxes], max_rows=CLOSEST_MAX_ANNOTATIONS)
            seen = {int(r["ID"]) for r in rows}
            rows += [r for r in client.locations_in_boxes([px(wide)], min_radius=vq.CLOSEST_WIDE_UM / sx,
                                                          max_rows=CLOSEST_MAX_ANNOTATIONS)
                     if int(r["ID"]) not in seen]
        except TooManyRows as exc:
            raise vq.QueryError(
                f"c{int(ref_id)} has more than {exc.limit:,} annotations of other cells within {reach_um:g} µm "
                f"{'in 3-D' if in_3d else 'across the retina'}, more than one search may hold: "
                + ("ask a smaller distance" if in_3d else "measure in 3-D, or ask a smaller distance")) from exc
        top = set(table["ID"].astype(int).tolist())
        rows = [r for r in rows if _pid(r) is not None and _pid(r) in top and _pid(r) != int(ref_id)]
        progress.report(f"measuring how close {len({_pid(r) for r in rows}):,} cells come to c{ref_id}")
        both = pd.DataFrame([{k: r.get(k) for k in ("ID", "X", "Y", "VolumeX", "VolumeY", "Z")} for r in mine + rows],
                            columns=["ID", "X", "Y", "VolumeX", "VolumeY", "Z"])
        for k in ("X", "Y", "VolumeX", "VolumeY", "Z"):
            both[k] = pd.to_numeric(both[k], errors="coerce")
        placed, frame = self._place_somata(volume, both, (float(kept.survey.scale_nm[0]), float(kept.survey.scale_nm[1]),
                                                          float(kept.survey.scale_nm[2])))
        placed = placed.reset_index(drop=True)
        placed["R_um"] = [float(r.get("Radius") or 0.0) * sx for r in mine + rows]
        ref = placed.iloc[:len(mine)].reset_index(drop=True)
        others = placed.iloc[len(mine):].reset_index(drop=True)
        others["ParentID"] = [int(_pid(r) or 0) for r in rows]
        found = vq.closest_approach(ref, others, float(reach_um), in_3d=in_3d)
        about = {"within_um": float(reach_um), "in_3d": bool(in_3d), "structures": int(len(found)), "boxes": len(boxes),
                 "annotations": len(rows), "seconds": round(time.time() - start, 1), "frame": frame, "kept": False}
        log.info("Advanced Find: closest approach to %s c%d within %g µm (%s): %d tiles, %d annotations, %d cells, "
                 "%.1f s", source, ref_id, reach_um, "3-D" if in_3d else "XY", len(boxes), len(rows), len(found),
                 about["seconds"])
        with self._guard:
            self._closest[key] = (stamp, found, about)
            while len(self._closest) > CLOSEST_KEPT:
                self._closest.popitem(last=False)
        return found, about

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
        viking = rows["Traced"].isna() if "Traced" in rows else pd.Series(True, index=rows.index)
        return rows[(rows["TypeID"] == 1) & ~rows["Measured"].astype(bool) & viking]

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


class WebKnossosCells:
    """:class:`SegmentationSource` for the web app: the cells traced into ``<cache>/outlines``
    (each file read once and its row kept while the file is unchanged) and the boxes of named
    segments, asked of webKnossos (:meth:`~sbfsem.sources.webknossos.WebKnossosClient.segment_boxes`)."""

    def __init__(self, outlines_dir: Path | None, survey_dir: Path | None = None):
        self._dir = Path(outlines_dir) if outlines_dir else None
        self._rows: dict[Path, tuple[tuple[int, int], dict[str, Any]]] = {}
        self._lock = threading.Lock()
        #: Each volume's cell survey, one file per dataset, mapping and survey version (minutes to make,
        #: so made on a reader's word, never by a search); the last read kept while the file is unchanged.
        self._survey_dir = Path(survey_dir) if survey_dir else None
        self._surveys: dict[Path, tuple[tuple[int, int], pd.DataFrame, dict[str, Any]]] = {}
        self._survey_locks: dict[str, threading.Lock] = {}

    @staticmethod
    def _client(volume):
        from ..sources.webknossos import client_for
        return client_for(volume)

    def traced(self, volume) -> dict[int, dict[str, Any]]:
        from ..sources.outlines import OutlineSet
        from ..sources.webknossos import outlines_path

        if self._dir is None:
            return {}
        try:
            folder = outlines_path(self._dir, volume, 0, self._client(volume).trace_mag()).parent
        except ValueError as exc:   # the source did not answer for its resolutions
            raise vq.QueryError(f"{volume.display_name}: webKnossos did not answer ({exc})") from exc
        out: dict[int, dict[str, Any]] = {}
        for path in sorted(folder.glob("*.npz")) if folder.is_dir() else []:
            try:
                sid = int(path.stem)
                stat = path.stat()
            except (ValueError, OSError):
                continue
            stamp = (stat.st_mtime_ns, stat.st_size)
            with self._lock:
                held = self._rows.get(path)
            if held is None or held[0] != stamp:
                outlines = OutlineSet.load(path)
                if outlines is None:   # another trace version, or unreadable: traced again when loaded
                    continue
                held = (stamp, vq.outline_summary(outlines))
                with self._lock:
                    self._rows[path] = held
            out[sid] = held[1]
        return out

    def survey_path(self, volume) -> Path | None:
        """Where ``volume``'s cell survey is kept: ``<dir>/<dataset>/<mapping>/survey-v<N>.csv.gz``."""
        from ..analysis.segment_survey import SURVEY_VERSION
        if self._survey_dir is None:
            return None
        return (self._survey_dir / _safe_name(volume.dataset) / _safe_name(volume.mapping or "no-mapping")
                / f"survey-v{SURVEY_VERSION}.csv.gz")

    def kept_survey(self, volume) -> tuple[pd.DataFrame, dict[str, Any]] | None:
        path = self.survey_path(volume)
        if path is None:
            return None
        try:
            stat = path.stat()
            about = json.loads(path.with_suffix("").with_suffix(".json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        stamp = (stat.st_mtime_ns, stat.st_size)
        with self._lock:
            held = self._surveys.get(path)
        if held is None or held[0] != stamp:
            try:
                table = pd.read_csv(path)
            except (OSError, ValueError) as exc:
                log.warning("Advanced Find: %s's cell survey unreadable (%s): make it again", volume.source, exc)
                return None
            held = (stamp, table, about)
            with self._lock:
                self._surveys[path] = held
        return held[1], held[2]

    def survey_weight_mb(self, volume) -> float:
        from ..analysis import segment_survey as ss
        from ..sources.webknossos import WebKnossosError
        try:
            client = self._client(volume)
            box = client.layer_box()
            return ss.survey_peak_mb(box, ss.survey_mag(client.layer_mags(), box), client.element_dtype().itemsize)
        except (WebKnossosError, ValueError) as exc:
            log.info("Advanced Find: %s survey not priced (%s): the most reserved", volume.source, exc)
            return ss.SURVEY_CAP_MB

    def run_survey(self, volume) -> dict[str, Any]:
        from ..sources.webknossos import WebKnossosError
        path = self.survey_path(volume)
        if path is None:
            raise vq.QueryError("This server keeps no cell surveys (it has no cache folder)")
        with self._lock:
            lock = self._survey_locks.setdefault(str(path), threading.Lock())
        with lock:   # one survey of a volume at a time; a second asked meanwhile waits and makes it again
            try:
                table, about = self._client(volume).survey(report=progress.report)
            except WebKnossosError as exc:
                raise vq.QueryError(f"{volume.display_name}: the cell survey failed ({exc})") from exc
            about = {**about, "made": datetime.now(UTC).isoformat(timespec="seconds"),
                     "dataset": volume.dataset}
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_name(path.name + ".tmp")
            table.to_csv(tmp, index=False, compression="gzip")
            side = path.with_suffix("").with_suffix(".json")
            side_tmp = side.with_name(side.name + ".tmp")
            side_tmp.write_text(json.dumps(about, indent=1), encoding="utf-8")
            side_tmp.replace(side)
            tmp.replace(path)
            return about

    def boxes(self, volume, ids: list[int]) -> dict[int, tuple[float, ...] | None]:
        from ..sources.webknossos import WebKnossosError
        try:
            return self._client(volume).segment_boxes(ids)
        except WebKnossosError as exc:
            raise vq.QueryError(f"{volume.display_name}: webKnossos did not say where the segments lie ({exc})") from exc

    def frame(self, volume) -> tuple[tuple[float, float, float], Mapping[str, float] | None, str]:
        from ..sources.webknossos import WebKnossosError
        try:
            client = self._client(volume)
            return client.scale_nm(), client.layer_box(), "Agglomerate" if volume.mapping else "Segment"
        except WebKnossosError as exc:
            raise vq.QueryError(f"{volume.display_name}: webKnossos did not answer ({exc})") from exc

    def near_blocks(self, volume, ref_id: int, reach_um: float) -> int | None:
        from ..sources.webknossos import WebKnossosError
        try:
            return self._client(volume).near_blocks(int(ref_id), float(reach_um))
        except WebKnossosError as exc:   # the search says why; the gate reserves the most
            log.info("Advanced Find: %s c%d's blocks not counted (%s)", volume.source, ref_id, exc)
            return None

    def near(self, volume, ref_id: int, reach_um: float) -> tuple[pd.DataFrame, dict[str, Any]]:
        from ..sources.webknossos import WebKnossosError
        try:
            return self._client(volume).segment_near(int(ref_id), float(reach_um), report=progress.report)
        except WebKnossosError as exc:
            if exc.status == 404 and "no segment index" in str(exc):   # where it was looked for, in words
                raise vq.QueryError(f"{volume.display_name}: c{ref_id} not found: {exc}") from exc
            if exc.status == 404:
                raise vq.QueryError(f"c{ref_id} is not a segment of {volume.display_name}") from exc
            raise vq.QueryError(f"{volume.display_name}: reading the segmentation around c{ref_id} failed ({exc})") from exc


def _safe_name(text: Any) -> str:
    """``text`` as one folder name: letters, digits, ``-``, ``_`` and ``.``, anything else ``_``."""
    return "".join(c if c.isalnum() or c in "-_." else "_" for c in str(text)) or "_"


def _segmentation_near_line(about: Mapping[str, Any]) -> str:
    """A segmentation's Near a cell in words, for the files and the page."""
    n = about["near"]
    g = n["segmentation"]
    voxel = " × ".join(f"{float(v):g}" for v in g.get("voxel_nm") or ())
    kept = ", kept from an earlier search" if g.get("kept") else ""
    cut = f", and {g['cut']:,} past the {sn.NEAR_ROWS_MAX} with most" if g.get("cut") else ""
    return (f"c{n['id']} of {about['volume']}: every segment within {float(g['within_um']):g} µm of it in 3-D, read from "
            f"the segmentation around it ({g.get('blocks', 0):,} blocks of 32³ voxels of {voxel} nm{kept}); "
            f"{g['within']:,} segments within reach, {g['small']:,} with under {float(g['min_um3']):g} µm³ of them within "
            f"reach left out{cut}; {g['listed']:,} listed. Closest approach is between voxel centers less one voxel, "
            "so 0 where they touch")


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
        keys = [c.key for c in vq.COLUMNS if c.key in self.result.rows.columns
                or (not len(self.result.rows) and c.key not in vq.SEGMENTATION_ONLY)]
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

    def rescore(self, tables: VolumeTables) -> dict[str, Any]:
        """The rows' marks and Confidence again, as the marks stand now (:meth:`VolumeTables.rescore`),
        kept for the files too.  Returns what the panel redraws: the shown rows' marks and Confidence
        columns, in the rows' order, and each volume's calibration."""
        rows, abouts = tables.rescore(self.result.rows, self.abouts)
        self.result.rows = rows
        self.abouts = abouts
        keys = ["Source", "ID", *vq.CONFIDENCE_KEYS]
        shown = rows.head(SHOWN_ROWS)
        return {"keys": keys, "rows": vq.rows_json(shown[[k for k in keys if k in shown]], keys),
                "volumes": [{"source": a["source"], "volume": a["volume"], "calibration": a.get("calibration")}
                            for a in abouts]}

    def file(self, name: str) -> tuple[bytes, str, str]:
        """``(bytes, media type, file name)`` of ``cells.csv``, ``labels.csv``, ``xlsx``, ``json`` or
        ``ids.txt``."""
        stem = "advanced-find-" + "-".join(a["source"] for a in self.abouts)
        near = [a for a in self.abouts if a.get("near")]
        if near:
            stem += f"-near-c{near[0]['near']['id']}"
        made = [("Volumes", ", ".join(a["volume"] for a in self.abouts)),
                ("Query", repr(dict(self.query))),
                *[(f"{a['volume']} table", f"built {a['built']} UTC from Viking") for a in self.abouts
                  if not a.get("segmentation")],
                *[(f"{a['volume']} table", f"built {a['built']} UTC from webKnossos: {a['segmentation']['traced']} cells "
                   f"traced on this server and {a['segmentation']['named']} named by the search. "
                   f"{a['segmentation']['text']}") for a in self.abouts if a.get("segmentation")],
                *[(f"{a['volume']}: rows left out", "; ".join(a["left_out"])) for a in self.abouts if a.get("left_out")],
                *[(f"{a['volume']}: Confidence", a["calibration"]["worth"]) for a in self.abouts if a.get("calibration")],
                *[("Near cell", f"c{a['near']['id']} of {a['volume']}; somata placed {a['near']['frame']}; "
                   f"{a['near']['no_soma']} cells of the volume have no soma and are not placed")
                  for a in near if not a["near"].get("segmentation")],
                *[("Near cell", _segmentation_near_line(a)) for a in near if a["near"].get("segmentation")],
                *[("Closest approach", f"every annotation within {a['near']['closest']['within_um']:g} µm of c"
                   f"{a['near']['id']}'s, edge to edge, each a disc in its section, "
                   f"{'in 3-D' if a['near']['closest']['in_3d'] else 'across the retina'}: "
                   f"{a['near']['closest']['annotations']} annotations asked of Viking around it, placed as the somata; "
                   f"{a['near']['closest']['structures']} structures within it")
                  for a in near if a["near"].get("closest")]]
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
