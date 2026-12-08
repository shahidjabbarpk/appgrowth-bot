# Bug report (Part B audit, 2026-12-08)

Checks chale: `npm ci`, ESLint 9 (0 errors), `node --test` (61 tests: 60 pass, 1 skip = real-Chromium render,
`RENDER_TEST=1` se chalta hai), `npm audit` (0 vulnerabilities), DRY_RUN smoke (`npm run smoke`).
actionlint + gitleaks CI mein chalte hain (laptop par binaries download nahi kiye).

| bug | file | wajah (cause) | fix | test added |
|---|---|---|---|---|
| Telegram message mein token/key URL ke saath ja sakta tha | src/notify/telegram.js | Error text bina redact ke bheja jata tha | `redact()` + `token=/key=/access_token=` → `***` | robustness: redact |
| Crash/timeout ke baad wahi post dobara chal sakti thi | src/publish.js | Batch file sirf run ke aakhir mein save hoti thi | Har post ke foran baad save | robustness: selectDue idempotency |
| Jobs dobara post ho sakti thin | src/jobs-post.js | State sirf aakhir mein save hoti thi | Har platform post ke foran baad save | robustness: pickJobs no-repost |
| Lamba raw text platform limit se bara → API error | src/publishers/text.js | Limit check nahi tha | Limit par kaata, aakhri 400 chars (CTA/link/tags) rakhe | robustness: text limits (TG 4096, Threads 500, FB 60000) |
| Smoke ne pakra: `'\n'` ki jagah asli newline (syntax error) | src/publish.js, src/jobs-post.js | Patch script ne escape ghalat likha | `'\n'` | smoke (`node --check` har file) + CI lint |
| Gemini quota (20/din) par generator ruk jata | src/content/gemini.js | 429 par fallback model nahi | QuotaError → fallback model | (Phase 5 mein) |
| Health push race (do workflows aik saath push) | .github/scripts/commit-state.sh | Push bina rebase | `pull --rebase` + 4 retries, sab workflows ek script | — (workflow) |
| ASO "#1" claim pakra nahi jata tha | src/lib/aso.js | Regex `\b#1` kabhi match nahi | `/#\s?1\b/` | aso tests |
| Urdu "اور" keyword stuffing ghalat flag | src/lib/aso.js | Urdu stopwords nahi thay | Urdu stopwords | aso tests |
| Aik failure par do Telegram alert | jobs-post.js, blogger-post.js | Script khud bhi notify + ledger alert | Sirf ledger alert | alerts: dedupe |
| Har ghante ki chhoti notification noise | health.yml | Roz ka summary + har check | 23:00 nightly summary (watchdog) | alerts: nightly summary |
| `check --config-only` (CI) health ledger likhta tha | src/check.js | Har mode record | Sirf full check record | — |
| Feed purani / sources fail — kabhi alert nahi | (naya) src/lib/feed.js | Koi check hi nahi tha; scraper asal mein ~3x/din chalta hai, 4 source GitHub se block | `feed-check` + 18h limit, known-blocked list | robustness: feed health |
| app-update dry run mein bhi seed likhta | src/daily-tasks.js | dry check nahi | Sirf live par likhe | smoke |
| fetchJson retry ka wait test nahi ho sakta tha | src/lib/http.js | Fixed 5s backoff | `backoffMs` option | robustness: retries/backoff |
| Watchdog GitHub API rate limit (403) par crash | src/watchdog.js | Bina token API call | `gh auth token` fallback, error → "skipped" | — |
| DECISIONS #8 purani support email batata tha | DECISIONS.md | Settings badli, doc nahi | Doc theek | — |
| daily-tasks.yml + watchdog.yml YAML parse hi nahi hoti thin (actionlint ne pakra) | .github/workflows/daily-tasks.yml, watchdog.yml | `run:` plain string mein `": "` | `run: |` block | CI: actionlint |
| Shellcheck: unused loop var, unquoted paths, `$(...)` word-splitting | 8 workflows | — | quote + arrays + `{ } >> $GITHUB_OUTPUT` | CI: actionlint |
| State push fail: `cannot pull with rebase: unstaged changes` / `i: unbound variable` | .github/scripts/commit-state.sh + 7 workflows | Doosri files (health.json) badli hui; rename ke baad `$i` reh gaya | `pull --rebase --autostash`, `$n` | Manual test: concurrent push + dirty file (temp repo) |
| Do workflows aik hi ledger file likhen to rebase conflict, run ka record ghayab | .github/scripts/commit-state.mjs (naya) | Har workflow apni copy push karta | Temp worktree + latest main par copy; `data/runs` files merge (runs ka union) | alerts: ledger merge; manual concurrent-push test |
| daily-tasks / aso-publish / weekly ka workflow alert kabhi "theek ho gaya" nahi hota | 3 workflows | Script doosre task naam se record karti, `task-<workflow>` band hi nahi hota | `src/alerts/on-success.js` step | Actions par prove: fail → alert, theek run → ✅ |
| Weekly report mein aik workflow do naamon se (purane runs mein file path) | src/lib/maintenance.js | Naam se group | `workflow_id` se group | maintenance: group by id |
| Weekly job ne doosre tasks ki ledger files delete kar dein | scripts/smoke.sh | Smoke aakhir mein `rm -rf data/runs data/alerts …` karta tha; weekly job baad mein data/ commit karta hai | Smoke `data/` ka backup le kar exit par wapas rakhta hai; deleted files git se wapas | Actions: weekly run ke commit mein koi deletion nahi (verified) |
| Public repo mein reviewers ke naam | src/reviews.js | Issue mein naam | Naam hataye | reviews tests |

Naye tests: `test/alerts.test.js` (alert dedupe 6h, RED 3 din, recovery, ledger + Healthchecks ping, watchdog),
`test/robustness.test.js` (retries, idempotency, caps, Riyadh time boundaries, text limits, redact, Urdu/Arabic RTL
templates, digest, feed health), `test/maintenance.test.js` (weekly report, auto-merge guard).
