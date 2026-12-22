"""Volume Query: every cell of a volume as a row of measures, and a query over them.

James's request of 2026-12-17: find the cells of one or more volumes by how they were annotated
(the share of closed curves, say 95 % or more), how complete they look, how active they are,
where in the volume they lie, how large they are and what they connect to, so finished,
started and abandoned cells can be told apart.  Every field of a query is optional: with none
filled in it lists every cell of the volumes chosen with every measure.

**Where the numbers come from.**  :class:`Survey` holds the answers of a dozen whole-volume
OData groupings (``ODataClient.survey_*``: counts, minima, maxima and sums per structure, a few
seconds for RC1's 18,101 top-level structures), and :func:`survey_table` turns them into one
row per top-level structure.  No cell's annotations are loaded for it.

**What a cheap row can and cannot say.**

* *Pieces* is ``annotations − links``: the number of linked pieces when the cell's skeleton
  has no loops, fewer otherwise (a loop adds a link and joins nothing).
* Positions are Viking's stored ones (``VolumeX``/``VolumeY`` and ``Z``), which a stos edit
  can leave behind the live registration: the box and the edge gaps are good to within the
  registration's change, as Settings → Volume alignment's Bounds are.
* The *soma* is the cell's widest annotation when it is at least
  :data:`~sbfsem.analysis.soma.MIN_SOMA_UM` across, the rule the Completeness card
  uses; its layer is measured in the IPL boundary markers' own frame (``X``/``Y``).
* *Annotators* are ``Location.Username``, the last person to write each annotation.

**The completeness score** (James's choice, "fast proxy, refine on demand") is five parts of
:data:`SCORE_PART` points each, :data:`SCORE_TEXT` in words.  The *peers* a cell is compared
with are the cells of its label that have a soma, when there are at least
:data:`MIN_PEERS`, else every cell of its volume that has one.  Measure exactly (2.184.0)
loads the rows left and adds :data:`MEASURED_COLUMNS` beside it, the exact score among them:
the share of tips that end Terminal or Off Edge (:func:`measure_cell`).

**Near cell** (Advanced Find, 2.190.0): :func:`with_near` places each cell of one volume against a
reference cell of it, by soma to soma (across the retina or in 3-D) and by its soma inside the
reference cell's field, with the synapses between them and the somata's depths.  The somata are
read in the frame the 3D render draws them (the service maps them through the volume's current
section transforms): Nasal Monkey's stored positions put soma-to-soma distances off by a median
58 µm, 2026-12-17.

**The averages** (James: "Both"): each row carries its label's mean score and its count of
annotations as a share of the label's median, and :func:`label_summary` gives the means of the
measures per label over the rows a query found.
"""

from __future__ import annotations

import contextlib
import io
import math
import re
from collections import defaultdict
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd

from ..core.frames import TYPECODE_CLOSED_CURVE, TYPECODE_DISC, TYPECODE_POLYGON
from ..core.types import StructureTypes, VikingStructureTypes
from .segment_near import NEAR_MAX_UM
from .segment_survey import CORE_SPAN_MAX_UM
from .soma import MIN_SOMA_UM

__all__ = [
    "COLUMNS", "Column", "DEFAULT_COLUMNS", "QueryError", "QueryResult", "SCORE_TEXT", "Survey",
    "MEASURED_COLUMNS", "MEASURE_MAX", "NEAR_COLUMNS", "NearRef", "SEGMENTATION_UNAVAILABLE", "label_summary",
    "outline_summary", "segmentation_conflicts", "segmentation_table", "somata_of", "measure_cell", "run_query", "survey_table", "to_csv",
    "to_xlsx", "with_measures", "with_near",
]

# -- the columns -----------------------------------------------------------------------------


@dataclass(frozen=True)
class Column:
    """One measure of a row: its key, its words, its kind (``num``, ``int``, ``text``,
    ``date``, ``bool`` or ``cat``), the group the panel lists it under, its unit, its help, and
    whether a new query shows it."""

    key: str
    label: str
    kind: str
    group: str
    unit: str = ""
    help: str = ""
    shown: bool = False

    def as_dict(self) -> dict[str, Any]:
        return {"key": self.key, "label": self.label, "kind": self.kind, "group": self.group,
                "unit": self.unit, "help": self.help, "shown": self.shown}


#: The score's parts, each worth this many points (five parts: 100 in all).
SCORE_PART = 20.0
#: Where among its peers a cell's count earns the full part: their upper quartile.
PEER_QUANTILE = 0.75
#: A label needs this many cells with a soma to be a cell's peers; fewer, and the volume's
#: cells with a soma are.
MIN_PEERS = 3

SCORE_TEXT = (
    f"Completeness score, 0 to 100: five parts of {SCORE_PART:g} points. "
    f"Soma: {SCORE_PART:g} if the cell has an annotation at least {MIN_SOMA_UM:g} µm across. "
    f"One piece: {SCORE_PART:g} ÷ the number of linked pieces (annotations − links). "
    f"Annotations, Sections and End marks: {SCORE_PART:g} × the cell's count ÷ its peers' upper quartile "
    "(a label's median cell may itself be half done), at most the full part; End marks are annotations "
    "marked Terminal or Off Edge. "
    f"Peers: the cells of its label that have a soma, when there are at least {MIN_PEERS}; "
    "else every cell of its volume that has one."
)

#: Mostly complete cells (Advanced Find, 2.212.0, James: "I want to know cells numbers to render that might be
#: complete"): the rules a row must meet, by its source.  Measured on RC1 and Inferior, 2026-12-21: the quick score
#: tracks the exact (tip-ending) score on Inferior (score 90 or more: 52 to 98 % of tips ended; 75 to 80: 0 to 74 %),
#: but RC1's annotators rarely mark a tip (c476 and c514 score 100, their tips 7 % and 20 % marked), so the quick
#: score ranks and the exact score only shows; a cell of one annotation scored 80 among its label's placeholders
#: (Inferior's "TRACE" cells), so a cell needs annotations too.  RC1: 220 cells pass, Inferior 371.
COMPLETE_MIN_SCORE = 80.0
COMPLETE_MAX_PIECES = 2
COMPLETE_MIN_ANNOTATIONS = 100
#: A webKnossos segment passes with a whole-cell score this high, one soma and a survey row.
COMPLETE_MIN_WHOLE = 80.0
RANKED_BY_VIKING = "Viking annotations"
RANKED_BY_SURVEY = "webKnossos cell survey"
COMPLETE_TEXT: dict[str, str] = {
    "viking": (f"A Viking volume's cells with a soma, a completeness score of at least {COMPLETE_MIN_SCORE:g}, at most "
               f"{COMPLETE_MAX_PIECES} linked pieces and at least {COMPLETE_MIN_ANNOTATIONS} annotations, the highest "
               "score first. The score is drawn from how much was annotated against the cell's peers; a volume whose "
               "annotators rarely mark Terminal tips (RC1) scores well without them, so Measure exactly's tip share "
               "is shown, not required."),
    "webknossos": (f"A webKnossos volume's segments from its cell survey (the whole segmentation read once at a coarse "
                   f"resolution, kept on the server): those with one soma at least {MIN_SOMA_UM:g} µm across, a thick "
                   f"core spanning at most {CORE_SPAN_MAX_UM:g} µm (one body, not a blood vessel, glia or cells "
                   f"merged) and a whole-cell score of at least {COMPLETE_MIN_WHOLE:g}, the highest first. The score is drawn from "
                   "the segment's size, depth and width against the volume's other somata and how little of it the "
                   "volume's edge cuts. A segmentation can split a cell or merge two: render it and look."),
}

_C = Column
COLUMNS: tuple[Column, ...] = (
    # Identity
    _C("Volume", "Volume", "cat", "Identity", help="The volume's name; an ID is numbered per volume", shown=True),
    _C("Source", "Volume key", "cat", "Identity", help="The volume as the server names it (Load, /open)"),
    _C("ID", "ID", "int", "Identity", help="Viking's Structure ID, in its volume", shown=True),
    _C("Label", "Label", "text", "Identity", help="Viking's label (blank: none)", shown=True),
    _C("Type", "Type", "cat", "Identity", help="Viking's structure type"),
    _C("Notes", "Notes", "text", "Identity", help="Viking's notes on the structure"),
    _C("Verified", "Verified", "bool", "Identity", help="Viking's Verified flag on the structure"),
    # Annotation shape
    _C("Annotations", "Annotations", "int", "Shape", help="The cell's own annotations (its synapses' are not counted)",
       shown=True),
    _C("Discs", "Discs", "int", "Shape", help="Annotations that are discs (Viking's circles)"),
    _C("ClosedCurves", "Closed curves", "int", "Shape", help="Traced outlines Viking smooths (CURVEPOLYGON)"),
    _C("Polygons", "Polygons", "int", "Shape", help="Traced outlines with straight edges (POLYGON)"),
    _C("OtherShapes", "Other shapes", "int", "Shape", help="Points, lines, open curves, ellipses"),
    _C("ClosedCurve_pct", "Closed curve %", "num", "Shape", "%", "Closed curves as a share of the annotations",
       shown=True),
    _C("Outline_pct", "Outline %", "num", "Shape", "%", "Closed curves and polygons: every traced outline"),
    _C("Disc_pct", "Disc %", "num", "Shape", "%", "Discs as a share of the annotations"),
    _C("Traced", "Traced", "bool", "Shape",
       help="A webKnossos cell whose section outlines were traced on this server (loaded here at least once): only "
       "those have annotations, pieces and a soma. Blank for a Viking cell"),
    # Completeness
    _C("Score", "Score", "num", "Completeness", "", "The completeness score (its formula is under the table)",
       shown=True),
    _C("ScoreBasis", "Compared with", "text", "Completeness", help="The peers the score was measured against"),
    _C("Likely_pct", "Likely complete", "num", "Completeness", "",
       "How likely it is a whole cell, 0 to 100, as its volume can say: from the cell's annotations, its "
       "completeness score (Ranked by says how; the formulas are under the table)", shown=True),
    _C("RankedBy", "Ranked by", "cat", "Completeness",
       help="How Likely complete was made for the cell's volume"),
    _C("Confidence_pct", "Confidence", "num", "Completeness", "%",
       "The probability it is a whole cell, learned from the cells people marked Complete or Incomplete in its "
       "volume (or, with too few there, in every volume of its kind): blank and Calibrated on says Uncalibrated "
       "until there are 10 marks of each. Unlike Likely complete, comparable across volumes and sources"),
    _C("ConfidenceLow_pct", "Confidence low", "num", "Completeness", "%",
       "The low end of Confidence's 90 % interval: the fit made again on 200 resamples of the marks"),
    _C("ConfidenceHigh_pct", "Confidence high", "num", "Completeness", "%",
       "The high end of Confidence's 90 % interval"),
    _C("CalibratedOn", "Calibrated on", "text", "Completeness",
       help="The marks Confidence was learned from: the volume's own, or its kind's, n complete / n incomplete"),
    _C("Mark", "Mark", "cat", "Completeness",
       help="Complete, Incomplete or Not one cell (a merge or a fragment; counted as not complete), as a person "
       "who may read the volume marked it (blank: not marked); shared "
       "by everyone who may read it"),
    _C("MarkedBy", "Marked by", "text", "Completeness", help="Who marked it"),
    _C("MarkedAt", "Marked at", "date", "Completeness", "UTC", "When it was marked"),
    _C("Cut_pct", "Cut off", "num", "Completeness", "%",
       "A webKnossos segment's voxels next to the volume's edge or a hole with no data, as a share of its voxels "
       "(from the cell survey)"),
    _C("CoreSpan_um", "Thick span", "num", "Completeness", "µm",
       "How far a webKnossos segment's thick core (its voxels at least 2 µm inside it) spans, from the cell survey: a "
       "soma's is under about 15 µm, a blood vessel's or two merged cells' much more"),
    _C("HasSoma", "Soma", "bool", "Completeness", help=f"An annotation at least {MIN_SOMA_UM:g} µm across",
       shown=True),
    _C("Sections", "Sections", "int", "Completeness", help="Sections the cell has an annotation on", shown=True),
    _C("ZFirst", "First section", "int", "Completeness", help="Its first section"),
    _C("ZLast", "Last section", "int", "Completeness", help="Its last section"),
    _C("Pieces", "Pieces", "int", "Completeness", help="Linked pieces: annotations − links (fewer if it has loops)",
       shown=True),
    _C("TerminalMarks", "Terminal marks", "int", "Completeness", help="Annotations marked Terminal: a real ending"),
    _C("OffEdgeMarks", "Off Edge marks", "int", "Completeness", help="Annotations marked Off Edge: it leaves the volume"),
    _C("EndMarks", "End marks", "int", "Completeness", help="Terminal and Off Edge marks"),
    _C("LabelCells", "Cells of label", "int", "Completeness", help="Cells (any type) with the same label in the volume"),
    _C("LabelMeanScore", "Label mean score", "num", "Completeness", help="The mean score of the cells of its label"),
    _C("Annotations_vs_label_pct", "Annotations vs label", "num", "Completeness", "%",
       "Its annotations as a share of its label's median", shown=True),
    # Activity
    _C("Created", "Created", "date", "Activity", "UTC", "When the structure was made"),
    _C("Creator", "Creator", "text", "Activity", help="Who made the structure"),
    _C("LastEdit", "Last edit", "date", "Activity", "UTC",
       "The newest of its own row, its annotations and its child structures"),
    _C("DaysSinceEdit", "Days since edit", "num", "Activity", "days", "Days since the last edit", shown=True),
    _C("Annotators", "Annotators", "int", "Activity", help="People who last wrote one of its annotations"),
    _C("TopAnnotator", "Top annotator", "text", "Activity",
       help="Who last wrote the most of its annotations (Viking keeps the last writer only)", shown=True),
    _C("AnnotatorList", "Annotator list", "text", "Activity", help="Each last writer and how many annotations"),
    # Where
    _C("Edge", "Edge", "cat", "Where",
       help="Cut off: marked Off Edge, or its box within the edge margin of the volume's; else whole", shown=True),
    _C("Region", "Region", "cat", "Where", help="Center, middle or periphery of the volume's X/Y extent"),
    _C("CenterOffset", "Center offset", "num", "Where", "",
       "0 at the volume's center, 1 at its edge (the soma, else the box's center)"),
    _C("EdgeGap_um", "Edge gap", "num", "Where", "µm", "Its box's least X/Y distance to the volume's"),
    _C("ZEdgeGap_um", "Z edge gap", "num", "Where", "µm", "Its least distance to the volume's first or last section"),
    _C("SomaLayer", "Soma layer", "cat", "Where", help="INL, IPL or GCL, from the volume's IPL boundary markers",
       shown=True),
    _C("SomaIPLDepth_pct", "Soma IPL depth", "num", "Where", "%", "0 at the INL border, 100 at the GCL's"),
    _C("SomaX_um", "Soma X", "num", "Where", "µm"), _C("SomaY_um", "Soma Y", "num", "Where", "µm"),
    _C("SomaZ_um", "Soma Z", "num", "Where", "µm"),
    _C("X0_um", "X min", "num", "Where", "µm"), _C("X1_um", "X max", "num", "Where", "µm"),
    _C("Y0_um", "Y min", "num", "Where", "µm"), _C("Y1_um", "Y max", "num", "Where", "µm"),
    # Size
    _C("Soma_um", "Widest", "num", "Size", "µm", "Its widest annotation's diameter (the soma's, when it has one)",
       shown=True),
    _C("Width_um", "Width", "num", "Size", "µm", "Its box's larger X/Y side"),
    _C("Depth_um", "Depth", "num", "Size", "µm", "First to last section"),
    _C("BoxArea_um2", "Box area", "num", "Size", "µm²", "Its box's X × Y area"),
    _C("RadiusSum_um", "Radius sum", "num", "Size", "µm", "Every annotation's radius summed: how much was drawn"),
    _C("CellVolume_um3", "Cell volume", "num", "Size", "µm³",
       "A webKnossos cell's volume as its traced outlines enclose it (each outline's area × the depth it stands "
       "for). Blank for a Viking cell and for a webKnossos cell not traced here"),
    # Connectivity
    _C("Synapses", "Synapses", "int", "Connectivity", help="Inputs, outputs and gap junctions", shown=True),
    _C("Inputs", "Inputs", "int", "Connectivity", help="Postsynapses"),
    _C("Outputs", "Outputs", "int", "Connectivity", help="Ribbon and conventional presynapses"),
    _C("GapJunctions", "Gap junctions", "int", "Connectivity"),
    _C("GlialContacts", "Glial contacts", "int", "Connectivity", help="Glial Adjacency: no synapse"),
    _C("OtherChildren", "Other children", "int", "Connectivity", help="Child structures of other kinds"),
    _C("Partners", "Partners", "int", "Connectivity", help="Cells it is linked with, any kind", shown=True),
    _C("InputPartners", "Input partners", "int", "Connectivity"),
    _C("OutputPartners", "Output partners", "int", "Connectivity"),
)
#: The columns the marks and the calibration add (:mod:`sbfsem.analysis.calibration`, 2.213.0).
CONFIDENCE_KEYS = ("Confidence_pct", "ConfidenceLow_pct", "ConfidenceHigh_pct", "CalibratedOn", "Mark", "MarkedBy",
                   "MarkedAt")
#: Measure exactly (2.184.0, the stage James chose of four measures, 500 cells a run, 2 at a time,
#: the exact score beside the quick one): each cell's annotations loaded as the 3D render loads
#: them (the volume's live registration and section correction) and measured.
MEASURED_GROUP = "Measured exactly"
EXACT_SCORE_TEXT = (
    "Exact score, 0 to 100 %: the share of the cell's tips (annotations linked to only one other, the "
    "soma's left out) that are marked Terminal or Off Edge. A finished cell scores near 100 %; an open tip "
    "is a process nobody has ended. Measured by loading the cell, only for the rows Measure exactly reached."
)
MEASURED_COLUMNS: tuple[Column, ...] = (
    _C("Measured", "Measured", "bool", MEASURED_GROUP,
       help="Measured exactly, from the cell as Viking held it then (measured again once it is edited)"),
    _C("ExactScore_pct", "Exact score", "num", MEASURED_GROUP, "%",
       "Tips marked Terminal or Off Edge, as a share of its tips (the formula is under the table)"),
    _C("CableLength_um", "Cable length", "num", MEASURED_GROUP, "µm",
       "Its skeleton's length: every link between two annotations, center to center"),
    _C("Tips", "Tips", "int", MEASURED_GROUP, help="Annotations linked to only one other, the soma's left out"),
    _C("TipsTerminal", "Tips Terminal", "int", MEASURED_GROUP, help="Tips marked Terminal: a real ending"),
    _C("TipsOffEdge", "Tips Off Edge", "int", MEASURED_GROUP, help="Tips marked Off Edge: it leaves the volume"),
    _C("TipsOpen", "Open tips", "int", MEASURED_GROUP, help="Tips marked neither: a process not yet ended"),
    _C("SkeletonProblems", "Skeleton problems", "int", MEASURED_GROUP,
       help="Loops, jumps, hairpins and spikes, as the cell panel's Skeleton check finds them"),
    _C("Loops", "Loops", "int", MEASURED_GROUP, help="Links that close a loop in the skeleton"),
    _C("Jumps", "Jumps", "int", MEASURED_GROUP, help="Links much longer than the annotations around them"),
    _C("Hairpins", "Hairpins", "int", MEASURED_GROUP, help="A path that turns back on itself"),
    _C("Spikes", "Spikes", "int", MEASURED_GROUP, help="One annotation far off its neighbors' line"),
    _C("ArborDepth_pct", "Arbor IPL depth", "num", MEASURED_GROUP, "%",
       "The median IPL depth of its annotations, the soma's left out: 0 at the INL border, 100 at the GCL's"),
    _C("ArborSpread_pct", "Arbor spread", "num", MEASURED_GROUP, "%",
       "How deep its annotations spread in the IPL: their 25th to 75th percentile"),
    _C("FieldArea_um2", "Field area", "num", MEASURED_GROUP, "µm²",
       "Its convex hull seen from above, every annotation (the Branches card's field, no axon left out)"),
    _C("MeasuredAt", "Measured at", "date", MEASURED_GROUP, "UTC", "When it was measured exactly"),
)
#: Near cell (Advanced Find, 2.190.0, James's approval of 2026-12-17): each cell placed against one
#: reference cell of its volume, by its soma, in the frame the 3D render draws them (:func:`with_near`).
NEAR_GROUP = "Near cell"
NEAR_COLUMNS: tuple[Column, ...] = (
    _C("Distance_um", "Distance", "num", NEAR_GROUP, "µm",
       "Its soma to the reference cell's soma, across the retina (X/Y) or in 3-D, as the query asked"),
    _C("DistanceXY_um", "Distance across the retina", "num", NEAR_GROUP, "µm",
       "Its soma to the reference cell's soma in X/Y, the sections' depth left out"),
    _C("Distance3D_um", "Distance in 3-D", "num", NEAR_GROUP, "µm",
       "Its soma to the reference cell's soma in X, Y and Z (sections × their thickness)"),
    _C("NearRank", "Nearest", "int", NEAR_GROUP,
       help="1 for the cell whose soma is nearest the reference cell's, by Distance, among the volume's cells"),
    _C("InField", "In its field", "bool", NEAR_GROUP,
       help="Its soma lies inside the reference cell's field: the convex hull of its annotations seen from above "
       "(blank unless the search asks for the field)"),
    _C("FieldGap_um", "From its field", "num", NEAR_GROUP, "µm",
       "Its soma's distance to the edge of the reference cell's field, negative inside"),
    _C("DepthFromRef_pct", "Depth from it", "num", NEAR_GROUP, "%",
       "Its soma's IPL depth minus the reference cell's: positive is nearer the GCL"),
    _C("WithRef", "Synapses with it", "int", NEAR_GROUP,
       help="Synapses and gap junctions linked between it and the reference cell, either way"),
    _C("FromRef", "From it", "int", NEAR_GROUP, help="The reference cell's outputs onto it"),
    _C("ToRef", "To it", "int", NEAR_GROUP, help="Its outputs onto the reference cell"),
    _C("GapWithRef", "Gap junctions with it", "int", NEAR_GROUP, help="Gap junctions linking the two"),
    # Stage 2 (2.191.0): closest approach, any annotation of either cell, so a cell without a soma has one.
    _C("Closest_um", "Closest approach", "num", NEAR_GROUP, "µm",
       "The gap between the nearest of its annotations and the reference cell's, edge to edge (each a disc in its "
       "section), across the retina or in 3-D as the search asked; 0 where they touch. Blank: farther than the "
       "distance searched, or not asked"),
    _C("ClosestRank", "Nearest by approach", "int", NEAR_GROUP,
       help="1 for the cell that comes closest to the reference cell, by Closest approach"),
    _C("ClosestLocation", "Its closest annotation", "int", NEAR_GROUP,
       help="The Location ID of its annotation nearest the reference cell (in this volume)"),
    _C("ClosestRefLocation", "Reference's closest annotation", "int", NEAR_GROUP,
       help="The Location ID of the reference cell's annotation nearest it (in this volume)"),
    # A segmentation's Near a cell (webKnossos, 2.207.0): how much of a segment lies within reach.
    _C("NearVolume_um3", "Volume within reach", "num", NEAR_GROUP, "µm³",
       "How much of it lies within the distance searched of the reference cell, from the segmentation's voxels "
       "(a webKnossos volume's Near a cell only)"),
)
#: The most a closest approach searches, µm: the annotations within it of the reference cell's
#: box are asked of Viking in one query.
CLOSEST_MAX_UM = 100.0
NEAR_KEYS = tuple(c.key for c in NEAR_COLUMNS)
COLUMNS = COLUMNS + MEASURED_COLUMNS + NEAR_COLUMNS
_BY_KEY = {c.key: c for c in COLUMNS}
DEFAULT_COLUMNS = tuple(c.key for c in COLUMNS if c.shown)
_NUMERIC = {c.key for c in COLUMNS if c.kind in ("num", "int")}

#: Viking type IDs read as each side of a synapse without its tags.
_SIDE_CACHE: dict[int, str] = {}


def side_of_type(type_id) -> str:
    """``input``, ``output``, ``gap``, ``glial`` or ``other`` for a child structure's Viking type."""
    try:
        tid = int(type_id)
    except (TypeError, ValueError):
        return "other"
    if tid not in _SIDE_CACHE:
        try:
            kind = StructureTypes.from_viking(tid)
        except ValueError:
            side = "other"
        else:
            side = ("output" if kind.is_pre else "input" if kind.is_post else "glial" if kind.is_glial
                    else "gap" if kind is StructureTypes.GapJunction else "other")
        _SIDE_CACHE[tid] = side
    return _SIDE_CACHE[tid]


# -- the survey ------------------------------------------------------------------------------


@dataclass
class Survey:
    """The whole-volume answers one volume's table is built from (``ODataClient.survey_*``)."""

    source: str
    volume_name: str
    #: nm per pixel X, Y and per section Z.
    scale_nm: tuple[float, float, float]
    structures: list[dict[str, Any]]
    shapes: list[dict[str, Any]] = field(default_factory=list)
    locations: list[dict[str, Any]] = field(default_factory=list)
    links: list[dict[str, Any]] = field(default_factory=list)
    end_marks: list[dict[str, Any]] = field(default_factory=list)
    annotators: list[dict[str, Any]] = field(default_factory=list)
    wide: list[dict[str, Any]] = field(default_factory=list)
    children: list[dict[str, Any]] = field(default_factory=list)
    partners: list[dict[str, Any]] = field(default_factory=list)
    #: ``{ID: (LastModified UTC, AnnotationCount)}`` (StructureFreshnessBatch, depth 1).
    freshness: Mapping[int, tuple[datetime, int]] = field(default_factory=dict)
    #: The volume's annotation box (``ODataClient.annotation_extent``): stored pixels, sections.
    extent: Mapping[str, float] | None = None
    #: ``{TypeID: name}``.
    type_names: Mapping[int, str] = field(default_factory=dict)
    #: The volume's fitted IPL boundaries (``IPLBoundaries``), or None.
    boundaries: Any = None
    fingerprint: Mapping[str, Any] = field(default_factory=dict)


def _int(v) -> int | None:
    try:
        return None if v is None else int(v)
    except (TypeError, ValueError):
        return None


def _stamp(value) -> datetime | None:
    from ..io.odata import odata_utc
    return odata_utc(value)


def label_key(label) -> str:
    """A label as peers are matched: spacing collapsed, case ignored; blank for none."""
    return " ".join(str(label or "").split()).lower()


def survey_table(s: Survey, *, now: datetime | None = None) -> pd.DataFrame:
    """One row per top-level structure of the volume, every column of :data:`COLUMNS` but
    ``Edge`` and ``Region`` (a query's edge margin sets those: :func:`place`)."""
    now = now or datetime.now(UTC)
    sx, sy, sz = (float(v) / 1000.0 for v in s.scale_nm)   # µm per pixel, per section
    ids = [i for i in (_int(r.get("ID")) for r in s.structures) if i is not None]
    index = pd.Index(ids, name="ID")
    t = pd.DataFrame(index=index)
    t["Volume"] = s.volume_name
    t["Source"] = s.source

    base = {int(r["ID"]): r for r in s.structures if _int(r.get("ID")) is not None}
    t["Label"] = [str(base[i].get("Label") or "").strip() for i in ids]
    t["TypeID"] = [_int(base[i].get("TypeID")) for i in ids]
    t["Type"] = [s.type_names.get(tid, f"Type {tid}") if tid is not None else "" for tid in t["TypeID"]]
    t["Notes"] = [str(base[i].get("Notes") or "").strip() for i in ids]
    t["Verified"] = [bool(base[i].get("Verified")) for i in ids]
    t["Creator"] = [str(base[i].get("Username") or "").strip() for i in ids]
    created = [_stamp(base[i].get("Created")) for i in ids]
    own = [_stamp(base[i].get("LastModified")) for i in ids]

    # Shapes.
    shape: dict[int, np.ndarray] = defaultdict(lambda: np.zeros(4, dtype=np.int64))  # disc, curve, polygon, other
    for r in s.shapes:
        pid, code, n = _int(r.get("ParentID")), _int(r.get("TypeCode")), _int(r.get("n")) or 0
        if pid is None:
            continue
        slot = {TYPECODE_DISC: 0, TYPECODE_CLOSED_CURVE: 1, TYPECODE_POLYGON: 2}.get(code, 3) if code is not None else 3
        shape[pid][slot] += n
    counts = np.array([shape[i] if i in shape else np.zeros(4, dtype=np.int64) for i in ids]).reshape(-1, 4)
    t["Discs"], t["ClosedCurves"], t["Polygons"], t["OtherShapes"] = counts.T
    t["Annotations"] = counts.sum(axis=1)
    with np.errstate(divide="ignore", invalid="ignore"):
        n = t["Annotations"].to_numpy(dtype=float)
        t["ClosedCurve_pct"] = np.where(n > 0, 100.0 * t["ClosedCurves"] / n, np.nan)
        t["Outline_pct"] = np.where(n > 0, 100.0 * (t["ClosedCurves"] + t["Polygons"]) / n, np.nan)
        t["Disc_pct"] = np.where(n > 0, 100.0 * t["Discs"] / n, np.nan)

    # Sections, box, radii.
    loc = {pid: r for r in s.locations if (pid := _int(r.get("ParentID"))) is not None}

    def col(key, scale=1.0):
        return np.array([float(loc[i][key]) * scale if i in loc and loc[i].get(key) is not None else np.nan
                         for i in ids], dtype=float)

    t["Sections"] = np.nan_to_num(col("nz")).astype(np.int64)
    t["ZFirst"], t["ZLast"] = col("z0"), col("z1")
    t["Depth_um"] = (t["ZLast"] - t["ZFirst"]) * sz
    x0, x1, y0, y1 = col("x0", sx), col("x1", sx), col("y0", sy), col("y1", sy)
    t["X0_um"], t["X1_um"], t["Y0_um"], t["Y1_um"] = x0, x1, y0, y1
    t["Width_um"] = np.fmax(x1 - x0, y1 - y0)
    t["BoxArea_um2"] = (x1 - x0) * (y1 - y0)
    t["Soma_um"] = 2.0 * col("rmax", sx)
    t["RadiusSum_um"] = col("rsum", sx)
    t["HasSoma"] = t["Soma_um"].fillna(0) >= MIN_SOMA_UM

    # Pieces and end marks.
    links: dict[int, int] = defaultdict(int)
    for r in s.links:
        if (pid := _int(r.get("ParentID"))) is not None:
            links[pid] += _int(r.get("n")) or 0
    t["Pieces"] = [max(1, int(t.at[i, "Annotations"]) - links.get(i, 0)) if t.at[i, "Annotations"] > 0 else 0
                   for i in ids]
    term: dict[int, int] = defaultdict(int)
    off: dict[int, int] = defaultdict(int)
    for r in s.end_marks:
        if (pid := _int(r.get("ParentID"))) is None:
            continue
        if r.get("Terminal"):
            term[pid] += _int(r.get("n")) or 0
        if r.get("OffEdge"):
            off[pid] += _int(r.get("n")) or 0
    t["TerminalMarks"] = [term.get(i, 0) for i in ids]
    t["OffEdgeMarks"] = [off.get(i, 0) for i in ids]
    t["EndMarks"] = t["TerminalMarks"] + t["OffEdgeMarks"]

    # Activity.
    t["Created"] = [c.isoformat() if c else None for c in created]
    last = []
    for i, mine in zip(ids, own, strict=True):
        fresh = s.freshness.get(i)
        stamp = max((x for x in (mine, fresh[0] if fresh else None) if x is not None), default=None)
        last.append(stamp)
    t["LastEdit"] = [x.isoformat() if x else None for x in last]
    t["DaysSinceEdit"] = [round((now - x).total_seconds() / 86400.0, 1) if x else np.nan for x in last]
    people: dict[int, list[tuple[str, int]]] = defaultdict(list)
    for r in s.annotators:
        if (pid := _int(r.get("ParentID"))) is not None:
            people[pid].append((str(r.get("Username") or "").strip() or "(none)", _int(r.get("n")) or 0))
    t["Annotators"] = [len(people.get(i, ())) for i in ids]
    tops, lists = [], []
    for i in ids:
        who = sorted(people.get(i, ()), key=lambda p: (-p[1], p[0]))
        tops.append(who[0][0] if who else "")
        lists.append("; ".join(f"{name} ({k})" for name, k in who))
    t["TopAnnotator"], t["AnnotatorList"] = tops, lists

    # The soma: the widest annotation at least MIN_SOMA_UM across.
    soma: dict[int, dict[str, Any]] = {}
    for r in s.wide:
        pid = _int(r.get("ParentID"))
        if pid is None or r.get("Radius") is None:
            continue
        if pid not in soma or float(r["Radius"]) > float(soma[pid]["Radius"]):
            soma[pid] = r
    t["SomaX_um"] = [float(soma[i]["VolumeX"]) * sx if i in soma and t.at[i, "HasSoma"] else np.nan for i in ids]
    t["SomaY_um"] = [float(soma[i]["VolumeY"]) * sy if i in soma and t.at[i, "HasSoma"] else np.nan for i in ids]
    t["SomaZ_um"] = [float(soma[i]["Z"]) * sz if i in soma and t.at[i, "HasSoma"] else np.nan for i in ids]
    depth = np.full(len(ids), np.nan)
    if s.boundaries is not None:
        have = [k for k, i in enumerate(ids) if i in soma and t.at[i, "HasSoma"]
                and soma[i].get("X") is not None and soma[i].get("Y") is not None]
        if have:
            pts = np.array([[float(soma[ids[k]]["X"]) * sx, float(soma[ids[k]]["Y"]) * sy,
                             float(soma[ids[k]]["Z"]) * sz] for k in have], dtype=float)
            with contextlib.suppress(ValueError, IndexError):   # a fit that cannot be evaluated there
                depth[have] = np.asarray(s.boundaries.micron2ipl(pts), dtype=float) * 100.0
    t["SomaIPLDepth_pct"] = depth
    t["SomaLayer"] = [layer_of(d, has, s.boundaries is not None)
                      for d, has in zip(depth, t["HasSoma"], strict=True)]

    # Where in the volume, as numbers; Edge and Region come with the query's margin (place()).
    ext = s.extent
    if ext:
        gx = np.fmin(x0 - ext["x0"] * sx, ext["x1"] * sx - x1)
        gy = np.fmin(y0 - ext["y0"] * sy, ext["y1"] * sy - y1)
        # np.maximum keeps a cell with no annotations' gaps missing (np.fmax would make them 0: cut off).
        t["EdgeGap_um"] = np.maximum(0.0, np.fmin(gx, gy))
        t["ZEdgeGap_um"] = np.maximum(0.0, np.fmin(t["ZFirst"] - ext["z0"], ext["z1"] - t["ZLast"]) * sz)
        cx, cy = (ext["x0"] + ext["x1"]) / 2 * sx, (ext["y0"] + ext["y1"]) / 2 * sy
        hx, hy = max((ext["x1"] - ext["x0"]) / 2 * sx, 1e-9), max((ext["y1"] - ext["y0"]) / 2 * sy, 1e-9)
        px = np.where(np.isnan(t["SomaX_um"]), (x0 + x1) / 2, t["SomaX_um"])
        py = np.where(np.isnan(t["SomaY_um"]), (y0 + y1) / 2, t["SomaY_um"])
        t["CenterOffset"] = np.clip(np.fmax(np.abs(px - cx) / hx, np.abs(py - cy) / hy), 0.0, 1.0)
    else:
        t["EdgeGap_um"] = t["ZEdgeGap_um"] = t["CenterOffset"] = np.nan

    # Child structures and partners.
    kids: dict[int, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for r in s.children:
        if (pid := _int(r.get("ParentID"))) is not None:
            kids[pid][side_of_type(r.get("TypeID"))] += _int(r.get("n")) or 0
    for key, side in (("Inputs", "input"), ("Outputs", "output"), ("GapJunctions", "gap"),
                      ("GlialContacts", "glial"), ("OtherChildren", "other")):
        t[key] = [kids[i][side] if i in kids else 0 for i in ids]
    t["Synapses"] = t["Inputs"] + t["Outputs"] + t["GapJunctions"]
    partners, ins, outs = defaultdict(set), defaultdict(set), defaultdict(set)
    for r in s.partners:
        a, b = _int(r.get("SourceParent")), _int(r.get("TargetParent"))
        if a is None or b is None or a == b:
            continue
        if side_of_type(r.get("SourceType")) == "glial" or side_of_type(r.get("TargetType")) == "glial":
            continue   # a glial contact joins no partners (composition.link_sides)
        partners[a].add(b)
        partners[b].add(a)
        if side_of_type(r.get("SourceType")) == "output":
            outs[a].add(b)
        if side_of_type(r.get("TargetType")) == "input":
            ins[b].add(a)
    t["Partners"] = [len(partners.get(i, ())) for i in ids]
    t["InputPartners"] = [len(ins.get(i, ())) for i in ids]
    t["OutputPartners"] = [len(outs.get(i, ())) for i in ids]

    _score(t)   # no SEGMENTATION_ONLY column: a Viking table says nothing of webKnossos
    return t.reset_index()


def layer_of(depth_pct, has_soma: bool, has_boundaries: bool) -> str:
    """The layer a soma lies in by its IPL depth: INL above 0 %, GCL past 100 %."""
    if not has_soma:
        return "no soma"
    if not has_boundaries:
        return "no markers"
    if depth_pct is None or not np.isfinite(depth_pct):
        return "outside markers"
    return "INL" if depth_pct < 0 else "GCL" if depth_pct > 100 else "IPL"


def _score(t: pd.DataFrame) -> None:
    """The proxy score and the label's averages, in place (see :data:`SCORE_TEXT`)."""
    keys = t["Label"].map(label_key)
    cells = t["TypeID"] == int(VikingStructureTypes.Cell)
    with_soma = cells & t["HasSoma"]
    measures = {"Annotations": "Annotations", "Sections": "Sections", "EndMarks": "EndMarks"}
    volume_ref = {m: float(t.loc[with_soma, c].quantile(PEER_QUANTILE)) if with_soma.any() else np.nan
                  for m, c in measures.items()}
    volume_n = int(with_soma.sum())
    label_ref: dict[str, dict[str, float]] = {}
    peers = t[with_soma].groupby(keys[with_soma])
    for key, group in peers:
        if key and len(group) >= MIN_PEERS:
            label_ref[key] = {"n": len(group), **{m: float(group[c].quantile(PEER_QUANTILE)) for m, c in measures.items()}}

    def part(value, ref) -> float:
        if not np.isfinite(ref) or ref <= 0:
            return SCORE_PART if value > 0 else 0.0
        return SCORE_PART * min(1.0, float(value) / ref)

    scores, basis = [], []
    for i, key in zip(t.index, keys, strict=True):
        ref = label_ref.get(key)
        refs = ref if ref else volume_ref
        basis.append(f"label ({ref['n']} cells)" if ref else f"volume ({volume_n} cells)")
        pieces = int(t.at[i, "Pieces"])
        total = (SCORE_PART if t.at[i, "HasSoma"] else 0.0) + (SCORE_PART / pieces if pieces > 0 else 0.0)
        for m in measures:
            total += part(t.at[i, m], refs[m])
        scores.append(round(total, 1) if t.at[i, "Annotations"] > 0 else 0.0)
    t["Score"] = scores
    t["ScoreBasis"] = basis
    t["Likely_pct"] = t["Score"]
    t["RankedBy"] = RANKED_BY_VIKING
    by_label = t.groupby(keys)
    t["LabelCells"] = by_label["ID"].transform("count") if "ID" in t.columns else by_label["Score"].transform("count")
    t["LabelMeanScore"] = by_label["Score"].transform("mean").round(1)
    median_n = by_label["Annotations"].transform("median")
    with np.errstate(divide="ignore", invalid="ignore"):
        t["Annotations_vs_label_pct"] = np.where(median_n > 0, (100.0 * t["Annotations"] / median_n).round(0), np.nan)
    blank = keys == ""
    t.loc[blank, ["LabelCells", "LabelMeanScore", "Annotations_vs_label_pct"]] = np.nan


def place(t: pd.DataFrame, edge_margin_um: float) -> pd.DataFrame:
    """``Edge`` and ``Region`` by ``edge_margin_um``: cut off when marked Off Edge or its box
    lies within the margin of the volume's (in X/Y, or in Z by the sections), else whole;
    the center third, the middle third or the periphery of the volume's X/Y extent."""
    t = t.copy()
    near = (t["EdgeGap_um"] <= edge_margin_um) | (t["ZEdgeGap_um"] <= edge_margin_um)
    t["Edge"] = np.where((t["OffEdgeMarks"] > 0) | near.fillna(False), "cut off", "whole")
    off = t["CenterOffset"]
    t["Region"] = np.select([off.isna(), off < 1 / 3, off < 2 / 3], ["", "center", "middle"], "periphery")
    return t


# -- the query -------------------------------------------------------------------------------


class QueryError(ValueError):
    """A query that cannot be run as written (a column that does not exist, a bad pattern)."""


#: Label and notes matching modes.
TEXT_MODES = ("contains", "exact", "words", "regex", "labeled", "unlabeled")
#: The most rows a query returns (the count is of all it found).
MAX_ROWS = 20_000


@dataclass
class QueryResult:
    rows: pd.DataFrame
    matched: int
    total: int
    summary: pd.DataFrame
    per_volume: list[dict[str, Any]]


def _text_mask(values: pd.Series, spec: Mapping[str, Any] | None, what: str) -> pd.Series:
    if not spec:
        return pd.Series(True, index=values.index)
    mode = str(spec.get("mode") or "contains")
    text = str(spec.get("text") or "")
    if mode not in TEXT_MODES:
        raise QueryError(f"{what}: mode must be one of {', '.join(TEXT_MODES)}")
    case = bool(spec.get("case"))
    vals = values.fillna("").astype(str)
    if mode == "labeled":
        mask = vals.str.strip() != ""
    elif mode == "unlabeled":
        mask = vals.str.strip() == ""
    elif not text.strip():
        return pd.Series(True, index=values.index)
    elif mode == "regex":
        if len(text) > 200:
            raise QueryError(f"{what}: a pattern of at most 200 characters")
        try:
            pattern = re.compile(text, 0 if case else re.IGNORECASE)
        except re.error as exc:
            raise QueryError(f"{what}: not a regular expression ({exc})") from exc
        mask = vals.map(lambda v: bool(pattern.search(v)))
    else:
        norm = (lambda v: " ".join(v.split())) if case else (lambda v: " ".join(v.split()).lower())
        hay = vals.map(norm)
        if mode == "exact":
            mask = hay == norm(text)
        elif mode == "words":   # any of several, comma-separated
            needles = [norm(w) for w in text.split(",") if w.strip()]
            mask = hay.map(lambda v: any(n in v for n in needles))
        else:
            mask = hay.str.contains(norm(text), regex=False)
    return ~mask if spec.get("negate") else mask


def _as_time(value, what: str):
    if value in (None, ""):
        return None
    try:
        stamp = pd.Timestamp(value)
    except (TypeError, ValueError) as exc:
        raise QueryError(f"{what}: not a date ({value!r})") from exc
    return stamp.tz_localize("UTC") if stamp.tzinfo is None else stamp.tz_convert("UTC")


def _check_column(key: str) -> Column:
    column = _BY_KEY.get(key)
    if column is None:
        raise QueryError(f"No column {key!r}")
    return column


def run_query(tables: Sequence[pd.DataFrame], query: Mapping[str, Any]) -> QueryResult:
    """The rows of ``tables`` (one per volume, from :func:`survey_table`) that ``query`` finds.

    Every key is optional::

        types        [TypeID, ...]          default [1] (cells); [] for every type
        ids          [ID, ...]              only these IDs (in every volume chosen)
        label        {text, mode, negate, case}   mode: contains, exact, words (any of a
                                            comma-separated list), regex, labeled, unlabeled
        notes        {text, mode, negate, case}
        annotator    text                   anyone in its annotator list, case ignored
        ranges       {column: [min, max]}   either may be null; dates as ISO text
        percentiles  {column: [min, max]}   0-100, within its volume among the types chosen
        choices      {column: [value, ...]} for Volume, Type, Edge, Region, SomaLayer, HasSoma, Verified
        edge_margin_um  number              default 2
        near         {source, id, within_um, in, soma, field, field_margin_um}: the cells of the
                                            reference cell's volume placed against it (the tables
                                            must carry :func:`with_near`'s columns); ``soma``: its
                                            soma within ``within_um`` of the reference's, ``in`` xy
                                            (across the retina, the default) or 3d; ``field``: its
                                            soma inside the reference's field, or within
                                            ``field_margin_um`` of it
        complete     bool                   Mostly complete cells: only the rows :func:`complete_mask`
                                            passes (:data:`COMPLETE_TEXT`), Likely complete first
        sort         [{column, desc}]       default Score, then Annotations, highest first; with
                                            near, Distance, nearest first; with complete, Likely
                                            complete, then Cell volume, then Annotations
        limit        rows returned          default and most MAX_ROWS
    """
    margin = float(query.get("edge_margin_um", 2.0) or 0.0)
    if not math.isfinite(margin) or margin < 0:
        raise QueryError("edge_margin_um: a distance of 0 or more")
    frames = [place(t, margin) for t in tables if t is not None and not t.empty]
    # Nothing to search (a segmentation with no cell traced and no survey): no row, every column.
    empty = ["ID", "Volume", "Source", "TypeID", *(c.key for c in COLUMNS if c.key not in ("ID", "Volume", "Source"))]
    t = pd.concat(frames, ignore_index=True) if frames else pd.DataFrame(columns=empty)
    if "Likely_pct" not in t:   # a table built before Likely complete: its score
        t["Likely_pct"] = t.get("Score", np.nan)
    for key in CONFIDENCE_KEYS:   # a table no marks were joined to: blank
        if key not in t:
            t[key] = np.nan if key.endswith("_pct") else ""
    for c in NEAR_COLUMNS:   # a table searched with no reference: its Near cell columns blank
        if c.key not in t and c.key not in SEGMENTATION_ONLY:
            t[c.key] = None if c.kind == "bool" else np.nan
    types = query.get("types", [int(VikingStructureTypes.Cell)])
    if types:
        t = t[t["TypeID"].isin([int(x) for x in types])]
    total = len(t)
    per_volume_total = t.groupby("Volume").size().to_dict() if total else {}
    near = query.get("near") or None
    if near:
        source, ref = str(near["source"]), int(near["id"])
        t = t[(t["Source"] == source) & (t["ID"] != ref)]
        total = len(t)
        per_volume_total = t.groupby("Volume").size().to_dict() if total else {}
    mask = pd.Series(True, index=t.index)
    if near:
        mask &= _near_mask(t, near)
    if query.get("complete"):
        mask &= complete_mask(t)
    if query.get("ids"):
        mask &= t["ID"].isin([int(x) for x in query["ids"]])
    mask &= _text_mask(t["Label"], query.get("label"), "Label")
    mask &= _text_mask(t["Notes"], query.get("notes"), "Notes")
    who = str(query.get("annotator") or "").strip().lower()
    if who:
        mask &= t["AnnotatorList"].str.lower().str.contains(who, regex=False) | \
            t["Creator"].str.lower().str.contains(who, regex=False)
    for key, bounds in (query.get("ranges") or {}).items():
        column = _check_column(key)
        lo, hi = (list(bounds) + [None, None])[:2]
        if column.kind == "date":
            values = pd.to_datetime(t[key], utc=True, errors="coerce")
            lo, hi = _as_time(lo, key), _as_time(hi, key)
        elif column.key in _NUMERIC:
            values = pd.to_numeric(t[key], errors="coerce")
        else:
            raise QueryError(f"{column.label}: no range on a {column.kind} column")
        if lo is not None:
            mask &= values >= (lo if column.kind == "date" else float(lo))
        if hi is not None:
            mask &= values <= (hi if column.kind == "date" else float(hi))
    for key, bounds in (query.get("percentiles") or {}).items():
        column = _check_column(key)
        if column.key not in _NUMERIC:
            raise QueryError(f"{column.label}: percentiles of numbers only")
        lo, hi = (list(bounds) + [None, None])[:2]
        pct = t.groupby("Volume")[key].rank(pct=True) * 100.0
        if lo is not None:
            mask &= pct >= float(lo)
        if hi is not None:
            mask &= pct <= float(hi)
    for key, values in (query.get("choices") or {}).items():
        column = _check_column(key)
        if column.kind not in ("cat", "bool"):
            raise QueryError(f"{column.label}: choices of a category only")
        if values:
            wanted = [bool(v) if column.kind == "bool" else str(v) for v in values]
            mask &= t[key].isin(wanted)
    found = t[mask]
    nearest = [{"column": "Distance_um", "desc": False}]
    if near and near.get("closest"):   # every cell that comes close has an approach; not every one a soma
        nearest = [{"column": "Closest_um", "desc": False}, *nearest]
    likely = [{"column": "Likely_pct", "desc": True}, {"column": "CellVolume_um3", "desc": True},
              {"column": "Annotations", "desc": True}]
    sort = query.get("sort") or (nearest if near else likely if query.get("complete") else
                                 [{"column": "Score", "desc": True}, {"column": "Annotations", "desc": True}])
    by, ascending = [], []
    for s in sort:
        _check_column(str(s.get("column")))
        by.append(str(s["column"]))
        ascending.append(not s.get("desc", False))
    for key in by:   # a column no table of this search has (Cell volume with Viking's alone): blank
        if key not in found:
            found = found.assign(**{key: np.nan})
    if by:
        found = found.sort_values(by, ascending=ascending, na_position="last", kind="mergesort")
    limit = int(query.get("limit") or MAX_ROWS)
    per_volume = [{"volume": v, "cells": int(n), "matched": int((found["Volume"] == v).sum())}
                  for v, n in per_volume_total.items()]
    return QueryResult(rows=found.head(max(0, min(limit, MAX_ROWS))), matched=len(found), total=total,
                       summary=label_summary(found), per_volume=per_volume)


#: The measures :func:`label_summary` averages.
SUMMARY_MEASURES = ("Score", "Annotations", "Sections", "ClosedCurve_pct", "Pieces", "Soma_um", "Width_um",
                    "Synapses", "Partners", "DaysSinceEdit", "ExactScore_pct", "CableLength_um")


def label_summary(rows: pd.DataFrame) -> pd.DataFrame:
    """Per volume and label: how many of the rows, the share with a soma and cut off, and the
    mean of each of :data:`SUMMARY_MEASURES`; most cells first."""
    columns = ["Volume", "Label", "Cells", "WithSoma_pct", "CutOff_pct",
               *[f"Mean{m}" for m in SUMMARY_MEASURES]]
    if rows.empty:
        return pd.DataFrame(columns=columns)
    frame = rows.assign(_key=rows["Label"].map(label_key))
    out = []
    for (volume, _), group in frame.groupby(["Volume", "_key"], sort=False):
        label = group["Label"].mode().iat[0] if (group["Label"] != "").any() else ""
        row = {"Volume": volume, "Label": label or "(no label)", "Cells": len(group),
               # A webKnossos cell not traced here has no answer (None): left out of the share.
               "WithSoma_pct": round(100.0 * float(group["HasSoma"].map(
                   lambda v: np.nan if v is None or (isinstance(v, float) and math.isnan(v)) else float(bool(v))
               ).mean()), 1),
               "CutOff_pct": round(100.0 * float((group["Edge"] == "cut off").mean()), 1)
               if "Edge" in group else np.nan}
        for m in SUMMARY_MEASURES:   # a measure exactly only of the rows measured; none, blank
            row[f"Mean{m}"] = round(float(pd.to_numeric(group[m], errors="coerce").mean()), 2) \
                if m in group else np.nan
        out.append(row)
    return pd.DataFrame(out, columns=columns).sort_values(["Cells", "Volume", "Label"], ascending=[False, True, True],
                                                          kind="mergesort").reset_index(drop=True)


# -- files -------------------------------------------------------------------------------------

def _ordered(rows: pd.DataFrame, columns: Iterable[str] | None) -> pd.DataFrame:
    keys = [c for c in (columns or [c.key for c in COLUMNS]) if c in rows.columns]
    for must in ("ID", "Source", "Volume"):
        if must not in keys and must in rows.columns:
            keys.insert(0, must)   # an ID always travels with its volume
    return rows[keys]


def to_csv(rows: pd.DataFrame, columns: Iterable[str] | None = None) -> str:
    """The rows as CSV, every column (or ``columns``), the volume beside every ID."""
    return _ordered(rows, columns).to_csv(index=False)


def to_xlsx(result: QueryResult, *, columns: Iterable[str] | None = None,
            made: Sequence[tuple[str, str]] = ()) -> bytes:
    """Cells, By label and About sheets."""
    buffer = io.BytesIO()
    about = pd.DataFrame([*made, ("Found", f"{result.matched} of {result.total}"), ("Score formula", SCORE_TEXT), ("Exact score formula", EXACT_SCORE_TEXT),
                          *[(c.label, f"{c.help}{f' ({c.unit})' if c.unit else ''}") for c in COLUMNS
                            if c.key not in SEGMENTATION_ONLY or c.key in result.rows.columns]],
                         columns=["Item", "Value"])
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        _ordered(result.rows, columns).to_excel(writer, sheet_name="Cells", index=False)
        result.summary.to_excel(writer, sheet_name="By label", index=False)
        about.to_excel(writer, sheet_name="About", index=False)
    return buffer.getvalue()


def rows_json(rows: pd.DataFrame, columns: Iterable[str] | None = None) -> list[list[Any]]:
    """The rows as lists in the order of ``columns``, NaN as null: what the panel draws."""
    frame = _ordered(rows, columns)
    out: list[list[Any]] = []
    for values in frame.itertuples(index=False, name=None):
        row = []
        for v in values:
            if isinstance(v, (np.floating, float)):
                row.append(None if not math.isfinite(float(v)) else round(float(v), 3))
            elif isinstance(v, np.integer):
                row.append(int(v))
            elif isinstance(v, np.bool_):
                row.append(bool(v))
            else:
                row.append(v)
        out.append(row)
    return out


def complete_mask(t: pd.DataFrame) -> pd.Series:
    """The rows Mostly complete cells keeps (:data:`COMPLETE_TEXT`): a Viking cell by its annotations, a
    webKnossos segment by its cell survey (a row with no survey score never passes)."""
    ranked = t["RankedBy"] if "RankedBy" in t else pd.Series("", index=t.index)

    def num(key: str) -> pd.Series:
        return pd.to_numeric(t[key], errors="coerce") if key in t else pd.Series(np.nan, index=t.index)

    soma = t["HasSoma"].fillna(False).astype(bool) if "HasSoma" in t else pd.Series(False, index=t.index)
    viking = (ranked == RANKED_BY_VIKING) & soma & (num("Score") >= COMPLETE_MIN_SCORE) \
        & (num("Pieces") <= COMPLETE_MAX_PIECES) & (num("Annotations") >= COMPLETE_MIN_ANNOTATIONS)
    survey = (ranked == RANKED_BY_SURVEY) & soma & (num("Likely_pct") >= COMPLETE_MIN_WHOLE) \
        & (num("CoreSpan_um") <= CORE_SPAN_MAX_UM)
    return (viking | survey).fillna(False)


#: The keys a query may have.
QUERY_KEYS = frozenset({"types", "ids", "label", "notes", "annotator", "ranges", "percentiles", "choices",
                        "edge_margin_um", "near", "sort", "limit", "complete"})
NEAR_KEYS_ALLOWED = frozenset({"source", "id", "within_um", "in", "soma", "field", "field_margin_um",
                               "closest", "closest_um", "min_um3"})


def check_query(query: Mapping[str, Any]) -> None:
    """Raise :class:`QueryError` for what :func:`run_query` would refuse, without any data."""
    if not isinstance(query, Mapping):
        raise QueryError("A query is an object")
    unknown = set(query) - QUERY_KEYS
    if unknown:
        raise QueryError(f"Unknown query field(s): {', '.join(sorted(unknown))}")
    empty = pd.Series([], dtype=object)
    _text_mask(empty, query.get("label"), "Label")
    _text_mask(empty, query.get("notes"), "Notes")
    for name in ("ranges", "percentiles", "choices"):
        part = query.get(name) or {}
        if not isinstance(part, Mapping):
            raise QueryError(f"{name}: an object of column: values")
        for key, value in part.items():
            column = _check_column(str(key))
            if name == "choices":
                if column.kind not in ("cat", "bool"):
                    raise QueryError(f"{column.label}: choices of a category only")
                continue
            if not isinstance(value, (list, tuple)) or len(value) > 2:
                raise QueryError(f"{column.label}: [min, max]")
            if column.kind == "date" and name == "ranges":
                for v in value:
                    _as_time(v, column.label)
            elif column.key not in _NUMERIC:
                raise QueryError(f"{column.label}: {name} of numbers only")
            else:
                for v in value:
                    if v is not None and not (isinstance(v, (int, float)) and math.isfinite(float(v))):
                        raise QueryError(f"{column.label}: {v!r} is not a number")
    for s in query.get("sort") or []:
        if not isinstance(s, Mapping):
            raise QueryError("sort: [{column, desc}]")
        _check_column(str(s.get("column")))
    margin = query.get("edge_margin_um", 2.0)
    if margin is not None and (not isinstance(margin, (int, float)) or not math.isfinite(float(margin))
                               or float(margin) < 0):
        raise QueryError("edge_margin_um: a distance of 0 or more")
    if query.get("near") is not None:
        check_near(query["near"])
    if not isinstance(query.get("complete", False), bool):
        raise QueryError("complete: true or false (Mostly complete cells)")
    if query.get("complete") and query.get("near"):
        raise QueryError("Mostly complete cells searches whole volumes: it cannot be combined with Near a cell")


def check_near(near: Any) -> None:
    """Raise :class:`QueryError` for a ``near`` a query may not have."""
    if not isinstance(near, Mapping):
        raise QueryError("near: an object {source, id, within_um, in, soma, field, field_margin_um, closest, "
                         "closest_um}")
    unknown = set(near) - NEAR_KEYS_ALLOWED
    if unknown:
        raise QueryError(f"near: unknown field(s) {', '.join(sorted(unknown))}")
    if not str(near.get("source") or "").strip():
        raise QueryError("near: the reference cell's volume (an ID is numbered per volume)")
    try:
        if int(near.get("id") or 0) <= 0:
            raise ValueError
    except (TypeError, ValueError):
        raise QueryError("near: the reference cell's Structure ID, a whole number") from None
    if near.get("in", "xy") not in ("xy", "3d"):
        raise QueryError("near: in is xy (across the retina) or 3d")
    for key in ("within_um", "field_margin_um", "min_um3"):
        v = near.get(key)
        if v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(float(v))):
            raise QueryError(f"near: {key} is a number of µm")
    if near.get("within_um") is not None and float(near["within_um"]) < 0:
        raise QueryError("near: within_um is 0 or more")
    if near.get("min_um3") is not None and float(near["min_um3"]) < 0:
        raise QueryError("near: min_um3 is 0 or more")
    if near.get("closest"):
        v = near.get("closest_um")
        if v is None or isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(float(v)):
            raise QueryError("near: closest_um, the closest approach to search for, is a number of µm")
        if not 0 <= float(v) <= CLOSEST_MAX_UM:
            raise QueryError(f"near: closest_um is 0 to {CLOSEST_MAX_UM:g} µm")


def _near_mask(t: pd.DataFrame, near: Mapping[str, Any]) -> pd.Series:
    mask = pd.Series(True, index=t.index)
    if near.get("soma", True) and near.get("within_um") is not None:
        mask &= pd.to_numeric(t["Distance_um"], errors="coerce") <= float(near["within_um"])
    if near.get("field"):
        gap = pd.to_numeric(t["FieldGap_um"], errors="coerce")
        mask &= gap <= float(near.get("field_margin_um") or 0.0)
    if near.get("closest"):
        mask &= pd.to_numeric(t["Closest_um"], errors="coerce") <= float(near["closest_um"])
    return mask


# -- Measure exactly (2.184.0) -----------------------------------------------------------------

#: The most cells one run of Measure exactly measures (James's choice: up to 500).
MEASURE_MAX = 500
#: Cells measured at once (James's choice: 2, gentle on Viking).
MEASURE_WORKERS = 2
#: Seconds per cell, one at a time, before any run has been timed: loading with live registration
#: took 0.3 to 1.9 s and the skeleton check up to 2 s (Inferior c4983, c943, c1178, 2026-12-17).
MEASURE_SECONDS = (1.0, 4.0)
#: The skeleton check's kinds counted as problems (the Skeleton check's Viking kinds a person fixes).
PROBLEM_KINDS = {"loop": "Loops", "jump": "Jumps", "hairpin": "Hairpins", "spike": "Spikes"}


def measure_cell(neuron, boundaries=None, *, now: datetime | None = None) -> dict[str, Any]:
    """The :data:`MEASURED_COLUMNS` of one loaded cell.

    Tips from :func:`sbfsem.analysis.completeness.tips`; cable length and the problems from
    :func:`sbfsem.analysis.skeleton_check.check_skeleton`; the arbor's depth from ``boundaries``
    (``IPLBoundaries``, None for a volume without markers) at every annotation narrower than 80 %
    of the soma's radius when it has a soma (the stratification card's rule), read in the frame the
    cell was loaded in, as that card reads it; the field from
    :func:`sbfsem.analysis.branches.field_shape`.
    """
    from .branches import field_shape
    from .completeness import tips
    from .skeleton_check import check_skeleton

    out: dict[str, Any] = {"Measured": True}
    ends = tips(neuron)
    terminal, off_edge, open_ = (int(ends.counts.get(k, 0)) for k in ("Terminal", "OffEdge", "open"))
    out.update(Tips=int(ends.n), TipsTerminal=terminal, TipsOffEdge=off_edge, TipsOpen=open_,
               ExactScore_pct=round(100.0 * (terminal + off_edge) / ends.n, 2) if ends.n else np.nan)
    check = check_skeleton(neuron)
    counts = check.counts()
    for kind, key in PROBLEM_KINDS.items():
        out[key] = int(counts.get(kind, 0))
    out["SkeletonProblems"] = int(sum(out[k] for k in PROBLEM_KINDS.values()))
    out["CableLength_um"] = round(float(check.summary.get("total_length_um", np.nan)), 3)
    nodes = neuron.get_cell_nodes()
    depth = np.array([], dtype=float)
    if boundaries is not None and len(nodes):
        radius = nodes["Rum"].to_numpy(dtype=float)
        widest = float(np.nanmax(radius)) if len(radius) else 0.0
        keep = radius <= 0.8 * widest if 2.0 * widest >= MIN_SOMA_UM else np.ones(len(radius), dtype=bool)
        xyz = nodes.loc[keep, ["Xum", "Yum", "Zum"]].to_numpy(dtype=float)
        if len(xyz):
            with contextlib.suppress(ValueError, IndexError):   # a fit that cannot be evaluated there
                depth = np.asarray(boundaries.micron2ipl(xyz), dtype=float) * 100.0
    depth = depth[np.isfinite(depth)]
    out["ArborDepth_pct"] = round(float(np.median(depth)), 2) if len(depth) else np.nan
    out["ArborSpread_pct"] = round(float(np.subtract(*np.percentile(depth, [75, 25]))), 2) if len(depth) else np.nan
    out["FieldArea_um2"] = round(float(field_shape(neuron)["area_um2"]), 3) if len(nodes) >= 3 else np.nan
    out["MeasuredAt"] = (now or datetime.now(UTC)).isoformat(timespec="seconds")
    return out


def with_measures(table: pd.DataFrame, measured: Mapping[int, Mapping[str, Any]]) -> pd.DataFrame:
    """``table`` with every :data:`MEASURED_COLUMNS` column, filled for the IDs in ``measured``
    (blank, and Measured no, for the rest)."""
    t = table.copy()
    ids = t["ID"].astype(int) if "ID" in t else pd.Series([], dtype=int)
    for column in MEASURED_COLUMNS:
        if column.kind == "bool":
            t[column.key] = [bool(measured.get(int(i), {}).get(column.key, False)) for i in ids]
        elif column.kind in ("text", "date", "cat"):
            t[column.key] = [measured.get(int(i), {}).get(column.key) for i in ids]
        else:
            t[column.key] = pd.to_numeric(pd.Series([measured.get(int(i), {}).get(column.key, np.nan) for i in ids],
                                                    index=t.index, dtype=object), errors="coerce")
    return t


def measure_estimate(n: int, seconds_per_cell: tuple[float, float] = MEASURE_SECONDS,
                     workers: int = MEASURE_WORKERS) -> tuple[float, float]:
    """How long measuring ``n`` cells takes, ``workers`` at a time: low and high, seconds."""
    w = max(1, int(workers))
    return (n * seconds_per_cell[0] / w, n * seconds_per_cell[1] / w)



# -- Near cell (Advanced Find, 2.190.0) -----------------------------------------------------------


def somata_of(survey: Survey) -> pd.DataFrame:
    """Each structure's soma as :func:`survey_table` finds it (its widest annotation, at least
    :data:`~sbfsem.analysis.soma.MIN_SOMA_UM` across): ``ID``, the section's ``X``/``Y``
    (pixels, the frame the section transforms map), the stored ``VolumeX``/``VolumeY`` (pixels),
    ``Z`` (section) and ``Radius`` (pixels)."""
    sx = float(survey.scale_nm[0]) / 1000.0
    soma: dict[int, dict[str, Any]] = {}
    for r in survey.wide:
        pid = _int(r.get("ParentID"))
        if pid is None or r.get("Radius") is None:
            continue
        if pid not in soma or float(r["Radius"]) > float(soma[pid]["Radius"]):
            soma[pid] = r
    rows = [{"ID": pid, "X": r.get("X"), "Y": r.get("Y"), "VolumeX": r.get("VolumeX"), "VolumeY": r.get("VolumeY"),
             "Z": r.get("Z"), "Radius": float(r["Radius"])}
            for pid, r in soma.items() if 2.0 * float(r["Radius"]) * sx >= MIN_SOMA_UM]
    frame = pd.DataFrame(rows, columns=["ID", "X", "Y", "VolumeX", "VolumeY", "Z", "Radius"])
    for key in ("X", "Y", "VolumeX", "VolumeY", "Z"):
        frame[key] = pd.to_numeric(frame[key], errors="coerce")
    return frame


@dataclass
class NearRef:
    """What :func:`with_near` places the cells of one volume against.

    ``somata``: ``ID``, ``X_um``, ``Y_um``, ``Z_um`` for every soma of the volume, in one frame;
    ``field_xy``: the reference cell's field (the convex hull of its annotations in X/Y, µm, in
    the same frame), or None; ``partners``: the volume's ``survey_partners`` rows."""

    source: str
    id: int
    somata: pd.DataFrame
    field_xy: np.ndarray | None = None
    partners: Sequence[Mapping[str, Any]] = ()
    #: The frame the positions are in, in words (the answer says it).
    frame: str = ""
    #: Closest approach (:func:`closest_approach`'s answer), or None when not asked, and what was
    #: asked of Viking for it (cells, annotations, seconds, kept), which the answer says.
    closest: pd.DataFrame | None = None
    closest_about: Mapping[str, Any] | None = None


def field_gap(points: np.ndarray, hull: np.ndarray) -> np.ndarray:
    """Each point's distance to the edge of the convex polygon ``hull`` (its corners in order,
    either way round), negative inside; NaN for a point with NaN or a hull of under 3 corners."""
    pts = np.asarray(points, dtype=float).reshape(-1, 2)
    poly = np.asarray(hull, dtype=float).reshape(-1, 2)
    out = np.full(len(pts), np.nan)
    if len(poly) < 3 or not len(pts):
        return out
    a = poly
    b = np.roll(poly, -1, axis=0)
    ab = b - a                                                  # edges (m, 2)
    ap = pts[:, None, :] - a[None, :, :]                        # (n, m, 2)
    length2 = np.maximum((ab ** 2).sum(axis=1), 1e-24)
    t = np.clip((ap * ab[None]).sum(axis=2) / length2[None], 0.0, 1.0)
    nearest = a[None] + t[..., None] * ab[None]
    dist = np.sqrt(((pts[:, None, :] - nearest) ** 2).sum(axis=2)).min(axis=1)
    cross = ab[None, :, 0] * ap[..., 1] - ab[None, :, 1] * ap[..., 0]   # (n, m)
    area2 = float(np.sum(a[:, 0] * b[:, 1] - b[:, 0] * a[:, 1]))
    sign = 1.0 if area2 >= 0 else -1.0                          # counterclockwise: inside is left of every edge
    inside = np.all(sign * cross >= -1e-9, axis=1)
    ok = np.isfinite(pts).all(axis=1)
    out[ok] = np.where(inside[ok], -dist[ok], dist[ok])
    return out


def synapses_with(partners: Iterable[Mapping[str, Any]], ref: int) -> dict[int, dict[str, int]]:
    """Per cell, the links between it and the cell ``ref``: ``FromRef`` (``ref``'s outputs onto
    it), ``ToRef`` (its outputs onto ``ref``), ``GapWithRef`` and ``WithRef`` (every one, other
    kinds of link included).  A glial contact is no synapse (2.163.0) and is left out."""
    out: dict[int, dict[str, int]] = defaultdict(lambda: {"WithRef": 0, "FromRef": 0, "ToRef": 0, "GapWithRef": 0})
    for r in partners:
        a, b = _int(r.get("SourceParent")), _int(r.get("TargetParent"))
        if a is None or b is None or a == b or ref not in (a, b):
            continue
        st, tt = side_of_type(r.get("SourceType")), side_of_type(r.get("TargetType"))
        if "glial" in (st, tt):
            continue
        n = _int(r.get("n")) or 0
        other = b if a == ref else a
        row = out[other]
        row["WithRef"] += n
        if "gap" in (st, tt):
            row["GapWithRef"] += n
        elif a == ref and st == "output":
            row["FromRef"] += n
        elif b == ref and st == "output":
            row["ToRef"] += n
    return dict(out)


def with_near(table: pd.DataFrame, ref: NearRef, *, in_3d: bool = False) -> pd.DataFrame:
    """``table`` (one volume's) with every :data:`NEAR_COLUMNS` column filled against ``ref``.

    Raises :class:`QueryError` when ``ref`` is not a structure of the table.  A cell without a
    soma has no distance, no field gap and no rank; its synapses with the reference are counted.
    """
    t = table.copy()
    ids = t["ID"].astype(int).to_numpy()
    if ref.id not in set(ids.tolist()):
        raise QueryError(f"c{ref.id} is not a structure of {ref.source}")
    somata = ref.somata.set_index(ref.somata["ID"].astype(int))
    xyz = np.full((len(ids), 3), np.nan)
    have = np.isin(ids, somata.index.to_numpy())
    if have.any():
        xyz[have] = somata.loc[ids[have], ["X_um", "Y_um", "Z_um"]].to_numpy(dtype=float)
    me = somata.loc[ref.id, ["X_um", "Y_um", "Z_um"]].to_numpy(dtype=float) if ref.id in somata.index \
        else np.full(3, np.nan)
    d = xyz - me
    t["DistanceXY_um"] = np.round(np.hypot(d[:, 0], d[:, 1]), 3)
    t["Distance3D_um"] = np.round(np.sqrt((d ** 2).sum(axis=1)), 3)
    t["Distance_um"] = t["Distance3D_um"] if in_3d else t["DistanceXY_um"]
    others = t["ID"].astype(int) != ref.id
    rank = t["Distance_um"].where(others).rank(method="min")
    t["NearRank"] = rank
    if ref.field_xy is not None and len(ref.field_xy) >= 3:
        gap = field_gap(xyz[:, :2], ref.field_xy)
        t["FieldGap_um"] = np.round(gap, 3)
        t["InField"] = [bool(g <= 0) if np.isfinite(g) else None for g in gap]
    else:   # not asked: blank, not "no"
        t["FieldGap_um"] = np.nan
        t["InField"] = None
    depth = pd.to_numeric(t["SomaIPLDepth_pct"], errors="coerce") if "SomaIPLDepth_pct" in t else pd.Series(np.nan, index=t.index)
    mine = depth[t["ID"].astype(int) == ref.id]
    t["DepthFromRef_pct"] = (depth - float(mine.iat[0])).round(2) if len(mine) and np.isfinite(mine.iat[0]) else np.nan
    links = synapses_with(ref.partners, ref.id)
    for key in ("WithRef", "FromRef", "ToRef", "GapWithRef"):
        t[key] = [links.get(int(i), {}).get(key, 0) for i in ids]
    t["Closest_um"] = np.nan
    t["ClosestRank"] = np.nan
    t["ClosestLocation"] = np.nan
    t["ClosestRefLocation"] = np.nan
    if ref.closest is not None and not ref.closest.empty:
        found = ref.closest[ref.closest["ID"].astype(int) != ref.id].set_index("ID")
        at = pd.Index(ids)
        for key in ("Closest_um", "ClosestLocation", "ClosestRefLocation"):
            t[key] = found[key].reindex(at).to_numpy(dtype=float)
        t["ClosestRank"] = t["Closest_um"].rank(method="min")
    return t


#: The radius classes (µm, upper bounds) :func:`closest_approach` splits annotations into, so that
#: each pair search reaches only as far as its own widest annotations need.
_RADIUS_CLASSES = (0.5, 1.0, 2.0, 4.0, math.inf)


def _classes(radius: np.ndarray) -> list[np.ndarray]:
    out, low = [], -math.inf
    for high in _RADIUS_CLASSES:
        at = np.flatnonzero((radius > low) & (radius <= high)) if math.isfinite(low) else np.flatnonzero(radius <= high)
        if len(at):
            out.append(at)
        low = high
    return out


#: The tile, µm, :func:`reach_boxes` covers the ground around a reference cell's annotations with.
CLOSEST_TILE_UM = 10.0
#: Annotations at least this wide in radius, µm, are asked for once over the reference cell's whole
#: box (:func:`reach_boxes`' ``wide`` box): few, and they reach farther than the tiles grow.
CLOSEST_WIDE_UM = 2.5


def reach_boxes(xy_um: np.ndarray, z: np.ndarray, r_um: np.ndarray, reach_um: float, *,
                in_3d: bool, z_um: float, tile_um: float = CLOSEST_TILE_UM,
                wide_um: float = CLOSEST_WIDE_UM) -> tuple[list[tuple[float, float, float, float, int, int]],
                                                            tuple[float, float, float, float, int, int]]:
    """The boxes to ask Viking for every annotation that could come within ``reach_um`` of a
    reference cell's: ``xy_um`` its annotations' stored positions (µm), ``z`` their sections,
    ``r_um`` their radii.

    Each annotation covers the tiles within ``reach_um`` + its radius + ``wide_um`` of its
    center; a tile's sections are its annotations' ± ``reach_um`` (in 3-D; across the retina,
    every section, ``-1`` to ``10**9``).  Tiles in a row merge while their sections overlap.
    Returns the boxes ``(x0, x1, y0, y1, z0, z1)`` in µm and sections, and one ``wide`` box, the
    whole reach of the cell grown by ``reach_um`` + the widest of its radii + 50 µm, for the
    annotations ``wide_um`` or more in radius, which the tiles' growth does not cover."""
    pts = np.asarray(xy_um, dtype=float).reshape(-1, 2)
    zs = np.asarray(z, dtype=int).reshape(-1)
    rs = np.maximum(np.asarray(r_um, dtype=float).reshape(-1), 0.0)
    if not len(pts):
        return [], (0.0, 0.0, 0.0, 0.0, 0, 0)
    reach = float(reach_um)
    dz = int(math.ceil(reach / float(z_um))) if in_3d else 0
    tiles: dict[tuple[int, int], list[int]] = {}
    for (x, y), section, r in zip(pts, zs, rs, strict=True):
        grow = reach + r + wide_um
        for i in range(int(math.floor((x - grow) / tile_um)), int(math.floor((x + grow) / tile_um)) + 1):
            for j in range(int(math.floor((y - grow) / tile_um)), int(math.floor((y + grow) / tile_um)) + 1):
                span = tiles.setdefault((i, j), [int(section), int(section)])
                span[0] = min(span[0], int(section))
                span[1] = max(span[1], int(section))
    boxes: list[tuple[float, float, float, float, int, int]] = []
    rows: dict[int, list[tuple[int, int, int]]] = defaultdict(list)
    for (i, j), (lo, hi) in tiles.items():
        rows[j].append((i, lo, hi))
    for j in sorted(rows):
        run: list[int] | None = None
        for i, lo, hi in sorted(rows[j]):
            if run is not None and i == run[1] + 1 and (not in_3d or (lo <= run[3] + 2 * dz and hi >= run[2] - 2 * dz)):
                run = [run[0], i, min(run[2], lo), max(run[3], hi)]
                continue
            if run is not None:
                boxes.append(_tile_box(run, j, tile_um, dz, in_3d))
            run = [i, i, lo, hi]
        if run is not None:
            boxes.append(_tile_box(run, j, tile_um, dz, in_3d))
    grow = reach + float(rs.max()) + 50.0
    wide = (float(pts[:, 0].min() - grow), float(pts[:, 0].max() + grow), float(pts[:, 1].min() - grow),
            float(pts[:, 1].max() + grow), int(zs.min()) - dz if in_3d else -1, int(zs.max()) + dz if in_3d else 10 ** 9)
    return boxes, wide


def _tile_box(run: list[int], j: int, tile_um: float, dz: int, in_3d: bool) -> tuple[float, float, float, float, int, int]:
    return (run[0] * tile_um, (run[1] + 1) * tile_um, j * tile_um, (j + 1) * tile_um,
            run[2] - dz if in_3d else -1, run[3] + dz if in_3d else 10 ** 9)


def closest_approach(ref: pd.DataFrame, others: pd.DataFrame, reach_um: float, *,
                     in_3d: bool = False) -> pd.DataFrame:
    """Each structure of ``others`` that comes within ``reach_um`` of the reference cell's
    annotations ``ref``, and how close: the gap between the nearest two annotations' edges.

    Both frames hold one row per annotation: ``ID`` (its Location ID), ``X_um``, ``Y_um``,
    ``Z_um`` (one frame) and ``R_um``; ``others`` also ``ParentID``.  An annotation is a disc in
    its section's plane (CLAUDE.md ground rule 2), so two are ``max(0, dXY − r₁ − r₂)`` apart
    across the retina, and in 3-D that with their sections' depth apart, ``dZ``, added in
    quadrature.  0 where they overlap.  A traced outline is the disc of its stored radius, about the
    circle of its area: a long outline reaches past it.  Exact for every pair within ``reach_um``; a structure
    with none is not listed (it is farther than was searched).  Returns ``ID`` (the structure),
    ``Closest_um``, ``ClosestLocation`` (its annotation) and ``ClosestRefLocation`` (the
    reference cell's), nearest first."""
    from scipy.spatial import cKDTree

    empty = pd.DataFrame({"ID": pd.Series(dtype=int), "Closest_um": pd.Series(dtype=float),
                          "ClosestLocation": pd.Series(dtype=int), "ClosestRefLocation": pd.Series(dtype=int)})
    reach = float(reach_um)
    if ref.empty or others.empty or not math.isfinite(reach) or reach < 0:
        return empty

    def arrays(frame):
        xyz = frame[["X_um", "Y_um", "Z_um"]].to_numpy(dtype=float)
        r = frame["R_um"].to_numpy(dtype=float)
        ok = np.isfinite(xyz).all(axis=1) & np.isfinite(r)
        return xyz[ok], np.maximum(r[ok], 0.0), np.flatnonzero(ok)

    a_xyz, a_r, a_rows = arrays(ref)
    b_xyz, b_r, b_rows = arrays(others)
    if not len(a_xyz) or not len(b_xyz):
        return empty
    dims = 3 if in_3d else 2
    pair_a, pair_b, gaps = [], [], []
    for ai in _classes(a_r):
        tree_a = cKDTree(a_xyz[ai, :dims])
        for bi in _classes(b_r):
            # Two annotations within reach have centers no farther apart than this: dXY at most
            # reach + both radii, and dZ at most reach.
            far = reach + float(a_r[ai].max()) + float(b_r[bi].max())
            limit = math.hypot(far, reach) if in_3d else far
            pairs = tree_a.sparse_distance_matrix(cKDTree(b_xyz[bi, :dims]), limit, output_type="ndarray")
            if not len(pairs):
                continue
            ia, ib = ai[pairs["i"]], bi[pairs["j"]]
            d = b_xyz[ib] - a_xyz[ia]
            edge = np.maximum(np.hypot(d[:, 0], d[:, 1]) - a_r[ia] - b_r[ib], 0.0)
            gap = np.hypot(edge, d[:, 2]) if in_3d else edge
            keep = gap <= reach
            pair_a.append(ia[keep])
            pair_b.append(ib[keep])
            gaps.append(gap[keep])
    if not gaps or not sum(len(g) for g in gaps):
        return empty
    ia, ib, gap = np.concatenate(pair_a), np.concatenate(pair_b), np.concatenate(gaps)
    found = pd.DataFrame({
        "ID": others["ParentID"].to_numpy()[b_rows[ib]].astype(int),
        "Closest_um": gap,
        "ClosestLocation": others["ID"].to_numpy()[b_rows[ib]].astype(int),
        "ClosestRefLocation": ref["ID"].to_numpy()[a_rows[ia]].astype(int),
    })
    found = found.sort_values(["Closest_um", "ClosestLocation", "ClosestRefLocation"], kind="mergesort")
    found = found.drop_duplicates("ID", keep="first").reset_index(drop=True)
    found["Closest_um"] = found["Closest_um"].round(3)
    return found


def without_near(table: pd.DataFrame) -> pd.DataFrame:
    """``table`` with the :data:`NEAR_COLUMNS` columns, blank: a volume searched with no reference."""
    t = table.copy()
    for c in NEAR_COLUMNS:
        if c.key not in SEGMENTATION_ONLY:   # a segmentation's search adds its own
            t[c.key] = None if c.kind == "bool" else np.nan
    return t


# -- a segmentation's volume (webKnossos, 2.206.0) ----------------------------------------------
#
# James's request of 2026-12-18: the webKnossos volume in Advanced Find.  A segmentation has no
# list of its cells: webKnossos names none, and the dataset read here holds 16,138,739
# agglomerates under agglomerate_view_70, nearly all of them fragments (a bounding box asked of
# webKnossos takes about 7 ms a segment, its volume about 0.47 s; 2026-12-18).  So a webKnossos
# volume's table lists the cells traced on this server (every cell someone loaded) and the IDs a
# search names, each ID's box asked of webKnossos (:data:`SEGMENT_IDS_MAX` at most).

#: The columns only a segmentation's rows have: a Viking-only table, its files and the column list
#: of an account that may open no webKnossos volume leave them out (James: "only for me").
SEGMENTATION_ONLY = ("Traced", "CellVolume_um3", "NearVolume_um3", "Cut_pct", "CoreSpan_um")

#: The most IDs one search of a segmentation may name that are not traced here.
SEGMENT_IDS_MAX = 200

#: Why a segmentation's rows have no value in a column, by column: the page greys the field out
#: with these words, and a search naming one leaves the volume's rows out.
_NO_NAMES = "webKnossos names no cells: a segment has no label, notes or Verified flag"
_NO_HISTORY = "webKnossos keeps no edit history: a segment has no creator, dates or annotators"
_NO_MARKS = ("A segmentation has no Terminal or Off Edge marks and no labels to compare a cell with, which the "
             "completeness score is made of")
_NO_MARKERS = "The volume has no IPL boundary markers"
_NO_SYNAPSES = "The dataset has no synapses (no connectome file)"
_NEAR_SOMA = ("A segmentation lists no cells, so no soma can be placed against the reference cell's: Near a cell "
              "in a webKnossos volume finds the segments that come within reach of it, in 3-D")
_NEAR_FIELD = ("A segmentation's Near a cell reads the segmentation within reach of the cell, not across its whole "
               "field")
SEGMENTATION_UNAVAILABLE: dict[str, str] = {
    **dict.fromkeys(("Label", "Notes", "Verified"), _NO_NAMES),
    **dict.fromkeys(("Created", "Creator", "LastEdit", "DaysSinceEdit", "Annotators", "TopAnnotator", "AnnotatorList"), _NO_HISTORY),
    **dict.fromkeys(("Score", "ScoreBasis", "TerminalMarks", "OffEdgeMarks", "EndMarks", "LabelCells", "LabelMeanScore", "Annotations_vs_label_pct"), _NO_MARKS),
    **dict.fromkeys(("SomaLayer", "SomaIPLDepth_pct"), _NO_MARKERS),
    **dict.fromkeys(("Synapses", "Inputs", "Outputs", "GapJunctions", "GlialContacts", "OtherChildren", "Partners", "InputPartners", "OutputPartners"), _NO_SYNAPSES),
    **{c.key: ("Measure exactly reads the tips, marks and skeleton people drew in Viking; a webKnossos cell's "
               "outlines are traced from the segmentation") for c in MEASURED_COLUMNS},
    **dict.fromkeys(("Distance_um", "DistanceXY_um", "Distance3D_um", "NearRank"), _NEAR_SOMA),
    **dict.fromkeys(("InField", "FieldGap_um"), _NEAR_FIELD),
    "DepthFromRef_pct": _NO_MARKERS,
    **dict.fromkeys(("WithRef", "FromRef", "ToRef", "GapWithRef"), _NO_SYNAPSES),
    **dict.fromkeys(("ClosestLocation", "ClosestRefLocation"), "A segmentation has no annotations: a segment has no "
                    "Location IDs"),
}
#: What Near a cell is in a segmentation (stage 2, James's "B, but only for me" of 2026-12-18), for
#: the page's note and the answer.
SEGMENTATION_NEAR_TEXT = (
    "Near a cell reads the segmentation around the reference cell and lists the segments that come within reach "
    f"of it in 3-D (at most {NEAR_MAX_UM:g} µm), nearest first, with how much of each lies within reach; fragments under the "
    "volume given are left out. The soma distances, the field, depth and synapses are Viking's only")
SEGMENTATION_MEASURE_TEXT = SEGMENTATION_UNAVAILABLE["Measured"]
SEGMENTATION_LIST_TEXT = (
    "A webKnossos volume has no list of its cells (the dataset holds millions of segments, nearly all fragments): "
    f"it lists the cells traced on this server, and the IDs the search names (at most {SEGMENT_IDS_MAX}), each ID's "
    "box asked of webKnossos. Annotations, pieces, the soma and the cell's volume come from a traced cell's outlines.")
#: The text query fields a segmentation cannot answer.
SEGMENTATION_TEXT_FIELDS = {"label": _NO_NAMES, "notes": _NO_NAMES, "annotator": _NO_HISTORY}


def outline_summary(outlines) -> dict[str, Any]:
    """The row values of one cell's traced outlines (:class:`sbfsem.sources.outlines.OutlineSet`):
    positions in µm in the dataset's frame, ``Z`` in sections (the dataset's finest voxels)."""
    n = len(outlines)
    out: dict[str, Any] = {"Traced": True, "Annotations": n, "Discs": 0, "ClosedCurves": 0, "Polygons": n,
                           "OtherShapes": 0}
    if not n:
        return out
    z = np.asarray(outlines.z, dtype=np.int64)
    area = np.asarray(outlines.area_um2, dtype=float)
    pts = np.asarray(outlines.points_um, dtype=float).reshape(-1, 2)
    radius = np.sqrt(np.clip(area, 0.0, None) / np.pi)   # each outline as the disc to_neuron gives it
    # Linked pieces: the components of the outlines joined by their links (a traced set may have loops).
    parent = np.arange(n)

    def root(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = int(parent[i])
        return i

    for a, b in np.asarray(outlines.links, dtype=np.int64).reshape(-1, 2):
        ra, rb = root(int(a)), root(int(b))
        if ra != rb:
            parent[ra] = rb
    widest = int(np.argmax(area))
    sz = float(outlines.voxel_nm[2]) / 1000.0
    out.update(
        Sections=int(len(np.unique(z))), ZFirst=float(z.min()), ZLast=float(z.max()),
        Pieces=int(len({root(i) for i in range(n)})),
        X0_um=float(pts[:, 0].min()), X1_um=float(pts[:, 0].max()), Y0_um=float(pts[:, 1].min()),
        Y1_um=float(pts[:, 1].max()), Soma_um=float(2.0 * radius[widest]), RadiusSum_um=float(radius.sum()),
        CellVolume_um3=float(outlines.volume_um3()),
        _SomaXYZ=(float(outlines.center_um[widest, 0]), float(outlines.center_um[widest, 1]), float(z[widest]) * sz))
    return out


def segmentation_table(*, source: str, volume_name: str, scale_nm: Sequence[float],
                       extent: Mapping[str, float] | None, traced: Mapping[int, Mapping[str, Any]],
                       boxes: Mapping[int, Sequence[float]], kind_label: str = "Segment",
                       bare: Iterable[int] = (), survey: pd.DataFrame | None = None,
                       survey_rows: bool = False) -> pd.DataFrame:
    """One row per cell of a segmentation's volume, every column :func:`survey_table` gives, those of
    :data:`SEGMENTATION_UNAVAILABLE` blank.

    ``traced``: ID → :func:`outline_summary` of the cells traced here; ``boxes``: ID → its bounding
    box ``(x0, y0, z0, x1, y1, z1)`` in the dataset's finest voxels (``z`` in sections), from the
    source, for a named ID not traced here (and for a traced one, ignored: the outlines say more);
    ``extent``: the segmentation's box in the same voxels (``x0`` … ``z1``), or None.  Every row is
    a cell (``TypeID`` 1) of type ``kind_label`` (``Agglomerate`` under a mapping).  ``bare``: IDs
    with a row though neither traced nor boxed (a Near a cell search's segments: their place unknown).
    ``survey``: the volume's cell survey (:mod:`sbfsem.analysis.segment_survey`, its ``Whole`` score
    included), whose values every row it lists takes (``Likely_pct``, ``Cut_pct``, ``CoreSpan_um``; and
    its box, volume and soma where the cell is not traced here); ``survey_rows``: every row of the survey
    listed too (Mostly complete cells)."""
    sx, sy, sz = (float(v) / 1000.0 for v in scale_nm)
    surveyed: dict[int, dict[str, Any]] = {}
    if survey is not None and len(survey):
        surveyed = {int(r["ID"]): r for r in survey.to_dict(orient="records")}
    ids = sorted({int(i) for i in traced} | {int(i) for i in boxes} | {int(i) for i in bare}
                 | (set(surveyed) if survey_rows else set()))
    rows = []
    for i in ids:
        row: dict[str, Any] = {"ID": i, "Traced": False}
        sv = surveyed.get(i)
        if sv is not None:
            row.update(Likely_pct=float(sv["Whole"]), Cut_pct=float(sv["Cut_pct"]),
                       CoreSpan_um=float(sv["CoreSpan_um"]), RankedBy=RANKED_BY_SURVEY,
                       _SurveySoma=bool(sv["HasSoma"]))
        if i in traced:
            row.update(dict(traced[i]))
        elif sv is not None:
            row.update(X0_um=float(sv["X0_um"]), X1_um=float(sv["X1_um"]), Y0_um=float(sv["Y0_um"]),
                       Y1_um=float(sv["Y1_um"]), ZFirst=float(sv["ZFirst"]), ZLast=float(sv["ZLast"]),
                       Sections=float(sv["SectionsSpanned"]), CellVolume_um3=float(sv["CellVolume_um3"]),
                       Soma_um=float(sv["SomaDiameter_um"]))
        elif i not in boxes:
            pass   # a bare row: its ID alone
        else:
            x0, y0, z0, x1, y1, z1 = (float(v) for v in boxes[i])
            row.update(X0_um=x0 * sx, X1_um=x1 * sx, Y0_um=y0 * sy, Y1_um=y1 * sy, ZFirst=z0, ZLast=z1 - 1,
                       Sections=int(z1 - z0))
        rows.append(row)
    numeric = ("Annotations", "Discs", "ClosedCurves", "Polygons", "OtherShapes", "Sections", "ZFirst", "ZLast",
               "Pieces", "X0_um", "X1_um", "Y0_um", "Y1_um", "Soma_um", "RadiusSum_um", "CellVolume_um3")
    t = pd.DataFrame(rows, columns=["ID", "Traced", *numeric, "_SomaXYZ", "Likely_pct", "Cut_pct", "CoreSpan_um",
                                    "RankedBy", "_SurveySoma"])
    for k in ("Likely_pct", "Cut_pct", "CoreSpan_um"):
        t[k] = pd.to_numeric(t[k], errors="coerce").astype(float)
    t["RankedBy"] = t["RankedBy"].fillna("")
    for k in numeric:
        t[k] = pd.to_numeric(t[k], errors="coerce").astype(float)
    t["Volume"], t["Source"] = volume_name, source
    t["Label"], t["Notes"], t["Type"], t["TypeID"] = "", "", kind_label, int(VikingStructureTypes.Cell)
    t["Verified"] = None
    n = t["Annotations"].to_numpy(dtype=float)
    with np.errstate(divide="ignore", invalid="ignore"):
        t["ClosedCurve_pct"] = np.where(n > 0, 100.0 * t["ClosedCurves"] / n, np.nan)
        t["Outline_pct"] = np.where(n > 0, 100.0 * (t["ClosedCurves"] + t["Polygons"]) / n, np.nan)
        t["Disc_pct"] = np.where(n > 0, 100.0 * t["Discs"] / n, np.nan)
    t["Depth_um"] = (t["ZLast"] - t["ZFirst"]) * sz
    x0, x1, y0, y1 = (t[k].to_numpy(dtype=float) for k in ("X0_um", "X1_um", "Y0_um", "Y1_um"))
    t["Width_um"] = np.fmax(x1 - x0, y1 - y0)
    t["BoxArea_um2"] = (x1 - x0) * (y1 - y0)
    # A soma only where the outlines were traced: an untraced cell's is unknown, not "no".
    # The survey's (its widest point, from the voxels) where it is not traced here.
    t["HasSoma"] = [bool(s >= MIN_SOMA_UM) if tr else (bool(ss) if isinstance(ss, bool) else None)
                    for s, tr, ss in zip(t["Soma_um"].fillna(0), t["Traced"], t["_SurveySoma"], strict=True)]
    t = t.drop(columns=["_SurveySoma"])
    soma = [xyz if isinstance(xyz, tuple) and has else None for xyz, has in zip(t["_SomaXYZ"], t["HasSoma"],
                                                                                 strict=True)]
    for k, axis in (("SomaX_um", 0), ("SomaY_um", 1), ("SomaZ_um", 2)):
        t[k] = [s[axis] if s else np.nan for s in soma]
    t = t.drop(columns=["_SomaXYZ"])
    if extent:
        gx = np.fmin(x0 - extent["x0"] * sx, extent["x1"] * sx - x1)
        gy = np.fmin(y0 - extent["y0"] * sy, extent["y1"] * sy - y1)
        t["EdgeGap_um"] = np.maximum(0.0, np.fmin(gx, gy))
        t["ZEdgeGap_um"] = np.maximum(0.0, np.fmin(t["ZFirst"] - extent["z0"], extent["z1"] - 1 - t["ZLast"]) * sz)
        cx, cy = (extent["x0"] + extent["x1"]) / 2 * sx, (extent["y0"] + extent["y1"]) / 2 * sy
        hx = max((extent["x1"] - extent["x0"]) / 2 * sx, 1e-9)
        hy = max((extent["y1"] - extent["y0"]) / 2 * sy, 1e-9)
        px = np.where(np.isnan(t["SomaX_um"]), (x0 + x1) / 2, t["SomaX_um"])
        py = np.where(np.isnan(t["SomaY_um"]), (y0 + y1) / 2, t["SomaY_um"])
        t["CenterOffset"] = np.clip(np.fmax(np.abs(px - cx) / hx, np.abs(py - cy) / hy), 0.0, 1.0)
    else:
        t["EdgeGap_um"] = t["ZEdgeGap_um"] = t["CenterOffset"] = np.nan
    for key in SEGMENTATION_UNAVAILABLE:
        column = _BY_KEY[key]
        if column.group in (MEASURED_GROUP, NEAR_GROUP):
            continue   # with_measures and with_near add their own
        # Text blank as Viking's own blanks are (the text matches read strings); bools and dates unknown.
        t[key] = "" if column.kind in ("text", "cat") else None if column.kind in ("bool", "date") else np.nan
    t["OffEdgeMarks"] = np.nan   # place(): only the box says whether it is cut off
    for c in COLUMNS:
        if c.group in (MEASURED_GROUP, NEAR_GROUP) or c.key in t:
            continue
        t[c.key] = np.nan
    return t.reset_index(drop=True)


def segmentation_conflicts(query: Mapping[str, Any]) -> list[str]:
    """What of ``query`` a segmentation's rows cannot answer, each as ``"<field>: <why>"``; such a
    search leaves those rows out, which the answer says (none of them is ever found silently)."""
    out: list[str] = []
    for key, why in SEGMENTATION_TEXT_FIELDS.items():
        spec = query.get(key)
        if key == "annotator" and str(spec or "").strip():
            out.append(f"Annotator: {why}")
        elif isinstance(spec, Mapping) and (str(spec.get("text") or "").strip()
                                            or spec.get("mode") in ("labeled", "unlabeled")):
            out.append(f"{key.capitalize()}: {why}")
    for part in ("ranges", "percentiles", "choices"):
        for key, value in (query.get(part) or {}).items():
            if key in SEGMENTATION_UNAVAILABLE and value not in (None, [], [None, None]):
                out.append(f"{_BY_KEY[key].label}: {SEGMENTATION_UNAVAILABLE[key]}")
    return list(dict.fromkeys(out))
