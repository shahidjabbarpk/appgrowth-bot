---
description: Write a week (or more) of posts for an app with Claude instead of Gemini (no API cost)
argument-hint: <app-id> [weeks=1]
---

Make posts for: $ARGUMENTS  (first word = app id, second = number of weeks, default 1)

For each week (week 1 = next Monday, then +7 days):
1. Get the exact brief: `node src/generate.js --app <app> --week <YYYY-MM-DD> --print-prompt`.
   Follow that brief and ALL its rules exactly (honest claims only, real features only, no URLs in captions,
   different caption per platform, exact post counts, language rules, 3-8 hashtags).
2. Write the JSON it asks for (`{"posts":[...]}`) to `content/drafts/<app>-<YYYY-MM-DD>.json`.
3. Import it (validates, adds Play links with referrer, schedules, renders images):
   `node src/generate.js --app <app> --week <YYYY-MM-DD> --from-file content/drafts/<app>-<YYYY-MM-DD>.json`
   If it drops invalid posts, fix those posts in the draft and run again with `--force`.
4. Delete the draft file after a successful import.
5. If `config/settings.yaml` approval_mode is `pr`: create branch `content/<ISO-week>-<app>`, commit `content/`, push,
   and open a PR with `gh pr create --body-file` using `--preview /tmp/preview.md` output (re-run step 3 with `--preview`).
   If `auto`: commit to main.
6. Tell the user in short Roman Urdu: how many posts, which week, PR link.
