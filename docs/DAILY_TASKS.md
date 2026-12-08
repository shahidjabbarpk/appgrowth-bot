# PakJobs Daily — daily kaam ka audit (2026-12-08)

Source: pakjobs-daily repo (read-only), purane Claude scheduled tasks (sab disabled), aur Shahid ka jawab:
"ye sab kaam Claude mere liye karta tha, meri screen use kar ke". Machine-readable list: `config/tasks.yaml`
(watchdog roz isi se check karta hai ke kaam hua ya nahi).

| task | pehle kaise hota tha | kitni baar | appgrowth-bot handle karta hai | module / workflow | notes |
|---|---|---|---|---|---|
| Naye jobs scrape karna (njp, fpsc, kppsc, spsc, bpsc, nts …) | pakjobs-daily `scrape.yml` (GitHub Actions) | roz ~3 baar | PARTIAL (sirf check) | watchdog → `feed-scrape` (external) | Scraper app ke repo mein hai — bot usay **nahi chhedta**, sirf dekhta hai ke chala ya nahi |
| Feed taza hai? Sources fail to nahi? | kisi ne check nahi kiya | roz | YES | `daily-tasks.js feed-check` (jobs-post.yml se pehle) | 18 ghante purani feed = alert. ppsc/army/navy/paf GitHub se block hain (known) — un par alert nahi |
| Nayi jobs Telegram/FB/Threads par | Claude browser se / haath se | roz kai baar | YES | `jobs-post.js` → jobs-post.yml | Sirf feed ki asli jobs; har job sirf aik baar; caps lagu |
| Last-date reminders ("kal aakhri din") | haath se | roz | YES | `jobs-post.js` | Feed ki `lastDate` se |
| "Aaj ki nayi naukriyan" city-wise digest | nahi hota tha | roz 18:30 | YES | `daily-tasks.js digest` → daily-tasks.yml | Sirf aaj `firstSeen` wali khuli jobs; koi "guaranteed", koi fee wali baat nahi |
| Scheduled promo posts (TG/FB/IG/Threads) | Claude browser se | roz 3–4 | YES | `publish.js` → publish.yml | Hafte ka batch Sunday ko PR mein (Gemini), merge = approve |
| Blogger post | Claude browser se | roz | YES | `blogger-post.js` → blogger.yml | Official Blogger API |
| Website guides + IndexNow | pakjobs-daily `guides.yml` | roz | PARTIAL (sirf check) | watchdog → `guides-indexnow` (external) | App repo ka kaam, bot sirf dekhta hai |
| Play reviews ke jawab | haath se | roz | YES | `reviews.js` → reviews.yml | 4–5★ auto shukriya; 1–3★ Issue mein draft, aap approve |
| Apne FB/IG posts ke naye comments | Claude browser se | roz | PARTIAL | `daily-tasks.js comments` | Telegram par list aati hai. Auto-reply ke liye Meta permissions chahiye (SETUP.md) — tab tak "skipped" |
| App update announcement | nahi hota tha | jab update aaye | YES | `daily-tasks.js app-update` | Play production track ka version badla to TG/FB/Threads post |
| Jobs data backup | sirf git | roz | YES | `daily-tasks.js backup` | `data/backups/pakjob/<date>.json.gz`, 14 din |
| Health check (tokens, quota, APIs) | nahi | roz | YES | `check.js` → health.yml | |
| Weekly insights | haath se | hafta | YES | insights.yml | |
| ASO research + listing update | haath se | mahina | YES (PR) | aso-research.yml / aso-publish.yml | Publish sirf PR merge par (Shahid) |
| Bot ki apni bug check | — | hafta (Jumma) | YES | weekly-maintenance.yml | Issue + Telegram, optional Claude auto-fix PR |
| Kaam hua ya nahi (watchdog) | — | roz 2 baar + raat summary | YES | watchdog.yml | 14:00/22:00 check, 23:00 khulasa |
| Push notification (nayi jobs) | app khud (on-device background task) | — | NO (proposal) | docs/PROPOSALS.md | Server push = app + backend change → aapki OK ke baghair nahi |
| Laptop feed bot (ppsc/army/navy/paf) | script hai, install nahi | roz | NO (proposal) | docs/PROPOSALS.md | Laptop par Scheduled Task banana = aapki OK chahiye |
| FB groups mein post | Claude browser se (20/din) | roz | NO → manual | docs/MANUAL_TASKS.md | Groups API Meta ne 2024 mein band kar di |
| FB groups mein doosron ki posts par comment / groups join | Claude browser se (20+20/din) | roz | NO (rule) | — | Naye hard rule: doosron par auto comment/like/follow nahi. Bot kabhi nahi karega |
| WhatsApp Channel post | haath se | roz | NO → manual | MANUAL_TASKS + Telegram reminder | Channels ka koi posting API nahi |
| Pinterest pin | Claude browser se | roz | NO → manual | MANUAL_TASKS | API hai magar app review chahiye (baad mein YES ho sakta hai) |
| Quora jawab | Claude browser se | roz | NO → manual | MANUAL_TASKS | Koi public API nahi |
| LinkedIn post | Claude browser se | kabhi kabhi | NO (optional) | settings `platforms.linkedin` | API hai; token banayen to YES (SETUP.md §6) |
| X / TikTok | — | — | NO (rule) | — | Abhi band (hard rule) |
