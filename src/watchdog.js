// Watchdog (Part D): compares config/tasks.yaml with today's run ledger and alerts at once for every
// task that is missing, failed or late. Also: post queue running low, and the 23:00 nightly summary.
//   node src/watchdog.js [--nightly] [--no-notify]
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { loadYaml, loadApps, loadSettings } from './lib/config.js';
import { readDay, lastStatus, record } from './lib/ledger.js';
import { alert, resolve } from './lib/alerts.js';
import { riyadhDate, riyadhHHMM, riyadhParts } from './lib/time.js';
import { notify } from './notify/telegram.js';
import { log } from './lib/log.js';
import { expectedToday, checkTasks, queueProblems, nightlyText } from './lib/watchdog.js';

const { values: args } = parseArgs({ options: { nightly: { type: 'boolean', default: false }, 'no-notify': { type: 'boolean', default: false } } });
const send = args['no-notify'] ? async (t) => log.info(t) : notify;
const now = new Date();
const today = riyadhDate(now);
const { tasks } = loadYaml('config/tasks.yaml');
const ledger = readDay(today);

// External tasks (other repos' workflows) are read from the GitHub API (read-only).
async function externalRuns(t) {
  const tok = process.env.GITHUB_TOKEN || (() => { try { return execFileSync('gh', ['auth', 'token']).toString().trim(); } catch { return ''; } })();
  const h = tok ? { Authorization: `Bearer ${tok}` } : {};
  const since = new Date(Date.parse(`${today}T00:00:00+03:00`)).toISOString();
  const r = await fetch(`https://api.github.com/repos/${t.repo}/actions/workflows/${t.workflow}/runs?created=${encodeURIComponent(`>=${since}`)}&per_page=30`, { headers: { ...h, Accept: 'application/vnd.github+json' } });
  if (!r.ok) return { runs: [{ status: 'skipped', note: `GitHub API ${r.status} – check nahi ho saka` }] };
  const j = await r.json();
  return { runs: (j.workflow_runs || []).filter((x) => x.status === 'completed').reverse().map((x) => ({ status: x.conclusion === 'success' ? 'ok' : 'failed', at: x.updated_at, run: x.html_url })) };
}

for (const t of tasks) if (t.external && expectedToday(t, now)) ledger[t.id] = await externalRuns(t).catch(() => undefined);

// queue: posts scheduled in the next 72h per live app
const batches = ['content/queue'].filter(existsSync).flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${d}/${f}`, 'utf8'))));
const qProblems = queueProblems(batches, loadApps().filter((a) => a.status === 'live' && a.posts_per_week), now, loadSettings().watchdog?.queue_hours ?? 72);

if (args.nightly) {
  await send(nightlyText({ tasks, ledger, now, queueProblems: qProblems }));
  await record({ task: 'watchdog-nightly', status: 'ok' }, { notifyAlerts: false });
  process.exit(0);
}

const wd = loadSettings().watchdog || {};
const problems = checkTasks(tasks.filter((t) => !t.manual), ledger, now).filter((p) => {
  // a task may have its own start_date (newly added tasks): no "missing" alert before it
  const start = tasks.find((t) => t.id === p.id)?.start_date || wd.start_date;
  return p.kind !== 'missing' || !start || today >= start;
});
for (const p of problems) {
  await alert({ key: `watchdog-${p.id}`, title: p.kind === 'missing' ? `Aaj ye kaam nahi hua: ${p.title}` : `Ye kaam fail hai: ${p.title}`, app: p.app, error: p.note || `${p.kind} (due ${p.due_by} Riyadh, ab ${riyadhHHMM(now)})`, fix: p.kind === 'missing' ? `Actions mein "${p.workflow}" ka run dekhein; schedule band to nahi? Manual Run bhi kar sakte hain.` : 'Run ka log kholein (link upar ledger mein).' }, { send });
}
for (const t of tasks.filter((x) => !x.manual)) if (!problems.some((p) => p.id === t.id) && ['ok', 'skipped'].includes(lastStatus(ledger[t.id]))) await resolve(`watchdog-${t.id}`, { send });
for (const q of qProblems) await alert({ key: `queue-${q.app}`, title: `Post queue khatam ho rahi hai (${q.app})`, app: q.app, error: q.note, fix: 'GitHub par "Posts" wala PR merge karein ya Actions → generate-content → Run.' }, { send });
if (!qProblems.length) for (const a of loadApps().filter((x) => x.status === 'live')) await resolve(`queue-${a.id}`, { send });

log.info(`watchdog ${today} ${riyadhHHMM(now)} (dow ${riyadhParts(now).dow}): ${problems.length} task problems, ${qProblems.length} queue problems`);
await record({ task: 'watchdog', status: 'ok', counts: { problems: problems.length, queue: qProblems.length } }, { notifyAlerts: false });
