// Pure watchdog logic (testable): which tasks are due today, what is missing/failed, queue health, nightly text.
import { riyadhParts, riyadhHHMM } from './time.js';

// task.every: daily | weekly (days: [0-6], 0=Sun, Riyadh) | monthly (dom: 1-28)
export function expectedToday(t, now = new Date()) {
  const p = riyadhParts(now);
  if (t.every === 'weekly') return (t.days || [0]).includes(p.dow);
  if (t.every === 'monthly') return p.d === (t.dom || 1);
  return t.every === 'daily';
}

export function checkTasks(tasks, ledger, now = new Date()) {
  const hhmm = riyadhHHMM(now);
  const out = [];
  for (const t of tasks) {
    if (!expectedToday(t, now) || (t.due_by && t.due_by > hhmm)) continue;
    const e = ledger[t.id];
    const runs = e?.runs || [];
    const last = runs.at(-1);
    if (!last) out.push({ ...t, kind: 'missing' });
    else if (last.status === 'failed') out.push({ ...t, kind: 'failed', note: last.note });
    else if (t.min_runs && runs.filter((r) => r.status !== 'failed').length < t.min_runs && t.min_runs_by && t.min_runs_by <= hhmm) out.push({ ...t, kind: 'missing', note: `sirf ${runs.length}/${t.min_runs} runs` });
  }
  return out;
}

export function queueProblems(batches, liveApps, now = new Date(), hours = 72) {
  const end = now.getTime() + hours * 3600e3;
  const out = [];
  for (const a of liveApps) {
    const n = batches.filter((b) => b.app === a.id).flatMap((b) => b.posts || []).filter((p) => p.status === 'scheduled' && Date.parse(p.scheduled_at) >= now.getTime() && Date.parse(p.scheduled_at) <= end).length;
    if (n === 0) out.push({ app: a.id, note: `agle ${hours} ghante mein ${n} posts scheduled` });
  }
  return out;
}

const icon = { ok: '✅', partial: '🟡', failed: '❌', skipped: '⏭' };
export function nightlyText({ tasks, ledger, now = new Date(), queueProblems: q = [] }) {
  const done = [], failed = [], missing = [];
  for (const t of tasks.filter((x) => !x.manual && expectedToday(x, now))) {
    const s = ledger[t.id]?.runs?.at(-1)?.status;
    if (!s) missing.push(t.title);
    else if (s === 'failed' || s === 'partial') failed.push(`${icon[s]} ${t.title}`);
    else done.push(t.title);
  }
  const manual = tasks.filter((x) => x.manual && expectedToday(x, now)).map((t) => `✋ ${t.title}`);
  return [
    `🌙 Aaj ka khulasa (${riyadhParts(now).d}/${riyadhParts(now).m})`,
    `✅ Hua: ${done.length}${done.length ? ` – ${done.join(', ')}` : ''}`,
    failed.length ? `Masla:\n${failed.join('\n')}` : '❌ Fail: 0',
    missing.length ? `⚠️ Nahi chala: ${missing.join(', ')}` : '',
    q.length ? `📭 Queue: ${q.map((x) => `${x.app} – ${x.note}`).join('; ')}` : '',
    manual.length ? `Aap ke haath ke kaam (agar nahi kiye):\n${manual.join('\n')}` : '',
  ].filter(Boolean).join('\n');
}
