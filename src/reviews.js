// Daily Google Play review replies (official Android Publisher API, service account).
//  4-5★: auto thank-you (Gemini, validated; fallback template).
//  1-3★: draft -> GitHub Issue when settings.review_approval, posted only after the label "approved"
//        or an owner/collaborator comment "/approve". Otherwise posted directly.
//  --weekly (workflow passes it on Monday's scheduled run): Telegram summary of repeated complaints.
//   node src/reviews.js [--app pakjob] [--dry-run] [--weekly]
// State: data/reviews-state/<app>.json { handled: { id: {stars,status,issue?,at} }, log: [{id,stars,topic,text,at}] }
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadSettings, loadApps } from './lib/config.js';
import { isDryRun, playServiceAccount } from './lib/env.js';
import { googleAccessToken } from './lib/google.js';
import { fetchJson } from './lib/http.js';
import { log } from './lib/log.js';
import { geminiJson } from './content/gemini.js';
import { notify } from './notify/telegram.js';
import { parseReview, fallbackThanks, replyProblems, replyPrompt, issueBody, draftFromIssue, complaintsText } from './lib/reviews.js';
import { record } from './lib/ledger.js';

const { values: args } = parseArgs({ options: { app: { type: 'string' }, 'dry-run': { type: 'boolean', default: false }, weekly: { type: 'boolean', default: false } } });
const settings = loadSettings();
const dry = args['dry-run'] || isDryRun(settings);
const maxChars = settings.reviews?.max_reply_chars ?? 350;
const supportEmail = settings.support_email;
const repo = settings.publish?.repo;
const apps = loadApps().filter((a) => (args.app ? a.id === args.app : a.status === 'live'));
const weekly = args.weekly;
const ghToken = process.env.GITHUB_TOKEN || (() => { try { return execFileSync('gh', ['auth', 'token']).toString().trim(); } catch { return ''; } })();

const gh = (path, opts = {}) => fetchJson(`https://api.github.com/repos/${repo}${path}`, {
  ...opts, headers: { Authorization: `Bearer ${ghToken}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', ...(opts.headers || {}) },
}, { label: 'github', retries: 2 });

const sa = playServiceAccount();
if (!sa) { log.error('PLAY_SERVICE_ACCOUNT_JSON missing'); process.exit(1); }
const token = await googleAccessToken(sa);
const AP = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const stats = { thanks: 0, drafts: 0, posted: 0, failed: 0 };

async function postReply(pkg, id, text) {
  if (dry) { log.info(`[dry] reply ${id}: ${text}`); return; }
  await fetchJson(`${AP}/${pkg}/reviews/${id}:reply`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ replyText: text }),
  }, { label: 'play-reply', retries: 2 });
}

for (const app of apps) {
  const file = `data/reviews-state/${app.id}.json`;
  const state = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { handled: {}, log: [] };
  const now = new Date().toISOString();

  // 1) Approved drafts from GitHub Issues
  if (settings.review_approval && ghToken) {
    const issues = await gh(`/issues?state=open&labels=review-reply,${encodeURIComponent(app.id)}&per_page=50`);
    for (const is of issues) {
      const id = (is.body.match(/Review id: `([^`]+)`/) || [])[1];
      if (!id || !state.handled[id]) continue;
      let ok = is.labels.some((l) => l.name === 'approved');
      if (!ok && is.comments) {
        const cs = await gh(`/issues/${is.number}/comments?per_page=50`);
        ok = cs.some((c) => /^\/approve\b/m.test(c.body) && ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(c.author_association));
      }
      if (!ok) continue;
      const text = draftFromIssue(is.body);
      const problems = replyProblems(text, { stars: state.handled[id].stars, maxChars, supportEmail });
      if (problems.length) {
        log.warn(`#${is.number} not posted: ${problems.join(', ')}`);
        if (!dry) await gh(`/issues/${is.number}/comments`, { method: 'POST', body: JSON.stringify({ body: `Not posted: ${problems.join(', ')}. Edit the draft and re-approve.` }) });
        if (!dry) await gh(`/issues/${is.number}/labels/approved`, { method: 'DELETE' }).catch(() => {});
        continue;
      }
      try {
        await postReply(app.package_name, id, text);
        stats.posted++;
        if (!dry) {
          state.handled[id] = { ...state.handled[id], status: 'replied', at: now };
          await gh(`/issues/${is.number}/comments`, { method: 'POST', body: JSON.stringify({ body: '✅ Reply posted on Google Play.' }) });
          await gh(`/issues/${is.number}`, { method: 'PATCH', body: JSON.stringify({ state: 'closed' }) });
        }
      } catch (e) { stats.failed++; log.error(`#${is.number} reply failed: ${e.message}`); }
    }
  }

  // 2) New reviews (Play returns reviews with text from the last 7 days)
  const res = await fetchJson(`${AP}/${app.package_name}/reviews?maxResults=100`, { headers: { Authorization: `Bearer ${token}` } }, { label: 'play-reviews' });
  const fresh = (res.reviews || []).map(parseReview).filter((r) => !r.replied && !state.handled[r.id]);
  log.info(`[${app.id}] ${res.reviews?.length || 0} recent reviews, ${fresh.length} new`);

  let drafts = {};
  if (fresh.length) {
    try {
      const out = await geminiJson(replyPrompt(fresh, { appName: app.name, features: app.key_features, supportEmail, maxChars }));
      for (const r of out.replies || []) drafts[r.id] = r;
    } catch (e) { log.warn(`Gemini replies failed: ${e.message}`); }
  }

  for (const r of fresh) {
    const d = drafts[r.id] || {};
    let text = String(d.reply || '').trim();
    let problems = replyProblems(text, { stars: r.stars, maxChars, supportEmail });
    if (r.stars >= 4 && problems.length) { text = fallbackThanks(r); problems = []; }
    state.log.push({ id: r.id, stars: r.stars, topic: String(d.topic || (r.stars >= 4 ? 'praise' : 'other')).slice(0, 30), text: r.text.slice(0, 200), at: r.at || now });
    try {
      if (r.stars >= 4 || !settings.review_approval) {
        if (problems.length) { log.warn(`[${app.id}] ${r.id} skipped: ${problems.join(', ')}`); state.log.pop(); continue; }
        await postReply(app.package_name, r.id, text);
        stats.thanks += r.stars >= 4 ? 1 : 0; stats.posted += r.stars >= 4 ? 0 : 1;
        if (!dry) state.handled[r.id] = { stars: r.stars, status: 'replied', at: now };
      } else {
        if (problems.length) text = `(Draft failed checks: ${problems.join(', ')} – please write the reply here. Include ${supportEmail}.)\n${text}`;
        const title = `Review reply: ${'★'.repeat(r.stars)} ${app.name} – ${r.text.slice(0, 50).replace(/\s+/g, ' ')}`;
        if (dry) { log.info(`[dry] issue "${title}"\n${issueBody(r, text, app.name)}`); continue; }
        const is = await gh('/issues', { method: 'POST', body: JSON.stringify({ title, body: issueBody(r, text, app.name), labels: ['review-reply', app.id] }) });
        state.handled[r.id] = { stars: r.stars, status: 'pending', issue: is.number, at: now };
        stats.drafts++;
      }
    } catch (e) { stats.failed++; state.log.pop(); log.error(`[${app.id}] ${r.id}: ${e.message}`); }
  }

  state.log = state.log.filter((e) => e.at >= new Date(Date.now() - 60 * 864e5).toISOString());
  if (!dry) { mkdirSync('data/reviews-state', { recursive: true }); writeFileSync(file, JSON.stringify(state, null, 1) + '\n'); }

  if (!dry && (stats.drafts || stats.failed)) await notify(`⭐ ${app.name} reviews: ${stats.thanks} thank-you posted, ${stats.posted} approved replies posted, ${stats.drafts} new drafts waiting (GitHub Issues), ${stats.failed} failed.`);
  if (weekly) await (dry ? (t) => log.info(t) : notify)(complaintsText(state.log, { app: app.name, sinceIso: new Date(Date.now() - 7 * 864e5).toISOString() }));
}
log.info(`Reviews done: ${JSON.stringify(stats)}${dry ? ' (DRY_RUN)' : ''}`);
await record({ task: 'reviews', dry, status: stats.failed ? (stats.thanks + stats.posted + stats.drafts ? 'partial' : 'failed') : 'ok', counts: stats, error: stats.failed ? `${stats.failed} review reply fail` : '' });
if (stats.failed) process.exit(1);
