// Monthly ASO research for one app: current listing (Play API, read-only), keyword suggestions +
// competitor search + our rank (google-play-scraper, read-only, rate-limited, cached per day),
// Gemini proposal validated against limits + Play metadata policy.
// Writes aso/<app>/{rankings.csv, report-YYYY-MM.md, proposed.json}. The workflow opens the PR.
//   node src/aso/research.js --app pakjob [--no-gemini]
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import gplay from 'google-play-scraper';
import { loadSettings, getApp } from '../lib/config.js';
import { log } from '../lib/log.js';
import { geminiJson } from '../content/gemini.js';
import { playClient } from './play.js';
import { splitFull, joinFull, listingProblems, rankingsCsv, previousRanks, reportMd } from '../lib/aso.js';
import { record } from '../lib/ledger.js';

const { values: args } = parseArgs({ options: { app: { type: 'string', default: 'pakjob' }, 'no-gemini': { type: 'boolean', default: false } } });
const settings = loadSettings();
const lim = settings.aso;
const app = getApp(args.app);
const cfg = app.aso || {};
const country = cfg.country || 'pk';
const dir = `aso/${app.id}`;
mkdirSync(`${dir}/cache`, { recursive: true });
const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);

// ---- scraper with request budget + delay + per-day cache ----
const cacheFile = `${dir}/cache/${today}.json`;
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
let requests = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function scrape(key, fn) {
  if (cache[key]) return cache[key];
  if (requests >= lim.max_requests_per_run) { log.warn(`request budget reached, skip ${key}`); return null; }
  const [a, b] = lim.delay_seconds;
  if (requests) await sleep((a + Math.random() * (b - a)) * 1000);
  requests++;
  try { cache[key] = await fn(); } catch (e) { log.warn(`${key}: ${e.message}`); return null; }
  writeFileSync(cacheFile, JSON.stringify(cache));
  return cache[key];
}

const suggestions = new Set();
for (const s of cfg.seeds || []) for (const x of (await scrape(`suggest:${s}`, () => gplay.suggest({ term: s, country, lang: 'en' }))) || []) suggestions.add(x);

const ranks = [];
const competitors = new Map();
for (const k of cfg.track || []) {
  const res = (await scrape(`search:${k}`, () => gplay.search({ term: k, country, lang: 'en', num: 50 }).then((r) => r.map((a) => ({ appId: a.appId, title: a.title, developer: a.developer, score: a.score }))))) || [];
  const i = res.findIndex((a) => a.appId === app.package_name);
  ranks.push({ date: today, country, keyword: k, rank: i >= 0 ? i + 1 : 0 });
  for (const a of res.slice(0, 5)) if (a.appId !== app.package_name) {
    const c = competitors.get(a.appId) || { ...a, hits: 0 };
    c.hits++;
    competitors.set(a.appId, c);
  }
}
const topComp = [...competitors.values()].sort((a, b) => b.hits - a.hits).slice(0, 6);
for (const c of topComp.slice(0, 4)) {
  const d = await scrape(`app:${c.appId}`, () => gplay.app({ appId: c.appId, country, lang: 'en' }).then((x) => ({ summary: x.summary, installs: x.installs })));
  if (d) Object.assign(c, d);
}
log.info(`scraper requests: ${requests} (budget ${lim.max_requests_per_run})`);

const rankFile = `${dir}/rankings.csv`;
const oldCsv = existsSync(rankFile) ? readFileSync(rankFile, 'utf8') : '';
const prev = previousRanks(oldCsv, today);
writeFileSync(rankFile, rankingsCsv(oldCsv, ranks));

// ---- current listing + proposal ----
const play = await playClient();
const current = await play.listings(app.package_name);
const competitorNames = [...new Set(topComp.flatMap((c) => [c.developer, c.title.split(/[:\-–|]/)[0].trim()]).filter((n) => n && !/^(govt|pakistan|jobs?|government|sarkari)/i.test(n)))];
const keep = { lockTitle: cfg.lock_title, keepCompliance: cfg.keep_compliance_block, limits: lim, competitorNames };

let extras = {};
const proposed = JSON.parse(JSON.stringify(current));
const problems = {};
if (!args['no-gemini']) {
  const bodies = Object.fromEntries(Object.entries(current).map(([lang, l]) => [lang, { title: l.title, shortDescription: l.shortDescription, body: splitFull(l.fullDescription).body }]));
  const prompt = `You are an App Store Optimization writer for the Android app "${app.name}" (Google Play, audience: ${app.audience_countries.join(', ')}).
Real features (use only these; do not invent): ${app.key_features.join('; ')}.
What people search on Play (suggestions): ${[...suggestions].join(', ')}.
Our ranks: ${ranks.map((r) => `${r.keyword}=${r.rank || '>50'}`).join(', ')}.
Competitor titles (for keyword ideas only, NEVER mention them): ${topComp.map((c) => c.title).join(' | ')}.
CURRENT listing per language (JSON): ${JSON.stringify(bodies)}
Improve the listing for search, per language, in the SAME language/script as the current one:
- title: ${cfg.lock_title ? 'KEEP EXACTLY the current title (locked).' : `max ${lim.title_max} chars, no emoji, no ALL CAPS, no best/#1/top/free/official.`}
- shortDescription: max ${lim.short_description_max} chars, natural, main keywords, no best/#1/top/free/official claims.
- body: the marketing part of the full description only (sections with features). Max 2600 chars. Keep EVERY feature and fact from the current body (do not drop sections or features, do not invent new ones); use keywords naturally (never repeat a word more than 6 times); no claims like best/#1/guaranteed/verified/official app; no testimonials; no other apps' names; no links (links are added separately).
Also: screenshot_captions (5 short English captions), feature_graphic_text (max 40 chars), notes (2-4 sentences in Roman Urdu: what changed and why).
Return JSON: {"listings": {"<lang>": {"title": "...", "shortDescription": "...", "body": "..."}}, "screenshot_captions": [], "feature_graphic_text": "", "notes": ""}`;
  try {
    const out = await geminiJson(prompt);
    extras = { screenshot_captions: out.screenshot_captions, feature_graphic_text: out.feature_graphic_text, notes: out.notes };
    for (const [lang, cur] of Object.entries(current)) {
      const g = out.listings?.[lang];
      if (!g) continue;
      const parts = splitFull(cur.fullDescription);
      const cand = { title: cfg.lock_title ? cur.title : String(g.title || '').trim(), shortDescription: String(g.shortDescription || '').trim(), fullDescription: joinFull({ ...parts, body: String(g.body || '').trim() }) };
      const p = listingProblems(cand, { ...keep, current: cur });
      if (p.length) problems[lang] = p; else proposed[lang] = cand;
    }
  } catch (e) { log.warn(`Gemini ASO proposal failed: ${e.message}`); extras.notes = `Gemini proposal nahi ban saka (${e.message.slice(0, 120)}). Sirf research/ranking update hai.`; }
}

const changed = Object.keys(current).filter((l) => JSON.stringify(current[l]) !== JSON.stringify(proposed[l]));
writeFileSync(`${dir}/proposed.json`, JSON.stringify({ app: app.id, package: app.package_name, month, created_at: new Date().toISOString(), base: current, listings: proposed, changed }, null, 1) + '\n');
writeFileSync(`${dir}/report-${month}.md`, reportMd({ app, month, ranks, prev, suggestions: [...suggestions], competitors: topComp, current, proposed, problems, extras }));
await record({ task: 'aso-research', status: Object.keys(problems).length ? 'partial' : 'ok', counts: { scraper_requests: requests, changed: changed.length }, error: Object.keys(problems).length ? `policy check fail: ${Object.keys(problems).join(', ')}` : '' });
log.info(`ASO ${app.id} ${month}: changed languages = ${changed.join(', ') || 'none'}; problems = ${JSON.stringify(problems)}`);
