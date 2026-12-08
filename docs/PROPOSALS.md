# Proposals — app/backend changes (aapki OK ke baghair kuch nahi hoga)

Hard rule: PakJobs app aur us ka backend **sirf parha** gaya, badla nahi. Neeche 2 cheezein hain jo faida dengi,
magar un se app/backend ya laptop badalta hai. "Haan" kahein to karunga.

## 1. Laptop feed bot install (ppsc / army / navy / paf jobs)
- Masla: ye 4 sources GitHub ke servers ko block karte hain, is liye in ki jobs feed mein nahi aatin.
- Hal (pehle se bana hua): `pakjobs-daily/scripts/install-feed-bot.ps1` — Windows Scheduled Task "PakJobs Feed Bot" banata hai
  jo laptop se scrape kar ke push karta hai. Abhi **install nahi** hai (verified: `Get-ScheduledTask` mein nahi).
- Change: sirf ye command (app ka code nahi badlta):
  ```powershell
  powershell -ExecutionPolicy Bypass -File E:\Projects\pakjobs-daily\scripts\install-feed-bot.ps1
  ```
- Nuqsan: laptop band ho to ye sources us din miss.

## 2. Server push notifications (FCM) — "nayi jobs" alert
- Abhi: app khud background mein feed check karta hai (expo-background-task) — Android battery saver isay late/band kar deta hai.
- Hal: FCM topic push (free). Diff ka khaka:
  ```diff
  # pakjobs-daily/.github/workflows/scrape.yml  (scrape ke baad naya step)
  +      - name: Push new jobs (FCM topic "new-jobs")
  +        if: steps.scrape.outputs.new_count != '0'
  +        env: { FCM_SERVICE_ACCOUNT: ${{ secrets.FCM_SERVICE_ACCOUNT }} }
  +        run: node scripts/push-new.js   # FCM HTTP v1, topic message, max 1 push / 3 ghante
  # pakjobs-daily/app (Expo)
  +  expo-notifications: getDevicePushTokenAsync + subscribe to topic "new-jobs" (city topics baad mein)
  ```
- Is ke liye: Firebase project `pakjobs-daily-sj` mein service account secret, app ka naya build + Play update.
- Faida: notifications waqt par; on-device check backup ke taur par rahe.
