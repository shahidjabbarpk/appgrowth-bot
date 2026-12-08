#!/usr/bin/env bash
# DRY_RUN smoke test: every script must at least load, and the safe ones must run end-to-end without posting.
set -euo pipefail
export DRY_RUN=true
for f in $(find src -name '*.js'); do node --check "$f"; done
echo "syntax ok"
node src/check.js --config-only
node src/publish.js --dry-run
node src/daily-tasks.js feed-check --app pakjob --dry-run
node src/daily-tasks.js digest --app pakjob --dry-run
node src/daily-tasks.js manual --app pakjob --dry-run
node src/jobs-post.js --dry-run
# local dry runs leave ledger files; CI never commits them
rm -rf data/runs data/alerts data/backups data/app-update
echo "smoke ok"
