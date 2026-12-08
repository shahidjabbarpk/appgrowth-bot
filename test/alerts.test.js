// Alert system, run ledger, watchdog, Healthchecks ping (no network: send/fetch are mocked).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decide, formatAlert, alert, resolve, suggestFix, consecutiveDays } from '../src/lib/alerts.js';
import { record, readDay, pingHealthcheck } from '../src/lib/ledger.js';
import { expectedToday, checkTasks, queueProblems, nightlyText } from '../src/lib/watchdog.js';

const at = (iso) => new Date(iso);
// run a test body inside a temp folder (ledger/alerts write relative paths)
async function inTmp(fn) {
  const old = process.cwd();
  process.chdir(mkdtempSync(join(tmpdir(), 'agb-')));
  try { return await fn(); } finally { process.chdir(old); }
}

test('alert dedupe: first instantly, repeat only after 6h, RED after 3 days', () => {
  let d = decide(null, { now: at('2026-12-08T06:00:00Z') });
  assert.equal(d.send, true);
  assert.equal(d.red, false);
  d = decide(d.state, { now: at('2026-12-08T09:00:00Z') });
  assert.equal(d.send, false, 'within 6h -> not again');
  d = decide(d.state, { now: at('2026-12-08T12:30:00Z') });
  assert.equal(d.send, true, 'after 6h -> again');
  d = decide(d.state, { now: at('2026-12-09T08:00:00Z') });
  d = decide(d.state, { now: at('2026-12-10T08:00:00Z') });
  assert.equal(d.red, true, '3 Riyadh days in a row');
  assert.equal(consecutiveDays(['2026-12-01', '2026-12-03'], '2026-12-03'), 1);
});

test('alert text: Roman Urdu parts, no tokens, run link', () => {
  const t = formatAlert({ title: 'Kaam fail: publish', app: 'pakjob', step: 'Publish', error: 'boom', fix: 'x', link: 'https://github.com/r/actions/runs/1', red: true });
  assert.match(t, /🔴 RED/);
  assert.match(t, /📱 App: pakjob/);
  assert.match(t, /runs\/1/);
  assert.match(suggestFix('Error validating access token: Session has expired'), /token/);
  assert.match(suggestFix('429 RESOURCE_EXHAUSTED'), /quota/i);
});

test('alert + resolve write state and send recovery once', () => inTmp(async () => {
  const sent = [];
  const send = async (t) => { sent.push(t); return true; };
  await alert({ key: 'task-x', title: 'Kaam fail: x', error: 'e' }, { send, now: at('2026-12-08T06:00:00Z') });
  await alert({ key: 'task-x', title: 'Kaam fail: x', error: 'e' }, { send, now: at('2026-12-08T07:00:00Z') });
  assert.equal(sent.length, 1);
  assert.equal(await resolve('task-x', { send }), 1);
  assert.match(sent[1], /Theek ho gaya/);
  assert.equal(await resolve('task-x', { send }), 0);
}));

test('ledger: records runs per task/day, alerts on failure, recovers on ok, pings Healthchecks', () => inTmp(async () => {
  const sent = [], pings = [];
  const send = async (t) => { sent.push(t); return true; };
  const fetchImpl = async (u) => { pings.push(u); return { ok: true }; };
  process.env.HC_PING_KEY = 'testkey123';
  try {
    const now = at('2026-12-08T22:30:00Z'); // = 9 Dec in Riyadh
    await record({ task: 'publish', status: 'partial', counts: { posted: 3, failed: 2 }, error: '2 of 5 failed' }, { now, send, fetchImpl });
    await record({ task: 'publish', status: 'ok' }, { now, send, fetchImpl });
    const day = readDay('2026-12-09');
    assert.deepEqual(day.publish.runs.map((r) => r.status), ['partial', 'ok']);
    assert.match(sent[0], /adhoora/);
    assert.match(sent[1], /Theek ho gaya/);
    assert.deepEqual(pings, ['https://hc-ping.com/testkey123/publish?create=1', 'https://hc-ping.com/testkey123/publish?create=1']);
    await record({ task: 'blogger', status: 'failed', error: 'x' }, { now, send, fetchImpl });
    assert.equal(pings.at(-1), 'https://hc-ping.com/testkey123/blogger/fail?create=1');
    await assert.rejects(record({ task: 'a', status: 'weird' }, { now, send, fetchImpl }));
    assert.equal(await pingHealthcheck('t', 'ok', { fetchImpl: async () => { throw new Error('net'); } }), false);
  } finally { delete process.env.HC_PING_KEY; }
}));

const tasks = [
  { id: 'health', title: 'Health', every: 'daily', due_by: '10:00' },
  { id: 'insights', title: 'Insights', every: 'weekly', days: [0], due_by: '08:30' },
  { id: 'aso', title: 'ASO', every: 'monthly', dom: 1, due_by: '09:30' },
  { id: 'jobs', title: 'Jobs', every: 'daily', due_by: '09:00', min_runs: 3, min_runs_by: '21:00' },
  { id: 'fb', title: 'FB groups', every: 'daily', manual: true },
];

test('watchdog: due/missing/failed/min runs in Riyadh time', () => {
  const sun = at('2026-12-06T09:00:00Z'); // Sunday 12:00 Riyadh
  assert.equal(expectedToday(tasks[1], sun), true);
  assert.equal(expectedToday(tasks[1], at('2026-12-07T09:00:00Z')), false);
  assert.equal(expectedToday(tasks[2], at('2026-12-01T09:00:00Z')), true);
  const early = checkTasks(tasks.filter((t) => !t.manual), {}, at('2026-12-08T05:00:00Z')); // 08:00 Riyadh
  assert.deepEqual(early.map((p) => p.id), [], 'nothing due before due_by');
  const noon = checkTasks(tasks.filter((t) => !t.manual), { health: { runs: [{ status: 'failed', note: 'x' }] } }, at('2026-12-08T09:00:00Z'));
  assert.deepEqual(noon.map((p) => `${p.id}:${p.kind}`), ['health:failed', 'jobs:missing']);
  const night = checkTasks(tasks.filter((t) => !t.manual), { health: { runs: [{ status: 'ok' }] }, jobs: { runs: [{ status: 'ok' }] } }, at('2026-12-08T19:00:00Z'));
  assert.deepEqual(night.map((p) => `${p.id}:${p.kind}`), ['jobs:missing'], 'only 1 of 3 runs by 22:00');
});

test('watchdog: low queue + nightly summary lists manual tasks', () => {
  const now = at('2026-12-08T09:00:00Z');
  const batches = [{ app: 'pakjob', posts: [{ status: 'scheduled', scheduled_at: '2026-12-14T09:00:00+03:00' }] }];
  assert.equal(queueProblems(batches, [{ id: 'pakjob' }], now).length, 1);
  assert.equal(queueProblems(batches, [{ id: 'pakjob' }], at('2026-12-12T09:00:00Z')).length, 0);
  const t = nightlyText({ tasks, ledger: { health: { runs: [{ status: 'ok' }] }, jobs: { runs: [{ status: 'partial' }] } }, now });
  assert.match(t, /✅ Hua: 1 – Health/);
  assert.match(t, /🟡 Jobs/);
  assert.match(t, /✋ FB groups/);
});

test('ledger files live in data/runs/<Riyadh day>/<task>.json', () => inTmp(async () => {
  await record({ task: 'x', status: 'skipped', dry: true }, { now: at('2026-12-08T21:30:00Z'), send: async () => true });
  assert.ok(existsSync('data/runs/2026-12-09/x.json'));
  assert.equal(JSON.parse(readFileSync('data/runs/2026-12-09/x.json', 'utf8')).runs[0].dry, true);
}));

test('ledger: concurrent writers are merged, no run lost, no duplicates, max 24', async () => {
  const { mergeLedger } = await import('../src/lib/ledger.js');
  const a = { task: 'health', runs: [{ at: '2026-12-08T06:00:00Z', status: 'ok' }, { at: '2026-12-08T07:00:00Z', status: 'ok' }] };
  const b = { task: 'health', runs: [{ at: '2026-12-08T06:00:00Z', status: 'ok' }, { at: '2026-12-08T06:30:00Z', status: 'failed' }] };
  const m = mergeLedger(a, b);
  assert.deepEqual(m.runs.map((r) => r.at.slice(11, 16)), ['06:00', '06:30', '07:00']);
  const many = { runs: Array.from({ length: 30 }, (_, i) => ({ at: `2026-12-08T${String(i % 24).padStart(2, '0')}:${String(i).padStart(2, '0')}:00Z`, status: 'ok' })) };
  assert.equal(mergeLedger(many, {}).runs.length, 24);
});
