"""Comparing groups (2.104.0, the analysis plan's A4): tests, effect sizes, intervals, Holm."""

from __future__ import annotations

import io

import numpy as np
import pandas as pd
import pytest
from scipy import stats as sps

from sbfsem.analysis import compare_stats as cs
from sbfsem.analysis.stats import describe


def test_holm_by_hand():
    # Sorted 0.005, 0.01, 0.03, 0.04 times 4, 3, 2, 1, then made non-decreasing.
    out = cs.holm([0.01, 0.04, 0.03, 0.005, np.nan])
    assert np.allclose(out[:4], [0.03, 0.06, 0.06, 0.02])
    assert np.isnan(out[4])
    assert np.all(cs.holm([0.5, 0.9]) <= 1.0)
    assert cs.holm([]).size == 0


def test_cohens_d_and_hedges_g_known_values():
    a, b = [1, 2, 3, 4, 5], [3, 4, 5, 6, 7]
    # Difference of means −2; pooled variance 2.5.
    assert cs.cohens_d(a, b) == pytest.approx(-2 / np.sqrt(2.5))
    assert cs.hedges_g(a, b) == pytest.approx(-2 / np.sqrt(2.5) * (1 - 3 / 31))
    assert np.isnan(cs.cohens_d([1], [2, 3]))
    assert np.isnan(cs.cohens_d([2, 2], [2, 2]))


def test_cliffs_delta_is_the_share_of_pairs():
    rng = np.random.default_rng(4)
    a, b = rng.integers(0, 6, 30).astype(float), rng.integers(0, 6, 25).astype(float)
    brute = np.mean(np.sign(a[:, None] - b[None, :]))
    assert cs.cliffs_delta(a, b) == pytest.approx(brute)
    assert cs.cliffs_delta([5, 6, 7], [1, 2]) == 1.0
    assert cs.cliffs_delta([1, 2], [5, 6, 7]) == -1.0
    # Mann–Whitney's U for the first group gives the same δ.
    u = sps.mannwhitneyu(a, b).statistic
    assert cs.cliffs_delta(a, b) == pytest.approx(2 * u / (a.size * b.size) - 1)


def test_two_groups_give_the_scipy_tests_with_effects_and_differences():
    a = [58.3, 55.4, 58.7, 58.2, 54.1, 57.0]
    b = [61.0, 63.5, 60.2, 66.1, 62.4]
    result = cs.compare_groups({"A": a, "B": b}, measure="field_um", n_boot=2000)
    tests = result.tests.set_index("test")
    assert list(tests.index) == ["Mann–Whitney U", "Welch's t", "Kolmogorov–Smirnov"]
    mw = sps.mannwhitneyu(a, b, alternative="two-sided")
    welch = sps.ttest_ind(a, b, equal_var=False)
    ks = sps.ks_2samp(a, b)
    assert tests.loc["Mann–Whitney U", "p"] == pytest.approx(mw.pvalue)
    assert tests.loc["Mann–Whitney U", "statistic"] == pytest.approx(mw.statistic)
    assert tests.loc["Welch's t", "p"] == pytest.approx(welch.pvalue)
    assert tests.loc["Welch's t", "df"] == pytest.approx(welch.df)
    assert tests.loc["Kolmogorov–Smirnov", "statistic"] == pytest.approx(ks.statistic)
    # Effects and differences are A minus B.
    assert tests.loc["Mann–Whitney U", "effect_size"] == -1.0
    assert tests.loc["Welch's t", "effect_size"] == pytest.approx(cs.hedges_g(a, b))
    assert tests.loc["Welch's t", "difference"] == pytest.approx(np.mean(a) - np.mean(b))
    assert tests.loc["Mann–Whitney U", "difference"] == pytest.approx(np.median(a) - np.median(b))
    low, high = tests.loc["Welch's t", ["difference_ci_low", "difference_ci_high"]]
    assert low < np.mean(a) - np.mean(b) < high < 0
    # One comparison per test, so Holm leaves each p alone.
    assert np.allclose(tests["p_holm"], tests["p"])
    summary = result.summary.set_index("group")
    assert summary.loc["A", "n"] == 6
    assert summary.loc["A", "cv_pct"] == pytest.approx(100 * np.std(a, ddof=1) / np.mean(a))
    assert summary.loc["B", "mean_ci_low"] < np.mean(b) < summary.loc["B", "mean_ci_high"]
    assert result.warnings == []


def test_the_bootstrap_matches_a_plain_resampling_loop():
    rng = np.random.default_rng(1)
    x, y = rng.normal(0, 1, 40), rng.normal(0.5, 1.3, 55)
    tests = cs.compare_groups({"x": x, "y": y}, n_boot=4000, seed=3).tests.set_index("test")
    loop = np.random.default_rng(5)
    deltas, gs = [], []
    for _ in range(4000):
        xa, yb = loop.choice(x, x.size), loop.choice(y, y.size)
        deltas.append(np.mean(np.sign(xa[:, None] - yb[None, :])))
        gs.append(cs.hedges_g(xa, yb))
    for test, samples in (("Mann–Whitney U", deltas), ("Welch's t", gs)):
        expected = np.percentile(samples, [2.5, 97.5])
        got = tests.loc[test, ["effect_ci_low", "effect_ci_high"]].to_numpy(dtype=float)
        assert np.allclose(got, expected, atol=0.05), (test, got, expected)


def test_the_same_seed_gives_the_same_intervals():
    groups = {"a": [1.0, 2.5, 3.1, 4.4], "b": [2.2, 5.1, 6.3, 7.0, 7.7]}
    one = cs.compare_groups(groups, seed=7, n_boot=500)
    two = cs.compare_groups(groups, seed=7, n_boot=500)
    pd.testing.assert_frame_equal(one.summary, two.summary)
    pd.testing.assert_frame_equal(one.tests, two.tests)


def test_three_groups_add_kruskal_wallis_and_holm_across_pairs():
    groups = {"a": [1, 2, 3, 4, 5], "b": [4, 5, 6, 7, 8], "c": [9, 10, 11, 12, 13]}
    tests = cs.compare_groups(groups, n_boot=500).tests
    kw = tests[tests["test"] == "Kruskal–Wallis"].iloc[0]
    h = sps.kruskal(*groups.values())
    assert kw["p"] == pytest.approx(h.pvalue)
    assert kw["df"] == 2
    assert kw["effect_size"] == pytest.approx(h.statistic / (15 - 1))
    mw = tests[tests["test"] == "Mann–Whitney U"]
    assert list(mw["comparison"]) == ["a vs b", "a vs c", "b vs c"]
    assert np.allclose(mw["p_holm"], cs.holm(mw["p"]))


def test_too_many_groups_run_only_kruskal_wallis():
    groups = {f"g{k}": [k, k + 1, k + 2] for k in range(5)}
    result = cs.compare_groups(groups, n_boot=200, max_pairwise=4)
    assert list(result.tests["test"]) == ["Kruskal–Wallis"]
    assert "not each pair" in result.tests["note"].iloc[0]
    assert any("only Kruskal–Wallis" in w for w in result.warnings)


def test_small_groups_get_warnings_and_no_intervals():
    result = cs.compare_groups({"five": [1, 2, 3, 4, 5], "two": [7.0, 9.0], "one": [4.0],
                                "none": [np.nan]}, n_boot=500)
    summary = result.summary.set_index("group")
    assert summary.loc["two", "n"] == 2 and np.isnan(summary.loc["two", "mean_ci_low"])
    assert summary.loc["none", "n"] == 0
    assert not np.isnan(summary.loc["five", "mean_ci_low"])
    words = " ".join(result.warnings)
    assert "two: 2 cells (fewer than 3)" in words
    assert "one: 1 cell" in words
    assert "none: no values" in words
    pair = result.tests[(result.tests["comparison"] == "five vs two")
                        & (result.tests["test"] == "Welch's t")].iloc[0]
    assert np.isnan(pair["effect_ci_low"]) and np.isfinite(pair["effect_size"])
    one = result.tests[(result.tests["group_b"] == "one") & (result.tests["test"] == "Welch's t")]
    assert one["note"].str.contains("needs 2 values").all()
    # The empty group takes part in no test.
    assert not (result.tests[["group_a", "group_b"]] == "none").any().any()


def test_identical_values_give_nan_not_an_error():
    result = cs.compare_groups({"a": [2.0, 2.0, 2.0], "b": [2.0, 2.0, 2.0], "c": [2.0, 2.0, 2.0]},
                               n_boot=200)
    kw = result.tests[result.tests["test"] == "Kruskal–Wallis"].iloc[0]
    assert np.isnan(kw["p"]) and kw["note"] == "every value is the same"


def test_measures_share_holm_by_test_and_the_table_reads_a_csv():
    frame = pd.DataFrame({
        "cell": ["c1", "c2", "c3", "c4", "c5", "c6", "c7"],
        "group": ["ON", "ON", "ON", "OFF", "OFF", "OFF", ""],
        "length_um": [100, 110, 120, 200, 210, 190, 999],
        "tips": [10, 12, 11, 30, 28, 33, 0],
    })
    result = cs.compare_table(frame, "group", ["length_um", "tips"], name="cell", n_boot=300)
    assert set(result.summary["group"]) == {"ON", "OFF"}
    assert result.summary.set_index(["measure", "group"]).loc[("length_um", "ON"), "members"] == "c1, c2, c3"
    mw = result.tests[result.tests["test"] == "Mann–Whitney U"]
    assert len(mw) == 2
    assert np.allclose(mw["p_holm"], cs.holm(mw["p"]))
    text = cs.comparison_to_csv(result)
    back = pd.read_csv(io.StringIO(text))
    assert list(back.columns) == cs.TEST_COLUMNS and len(back) == 6
    sheets = pd.read_excel(io.BytesIO(cs.comparison_to_xlsx(result, about={"Cells": 6})),
                           sheet_name=None)
    assert list(sheets) == ["Groups", "Tests", "About"]
    assert "Holm" in " ".join(sheets["About"]["Value"].astype(str))


def test_contingency_two_by_two_is_fisher():
    out = cs.contingency_test([[12, 3], [2, 9]], rows=["c1", "c2"], columns=["AC", "BC"])
    fisher = sps.fisher_exact([[12, 3], [2, 9]])
    assert out["test"] == "Fisher's exact"
    assert out["p"] == pytest.approx(fisher.pvalue)
    assert out["odds_ratio"] == pytest.approx(18.0)
    chi2 = sps.chi2_contingency([[12, 3], [2, 9]], correction=False).statistic
    assert out["effect_size"] == pytest.approx(np.sqrt(chi2 / 26))


def test_contingency_large_counts_are_chi_square():
    table = [[120, 50, 60], [100, 90, 70]]
    out = cs.contingency_test(table)
    expected = sps.chi2_contingency(table, correction=False)
    assert out["test"] == "χ² test of independence"
    assert out["p"] == pytest.approx(expected.pvalue)
    assert out["df"] == 2
    assert out["effect_size"] == pytest.approx(np.sqrt(expected.statistic / 490))


def test_contingency_small_expected_counts_take_a_monte_carlo_p():
    table = [[30, 5, 2, 1], [10, 40, 3, 0], [5, 5, 60, 2], [0, 0, 0, 0]]
    out = cs.contingency_test(table, rows=["a", "b", "c", "empty"], n_tables=4000, seed=2)
    assert out["test"] == "χ² (Monte Carlo p)"
    assert out["rows"] == ["a", "b", "c"]
    assert out["p"] == pytest.approx(1 / 4001)
    assert out["n_low_expected"] > 0 and "random tables" in out["note"]
    # Independent counts: the Monte Carlo p sits near the asymptotic one.
    even = [[3, 4, 2, 5], [4, 3, 3, 4], [2, 5, 3, 3]]
    mc = cs.contingency_test(even, n_tables=8000)
    assert mc["p"] == pytest.approx(sps.chi2_contingency(even, correction=False).pvalue, abs=0.05)
    assert cs.contingency_test([[3, 4]])["note"].startswith("needs at least two rows")
    with pytest.raises(ValueError):
        cs.contingency_test([[1.5, 2], [3, 4]])


def test_describe_gains_cv_and_quartiles():
    stats = describe([1.0, 2.0, 3.0, 4.0, np.nan])
    assert stats.cv == pytest.approx(np.std([1, 2, 3, 4], ddof=1) / 2.5)
    assert (stats.q1, stats.q3, stats.iqr) == (1.75, 3.25, 1.5)
    assert np.isnan(describe([0.0, 0.0]).cv)
    assert np.isnan(describe([]).iqr)
