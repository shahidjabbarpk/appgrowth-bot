#!/usr/bin/env bash
# Commit + push bot state files with rebase retries.  usage: commit-state.sh "<message>" <path>...
set -u
msg="$1"; shift
git config user.name "appgrowth-bot"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for p in "$@"; do [ -e "$p" ] && git add -A "$p"; done
git diff --cached --quiet && exit 0
git commit -q -m "$msg"
for n in 1 2 3 4; do
  git pull --rebase --autostash -q && git push -q && exit 0
  sleep $((n * 5))
done
echo "push failed after retries"; exit 1
