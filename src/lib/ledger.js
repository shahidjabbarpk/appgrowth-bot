// Run ledger (Part D): every task writes data/runs/<Riyadh date>/<task>.json
//   { task, date, runs: [{ status, counts, note, at, run, dry }] }   status: ok | partial | failed | skipped
// One file per task per day, so different workflows never edit the same file (no git conflicts).
// Also pings Healthchecks.io (HC_URL_<TASK>, free dead-man switch) and resolves/raises alerts.
import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { riyadhDate } from './time.js';
import { runUrl, alert, resolve, suggestFix } from './alerts.js';
import { log } from './log.js';

export const RUNS_DIR = 'data/runs';
export const STATUSES = ['ok', 'partial', 'failed', 'skipped'];
const envKey = (task) => `HC_URL_${String(task).toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`;

export function ledgerFile(task, date) { return `${RUNS_DIR}/${date}/${task}.json`; }

export function readDay(date) {
  const dir = `${RUNS_DIR}/${date}`;
  if (!existsSync(dir)) return {};
  return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))]));
}

// Latest status of a task on a day (worst of the day wins for failed; a later ok clears an earlier failure).
export const lastStatus = (entry) => entry?.runs?.at(-1)?.status;

export async function pingHealthcheck(task, status, { fetchImpl = fetch } = {}) {
  // Either one URL per task (HC_URL_<TASK>) or one project ping key (HC_PING_KEY) + slug = task id (auto-created).
  const key = process.env.HC_PING_KEY;
  const url = process.env[envKey(task)] || (key ? `https://hc-ping.com/${key}/${String(task).toLowerCase().replace(/[^a-z0-9-]+/g, '-')}` : '');
  if (!url || !/^https:\/\/hc-ping\.com\//.test(url)) return false;
  const suffix = status === 'failed' ? '/fail' : '';
  const create = key && !process.env[envKey(task)] ? '?create=1' : '';
  try { await fetchImpl(url + suffix + create, { method: 'POST', signal: AbortSignal.timeout(10000) }); return true; } catch { return false; }
}

// record({ task, status, counts, note, app, error, dry })
// failed/partial -> instant alert (deduped); ok -> recovery message for open alerts of this task.
export async function record({ task, status, counts = {}, note = '', app = '', error = '', dry = false }, { now = new Date(), notifyAlerts = true, send, fetchImpl } = {}) {
  if (!STATUSES.includes(status)) throw new Error(`bad status ${status}`);
  const date = riyadhDate(now);
  mkdirSync(`${RUNS_DIR}/${date}`, { recursive: true });
  const f = ledgerFile(task, date);
  const entry = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { task, date, runs: [] };
  entry.runs.push({ status, counts, note: String(note).slice(0, 300), at: now.toISOString(), run: runUrl(), dry: Boolean(dry) });
  entry.runs = entry.runs.slice(-24);
  writeFileSync(f, JSON.stringify(entry, null, 1) + '\n');
  if (!dry) await pingHealthcheck(task, status, fetchImpl ? { fetchImpl } : {});
  if (notifyAlerts) {
    if (status === 'failed' || status === 'partial') {
      await alert({ key: `task-${task}`, title: status === 'failed' ? `Kaam fail: ${task}` : `Kaam adhoora: ${task}`, app, error: error || note, fix: suggestFix(error || note) }, { now, ...(send ? { send } : {}) });
    } else if (status === 'ok') {
      await resolve(`task-${task}`, send ? { send } : {});
    }
  }
  log.info(`[ledger] ${task}: ${status} ${JSON.stringify(counts)}`);
  return entry;
}

// Two workflows may write the same ledger file at the same time (e.g. health.yml and weekly-maintenance
// both record "health"). On push conflict the runs of both sides are merged (by time, no duplicates).
export function mergeLedger(theirs, ours) {
  const seen = new Set();
  const runs = [...(theirs?.runs || []), ...(ours?.runs || [])]
    .filter((r) => { const k = `${r.at}|${r.status}|${r.run || ''}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return { ...(theirs || {}), ...(ours || {}), runs: runs.slice(-24) };
}
