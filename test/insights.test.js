import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromFacebook, fromThreads, fromInstagram, score, postsToMeasure, mergeCsv, parseCsv, summarize } from '../src/lib/insights.js';
import { dailySummaryText } from '../src/lib/summary.js';

const row = (name, value) => ({ name, values: [{ value }] });

test('normalizes platform metrics', () => {
  const fb = fromFacebook([row('post_total_media_view_unique', 50), row('post_media_view', 80), row('post_clicks', 4),
    row('post_reactions_by_type_total', { like: 3, love: 2 }), row('post_activity_by_action_type', { comment: 1, share: 2 })]);
  assert.deepEqual(fb, { reach: 50, views: 80, clicks: 4, likes: 5, comments: 1, shares: 2, saves: 0 });
  assert.equal(score(fb), 5 + 2 + 6 + 4);
  const th = fromThreads([row('views', 10), row('likes', 1), row('replies', 2), row('reposts', 1), row('quotes', 1), row('shares', 0)]);
  assert.equal(th.shares, 2);
  assert.equal(fromInstagram([row('saved', 3)]).saves, 3);
});

test('postsToMeasure picks recent posted batch + jobs posts, skips telegram', () => {
  const batches = [{ app: 'pakjob', posts: [
    { status: 'posted', remote_id: '1', platform: 'facebook', posted_at: '2026-12-07T00:00:00Z', type: 'feature' },
    { status: 'posted', remote_id: '2', platform: 'telegram', posted_at: '2026-12-07T00:00:00Z' },
    { status: 'posted', remote_id: '3', platform: 'facebook', posted_at: '2026-11-01T00:00:00Z' },
    { status: 'scheduled', platform: 'facebook' },
  ] }];
  const jobsStates = { pakjob: { log: [{ day: '2026-12-07', platform: 'threads', remote_id: '9', kind: 'new_job', posted_at: '2026-12-07T05:00:00Z' }, { day: '2026-12-07', platform: 'facebook' }] } };
  const out = postsToMeasure({ batches, jobsStates, sinceIso: '2026-12-01T00:00:00Z' });
  assert.deepEqual(out.map((p) => `${p.platform}:${p.post_id}:${p.source}`), ['facebook:1:batch', 'threads:9:jobs']);
});

test('csv upsert keeps one row per post and escapes commas', () => {
  const a = mergeCsv('', [{ app: 'x', platform: 'facebook', post_id: '1', url: 'a,b', likes: 1 }]);
  const b = mergeCsv(a, [{ app: 'x', platform: 'facebook', post_id: '1', url: 'a,b', likes: 5 }, { app: 'x', platform: 'threads', post_id: '2', likes: 0 }]);
  const rows = parseCsv(b);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].likes, '5');
  assert.equal(rows[0].url, 'a,b');
});

test('summary ranks batch posts only', () => {
  const s = summarize([
    { app: 'x', platform: 'facebook', source: 'batch', type: 'a', score: 9, likes: 9 },
    { app: 'x', platform: 'facebook', source: 'jobs', type: 'new_job', score: 50, likes: 50 },
  ]).x;
  assert.equal(s.top[0].type, 'a');
  assert.equal(s.totals.facebook.posts, 2);
  assert.equal(s.jobs_posts, 1);
});

test('daily summary counts last 24h and lists problems', () => {
  const now = new Date('2026-12-08T06:00:00Z');
  const t = dailySummaryText({ now,
    batches: [{ posts: [
      { id: 'p1', platform: 'facebook', status: 'posted', posted_at: '2026-12-08T01:00:00Z' },
      { id: 'p2', platform: 'facebook', status: 'failed', scheduled_at: '2026-12-08T02:00:00Z', last_error: 'boom' },
      { id: 'p3', platform: 'facebook', status: 'posted', posted_at: '2026-12-01T01:00:00Z' },
    ] }],
    jobsStates: { a: { log: [{ platform: 'telegram', posted_at: '2026-12-08T03:00:00Z' }] } },
    bloggerStates: { a: { posts: [{ day: '2026-12-08', kind: 'guide', title: 'T' }] } },
    threadsExpires: '2026-12-12T00:00:00Z' });
  assert.match(t, /facebook 1✅ 1❌/);
  assert.match(t, /New-jobs posts: telegram 1/);
  assert.match(t, /Blogger: guide: T/);
  assert.match(t, /p2: failed – boom/);
  assert.match(t, /Threads token expires in 3 days/);
});
