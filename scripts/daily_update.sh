#!/usr/bin/env bash
# Add every missing daily puzzle up to today: fetch, verify, add, rebuild PDFs.
# Exit code 0: everything added. 1: something couldn't be fetched or verified (see output and docs/MISSING.md).
set -uo pipefail
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
status=0
python3 scripts/fetch_puzzles.py fetch "$tmp/fetched.json" | tee "$tmp/fetch.log"
grep -q "could not fetch" "$tmp/fetch.log" && status=1
(cd app && { [ -d node_modules ] || npm ci --silent; } && npm run --silent data >/dev/null && npx tsx scripts/verify-new.ts "$tmp/fetched.json" "$tmp/ok.json") || status=1
[ -f "$tmp/ok.json" ] && python3 scripts/fetch_puzzles.py apply "$tmp/ok.json"
if git diff --quiet -- tex; then
  echo "No new puzzles added."
else
  scripts/build_pdfs.sh
  for g in queens tango zip patches; do python3 scripts/add_puzzle.py --check "$g" || status=1; done
fi
exit $status
