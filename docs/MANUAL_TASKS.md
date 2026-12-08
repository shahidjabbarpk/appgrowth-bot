# Haath se karne wale kaam (Roman Urdu)

Ye kaam bot **nahi** kar sakta, kyun ke official API nahi hai (ya sirf review ke baad milti hai). Har subah 08:00 Riyadh
(10:00 PK) Telegram par reminder aata hai jis mein **copy karne wala text + tasveer ka link** hota hai
(`daily-tasks.js manual`). Text sirf feed ki asli jobs se banta hai.

| kaam | automate kyun nahi | aap kya karein | waqt/din |
|---|---|---|---|
| FB groups mein post | Meta ne April 2024 (Graph API v19) mein Groups API band kar di — ab koi app group mein post nahi kar sakti | Telegram wala "FB groups" text copy → 5–10 apne groups mein paste (Page ki identity se), tasveer link se save kar ke lagayen | 10–15 min |
| WhatsApp Channel post | WhatsApp Channels ka koi posting API nahi (Business/Cloud API sirf chats ke liye hai) | "WhatsApp" text copy → Channel mein paste | 2 min |
| Pinterest pin | API v5 hai magar app ko Pinterest ka review/approval chahiye (trial access); approval ke baghair live pin nahi | Telegram wala text + feature graphic link → aik pin | 3 min |
| Quora jawab | Quora ka koi public API nahi; automation un ke rules ke khilaf | Aik-do sawal jo sach mein job dhoondne ke baare mein hon, apni zabaan mein madadgar jawab; Telegram wala text sirf idea ke liye | 5–10 min |
| Groups join / doosron ki posts par comment | API nahi, aur hamara hard rule: doosron par auto comment/like/follow nahi | Sirf jab aap khud munasib samjhein, haath se, kam tadaad mein | optional |
| FB/IG comments ke jawab | Meta permissions (pages_manage_engagement, instagram_manage_comments) abhi token mein nahi | Telegram par roz naye comments ki list aati hai → wahan se jawab dein. SETUP.md ke step se permission dein to ye bhi auto ho jayega | 5 min |
| Threads token renew (har ~55 din) | Long-lived token 60 din chalta hai; renew ke liye naya secret save karna hota hai | Laptop par `npm run refresh:threads`, naya token GitHub Secret mein | 2 min / 2 mahine |

Kul: roz takreeban **25–35 minute**.
