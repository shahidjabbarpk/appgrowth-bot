// Weekly insights: metrics for our FB / Instagram / Threads posts of the last N days (official APIs).
// Writes data/insights.csv (upsert) + data/insights-summary.json (read by the next content batch)
// and sends a Telegram report.   node src/insights.js [--days 7] [--no-notify]
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadSettings } from './lib/config.js';
import { secret } from './lib/env.js';
import { log } from './lib/log.js';
import { fetchJson } from './lib/http.js';
import { postsToMeasure, fromFacebook, fromInstagram, fromThreads, score, mergeCsv, summarize, reportText } from './lib/insights.js';
import { notify } from './notify/telegram.js';
import { record } from './lib/ledger.js';

const { values: args } = parseArgs({ options: { days: { type: 'string', default: '7' }, 'no-notify': { type: 'boolean', default: false } } });
const settings = loadSettings();
const G = `https://graph.facebook.com/${settings.api.meta_graph_version}`;
const TH = `https://graph.threads.net/${settings.api.threads_version || 'v1.0'}`;
const since = new Date(Date.now() - Number(args.days) * 864e5).toISOString();

const readJsonDir = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))]) : []);
const batches = [...readJsonDir('content/queue'), ...readJsonDir('content/posted')].map(([, b]) => b);
const jobsStates = Object.fromEntries(readJsonDir('data/jobs-state'));
const posts = postsToMeasure({ batches, jobsStates, sinceIso: since });
log.info(`Measuring ${posts.length} posts since ${since.slice(0, 10)}`);

async function metrics(p) {
  const q = (u) => fetchJson(u, {}, { label: `insights-${p.platform}`, retries: 2 }).then((r) => r.data || []);
  if (p.platform === 'facebook') {
    const t = secret('META_PAGE_TOKEN', p.app);
    return fromFacebook(await q(`${G}/${p.post_id}/insights?metric=post_total_media_view_unique,post_media_view,post_clicks,post_reactions_by_type_total,post_activity_by_action_type&access_token=${t}`));
  }
  if (p.platform === 'instagram') {
    const t = secret('META_PAGE_TOKEN', p.app);
    return fromInstagram(await q(`${G}/${p.post_id}/insights?metric=reach,views,likes,comments,shares,saved&access_token=${t}`));
  }
  const t = secret('THREADS_TOKEN', p.app);
  return fromThreads(await q(`${TH}/${p.post_id}/insights?metric=views,likes,replies,reposts,quotes,shares&access_token=${t}`));
}

const rows = [];
let errors = 0;
const now = new Date().toISOString();
for (const p of posts) {
  try {
    const m = await metrics(p);
    rows.push({ ...p, ...m, score: score(m), collected_at: now });
  } catch (e) {
    errors++;
    log.warn(`[${p.app}/${p.platform}] ${p.post_id}: ${e.message}`);
  }
}

mkdirSync('data', { recursive: true });
const csvFile = 'data/insights.csv';
writeFileSync(csvFile, mergeCsv(existsSync(csvFile) ? readFileSync(csvFile, 'utf8') : '', rows));
const summary = summarize(rows);
const sumFile = 'data/insights-summary.json';
const old = existsSync(sumFile) ? JSON.parse(readFileSync(sumFile, 'utf8')) : {};
writeFileSync(sumFile, JSON.stringify({ ...old, ...summary }, null, 1) + '\n');

const text = reportText(summary, args.days) + (errors ? `\n⚠️ ${errors} post(s) ke numbers nahi mile (log dekhein).` : '') + (rows.length ? '' : '\n(Is hafte measure karne ke liye koi post nahi mili.)');
log.info(text);
if (!args['no-notify']) await notify(text);
await record({ task: 'insights', status: errors && !rows.length ? 'failed' : errors ? 'partial' : 'ok', counts: { posts: rows.length, errors }, error: errors ? `${errors} post(s) ke numbers nahi mile` : '' });
