// Daily PakJob tasks (Part A). Each mode writes a run-ledger record and alerts on problems.
//   node src/daily-tasks.js <mode> [--app pakjob] [--dry-run]
//   feed-check   source health (feed age, failing sources)          every 3h (jobs-post workflow)
//   digest       "Aaj ki nayi naukriyan" by city -> Telegram + FB     daily 20:00 PKT
//   backup       jobs/updates/papers/meta snapshot (gz, keep 14 days) daily
//   app-update   new Play production version -> announcement post    daily
//   manual       Telegram reminder with READY-TO-COPY texts           daily
//   comments     new comments on own FB/IG posts -> Telegram          daily (needs comment permissions)
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { loadSettings, getApp } from './lib/config.js';
import { isDryRun, secret } from './lib/env.js';
import { log } from './lib/log.js';
import { fetchJson } from './lib/http.js';
import { record, readDay } from './lib/ledger.js';
import { riyadhDate } from './lib/time.js';
import { jobsLink, dayAt } from './lib/jobs.js';
import { todaysJobs, digestText, manualTexts } from './lib/digest.js';
import { feedProblems } from './lib/feed.js';
import { PUBLISHERS } from './publishers/index.js';
import { notify } from './notify/telegram.js';
import { playClient } from './aso/play.js';

const { values: args, positionals } = parseArgs({ allowPositionals: true, options: { app: { type: 'string', default: 'pakjob' }, 'dry-run': { type: 'boolean', default: false } } });
const mode = positionals[0];
const settings = loadSettings();
const dry = args['dry-run'] || isDryRun(settings);
const app = getApp(args.app);
const feedCfg = app.jobs_feed;
const offsetH = feedCfg?.utc_offset_hours ?? 5;
const today = dayAt(offsetH);
const base = feedCfg ? feedCfg.url.replace(/jobs\.json$/, '') : '';
const getFeed = (name = 'jobs.json') => fetchJson(base + name, { cache: 'no-store' }, { label: `feed ${name}` });
const task = `${mode}-${app.id}`;
const done = (status, extra = {}) => record({ task, status, app: app.id, dry, ...extra });

async function post(platforms, text, kind) {
  const ok = [], bad = [];
  for (const platform of platforms) {
    if (!settings.platforms?.[platform]) continue;
    if (dry) { log.info(`[dry] ${platform}:\n${text}\n`); ok.push(platform); continue; }
    try {
      const r = await PUBLISHERS[platform].publish({ app: app.id, platform, raw_text: text, caption: text, hashtags: [], link: jobsLink(app.package_name, platform, kind), images: [] }, { imagePaths: [], imageUrls: [], settings, retries: 3 });
      ok.push(`${platform}:${r.remote_id}`);
    } catch (e) { bad.push(`${platform}: ${e.message}`); }
  }
  return { ok, bad };
}

const modes = {
  async 'feed-check'() {
    const [meta, feed] = await Promise.all([getFeed('meta.json'), getFeed('jobs.json')]);
    const p = feedProblems({ meta, feed, now: new Date(), maxAgeHours: feedCfg.max_age_hours ?? 6, knownBlocked: feedCfg.known_blocked_sources || [] });
    if (p.stale) return done('failed', { error: `Jobs feed ${p.ageHours} ghante purani hai (scraper nahi chala)`, counts: { jobs: feed.jobs?.length || 0 } });
    if (p.failing.length) return done('partial', { error: `Sources fail: ${p.failing.map((s) => `${s.name} (${s.error})`).join('; ')}`, counts: { jobs: feed.jobs?.length || 0 } });
    if (!feed.jobs?.length) return done('failed', { error: 'Feed mein 0 jobs' });
    return done('ok', { counts: { jobs: feed.jobs.length, blocked_known: p.blocked.length }, note: p.blocked.length ? `known blocked: ${p.blocked.join(', ')}` : '' });
  },

  async digest() {
    if (readDay(riyadhDate()) [task]?.runs?.some((r) => r.status === 'ok' && !r.dry)) return log.info('digest already posted today');
    const jobs = todaysJobs((await getFeed()).jobs || [], today);
    if (!jobs.length) return done('skipped', { note: 'aaj koi nayi job nahi' });
    const platforms = feedCfg.digest_platforms || ['telegram', 'facebook'];
    const texts = Object.fromEntries(platforms.map((p) => [p, digestText(jobs, { today, link: jobsLink(app.package_name, p, 'daily_digest') })]));
    const res = { ok: [], bad: [] };
    for (const p of platforms) { const r = await post([p], texts[p], 'daily_digest'); res.ok.push(...r.ok); res.bad.push(...r.bad); }
    return done(res.bad.length ? (res.ok.length ? 'partial' : 'failed') : 'ok', { counts: { jobs: jobs.length, posted: res.ok.length }, error: res.bad.join('; '), note: res.ok.join(', ') });
  },

  async backup() {
    const dir = `data/backups/${app.id}`;
    mkdirSync(dir, { recursive: true });
    const snap = {};
    for (const f of ['jobs.json', 'updates.json', 'papers.json', 'meta.json']) snap[f] = await getFeed(f).catch((e) => ({ error: e.message }));
    const n = snap['jobs.json']?.jobs?.length || 0;
    if (!n) return done('failed', { error: 'jobs.json khali ya nahi mila – backup nahi bana' });
    writeFileSync(`${dir}/${today}.json.gz`, gzipSync(JSON.stringify(snap)));
    const keep = feedCfg.backup_keep_days ?? 14;
    const old = readdirSync(dir).filter((f) => f.endsWith('.json.gz')).sort().slice(0, -keep);
    for (const f of old) unlinkSync(`${dir}/${f}`);
    return done('ok', { counts: { jobs: n, removed: old.length } });
  },

  async 'app-update'() {
    const play = await playClient();
    const track = await play.track(app.package_name, 'production');
    const rel = (track.releases || []).find((r) => r.status === 'completed') || track.releases?.[0];
    if (!rel) return done('skipped', { note: 'no production release' });
    const file = `data/app-update/${app.id}.json`;
    const st = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
    const version = rel.name || rel.versionCodes?.join(',');
    if (st?.version === version) return done('ok', { note: `same version ${version}` });
    mkdirSync('data/app-update', { recursive: true });
    if (!st) { if (!dry) writeFileSync(file, JSON.stringify({ version, seen_at: new Date().toISOString() }) + '\n'); return done('ok', { note: `seeded ${version}` }); }
    const notes = (rel.releaseNotes || []).find((n) => n.language.startsWith('en'))?.text || '';
    const platforms = ['telegram', 'facebook', 'threads'];
    const res = { ok: [], bad: [] };
    for (const p of platforms) {
      const link = jobsLink(app.package_name, p, 'app_update');
      const text = `🆕 ${app.name} ka naya update (${String(version).replace(/^\d+\s*\(|\)$/g, '')})${notes ? `\n\n${p === 'threads' ? notes.split('\n').slice(0, 3).join('\n') : notes}` : ''}\n\nPlay Store se update karein:\n${link}`;
      const r = await post([p], text.slice(0, p === 'threads' ? 500 : 3000), 'app_update'); res.ok.push(...r.ok); res.bad.push(...r.bad);
    }
    if (!dry) writeFileSync(file, JSON.stringify({ version, seen_at: new Date().toISOString(), announced: res.ok }) + '\n');
    return done(res.bad.length ? 'partial' : 'ok', { counts: { posted: res.ok.length }, error: res.bad.join('; '), note: `announced ${version}` });
  },

  async manual() {
    const jobs = todaysJobs((await getFeed()).jobs || [], today);
    const links = Object.fromEntries(['fb_groups', 'whatsapp', 'pinterest', 'quora'].map((k) => [k, jobsLink(app.package_name, k, 'manual')]));
    const imageUrl = `https://raw.githubusercontent.com/${settings.publish.repo}/main/assets/${app.id}/feature-graphic-1024x500.png`;
    const t = manualTexts(jobs, { today, links, imageUrl });
    const msgs = [
      `✋ Aaj ke haath wale kaam (${app.name}) – neeche ke texts copy karke paste karein:`,
      `1️⃣ Facebook Groups (apne join kiye hue job groups, group rules ke mutabiq, din mein kuch hi):\n\n${t.fb_groups}\n\n🖼 Image: ${imageUrl}`,
      `2️⃣ WhatsApp Channel:\n\n${t.whatsapp}`,
      `3️⃣ Pinterest pin:\n\n${t.pinterest}`,
      `4️⃣ ${t.quora}`,
    ];
    if (dry) { msgs.forEach((m) => log.info(m)); return done('ok', { dry: true, counts: { jobs: jobs.length } }); }
    for (const m of msgs) await notify(m);
    return done('ok', { counts: { jobs: jobs.length, messages: msgs.length } });
  },

  async comments() {
    const token = secret('META_PAGE_TOKEN', app.id);
    const G = `https://graph.facebook.com/${settings.api.meta_graph_version}`;
    const since = Math.floor(Date.now() / 1000) - 26 * 3600;
    const found = [];
    let noPerm = [];
    try {
      const posts = await fetchJson(`${G}/${secret('META_PAGE_ID', app.id)}/published_posts?fields=id,permalink_url,comments.since(${since}).limit(20){message,created_time}&limit=25&access_token=${token}`, {}, { label: 'fb-comments', retries: 1 });
      for (const p of posts.data || []) for (const c of p.comments?.data || []) found.push(`FB: "${String(c.message).slice(0, 150)}"\n${p.permalink_url}`);
    } catch (e) { if (/\(#10\)|\(#200\)|permission/i.test(e.message)) noPerm.push('Facebook (pages_read_user_content)'); else throw e; }
    try {
      const media = await fetchJson(`${G}/${secret('IG_USER_ID', app.id)}/media?fields=id,permalink,comments.limit(20){text,timestamp}&limit=20&access_token=${token}`, {}, { label: 'ig-comments', retries: 1 });
      for (const m of media.data || []) for (const c of m.comments?.data || []) if (Date.parse(c.timestamp) / 1000 >= since) found.push(`IG: "${String(c.text).slice(0, 150)}"\n${m.permalink}`);
    } catch (e) { if (/\(#10\)|\(#200\)|permission/i.test(e.message)) noPerm.push('Instagram (instagram_manage_comments)'); else throw e; }
    if (found.length && !dry) await notify(`💬 ${found.length} naye comments (apne posts par) – jawab dein:\n\n${found.slice(0, 15).join('\n\n')}`);
    if (noPerm.length === 2) return done('skipped', { note: `permission nahi: ${noPerm.join(', ')} – SETUP.md dekhein` });
    return done('ok', { counts: { comments: found.length }, note: noPerm.length ? `permission nahi: ${noPerm.join(', ')}` : '' });
  },
};

if (!modes[mode]) { console.error(`mode? ${Object.keys(modes).join(' | ')}`); process.exit(2); }
try {
  await modes[mode]();
} catch (e) {
  log.error(`${task}: ${e.message}`);
  await done('failed', { error: e.message });
  process.exit(1);
}
