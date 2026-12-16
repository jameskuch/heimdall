"""Per-type summaries across cells (2.117.0; the analysis plan's C2).

Every measure of the loaded cells, described per group: n, mean, SD, SEM, CV,
median, quartiles and range, the cell the unit.  Colleagues asked for one table
of each type's numbers (``docs/context/collaborator-feedback-2026-09-17.md``):
"the mean dendritic field of the ON parasol cells, n and SD", and the same for
every other measure.

The page measures the cells (the Morphology numbers, and the shares of inputs and
outputs by partner class from Input composition) and puts each in a group: the
group typed on its row, its label, its volume, or its class, as the label map of
the Input composition card names it (``POST /api/labels/classes``).  This module
only describes them; testing groups against each other is
:mod:`sbfsem.analysis.compare_stats`.

* :func:`describe` is one group's numbers, as :mod:`~sbfsem.analysis.compare_stats`
  writes them: SD with n − 1, SEM = SD / √n, CV = SD / |mean| (none for n < 2 or a
  zero mean), quartiles by linear interpolation (NumPy's default).
* :func:`summarize` makes three tables: **by group** (a row per group, a mean, SD,
  CV and n column per measure: the table a paper prints), **summary** (a row per
  measure and group, every statistic) and **cells** (a row per cell, its group and
  every measure).
* :func:`summary_to_xlsx` writes them with an About sheet; :func:`summary_to_csv`
  one of them.
"""

from __future__ import annotations

import io
import math
import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

__all__ = [
    "CELL_ID_COLUMNS",
    "MAX_CELLS",
    "MAX_MEASURES",
    "STAT_COLUMNS",
    "SUMMARY_COLUMNS",
    "GroupSummary",
    "Measure",
    "about_lines",
    "describe",
    "summarize",
    "summary_to_csv",
    "summary_to_xlsx",
]

#: The most cells and measures one summary takes.
MAX_CELLS = 2000
MAX_MEASURES = 400
#: The longest name of a group, a measure or a label.
MAX_NAME = 200

#: One group's statistics, in order.
STAT_COLUMNS = ["n", "Mean", "SD", "SEM", "CV_pct", "Median", "Q1", "Q3", "Min", "Max"]
#: The summary table: a row per measure and group.
SUMMARY_COLUMNS = ["Family", "Measure", "Label", "Group", *STAT_COLUMNS, "Cells"]
#: The cells table's first columns; each measure's label follows.
CELL_ID_COLUMNS = ["Volume", "CellID", "Label", "Group"]

#: The grouping names the page sends, in words for the About sheet.
GROUPINGS = {
    "mine": "the group typed in each row's Group column of the Loaded cells table",
    "label": "each cell's Viking label as written",
    "volume": "each cell's volume",
    "class": "each cell's class or type: the label map of the Input composition card for its label, "
             "else the class its label's words name (GC, AC, BC, HC, PR)",
}


@dataclass(frozen=True)
class Measure:
    """One number per cell: its key, what the page calls it, and its family."""

    name: str
    label: str = ""
    family: str = ""

    @property
    def shown(self) -> str:
        return self.label or self.name


@dataclass
class GroupSummary:
    """Every measure per group; see the module's notes."""

    by_group: pd.DataFrame
    summary: pd.DataFrame
    cells: pd.DataFrame
    group_by: str = "mine"
    groups: list[str] = field(default_factory=list)
    measures: list[Measure] = field(default_factory=list)
    #: Cells in no group (a blank Group): listed in ``cells``, in no group's numbers.
    ungrouped: int = 0


def _finite(values) -> np.ndarray:
    out = []
    for v in values:
        if v is None or isinstance(v, bool):
            continue
        try:
            x = float(v)
        except (TypeError, ValueError):
            continue
        if math.isfinite(x):
            out.append(x)
    return np.asarray(out, dtype=np.float64)


def describe(values) -> dict[str, float]:
    """One group's statistics (:data:`STAT_COLUMNS`) over its finite values; NaN
    where there are too few (none for an empty group, no SD for one value)."""
    v = _finite(values)
    n = int(v.size)
    nan = float("nan")
    if not n:
        return {"n": 0, **dict.fromkeys(STAT_COLUMNS[1:], nan)}
    mean = float(v.mean())
    sd = float(v.std(ddof=1)) if n > 1 else nan
    q1, median, q3 = (float(q) for q in np.percentile(v, [25, 50, 75]))
    return {
        "n": n, "Mean": mean, "SD": sd, "SEM": sd / math.sqrt(n) if n > 1 else nan,
        "CV_pct": 100.0 * sd / abs(mean) if n > 1 and mean != 0 else nan,
        "Median": median, "Q1": q1, "Q3": q3, "Min": float(v.min()), "Max": float(v.max()),
    }


def _text(value, what: str) -> str:
    text = " ".join(str(value if value is not None else "").split())
    if len(text) > MAX_NAME:
        raise ValueError(f"{what} is {len(text)} characters; at most {MAX_NAME}")
    return text


def _measures(measures) -> list[Measure]:
    out: list[Measure] = []
    seen: set[str] = set()
    for m in measures:
        if isinstance(m, Measure):
            item = m
        elif isinstance(m, Mapping):
            item = Measure(_text(m.get("name"), "A measure's name"), _text(m.get("label", ""), "A label"),
                           _text(m.get("family", ""), "A family"))
        else:
            item = Measure(_text(m, "A measure's name"))
        if not item.name:
            raise ValueError("a measure has no name")
        if item.name in seen:
            raise ValueError(f"the measure {item.name!r} is given twice")
        seen.add(item.name)
        out.append(item)
    if not out:
        raise ValueError("no measure")
    if len(out) > MAX_MEASURES:
        raise ValueError(f"{len(out)} measures; at most {MAX_MEASURES}")
    return out


def _group_key(name: str) -> tuple:
    """Groups in a reader's order: case ignored, numbers by value (Type 2 before Type 10)."""
    parts = []
    for chunk in re.split(r"(\d+)", name.casefold()):
        parts.append((0, int(chunk), "") if chunk.isdigit() else (1, 0, chunk))
    return tuple(parts)


def summarize(cells: Sequence[Mapping], measures, *, group_by: str = "mine") -> GroupSummary:
    """Each measure described per group (see the module's notes).

    ``cells`` are mappings with ``volume``, ``id``, ``label``, ``group`` (blank: in
    no group) and ``values`` (measure name → number, or ``None``); ``measures`` are
    :class:`Measure` or mappings with ``name``, ``label`` and ``family``, in the
    order the tables keep.  A value that is not a finite number counts as missing.
    """
    if group_by not in GROUPINGS:
        raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
    chosen = _measures(measures)
    if not cells:
        raise ValueError("no cell")
    if len(cells) > MAX_CELLS:
        raise ValueError(f"{len(cells)} cells; at most {MAX_CELLS}")
    rows = []
    seen: set[tuple[str, int]] = set()
    for cell in cells:
        if not isinstance(cell, Mapping):
            raise ValueError("each cell is an object of named values")
        volume = _text(cell.get("volume"), "A volume's name")
        raw = cell.get("id")
        if isinstance(raw, bool) or not isinstance(raw, (int, str)):
            raise ValueError(f"a cell's id is not a number: {raw!r}")
        try:
            cid = int(raw)
        except ValueError as exc:
            raise ValueError(f"a cell's id is not a number: {raw!r}") from exc
        if (volume, cid) in seen:
            raise ValueError(f"c{cid} ({volume}) is given twice")
        seen.add((volume, cid))
        values = cell.get("values") or {}
        if not isinstance(values, Mapping):
            raise ValueError(f"c{cid} ({volume})'s values are not an object")
        found = {m.name: _finite([values.get(m.name)]) for m in chosen}
        rows.append({
            "Volume": volume, "CellID": cid, "Label": _text(cell.get("label", ""), "A label"),
            "Group": _text(cell.get("group", ""), "A group's name"),
            **{m.name: float(found[m.name][0]) if found[m.name].size else float("nan") for m in chosen},
        })
    table = pd.DataFrame(rows)
    groups = sorted({g for g in table["Group"] if g}, key=_group_key)

    summary_rows = []
    for m in chosen:
        for g in groups:
            members = table[table["Group"] == g]
            has = members[np.isfinite(members[m.name].to_numpy(dtype=np.float64))]
            summary_rows.append({
                "Family": m.family, "Measure": m.name, "Label": m.shown, "Group": g,
                **describe(members[m.name]),
                "Cells": "; ".join(f"c{r.CellID} ({r.Volume})" for r in has.itertuples(index=False)),
            })
    summary = pd.DataFrame(summary_rows, columns=SUMMARY_COLUMNS)

    wide_rows = []
    for g in groups:
        members = table[table["Group"] == g]
        row: dict[str, object] = {"Group": g, "Cells": len(members),
                                  "Volumes": ", ".join(dict.fromkeys(members["Volume"]))}
        for m in chosen:
            d = describe(members[m.name])
            row[f"{m.shown} mean"] = d["Mean"]
            row[f"{m.shown} SD"] = d["SD"]
            row[f"{m.shown} CV %"] = d["CV_pct"]
            row[f"{m.shown} n"] = d["n"]
        wide_rows.append(row)
    wide_columns = ["Group", "Cells", "Volumes"] + [f"{m.shown} {s}" for m in chosen for s in ("mean", "SD", "CV %", "n")]
    by_group = pd.DataFrame(wide_rows, columns=wide_columns)

    cells_table = table.rename(columns={m.name: m.shown for m in chosen})
    cells_table = cells_table[[*CELL_ID_COLUMNS, *[m.shown for m in chosen]]]
    return GroupSummary(by_group=by_group, summary=summary, cells=cells_table, group_by=group_by,
                        groups=groups, measures=chosen, ungrouped=int((table["Group"] == "").sum()))


def about_lines(s: GroupSummary) -> list[tuple[str, str]]:
    """What each sheet holds and how each number was made."""
    families = ", ".join(dict.fromkeys(m.family for m in s.measures if m.family)) or "the page's measures"
    return [
        ("Grouped by", GROUPINGS[s.group_by]),
        ("Groups", f"{len(s.groups)}: " + ", ".join(s.groups) if s.groups else "none"),
        ("Cells", f"{len(s.cells)}" + (f", {s.ungrouped} in no group (listed in Cells, in no group's numbers)"
                                       if s.ungrouped else "")),
        ("Measures", f"{len(s.measures)}, of {families}"),
        ("Sheet By group", "A row per group: each measure's mean, SD, CV and n (the cells with a value)"),
        ("Sheet Summary", "A row per measure and group: n, mean, SD, SEM, CV, median, quartiles, range and the cells"),
        ("Sheet Cells", "A row per cell, its volume first (an ID is numbered per volume), its group and every measure"),
        ("Unit", "The cell: each cell is one value of each measure"),
        ("SD", "With n − 1; none for a group of one"),
        ("SEM", "SD / √n"),
        ("CV", "SD / |mean| × 100 %; none for a group of one or a mean of 0"),
        ("Quartiles", "Linear interpolation between the values (NumPy's default, as Compare groups)"),
        ("Missing", "A cell without a number for a measure is left out of that measure's n"),
    ]


def summary_to_csv(s: GroupSummary, table: str = "by_group") -> str:
    """One table as CSV: ``by_group``, ``summary`` or ``cells``."""
    frames = {"by_group": s.by_group, "summary": s.summary, "cells": s.cells}
    if table not in frames:
        raise ValueError(f"table must be one of {sorted(frames)}, not {table!r}")
    return frames[table].to_csv(index=False, lineterminator="\n", float_format="%.6g")


def summary_to_xlsx(s: GroupSummary, *, made: Sequence[tuple[str, str]] = ()) -> bytes:
    """By group, Summary, Cells and About sheets."""
    buffer = io.BytesIO()
    about = pd.DataFrame([*made, *about_lines(s)], columns=["Item", "Value"])
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        s.by_group.to_excel(writer, sheet_name="By group", index=False)
        s.summary.to_excel(writer, sheet_name="Summary", index=False)
        s.cells.to_excel(writer, sheet_name="Cells", index=False)
        about.to_excel(writer, sheet_name="About", index=False)
    return buffer.getvalue()
