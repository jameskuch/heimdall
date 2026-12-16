"""Comparing groups: the tests, effect sizes and intervals the papers use (2.104.0).

The literature review (``docs/context/literature-review-2026-12-15.md``) found that the
retina connectomics papers describe 1 to 8 cells of a type and, when they test, use a
t-test, Mann–Whitney, Kolmogorov–Smirnov, Fisher's exact test or Rayleigh's; journals
ask for effect sizes too.  This module gives those, with **the cell as the unit**: a
group is a list of numbers, one per cell (or one per synapse when a caller compares the
synapses of one cell, and says so with ``unit="synapse"``).

* :func:`compare_groups`: one measure, two or more groups.  Each group's n, mean, SD,
  SEM, CV, median and quartiles, with bootstrapped intervals for the mean and median;
  for each pair of groups, Mann–Whitney U, Welch's t and Kolmogorov–Smirnov, each with
  its effect size (Cliff's δ, Hedges' g, D) and a bootstrapped interval; for three or
  more groups, Kruskal–Wallis with ε².
* :func:`compare_measures`: many measures at once, with **Holm's correction across
  the table**, for each test separately.
* :func:`compare_table`: the same from a table with one row per cell and a column
  naming each cell's group (the Loaded cells .csv read with pandas).
* :func:`contingency_test`: counts in a table (cells by partner class): Fisher's exact
  test for 2 × 2; for a larger table χ², its p from random tables with the same margins
  when an expected count is under 5 (as R's ``chisq.test(simulate.p.value = TRUE)``);
  Cramér's V as the effect size.
* :func:`holm`, :func:`cohens_d`, :func:`hedges_g`, :func:`cliffs_delta`,
  :func:`bootstrap_ci`: the pieces, for a notebook.

Rayleigh's test of direction is :func:`sbfsem.analysis.density.rayleigh` (2.98.0).

The bootstrap draws each group's values with replacement, independently of the other
groups, ``n_boot`` times from a fixed ``seed``, so the same numbers give the same
intervals; an interval is the middle ``ci`` percent of the resampled statistic (the
percentile method).  With few values (under about 10) it is too narrow; a group with
fewer than :data:`MIN_N` gets no interval, and a warning.
"""

from __future__ import annotations

import io
import math
import warnings
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
from itertools import combinations

import numpy as np
import pandas as pd
from scipy import stats as sps

__all__ = [
    "MIN_N",
    "N_BOOT",
    "CI",
    "MAX_PAIRWISE_GROUPS",
    "TESTS",
    "GroupComparison",
    "holm",
    "cohens_d",
    "hedges_g",
    "cliffs_delta",
    "bootstrap_ci",
    "compare_groups",
    "compare_measures",
    "compare_table",
    "contingency_test",
    "comparison_to_csv",
    "comparison_to_xlsx",
    "about_lines",
]

#: Fewer values than this in a group earns a warning.
MIN_N = 3
#: Bootstrap resamples.
N_BOOT = 10_000
#: Interval width, percent.
CI = 95.0
#: With more groups than this, only Kruskal–Wallis is run, not every pair.
MAX_PAIRWISE_GROUPS = 8
#: Random tables for a Monte Carlo χ² p.
N_TABLES = 10_000
#: Resamples drawn at a time, to bound memory.
_CHUNK = 1_000
_NO_CI = (float("nan"), float("nan"))

#: The tests, in the order a table lists them: (name, statistic, effect size).
TESTS = (
    ("Mann–Whitney U", "U", "Cliff's δ"),
    ("Welch's t", "t", "Hedges' g"),
    ("Kolmogorov–Smirnov", "D", "D"),
    ("Kruskal–Wallis", "H", "ε²"),
)

SUMMARY_COLUMNS = [
    "measure", "group", "n", "mean", "sd", "sem", "cv_pct", "median", "q1", "q3", "iqr",
    "min", "max", "mean_ci_low", "mean_ci_high", "median_ci_low", "median_ci_high", "members",
]
TEST_COLUMNS = [
    "measure", "comparison", "group_a", "group_b", "n_a", "n_b", "test", "statistic_name",
    "statistic", "df", "p", "p_holm", "effect_name", "effect_size", "effect_ci_low",
    "effect_ci_high", "difference_name", "difference", "difference_ci_low",
    "difference_ci_high", "note",
]


def _plural(unit: str, n: int) -> str:
    return unit if n == 1 else f"{unit}s"


# -- pieces ------------------------------------------------------------------------
def _clean(values) -> np.ndarray:
    """The finite values, as float64, sorted."""
    array = np.asarray(values, dtype=float).ravel()
    return np.sort(array[np.isfinite(array)])


def holm(p_values) -> np.ndarray:
    """Holm's step-down adjustment of a family of p values; NaN stays NaN and is not counted.

    The k-th smallest of m p values is multiplied by m − k + 1; the adjusted values are
    then made non-decreasing in that order and capped at 1 (Holm 1979).
    """
    p = np.asarray(p_values, dtype=float).ravel()
    out = np.full(p.shape, np.nan)
    finite = np.flatnonzero(np.isfinite(p))
    m = finite.size
    if m == 0:
        return out
    order = finite[np.argsort(p[finite], kind="stable")]
    scaled = p[order] * (m - np.arange(m))
    out[order] = np.minimum(np.maximum.accumulate(scaled), 1.0)
    return out


def cohens_d(a, b) -> float:
    """(mean a − mean b) over the pooled SD (n − 1 in each group)."""
    a, b = _clean(a), _clean(b)
    n1, n2 = a.size, b.size
    if n1 < 2 or n2 < 2:
        return float("nan")
    pooled = ((n1 - 1) * a.var(ddof=1) + (n2 - 1) * b.var(ddof=1)) / (n1 + n2 - 2)
    if pooled <= 0:
        return float("nan")
    return float((a.mean() - b.mean()) / math.sqrt(pooled))


def _hedges_j(n1: int, n2: int) -> float:
    """Hedges' small-sample correction, 1 − 3 / (4 (n1 + n2) − 9)."""
    return 1.0 - 3.0 / (4.0 * (n1 + n2) - 9.0)


def hedges_g(a, b) -> float:
    """Cohen's d times Hedges' correction for small samples."""
    a, b = _clean(a), _clean(b)
    d = cohens_d(a, b)
    return float(d * _hedges_j(a.size, b.size)) if np.isfinite(d) else float("nan")


def cliffs_delta(a, b) -> float:
    """P(a > b) − P(a < b) over every pair: from −1 (every b larger) to 1 (every a larger)."""
    a, b = _clean(a), _clean(b)
    if a.size == 0 or b.size == 0:
        return float("nan")
    below = np.searchsorted(b, a, side="left")   # b values under each a
    above = b.size - np.searchsorted(b, a, side="right")
    return float((below.sum() - above.sum()) / (a.size * b.size))


def bootstrap_ci(values, statistic: str = "mean", *, n_boot: int = N_BOOT, ci: float = CI,
                 seed: int = 0) -> tuple[float, float]:
    """The percentile bootstrap interval of one group's ``mean`` or ``median``."""
    v = _clean(values)
    if v.size < 2:
        return float("nan"), float("nan")
    boot = _GroupBoot(v, n_boot)
    rng = np.random.default_rng(seed)
    for start in range(0, n_boot, _CHUNK):
        boot.draw(rng, start, min(_CHUNK, n_boot - start))
    if statistic not in ("mean", "median"):
        raise ValueError("statistic must be mean or median")
    return _interval(boot.means if statistic == "mean" else boot.medians, ci)


def _interval(samples: np.ndarray, ci: float) -> tuple[float, float]:
    finite = samples[np.isfinite(samples)]
    if finite.size == 0:
        return float("nan"), float("nan")
    tail = (100.0 - ci) / 2.0
    low, high = np.percentile(finite, [tail, 100.0 - tail])
    return float(low), float(high)


# -- the bootstrap, as counts ------------------------------------------------------
class _GroupBoot:
    """One group's resamples, drawn as counts: how often each (sorted) value is drawn.

    A resample's mean, variance and order statistics, and a pair's Cliff's δ, all
    follow from the counts in time linear in n, so no resample is ever sorted.
    """

    def __init__(self, values: np.ndarray, n_boot: int):
        self.v = values
        self.n = values.size
        self.means = np.full(n_boot, np.nan)
        self.vars = np.full(n_boot, np.nan)
        self.medians = np.full(n_boot, np.nan)
        self.counts: np.ndarray | None = None
        self.cumulative: np.ndarray | None = None  # with a leading 0 column

    def draw(self, rng: np.random.Generator, start: int, size: int) -> None:
        n = self.n
        if n == 0:
            self.counts = np.zeros((size, 0))
            self.cumulative = np.zeros((size, 1))
            return
        picks = rng.integers(0, n, size=(size, n))
        flat = (picks + (np.arange(size)[:, None] * n)).ravel()
        counts = np.bincount(flat, minlength=size * n).reshape(size, n).astype(float)
        cumulative = np.zeros((size, n + 1))
        np.cumsum(counts, axis=1, out=cumulative[:, 1:])
        stop = start + size
        means = counts @ self.v / n
        self.means[start:stop] = means
        if n > 1:
            squares = counts @ (self.v * self.v)
            self.vars[start:stop] = np.maximum(squares - n * means * means, 0.0) / (n - 1)
        self.medians[start:stop] = self._order_median(cumulative)
        self.counts = counts
        self.cumulative = cumulative

    def _order_median(self, cumulative: np.ndarray) -> np.ndarray:
        n = self.n

        def kth(k: int) -> np.ndarray:  # the k-th smallest (from 1) of each resample
            return self.v[np.argmax(cumulative[:, 1:] >= k, axis=1)]

        if n % 2:
            return kth((n + 1) // 2)
        return (kth(n // 2) + kth(n // 2 + 1)) / 2.0


def _boot_delta(a: _GroupBoot, b: _GroupBoot) -> np.ndarray:
    """Cliff's δ of each resample pair in the current chunk."""
    lo = np.searchsorted(b.v, a.v, side="left")
    hi = np.searchsorted(b.v, a.v, side="right")
    assert a.counts is not None and b.cumulative is not None
    # b values under a_i minus b values over it, in each resample of b.
    signed = b.cumulative[:, lo] + b.cumulative[:, hi] - b.n
    return (a.counts * signed).sum(axis=1) / (a.n * b.n)


def _boot_g(a: _GroupBoot, b: _GroupBoot) -> np.ndarray:
    n1, n2 = a.n, b.n
    with np.errstate(invalid="ignore", divide="ignore"):
        pooled = np.sqrt(((n1 - 1) * a.vars + (n2 - 1) * b.vars) / (n1 + n2 - 2))
        g = (a.means - b.means) / pooled * _hedges_j(n1, n2)
    g[~np.isfinite(g)] = np.nan
    return g


# -- one measure -------------------------------------------------------------------
@dataclass
class GroupComparison:
    """The result of :func:`compare_groups` or :func:`compare_measures`."""

    #: One row per measure and group: :data:`SUMMARY_COLUMNS`.
    summary: pd.DataFrame
    #: One row per measure, comparison and test: :data:`TEST_COLUMNS`.
    tests: pd.DataFrame
    warnings: list[str] = field(default_factory=list)
    unit: str = "cell"
    n_boot: int = N_BOOT
    ci: float = CI
    seed: int = 0


def _quiet(call, *args, **kwargs):
    """A SciPy test, with NaN for a result it cannot give (identical values, n = 1)."""
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            return call(*args, **kwargs)
        except ValueError:
            return None


def _row(measure, comparison, a, b, n_a, n_b, test, statistic, df, p, effect, effect_ci,
         difference_name="", difference=float("nan"), difference_ci=(float("nan"),) * 2,
         note="") -> dict:
    name, statistic_name, effect_name = next(t for t in TESTS if t[0] == test)
    return {
        "measure": measure, "comparison": comparison, "group_a": a, "group_b": b,
        "n_a": n_a, "n_b": n_b, "test": name, "statistic_name": statistic_name,
        "statistic": _num(statistic), "df": _num(df), "p": _num(p), "p_holm": float("nan"),
        "effect_name": effect_name, "effect_size": _num(effect),
        "effect_ci_low": _num(effect_ci[0]), "effect_ci_high": _num(effect_ci[1]),
        "difference_name": difference_name, "difference": _num(difference),
        "difference_ci_low": _num(difference_ci[0]), "difference_ci_high": _num(difference_ci[1]),
        "note": note,
    }


def _num(value) -> float:
    try:
        out = float(value)
    except (TypeError, ValueError):
        return float("nan")
    return out if math.isfinite(out) else float("nan")


def compare_groups(groups: Mapping[str, Sequence[float]], *, measure: str = "value",
                   unit: str = "cell", n_boot: int = N_BOOT, ci: float = CI, seed: int = 0,
                   max_pairwise: int = MAX_PAIRWISE_GROUPS,
                   members: Mapping[str, Sequence[str]] | None = None) -> GroupComparison:
    """Compare one measure across groups, each a list of numbers (one per ``unit``).

    NaN and infinite values are left out.  Groups are kept in the order given; a
    group with no values has a summary row (n = 0) and takes part in no test.
    ``members`` (group -> names, such as ``"c5035 (Inferior)"``) is copied into the
    summary so a table says which cells it was computed from; a list as long as the
    group's values is read as naming them one by one, and loses the names whose value
    is left out.  Differences and effect sizes are group A minus group B, A being the
    earlier group.
    """
    if n_boot < 100:
        raise ValueError("n_boot must be at least 100")
    if not 50.0 <= ci < 100.0:
        raise ValueError("ci must be from 50 to under 100 percent")
    names = [str(name) for name in groups]
    if len(set(names)) != len(names):
        raise ValueError("group names must differ")
    raw = {name: np.asarray(groups[key], dtype=float).ravel()
           for name, key in zip(names, groups, strict=True)}
    values = {name: _clean(raw[name]) for name in names}
    listed: dict[str, list[str]] = {}
    for name, key in zip(names, groups, strict=True):
        given = [str(m) for m in (members or {}).get(key, ())]
        if len(given) == raw[name].size:
            given = [m for m, v in zip(given, raw[name], strict=True) if math.isfinite(v)]
        listed[name] = given
    present = [name for name in names if values[name].size]
    pairs = list(combinations(present, 2)) if len(present) <= max_pairwise else []

    boots = {name: _GroupBoot(values[name], n_boot) for name in present}
    deltas = {pair: np.full(n_boot, np.nan) for pair in pairs}
    rng = np.random.default_rng(seed)
    for start in range(0, n_boot, _CHUNK):
        size = min(_CHUNK, n_boot - start)
        for name in present:
            boots[name].draw(rng, start, size)
        for a, b in pairs:
            deltas[(a, b)][start:start + size] = _boot_delta(boots[a], boots[b])

    summary = []
    for name in names:
        v = values[name]
        n = int(v.size)
        row = {"measure": measure, "group": name, "n": n, "members": ", ".join(listed[name])}
        if n:
            q1, median, q3 = np.percentile(v, [25, 50, 75])
            mean = float(v.mean())
            sd = float(v.std(ddof=1)) if n > 1 else float("nan")
            boot = boots[name]
            mean_ci = _interval(boot.means, ci) if n >= MIN_N else _NO_CI
            median_ci = _interval(boot.medians, ci) if n >= MIN_N else _NO_CI
            row.update(mean=mean, sd=sd, sem=sd / math.sqrt(n) if n > 1 else float("nan"),
                       cv_pct=100.0 * sd / abs(mean) if n > 1 and mean != 0 else float("nan"),
                       median=float(median), q1=float(q1), q3=float(q3), iqr=float(q3 - q1),
                       min=float(v[0]), max=float(v[-1]), mean_ci_low=mean_ci[0],
                       mean_ci_high=mean_ci[1], median_ci_low=median_ci[0],
                       median_ci_high=median_ci[1])
        summary.append(row)

    tests: list[dict] = []
    if len(present) >= 3:
        total = sum(values[name].size for name in present)
        result = _quiet(sps.kruskal, *(values[name] for name in present))
        h = result.statistic if result is not None else float("nan")
        epsilon = h / (total - 1) if total > 1 and np.isfinite(h) else float("nan")
        note = "" if pairs else (f"{len(present)} groups: only this test is run, not each pair "
                                 f"(at most {max_pairwise} groups for pairs)")
        if result is None or not np.isfinite(h):
            note = "every value is the same"
        tests.append(_row(measure, f"all {len(present)} groups", "", "", total, 0,
                          "Kruskal–Wallis", h, len(present) - 1,
                          result.pvalue if result is not None else float("nan"),
                          epsilon, (float("nan"),) * 2, note=note))
    for a, b in pairs:
        va, vb = values[a], values[b]
        comparison = f"{a} vs {b}"
        n_a, n_b = int(va.size), int(vb.size)
        ba, bb = boots[a], boots[b]
        # No interval from a group too small to resample meaningfully.
        enough = n_a >= MIN_N and n_b >= MIN_N
        median_diff = float(np.median(va) - np.median(vb))
        median_diff_ci = _interval(ba.medians - bb.medians, ci) if enough else _NO_CI
        mw = _quiet(sps.mannwhitneyu, va, vb, alternative="two-sided")
        tests.append(_row(measure, comparison, a, b, n_a, n_b, "Mann–Whitney U",
                          mw.statistic if mw is not None else float("nan"),
                          float("nan"), mw.pvalue if mw is not None else float("nan"),
                          cliffs_delta(va, vb),
                          _interval(deltas[(a, b)], ci) if enough else _NO_CI,
                          "median", median_diff, median_diff_ci))
        welch = _quiet(sps.ttest_ind, va, vb, equal_var=False) if n_a > 1 and n_b > 1 else None
        mean_diff = float(va.mean() - vb.mean())
        mean_diff_ci = _interval(ba.means - bb.means, ci) if enough else _NO_CI
        welch_note = "" if n_a > 1 and n_b > 1 else "needs 2 values in each group"
        tests.append(_row(measure, comparison, a, b, n_a, n_b, "Welch's t",
                          welch.statistic if welch is not None else float("nan"),
                          getattr(welch, "df", float("nan")) if welch is not None else float("nan"),
                          welch.pvalue if welch is not None else float("nan"),
                          hedges_g(va, vb),
                          _interval(_boot_g(ba, bb), ci) if enough else _NO_CI,
                          "mean", mean_diff, mean_diff_ci, note=welch_note))
        ks = _quiet(sps.ks_2samp, va, vb)
        tests.append(_row(measure, comparison, a, b, n_a, n_b, "Kolmogorov–Smirnov",
                          ks.statistic if ks is not None else float("nan"), float("nan"),
                          ks.pvalue if ks is not None else float("nan"),
                          ks.statistic if ks is not None else float("nan"), (float("nan"),) * 2))

    summary_frame = pd.DataFrame(summary, columns=SUMMARY_COLUMNS)
    tests_frame = _with_holm(pd.DataFrame(tests, columns=TEST_COLUMNS))
    out = GroupComparison(summary_frame, tests_frame, [], unit, n_boot, ci, seed)
    out.warnings = _warnings(summary_frame, unit, len(present), max_pairwise)
    return out


def _with_holm(tests: pd.DataFrame) -> pd.DataFrame:
    """Holm across the table, each test its own family."""
    if tests.empty:
        return tests
    tests = tests.copy()
    for name in tests["test"].unique():
        rows = tests["test"] == name
        tests.loc[rows, "p_holm"] = holm(tests.loc[rows, "p"].to_numpy(dtype=float))
    return tests


def _warnings(summary: pd.DataFrame, unit: str, n_present: int, max_pairwise: int) -> list[str]:
    out: list[str] = []
    if summary.empty:
        return out
    for group, rows in summary.groupby("group", sort=False):
        least = int(rows["n"].min())
        if least == 0:
            out.append(f"{group}: no values for {', '.join(rows.loc[rows['n'] == 0, 'measure'])}; "
                       "left out of those tests.")
        elif least == 1:
            out.append(f"{group}: 1 {unit} — no SD, interval or t-test, and no rank test "
                       "can be significant.")
        elif least < MIN_N:
            out.append(f"{group}: {least} {_plural(unit, least)} (fewer than {MIN_N}) — no "
                       "intervals, and the tests have little power.")
    if n_present > max_pairwise:
        out.append(f"{n_present} groups: only Kruskal–Wallis is run, not each pair "
                   f"(at most {max_pairwise} groups).")
    return out


# -- many measures -----------------------------------------------------------------
def compare_measures(measures: Mapping[str, Mapping[str, Sequence[float]]], *, unit: str = "cell",
                     n_boot: int = N_BOOT, ci: float = CI, seed: int = 0,
                     max_pairwise: int = MAX_PAIRWISE_GROUPS,
                     members: Mapping[str, Sequence[str]] | None = None,
                     members_by_measure: Mapping[str, Mapping[str, Sequence[str]]] | None = None,
                     ) -> GroupComparison:
    """:func:`compare_groups` for each measure (name -> its groups), Holm across the table.

    Each test is its own family: the Mann–Whitney p values of every measure and pair
    are adjusted together, and separately from the Welch's t ones.  ``members`` name
    each group's members for every measure; ``members_by_measure`` (measure -> group
    -> names) for each measure apart, which a measure some cells lack needs.
    """
    parts = [compare_groups(groups, measure=str(name), unit=unit, n_boot=n_boot, ci=ci,
                            seed=seed, max_pairwise=max_pairwise,
                            members=(members_by_measure or {}).get(name, members))
             for name, groups in measures.items()]
    if not parts:
        return GroupComparison(pd.DataFrame(columns=SUMMARY_COLUMNS),
                               pd.DataFrame(columns=TEST_COLUMNS), [], unit, n_boot, ci, seed)
    summary = pd.concat([p.summary for p in parts], ignore_index=True)
    tests = [p.tests for p in parts if not p.tests.empty]
    table = (_with_holm(pd.concat(tests, ignore_index=True)) if tests
             else pd.DataFrame(columns=TEST_COLUMNS))
    n_present = max((int((p.summary["n"] > 0).sum()) for p in parts), default=0)
    notes = _warnings(summary, unit, n_present, max_pairwise)
    # A note a measure's own test made (the synapse-distance overlap) is kept too.
    notes += [w for p in parts for w in p.warnings if w not in notes]
    return GroupComparison(summary, table, notes, unit, n_boot, ci, seed)


def compare_table(frame: pd.DataFrame, group: str, measures: Sequence[str], *,
                  name: str | None = None, unit: str = "cell", **options) -> GroupComparison:
    """Compare the ``measures`` columns of a per-cell table across its ``group`` column.

    Rows with an empty group are left out.  ``name`` (a column such as ``cell``) names
    each group's members in the summary.  The options are :func:`compare_measures`'s.
    """
    if group not in frame:
        raise KeyError(f"no column {group!r}")
    rows = frame[frame[group].notna() & (frame[group].astype(str).str.strip() != "")]
    order = list(dict.fromkeys(rows[group].astype(str)))
    keyed = rows.assign(_group=rows[group].astype(str))
    members = ({g: [str(v) for v in keyed.loc[keyed["_group"] == g, name]] for g in order}
               if name else None)
    data = {m: {g: keyed.loc[keyed["_group"] == g, m].to_numpy(dtype=float) for g in order}
            for m in measures}
    return compare_measures(data, unit=unit, members=members, **options)


# -- counts ------------------------------------------------------------------------
def contingency_test(counts, *, rows: Sequence[str] | None = None,
                     columns: Sequence[str] | None = None, n_tables: int = N_TABLES,
                     seed: int = 0) -> dict:
    """Whether the rows of a count table differ in how their counts split across the columns.

    Rows and columns with no counts are left out.  A 2 × 2 table gets Fisher's exact
    test (and its odds ratio).  A larger one gets χ² without a continuity correction:
    its p from the χ² distribution when every expected count is at least 5, otherwise
    from ``n_tables`` random tables with the same margins (Patefield's algorithm, from
    ``seed``), the share at least as far from independence, as R's
    ``chisq.test(simulate.p.value = TRUE)`` gives it.  Cramér's V is the effect size in
    every case.  The counts are synapses or contacts, which are not independent within
    a cell: the result says that these rows differ, not that their types do.
    """
    table = np.asarray(counts, dtype=float)
    if table.ndim != 2:
        raise ValueError("counts must be a two-dimensional table")
    if np.any(table < 0) or np.any(table != np.round(table)):
        raise ValueError("counts must be whole numbers, not negative")
    row_names = list(rows) if rows is not None else [str(k) for k in range(table.shape[0])]
    column_names = list(columns) if columns is not None else [str(k) for k in range(table.shape[1])]
    keep_rows = table.sum(axis=1) > 0
    keep_columns = table.sum(axis=0) > 0
    table = table[keep_rows][:, keep_columns].astype(np.int64)
    row_names = [n for n, k in zip(row_names, keep_rows, strict=True) if k]
    column_names = [n for n, k in zip(column_names, keep_columns, strict=True) if k]
    out: dict = {"rows": row_names, "columns": column_names, "n": int(table.sum()),
                 "test": "", "statistic_name": "", "statistic": float("nan"), "df": float("nan"),
                 "p": float("nan"), "effect_name": "Cramér's V", "effect_size": float("nan"),
                 "odds_ratio": float("nan"), "min_expected": float("nan"), "n_low_expected": 0,
                 "n_tables": 0, "note": ""}
    r, c = table.shape
    if r < 2 or c < 2:
        out["note"] = "needs at least two rows and two columns with counts"
        return out
    total = table.sum()
    row_sums, column_sums = table.sum(axis=1), table.sum(axis=0)
    expected = np.outer(row_sums, column_sums) / total
    chi2 = float(((table - expected) ** 2 / expected).sum())
    out.update(min_expected=float(expected.min()), n_low_expected=int((expected < 5).sum()),
               effect_size=math.sqrt(chi2 / (total * (min(r, c) - 1))),
               statistic_name="χ²", statistic=chi2, df=float((r - 1) * (c - 1)))
    if (r, c) == (2, 2):
        result = sps.fisher_exact(table)
        out.update(test="Fisher's exact", statistic_name="odds ratio",
                   statistic=_num(result.statistic), odds_ratio=_num(result.statistic),
                   p=float(result.pvalue), df=float("nan"))
    elif out["n_low_expected"]:
        random = sps.random_table(row_sums, column_sums, seed=np.random.default_rng(seed))
        drawn = random.rvs(size=n_tables)
        chi2s = ((drawn - expected) ** 2 / expected).sum(axis=(1, 2))
        # The observed table counts among the tables (Davison and Hinkley's +1).
        far = int((chi2s >= chi2 * (1.0 - 1e-12)).sum())
        out.update(test="χ² (Monte Carlo p)", p=(far + 1.0) / (n_tables + 1.0),
                   n_tables=int(n_tables),
                   note=(f"{out['n_low_expected']} of {r * c} expected counts under 5: p from "
                         f"{n_tables:,} random tables with the same margins"))
    else:
        out.update(test="χ² test of independence",
                   p=float(sps.chi2.sf(chi2, (r - 1) * (c - 1))))
    return out


# -- files -------------------------------------------------------------------------
def about_lines(unit: str = "cell", *, n_boot: int = N_BOOT, ci: float = CI, seed: int = 0) -> list[str]:
    """What the tables mean, for a file's About sheet and the card."""
    units = _plural(unit, 2)
    return [
        f"The unit is the {unit}: n counts {units}" + (
            ", so a test speaks for the cells measured, not for the synapses on them."
            if unit == "cell" else
            " of one cell, so a test speaks for this cell only; compare cells as the unit "
            "(Loaded cells) to say something of a type."),
        "Mann–Whitney U: whether one group's values tend to be larger (two-sided; exact for small "
        "groups without ties). Its effect size is Cliff's δ, P(A > B) − P(A < B), from −1 to 1.",
        "Welch's t: whether the means differ, without assuming equal variances. Its effect size is "
        "Hedges' g: Cohen's d (the difference of means over the pooled SD) corrected for small samples.",
        "Kolmogorov–Smirnov: whether the distributions differ in any way; D is the largest gap "
        "between the two cumulative distributions, and is its own effect size.",
        "Kruskal–Wallis (three or more groups): whether any group tends to differ; "
        "ε² = H / (n − 1) is its effect size.",
        "Holm's correction is applied across the table, each test separately: p_holm is the p "
        "to read when several measures or pairs are tested together.",
        f"Intervals are the percentile bootstrap's middle {ci:g} %, from {n_boot:,} resamples of "
        f"each group drawn independently (seed {seed}). With fewer than about 10 values they "
        "are too narrow; with fewer than 3 they mean little.",
        "Differences and effect sizes are group A minus group B. CV is SD over the mean.",
        "Counts in a table (synapses by partner class across cells): Fisher's exact test for "
        "2 × 2; otherwise χ², its p from 10,000 random tables with the same margins when an "
        "expected count is under 5. Cramér's V is the effect size.",
    ]


def comparison_to_csv(result: GroupComparison, table: str = "tests") -> str:
    """One of the two tables (``tests`` or ``summary``) as CSV."""
    if table not in ("tests", "summary"):
        raise ValueError("table must be tests or summary")
    frame = result.tests if table == "tests" else result.summary
    return frame.to_csv(index=False, float_format="%.6g")


def comparison_to_xlsx(result: GroupComparison, *, about: Mapping[str, object] | None = None) -> bytes:
    """Groups, Tests and About sheets."""
    buffer = io.BytesIO()
    lines: list[dict[str, object]] = [{"Item": "Warning", "Value": w} for w in result.warnings]
    lines += [{"Item": k, "Value": v} for k, v in (about or {}).items()]
    lines += [{"Item": "Note", "Value": line}
              for line in about_lines(result.unit, n_boot=result.n_boot, ci=result.ci,
                                      seed=result.seed)]
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        result.summary.to_excel(writer, sheet_name="Groups", index=False)
        result.tests.to_excel(writer, sheet_name="Tests", index=False)
        pd.DataFrame(lines, columns=["Item", "Value"]).to_excel(writer, sheet_name="About",
                                                                index=False)
    return buffer.getvalue()
