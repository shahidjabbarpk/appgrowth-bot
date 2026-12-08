#!/usr/bin/env bash
# Kept for old callers: delegates to the merge-aware Node version.
exec node "$(dirname "$0")/commit-state.mjs" "$@"
