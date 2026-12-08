// Publishes due posts from content/queue/*.json to their platforms.
//   node src/publish.js                 # everything due now (DRY_RUN decides real/fake)
//   node src/publish.js --id <post-id> --force [--file path]   # one post right now (test)
// State lives in the queue file itself (status/posted_at/url); finished files move to content/posted/.
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, readdirSync, renameSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { loadSettings, loadApps } from './lib/config.js';
import { isDryRun } from './lib/env.js';
import { log, redact } from './lib/log.js';
import { selectDue, isTerminal } from './lib/due.js';
import { PUBLISHERS, NEEDS_PUBLIC_URL } from './publishers/index.js';
import { notify } from './notify/telegram.js';
import { record } from './lib/ledger.js';

const { values: args } = parseArgs({
  options: {
    id: { type: 'string' },
    file: { type: 'string', multiple: true },
    force: { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
  },
});

const settings = loadSettings();
const apps = loadApps();
const dry = args['dry-run'] || isDryRun(settings);
const retries = settings.api.publish_retries ?? 3;
const maxAttempts = settings.publish?.max_attempts ?? 3;
const repo = process.env.GITHUB_REPOSITORY || settings.publish?.repo || 'shahidjabbarpk/appgrowth-bot';
const ref = process.env.PUBLISH_IMAGE_REF || 'main';

const QUEUE = 'content/queue';
const files = args.file?.length ? args.file
  : existsSync(QUEUE) ? readdirSync(QUEUE).filter((f) => f.endsWith('.json')).map((f) => join(QUEUE, f)) : [];
const batches = files.map((file) => ({ file, data: JSON.parse(readFileSync(file, 'utf8')), changed: false }));

if (args.force && !args.id) {
  log.error('--force needs --id <post-id>');
  process.exit(2);
}

const { due, missed, capped } = selectDue(batches, { settings, apps, onlyId: args.id, force: args.force });
log.info(`AppGrowth publish — ${dry ? 'DRY_RUN (nothing is posted)' : 'LIVE'} | files ${files.length} | due ${due.length} | over cap ${capped.length} | missed ${missed.length}`);
if (args.id && !due.length) log.warn(`post ${args.id} not found, not "scheduled", or not due (use --force)`);

const rawUrl = (p) => `https://raw.githubusercontent.com/${repo}/${ref}/${p}`;

async function publicOk(url) {
  try {
    const r = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(20000) });
    return r.ok;
  } catch { return false; }
}

const posted = [];
const failed = [];

for (const { batch, post } of due) {
  const imagePaths = post.images || [];
  const imageUrls = imagePaths.map(rawUrl);
  const where = `${post.id} (${post.platform})`;
  const missing = imagePaths.filter((p) => !existsSync(p));
  if (missing.length) log.warn(`${where}: image file missing locally: ${missing.join(', ')}`);

  if (dry) {
    log.info(`[dry] would post ${where} at ${post.scheduled_at} with ${imagePaths.length} image(s)`);
    continue;
  }

  try {
    if (missing.length && !NEEDS_PUBLIC_URL.has(post.platform)) throw new Error(`image file missing: ${missing[0]}`);
    if (NEEDS_PUBLIC_URL.has(post.platform)) {
      for (const u of imageUrls) if (!(await publicOk(u))) throw new Error(`image not public yet (merge/push first): ${u}`);
    }
    const r = await PUBLISHERS[post.platform].publish(post, { imagePaths, imageUrls, settings, retries });
    Object.assign(post, { status: 'posted', posted_at: new Date().toISOString(), remote_id: r.remote_id, url: r.url });
    delete post.last_error;
    posted.push(post);
    log.info(`✅ posted ${where} ${r.url || r.remote_id}`);
  } catch (e) {
    post.attempts = (post.attempts || 0) + 1;
    post.last_error = redact(e.message).slice(0, 300);
    if (post.attempts >= maxAttempts) post.status = 'failed';
    failed.push(post);
    log.error(`❌ ${where} attempt ${post.attempts}/${maxAttempts}: ${post.last_error}`);
  }
  batch.changed = true;
  // Save after EVERY post: if the run dies later (timeout, crash), a posted post is never posted twice.
  writeFileSync(batch.file, JSON.stringify(batch.data, null, 2) + '\n');
}

if (!dry) {
  for (const { batch, post } of missed) {
    post.status = 'missed';
    batch.changed = true;
    log.warn(`⏭ ${post.id} missed its slot (${post.scheduled_at}) — skipped, not posted late`);
  }
}

for (const b of batches) {
  if (!b.changed) continue;
  writeFileSync(b.file, JSON.stringify(b.data, null, 2) + '\n');
  if (b.file.startsWith(QUEUE) && b.data.posts.every(isTerminal)) {
    mkdirSync('content/posted', { recursive: true });
    renameSync(b.file, join('content/posted', basename(b.file)));
    log.info(`batch done -> content/posted/${basename(b.file)}`);
  }
}

if (!dry && (posted.length || failed.length || missed.length)) {
  const lines = [
    ...posted.map((p) => `✅ ${p.platform}: ${p.url || p.id}`),
    ...failed.map((p) => `❌ ${p.platform} ${p.id}: ${p.last_error}${p.status === 'failed' ? ' (gave up)' : ' (will retry)'}`),
    ...(missed.length ? [`⏭ ${missed.length} post(s) missed their time and were skipped`] : []),
  ];
  await notify(`Publish report\n${lines.join('\n')}`);
}

const gaveUp = failed.filter((p) => p.status === 'failed');
await record({ task: 'publish', dry, status: failed.length ? (posted.length ? 'partial' : 'failed') : missed.length ? 'partial' : 'ok',
  counts: { posted: posted.length, failed: failed.length, missed: missed.length }, error: [...failed.map((p) => `${p.platform} ${p.id}: ${p.last_error}`), ...(missed.length ? [`${missed.length} post(s) missed`] : [])].join('; ').slice(0, 400), note: gaveUp.length ? `${gaveUp.length} gave up` : '' });
process.exit(failed.length ? 1 : 0);
