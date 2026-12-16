"""Motifs among the loaded cells (2.115.0; the analysis plan's B4,
``docs/context/analysis-gaps-plan-2026-12-15.md``).

Small patterns of connections, counted and compared with random networks that
keep some of what the real one has: reciprocal pairs, the sixteen kinds of
three-cell triad (the triad census of Holland and Leinhardt), feed-forward
triads, and how many partners each of a cell's output synapses has (a ribbon's
dyads and triads).

**Where the numbers come from.**  As in
:mod:`~sbfsem.network.type_connectivity`: a loaded cell's synapses are all
known, so the connections *among the loaded cells* are all known (each is known
from either end), and a triad of three loaded cells is complete.  The census,
the feed-forward triads and the comparison are about the loaded cells alone.
Reciprocal pairs are also counted between a loaded cell and a partner that is
not loaded: the loaded cell's synapses give both directions.

**A connection** is :mod:`~sbfsem.network.type_connectivity`'s: an ordered pair
with at least ``threshold`` chemical synapses from one to the other.

**The comparison** draws ``samples`` random networks on the loaded cells from a
fixed ``seed`` (the same cells and settings give the same numbers) and counts
every motif in each (:data:`NULLS`):

``swap``
    Pairs of connections exchange their targets when the two targets are in one
    group, and no connection is doubled or made onto its own source: each cell
    keeps its connections in and out, and each pair of groups keeps its
    connections (the degree-preserving randomization of Milo et al. 2002,
    *Science* 298:824, within groups).  Each network starts from the real one
    and tries ten swaps per connection.
``pairs``
    Each ordered pair of distinct loaded cells is connected at random, with the
    share of its two groups' pairs that are connected: the random network of
    Song et al. 2005 (*PLoS Biol* 3:e68), one probability per pair of groups.

For each motif: the null's mean and SD, the observed over the mean, z, and the
share of random networks with at least (``PHigh``) or at most (``PLow``) as many,
each counted as (1 + k) / (1 + samples); ``P`` is twice the smaller, at most 1, and
``PHolm`` Holm's adjustment across the table (Holm 1979).

**It is offered only when the loaded set is reconstructed enough**
(:func:`readiness`): three loaded cells or more, a connection among them, and at
least ``min_linked`` of every loaded cell's synapses linked to a partner.  An
unlinked synapse may be with another loaded cell, so a cell traced but not linked
hides connections and the motifs they make.

**What neither null holds** (the caveats the large-scale papers give): where the
cells are.  Two cells whose dendrites overlap more are more likely to connect, so
a motif over-represented against these nulls may only say the cells overlap;
nulls that hold depth or distance, as large connectomes use, need positions for
every pair.  With few cells or few connections the random networks take few
values and the p values are coarse.  No MATLAB function computed any of this.
"""

from __future__ import annotations

import io
import itertools
from collections import Counter
from collections.abc import Sequence
from dataclasses import dataclass, field
from math import comb

import networkx as nx
import numpy as np
import pandas as pd
from networkx.algorithms.triads import TRIAD_NAMES, TRICODE_TO_NAME

from ..analysis.compare_stats import holm
from ..analysis.composition import contacts, normalize_label_map
from .type_connectivity import (
    CONNECTION_COLUMNS,
    GROUPINGS,
    LoadedCell,
    TypeConnectivity,
    _clean,
    group_of,
    group_order,
    type_connectivity,
)
from .type_connectivity import (
    table_to_csv as table_to_csv,
)

__all__ = [
    "NULLS",
    "SAMPLES",
    "MAX_SAMPLES",
    "MIN_LINKED",
    "TRIADS",
    "CELL_COLUMNS",
    "MOTIF_COLUMNS",
    "FEED_FORWARD_COLUMNS",
    "FEED_FORWARD_GROUP_COLUMNS",
    "RECIPROCAL_COLUMNS",
    "RECIPROCITY_COLUMNS",
    "SYNAPSE_PARTNER_COLUMNS",
    "PARTNER_SET_COLUMNS",
    "Motifs",
    "motifs",
    "motif_tables",
    "tables_from_rows",
    "BASE_COLUMNS",
    "readiness",
    "triad_census",
    "loaded_adjacency",
    "null_samples",
    "about_lines",
    "table_to_csv",
    "motifs_to_xlsx",
]

#: The random networks the counts are compared with.
NULLS: dict[str, str] = {
    "swap": "Connections swapped between cells: each cell keeps its connections in and out, and each "
            "pair of groups its connections (Milo et al. 2002's degree-preserving randomization, within "
            "groups)",
    "pairs": "Each ordered pair of loaded cells connected at random with its two groups' share of "
             "connected pairs (Song et al. 2005's random network, one probability per pair of groups)",
}

#: Random networks drawn by default, and at most.
SAMPLES = 1000
MAX_SAMPLES = 10_000

#: The share of every loaded cell's synapses that must be linked before the
#: comparison is offered.
MIN_LINKED = 0.5

#: Triads evaluated at most in one comparison (triads of the loaded cells times
#: random networks); past it the random networks are fewer, and the answer says so.
MAX_TRIAD_WORK = 100_000_000

#: Swaps tried per connection for each ``swap`` random network.
SWAPS_PER_CONNECTION = 10

#: The sixteen triads, in the census's order: code, name, and the connections
#: of one triad of that kind among cells a, b and c.
TRIADS: list[tuple[str, str, tuple[tuple[str, str], ...]]] = [
    ("003", "Unconnected", ()),
    ("012", "One connection", (("a", "b"),)),
    ("102", "A reciprocal pair", (("a", "b"), ("b", "a"))),
    ("021D", "Divergent: one onto two", (("a", "b"), ("a", "c"))),
    ("021U", "Convergent: two onto one", (("b", "a"), ("c", "a"))),
    ("021C", "Chain", (("a", "b"), ("b", "c"))),
    ("111D", "A reciprocal pair, a third onto one of them", (("a", "b"), ("b", "a"), ("c", "a"))),
    ("111U", "A reciprocal pair, one of them onto a third", (("a", "b"), ("b", "a"), ("a", "c"))),
    ("030T", "Feed-forward", (("a", "b"), ("b", "c"), ("a", "c"))),
    ("030C", "Cycle", (("a", "b"), ("b", "c"), ("c", "a"))),
    ("201", "Two reciprocal pairs", (("a", "b"), ("b", "a"), ("a", "c"), ("c", "a"))),
    ("120D", "One onto a reciprocal pair", (("a", "b"), ("a", "c"), ("b", "c"), ("c", "b"))),
    ("120U", "A reciprocal pair onto one", (("b", "a"), ("c", "a"), ("b", "c"), ("c", "b"))),
    ("120C", "A reciprocal pair in a cycle", (("a", "b"), ("b", "a"), ("b", "c"), ("c", "a"))),
    ("210", "Two reciprocal pairs and a connection",
     (("a", "b"), ("b", "a"), ("a", "c"), ("c", "a"), ("b", "c"))),
    ("300", "All three pairs reciprocal",
     (("a", "b"), ("b", "a"), ("a", "c"), ("c", "a"), ("b", "c"), ("c", "b"))),
]

#: The dyad rows that come before the triads.
_DYADS: list[tuple[str, str, str]] = [
    ("connections", "Connections", "a→b"),
    ("reciprocal", "Reciprocal pairs", "a→b, b→a"),
    ("one-way", "One-way pairs", "a→b, not b→a"),
]

#: One row per loaded cell.
CELL_COLUMNS = [
    "CellID", "Label", "Group", "Synapses", "SynapsesLinked", "Linked",
    "FromLoaded", "OntoLoaded", "Partners", "ReciprocalPartners",
]

#: One row per motif: the dyads, then the sixteen triads.
MOTIF_COLUMNS = [
    "Motif", "Name", "Pattern", "Observed", "NullMean", "NullSD", "Ratio", "Z", "PHigh", "PLow", "P", "PHolm",
]

#: One row per ordering of three loaded cells with a onto b, b onto c and a onto c.
FEED_FORWARD_COLUMNS = [
    "CellA", "LabelA", "GroupA", "CellB", "LabelB", "GroupB", "CellC", "LabelC", "GroupC",
    "SynapsesAB", "SynapsesBC", "SynapsesAC", "Triad",
]

#: The feed-forward orderings by the groups of a, b and c.
FEED_FORWARD_GROUP_COLUMNS = ["GroupA", "GroupB", "GroupC", "FeedForward", "Exact"]

#: One row per reciprocal pair that touches a loaded cell.
RECIPROCAL_COLUMNS = [
    "CellA", "LabelA", "GroupA", "LoadedA", "CellB", "LabelB", "GroupB", "LoadedB",
    "SynapsesAB", "SynapsesBA", "TypesAB", "TypesBA",
]

#: Reciprocity by the (unordered) groups of a pair.
RECIPROCITY_COLUMNS = ["GroupA", "GroupB", "ConnectedPairs", "ReciprocalPairs", "Reciprocity"]

#: Each loaded cell's output synapses by the number of partners each has.
SYNAPSE_PARTNER_COLUMNS = [
    "CellID", "Label", "SynapseName", "Synapses", "Unlinked", "OnePartner", "TwoPartners",
    "ThreePartners", "FourOrMore", "PartnersMean",
]

#: Each loaded cell's output synapses by the groups of their partners together.
PARTNER_SET_COLUMNS = ["CellID", "Label", "SynapseName", "Partners", "PartnersOfSynapse", "Synapses", "Share"]

_CODE_INDEX = np.array([TRIAD_NAMES.index(TRICODE_TO_NAME[code]) for code in range(64)], dtype=np.int64)
_TRIAD_INDEX = {code: k for k, code in enumerate(TRIAD_NAMES)}


def _pattern(edges) -> str:
    return ", ".join(f"{a}→{b}" for a, b in edges) if edges else "none"


# -- the census -----------------------------------------------------------------
def _triples(n: int) -> np.ndarray:
    """Every set of three of ``n`` cells, as rows of indices."""
    if n < 3:
        return np.zeros((0, 3), dtype=np.int64)
    return np.fromiter(itertools.chain.from_iterable(itertools.combinations(range(n), 3)),
                       dtype=np.int64, count=3 * comb(n, 3)).reshape(-1, 3)


def _census(adjacency: np.ndarray, triples: np.ndarray) -> np.ndarray:
    """The sixteen counts, in :data:`TRIADS`' order, of a boolean adjacency
    (``adjacency[i, j]``: i onto j).  Each triple's code is Batagelj and Mrvar's
    (networkx's ``_tricode``)."""
    if not len(triples):
        return np.zeros(16, dtype=np.int64)
    a = adjacency.astype(np.int64)
    i, j, k = triples[:, 0], triples[:, 1], triples[:, 2]
    codes = a[i, j] + 2 * a[j, i] + 4 * a[i, k] + 8 * a[k, i] + 16 * a[j, k] + 32 * a[k, j]
    return np.bincount(_CODE_INDEX[codes], minlength=16)


def triad_census(graph: nx.DiGraph) -> dict[str, int]:
    """The triad census of a directed graph, as :func:`networkx.triadic_census`
    gives it (self-loops ignored)."""
    nodes = list(graph.nodes)
    index = {node: k for k, node in enumerate(nodes)}
    adjacency = np.zeros((len(nodes), len(nodes)), dtype=bool)
    for u, v in graph.edges:
        if u != v:
            adjacency[index[u], index[v]] = True
    counts = _census(adjacency, _triples(len(nodes)))
    return {code: int(n) for code, n in zip(TRIAD_NAMES, counts, strict=True)}


def _dyads(adjacency: np.ndarray) -> np.ndarray:
    """Connections, reciprocal pairs and one-way pairs."""
    edges = int(adjacency.sum())
    mutual = int(np.logical_and(adjacency, adjacency.T).sum()) // 2
    return np.array([edges, mutual, edges - 2 * mutual], dtype=np.int64)


def _counts(adjacency: np.ndarray, triples: np.ndarray) -> np.ndarray:
    return np.concatenate([_dyads(adjacency), _census(adjacency, triples)])


# -- the loaded cells' network ---------------------------------------------------
def loaded_adjacency(tc: TypeConnectivity, threshold: int = 1) -> tuple[list[int], np.ndarray, pd.DataFrame]:
    """The loaded cells (in the cells table's order), the boolean adjacency of
    their connections of at least ``threshold`` synapses, and those connections."""
    if int(threshold) < 1:
        raise ValueError("the threshold is at least one synapse")
    ids = [int(i) for i in tc.cells["CellID"]]
    index = {cid: k for k, cid in enumerate(ids)}
    table = tc.connections
    among = table[table["PreLoaded"] & table["PostLoaded"] & (table["Synapses"] >= int(threshold))]
    adjacency = np.zeros((len(ids), len(ids)), dtype=bool)
    for pre, post in zip(among["PreID"].astype(int), among["PostID"].astype(int), strict=True):
        if pre != post:
            adjacency[index[pre], index[post]] = True
    return ids, adjacency, among


def _swap_network(adjacency: np.ndarray, groups: np.ndarray, rng: np.random.Generator,
                  attempts: int) -> np.ndarray:
    """One ``swap`` random network: targets exchanged between connections whose
    targets share a group, never a doubled connection or one onto its source."""
    rows, cols = np.nonzero(adjacency)
    src, dst = rows.tolist(), cols.tolist()
    m = len(src)
    if m < 2:
        return adjacency.copy()
    group = groups.tolist()
    edges = set(zip(src, dst, strict=True))
    buckets: dict[int, list[int]] = {}
    for e, d in enumerate(dst):
        buckets.setdefault(group[d], []).append(e)
    first = rng.integers(m, size=attempts).tolist()
    pick = rng.random(size=attempts).tolist()
    for e1, r in zip(first, pick, strict=True):
        bucket = buckets[group[dst[e1]]]
        if len(bucket) < 2:
            continue
        e2 = bucket[int(r * len(bucket))]
        a, b, c, d = src[e1], dst[e1], src[e2], dst[e2]
        if e1 == e2 or b == d or a in (c, d) or c == b or (a, d) in edges or (c, b) in edges:
            continue
        edges.difference_update(((a, b), (c, d)))
        edges.update(((a, d), (c, b)))
        dst[e1], dst[e2] = d, b
    out = np.zeros_like(adjacency, dtype=bool)
    out[src, dst] = True
    return out


def _pair_probabilities(adjacency: np.ndarray, groups: np.ndarray) -> np.ndarray:
    """Each ordered pair's probability under ``pairs``: the share of its two
    groups' ordered pairs of distinct cells that are connected."""
    n = len(groups)
    prob = np.zeros((n, n))
    off = ~np.eye(n, dtype=bool)
    for x in np.unique(groups):
        rows = groups == x
        for y in np.unique(groups):
            cols = groups == y
            block = np.outer(rows, cols) & off
            tested = int(block.sum())
            if tested:
                prob[block] = adjacency[block].sum() / tested
    return prob


def null_samples(adjacency: np.ndarray, groups, *, null: str = "swap", samples: int = SAMPLES,
                 seed: int = 0) -> np.ndarray:
    """The motif counts (:data:`_DYADS`, then :data:`TRIADS`) of ``samples``
    random networks of kind ``null``, one row each."""
    if null not in NULLS:
        raise ValueError(f"null must be one of {sorted(NULLS)}, not {null!r}")
    codes = np.unique(np.asarray(list(groups), dtype=object), return_inverse=True)[1].astype(np.int64)
    n = adjacency.shape[0]
    triples = _triples(n)
    rng = np.random.default_rng(seed)
    out = np.zeros((int(samples), len(_DYADS) + 16), dtype=np.int64)
    if null == "swap":
        attempts = SWAPS_PER_CONNECTION * int(adjacency.sum())
        for s in range(int(samples)):
            out[s] = _counts(_swap_network(adjacency, codes, rng, attempts), triples)
    else:
        prob = _pair_probabilities(adjacency, codes)
        for s in range(int(samples)):
            out[s] = _counts(rng.random((n, n)) < prob, triples)
    return out


def _compare(observed: np.ndarray, null: np.ndarray) -> pd.DataFrame:
    rows = []
    for k, (motif, name, pattern) in enumerate(
            [*_DYADS, *((code, name, _pattern(edges)) for code, name, edges in TRIADS)]):
        obs = int(observed[k])
        values = null[:, k].astype(float)
        n = len(values)
        mean = float(values.mean()) if n else np.nan
        sd = float(values.std(ddof=1)) if n > 1 else np.nan
        high = (1 + int((values >= obs).sum())) / (1 + n) if n else np.nan
        low = (1 + int((values <= obs).sum())) / (1 + n) if n else np.nan
        rows.append({
            "Motif": motif, "Name": name, "Pattern": pattern, "Observed": obs,
            "NullMean": mean, "NullSD": sd,
            "Ratio": obs / mean if n and mean > 0 else np.nan,
            "Z": (obs - mean) / sd if n > 1 and sd > 0 else np.nan,
            "PHigh": high, "PLow": low,
            "P": min(1.0, 2.0 * min(high, low)) if n else np.nan,
        })
    table = pd.DataFrame(rows, columns=MOTIF_COLUMNS)
    table["PHolm"] = holm(table["P"].to_numpy(dtype=float))
    return table


# -- the tables ------------------------------------------------------------------
@dataclass
class Motifs:
    """The loaded cells and their motifs; see the module's notes."""

    cells: pd.DataFrame
    motifs: pd.DataFrame
    feed_forward: pd.DataFrame
    feed_forward_groups: pd.DataFrame
    reciprocal: pd.DataFrame
    reciprocity: pd.DataFrame
    synapse_partners: pd.DataFrame
    partner_sets: pd.DataFrame
    #: Every connection that touches a loaded cell, at any threshold
    #: (:data:`~sbfsem.network.type_connectivity.CONNECTION_COLUMNS`).
    connections: pd.DataFrame = field(default_factory=lambda: pd.DataFrame(columns=CONNECTION_COLUMNS))
    group_by: str = "class"
    volume: str = ""
    threshold: int = 1
    null: str = "swap"
    samples: int = 0
    samples_asked: int = SAMPLES
    seed: int = 0
    min_linked: float = MIN_LINKED
    ready: bool = False
    why: list[str] = field(default_factory=list)
    compared: bool = False

    @property
    def loaded(self) -> list[int]:
        return [int(i) for i in self.cells["CellID"]]


def readiness(cells: pd.DataFrame, n_connections: int, min_linked: float = MIN_LINKED) -> list[str]:
    """Why the loaded set is not reconstructed enough for the comparison, or
    nothing when it is: three loaded cells or more, a connection among them, and
    ``min_linked`` of every loaded cell's synapses linked."""
    why = []
    if len(cells) < 3:
        why.append(f"{len(cells)} loaded cell{'s' if len(cells) != 1 else ''} of the volume; motifs need three or more")
    if not n_connections:
        why.append("no connection among the loaded cells at this threshold")
    for row in cells.itertuples(index=False):
        linked = float(row.Linked) if pd.notna(row.Linked) else 0.0
        if linked < float(min_linked):
            why.append(f"c{int(row.CellID)} has {linked:.0%} of its synapses linked "
                       f"({int(row.SynapsesLinked)} of {int(row.Synapses)}); the comparison needs "
                       f"{float(min_linked):.0%}")
    return why


def _linked_synapses(cell: LoadedCell) -> tuple[int, int]:
    """A cell's chemical synapses, inputs and outputs, and those linked to a partner."""
    total = linked = 0
    for side in ("input", "output"):
        frame = contacts(cell.links, side=side)
        if frame.empty:
            continue
        per = frame.groupby("SynapseID")["PartnersOfSynapse"].first()
        total += int(len(per))
        linked += int((per > 0).sum())
    return total, linked


def _synapse_partners(cells: Sequence[LoadedCell], group_by: str, mapping) -> tuple[pd.DataFrame, pd.DataFrame]:
    counts_rows, set_rows = [], []
    for cell in cells:
        cid, label = int(cell.id), _clean(cell.label)
        frame = contacts(cell.links, side="output", label_map=mapping)
        if frame.empty:
            continue
        for name, rows in frame.groupby("SynapseName", sort=True):
            per = rows.groupby("SynapseID")
            partners = per["PartnersOfSynapse"].first()
            n = int(len(partners))
            linked = partners[partners > 0]
            counts_rows.append({
                "CellID": cid, "Label": label, "SynapseName": str(name), "Synapses": n,
                "Unlinked": int((partners == 0).sum()), "OnePartner": int((partners == 1).sum()),
                "TwoPartners": int((partners == 2).sum()), "ThreePartners": int((partners == 3).sum()),
                "FourOrMore": int((partners >= 4).sum()),
                "PartnersMean": float(linked.mean()) if len(linked) else np.nan,
            })
            sets: Counter = Counter()
            for _sid, group in per:
                seen = group.dropna(subset=["PartnerID"]).drop_duplicates(subset=["PartnerID"])
                if seen.empty:
                    continue
                names = sorted(group_of(lab, group_by, mapping) for lab in seen["PartnerLabel"])
                sets[(" + ".join(names), len(names))] += 1
            total = int(sum(sets.values()))
            for (text, k), count in sorted(sets.items(), key=lambda kv: (-kv[1], kv[0])):
                set_rows.append({"CellID": cid, "Label": label, "SynapseName": str(name), "Partners": text,
                                 "PartnersOfSynapse": k, "Synapses": int(count),
                                 "Share": count / total if total else np.nan})
    return (pd.DataFrame(counts_rows, columns=SYNAPSE_PARTNER_COLUMNS),
            pd.DataFrame(set_rows, columns=PARTNER_SET_COLUMNS))


def _reciprocal(tc: TypeConnectivity, threshold: int, order: dict[str, int]) -> tuple[pd.DataFrame, pd.DataFrame]:
    table = tc.connections[tc.connections["Synapses"] >= int(threshold)]
    by_pair = {(int(r.PreID), int(r.PostID)): r for r in table.itertuples(index=False)}
    loaded = set(tc.loaded)
    rows = []
    connected: Counter = Counter()
    mutual: Counter = Counter()
    done: set[tuple[int, int]] = set()
    for (pre, post), row in by_pair.items():
        key = (min(pre, post), max(pre, post))
        if key in done:
            continue
        done.add(key)
        back = by_pair.get((post, pre))
        a_first = pre in loaded and (post not in loaded or pre < post)
        a, b = (pre, post) if a_first else (post, pre)
        group_a = str(row.PreGroup if a_first else row.PostGroup)
        group_b = str(row.PostGroup if a_first else row.PreGroup)
        pair_key = tuple(sorted((group_a, group_b), key=lambda g: (order.get(g, len(order)), g)))
        connected[pair_key] += 1
        if back is None:
            continue
        ra, rb = (row, back) if a_first else (back, row)
        mutual[pair_key] += 1
        rows.append({
            "CellA": a, "LabelA": str(row.PreLabel if a_first else row.PostLabel), "GroupA": group_a,
            "LoadedA": a in loaded,
            "CellB": b, "LabelB": str(row.PostLabel if a_first else row.PreLabel), "GroupB": group_b,
            "LoadedB": b in loaded,
            "SynapsesAB": int(ra.Synapses), "SynapsesBA": int(rb.Synapses),
            "TypesAB": str(ra.Types), "TypesBA": str(rb.Types),
        })
    pairs = pd.DataFrame(rows, columns=RECIPROCAL_COLUMNS)
    if not pairs.empty:
        pairs = pairs.sort_values(["LoadedB", "CellA", "CellB"], ascending=[False, True, True],
                                  kind="stable").reset_index(drop=True)
    groups = pd.DataFrame(
        [{"GroupA": ga, "GroupB": gb, "ConnectedPairs": n, "ReciprocalPairs": mutual[(ga, gb)],
          "Reciprocity": mutual[(ga, gb)] / n}
         for (ga, gb), n in sorted(connected.items(), key=lambda kv: (-kv[1], kv[0]))],
        columns=RECIPROCITY_COLUMNS)
    return pairs, groups


def _feed_forward(ids, adjacency, among: pd.DataFrame, info: dict[int, tuple[str, str]],
                  order: dict[str, int]) -> tuple[pd.DataFrame, pd.DataFrame]:
    synapses = {(int(p), int(q)): int(n) for p, q, n in
                zip(among["PreID"], among["PostID"], among["Synapses"], strict=True)}
    n = len(ids)
    rows = []
    for a in range(n):
        for b in np.flatnonzero(adjacency[a]).tolist():
            for c in np.flatnonzero(adjacency[b]).tolist():
                if c == a or not adjacency[a, c]:
                    continue
                code = int(adjacency[a, b]) + 2 * int(adjacency[b, a]) + 4 * int(adjacency[a, c]) \
                    + 8 * int(adjacency[c, a]) + 16 * int(adjacency[b, c]) + 32 * int(adjacency[c, b])
                ca, cb, cc = ids[a], ids[b], ids[c]
                rows.append({
                    "CellA": ca, "LabelA": info[ca][0], "GroupA": info[ca][1],
                    "CellB": cb, "LabelB": info[cb][0], "GroupB": info[cb][1],
                    "CellC": cc, "LabelC": info[cc][0], "GroupC": info[cc][1],
                    "SynapsesAB": synapses[(ca, cb)], "SynapsesBC": synapses[(cb, cc)],
                    "SynapsesAC": synapses[(ca, cc)], "Triad": TRICODE_TO_NAME[code],
                })
    table = pd.DataFrame(rows, columns=FEED_FORWARD_COLUMNS)
    tally: Counter = Counter()
    exact: Counter = Counter()
    for row in table.itertuples(index=False):
        key = (row.GroupA, row.GroupB, row.GroupC)
        tally[key] += 1
        exact[key] += row.Triad == "030T"
    def rank(g):
        return (order.get(g, len(order)), g)

    groups = pd.DataFrame(
        [{"GroupA": a, "GroupB": b, "GroupC": c, "FeedForward": k, "Exact": exact[(a, b, c)]}
         for (a, b, c), k in sorted(tally.items(), key=lambda kv: (-kv[1], *map(rank, kv[0])))],
        columns=FEED_FORWARD_GROUP_COLUMNS)
    return table, groups


def _checked(null: str, samples: int, min_linked: float, threshold: int) -> None:
    if null not in NULLS:
        raise ValueError(f"null must be one of {sorted(NULLS)}, not {null!r}")
    if not 1 <= int(samples) <= MAX_SAMPLES:
        raise ValueError(f"samples must be 1 to {MAX_SAMPLES}")
    if not 0.0 <= float(min_linked) <= 1.0:
        raise ValueError("min_linked is a share, 0 to 1")
    if int(threshold) < 1:
        raise ValueError("the threshold is at least one synapse")


def motifs(cells: Sequence[LoadedCell], *, group_by: str = "class", label_map=None, volume: str = "",
           threshold: int = 1, null: str = "swap", samples: int = SAMPLES, seed: int = 0,
           min_linked: float = MIN_LINKED, force: bool = False) -> Motifs:
    """The motifs of ``cells`` (see the module's notes).  The comparison with
    ``samples`` random networks of kind ``null`` is drawn when the loaded set is
    reconstructed enough (:func:`readiness`), or with ``force`` when it has two
    cells and a connection at least."""
    _checked(null, samples, min_linked, threshold)
    mapping = normalize_label_map(label_map)
    tc = type_connectivity(cells, group_by=group_by, label_map=mapping, volume=volume)
    counted = {int(c.id): _linked_synapses(c) for c in cells}
    base = tc.cells[["CellID", "Label", "Group"]].copy()
    base["Synapses"] = [counted[int(c)][0] for c in base["CellID"]]
    base["SynapsesLinked"] = [counted[int(c)][1] for c in base["CellID"]]
    result = motif_tables(base, tc.connections, group_by=group_by, volume=volume, threshold=threshold,
                          null=null, samples=samples, seed=seed, min_linked=min_linked, force=force)
    result.synapse_partners, result.partner_sets = _synapse_partners(cells, group_by, mapping)
    return result


#: The columns of the cells :func:`motif_tables` starts from.
BASE_COLUMNS = ["CellID", "Label", "Group", "Synapses", "SynapsesLinked"]


def tables_from_rows(cells, connections, *, max_connections: int = 50_000) -> tuple[pd.DataFrame, pd.DataFrame]:
    """The cells (:data:`BASE_COLUMNS`, more ignored) and connections
    (:data:`~sbfsem.network.type_connectivity.CONNECTION_COLUMNS`) as a page sends
    them back, checked: every connection touches one of the cells."""
    try:
        base = pd.DataFrame([{k: row[k] for k in BASE_COLUMNS} for row in cells], columns=BASE_COLUMNS)
        table = pd.DataFrame([{k: row[k] for k in CONNECTION_COLUMNS} for row in connections],
                             columns=CONNECTION_COLUMNS)
    except KeyError as exc:
        raise ValueError(f"a row has no {exc.args[0]!r}") from exc
    except TypeError as exc:
        raise ValueError("each row is an object of named values") from exc
    if base.empty:
        raise ValueError("no loaded cell")
    if len(table) > max_connections:
        raise ValueError(f"at most {max_connections:,} connections")
    for column in ("CellID", "Synapses", "SynapsesLinked"):
        base[column] = base[column].astype(int)
    for column in ("Label", "Group"):
        base[column] = base[column].fillna("").astype(str)
    if base["CellID"].duplicated().any():
        raise ValueError("a cell is given twice")
    if (base["SynapsesLinked"] > base["Synapses"]).any() or (base["SynapsesLinked"] < 0).any():
        raise ValueError("a cell has more synapses linked than it has")
    for column in ("PreID", "PostID", "Synapses"):
        table[column] = table[column].astype(int)
    for column in ("PreLoaded", "PostLoaded"):
        table[column] = table[column].astype(bool)
    for column in ("PreLabel", "PreGroup", "PostLabel", "PostGroup", "CountedOn", "Types"):
        table[column] = table[column].fillna("").astype(str)
    for column in ("PostInputs", "InputFraction"):
        table[column] = pd.to_numeric(table[column], errors="coerce").astype(float)
    loaded = set(base["CellID"])
    touches = table["PreID"].isin(loaded) | table["PostID"].isin(loaded)
    if not touches.all():
        raise ValueError("a connection touches none of the cells")
    if (table["PreLoaded"] != table["PreID"].isin(loaded)).any() or \
            (table["PostLoaded"] != table["PostID"].isin(loaded)).any():
        raise ValueError("a connection's Loaded flags disagree with the cells")
    if (table["Synapses"] < 1).any():
        raise ValueError("a connection has no synapse")
    return base, table


def motif_tables(cells: pd.DataFrame, connections: pd.DataFrame, *, group_by: str = "class",
                 volume: str = "", threshold: int = 1, null: str = "swap", samples: int = SAMPLES,
                 seed: int = 0, min_linked: float = MIN_LINKED, force: bool = False) -> Motifs:
    """Everything that depends on the threshold and the comparison, from the
    loaded cells (:data:`BASE_COLUMNS`) and every connection that touches one:
    nothing is asked of Viking.  The output synapses' tables are left empty."""
    _checked(null, samples, min_linked, threshold)
    if group_by not in GROUPINGS:
        raise ValueError(f"group_by must be one of {sorted(GROUPINGS)}, not {group_by!r}")
    tc = TypeConnectivity(cells=cells[["CellID", "Label", "Group"]].reset_index(drop=True),
                          connections=connections.reset_index(drop=True), group_by=group_by, volume=volume)
    order = {g: k for k, g in enumerate(group_order(tc))}
    ids, adjacency, among = loaded_adjacency(tc, threshold)
    groups = [str(g) for g in tc.cells["Group"]]
    info = {cid: (str(lab), g) for cid, lab, g in zip(ids, tc.cells["Label"], groups, strict=True)}

    reciprocal, reciprocity = _reciprocal(tc, threshold, order)
    partners: Counter = Counter()
    mutual: Counter = Counter()
    kept = tc.connections[tc.connections["Synapses"] >= int(threshold)]
    for cid in ids:
        mine = kept[(kept["PreID"] == cid) | (kept["PostID"] == cid)]
        others = set(mine["PreID"].astype(int)) | set(mine["PostID"].astype(int))
        others.discard(cid)
        partners[cid] = len(others)
    for row in reciprocal.itertuples(index=False):
        for end in (int(row.CellA), int(row.CellB)):
            mutual[end] += 1
    cell_table = cells.reset_index(drop=True).copy()
    total, linked = cell_table["Synapses"].astype(int), cell_table["SynapsesLinked"].astype(int)
    cell_table["Linked"] = [b / a if a else np.nan for a, b in zip(total, linked, strict=True)]
    cell_table["FromLoaded"] = adjacency.sum(axis=0).astype(int)
    cell_table["OntoLoaded"] = adjacency.sum(axis=1).astype(int)
    cell_table["Partners"] = [partners[c] for c in ids]
    cell_table["ReciprocalPartners"] = [mutual[c] for c in ids]
    cell_table = cell_table[CELL_COLUMNS]

    why = readiness(cell_table, int(adjacency.sum()), min_linked)
    ready = not why
    triples = _triples(len(ids))
    observed = _counts(adjacency, triples)
    drawable = len(ids) >= 2 and int(adjacency.sum()) > 0
    compared = drawable and (ready or force)
    used = 0
    if compared:
        used = int(samples)
        if len(triples):
            used = max(1, min(used, MAX_TRIAD_WORK // len(triples)))
        null_table = _compare(observed, null_samples(adjacency, groups, null=null, samples=used, seed=seed))
    else:
        null_table = _compare(observed, np.zeros((0, len(observed)), dtype=np.int64))
    feed_forward, feed_forward_groups = _feed_forward(ids, adjacency, among, info, order)
    return Motifs(
        cells=cell_table, motifs=null_table, feed_forward=feed_forward,
        feed_forward_groups=feed_forward_groups, reciprocal=reciprocal, reciprocity=reciprocity,
        synapse_partners=pd.DataFrame(columns=SYNAPSE_PARTNER_COLUMNS),
        partner_sets=pd.DataFrame(columns=PARTNER_SET_COLUMNS), connections=tc.connections,
        group_by=group_by, volume=volume, threshold=int(threshold), null=null, samples=used,
        samples_asked=int(samples), seed=int(seed), min_linked=float(min_linked), ready=ready, why=why,
        compared=compared)


# -- files -----------------------------------------------------------------------
def about_lines(m: Motifs) -> list[tuple[str, str]]:
    """What each table holds and how it was counted, for a file's About sheet."""
    compared = (f"{m.samples} random networks ({NULLS[m.null]}), seed {m.seed}"
                + (f"; {m.samples_asked} asked, fewer drawn to keep the triads evaluated under "
                   f"{MAX_TRIAD_WORK:,}" if m.samples < m.samples_asked else "")
                if m.compared else "Not drawn: " + "; ".join(m.why))
    return [
        ("Volume", m.volume),
        ("Loaded cells", f"{len(m.cells)}: " + ", ".join(f"c{i}" for i in m.loaded)),
        ("Grouping", GROUPINGS[m.group_by]),
        ("Connection", f"An ordered pair of cells with at least {m.threshold} chemical synapse"
                       f"{'s' if m.threshold != 1 else ''} from one to the other (gap junctions, touches "
                       "and desmosomes are not connections)."),
        ("Cells", "Synapses: the cell's chemical synapses, inputs and outputs; SynapsesLinked: those linked "
                  "to a partner, and Linked their share; "
                  "FromLoaded and OntoLoaded: its connections with other loaded cells; Partners: the cells "
                  "it is connected with either way; ReciprocalPartners: those connected both ways."),
        ("Motifs", "Among the loaded cells only, whose connections with each other are all known: "
                   "connections, reciprocal and one-way pairs, and the sixteen triads of the triad census "
                   "(Holland and Leinhardt's codes; Pattern gives one triad of each kind among cells a, b, c)."),
        ("Comparison", compared),
        ("Statistics", "NullMean and NullSD over the random networks (SD with n - 1); Ratio, observed over "
                       "the mean; Z, (observed - mean) / SD; PHigh and PLow, the share of random networks "
                       "with at least and at most as many, as (1 + k) / (1 + n); P, twice the smaller, at "
                       "most 1; PHolm, Holm's adjustment across the table."),
        ("Readiness", f"The comparison is offered with three loaded cells or more, a connection among them, "
                      f"and at least {m.min_linked:.0%} of every loaded cell's synapses linked: an unlinked "
                      "synapse may be with another loaded cell."),
        ("Feed-forward", "Every ordering of three loaded cells with a onto b, b onto c and a onto c. A triad "
                         "with more connections (120D, 120U, 210, 300) holds several; Triad is its census code, "
                         "and Exact counts those that are only feed-forward (030T)."),
        ("Reciprocal pairs", "Every pair connected both ways that touches a loaded cell; a loaded cell first. "
                             "A loaded cell's synapses give both directions with any partner."),
        ("Reciprocity", "Of the connected pairs of two groups that touch a loaded cell, those connected both "
                        "ways."),
        ("Synapse partners", "Each loaded cell's output synapses by how many partner cells each is linked to "
                             "(a ribbon with two is a dyad); a partner cell is counted once per synapse."),
        ("Partner sets", "The same synapses by the groups of their partners together, sorted: 'AC + GC' is a "
                         "synapse onto one cell of each."),
        ("What the nulls do not hold", "Where the cells are: cells whose dendrites overlap more connect more, "
                                       "so a motif over-represented here may only say the cells overlap. "
                                       "With few cells or connections the random networks take few values "
                                       "and the p values are coarse."),
        ("References", "Milo et al. 2002, Science 298:824 (PubMed 12399590); Song et al. 2005, PLoS Biol "
                       "3:e68 (PubMed 15737062); Holm 1979."),
    ]


def motifs_to_xlsx(m: Motifs, *, made: Sequence[tuple[str, str]] = ()) -> bytes:
    """Every table in one workbook, and an About sheet."""
    sheets = {
        "Cells": m.cells,
        "Motifs": m.motifs,
        "Feed-forward": m.feed_forward,
        "Feed-forward groups": m.feed_forward_groups,
        "Reciprocal pairs": m.reciprocal,
        "Reciprocity": m.reciprocity,
        "Synapse partners": m.synapse_partners,
        "Partner sets": m.partner_sets,
        "About": pd.DataFrame([*made, *about_lines(m)], columns=["Item", "What it is"]),
    }
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        for name, frame in sheets.items():
            if name == "About":
                shown = frame
            else:
                shown = frame.copy()
                shown.insert(0, "Volume", m.volume)
            shown.to_excel(writer, sheet_name=name, index=False)
    return buffer.getvalue()

