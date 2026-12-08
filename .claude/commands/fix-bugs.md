---
description: Fix the problems in the latest "Weekly bug report" Issue (or the ones given as arguments), safely.
---
Fix the bugs for AppGrowth Bot. $ARGUMENTS

1. Read the newest open GitHub Issue titled "Weekly bug report ..." (`gh issue list --search "Weekly bug report" --state open`), its linked run logs (`gh run view <id> --log-failed`) and `data/runs/` ledger files. If $ARGUMENTS names an issue or a problem, use that instead.
2. For each problem find the root cause in the code. Reproduce it with a failing test in `test/` first, then fix it.
3. Run `npm run ci` (lint + tests + DRY_RUN smoke). Everything must be green.
4. Make a branch `fix/weekly-<YYYY-WW>`, commit, push, open a PR titled `fix: weekly <YYYY-WW>` that lists: problem | cause | fix | test. Link the Issue ("Fixes #N"). Add the rows to docs/BUG_REPORT.md.

HARD RULES (never break, even if it would make a check pass):
- Never read, print, change or commit secrets / tokens / .env files.
- Never delete, skip (`.skip`, `todo`) or weaken a test. Never lower assertions.
- Never weaken the rules: official APIs only, own accounts only, no auto-like/follow/comment on others, no mass DMs, no fake or incentivized reviews, honest content only, no X/TikTok.
- Never raise `daily_caps`, posting frequency or retry counts; never change `dry_run`/`DRY_RUN`.
- Never add a paid service or a new dependency that costs money.
- Never change the PakJobs Daily app or its backend repo (read-only).
- If a fix needs any of the above, or a human login/token renewal, stop and write in the PR / Issue exactly what Shahid must do (Roman Urdu).
