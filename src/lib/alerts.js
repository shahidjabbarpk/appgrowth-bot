// Instant Telegram alerts with dedupe + recovery + RED escalation (Part D).
// State per alert key in data/alerts/<key>.json (one file per key = no git conflicts between workflows):
//   { key, first_at, last_sent, count, days: [YYYY-MM-DD], open: true }
// Rules: first occurrence sent at once; same key again at most every 6 hours; "theek ho gaya" on recovery;
// failing on 3 consecutive days -> 🔴 RED. Messages never contain secrets (notify() redacts).
import { existsSync, readFileSync, writeFileSync, mkdirSync, unlinkSync, readdirSync } from 'node:fs';
import { notify } from '../notify/telegram.js';
import { riyadhDate } from './time.js';

export const ALERT_DIR = 'data/alerts';
const REPEAT_MS = 6 * 3600e3;
const safeKey = (k) => String(k).toLowerCase().replace(/[^a-z0-9._-]+/g, '-').slice(0, 80);
const file = (k) => `${ALERT_DIR}/${safeKey(k)}.json`;

export const runUrl = () => (process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL || 'https://github.com'}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : '');

const prevDay = (d) => new Date(Date.parse(`${d}T12:00:00Z`) - 864e5).toISOString().slice(0, 10);
export function consecutiveDays(days, today) {
  let n = 0;
  for (let d = today; days.includes(d); d = prevDay(d)) n++;
  return n;
}

// Pure decision: should we send now, and is it RED?
export function decide(state, { now = new Date() } = {}) {
  const today = riyadhDate(now);
  const s = state ? { ...state, days: [...(state.days || [])] } : { first_at: now.toISOString(), count: 0, days: [] };
  if (!s.days.includes(today)) s.days.push(today);
  s.days = s.days.slice(-10);
  s.count = (s.count || 0) + 1;
  const send = !state || !state.open || !state.last_sent || now - new Date(state.last_sent) >= REPEAT_MS;
  const red = consecutiveDays(s.days, today) >= 3;
  if (send) s.last_sent = now.toISOString();
  s.open = true;
  return { send, red, state: s };
}

export function formatAlert({ title, app, step, error, fix, link, red, repeat }) {
  return [
    `${red ? '🔴 RED – 3 din se fail' : '🚨'} ${title}${repeat ? ` (dobara, ${repeat}x)` : ''}`,
    app ? `📱 App: ${app}` : '',
    step ? `🔧 Step: ${step}` : '',
    error ? `❗ Error: ${String(error).replace(/\s+/g, ' ').slice(0, 300)}` : '',
    fix ? `💡 Hal: ${fix}` : '',
    link ? `🔗 ${link}` : '',
  ].filter(Boolean).join('\n');
}

// alert({ key, title, app, step, error, fix }) -> { sent, red }
export async function alert(a, { now = new Date(), send = notify } = {}) {
  mkdirSync(ALERT_DIR, { recursive: true });
  const f = file(a.key);
  const old = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null;
  const d = decide(old, { now });
  writeFileSync(f, JSON.stringify({ key: a.key, title: a.title, ...d.state }, null, 1) + '\n');
  if (d.send) await send(formatAlert({ ...a, link: a.link ?? runUrl(), red: d.red, repeat: d.state.count > 1 ? d.state.count : 0 }));
  return { sent: d.send, red: d.red };
}

// Call when a task succeeds: sends "theek ho gaya" once for every open alert whose key starts with prefix.
export async function resolve(prefix, { send = notify } = {}) {
  if (!existsSync(ALERT_DIR)) return 0;
  let n = 0;
  for (const f of readdirSync(ALERT_DIR)) {
    if (!f.startsWith(safeKey(prefix))) continue;
    const s = JSON.parse(readFileSync(`${ALERT_DIR}/${f}`, 'utf8'));
    unlinkSync(`${ALERT_DIR}/${f}`);
    if (s.open) { n++; await send(`✅ Theek ho gaya: ${s.title || s.key}`); }
  }
  return n;
}

// Short Roman Urdu fix suggestion from an error message.
export function suggestFix(err = '') {
  const e = String(err);
  if (/OAuthException|code\W+190|Session has expired|access token/i.test(e)) return 'Meta/Threads token expire ho gaya – SETUP.md ke mutabiq naya token bana kar GitHub Secret update karein.';
  if (/invalid_grant|refresh token/i.test(e)) return 'Google login (refresh token) khatam – `npm run auth:blogger` dobara chalayein.';
  if (/quota|429|RESOURCE_EXHAUSTED|rate.?limit/i.test(e)) return 'Free quota/limit khatam – kal khud theek ho jayega; bar bar ho to schedule kam karein.';
  if (/ENOTFOUND|ETIMEDOUT|ECONNRESET|fetch failed|50[0-4]/i.test(e)) return 'Network/server masla – agla run khud try karega.';
  if (/not set|missing|undefined secret/i.test(e)) return 'Koi GitHub Secret missing hai – Settings → Secrets check karein.';
  if (/permission|403|\(#10\)|\(#200\)/i.test(e)) return 'Permission nahi – token ke scopes / Play Console user permissions check karein.';
  if (/push|rebase|conflict/i.test(e)) return 'Git push takrao – agla run khud theek kar dega.';
  return 'Run ka log kholein; samajh na aaye to Claude Code mein /fix-bugs chalayein.';
}
