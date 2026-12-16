"""Density recovery profile and nearest-neighbor statistics.

Ports ``util/analysis/densityRecoveryProfile.m`` and
``+sbfsem/+analysis/NearestNeighbor.m``.

Rodieck RW (1991), "The density recovery profile: a method for the analysis of
points in the plane applicable to retinal studies", *Visual Neuroscience* 6:95-111.

No edge correction is applied, exactly as in the MATLAB original: the profile is
biased downward near the border of the sampled region, and the effective radius
derived from it is correspondingly inflated.  ``effective_radius`` is an addition
here — MATLAB returned only the profile — and carries that same bias.

:func:`edge_corrected_drp` (2.128.0, the analysis plan's C1) is Rodieck's profile
with his correction for the sampling window: each reference cell's annulus counts
only the area of it inside the window, so the profile does not sag toward the
border.  It also gives Rodieck's maximal radius and packing factor.  The
original stays as it was.

``NearestNeighbor`` in MATLAB referenced an undefined ``xyz`` and called a
``somaDiameter`` method that does not exist, so it could never run.  The
``knnsearch`` scaffolding is ported here on ``scipy.spatial.cKDTree``; the parts
that depended on the missing method are simply implemented.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np

__all__ = ["DRPResult", "EdgeCorrectedDRP", "density_recovery_profile", "edge_corrected_drp",
           "nearest_neighbor_distances"]


@dataclass
class DRPResult:
    """Binned pair-density as a function of separation."""

    density: np.ndarray
    counts: np.ndarray
    bin_centers: np.ndarray
    bin_width: float
    effective_radius: float
    mean_density: float

    def as_dict(self) -> dict:
        return {
            "density": self.density.tolist(),
            "counts": self.counts.tolist(),
            "bin_centers": self.bin_centers.tolist(),
            "bin_width": self.bin_width,
            "effective_radius": self.effective_radius,
            "mean_density": self.mean_density,
        }


def density_recovery_profile(
    centers, bin_width: float = 1.0, num_bins: int = 20
) -> DRPResult:
    """Auto-correlation density recovery profile of a 2-D point set.

    ``centers`` is ``(N, 2)``.  Each pairwise distance is counted once and the
    normalization halves the point count, which is Rodieck's double-counting
    convention.
    """
    from scipy.spatial.distance import pdist

    points = np.asarray(centers, dtype=float).reshape(-1, 2)
    n = len(points)
    if n < 2:
        raise ValueError("Need at least two points for a density recovery profile")
    distances = pdist(points)

    # One extra bin catches everything beyond the requested range; it is dropped.
    edges = np.arange(0.0, (num_bins + 1) * bin_width + bin_width, bin_width)
    counts, _ = np.histogram(distances, bins=edges)
    counts = counts[:num_bins]
    centers_ = edges[:num_bins] + bin_width / 2.0

    # Annulus area for each bin.
    inner = edges[:num_bins]
    outer = edges[1 : num_bins + 1]
    area = np.pi * (outer**2 - inner**2)
    norm = 0.5 * n
    density = counts / (area * norm)

    mean_density = float(density[num_bins // 2 :].mean()) if num_bins > 2 else float(density.mean())
    # Rodieck's effective radius: the radius of the "hole" of equal missing area.
    if mean_density > 0:
        deficit = np.clip(mean_density * area - counts / norm, 0.0, None)
        effective_radius = float(np.sqrt(deficit.sum() / (np.pi * mean_density)))
    else:  # pragma: no cover - degenerate input
        effective_radius = float("nan")
    return DRPResult(density, counts, centers_, float(bin_width), effective_radius, mean_density)


def nearest_neighbor_distances(points, k: int = 3) -> tuple[np.ndarray, np.ndarray]:
    """Distances and indices of the ``k`` nearest neighbors of each point.

    The first column is the point itself (distance zero), matching MATLAB's
    ``knnsearch(xyz, xyz, 'K', k)``.
    """
    from scipy.spatial import cKDTree

    pts = np.asarray(points, dtype=float)
    if pts.ndim != 2:
        raise ValueError("points must be (N, D)")
    k = min(int(k), len(pts))
    distances, indices = cKDTree(pts).query(pts, k=k)
    return np.atleast_2d(distances), np.atleast_2d(indices)


@dataclass
class EdgeCorrectedDRP:
    """Rodieck's density recovery profile with his edge correction.

    Densities are cells per µm²; ``mean_density`` is the window's, N over its
    area.  ``effective_radius`` is the radius of the hole of the same missing
    volume as the profile's dip below the mean (Rodieck 1991): the bins up to
    the first that reaches the mean.  ``maximal_radius`` is the effective
    radius a perfect hexagonal mosaic of this density would have (its spacing),
    and ``packing_factor`` is ``(effective / maximal)²``: 0 for random points,
    1 for a perfect hexagonal mosaic.
    """

    density: np.ndarray
    counts: np.ndarray
    #: The annulus area inside the window, summed over the reference cells, µm².
    areas: np.ndarray
    edges: np.ndarray
    bin_width: float
    mean_density: float
    effective_radius: float
    maximal_radius: float
    packing_factor: float

    @property
    def bin_centers(self) -> np.ndarray:
        return (self.edges[:-1] + self.edges[1:]) / 2.0


def _annulus(center, inner: float, outer: float, quad_segs: int = 32):
    from shapely.geometry import Point

    disc = Point(float(center[0]), float(center[1])).buffer(outer, quad_segs=quad_segs)
    if inner <= 0:
        return disc
    return disc.difference(Point(float(center[0]), float(center[1])).buffer(inner, quad_segs=quad_segs))


def edge_corrected_drp(points, window, *, bin_width: float, num_bins: int) -> EdgeCorrectedDRP:
    """The density recovery profile of ``points`` (``(N, 2)``, µm) sampled in
    ``window`` (a shapely polygon, µm), corrected for the window's edges.

    For each reference cell and annulus, the cells in it are counted and the
    annulus's area inside the window is measured; a bin's density is the
    counts over the areas, both summed over the reference cells (Rodieck 1991,
    *Vis Neurosci* 6:95-111).  Without the correction (the original,
    :func:`density_recovery_profile`), annuli that reach past the window count
    area where no cell could have been seen, and the profile sags.
    """
    import shapely
    from scipy.spatial.distance import cdist

    pts = np.asarray(points, dtype=float).reshape(-1, 2)
    n = len(pts)
    if n < 2:
        raise ValueError("Need at least two cells for a density recovery profile")
    if bin_width <= 0 or num_bins < 1:
        raise ValueError("The bins must be wider than 0 and at least one")
    area = float(window.area)
    if area <= 0:
        raise ValueError("The window has no area")
    edges = np.arange(num_bins + 1, dtype=float) * float(bin_width)
    distances = cdist(pts, pts)
    np.fill_diagonal(distances, np.inf)
    counts = np.zeros(num_bins, dtype=np.int64)
    areas = np.zeros(num_bins, dtype=float)
    full = np.pi * (edges[1:] ** 2 - edges[:-1] ** 2)
    # An annulus nearer the cell than the window's edge lies inside it whole.
    inside = shapely.contains_xy(window, pts[:, 0], pts[:, 1])
    to_edge = shapely.distance(window.boundary, shapely.points(pts))
    for i in range(n):
        counts += np.histogram(distances[i][np.isfinite(distances[i])], bins=edges)[0]
        for k in range(num_bins):
            if inside[i] and to_edge[i] >= edges[k + 1]:
                areas[k] += full[k]
            else:
                areas[k] += _annulus(pts[i], edges[k], edges[k + 1]).intersection(window).area
    with np.errstate(invalid="ignore", divide="ignore"):
        density = np.where(areas > 0, counts / areas, np.nan)
    mean_density = n / area
    # Rodieck's effective radius: the dip below the mean, as a volume, up to the
    # first bin that reaches the mean, made into the radius of a hole that deep.
    deficit = 0.0
    for k in range(num_bins):
        if not np.isfinite(density[k]) or density[k] >= mean_density:
            break
        deficit += (mean_density - density[k]) * full[k]
    effective = float(np.sqrt(deficit / (np.pi * mean_density)))
    maximal = float(np.sqrt(2.0 / (np.sqrt(3.0) * mean_density)))
    return EdgeCorrectedDRP(density, counts, areas, edges, float(bin_width), float(mean_density),
                            effective, maximal, float((effective / maximal) ** 2))
