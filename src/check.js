// npm run check — tests config, every token and quota, prints ✅ / ❌ / ➖ per item.
// ➖ = optional and switched off. Exit code 1 if anything is ❌.
import { writeFileSync, mkdirSync } from 'node:fs';
import { secret, playServiceAccount, isDryRun } from './lib/env.js';
import { log, redact } from './lib/log.js';
import { loadApps, loadSettings, liveApps, validateApps, validateSettings } from './lib/config.js';
import { googleAccessToken } from './lib/google.js';
import { record } from './lib/ledger.js';

const configOnly = process.argv.includes('--config-only');
const results = [];
const add = (status, name, detail = '') => results.push({ status, name, detail: redact(detail) });

async function getJson(url, headers = {}) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  let body;
  try { body = await res.json(); } catch { body = {}; }
  if (!res.ok) {
    const msg = body?.error?.message || body?.description || body?.message || `HTTP ${res.status}`;
    throw new Error(msg);
  }
  return body;
}

async function check(name, required, fn) {
  try {
    const detail = await fn();
    add('ok', name, detail || '');
  } catch (e) {
    if (e.code === 'MISSING' && !required) add('skip', name, e.message);
    else add('fail', name, e.message);
  }
}

function need(...names) {
  const missing = names.filter((n) => !secret(n));
  if (missing.length) {
    const e = new Error(`secret not set: ${missing.join(', ')}`);
    e.code = 'MISSING';
    throw e;
  }
  return names.map((n) => secret(n));
}

// ---------- config ----------
const settings = loadSettings();
const apps = loadApps();
const cfgErrs = [...validateSettings(settings), ...validateApps(apps)];
add(cfgErrs.length ? 'fail' : 'ok', 'Config files', cfgErrs.length ? cfgErrs.join('; ') : `${apps.length} apps, ${liveApps(apps).length} live`);
const todo = apps.filter((a) => a.package_name === 'TODO').map((a) => a.id);
if (todo.length) add('skip', 'Package names', `TODO for: ${todo.join(', ')} (planned apps, ok for now)`);
add('ok', 'Mode', `${isDryRun(settings) ? 'DRY_RUN (nothing is posted)' : 'LIVE posting'}, approval_mode=${settings.approval_mode}`);

if (!configOnly) {
  const p = settings.platforms;
  const graph = `https://graph.facebook.com/${settings.api.meta_graph_version}`;

  await check('Telegram bot', true, async () => {
    const [t] = need('TELEGRAM_BOT_TOKEN');
    const me = await getJson(`https://api.telegram.org/bot${t}/getMe`);
    return `@${me.result.username}`;
  });
  await check('Telegram private chat (notifications)', true, async () => {
    const [t, chat] = need('TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID');
    await getJson(`https://api.telegram.org/bot${t}/getChat?chat_id=${encodeURIComponent(chat)}`);
    return 'reachable';
  });
  if (p.telegram) await check('Telegram channel (bot is admin)', true, async () => {
    const [t, ch] = need('TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHANNEL_ID');
    const me = await getJson(`https://api.telegram.org/bot${t}/getMe`);
    const m = await getJson(`https://api.telegram.org/bot${t}/getChatMember?chat_id=${encodeURIComponent(ch)}&user_id=${me.result.id}`);
    if (!['administrator', 'creator'].includes(m.result.status)) throw new Error('bot is not admin of the channel');
    if (m.result.can_post_messages === false) throw new Error('bot admin but has no "Post messages" right');
    return 'bot is admin';
  });

  if (p.facebook) await check('Facebook Page token', true, async () => {
    const [id, tok] = need('META_PAGE_ID', 'META_PAGE_TOKEN');
    const page = await getJson(`${graph}/${id}?fields=name`, { authorization: `Bearer ${tok}` });
    return page.name;
  });
  if (p.instagram) await check('Instagram Business account', true, async () => {
    const [ig, tok] = need('IG_USER_ID', 'META_PAGE_TOKEN');
    const acc = await getJson(`${graph}/${ig}?fields=username`, { authorization: `Bearer ${tok}` });
    const lim = await getJson(`${graph}/${ig}/content_publishing_limit?fields=quota_usage,config`, { authorization: `Bearer ${tok}` });
    const q = lim.data?.[0];
    return `@${acc.username}, quota used ${q?.quota_usage ?? '?'}/${q?.config?.quota_total ?? '?'} (24h)`;
  });
  if (p.threads) await check('Threads token', true, async () => {
    const [tok] = need('THREADS_TOKEN', 'THREADS_USER_ID');
    const me = await getJson(`https://graph.threads.net/${settings.api.threads_version}/me?fields=username`, { authorization: `Bearer ${tok}` });
    return `@${me.username}`;
  });
  await check('LinkedIn token (optional)', !!p.linkedin, async () => {
    const [tok] = need('LINKEDIN_TOKEN', 'LINKEDIN_AUTHOR_URN');
    await getJson('https://api.linkedin.com/v2/userinfo', { authorization: `Bearer ${tok}` });
    const exp = secret('LINKEDIN_TOKEN_EXPIRES');
    if (!exp) return 'ok (set LINKEDIN_TOKEN_EXPIRES for expiry warnings)';
    const days = Math.floor((new Date(exp) - Date.now()) / 86400000);
    if (days < 0) throw new Error(`token expired on ${exp}`);
    if (days <= settings.linkedin_expiry_warn_days) throw new Error(`token expires in ${days} days — renew it`);
    return `expires in ${days} days`;
  });

  await check('Gemini API (free tier)', true, async () => {
    const [key, model] = need('GEMINI_API_KEY', 'GEMINI_MODEL');
    const m = await getJson(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model.replace(/^models\//, ''))}`, { 'x-goog-api-key': key });
    return m.displayName || model;
  });

  await check('Google Play service account', true, async () => {
    need('PLAY_SERVICE_ACCOUNT_JSON');
    const sa = playServiceAccount();
    const token = await googleAccessToken(sa);
    const lives = liveApps(apps);
    for (const a of lives) {
      await getJson(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${a.package_name}/reviews?maxResults=1`, { authorization: `Bearer ${token}` });
    }
    return `reviews readable for ${lives.map((a) => a.id).join(', ')}`;
  });
}

// ---------- print ----------
const icon = { ok: '✅', fail: '❌', skip: '➖' };
log.info('\nAppGrowth Bot — health check\n');
for (const r of results) log.info(`${icon[r.status]} ${r.name}${r.detail ? ` — ${r.detail}` : ''}`);
const failed = results.filter((r) => r.status === 'fail').length;
log.info(failed ? `\n${failed} item(s) need attention. SETUP.md dekhein.` : '\nSab theek hai.');

mkdirSync('data', { recursive: true });
writeFileSync('data/health.json', JSON.stringify({
  checked_at: new Date().toISOString(),
  results: results.map(({ status, name, detail }) => ({ status, name, detail })),
}, null, 2) + '\n');

if (!configOnly) await record({ task: 'health', status: failed ? 'failed' : 'ok', counts: { ok: results.filter((r) => r.status === 'ok').length, failed }, error: results.filter((r) => r.status === 'fail').map((r) => `${r.name}: ${r.detail || ''}`).join('; ').slice(0, 400) });
process.exit(failed ? 1 : 0);
