// Weekly maintenance (Part C). Reads: data/health.json (from `npm run check`), GitHub workflow runs of the
// last 7 days, the run ledger, the post queue, workflow on/off state. Writes out/weekly-report.md + out/weekly.json.
// All OK -> Telegram "Weekly check: sab theek hai". Problems -> the workflow opens an Issue and alerts.
//   node src/maintenance.js --ci success|failure --audit success|failure [--no-notify]
import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { loadApps, loadSettings } from './lib/config.js';
import { RUNS_DIR, readDay } from './lib/ledger.js';
import { riyadhDate, addDays } from './lib/time.js';
import { queueProblems } from './lib/watchdog.js';
import { summarizeRuns, ledgerErrors, queueHoursNeeded, isoWeekLabel, weeklyReport } from './lib/maintenance.js';
import { notify } from './notify/telegram.js';
import { log } from './lib/log.js';

const { values: args } = parseArgs({ options: {
  ci: { type: 'string', default: 'unknown' }, audit: { type: 'string', default: 'unknown' },
  'no-notify': { type: 'boolean', default: false },
} });
const now = new Date();
const week = isoWeekLabel(now);
const settings = loadSettings();
const repo = process.env.GITHUB_REPOSITORY || settings.publish?.repo;
const tok = process.env.GITHUB_TOKEN || (() => { try { return execFileSync('gh', ['auth', 'token']).toString().trim(); } catch { return ''; } })();
const gh = async (path) => {
  const r = await fetch(`https://api.github.com/repos/${repo}${path}`, { headers: { Accept: 'application/vnd.github+json', ...(tok ? { Authorization: `Bearer ${tok}` } : {}) } });
  if (!r.ok) throw new Error(`GitHub API ${r.status} ${path}`);
  return r.json();
};

const checks = [
  { status: args.ci === 'success' ? 'ok' : 'fail', name: 'CI (lint + tests + smoke)', detail: args.ci },
  { status: args.audit === 'success' ? 'ok' : 'fail', name: 'npm audit (high)', detail: args.audit },
];
if (existsSync('data/health.json')) {
  const h = JSON.parse(readFileSync('data/health.json', 'utf8'));
  for (const r of h.results || []) checks.push({ status: r.status, name: `Health: ${r.name}`, detail: r.detail || '' });
} else checks.push({ status: 'fail', name: 'Health check', detail: 'data/health.json nahi bani' });

const warnings = [];
if (!process.env.THREADS_TOKEN_EXPIRES) warnings.push('Threads token ki expiry date maloom nahi (THREADS_TOKEN_EXPIRES secret set karein; token 60 din chalta hai)');
else {
  const days = Math.floor((Date.parse(process.env.THREADS_TOKEN_EXPIRES) - now) / 864e5);
  checks.push({ status: days > 10 ? 'ok' : 'fail', name: 'Threads token expiry', detail: `${days} din baqi` });
}

// GitHub runs, last 7 days
let workflows = [], disabled = [];
try {
  const since = new Date(now - 7 * 864e5).toISOString().slice(0, 10);
  const runs = [];
  for (let page = 1; page <= 5; page++) {
    const j = await gh(`/actions/runs?created=${encodeURIComponent(`>=${since}`)}&per_page=100&page=${page}`);
    runs.push(...(j.workflow_runs || []).filter((r) => r.status === 'completed'));
    if ((j.workflow_runs || []).length < 100) break;
  }
  workflows = summarizeRuns(runs);
  const wf = await gh('/actions/workflows?per_page=100');
  disabled = (wf.workflows || []).filter((w) => w.state !== 'active' && !/dynamic\//.test(w.path)).map((w) => `${w.name} (${w.state})`);
} catch (e) { checks.push({ status: 'fail', name: 'GitHub API', detail: e.message }); }

// Ledger, last 7 Riyadh days
const days = {};
const today = riyadhDate(now);
for (let i = 0; i < 7; i++) { const d = addDays(today, -i); if (existsSync(`${RUNS_DIR}/${d}`)) days[d] = readDay(d); }
const ledger = ledgerErrors(days);

// Queue must last until the next generator batch (+1 day)
const batches = ['content/queue'].filter(existsSync).flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`${d}/${f}`, 'utf8'))));
const hours = queueHoursNeeded(now);
const lastByApp = {};
for (const b of batches) for (const p of b.posts || []) if (p.status === 'scheduled') lastByApp[b.app] = Math.max(lastByApp[b.app] || 0, Date.parse(p.scheduled_at));
const queue = [
  ...queueProblems(batches, loadApps().filter((a) => a.status === 'live' && a.posts_per_week), now, 72),
].filter((q, i, a) => a.findIndex((x) => x.app === q.app) === i);
for (const a of loadApps().filter((x) => x.status === 'live' && x.posts_per_week)) {
  if (!queue.some((q) => q.app === a.id) && (lastByApp[a.id] || 0) < now.getTime() + (hours - 48) * 3600e3) warnings.push(`${a.id}: queue sirf ${Math.max(0, Math.round(((lastByApp[a.id] || 0) - now) / 3600e3))} ghante ki (generator Sunday ko naya batch banata hai)`);
}

const rep = weeklyReport({ week, checks, workflows, ledger, disabled, queue, warnings });
mkdirSync('out', { recursive: true });
writeFileSync('out/weekly-report.md', rep.md + '\n');
writeFileSync('out/weekly.json', JSON.stringify({ week, problems: rep.problems, warnings }, null, 2) + '\n');
log.info(rep.md);
if (!rep.problems.length && !args['no-notify']) await notify(rep.okText);
if (process.env.GITHUB_OUTPUT) writeFileSync(process.env.GITHUB_OUTPUT, `week=${week}\nproblems=${rep.problems.length}\n`, { flag: 'a' });
