"""What a cell's synapses connect to: counts and shares by partner class,
partner label, partner cell, synapse type, a person's own groups or IPL stratum.

The number connectomics papers report for nearly every cell ("21 % of the
inputs to ON parasol cells were from bipolar cells, 17 % from wide-field
amacrine cells", Patterson et al. 2020; "143 of 149 bipolar inputs from S-ON
bipolar cells"), as one table per side of the synapse:

``input``
    The cell is postsynaptic: every ``...Post`` type (``RibbonPost``,
    ``ConvPost``, ``UntaggedPost`` ...).
``output``
    The cell is presynaptic: every ``...Pre`` type.
``other``
    Contacts with no side: gap junctions, touches, desmosomes.
``glial``
    Glial contacts (2.163.0): a glial cell's Glial Adjacencies, each with the
    neuron whose synapse it lies against, or a neuron's synapses with the glial
    cell against them. A synapse's glial contact is on this side only, never
    among its inputs or outputs.

The side comes from the synapse's Viking type, not the link: Viking's Source
and Target of an undirected link are arbitrary.  The one exception is a link to
a Glial Adjacency, a glial contact whatever the synapse's type
(:data:`~sbfsem.network.links.GLIAL`).

**What is counted.**  A *contact* is one synapse with one partner: a ribbon
dyad onto a ganglion cell and an amacrine cell is two contacts, one in each of
their groups; a synapse linked to nothing is one contact with no partner.
Grouped by something of the partner's (class, label, partner, a named group
holding partner cells) the unit is the contact; grouped by something of the
synapse's own (type, stratum) it is the synapse.  Every table carries both
counts, and ``attrs["unit"]`` says which the shares are of.

**Two shares.**  ``Share_pct`` is of every contact (or synapse) on that side;
``ShareOfIdentified_pct`` is of those whose group is known, leaving out the
partners with no class, no label or no link (Patterson et al. 2024 reported
the unidentified as their own wedge).  They differ by how much of the cell's
input is still unknown, which every table states.

**Classes.**  A partner's class is read from its Viking label's words
(:func:`~sbfsem.analysis.synapse_distance.partner_class`: GC, AC, BC, HC, PR),
unless a person's *label map* names the label (``{"S-ON": "BC",
"DB4": "ON BC"}``), matched without regard to case or spacing.  Labels are
free text, so the map is how a person says what a label means; with no map,
the classes are the label words' best reading.

No MATLAB function computed shares.  :func:`synapses_per_partner` is the
numbers of ``util/network/plotLinkedNeurons.m`` (Sara Patterson, 2018), the
pie of synapses per linked neuron, ``0`` for a synapse linked to none.
"""

from __future__ import annotations

import io
import math
from collections.abc import Mapping

import numpy as np
import pandas as pd

from ..core.types import StructureTypes
from ..network.links import GLIAL
from .compare_stats import contingency_test
from .synapse_distance import (
    _CLASS_COLORS,
    _GRAY,
    _PALETTE,
    NO_GROUP,
    NO_LABEL,
    NO_PARTNER,
    UNCLASSIFIED,
    _hex,
    _type_color,
    _type_rank,
    figure_bytes,
    normalize_groups,
    partner_class,
    synapse_name,
)

__all__ = [
    "SIDES",
    "link_sides",
    "GROUPINGS",
    "STRATA",
    "CONTACT_COLUMNS",
    "COMPOSITION_COLUMNS",
    "side_of",
    "normalize_label_map",
    "classify_partner",
    "stratum_of",
    "add_ipl_depth",
    "contacts",
    "composition",
    "composition_by_type",
    "compare_cells",
    "compare_test",
    "composition_colors",
    "composition_plot",
    "synapses_per_partner",
    "composition_to_csv",
    "composition_to_xlsx",
    "figure_bytes",
]

#: Side -> what it holds.
SIDES: dict[str, str] = {
    "input": "Inputs: the cell is postsynaptic (the ...Post types)",
    "output": "Outputs: the cell is presynaptic (the ...Pre types)",
    "other": "Contacts with no side (gap junctions, touches, desmosomes)",
    "glial": "Glial contacts: a Glial Adjacency and the synapse it lies against",
}

#: Grouping -> what a group is.
GROUPINGS: dict[str, str] = {
    "class": "Partner class (GC, AC, BC, HC, PR from the label's words, or your label map)",
    "label": "Partner label",
    "partner": "Partner cell",
    "type": "Synapse type",
    "group": "Your groups (synapse or partner Structure IDs)",
    "stratum": "IPL stratum of the synapse (S1 to S5, 20 % each from the INL)",
}

#: The groupings whose unit is the synapse, not the contact.
_BY_SYNAPSE = ("type", "stratum")

#: IPL strata, 20 % of the IPL each from the INL border (0 %) to the GCL's (100 %),
#: as Bordt et al. 2022 binned synapse depth.
STRATA = ("S1", "S2", "S3", "S4", "S5")
OUTSIDE_IPL = "(outside the IPL)"
NO_DEPTH = "(no depth)"

#: The groups that are not a known class, label, partner, group or stratum, in the
#: order they are listed after the known ones.
UNIDENTIFIED = (UNCLASSIFIED, NO_LABEL, NO_GROUP, OUTSIDE_IPL, NO_DEPTH, NO_PARTNER)

#: One row per synapse and partner on a side.
CONTACT_COLUMNS = [
    "Volume", "CellID", "Side", "SynapseID", "LocationID", "SynapseType", "SynapseName",
    "LabelDetails", "PartnerID", "PartnerLabel", "PartnerClass", "PartnersOfSynapse",
    "IPLDepth_pct", "Stratum",
]

#: One row per group.
COMPOSITION_COLUMNS = [
    "Group", "Identified", "Contacts", "Synapses", "Partners",
    "Share_pct", "ShareOfIdentified_pct", "PartnerID", "PartnerLabel",
]


# -- what each synapse and partner is ----------------------------------------
def side_of(kind) -> str:
    """``input``, ``output``, ``glial`` or ``other`` for a Viking synapse type."""
    try:
        member = StructureTypes.from_str(kind)
    except ValueError:
        return "other"
    if member.is_pre:
        return "output"
    if member.is_post:
        return "input"
    if member.is_glial:
        return "glial"
    return "other"


def link_sides(links: pd.DataFrame) -> pd.Series:
    """Each row's side of a link table: its synapse type's (:func:`side_of`), but
    ``glial`` for a glial contact, which is no input or output of the cell."""
    if links is None or links.empty:
        return pd.Series(dtype=str, index=getattr(links, "index", None))
    sides = links["SynapseType"].map(side_of)
    if "Direction" in links.columns:
        sides = sides.mask(links["Direction"].astype(str) == GLIAL, "glial")
    return sides


def _label_key(label) -> str:
    """A label as the map matches it: spacing collapsed, case ignored."""
    if label is None or (isinstance(label, float) and math.isnan(label)):
        return ""
    return " ".join(str(label).split()).casefold()


def normalize_label_map(label_map) -> dict[str, str]:
    """A label map as ``{matched label: class}``: keys spaced and cased as
    :func:`classify_partner` matches them, values stripped.  A label with an
    empty class is kept: it says the label names no class (unclassified)."""
    if not label_map:
        return {}
    items = label_map.items() if isinstance(label_map, Mapping) else label_map
    out: dict[str, str] = {}
    for label, klass in items:
        key = _label_key(label)
        if not key:
            continue
        name = " ".join(str(klass or "").split())
        if name in UNIDENTIFIED:
            raise ValueError(f"{name!r} is kept for partners with no class; name the class otherwise")
        out[key] = name
    return out


def classify_partner(label, label_map: Mapping[str, str] | None = None) -> str:
    """A linked partner's class: the label map's for its label, else the label
    words' reading; :data:`NO_LABEL` for a partner with no label and
    :data:`UNCLASSIFIED` for one whose label names no class (or several).
    ``label_map`` is :func:`normalize_label_map`'s output."""
    key = _label_key(label)
    if label_map and key in label_map:
        return label_map[key] or UNCLASSIFIED
    if not key:
        return NO_LABEL
    return partner_class(str(label)) or UNCLASSIFIED


def stratum_of(depth_pct) -> str:
    """S1 to S5 for an IPL depth in percent (0 at the INL, 100 at the GCL; the
    GCL border itself is S5), :data:`OUTSIDE_IPL` past either border and
    :data:`NO_DEPTH` where there is none."""
    if depth_pct is None or pd.isna(depth_pct):
        return NO_DEPTH
    value = float(depth_pct)
    if value < 0.0 or value > 100.0:
        return OUTSIDE_IPL
    return STRATA[min(int(value // 20.0), 4)]


def add_ipl_depth(table: pd.DataFrame, boundaries, method: str = "column", *,
                  xyz_columns=("SynapseX_um", "SynapseY_um", "SynapseZ_um"),
                  column: str = "IPLDepth_pct") -> pd.DataFrame:
    """The table with each row's IPL depth in percent, 0 at the INL border and
    100 at the GCL's, measured by ``method`` (``column`` or ``normal``) from
    ``boundaries`` (:class:`~sbfsem.analysis.boundary.IPLBoundaries`) at the
    row's position in microns.  NaN where a row has no position, or it lies
    outside the fitted surfaces; with no ``boundaries`` (a volume without
    boundary markers) the column is all NaN."""
    out = table.copy()
    out[column] = np.nan
    if boundaries is None or out.empty or not all(c in out.columns for c in xyz_columns):
        return out
    xyz = out[list(xyz_columns)].to_numpy(dtype=float)
    have = ~np.isnan(xyz).any(axis=1)
    if have.any():
        depth = np.full(len(out), np.nan)
        depth[have] = np.asarray(boundaries.micron2ipl(xyz[have], method), dtype=float) * 100.0
        out[column] = depth
    return out


# -- the contacts ----------------------------------------------------------------
def _label_details_of(row) -> str:
    """A link row's ``LabelDetails``, blank when the table has none."""
    value = getattr(row, "LabelDetails", "")
    return "" if value is None or (not isinstance(value, str) and pd.isna(value)) else str(value)


def contacts(links: pd.DataFrame, *, side: str = "input", label_map=None, groups=None,
             volume: str = "", cell_id: int | None = None) -> pd.DataFrame:
    """One row per synapse and partner on ``side`` (:data:`CONTACT_COLUMNS`).

    ``links`` is a link table: :func:`~sbfsem.network.links.all_linked_neurons`
    or :func:`~sbfsem.network.links.link_report` (whose ``LocationID`` and,
    after :func:`add_ipl_depth`, ``IPLDepth_pct`` are carried over).  A synapse
    linked to nothing has one row with no partner.  With ``groups`` (named
    groups of Structure IDs) a ``Groups`` column joins the names each row is
    in: a synapse ID puts that synapse in, a partner ID every row with it.
    """
    if side not in SIDES:
        raise ValueError(f"side must be one of {sorted(SIDES)}, not {side!r}")
    mapping = normalize_label_map(label_map)
    frame = links if links is not None else pd.DataFrame()
    rows = []
    if not frame.empty:
        frame = frame[link_sides(frame) == side]
    if not frame.empty:
        frame = frame.drop_duplicates(subset=["SynapseID", "NeuronID"])
        linked = frame.dropna(subset=["NeuronID"])
        per_synapse = linked.groupby("SynapseID")["NeuronID"].nunique().to_dict()
        for row in frame.itertuples(index=False):
            kind = str(row.SynapseType)
            pid = None if pd.isna(row.NeuronID) else int(row.NeuronID)
            label = "" if pid is None or pd.isna(row.NeuronLabel) else " ".join(str(row.NeuronLabel).split())
            depth = getattr(row, "IPLDepth_pct", np.nan)
            location = getattr(row, "LocationID", pd.NA)
            rows.append({
                "Volume": volume, "CellID": cell_id, "Side": side,
                "SynapseID": int(row.SynapseID),
                "LocationID": pd.NA if location is None or pd.isna(location) else int(location),
                "SynapseType": kind, "SynapseName": synapse_name(kind),
                "LabelDetails": _label_details_of(row),
                "PartnerID": pd.NA if pid is None else pid,
                "PartnerLabel": label,
                "PartnerClass": NO_PARTNER if pid is None else classify_partner(label, mapping),
                "PartnersOfSynapse": int(per_synapse.get(int(row.SynapseID), 0)),
                "IPLDepth_pct": float(depth) if depth is not None and not pd.isna(depth) else np.nan,
                "Stratum": stratum_of(depth),
            })
    out = pd.DataFrame(rows, columns=CONTACT_COLUMNS)
    out["PartnerID"] = out["PartnerID"].astype("Int64")
    out["LocationID"] = out["LocationID"].astype("Int64")
    out["CellID"] = out["CellID"].astype("Int64")
    if not out.empty:
        out = (out.assign(_rank=out["SynapseType"].map(_type_rank))
               .sort_values(["_rank", "SynapseID", "PartnerID"], kind="stable", na_position="last")
               .drop(columns="_rank").reset_index(drop=True))
    out.attrs["side"] = side
    out.attrs["label_map"] = mapping
    if groups is not None:
        named = normalize_groups(groups)
        out["Groups"] = _memberships(out, named) if len(out) else pd.Series(dtype=object)
        out["Groups"] = out["Groups"].map(lambda names: "; ".join(names))
        out.attrs["groups"] = named
    return out


def _memberships(frame: pd.DataFrame, groups: dict[str, tuple[int, ...]]) -> list[tuple[str, ...]]:
    by_id: dict[int, list[str]] = {}
    for name, ids in groups.items():
        for number in ids:
            by_id.setdefault(int(number), []).append(name)
    order = {name: k for k, name in enumerate(groups)}
    out = []
    for sid, pid in zip(frame["SynapseID"], frame["PartnerID"], strict=True):
        names = set(by_id.get(int(sid), ()))
        if not pd.isna(pid):
            names.update(by_id.get(int(pid), ()))
        out.append(tuple(sorted(names, key=order.__getitem__)))
    return out


def _keyed(frame: pd.DataFrame, group_by: str) -> pd.DataFrame:
    """The contacts with a ``Group`` each (a contact in two named groups, twice)."""
    if group_by not in GROUPINGS:
        raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
    out = frame.copy()
    if group_by == "class":
        out["Group"] = out["PartnerClass"]
    elif group_by == "label":
        out["Group"] = [NO_PARTNER if pd.isna(p) else (label or NO_LABEL)
                        for p, label in zip(out["PartnerID"], out["PartnerLabel"], strict=True)]
    elif group_by == "partner":
        out["Group"] = [NO_PARTNER if pd.isna(p) else f"c{int(p)}" for p in out["PartnerID"]]
    elif group_by == "type":
        out["Group"] = out["SynapseType"]
    elif group_by == "stratum":
        if out["IPLDepth_pct"].isna().all() and len(out):
            raise ValueError("group_by='stratum' needs each synapse's IPL depth: "
                             "the volume has no IPL boundary markers, or add_ipl_depth was not run")
        out["Group"] = out["Stratum"]
    else:  # group
        if "Groups" not in out.columns:
            raise ValueError("group_by='group' needs groups: a name and the synapse or partner cell "
                             "IDs in each")
        out["Group"] = [g.split("; ") if g else [NO_GROUP] for g in out["Groups"]]
        out = out.explode("Group", ignore_index=True)
    return out


def _order(names: list[str], counts: dict[str, int], group_by: str, frame: pd.DataFrame,
           named: dict | None) -> list[str]:
    known = [n for n in names if n not in UNIDENTIFIED]
    if group_by == "stratum":
        known = [s for s in STRATA if s in known]
    elif group_by == "type":
        known.sort(key=lambda n: (_type_rank(n), n))
    elif group_by == "group" and named:
        known = [n for n in named if n in known]
    else:
        known.sort(key=lambda n: (-counts[n], n))
    return known + [n for n in UNIDENTIFIED if n in names]


def composition(frame: pd.DataFrame, *, group_by: str = "class",
                keep_empty_groups: bool = False) -> pd.DataFrame:
    """Counts and shares per group of one side's contacts (:func:`contacts`).

    Columns :data:`COMPOSITION_COLUMNS`: ``Contacts`` (synapse and partner
    pairs), ``Synapses`` and ``Partners`` (distinct), ``Share_pct`` of every
    one on the side, ``ShareOfIdentified_pct`` of those whose group is known
    (NaN for the unknown groups), and for ``group_by="partner"`` the partner's
    ID and label.  The shares are of contacts, or of synapses when grouped by
    type or stratum (``attrs["unit"]``).  Named groups (``group_by="group"``)
    may overlap, so their shares can add up to more than 100 %;
    ``keep_empty_groups`` lists a named group nothing matched, at 0.

    ``attrs`` hold the totals: ``n_contacts``, ``n_synapses``, ``n_linked``
    and ``n_unlinked`` (synapses), ``n_partners``, ``n_identified`` (in the
    unit) and ``n_total`` (in the unit), with ``side``, ``group_by`` and
    ``unit``.
    """
    side = frame.attrs.get("side", "")
    unit = "synapse" if group_by in _BY_SYNAPSE else "contact"
    keyed = _keyed(frame, group_by)
    named = frame.attrs.get("groups") if group_by == "group" else None

    def count(rows: pd.DataFrame) -> int:
        return int(rows["SynapseID"].nunique()) if unit == "synapse" else int(len(rows))

    n_synapses = int(frame["SynapseID"].nunique()) if len(frame) else 0
    linked = frame.dropna(subset=["PartnerID"]) if len(frame) else frame
    n_linked = int(linked["SynapseID"].nunique()) if len(linked) else 0
    total = n_synapses if unit == "synapse" else int(len(frame))
    # Identified: every contact (synapse) in at least one known group.
    known_rows = keyed[~keyed["Group"].isin(UNIDENTIFIED)] if len(keyed) else keyed
    if unit == "synapse":
        n_identified = int(known_rows["SynapseID"].nunique()) if len(known_rows) else 0
    else:
        n_identified = int(known_rows[["SynapseID", "PartnerID"]].astype(str).drop_duplicates().shape[0]) \
            if len(known_rows) else 0

    counts: dict[str, int] = {}
    rows_by: dict[str, pd.DataFrame] = {}
    for name, rows in (keyed.groupby("Group", sort=False) if len(keyed) else ()):
        rows_by[str(name)] = rows
        counts[str(name)] = count(rows)
    names = list(counts)
    if group_by == "group" and keep_empty_groups and named:
        for name in named:
            if name not in counts:
                counts[name] = 0
                names.append(name)
    out_rows = []
    for name in _order(names, counts, group_by, frame, named):
        rows = rows_by.get(name, keyed.iloc[0:0])
        identified = name not in UNIDENTIFIED
        n = counts[name]
        pid, plabel = pd.NA, ""
        if group_by == "partner" and identified and len(rows):
            pid = int(rows["PartnerID"].iloc[0])
            plabel = str(rows["PartnerLabel"].iloc[0])
        out_rows.append({
            "Group": name, "Identified": identified,
            "Contacts": int(len(rows)),
            "Synapses": int(rows["SynapseID"].nunique()) if len(rows) else 0,
            "Partners": int(rows["PartnerID"].dropna().nunique()) if len(rows) else 0,
            "Share_pct": 100.0 * n / total if total else np.nan,
            "ShareOfIdentified_pct": (100.0 * n / n_identified if identified and n_identified
                                      else np.nan),
            "PartnerID": pid, "PartnerLabel": plabel,
        })
    out = pd.DataFrame(out_rows, columns=COMPOSITION_COLUMNS)
    out["PartnerID"] = out["PartnerID"].astype("Int64")
    out.attrs.update(
        side=side, group_by=group_by, unit=unit,
        n_contacts=int(len(frame)), n_synapses=n_synapses,
        n_linked=n_linked, n_unlinked=n_synapses - n_linked,
        n_partners=int(linked["PartnerID"].nunique()) if len(linked) else 0,
        n_identified=n_identified, n_total=total,
    )
    return out


def composition_by_type(frame: pd.DataFrame, *, group_by: str = "class") -> pd.DataFrame:
    """Each group's count per synapse type, in the unit :func:`composition`
    uses: ``Group``, ``SynapseType``, ``Count`` (long form, for a stacked bar)."""
    unit = "synapse" if group_by in _BY_SYNAPSE else "contact"
    keyed = _keyed(frame, group_by)
    if keyed.empty:
        return pd.DataFrame(columns=["Group", "SynapseType", "Count"])
    grouped = keyed.groupby(["Group", "SynapseType"], sort=False)
    counts = grouped["SynapseID"].nunique() if unit == "synapse" else grouped.size()
    out = counts.rename("Count").reset_index()
    out["Count"] = out["Count"].astype(int)
    return out


# -- many cells ------------------------------------------------------------------
def compare_cells(tables: Mapping[str, pd.DataFrame], *, share: str = "ShareOfIdentified_pct",
                  pooled: Mapping[str, pd.DataFrame] | None = None) -> pd.DataFrame:
    """Several cells' compositions side by side, one row per group.

    ``tables`` maps a cell's name (with its volume: ``"Inferior c1178"``) to
    its :func:`composition`, all of the same side and grouping.  The columns
    are each cell's ``share`` (0 where a cell has none of a group, NaN for an
    unknown group under ``ShareOfIdentified_pct``), then ``Cells`` (how many
    have the group), ``Mean_pct``, ``SD_pct`` (sample, n - 1) and ``Median_pct``
    over the cells, the cell being the unit; and ``Pooled_pct``: the group's
    count over every cell's, the way a paper that pools synapses across cells
    reports it.  The unit is the tables' (``attrs["unit"]``).
    """
    if share not in ("Share_pct", "ShareOfIdentified_pct"):
        raise ValueError("share must be Share_pct or ShareOfIdentified_pct")
    names = list(tables)
    units = {t.attrs.get("unit") for t in tables.values()}
    unit = next(iter(units)) if len(units) == 1 else None
    if len(units) > 1:
        raise ValueError("the cells' tables count different units")
    count_column = "Synapses" if unit == "synapse" else "Contacts"
    groups: list[str] = []
    for table in tables.values():
        for name in table["Group"]:
            if name not in groups:
                groups.append(str(name))
    known = [g for g in groups if g not in UNIDENTIFIED]
    unknown = [g for g in UNIDENTIFIED if g in groups]
    rows = []
    pooled_total = sum(int(t.attrs.get("n_total", 0)) for t in tables.values())
    pooled_known = sum(int(t.attrs.get("n_identified", 0)) for t in tables.values())
    for group in known + unknown:
        identified = group not in UNIDENTIFIED
        values = []
        n_group = 0
        for name in names:
            table = tables[name]
            hit = table[table["Group"] == group]
            n_group += int(hit[count_column].sum()) if len(hit) else 0
            if share == "ShareOfIdentified_pct" and not identified:
                values.append(np.nan)
            elif len(hit):
                values.append(float(hit[share].iloc[0]))
            else:
                has = (table.attrs.get("n_identified", 0) if share == "ShareOfIdentified_pct"
                       else table.attrs.get("n_total", 0))
                values.append(0.0 if has else np.nan)
        present = np.array([v for v in values if not np.isnan(v)])
        denominator = pooled_known if share == "ShareOfIdentified_pct" else pooled_total
        row = {"Group": group, "Identified": identified, **dict(zip(names, values, strict=True)),
               "Cells": int(sum(1 for v in values if not np.isnan(v) and v > 0)),
               "Mean_pct": float(present.mean()) if present.size else np.nan,
               "SD_pct": float(present.std(ddof=1)) if present.size > 1 else np.nan,
               "Median_pct": float(np.median(present)) if present.size else np.nan,
               "Pooled_pct": (100.0 * n_group / denominator
                              if denominator and (identified or share == "Share_pct") else np.nan)}
        rows.append(row)
    out = pd.DataFrame(rows, columns=["Group", "Identified", *names, "Cells", "Mean_pct", "SD_pct",
                                      "Median_pct", "Pooled_pct"])
    out.attrs.update(unit=unit, share=share, n_cells=len(names))
    return out


def compare_test(tables: Mapping[str, pd.DataFrame], *, identified_only: bool = True,
                 seed: int = 0) -> dict:
    """Whether the cells' compositions differ (2.104.0): a test on the counts.

    :func:`~sbfsem.analysis.compare_stats.contingency_test` on the cells-by-groups
    table of counts (``Synapses`` or ``Contacts``, as the tables count them), the
    unidentified groups left out unless ``identified_only`` is False.  The counts
    within a cell are not independent, so a small p says these cells differ, not
    that their types do; with three or more cells of each type, compare their shares
    with the cell as the unit instead.
    """
    names = list(tables)
    units = {t.attrs.get("unit") for t in tables.values()}
    count_column = "Synapses" if units == {"synapse"} else "Contacts"
    groups: list[str] = []
    for table in tables.values():
        for name in table["Group"]:
            name = str(name)
            if name not in groups and not (identified_only and name in UNIDENTIFIED):
                groups.append(name)
    counts = np.zeros((len(names), len(groups)), dtype=np.int64)
    for i, name in enumerate(names):
        table = tables[name]
        for j, group in enumerate(groups):
            hit = table[table["Group"].astype(str) == group]
            counts[i, j] = int(hit[count_column].sum()) if len(hit) else 0
    out = contingency_test(counts, rows=names, columns=groups, seed=seed)
    out["unit"] = "synapse" if count_column == "Synapses" else "contact"
    out["identified_only"] = identified_only
    return out


# -- colors and figures ---------------------------------------------------------
def composition_colors(table: pd.DataFrame, *, colors=None,
                       group_by: str | None = None) -> dict[str, str]:
    """Each group's color, ``#rrggbb``: ``colors`` (group -> color) where it
    names one, else a partner class's (as the Synapse distance card colors it),
    a synapse type's (the viewer's), and the next of a fixed palette for the
    rest; the unknown groups gray."""
    group_by = group_by or table.attrs.get("group_by", "class")
    mine = {str(k): _hex(v) for k, v in (colors or {}).items()}
    out: dict[str, str] = {}
    k = 0
    for name in (str(n) for n in table["Group"]):
        if name in mine:
            out[name] = mine[name]
        elif name in UNIDENTIFIED:
            out[name] = _GRAY
        elif group_by == "class" and name in _CLASS_COLORS:
            out[name] = _hex(_CLASS_COLORS[name])
        elif group_by == "type":
            out[name] = _type_color(name)
        else:
            out[name] = _PALETTE[k % len(_PALETTE)]
            k += 1
    return out


def composition_plot(table: pd.DataFrame, *, kind: str = "bar", title: str | None = None,
                     colors=None, share: str = "Share_pct"):
    """A figure of one composition: ``bar`` (horizontal bars, the share and
    count on each) or ``pie`` (as MATLAB's ``plotLinkedNeurons`` drew the
    synapses per partner).  Returns the matplotlib Figure."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    if kind not in ("bar", "pie"):
        raise ValueError("kind must be bar or pie")
    palette = composition_colors(table, colors=colors)
    names = [str(n) for n in table["Group"]]
    unit = table.attrs.get("unit", "contact")
    count_column = "Synapses" if unit == "synapse" else "Contacts"
    counts = [int(v) for v in table[count_column]]
    values = [0.0 if pd.isna(v) else float(v) for v in table[share]]
    heading = title or ""
    n_total = int(table.attrs.get("n_total", sum(counts)))
    subtitle = f"n = {n_total} {unit}{'' if n_total == 1 else 's'}"
    if kind == "pie":
        fig, ax = plt.subplots(figsize=(5.5, 5.0), dpi=100)
        shown = [(n, c) for n, c in zip(names, counts, strict=True) if c > 0]
        if shown:
            ax.pie([c for _n, c in shown], labels=[f"{n} ({c})" for n, c in shown],
                   colors=[palette[n] for n, _c in shown], startangle=90, counterclock=False,
                   wedgeprops={"linewidth": 0.8, "edgecolor": "white"}, textprops={"fontsize": 9})
        ax.set_aspect("equal")
    else:
        fig, ax = plt.subplots(figsize=(6.5, 0.45 * max(len(names), 2) + 1.2), dpi=100)
        y = np.arange(len(names))
        ax.barh(y, values, color=[palette[n] for n in names], edgecolor="none")
        for k, (value, n) in enumerate(zip(values, counts, strict=True)):
            ax.text(value + 0.8, k, f"{value:.1f} % ({n})", va="center", fontsize=9)
        ax.set_yticks(y, labels=names, fontsize=9)
        ax.invert_yaxis()
        ax.set_xlim(0, max([*values, 1.0]) * 1.22)
        ax.set_xlabel("Share of identified (%)" if share == "ShareOfIdentified_pct" else "Share (%)")
        for spine in ("top", "right"):
            ax.spines[spine].set_visible(False)
    ax.set_title(f"{heading}\n{subtitle}" if heading else subtitle, fontsize=10)
    fig.tight_layout()
    return fig


def synapses_per_partner(links: pd.DataFrame, synapse_type=None) -> pd.Series:
    """Synapses per linked neuron, most first: the numbers of MATLAB's
    ``plotLinkedNeurons`` (its pie), indexed by partner ID, ``0`` for the
    synapses linked to none.  ``synapse_type`` keeps one type, as its
    ``(neuron, synapseName)`` form did; ties keep the partner order."""
    frame = links if links is not None else pd.DataFrame(columns=["NeuronID", "SynapseType"])
    if synapse_type is not None and len(frame):
        kind = StructureTypes.from_str(synapse_type).value
        frame = frame[frame["SynapseType"] == kind]
    ids = frame["NeuronID"].map(lambda v: 0 if pd.isna(v) else int(v)) if len(frame) else pd.Series(dtype=int)
    counts = ids.value_counts(sort=False).sort_index()
    order = sorted(counts.index, key=lambda i: (-int(counts[i]), int(i)))
    out = counts.reindex(order).astype(int)
    out.index = out.index.astype(int)
    out.index.name = "NeuronID"
    out.name = "Synapses"
    return out


# -- files -----------------------------------------------------------------------
def _rounded(table: pd.DataFrame) -> pd.DataFrame:
    out = table.copy()
    for column in out.columns:
        if str(column).endswith("_pct") and out[column].dtype.kind == "f":
            out[column] = out[column].round(2)
    return out


def _ids_as_text(frame: pd.DataFrame) -> pd.DataFrame:
    out = frame.copy()
    for column in ("PartnerID", "LocationID", "CellID"):
        if column in out.columns:
            out[column] = out[column].map(lambda v: "" if pd.isna(v) else str(int(v)))
    return out


def composition_to_csv(table: pd.DataFrame) -> str:
    """CSV text of a composition (or contact) table, IDs as integers."""
    return _ids_as_text(_rounded(table)).to_csv(index=False, lineterminator="\n")


_ABOUT = [
    ("Contact", "One synapse with one partner cell. A ribbon dyad onto two cells is two contacts; "
                "a synapse linked to nothing in Viking is one contact with no partner."),
    ("Unit", "Grouped by partner class, label, cell or named group, the shares are of contacts; "
             "grouped by synapse type or IPL stratum, of synapses."),
    ("Share_pct", "The group's count over every contact (or synapse) on this side."),
    ("ShareOfIdentified_pct", "The group's count over those whose group is known: the partners with "
                              "no class, no label or no link left out. Blank for those groups."),
    ("PartnerClass", "GC, AC, BC, HC or PR read from the partner label's words, or the class your "
                     "label map gives the label; (unclassified) when the label names none or "
                     "several, (no label) when the partner has none, (not linked) when the synapse "
                     "is linked to no cell in Viking. A convenience for grouping, not a record."),
    ("IPLDepth_pct", "The synapse annotation's depth in the IPL, 0 % at the INL border and 100 % at "
                     "the GCL's, by the method named; blank where the volume has no IPL boundary "
                     "markers or the synapse lies outside the fitted surfaces."),
    ("Stratum", "S1 to S5, 20 % of the IPL each from the INL (Bordt et al. 2022)."),
    ("Partners", "Distinct partner cells in the group."),
]


def composition_to_xlsx(tables: Mapping[str, pd.DataFrame], *, contacts_table: pd.DataFrame | None = None,
                        about: dict | None = None, by_type: pd.DataFrame | None = None,
                        label_map: Mapping[str, str] | None = None) -> bytes:
    """A workbook: a sheet per composition (``tables``: sheet name -> table),
    ``By type`` (each group's count per synapse type), ``Contacts`` (every
    synapse and partner, with its class, depth and stratum), ``Label map``
    (the classes a person gave labels) and ``About`` (the definitions and
    ``about``'s lines)."""
    from .synapse_distance import _write_sheet

    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for name, table in tables.items():
            frame = _rounded(table).copy()
            if "PartnerID" in frame.columns:
                frame["PartnerID"] = frame["PartnerID"].astype("Int64")
            _write_sheet(writer, frame, name[:31])
        if by_type is not None and not by_type.empty:
            wide = by_type.pivot_table(index="Group", columns="SynapseType", values="Count",
                                       aggfunc="sum", fill_value=0, sort=False).reset_index()
            wide.columns.name = None
            _write_sheet(writer, wide, "By type")
        if contacts_table is not None:
            frame = _rounded(contacts_table).copy()
            _write_sheet(writer, frame, "Contacts")
        if label_map:
            _write_sheet(writer, pd.DataFrame(sorted(label_map.items()), columns=["Label", "Class"]),
                         "Label map")
        lines = [*((k, v) for k, v in (about or {}).items()), *_ABOUT]
        _write_sheet(writer, pd.DataFrame(lines, columns=["Item", "Value"]), "About")
    return buffer.getvalue()
