#!/usr/bin/env bash
# DRY_RUN smoke test: every script must at least load, and the safe ones must run end-to-end without posting.
set -euo pipefail
export DRY_RUN=true
# Dry runs write ledger/alert files. Keep the real data/ untouched: back it up and restore it on exit
# (the weekly job runs this inside a checkout whose data/ is committed afterwards).
BACKUP=$(mktemp -d)
[ -d data ] && cp -a data "$BACKUP/"
restore() { rm -rf data; [ -d "$BACKUP/data" ] && cp -a "$BACKUP/data" .; rm -rf "$BACKUP"; }
trap restore EXIT
for f in $(find src -name '*.js'); do node --check "$f"; done
echo "syntax ok"
node src/check.js --config-only
node src/publish.js --dry-run
node src/daily-tasks.js feed-check --app pakjob --dry-run
node src/daily-tasks.js digest --app pakjob --dry-run
node src/daily-tasks.js manual --app pakjob --dry-run
node src/jobs-post.js --dry-run
echo "smoke ok"
