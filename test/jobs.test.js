import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickJobs, jobsText, jobsLink } from '../src/lib/jobs.js';

const now = Date.parse('2026-12-08T06:00:00Z'); // 11:00 PKT, "today" = 2026-12-08
const J = (id, o = {}) => ({ id, title: `Job ${id}`, organization: 'Org', lastDate: '2026-12-30', firstSeen: '2026-12-08T09:00:00+05:00', ...o });

test('jobs: new, reminder, stale and expired are split correctly', () => {
  const jobs = [
    J('new'),
    J('posted'),
    J('soon', { lastDate: '2026-12-09' }),
    J('old', { firstSeen: '2026-11-20T09:00:00+05:00' }),
    J('expired', { lastDate: '2026-12-01' }),
  ];
  const r = pickJobs(jobs, { posted: ['posted', 'soon'], reminded: [] }, { offsetH: 5, now });
  assert.deepEqual(r.fresh.map((j) => j.id), ['new']);
  assert.deepEqual(r.remind.map((j) => j.id), ['soon']);
  assert.deepEqual(r.stale.map((j) => j.id), ['old']);
});

test('jobs: reminder is sent once', () => {
  const r = pickJobs([J('soon', { lastDate: '2026-12-10' })], { posted: ['soon'], reminded: ['soon'] }, { offsetH: 5, now });
  assert.equal(r.remind.length, 0);
});

test('jobs text: Play link only, threads under 500', () => {
  const many = Array.from({ length: 12 }, (_, i) => J(`n${i}`, { title: 'Assistant Director Planning and Development Department Government of Punjab Lahore '.repeat(2) }));
  const sel = { fresh: many, remind: [], soon: ['2026-12-09', '2026-12-10'] };
  const link = jobsLink('com.pakjobs.daily.mza', 'threads', 'new_job');
  const th = jobsText(sel, { platform: 'threads', link });
  assert.ok(th.length <= 500, `threads ${th.length}`);
  assert.ok(th.endsWith(link));
  const fb = jobsText(sel, { platform: 'facebook', link: jobsLink('com.pakjobs.daily.mza', 'facebook', 'new_job'), max: 8 });
  assert.match(fb, /4 aur nayi jobs/);
  const urls = fb.match(/https?:\/\/\S+/g);
  assert.ok(urls.every((u) => u.startsWith('https://play.google.com/store/apps/details?id=com.pakjobs.daily.mza')), 'only Play links');
});
