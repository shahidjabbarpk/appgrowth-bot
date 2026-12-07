# DECISIONS.md — jo faisle maine khud kiye (sensible defaults)

1. **Folder:** `E:\Projects\appgrowth-bot` (C: drive use nahi karni). GitHub repo naam `appgrowth-bot`, **public** (Actions free + Instagram ko public image URL chahiye). Repo mein sirf code, post text, images — koi secret nahi.
2. **Node version:** spec mein Node 20 tha, magar Node 20 April 2026 mein end-of-life ho chuka. Workflows **Node 22 LTS** pe chalte hain. Code plain JavaScript (ES modules); sirf aik dependency (`yaml`). Google/Meta/Telegram ke liye `fetch` — koi bari SDK nahi.
3. **Apps list:** sari apps `config/apps.yaml` mein hain, package names project files (`app.json` / `build.gradle`) se padh kar.
   - **live:** sirf `pakjob` (PakJobs Daily). Pehle aik app pe system test hoga.
   - **paused** (Play pe live hain, marketing baad mein ON): Islam 365, Neon Snake Rush, FitHome. `status: live` karte hi shamil.
   - **planned:** Khaleej Rozgar, VoiceReply, Cricket Pulse, Exam Tayari, Hisab Kitab, AI Coach, Speed Test, Phone Ping, QR Scanner, TV Remote, Football Live, AI Resume, SellBoost.
   - App naam spec mein "PakJob" tha; Play pe asal naam **PakJobs Daily** hai — wahi rakha. "cricket" = **Cricket Pulse** (`com.cricketpulse.mza`).
   - **VoiceReply** ka project laptop pe nahi mila → `package_name: TODO`. Live karne se pehle package name chahiye.
   - Typing Master (sirf web) shamil nahi — ye Play app nahi.
4. **Social accounts:** aik global set of secrets (`META_PAGE_ID` ...). Jis app ka apna Page/Channel ho uske liye secret ke peeche `_APPID` (e.g. `META_PAGE_TOKEN_ISLAM365`). Pehle PakJobs wala Page/Instagram global ke taur pe.
5. **Meta app Development mode:** haan, Development mode kaafi hai jab sirf aapke apne Page/Instagram/Threads (jin pe app mein aapka Admin/Tester role ho) use hon — App Review / Live mode ki zaroorat nahi. Phase 3 mein real test se confirm karunga; agar Meta ne rok lagayi to batā dunga.
6. **X/Twitter aur TikTok:** band (`settings.yaml` → `platforms.x/tiktok: false`, check script inko ON karne pe error deta hai). Publishers modular hain (`src/publishers/<platform>.js`) taake baad mein add ho sakein.
7. **Approval:** `approval_mode: pr` se shuru. `review_approval: true` (1-3 star replies Issue mein draft). `dry_run: true` default — real posting ke liye GitHub repo variable `DRY_RUN=false`.
8. **Support email review replies mein:** `support@itgreenservices.com` (Play Console wali email — personal Gmail kabhi nahi).
9. **Schedules (Riyadh time → UTC cron):** health roz 09:00 (06:00 UTC). Baqi phase-wise add honge: content Itwar, publish har 2 ghante, reviews roz, insights haftawar, ASO har mahine ki 1 tareekh.
10. **Health check:** `npm run check` ✅ / ❌ / ➖ (➖ = optional cheez band hai, jaise LinkedIn). Koi ❌ ho to workflow red. Har run `data/health.json` commit karta hai taake repo active rahe (GitHub 60 din idle pe cron band kar deta hai).
11. **Secrets logs mein:** har token `::add-mask::` + apna redact; Gemini key header mein jati hai, URL mein nahi. Telegram API token URL path mein maangta hai — wo bhi redact hota hai.
12. **Purana PakJobs browser auto-post task:** naye rules (official API only) ke hisaab se bot ke live hone ke baad wo browser-wala task band karna behtar hai, warna double posting hogi. Ye faisla aapka — Phase 3 ke baad poochunga.
13. **Gemini free tier:** aik request per app per week. 429 pe agle din retry + Telegram notice. Backup: Claude Code `/make-posts`.
14. **Islamic dates** calendar mein "approx." hain — chaand ke hisaab se badalti hain, saal ke shuru mein update karni hongi.
