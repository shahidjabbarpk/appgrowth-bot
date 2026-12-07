// Builds the ONE weekly Gemini request per app (also used by /make-posts as the brief).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { addDays } from '../lib/time.js';
import { POST_TYPES, TEMPLATES, CAPTION_LIMITS } from '../lib/posts.js';

export function weekPlan(app, settings) {
  const plan = {};
  for (const [platform, n] of Object.entries(app.posts_per_week || {})) {
    if (!settings.platforms?.[platform] || !n) continue;
    const cap = settings.daily_caps?.[platform] ?? 1;
    plan[platform] = Math.min(n, cap * 7);
  }
  return plan;
}

export function screenshotsFor(appId) {
  const out = {};
  const base = `assets/${appId}/screenshots`;
  if (!existsSync(base)) return out;
  for (const lang of readdirSync(base)) {
    out[lang] = readdirSync(`${base}/${lang}`).filter((f) => /\.(jpe?g|png)$/i.test(f));
  }
  return out;
}

export function occasionsInWeek(settings, app, weekStart) {
  const end = addDays(weekStart, 6);
  const countries = new Set(app.audience_countries);
  return (settings.calendar || []).filter(
    (c) => c.date >= addDays(weekStart, -2) && c.date <= end && (countries.has('WORLDWIDE') || c.countries.some((x) => countries.has(x))),
  );
}

export function insightsSummary(appId) {
  const f = 'data/insights-summary.json';
  if (!existsSync(f)) return null;
  const all = JSON.parse(readFileSync(f, 'utf8'));
  return all[appId] || null;
}

export function buildPrompt({ app, settings, weekStart, plan, screenshots, occasions, insights }) {
  const total = Object.values(plan).reduce((a, b) => a + b, 0);
  const langNames = { ur: 'Urdu (Urdu script, not Roman)', en: 'English', ar: 'Arabic', hi: 'Hindi', bn: 'Bangla' };
  return `You are the social media writer for an Android app. Write ONE week of posts for our OWN accounts.

APP
- name: ${app.name}
- pitch: ${app.one_line_pitch}
- real features (use ONLY these, never invent features): ${app.key_features.map((f) => `\n  * ${f}`).join('')}
- audience countries: ${app.audience_countries.join(', ')}
- languages: ${app.languages.map((l) => `${l} = ${langNames[l] || l}`).join('; ')}
- tone: ${app.tone}
- suggested hashtags: ${app.hashtags.join(' ')}
${app.content_rules ? `- extra rules: ${app.content_rules}` : ''}

WEEK: Monday ${weekStart} to Sunday ${addDays(weekStart, 6)} (day 1 = Monday).
OCCASIONS THIS WEEK: ${occasions.length ? occasions.map((o) => `${o.date} ${o.name}`).join('; ') : 'none'}
${insights ? `LAST WEEK'S RESULTS (learn from them):\nBest: ${JSON.stringify(insights.top)}\nWorst: ${JSON.stringify(insights.bottom)}` : ''}

HOW MANY POSTS (exactly ${total}): ${Object.entries(plan).map(([p, n]) => `${p}: ${n}`).join(', ')}

POST TYPES — use a good mix: ${POST_TYPES.join(', ')}
- feature = one real feature and why it helps; how_to = short practical tip using the app; problem_solution = a real problem then how the app helps;
  carousel = 2-4 app screenshots telling a short story (instagram/facebook only); update = app news (only general "keep your app updated for the latest improvements" — no invented version numbers);
  question = a simple question for OUR followers to answer in comments (no giveaways); occasion = only if an occasion is listed above, a respectful greeting with a light link to the app.

RULES (very important)
- Honest only. NEVER: "#1", "best/top app", "guaranteed", "100%", download/user numbers, fake testimonials, invented features, asking for ratings or 5 stars, other brands' names or logos. Do not call listings "verified"; say they come from official sources.
- NO URLs in the caption (the Play link is added automatically). You may say "link in bio" for instagram.
- Adapt each post to its platform; never reuse the same caption. Facebook: friendly, 2-5 short lines + call to action. Instagram: hook first line, emojis ok, CTA "link in bio". Threads: short, conversational, max 350 characters. Telegram: clear update style, 2-6 lines. LinkedIn: professional.
- Caption length limits (caption + hashtags): ${Object.entries(CAPTION_LIMITS).map(([p, n]) => `${p} ${n - 120}`).join(', ')} characters.
- 3-8 hashtags per post, each like #Word (no spaces).
- Spread posts across the week; at most ${JSON.stringify(settings.daily_caps)} per platform per day.
- image_text: short headline for the image, max 45 characters, same language as the post. image_sub: optional sub-line max 60 characters.
- image_template, choose from: ${TEMPLATES.join(', ')} (hero/phone/split/update/carousel show a screenshot; tip/question/occasion are text cards). Vary them.
- screenshots available (pick by file name, same language folder if possible): ${JSON.stringify(screenshots)}

OUTPUT: strict JSON only, no markdown:
{"posts":[{"platform":"facebook","day":1,"type":"feature","language":"ur","caption":"...","hashtags":["#A","#B","#C"],"image_template":"hero","image_text":"...","image_sub":"...","screenshot":"en/01-home.jpg","screenshots":["en/01-home.jpg","en/03-all-jobs.jpg"]}]}
("screenshots" only for carousel; "screenshot" for templates that show one.)`;
}
