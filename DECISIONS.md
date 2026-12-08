# DECISIONS.md — jo faisle maine khud kiye (sensible defaults)

1. **Folder:** `E:\Projects\appgrowth-bot` (C: drive use nahi karni). GitHub repo naam `appgrowth-bot`, **public** (Actions free + Instagram ko public image URL chahiye). Repo mein sirf code, post text, images — koi secret nahi.
2. **Node version:** spec mein Node 20 tha, magar Node 20 April 2026 mein end-of-life ho chuka. Workflows **Node 22 LTS** pe chalte hain. Code plain JavaScript (ES modules); sirf aik dependency (`yaml`). Google/Meta/Telegram ke liye `fetch` — koi bari SDK nahi.
3. **Apps list (Shahid, 2026-12-08):** sirf 3 apps. Baqi purani apps ki marketing **nahi** hogi; aage jo nai app banegi wo `/add-app` se add hogi.
   - **live:** PakJobs Daily (`com.pakjobs.daily.mza`) — sab se pehle.
   - **planned (agle number pe):** Khaleej Rozgar (`com.khaleejrozgar.jobs.mza`), phir UK & EU Jobs (`com.ukjobs.sponsor.mza`). Play pe live hone par `status: live`.
   - UK app ke posts mein kabhi "visa/job guaranteed" nahi — sirf "employers that list sponsorship".
4. **Social accounts:** aik global set of secrets (`META_PAGE_ID` ...). Jis app ka apna Page/Channel ho uske liye secret ke peeche `_APPID` (e.g. `META_PAGE_TOKEN_KHALEEJ_ROZGAR`). Pehle PakJobs wala Page/Instagram global ke taur pe.
5. **Meta app Development mode:** haan, Development mode kaafi hai jab sirf aapke apne Page/Instagram/Threads (jin pe app mein aapka Admin/Tester role ho) use hon — App Review / Live mode ki zaroorat nahi. Phase 3 mein real test se confirm karunga; agar Meta ne rok lagayi to batā dunga.
6. **X/Twitter aur TikTok:** band (`settings.yaml` → `platforms.x/tiktok: false`, check script inko ON karne pe error deta hai). Publishers modular hain (`src/publishers/<platform>.js`) taake baad mein add ho sakein.
7. **Approval:** `approval_mode: pr` se shuru. `review_approval: true` (1-3 star replies Issue mein draft). `dry_run: true` default — real posting ke liye GitHub repo variable `DRY_RUN=false`.
8. **Support email review replies mein:** `settings.yaml → support_email` (Shahid ki hidayat par Phase 3 mein badli, commit 831e55d). Pehle yahan purani email likhi thi — theek kar di.
9. **Schedules (Riyadh time → UTC cron):** health roz 09:00 (06:00 UTC). Baqi phase-wise add honge: content Itwar, publish har 2 ghante, reviews roz, insights haftawar, ASO har mahine ki 1 tareekh.
10. **Health check:** `npm run check` ✅ / ❌ / ➖ (➖ = optional cheez band hai, jaise LinkedIn). Koi ❌ ho to workflow red. Har run `data/health.json` commit karta hai taake repo active rahe (GitHub 60 din idle pe cron band kar deta hai).
11. **Secrets logs mein:** har token `::add-mask::` + apna redact; Gemini key header mein jati hai, URL mein nahi. Telegram API token URL path mein maangta hai — wo bhi redact hota hai.
12. **Purana PakJobs browser auto-post task:** naye rules (official API only) ke hisaab se bot ke live hone ke baad wo browser-wala task band karna behtar hai, warna double posting hogi. Ye faisla aapka — Phase 3 ke baad poochunga.
13. **Gemini free tier:** aik request per app per week. 429 pe agle din retry + Telegram notice. Backup: Claude Code `/make-posts`.
14. **Islamic dates** calendar mein "approx." hain — chaand ke hisaab se badalti hain, saal ke shuru mein update karni hongi.
15. **Run ledger (Part D):** spec mein aik file `data/runs/YYYY-MM-DD.json` thi; maine **har task ki alag file** `data/runs/<Riyadh date>/<task>.json` rakhi — kai workflows aik saath commit karte hain, aik file par git conflict hota. Har file mein aakhri 24 runs.
16. **Healthchecks.io:** aik hi secret `HC_PING_KEY` (project ping key) — har task ka check khud ban jata hai (`/<key>/<task>?create=1`), fail par `/fail`. Alag `HC_URL_<TASK>` secret ho to woh pehle. Secret na ho to ping skip (free plan: 20 checks).
17. **Feed health:** feed 18 ghante se purani = alert (scraper asal mein ~3x/din chalta hai). ppsc/army/navy/paf GitHub se hamesha block → in par alert nahi (known_blocked_sources), proposal docs/PROPOSALS.md.
18. **Watchdog:** 14:00 aur 22:00 Riyadh check, 23:00 nightly khulasa (pehle wala 09:00 daily summary hata diya — aik hi raat ka message). `watchdog.start_date: 2026-12-09` se pehle "missing" alert nahi (aaj naye workflows pehli baar chal rahe hain). Queue alert: agle 72 ghante mein 0 posts.
19. **Alerts:** pehli baar foran; wahi masla 6 ghante mein aik baar; theek hone par "✅ Theek ho gaya"; 3 din lagatar = 🔴 RED. State `data/alerts/<key>.json`.
20. **actionlint + gitleaks:** sirf CI mein (laptop par executables download nahi kiye). Bot PRs (content/ASO) par ci workflow nahi chalta (GITHUB_TOKEN rule), is liye lint + tests unhi jobs mein PR banne se pehle chalte hain.
21. **Weekly maintenance:** Jumma 02:00 UTC. Workflow sirf tab "masla" jab us ka **aakhri** run fail ho (purane theek ho chuke fail warning hain). `auto_merge_fixes: false` default — Claude ka fix PR aap dekh kar merge karein. True karne par bhi sirf src/ test/ config/ (settings.yaml nahi, test delete nahi) wale PR khud merge.
22. **Dependabot:** hafta (Thursday) npm + github-actions; patch/minor ci green hone ke baad khud squash-merge, major aap ke liye.
23. **Comments auto-reply:** Meta token mein `pages_read_user_content / pages_manage_engagement / instagram_manage_comments` nahi — module abhi sirf naye comments Telegram par bhejta hai ("skipped" agar permission na ho). Doosron ki posts par comment kabhi nahi.
24. **Digest / manual texts:** sirf feed ki asli, aaj ki, khuli jobs. "Guaranteed", fees ya jhoote wade kabhi nahi.
25. **ci alerts:** ci workflow sirf `contents: read` (PRs ke liye mehfooz) — is liye ci ka alert state save nahi hota: har fail par alert, theek hone ka message nahi. Baqi sab workflows ka state `data/alerts` mein.
26. **State commits:** `.github/scripts/commit-state.mjs` — latest main ke upar temp worktree mein commit; ledger files merge hoti hain, baqi files mein is run ki copy. 5 koshishein.
27. **Alert proof (2026-12-08):** jaan boojh kar fail (`daily-tasks` mode `alert-test-fail`) + jaan boojh kar missing task (`alert-test-missing`, temp) Actions se Telegram par bheje; phir temp task hataya aur theek run se "✅ Theek ho gaya" aaya.

