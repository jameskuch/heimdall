"""Draw the render defaults sweep's panel of cells by query (2026-12-12).

The plan (``docs/context/render-sweep-plan-2026-12-12.md``) asks for about 24
cells to sweep and 48 held out for validation, across every volume the app
offers and the cell types that differ geometrically, picked by query so the
panel can be drawn again.  This asks each volume's OData for every cell
(``TypeID`` 1, and 3 for blood vessels) and, in one aggregate request, how many
discs (``TypeCode`` 1) and traced outlines (``TypeCode`` 6, and the straight-edged
polygons of ``TypeCode`` 4, which the outline techniques draw since 2.65.0) each
has and which sections they span.  Then, by rule:

* **Composition** groups a cell by what the renders read: ``discs`` (fewer
  than ``MIN_TRACED`` traced outlines), ``mixed`` (more, but fewer than discs:
  a soma traced over a tree of discs), ``traced`` (outlines at least as many as
  discs) and ``vessel`` (``TypeID`` 3).
* **Eligible**: ``--floor`` to ``--cap`` annotations (discs and outlines),
  so a fragment and a cell whose every build is minutes are both left out.
* **Picks**: in each volume's each group, the smallest, the median and the
  largest eligible cell (fewer where the group has fewer).
* **Named** cells the plan names are always in the sweep, whatever the cap:
  Inferior c1178 (mixed, across the section hole 916-935, the triangle budget),
  c4555 and c8232 (ganglion cells of the 2026-12-12 Poisson measurements), c943
  (the fixture cell); RPC1 c2628 and c262 (traced; Becca's), c192 (an AII);
  RC1 c410 (Becca's); RC2 c1 (a blood vessel).
* **Sweep**: the named cells, then the medians, group by group (discs, mixed,
  traced, vessel) and within a group volume by volume in the order the app
  lists them, until ``--sweep`` cells: every volume's disc cell comes before a
  second cell of any volume.  **Validation**: every other pick, medians first,
  until ``--validate``.

The answers are kept beside the panel (``--snapshot``, a gzipped CSV of every
cell's counts), and ``--from-snapshot`` draws the same panel from them without
asking Viking.  Run from the repository root:

    PYTHONPATH=src .venv/bin/python tools/sweep_panel.py \\
        --snapshot docs/context/render-sweep-2026-12-12/cells.csv.gz \\
        --out docs/context/render-sweep-2026-12-12/panel.json
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import sys
from collections import defaultdict
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path

#: The cells the plan names, by volume: always swept.
NAMED: dict[str, tuple[int, ...]] = {
    "NeitzInferiorMonkey": (1178, 4555, 8232, 943),
    "RPC1": (2628, 262, 192),
    "RC1": (410,),
    "RC2": (1,),
}

GROUPS = ("discs", "mixed", "traced", "vessel")

#: A cell with fewer traced outlines than this is a disc cell: an outline or
#: two among hundreds of discs (Inferior c21414: 816 and 1) renders as discs.
MIN_TRACED = 10


@dataclass(frozen=True)
class CellCounts:
    volume: str
    cell: int
    label: str
    type_id: int
    discs: int
    curves: int
    z_min: int
    z_max: int

    @property
    def annotations(self) -> int:
        return self.discs + self.curves

    @property
    def group(self) -> str:
        if self.type_id == 3:
            return "vessel"
        if self.curves < MIN_TRACED:
            return "discs"
        return "traced" if self.curves >= self.discs else "mixed"


def query_volume(svc, volume) -> list[CellCounts]:
    """Every cell of ``volume`` with its counts (two requests, paged)."""
    client = svc.client(volume.name)
    base = client.base_url
    cells = client.get_collection(
        f"{base}Structures?$filter=TypeID eq 1 or TypeID eq 3&$select=ID,Label,TypeID",
        use_cache=False)
    counts = client.get_collection(
        f"{base}Locations?$apply=groupby((ParentID,TypeCode),"
        "aggregate($count as N,Z with min as Zmin,Z with max as Zmax))", use_cache=False)
    per: dict[int, dict[str, int]] = defaultdict(lambda: {"d": 0, "c": 0, "lo": 1 << 30, "hi": -1})
    for row in counts:
        if row.get("ParentID") is None:
            continue
        code = int(row.get("TypeCode") or 0)
        if code not in (1, 4, 6):
            continue
        entry = per[int(row["ParentID"])]
        entry["d" if code == 1 else "c"] += int(row["N"])
        entry["lo"] = min(entry["lo"], int(row["Zmin"]))
        entry["hi"] = max(entry["hi"], int(row["Zmax"]))
    out = []
    for row in cells:
        sid = int(row["ID"])
        entry = per.get(sid)
        if entry is None or entry["d"] + entry["c"] == 0:
            continue
        out.append(CellCounts(volume.name, sid, str(row.get("Label") or "").strip(),
                              int(row.get("TypeID") or 1), entry["d"], entry["c"],
                              entry["lo"], entry["hi"]))
    return sorted(out, key=lambda c: c.cell)


def write_snapshot(path: Path, cells: list[CellCounts], meta: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with gzip.open(path, "wt", encoding="utf-8", newline="") as fh:
        fh.write("# " + json.dumps(meta) + "\n")
        writer = csv.writer(fh)
        writer.writerow(["volume", "cell", "label", "type_id", "discs", "curves", "z_min", "z_max"])
        for c in cells:
            writer.writerow([c.volume, c.cell, c.label, c.type_id, c.discs, c.curves,
                             c.z_min, c.z_max])


def read_snapshot(path: Path) -> tuple[list[CellCounts], dict]:
    with gzip.open(path, "rt", encoding="utf-8", newline="") as fh:
        first = fh.readline()
        meta = json.loads(first[2:]) if first.startswith("# ") else {}
        rows = list(csv.DictReader(fh))
    return [CellCounts(r["volume"], int(r["cell"]), r["label"], int(r["type_id"]),
                       int(r["discs"]), int(r["curves"]), int(r["z_min"]), int(r["z_max"]))
            for r in rows], meta


def pick(cells: list[CellCounts], volumes: list[str], *, floor: int, cap: int,
         sweep: int, validate: int) -> dict:
    """The panel, by the rules in the module's docstring."""
    by_key = {(c.volume, c.cell): c for c in cells}
    groups: dict[tuple[str, str], list[CellCounts]] = defaultdict(list)
    for c in cells:
        if floor <= c.annotations <= cap:
            groups[(c.volume, c.group)].append(c)
    picks: dict[tuple[str, str], dict[str, CellCounts]] = {}
    for key, members in groups.items():
        members.sort(key=lambda c: (c.annotations, c.cell))
        chosen = {"smallest": members[0], "median": members[(len(members) - 1) // 2],
                  "largest": members[-1]}
        # One cell in two roles is one pick.
        seen: set[int] = set()
        picks[key] = {}
        for role in ("median", "smallest", "largest"):
            if chosen[role].cell not in seen:
                picks[key][role] = chosen[role]
                seen.add(chosen[role].cell)

    def entry(c: CellCounts, role: str) -> dict:
        return {**asdict(c), "group": c.group, "annotations": c.annotations, "role": role}

    swept: list[dict] = []
    taken: set[tuple[str, int]] = set()
    for volume in volumes:
        for cell in NAMED.get(volume, ()):
            c = by_key.get((volume, cell))
            if c is None:
                print(f"named cell {volume} c{cell} not found", file=sys.stderr)
                continue
            swept.append(entry(c, "named"))
            taken.add((volume, cell))
    for group in GROUPS:
        for volume in volumes:
            c = picks.get((volume, group), {}).get("median")
            if c is None or (c.volume, c.cell) in taken or len(swept) >= sweep:
                continue
            swept.append(entry(c, "median"))
            taken.add((c.volume, c.cell))
    held: list[dict] = []
    for role in ("median", "largest", "smallest"):
        for volume in volumes:
            for group in GROUPS:
                c = picks.get((volume, group), {}).get(role)
                if c is None or (c.volume, c.cell) in taken or len(held) >= validate:
                    continue
                held.append(entry(c, role))
                taken.add((c.volume, c.cell))
    return {
        "rules": {"floor": floor, "cap": cap, "sweep": sweep, "validate": validate,
                  "min_traced": MIN_TRACED,
                  "named": {v: list(ids) for v, ids in NAMED.items()}},
        "groups": {f"{v}:{g}": len(m) for (v, g), m in sorted(groups.items())},
        "sweep": swept,
        "validation": held,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--out", required=True, help="the panel, JSON")
    parser.add_argument("--snapshot", help="write every cell's counts here (gzipped CSV)")
    parser.add_argument("--from-snapshot", help="draw the panel from a snapshot, no Viking")
    parser.add_argument("--floor", type=int, default=200)
    parser.add_argument("--cap", type=int, default=6000)
    parser.add_argument("--sweep", type=int, default=24)
    parser.add_argument("--validate", type=int, default=48)
    args = parser.parse_args(argv)

    from sbfsem.core.volumes import Volumes

    volumes = [v for v in Volumes if v.info.is_odata and v.info.url_name]
    names = [v.name for v in volumes]
    if args.from_snapshot:
        cells, meta = read_snapshot(Path(args.from_snapshot))
    else:
        from sbfsem.service.facade import SbfsemService

        svc = SbfsemService(offline=False)
        cells = []
        try:
            for v in volumes:
                found = query_volume(svc, v)
                print(f"{v.name}: {len(found)} cells", file=sys.stderr)
                cells.extend(found)
        finally:
            svc.close()
        meta = {"queried_at": datetime.now(UTC).isoformat(timespec="seconds"),
                "volumes": names}
        if args.snapshot:
            write_snapshot(Path(args.snapshot), cells, meta)
    panel = pick(cells, names, floor=args.floor, cap=args.cap, sweep=args.sweep,
                 validate=args.validate)
    panel = {**meta, **panel}
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(panel, indent=1) + "\n", encoding="utf-8")
    print(f"sweep {len(panel['sweep'])}, validation {len(panel['validation'])} -> {args.out}",
          file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
