"""Resolving a neuron's synaptic partners from Viking StructureLinks.

Ports ``util/network/getLinkedNeurons.m``, ``getAllLinkedNeurons.m``,
``getLinkedNeuronsByType.m``, ``countLinkedNeurons.m``,
``util/analysis/getAllLinkedNeurons_sorted.m`` and the deprecated
``util/import/getStructureLinks.m`` and ``getPresynapticNeurons.m``.

Deviations (see DEVIATIONS.md):

* All of these issued one OData request per synapse — hundreds per neuron.
  :meth:`sbfsem.io.odata.ODataClient.fetch_structure_links` batches them, and
  :func:`all_linked_neurons` asks once for every synapse type together.
  Like the MATLAB, every call asks Viking now: the links and labels are the
  client's ``live`` queries, never an answer kept from an earlier call.
* ``getAllLinkedNeurons`` initialized its accumulator to ``[]`` and then assigned
  a struct field to it when a neuron had no synapses, which errored before
  ``Neuron.getLinks``'s ``isempty`` guard could run (F021).  Empty in, empty out.
* ``getLinkedNeurons`` converted a char synapse name with the enumeration
  constructor rather than ``fromStr`` (F231); :meth:`StructureTypes.from_str`
  handles every member.
* ``getPresynapticNeurons.m`` defined a function named ``getLinkedNeurons``,
  shadowing the newer three-output version depending on path order (F056).  It
  is not ported; :func:`linked_neurons` covers both directions.
"""

from __future__ import annotations

import contextlib
import logging

import pandas as pd

from ..core.types import GLIAL_TYPE_IDS, StructureTypes, label_details

log = logging.getLogger(__name__)

__all__ = ["linked_neurons", "all_linked_neurons", "count_linked_neurons",
           "GLIAL", "glial_rows", "LINK_COLUMNS", "REPORT_COLUMNS", "LINK_ORDERS", "attach_synapse_xyz", "attach_tags",
           "label_details_by_id",
           "sort_links", "link_report", "links_to_csv", "links_to_xlsx"]

#: ``PartnerSynapseID`` is the structure at the other end of the StructureLink
#: (the partner cell's side of the same synapse), so a synapse seen from both
#: of its cells is one link, not two (:func:`sbfsem.network.graph.network_from_links`).
LINK_COLUMNS = ["NeuronID", "SynapseID", "SynapseType", "NeuronLabel", "Direction",
                "PartnerSynapseID", "LabelDetails"]

#: ``Direction`` of a glial contact (2.163.0): a link with a Glial Adjacency at
#: either end (:attr:`StructureTypes.is_glial`). A glial cell's own Glial
#: Adjacency has it, and so has a neuron's synapse where it is linked to one; the
#: synapse keeps its ``SynapseType``, and its partner is the glial cell, which is
#: no synaptic partner. ``pre`` and ``post`` say which side of a synapse the cell is.
GLIAL = "glial"


def glial_rows(links: pd.DataFrame) -> pd.Series:
    """Which rows of a link table are glial contacts (``Direction`` :data:`GLIAL`)."""
    if links is None or links.empty or "Direction" not in links.columns:
        return pd.Series(False, index=getattr(links, "index", None), dtype=bool)
    return links["Direction"].astype(str) == GLIAL


def _end_type(link: dict, end: str) -> int | None:
    """The Viking type ID of one end of a StructureLink, when it was expanded."""
    node = link.get(end) or {}
    type_id = node.get("TypeID")
    try:
        return None if type_id is None else int(type_id)
    except (TypeError, ValueError):
        return None


def _partner_id(link: dict, is_pre: bool) -> int | None:
    """The parent structure on the other side of a StructureLink."""
    end = link.get("Target") if is_pre else link.get("Source")
    if not isinstance(end, dict):
        return None
    parent = end.get("ParentID")
    return int(parent) if parent is not None else None


def linked_neurons(
    neuron,
    synapse_type,
    client,
    *,
    include_unlinked: bool = True,
    structure_links: list[dict] | None = None,
) -> pd.DataFrame:
    """Neurons connected to ``neuron`` through one synapse type.

    Undirected types (``Unknown``, ``Touch``, ``GapJunction``, ``Desmosome``)
    are matched from both ends, because Viking's Source/Target assignment for
    them is arbitrary.  ``structure_links`` are StructureLinks already fetched
    (:meth:`~sbfsem.io.odata.ODataClient.fetch_structure_links`) for these
    synapses and maybe others; without them Viking is asked.

    A link with a Glial Adjacency at either end is a glial contact (``Direction``
    :data:`GLIAL`), matched from both ends: a glial cell's Glial Adjacency, or a
    neuron's synapse linked to one, whose partner is then the glial cell.  A
    synapse whose only links are glial contacts is also listed as linked to no
    neuron, as it is to none.
    """
    kind = StructureTypes.from_str(synapse_type)
    synapse_ids = neuron.synapse_ids(kind)
    if synapse_ids.size == 0:
        return pd.DataFrame(columns=LINK_COLUMNS)

    wanted = {int(i) for i in synapse_ids}
    details = label_details_by_id(neuron)
    rows: list[dict] = []
    seen_synapses: set[int] = set()
    if structure_links is None:
        structure_links = client.fetch_structure_links(sorted(wanted))

    for link in structure_links:
        source_id = link.get("SourceID")
        target_id = link.get("TargetID")
        for own_id, is_pre in ((source_id, True), (target_id, False)):
            if own_id is None or int(own_id) not in wanted:
                continue
            glial = kind.is_glial or _end_type(link, "Target" if is_pre else "Source") in GLIAL_TYPE_IDS
            if not glial and kind.is_pre and not is_pre:
                continue
            if not glial and kind.is_post and is_pre:
                continue
            partner = _partner_id(link, is_pre)
            other_id = target_id if is_pre else source_id
            if kind.is_glial or not glial:
                seen_synapses.add(int(own_id))
            rows.append(
                {
                    "NeuronID": partner,
                    "SynapseID": int(own_id),
                    "SynapseType": kind.value,
                    "NeuronLabel": "",
                    "Direction": GLIAL if glial else ("pre" if is_pre else "post"),
                    "PartnerSynapseID": int(other_id) if other_id is not None else None,
                    "LabelDetails": details.get(int(own_id), ""),
                }
            )

    if include_unlinked:
        for sid in sorted(wanted - seen_synapses):
            rows.append(
                {
                    "NeuronID": None,
                    "SynapseID": int(sid),
                    "SynapseType": kind.value,
                    "NeuronLabel": "",
                    "Direction": GLIAL if kind.is_glial else ("pre" if kind.is_pre else "post"),
                    "PartnerSynapseID": None,
                    "LabelDetails": details.get(int(sid), ""),
                }
            )

    frame = pd.DataFrame(rows, columns=LINK_COLUMNS)
    if frame.empty:
        return frame
    frame = frame.drop_duplicates(subset=["NeuronID", "SynapseID", "Direction"])
    return frame.sort_values(["NeuronID", "SynapseID"], na_position="last").reset_index(drop=True)


def all_linked_neurons(neuron, client, *, resolve_labels: bool = True) -> pd.DataFrame:
    """Linked neurons across every synapse type on ``neuron``.

    Viking is asked now, every time (the client's ``live`` queries): the links
    and the partners' labels change without the cell changing, so no earlier
    answer can be shown to still hold.  One batched query for every synapse of
    every type, then the labels: about 0.3 s for Inferior c51578's 208 synapses
    from the server, where a query per type took 2.1 s (2026-11-20).

    ``attrs["old_answers"]`` lists the queries Viking could not answer, which
    were answered from the disk instead
    (:meth:`~sbfsem.io.odata.ODataClient.answers_from_before`); empty, it is
    left out.  ``attrs["labels_missing"]``: no labels could be had at all.
    """
    names = list(neuron.synapse_names())
    collect = getattr(client, "answers_from_before", None)
    with collect() if collect is not None else contextlib.nullcontext([]) as old:
        everything = sorted({
            int(i) for name in names for i in neuron.synapse_ids(StructureTypes.from_str(name))
        })
        structure_links = client.fetch_structure_links(everything) if everything else []
        frames = [
            linked_neurons(neuron, name, client, structure_links=structure_links)
            for name in names
        ]
        frames = [f for f in frames if not f.empty]
        if not frames:
            return pd.DataFrame(columns=LINK_COLUMNS)
        table = pd.concat(frames, ignore_index=True)

        labels_missing = False
        if resolve_labels:
            ids = sorted({int(v) for v in table["NeuronID"].dropna()})
            try:
                labels = client.get_labels(ids)
            except Exception as exc:  # noqa: BLE001 - a missing label must not fail the query
                log.warning("Partner labels of %d neurons not fetched: %s", len(ids), exc)
                labels, labels_missing = {}, True
            table["NeuronLabel"] = [
                "" if pd.isna(v) else labels.get(int(v), "") for v in table["NeuronID"]
            ]
    out = table.sort_values(["NeuronID", "SynapseType"], na_position="last").reset_index(drop=True)
    if labels_missing:
        out.attrs["labels_missing"] = True
    if old:
        out.attrs["old_answers"] = list(old)
    return out


def count_linked_neurons(links: pd.DataFrame) -> pd.DataFrame:
    """Synapse counts per partner neuron and type.  Ports ``countLinkedNeurons``.

    A glial contact (``Direction`` :data:`GLIAL`) is counted as ``GlialAdjacency``,
    whichever of its two structures the cell holds."""
    if links is None or links.empty:
        return pd.DataFrame(columns=["NeuronID", "NeuronLabel", "SynapseType", "Count"])
    known = links.dropna(subset=["NeuronID"]).copy()
    known["NeuronID"] = known["NeuronID"].astype(int)
    known.loc[glial_rows(known), "SynapseType"] = StructureTypes.GlialAdjacency.value
    grouped = (
        known.groupby(["NeuronID", "NeuronLabel", "SynapseType"], as_index=False)
        .size()
        .rename(columns={"size": "Count"})
    )
    return grouped.sort_values("Count", ascending=False).reset_index(drop=True)


# -- the linked-neurons report ---------------------------------------------
# ``getAllLinkedNeurons`` returned a table with a ``SynapseXYZ`` column that
# the port's ``all_linked_neurons`` leaves out (a network needs partners, not
# positions).  The report puts it back, one column per axis in microns, and
# offers the two orderings people actually use: the MATLAB function's own
# (by partner) and the one ``util/analysis/getAllLinkedNeurons_sorted.m``
# introduced in 2025 (by synapse type, then label, partner and synapse).

REPORT_COLUMNS = [
    "NeuronID", "SynapseID", "SynapseType", "NeuronLabel",
    "SynapseX_um", "SynapseY_um", "SynapseZ_um", "Direction",
    # Appended (2026-09-22), so a script reading the MATLAB columns by
    # position still finds them: whether Viking's tags say what the synapse
    # is, and where to go in Viking to make them say it.
    "Tags", "TagStatus", "SuggestedTag", "LocationID",
    # Appended (2026-12-17): how the synapse's kind was reached, ``labelled``,
    # ``inferred from pre`` or ``unlabelled`` (:data:`~sbfsem.core.types.LABEL_DETAILS`).
    "LabelDetails",
]

_TEXT_COLUMNS = ("SynapseType", "NeuronLabel", "Direction", "Tags", "TagStatus", "SuggestedTag",
                 "LabelDetails")

LINK_ORDERS = {
    "neuron": ["NeuronID", "SynapseType", "SynapseID"],
    "type": ["SynapseType", "NeuronLabel", "NeuronID", "SynapseID"],
}


def attach_synapse_xyz(neuron, links: pd.DataFrame) -> pd.DataFrame:
    """Add each synapse's location in microns to a link table.

    One annotation per synapse structure, the ``Unique`` one where the
    structure has several, as ``getLinkedNeurons`` did with
    ``neuron.getSynapseXYZ``.  A synapse whose annotations are not loaded
    gets NaN.
    """
    table = links.copy()
    for column in ("SynapseX_um", "SynapseY_um", "SynapseZ_um"):
        table[column] = float("nan")
    table["LocationID"] = pd.array([pd.NA] * len(table), dtype="Int64")
    if table.empty:
        return table
    nodes = neuron.nodes
    wanted = {int(v) for v in table["SynapseID"]}
    subset = nodes[nodes["ParentID"].isin(wanted)]
    if subset.empty:
        return table
    if "Unique" in subset.columns:
        subset = subset.sort_values("Unique", ascending=False)
    first = subset.drop_duplicates("ParentID").set_index("ParentID")
    ids = table["SynapseID"].astype(int)
    for column, axis in (("SynapseX_um", "Xum"), ("SynapseY_um", "Yum"), ("SynapseZ_um", "Zum")):
        if axis in first.columns:
            table[column] = ids.map(first[axis]).astype(float).to_numpy()
    if "ID" in first.columns:
        table["LocationID"] = pd.array(ids.map(first["ID"]).tolist(), dtype="Int64")
    return table


def label_details_by_id(neuron) -> dict[int, str]:
    """Synapse ID -> how its kind was reached (``LabelDetails``), from the
    neuron's synapse table; empty when it has none."""
    synapses = getattr(neuron, "synapses", None)
    if synapses is None or synapses.empty or "ID" not in synapses.columns:
        return {}
    if "LabelDetails" in synapses.columns:
        values = synapses["LabelDetails"].fillna("").astype(str)
    elif "TagStatus" in synapses.columns:
        values = synapses["TagStatus"].fillna("").astype(str).map(label_details)
    else:
        return {}
    return dict(zip(synapses["ID"].astype(int), values, strict=True))


def attach_tags(neuron, links: pd.DataFrame) -> pd.DataFrame:
    """Add each synapse's Viking tags and whether they say what it is.

    ``TagStatus`` is ``tagged``, ``inferred``, ``untagged`` or ``assumed``
    for a postsynapse and blank for a type Viking's type alone decides;
    ``SuggestedTag`` is the tag an inferred one is missing; ``LabelDetails``
    says how the kind was reached in the words of
    :data:`~sbfsem.core.types.LABEL_DETAILS`.
    """
    table = links.copy()
    synapses = getattr(neuron, "synapses", None)
    columns = ("Tags", "TagStatus", "SuggestedTag", "LabelDetails")
    if synapses is None or synapses.empty or table.empty:
        for column in columns:
            table[column] = ""
        return table
    by_id = synapses.drop_duplicates("ID").set_index("ID")
    ids = table["SynapseID"].astype(int)
    for column in columns[:-1]:
        if column in by_id.columns:
            table[column] = ids.map(by_id[column]).fillna("").astype(str).to_numpy()
        else:
            table[column] = ""
    details = label_details_by_id(neuron)
    table["LabelDetails"] = [details.get(int(i), "") for i in ids]
    return table


def sort_links(links: pd.DataFrame, order: str = "neuron") -> pd.DataFrame:
    """Order a link table by partner (``neuron``) or by synapse type (``type``)."""
    try:
        keys = LINK_ORDERS[order]
    except KeyError:
        raise ValueError(f"order must be one of {sorted(LINK_ORDERS)}, not {order!r}") from None
    present = [k for k in keys if k in links.columns]
    if links.empty or not present:
        return links.reset_index(drop=True)
    return links.sort_values(present, na_position="last", kind="stable").reset_index(drop=True)


def link_report(neuron, links: pd.DataFrame, order: str = "neuron") -> pd.DataFrame:
    """The ``getAllLinkedNeurons`` table: partners, synapses, positions, in order."""
    table = attach_tags(neuron, attach_synapse_xyz(neuron, links))
    for column in REPORT_COLUMNS:
        if column not in table.columns:
            table[column] = "" if column in _TEXT_COLUMNS else float("nan")
    return sort_links(table[REPORT_COLUMNS], order)


def links_to_csv(table: pd.DataFrame) -> str:
    """CSV text of a report table, IDs as integers and unlinked partners blank."""
    out = table.copy()
    for column in ("NeuronID", "LocationID"):
        if column in out.columns:
            out[column] = out[column].map(lambda v: "" if pd.isna(v) else str(int(v)))
    return out.to_csv(index=False, lineterminator="\n")


def links_to_xlsx(table: pd.DataFrame, sheet_name: str = "Linked neurons") -> bytes:
    """An Excel workbook of a report table (the format the lab's script saved)."""
    import io

    out = table.copy()
    for column in ("NeuronID", "LocationID"):
        if column in out.columns:
            out[column] = out[column].astype("Int64")
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        out.to_excel(writer, index=False, sheet_name=sheet_name[:31])
        sheet = writer.sheets[sheet_name[:31]]
        for column_cells in sheet.columns:
            width = max(len(str(cell.value)) if cell.value is not None else 0 for cell in column_cells)
            sheet.column_dimensions[column_cells[0].column_letter].width = min(max(10, width + 2), 40)
        sheet.freeze_panes = "A2"
    return buffer.getvalue()
