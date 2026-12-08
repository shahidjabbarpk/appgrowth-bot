# AppGrowth Bot — Setup Guide (Roman Urdu)

Ye guide aik dafa karni hai. Har step ke aakhir mein likha hai ke **kaunsi value kis Secret naam se save karni hai**.
Sab kuch FREE hai — kahin bhi credit card mat dalein. Agar koi site card maange to ruk jayen aur mujhe batayen.

> Secrets kabhi bhi code, chat, screenshot ya kisi file mein commit na karein. Sirf GitHub Secrets mein (aur laptop pe `.env` file mein, jo git mein nahi jaati).

---

## 1. GitHub repo aur Secrets

1. Repo `appgrowth-bot` (public) aapke GitHub account pe hai. (Main bana dunga, aap ne sirf haan karni hai.)
2. Repo kholein → upar **Settings** → left menu **Secrets and variables** → **Actions**.
3. **New repository secret** dabayen → *Name* mein neeche diya naam, *Secret* mein value → **Add secret**.
4. Har secret ke liye yahi dohrayen.

Check: **Actions** tab → **health** → **Run workflow**. Log mein har cheez ke aage ✅ ya ❌ aayega.

---

## 2. Telegram (sab se pehle — sab se aasaan)

### 2a. Bot banayen
1. Telegram mein **@BotFather** search karein (blue tick wala) → **Start**.
2. Likhein `/newbot` → naam dein (e.g. `AppGrowth Bot`) → username dein jo `bot` pe khatam ho (e.g. `appgrowth_danish_bot`).
3. BotFather aik token dega (`123456:ABC...`).
   → Secret: **`TELEGRAM_BOT_TOKEN`**

### 2b. Channel (jahan posts jayengi)
1. Telegram → pencil/new → **New Channel** → naam (e.g. `PakJobs Daily`) → **Public** → link chunein (e.g. `pakjobsdaily`).
2. Channel → naam pe tap → **Administrators** → **Add Admin** → apna bot search karein → **Post messages** ON → Save.
   → Secret: **`TELEGRAM_CHANNEL_ID`** = `@pakjobsdaily` (apna channel link, @ ke sath)

### 2c. Aapki private chat ID (notifications ke liye)
1. Apne bot ko kholein → **Start** dabayen → koi bhi message bhejein (e.g. `hi`).
2. Telegram mein **@userinfobot** kholein → **Start** → ye aapka `Id` number batayega.
   → Secret: **`TELEGRAM_CHAT_ID`** = wo number

---

## 3. Gemini API key (posts likhne ke liye, free)

1. https://aistudio.google.com kholein → apne `shahidjabbarpk` Gmail se login.
2. Left side **Get API key** → **Create API key** → koi project chunein (ya naya) → key copy.
   - Billing ON **mat** karein. Free tier hi kaafi hai.
   → Secret: **`GEMINI_API_KEY`**
3. AI Studio mein model list (Chat ke upar model dropdown) se aik "Flash" model ka exact ID copy karein (e.g. `gemini-x.x-flash`).
   → Secret: **`GEMINI_MODEL`**

---

## 4. Facebook Page + Instagram + Threads (Meta)

API sirf **Page** pe post kar sakti hai, personal profile pe nahi. PakJobs ka Page pehle se hai: *PakJobs Daily - Govt Jobs Pakistan*.

### 4a. Instagram ko Business banayen aur Page se jodein
1. Instagram app → Profile → ☰ → **Settings** → **Account type and tools** → **Switch to professional account** → **Business**.
2. Facebook Page → **Settings** → **Linked accounts** → **Instagram** → **Connect** → login karein.

### 4b. Meta developer app
1. https://developers.facebook.com → **Get Started** (apne FB account se) → developer register.
2. **My Apps** → **Create App** → naam `AppGrowth Bot` → use case: **Other** → type **Business** → Create.
3. App dashboard → **Add product**: **Facebook Login for Business** (sirf token ke liye), **Instagram** (Instagram API with Facebook Login), **Threads API**.
4. App ko **Development mode** mein hi rehne dein (Live karne ki zaroorat nahi — sirf aapke apne accounts use hote hain; DECISIONS.md #5).

### 4c. Page token (kabhi expire na hone wala)
1. **Tools** → **Graph API Explorer**.
2. Right side: *Meta App* = AppGrowth Bot, *User or Page* = **Get User Access Token**.
3. Permissions add karein: `pages_show_list`, `pages_manage_posts`, `pages_read_engagement`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_insights`, `business_management` → **Generate Access Token** → popup mein apna Page aur Instagram select karein → Continue.
4. Ye short token hai. Usay lamba banane ke liye: **Tools** → **Access Token Debugger** → token paste → **Debug** → neeche **Extend Access Token** → naya token copy.
5. Graph API Explorer mein wapas, token box mein ye lamba token paste karein, query likhein: `me/accounts` → **Submit**.
6. Result mein apne Page ka `access_token` aur `id` milega. Ye Page token **expire nahi hota** (jab tak aap FB password na badlein ya app remove na karein).
   → Secret: **`META_PAGE_TOKEN`** = wo `access_token`
   → Secret: **`META_PAGE_ID`** = wo `id`
7. Query likhein: `<PAGE_ID>?fields=instagram_business_account` → Submit → `instagram_business_account.id`
   → Secret: **`IG_USER_ID`**

Check: Access Token Debugger mein Page token daalein → *Expires* = **Never** hona chahiye.

### 4d. Threads
1. App dashboard → **Threads API** → **Settings / Roles** → **Threads Testers** mein apna Threads (Instagram) account add karein.
2. Threads app mein: Settings → Account → **Website permissions** → **Invites** → accept.
3. App dashboard → Threads API → **User Token Generator** (ya Graph Explorer, host `graph.threads.net`) → permissions `threads_basic`, `threads_content_publish`, `threads_manage_insights` → token generate → long-lived (60 din) banayen.
   → Secret: **`THREADS_TOKEN`**
   → Secret: **`THREADS_USER_ID`** (same tool `me` se `id`)
   - Threads token 60 din baad expire hota hai; bot khud refresh karega (Phase 3), aur 7 din pehle Telegram pe yaad dilayega.

> Har app ka alag Page/Instagram hai? To secret ke aakhir mein app id lagayen: `META_PAGE_ID_KHALEEJ_ROZGAR`, `META_PAGE_TOKEN_KHALEEJ_ROZGAR`, `IG_USER_ID_KHALEEJ_ROZGAR`, `TELEGRAM_CHANNEL_ID_KHALEEJ_ROZGAR`. Na ho to upar wale (global) use hote hain.

---

## 5. Google Play service account (reviews + ASO)

1. https://console.cloud.google.com → apne `shahidjabbarpk` account se → upar project dropdown → **New project** → naam `appgrowth-bot` → Create. (Billing ki zaroorat nahi.)
2. Upar search mein **Google Play Android Developer API** → **Enable**.
3. Left menu **IAM & Admin** → **Service Accounts** → **Create service account** → naam `appgrowth-bot` → Create → (roles skip) → Done.
4. Bani hui service account pe click → **Keys** tab → **Add key** → **Create new key** → **JSON** → file download hogi.
   - Agar "key creation disabled" aaye to mujhe batayen (organization policy).
5. Play Console (https://play.google.com/console) → **Users and permissions** → **Invite new users** → email = service account ka email (`...@...iam.gserviceaccount.com`).
   - **App permissions** → *Add app* → PakJobs Daily (baad mein baqi apps bhi).
   - Sirf ye permissions ON: **View app information (read-only)**, **Reply to reviews**, **Edit store listing, pricing & distribution** (store listing ke liye).
   - Baqi sab OFF (financial, releases, admin — kuch nahi).
   - **Invite user** → **Send invite**.
6. JSON file Notepad mein kholein → **poora text** copy.
   → Secret: **`PLAY_SERVICE_ACCOUNT_JSON`**
   - JSON file ko laptop pe `E:\Projects\appgrowth-bot\` ke **bahar** rakhein (ya delete kar dein Secret save karne ke baad).
   - Note: permission chalu hone mein kabhi 24 ghante lag jate hain — tab tak check ❌ dikha sakta hai.

---

## 6. LinkedIn (optional — baad mein bhi kar sakte hain)

1. https://www.linkedin.com/developers/apps → **Create app** → naam, apna LinkedIn Page (app ko aik company page chahiye) → Create.
2. **Products** tab → **Share on LinkedIn** aur **Sign In with LinkedIn using OpenID Connect** → Request access.
3. **Auth** tab → **OAuth 2.0 tools** → token generator → scopes `openid profile w_member_social` → token copy (60 din chalta hai).
   → Secret: **`LINKEDIN_TOKEN`**
   → Secret: **`LINKEDIN_TOKEN_EXPIRES`** = expiry date `YYYY-MM-DD`
   → Secret: **`LINKEDIN_AUTHOR_URN`** = `urn:li:person:<sub>` (`sub` token tool se `userinfo` mein milta hai)
4. `config/settings.yaml` mein `linkedin: true` karein.

---

## 7. Laptop pe local test (optional)

1. `E:\Projects\appgrowth-bot` mein `.env.example` ko copy karke `.env` banayen, values bharen.
2. PowerShell:
   ```powershell
   cd E:\Projects\appgrowth-bot; npm install; npm run check
   ```

## Secrets ki list (khulasa)

| Secret | Kahan se | Zaroori? |
|---|---|---|
| TELEGRAM_BOT_TOKEN | @BotFather | Haan |
| TELEGRAM_CHANNEL_ID | apna channel `@name` | Haan |
| TELEGRAM_CHAT_ID | @userinfobot | Haan |
| GEMINI_API_KEY | AI Studio | Haan |
| GEMINI_MODEL | AI Studio model ID | Haan |
| META_PAGE_ID / META_PAGE_TOKEN | Graph API Explorer `me/accounts` | Haan |
| IG_USER_ID | Graph API Explorer | Haan |
| THREADS_TOKEN / THREADS_USER_ID | Threads API | Haan |
| PLAY_SERVICE_ACCOUNT_JSON | Google Cloud JSON key | Haan |
| LINKEDIN_TOKEN / LINKEDIN_AUTHOR_URN / LINKEDIN_TOKEN_EXPIRES | LinkedIn developers | Nahi |
| HC_PING_KEY | healthchecks.io → project → Settings → Ping key | Nahi (dead-man switch) |
| CLAUDE_CODE_OAUTH_TOKEN | laptop: `claude setup-token` | Nahi (weekly auto-fix) |
| THREADS_TOKEN_EXPIRES | token banate waqt ki date + 60 din (YYYY-MM-DD) | Nahi (expiry warning) |

## Phase 3 — Publishing

- `publish` workflow har slot ke 7 minute baad chalta hai (Riyadh 09/13/19/21). Jo post ka time ho chuka ho aur daily cap ke andar ho, wo post hoti hai.
- Real posting tab hogi jab repo variable `DRY_RUN` = `false` ho (Settings → Secrets and variables → Actions → Variables). Warna sirf log.
- Ek post abhi test karni ho: Actions → publish → Run workflow → `post_id` aur `dry_run=false`.
- Post 24 ghante se zyada late ho to skip ("missed") hoti hai, late post nahi hoti. 3 baar fail = "failed" + Telegram message.
- Instagram/Threads image ko public URL se uthate hain, is liye batch PR merge hone ke baad hi post ho sakti hai.
- Threads token 60 din ka hai; health workflow har Monday renew karta hai. Agar Telegram par "npm run refresh:threads" ka message aaye to laptop par ye chalayein.

## Blogger (auto)

- Google Cloud project `appgrowth-bot-sj`: Blogger API on, OAuth app **In production**, Desktop client "AppGrowth Blogger".
- Token dobara chahiye ho (revoke/expire): `npm run auth:blogger` → link kholo → Continue. Secrets khud update ho jate hain.
- Workflow `blogger.yml` roz 11:40 PK: Mon/Thu jobs roundup, Tue/Sat Gemini guide. Sirf Play Store link. DRY_RUN repo variable follow karta hai.
- Manual: Actions → blogger → Run workflow (kind = roundup/guide, dry_run = true/false).

## Phase 4 – Reports (auto)

- `insights.yml` har Itwar 09:00 PK: FB/IG/Threads posts ke numbers (reach, views, likes, comments, shares, saves, clicks) → `data/insights.csv` + `data/insights-summary.json` (agle hafte ki posts isi se seekhti hain) + Telegram report. Telegram channel ke stats Bot API nahi deta.
- `health.yml` roz: pichle 24 ghante ka Telegram summary (posted / failed / missed, new-jobs posts, Blogger).
- Errors foran Telegram par aate hain (publish, jobs-post, blogger).

## Phase 5 – Play reviews (auto)

- `reviews.yml` roz 10:30 PK. 4–5★: khud shukriya (reviewer ki zabaan mein). 1–3★: GitHub Issue mein draft (label `review-reply`).
- Approve: issue par label **approved** lagayein (ya comment `/approve`) → chand minute mein reply Play par post, issue band. Text badalna ho to issue body mein `<!--reply-->` ke beech edit karein. Skip: issue close kar dein.
- Har reply: max 350 chars, rating mangna mana, inaam mana, link mana; 1–3★ mein support email lazmi.
- Repo public hai: issue mein reviewer ka naam nahi daala jata.
- Somvar: hafte ki shikayaton ka khulasa Telegram par.

## Phase 6 – ASO (har mahine)

- `aso-research.yml` har mahine ki 1 tareekh (ya Actions → aso-research → Run, ya `/aso pakjob`): maujooda Play listing (API) + keyword/competitor research (google-play-scraper, read-only, max 50 requests, 2–3 sec gap, cache) + ranking `aso/<app>/rankings.csv` + report `aso/<app>/report-YYYY-MM.md` + nayi listing → PR "ASO update <app> <month>" + Telegram link.
- PR dekh kar **Merge** = Play par publish (`aso-publish.yml`). Merge na karein to kuch nahi badlega. Purani listing `aso/<app>/history/` mein (rollback).
- PakJobs: title lock hai (Shahid wala), disclaimer + official source links ka hissa hamesha waisa hi rehta hai (Play "Misleading Claims" fix).
- Agar research ke baad listing Play Console mein haath se badli ho to publish khud ruk jata hai.

## Alerts, watchdog, weekly check (Part C/D)

Ye sab bina kisi naye secret ke bhi chalte hain (Telegram alerts, watchdog, weekly report). Neeche wale optional hain:

### A. Healthchecks.io (free dead-man switch — agar GitHub hi chalna band kar de)
1. https://healthchecks.io par free account (shahidjabbarpk Gmail) → project khud ban jata hai.
2. **Integrations → Telegram** → apne bot/chat ko jodein (wo khud link deta hai). Is se "kaam nahi chala" ka alert seedha Telegram par.
3. **Settings → Ping key → Create** → key copy → GitHub repo → Settings → Secrets → `HC_PING_KEY`.
4. Bas. Har task pehli ping par khud check bana leta hai (period default 1 din, grace 1 ghanta — healthchecks.io par har check ka schedule baad mein theek kar sakte hain).
Free plan: 20 checks — hamare ~17 tasks.

### B. Claude Code auto-fix (weekly)
1. Laptop terminal: `claude setup-token` → browser mein login → token copy.
2. GitHub → Secrets → `CLAUDE_CODE_OAUTH_TOKEN`.
3. Repo par Claude GitHub App ki zaroorat nahi (workflow apna GITHUB_TOKEN deta hai).
Token na ho to weekly check Telegram par likhega: "Claude Code mein /fix-bugs chalayen" + Issue link.
Fix PR khud merge sirf tab jab `config/settings.yaml → auto_merge_fixes: true` (default false).

### C. FB/IG comments ke auto-reply (optional)
Graph API Explorer mein Page token dobara banayen aur ye permissions bhi tick karein:
`pages_read_user_content`, `pages_manage_engagement`, `instagram_manage_comments` → naya long-lived Page token →
`META_PAGE_TOKEN` secret update. Tab tak bot sirf naye comments ki list Telegram par bhejta hai.

### D. Threads token expiry
`THREADS_TOKEN_EXPIRES` secret (jaise `2027-02-05`) do — weekly check 10 din pehle warn karega. Renew: `npm run refresh:threads`.
