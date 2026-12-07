# appgrowth-bot

Free automatic social posting + ASO + Play review replies for our Android apps. Runs on GitHub Actions (public repo).
Full spec: the user's AppGrowth Bot brief; decisions in DECISIONS.md; user guide SETUP.md (Roman Urdu).

## Hard rules
- $0 only. Official APIs only (no browser automation/scraping of social sites). Post only on own accounts.
- Never create/incentivize reviews; review replies never ask for rating, max 350 chars.
- Secrets only in GitHub Secrets / local .env. Never log them (use `log` from src/lib/log.js).
- No X/TikTok. No fake claims, no third-party logos/photos. Adapt text per platform.
- Only `status: live` apps get posts/ASO/replies. Every Play link via `playLink()` (src/lib/links.js).

## Stack
Node 22, ES modules, deps: `yaml` only. HTTP via fetch. Google auth: src/lib/google.js (JWT).

## Folders
config/ (apps.yaml, settings.yaml) · src/lib (env, log, config, links, google) · src/check.js · src/publishers|aso|reviews|notify
content/queue|posted|images · data/ · aso/<app>/ · templates/ · fonts/ · .github/workflows · .claude/commands

## Commands
- `npm test` — node:test unit tests
- `npm run check` — tests every token/quota (✅/❌/➖); `npm run check:config` config only
- Local secrets: copy .env.example → .env

## Conventions
- Per-app secret override: `NAME_<APPID_CAPS>` falls back to `NAME` (`secret(name, appId)`).
- DRY_RUN env (default true) — publishers must log and skip when dry.
- Cron times are Asia/Riyadh; convert to UTC in workflows and comment the Riyadh time.
- User replies: short, Roman Urdu.

## Status
Phase 1 done (skeleton, config, check, SETUP). Next: Phase 2 (images, generator, /make-posts, PR approval).
