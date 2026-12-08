// Posts to the app's own Blogger blog via the official Blogger API v3.
// roundup_days: open-jobs roundup from jobs_feed. guide_days: Gemini guide (checked, Play CTA only).
//   node src/blogger-post.js [--app pakjob] [--kind roundup|guide] [--dry-run]
// State: data/blogger-state/<app>.json { posts: [{ day, kind, title, url }] }  (one post per day max)
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadSettings, loadApps } from './lib/config.js';
import { isDryRun, secret } from './lib/env.js';
import { log, maskSecret } from './lib/log.js';
import { fetchJson } from './lib/http.js';
import { roundupPost, checkGuide, guidePrompt, cta, DISCLAIMER, localDay } from './lib/blogger.js';
import { geminiJson } from './content/gemini.js';
import { notify } from './notify/telegram.js';
import { record } from './lib/ledger.js';

const { values: args } = parseArgs({ options: { app: { type: 'string' }, kind: { type: 'string' }, 'dry-run': { type: 'boolean', default: false } } });
const dry = args['dry-run'] || isDryRun(loadSettings());
const apps = loadApps().filter((a) => a.blogger && (args.app ? a.id === args.app : a.status === 'live'));
let failed = false;

async function accessToken() {
  const r = await fetchJson('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: secret('BLOGGER_CLIENT_ID'), client_secret: secret('BLOGGER_CLIENT_SECRET'),
      refresh_token: secret('BLOGGER_REFRESH_TOKEN'), grant_type: 'refresh_token',
    }),
  }, { label: 'google-token' });
  maskSecret(r.access_token);
  return r.access_token;
}

for (const app of apps) {
  const cfg = app.blogger;
  const offsetH = app.jobs_feed?.utc_offset_hours ?? 5;
  const { dow, day } = localDay(offsetH);
  const kind = args.kind || (cfg.roundup_days?.includes(dow) ? 'roundup' : cfg.guide_days?.includes(dow) ? 'guide' : null);
  const file = `data/blogger-state/${app.id}.json`;
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { posts: [] };
  if (!kind) { log.info(`[${app.id}] no Blogger post scheduled today (dow ${dow})`); continue; }
  if (!args.kind && state.posts.some((p) => p.day === day)) { log.info(`[${app.id}] already posted on Blogger today`); continue; }

  try {
    let post;
    if (kind === 'roundup') {
      if (!app.jobs_feed) throw new Error('roundup needs jobs_feed');
      const feed = await fetchJson(app.jobs_feed.url, { cache: 'no-store' }, { label: 'jobs-feed' });
      post = roundupPost(feed.jobs || [], { today: day, pkg: app.package_name });
      if (!post) { log.info(`[${app.id}] no open jobs, skip roundup`); continue; }
    } else {
      const usedTitles = state.posts.map((p) => p.title);
      const lang = state.posts.filter((p) => p.kind === 'guide').length % 2 ? 'en' : 'ur-roman';
      let problems = [];
      for (let i = 0; i < 2 && !post; i++) {
        const r = checkGuide(await geminiJson(guidePrompt({ usedTitles, lang })), { usedTitles });
        if (r.problems.length) { problems = r.problems; log.warn(`[${app.id}] guide rejected: ${problems.join(', ')}`); } else post = r.post;
      }
      if (!post) throw new Error(`Gemini guide rejected twice: ${problems.join(', ')}`);
      post.html = `${post.html}\n${cta(app.package_name, 'guide')}\n${DISCLAIMER}`;
    }

    if (dry) {
      mkdirSync('out', { recursive: true });
      writeFileSync(`out/blogger-${app.id}-${kind}.html`, `<h1>${post.title}</h1>\n${post.html}`);
      log.info(`[${app.id}] DRY_RUN ${kind}: "${post.title}" -> out/blogger-${app.id}-${kind}.html`);
      continue;
    }
    const token = await accessToken();
    const res = await fetchJson(`https://www.googleapis.com/blogger/v3/blogs/${cfg.blog_id}/posts/`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: post.title, content: post.html, labels: post.labels }),
    }, { label: 'blogger', retries: 1 });
    state.posts.push({ day, kind, title: post.title, url: res.url });
    state.posts = state.posts.slice(-200);
    mkdirSync('data/blogger-state', { recursive: true });
    writeFileSync(file, JSON.stringify(state, null, 1) + '\n');
    log.info(`[${app.id}] Blogger ${kind} posted: ${res.url}`);
    await notify(`📝 Blogger (${app.id}) ${kind}: ${post.title}\n${res.url}`);
  } catch (e) {
    failed = true;
    log.error(`[${app.id}] Blogger ${kind} failed: ${e.message}`);
  }
}
await record({ task: 'blogger', dry, status: failed ? 'failed' : 'ok', error: failed ? 'Blogger post fail (log dekhein)' : '' });
if (failed) process.exit(1);
