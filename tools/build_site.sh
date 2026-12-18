#!/usr/bin/env bash
# Build the documentation site (the tutorials, the user guide and the rest of docs/) into a folder.
#
#   tools/build_site.sh [OUT]          # default: site/
#
# GitHub Pages serves it for the public copy (.github/workflows/pages.yml), at
# https://jameskuch.github.io/heimdall/ (mkdocs.yml site_url). It needs mkdocs-material
# (`pip install -e ".[docs]"`, or `pip install "mkdocs-material>=9.5"`); MKDOCS names another mkdocs.
#
# It builds from a copy of docs/ with the illustrated "Fixing skeleton errors in Viking" page put in
# at viking-skeleton-fixes/ (the app also serves that page to signed-in users, from
# src/sbfsem_web/static/tutorials/), so mkdocs checks the tutorials' links to it like any other.
# docs/context/ is never copied (it is private, and left out of the public copy too).
#
# The build fails on any warning about a page under tutorials/ (a broken link, a missing picture).
# Older warnings elsewhere in docs/ are printed and let through.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/site}"
case "$OUT" in /*) ;; *) OUT="$PWD/$OUT" ;; esac
MKDOCS="${MKDOCS:-mkdocs}"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

cd "$ROOT"
cp mkdocs.yml "$WORK/"
mkdir -p "$WORK/docs"
# -L: docs/deviations.md is a link to DEVIATIONS.md at the root.
(cd docs && find . -path ./context -prune -o -print | sed 1d | while read -r p; do
  if [ -d "$p" ] && [ ! -L "$p" ]; then mkdir -p "$WORK/docs/$p"; else cp -L "$p" "$WORK/docs/$p"; fi
done)
cp -R src/sbfsem_web/static/tutorials/viking-skeleton-fixes "$WORK/docs/viking-skeleton-fixes"

LOG="$WORK/build.log"
(cd "$WORK" && NO_MKDOCS_2_WARNING=1 "$MKDOCS" build --clean --site-dir "$OUT") 2>&1 | tee "$LOG" \
  | grep -E '^(WARNING|ERROR)' || true
if grep -E '^(WARNING|ERROR)' "$LOG" | grep -q "tutorials/"; then
  echo "build_site: the tutorials have warnings (above): fix them" >&2
  exit 1
fi
if grep -q '^ERROR' "$LOG"; then
  echo "build_site: mkdocs failed" >&2
  exit 1
fi

# Pages serves the folder as it is, with no Jekyll pass over it.
touch "$OUT/.nojekyll"

echo "site built in $OUT: $(find "$OUT" -type f | wc -l | tr -d ' ') files, $(du -sh "$OUT" | cut -f1)"
