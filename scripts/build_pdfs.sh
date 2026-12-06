#!/usr/bin/env bash
# Compile tex/*_puzzles.tex into pdf/. Needs pdflatex with TikZ, e.g.
#   apt-get install -y --no-install-recommends texlive-latex-base texlive-latex-recommended texlive-pictures
# Usage: scripts/build_pdfs.sh [game ...]   (default: all games)
set -euo pipefail
cd "$(dirname "$0")/.."
games=("$@")
[ ${#games[@]} -eq 0 ] && games=(queens tango zip patches)
build=$(mktemp -d)
trap 'rm -rf "$build"' EXIT
for g in "${games[@]}"; do
  if ! pdflatex -interaction=nonstopmode -halt-on-error -output-directory="$build" "tex/${g}_puzzles.tex" > "$build/$g.out" 2>&1; then
    echo "pdflatex failed for $g:"; tail -30 "$build/$g.out"; exit 1
  fi
  cp "$build/${g}_puzzles.pdf" pdf/
  echo "built pdf/${g}_puzzles.pdf"
done
