---
description: Add a new Android app to AppGrowth Bot (config/apps.yaml)
argument-hint: <app-id> [path-to-android-project]
---

Add a new app entry to `config/apps.yaml` for: $ARGUMENTS

1. If a project path is given (or a folder under `E:/Projects` clearly matches), read the package name from
   `app.json` (`android.package`) or `build.gradle(.kts)` (`applicationId`). Never guess it — if not found, write `TODO`.
2. Copy the shape of an existing entry. Fill: id (lowercase-dashes), name, package_name, play_url (plain, no referrer),
   status (`planned` unless the user says it is live on Play), one_line_pitch, key_features (only real features from the
   code/listing — no fake claims), audience_countries, languages, brand_colors (#RRGGBB from the app theme if found),
   hashtags (4-6, no brand names of others), `<<: *defaults`, source_project.
3. Copy the app icon into `assets/<app-id>/icon.png` if available.
4. Run `npm test` and `npm run check:config`; fix anything they report.
5. Tell the user in short Roman Urdu what was added and that `status: live` switches marketing on.
