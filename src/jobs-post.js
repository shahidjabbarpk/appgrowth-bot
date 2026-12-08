// Posts every NEW job (and a "last date soon" reminder) from an app's own jobs feed
// to its own channels. One digest per platform per run, within daily_max.
//   node src/jobs-post.js [--app pakjob] [--dry-run]
// State: data/jobs-state/<app>.json  { <platform>: { posted, reminded }, log: [{ day, platform }] }
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadSettings, loadApps } from './lib/config.js';
import { isDryRun } from './lib/env.js';
import { log } from './lib/log.js';
import { pickJobs, jobsText, jobsLink, dayAt } from './lib/jobs.js';
import { PUBLISHERS } from './publishers/index.js';
import { record } from './lib/ledger.js';

const { values: args } = parseArgs({ options: { app: { type: 'string' }, 'dry-run': { type: 'boolean', default: false } } });
const settings = loadSettings();
const dry = args['dry-run'] || isDryRun(settings);
const apps = loadApps().filter((a) => a.jobs_feed && (args.app ? a.id === args.app : a.status === 'live'));
let failures = 0;
const errors = [];

for (const app of apps) {
  const cfg = app.jobs_feed;
  const offsetH = cfg.utc_offset_hours ?? 5;
  const file = `data/jobs-state/${app.id}.json`;
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { log: [] };
  const feed = await (await fetch(cfg.url, { cache: 'no-store', signal: AbortSignal.timeout(30000) })).json();
  const jobs = feed.jobs || [];
  const today = dayAt(offsetH);
  state.log = (state.log || []).filter((l) => l.day >= dayAt(offsetH, -7));
  log.info(`[${app.id}] jobs feed: ${jobs.length} jobs (updated ${feed.updatedAt || '?'}) | ${dry ? 'DRY_RUN' : 'LIVE'}`);

  for (const platform of cfg.platforms || []) {
    if (!settings.platforms?.[platform]) continue;
    const st = state[platform] || { posted: [], reminded: [] };
    if (!state[platform]) {
      // first run on this platform: everything older than 24h counts as already posted
      st.posted = jobs.filter((j) => !j.firstSeen || Date.parse(j.firstSeen) < Date.now() - 86400e3).map((j) => j.id);
      log.info(`[${app.id}/${platform}] first run: seeded ${st.posted.length} older jobs as posted`);
    }
    const sel = pickJobs(jobs, st, { offsetH });
    st.posted = [...new Set([...st.posted, ...sel.stale.map((j) => j.id)])];
    const usedToday = state.log.filter((l) => l.day === today && l.platform === platform).length;
    const cap = cfg.daily_max?.[platform] ?? 3;

    if (!sel.fresh.length && !sel.remind.length) {
      log.info(`[${app.id}/${platform}] nothing new`);
    } else if (usedToday >= cap) {
      log.info(`[${app.id}/${platform}] daily max ${cap} reached — ${sel.fresh.length} new wait for tomorrow`);
    } else {
      const kind = sel.fresh.length ? 'new_job' : 'last_date';
      const text = jobsText(sel, { platform, link: jobsLink(app.package_name, platform, kind), max: cfg.max_jobs_per_post ?? 8 });
      if (dry) {
        log.info(`[dry] ${platform}: would post ${sel.fresh.length} new + ${sel.remind.length} reminders (${text.length} chars)\n${text}\n`);
      } else {
        try {
          const post = { app: app.id, platform, raw_text: text, caption: text, hashtags: [], link: jobsLink(app.package_name, platform, kind), images: [] };
          const r = await PUBLISHERS[platform].publish(post, { imagePaths: [], imageUrls: [], settings, retries: settings.api.publish_retries ?? 3 });
          st.posted.push(...sel.fresh.map((j) => j.id));
          st.reminded.push(...sel.remind.map((j) => j.id));
          state.log.push({ day: today, platform, kind, remote_id: r.remote_id, url: r.url, posted_at: new Date().toISOString() });
          log.info(`✅ [${app.id}/${platform}] ${sel.fresh.length} new + ${sel.remind.length} reminders ${r.url || r.remote_id}`);
          state[platform] = st;
          mkdirSync('data/jobs-state', { recursive: true });
          writeFileSync(file, JSON.stringify(state) + '\n'); // save at once: a later crash must not re-post
        } catch (e) {
          failures++;
          errors.push(`${app.id}/${platform}: ${e.message}`);
          log.error(`❌ [${app.id}/${platform}] ${e.message}`);
        }
      }
    }
    st.posted = st.posted.slice(-5000);
    st.reminded = st.reminded.slice(-5000);
    state[platform] = st;
  }

  if (!dry) {
    mkdirSync('data/jobs-state', { recursive: true });
    writeFileSync(file, JSON.stringify(state) + '\n');
  }
}

await record({ task: 'jobs-post', dry, status: failures ? 'partial' : 'ok', counts: { failures }, error: errors.join('; ').slice(0, 400) });
process.exit(failures ? 1 : 0);
