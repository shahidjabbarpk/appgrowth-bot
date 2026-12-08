---
description: Run ASO research for an app and open the "ASO update" PR
argument-hint: <app-id>
---
Run the monthly ASO research for app `$ARGUMENTS` (default `pakjob`):

1. `gh workflow run aso-research.yml -f app=$ARGUMENTS` and wait for it (`gh run watch`).
2. Open the PR it created (`gh pr list --label aso`) and summarize the report in short Roman Urdu: rank changes, what the proposed listing changes, any policy problems.
3. Do NOT merge. Merging publishes to Google Play; only the user merges.
