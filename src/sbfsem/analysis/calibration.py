"""How likely a listed cell is to be complete, learned from the cells people marked (Advanced Find's
*Confidence*, 2.213.0).

James's request of 2026-12-21: "Build the calibrated confidence and let me mark cells".  Advanced
Find's *Likely complete* (``Likely_pct``) is a score, not a probability: Viking's quick completeness
score on a Viking volume, the cell survey's whole-cell score on a webKnossos one, neither comparable
with the other.  Once the lab has marked cells **Complete** or **Incomplete**
(:mod:`sbfsem.service.cell_marks`), this module turns the score and the few measures beside it into
the probability that a cell is complete:

* **Features**, per kind of source (:data:`FEATURES`): the score itself, the soma, and what else the
  row knows of wholeness.  Viking: linked pieces and annotations (both as ``log1p``) and Off Edge marks
  (any or none).  webKnossos: the share the volume's edge cuts off and the thick core's span.
* **Two models**, both fitted here with NumPy alone:

  - *logistic*: logistic regression on the standardized features with an L2 penalty
    (:data:`L2_PENALTY`, the intercept free), fitted by Newton's method.  The penalty keeps it from
    running to 0 or 1 on a few marks.
  - *isotonic*: the score alone, by pool-adjacent-violators: a step that only rises with the score.
    Its ends are held off 0 and 1 by one mark's worth (``1 / (n + 2)``), since a step fitted to
    a dozen marks cannot know a certainty.

* **The choice is made on held-out marks.** Stratified k-fold cross-validation (:data:`CV_FOLDS`,
  repeated :data:`CV_REPEATS` times) scores each model by its Brier score on the marks it did not
  see.  The lower one is kept, and its held-out Brier score is reported beside the *base* score,
  that of always guessing the share of complete marks.  A model no better than that base is still
  shown, and the line says so.
* **An interval** by the bootstrap: the chosen model fitted again on :data:`BOOTSTRAP` resamples of
  the marks (each class resampled within itself), the 5th and 95th percentile of each cell's
  probability: a 90 % interval for what the marks say, not for the cell.
* **Marks.** A cell marked *Complete* is a 1; *Incomplete* and *Not one cell* (a merge or a fragment) are 0s,
  and the counts of incomplete include them.
* **Too few marks: no number.** Below :data:`MIN_PER_CLASS` marks of each class a fit is not
  made and the cell is *Uncalibrated*.  Ten of each is the usual floor of about ten events per
  feature for a logistic fit (Peduzzi et al. 1996, J Clin Epidemiol 49:1373), with the penalty
  carrying the five features.  It also leaves each of five folds at least two marks of each class,
  so the held-out Brier score is measured on both.

Everything here is pure: rows in, numbers out.  The service decides which marks a volume's cells are
fitted on (the volume's own, else every volume's of its kind) and keeps nothing.
"""

from __future__ import annotations

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, field
from typing import Any

import numpy as np
import pandas as pd

__all__ = ["BOOTSTRAP", "CV_FOLDS", "CV_REPEATS", "FEATURES", "L2_PENALTY", "MIN_PER_CLASS", "METHODS",
           "Calibration", "brier", "features", "fit", "isotonic_fit", "logistic_fit", "uncalibrated_text"]

#: Marks of each class (complete, incomplete) a fit needs; fewer, and the cells are Uncalibrated.
MIN_PER_CLASS = 10
#: The L2 penalty on the standardized coefficients (as if each feature had this many extra marks
#: pulling it to 0); the intercept is not penalized.
L2_PENALTY = 1.0
#: Folds and repeats of the cross-validation that chooses the model and measures it.
CV_FOLDS = 5
CV_REPEATS = 5
#: Bootstrap refits for the interval.
BOOTSTRAP = 200
#: The interval's percentiles (a 90 % interval).
INTERVAL = (5.0, 95.0)
#: The models tried, in the order a tie keeps.
METHODS = ("isotonic", "logistic")
#: The features of each kind of source: ``(name, column, transform)``.  ``Likely_pct`` comes first:
#: isotonic regression reads it alone.
FEATURES: dict[str, tuple[tuple[str, str, str], ...]] = {
    "viking": (("score", "Likely_pct", "raw"), ("soma", "HasSoma", "flag"), ("pieces", "Pieces", "log1p"),
               ("annotations", "Annotations", "log1p"), ("off edge", "OffEdgeMarks", "flag")),
    "webknossos": (("score", "Likely_pct", "raw"), ("soma", "HasSoma", "flag"), ("cut off", "Cut_pct", "raw"),
                   ("core span", "CoreSpan_um", "raw")),
}
#: The words for each kind of source.
KIND_WORDS = {"viking": "Viking volumes", "webknossos": "webKnossos volumes"}


def _flag(values: pd.Series) -> np.ndarray:
    out = np.full(len(values), np.nan)
    for k, v in enumerate(values.tolist()):
        if v is None or (isinstance(v, float) and np.isnan(v)):
            continue
        out[k] = 1.0 if (bool(v) if not isinstance(v, (int, float)) else float(v) > 0) else 0.0
    return out


def features(frame: pd.DataFrame, kind: str) -> np.ndarray:
    """The ``(n, k)`` features of ``frame``'s rows for a ``kind`` of source (:data:`FEATURES`), NaN
    where the row does not know one (a column the frame lacks is all NaN)."""
    spec = FEATURES[kind]
    out = np.full((len(frame), len(spec)), np.nan)
    for j, (_, column, how) in enumerate(spec):
        if column not in frame:
            continue
        if how == "flag":
            out[:, j] = _flag(frame[column])
            continue
        values = pd.to_numeric(frame[column], errors="coerce").to_numpy(dtype=float)
        out[:, j] = np.log1p(np.clip(values, 0, None)) if how == "log1p" else values
    return out


def brier(p: np.ndarray, y: np.ndarray) -> float:
    """The mean squared difference between the probabilities and what was marked (1 complete)."""
    return float(np.mean((np.asarray(p, dtype=float) - np.asarray(y, dtype=float)) ** 2))


# -- the two models ------------------------------------------------------------------------


@dataclass
class _Logistic:
    center: np.ndarray
    scale: np.ndarray
    fill: np.ndarray
    coef: np.ndarray   # intercept first

    def predict(self, x: np.ndarray) -> np.ndarray:
        z = np.where(np.isnan(x), self.fill, x)
        z = (z - self.center) / self.scale
        eta = self.coef[0] + z @ self.coef[1:]
        p = 1.0 / (1.0 + np.exp(-np.clip(eta, -30, 30)))
        return np.where(np.isnan(x[:, 0]), np.nan, p)


def logistic_fit(x: np.ndarray, y: np.ndarray, *, penalty: float = L2_PENALTY, iterations: int = 50) -> _Logistic:
    """Logistic regression with an L2 penalty on the standardized features (the intercept free),
    by Newton's method.  A feature missing in a row takes the marks' median (0 when none has it);
    a feature that does not vary among the marks is dropped by a zero coefficient."""
    x = np.asarray(x, dtype=float)
    y = np.asarray(y, dtype=float)
    fill = np.array([np.nanmedian(c) if np.isfinite(c).any() else 0.0 for c in x.T])
    z = np.where(np.isnan(x), fill, x)
    center = z.mean(axis=0)
    scale = z.std(axis=0)
    constant = scale < 1e-12
    scale = np.where(constant, 1.0, scale)
    z = (z - center) / scale
    z[:, constant] = 0.0
    a = np.hstack([np.ones((len(z), 1)), z])
    reg = np.full(a.shape[1], float(penalty))
    reg[0] = 0.0
    beta = np.zeros(a.shape[1])
    prior = np.clip(y.mean(), 1e-3, 1 - 1e-3)
    beta[0] = np.log(prior / (1 - prior))
    for _ in range(iterations):
        p = 1.0 / (1.0 + np.exp(-np.clip(a @ beta, -30, 30)))
        w = p * (1 - p)
        grad = a.T @ (p - y) + reg * beta
        hess = (a * w[:, None]).T @ a + np.diag(reg) + 1e-9 * np.eye(a.shape[1])
        step = np.linalg.solve(hess, grad)
        beta -= step
        if np.max(np.abs(step)) < 1e-8:
            break
    return _Logistic(center=center, scale=scale, fill=fill, coef=beta)


@dataclass
class _Isotonic:
    x: np.ndarray   # the blocks' scores, rising
    p: np.ndarray   # each block's probability

    def predict(self, x: np.ndarray) -> np.ndarray:
        s = np.asarray(x, dtype=float)[:, 0]
        out = np.interp(s, self.x, self.p) if len(self.x) > 1 else np.full(len(s), self.p[0])
        return np.where(np.isnan(s), np.nan, out)


def isotonic_fit(x: np.ndarray, y: np.ndarray) -> _Isotonic:
    """A rising step of the score (the first feature) by pool-adjacent-violators, between the blocks'
    mean scores by straight lines, flat past the ends, and held ``1 / (n + 2)`` off 0 and 1."""
    s = np.asarray(x, dtype=float)[:, 0]
    y = np.asarray(y, dtype=float)
    ok = np.isfinite(s)
    s, y = s[ok], y[ok]
    order = np.argsort(s, kind="mergesort")
    s, y = s[order], y[order]
    # Ties in the score are one point first: a step cannot rise within one score.
    keys, start = np.unique(s, return_index=True)
    sums = np.add.reduceat(y, start) if len(y) else np.array([])
    counts = np.diff(np.append(start, len(y))).astype(float)
    blocks: list[list[float]] = []   # [score sum × weight, y sum, weight]
    for k in range(len(keys)):
        blocks.append([keys[k] * counts[k], sums[k], counts[k]])
        while len(blocks) > 1 and blocks[-2][1] / blocks[-2][2] > blocks[-1][1] / blocks[-1][2]:
            last = blocks.pop()
            for i in range(3):
                blocks[-1][i] += last[i]
    n = len(y)
    floor = 1.0 / (n + 2) if n else 0.5
    bx = np.array([b[0] / b[2] for b in blocks]) if blocks else np.array([0.0])
    bp = np.array([b[1] / b[2] for b in blocks]) if blocks else np.array([0.5])
    return _Isotonic(x=bx, p=np.clip(bp, floor, 1 - floor))


_FITS: dict[str, Callable[[np.ndarray, np.ndarray], Any]] = {"logistic": logistic_fit, "isotonic": isotonic_fit}


# -- choosing, measuring and the interval ----------------------------------------------------------


def _folds(y: np.ndarray, k: int, rng: np.random.Generator) -> np.ndarray:
    """Each mark's fold, 0 to k − 1, each class dealt round the folds in a random order."""
    fold = np.empty(len(y), dtype=int)
    for value in (0.0, 1.0):
        idx = np.flatnonzero(y == value)
        rng.shuffle(idx)
        fold[idx] = np.arange(len(idx)) % k
    return fold


def _held_out(x: np.ndarray, y: np.ndarray, rng: np.random.Generator) -> dict[str, list[np.ndarray]]:
    """Each method's out-of-fold probabilities, one array per repeat."""
    k = int(min(CV_FOLDS, np.sum(y == 1), np.sum(y == 0)))
    out: dict[str, list[np.ndarray]] = {m: [] for m in METHODS}
    for _ in range(CV_REPEATS):
        fold = _folds(y, k, rng)
        got = {m: np.full(len(y), np.nan) for m in METHODS}
        for f in range(k):
            train, test = fold != f, fold == f
            for m in METHODS:
                got[m][test] = _FITS[m](x[train], y[train]).predict(x[test])
        for m in METHODS:
            out[m].append(got[m])
    return out


def _reliability(p: np.ndarray, y: np.ndarray, bins: int = 5) -> list[dict[str, Any]]:
    """Out-of-fold probabilities in up to ``bins`` groups of about equal size, lowest first: each
    group's mean probability against the share of it marked complete."""
    ok = np.isfinite(p)
    p, y = p[ok], y[ok]
    order = np.argsort(p, kind="mergesort")
    out = []
    for part in np.array_split(order, min(bins, len(order))):
        if len(part):
            out.append({"predicted_pct": round(100.0 * float(p[part].mean()), 1),
                        "observed_pct": round(100.0 * float(y[part].mean()), 1), "n": int(len(part))})
    return out


@dataclass
class Calibration:
    """A fit for one volume, or one kind of source: what it was fitted on, how good it is on held-out
    marks, and the models that turn rows into probabilities (:meth:`predict`)."""

    kind: str
    scope: str                       # "volume" or "kind"
    on: str                          # the volume's name, or the kind's words
    n_complete: int
    n_incomplete: int
    volumes: dict[str, list[int]] = field(default_factory=dict)   # volume -> [complete, incomplete]
    method: str | None = None
    brier_cv: float | None = None
    brier_base: float | None = None
    brier_cv_other: float | None = None   # the method not chosen, for the record
    reliability: list[dict[str, Any]] = field(default_factory=list)
    _model: Any = None
    _boot: list[Any] = field(default_factory=list)

    @property
    def calibrated(self) -> bool:
        return self._model is not None

    def predict(self, frame: pd.DataFrame) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        """Each row's probability of being complete and its 90 % interval, in % (NaN when Uncalibrated,
        or for a row with no score)."""
        n = len(frame)
        if not self.calibrated or not n:
            blank = np.full(n, np.nan)
            return blank, blank.copy(), blank.copy()
        x = features(frame, self.kind)
        p = self._model.predict(x)
        if self._boot:
            draws = np.vstack([m.predict(x) for m in self._boot])
            with np.errstate(all="ignore"):
                lo, hi = np.nanpercentile(draws, INTERVAL, axis=0) if np.isfinite(draws).any() \
                    else (np.full(n, np.nan), np.full(n, np.nan))
            lo = np.where(np.isnan(p), np.nan, np.minimum(lo, p))
            hi = np.where(np.isnan(p), np.nan, np.maximum(hi, p))
        else:
            lo, hi = np.full(n, np.nan), np.full(n, np.nan)
        return 100.0 * p, 100.0 * lo, 100.0 * hi

    @property
    def counts_text(self) -> str:
        return f"{self.n_complete} complete / {self.n_incomplete} incomplete"

    @property
    def text(self) -> str:
        """The Calibrated on column's words."""
        if not self.calibrated:
            return uncalibrated_text(self.n_complete, self.n_incomplete)
        return f"{self.on}: {self.counts_text}"

    @property
    def worth_text(self) -> str:
        """What the calibration is worth, in a line: its held-out Brier score against the base."""
        if not self.calibrated:
            return self.text
        better = (self.brier_cv or 0) < (self.brier_base or 0)
        return (f"Calibrated on {self.on}, {self.counts_text} ({self.method}): held-out Brier score "
                f"{self.brier_cv:.3f} against {self.brier_base:.3f} for always guessing the share marked complete"
                f"{'' if better else ', no better than that guess: mark more cells'}. Lower is better; 0 is perfect.")

    def summary(self) -> dict[str, Any]:
        return {"kind": self.kind, "scope": self.scope, "on": self.on, "calibrated": self.calibrated,
                "n_complete": self.n_complete, "n_incomplete": self.n_incomplete, "volumes": self.volumes,
                "min_per_class": MIN_PER_CLASS, "method": self.method,
                "brier_cv": None if self.brier_cv is None else round(self.brier_cv, 4),
                "brier_base": None if self.brier_base is None else round(self.brier_base, 4),
                "brier_cv_other": None if self.brier_cv_other is None else round(self.brier_cv_other, 4),
                "reliability": self.reliability, "text": self.text, "worth": self.worth_text,
                "interval": f"{INTERVAL[1] - INTERVAL[0]:g} % bootstrap interval, {BOOTSTRAP} refits"}


def uncalibrated_text(n_complete: int, n_incomplete: int) -> str:
    return (f"Uncalibrated: {n_complete} complete / {n_incomplete} incomplete marked "
            f"({MIN_PER_CLASS} of each needed)")


def fit(marked: pd.DataFrame, kind: str, *, scope: str, on: str, seed: int = 0,
        bootstrap: int = BOOTSTRAP) -> Calibration:
    """A :class:`Calibration` from ``marked``: rows with the kind's feature columns, ``Complete``
    (True for a cell marked complete, False incomplete) and ``Volume``.  A row with no score is not
    used.  Uncalibrated (no model) below :data:`MIN_PER_CLASS` of each class."""
    if kind not in FEATURES:
        raise ValueError(f"No features for a {kind!r} source")
    x = features(marked, kind)
    y = marked["Complete"].astype(bool).to_numpy(dtype=float) if len(marked) else np.zeros(0)
    ok = np.isfinite(x[:, 0]) if len(x) else np.zeros(0, dtype=bool)
    x, y = x[ok], y[ok]
    volumes: dict[str, list[int]] = {}
    if len(marked):
        for v, c in zip(marked["Volume"].to_numpy()[ok], y, strict=True):
            volumes.setdefault(str(v), [0, 0])[0 if c else 1] += 1
    n1, n0 = int(np.sum(y == 1)), int(np.sum(y == 0))
    cal = Calibration(kind=kind, scope=scope, on=on, n_complete=n1, n_incomplete=n0, volumes=volumes)
    if n1 < MIN_PER_CLASS or n0 < MIN_PER_CLASS:
        return cal
    rng = np.random.default_rng(seed)
    held = _held_out(x, y, rng)
    scores = {m: float(np.mean([brier(p, y) for p in held[m]])) for m in METHODS}
    method = min(METHODS, key=lambda m: scores[m])
    cal.method = method
    cal.brier_cv = scores[method]
    cal.brier_cv_other = scores[next(m for m in METHODS if m != method)]
    # The base: the share marked complete, guessed for each mark from the others (leave one out).
    cal.brier_base = float(n1 * n0 / (len(y) - 1) ** 2)
    cal.reliability = _reliability(held[method][0], y)
    cal._model = _FITS[method](x, y)
    i1, i0 = np.flatnonzero(y == 1), np.flatnonzero(y == 0)
    for _ in range(bootstrap):
        pick = np.concatenate([rng.choice(i1, len(i1)), rng.choice(i0, len(i0))])
        cal._boot.append(_FITS[method](x[pick], y[pick]))
    return cal


def kind_of(ranked_by: Any) -> str | None:
    """The kind of source a row's ``RankedBy`` names, or None (a row with no score)."""
    from .volume_query import RANKED_BY_SURVEY, RANKED_BY_VIKING
    return {RANKED_BY_VIKING: "viking", RANKED_BY_SURVEY: "webknossos"}.get(str(ranked_by or ""))


def choose(own: Calibration, pooled: Calibration | None) -> Calibration:
    """The volume's own fit when it has enough marks, else its kind's when that has, else its own
    (Uncalibrated, with its own counts)."""
    if own.calibrated:
        return own
    if pooled is not None and pooled.calibrated:
        return pooled
    return own


def pooled_counts(volumes: Mapping[str, Sequence[int]]) -> tuple[int, int]:
    return sum(int(v[0]) for v in volumes.values()), sum(int(v[1]) for v in volumes.values())
