import { test } from 'node:test';
import assert from 'node:assert/strict';
import { selectDue } from '../src/lib/due.js';
import { postText } from '../src/publishers/text.js';

const settings = {
  platforms: { telegram: true, facebook: true, instagram: true, threads: false },
  daily_caps: { telegram: 1, facebook: 2, instagram: 1 },
  publish: { max_late_hours: 24 },
};
const apps = [{ id: 'a', status: 'live' }, { id: 'b', status: 'planned' }];
const P = (o) => ({ id: o.id, app: 'a', platform: 'telegram', status: 'scheduled', scheduled_at: '2026-12-14T09:00:00+03:00', ...o });
const now = new Date('2026-12-14T10:00:00+03:00');

test('due: only scheduled, live app, enabled platform, time passed', () => {
  const posts = [
    P({ id: 'ok' }),
    P({ id: 'future', platform: 'facebook', scheduled_at: '2026-12-14T13:00:00+03:00' }),
    P({ id: 'planned-app', app: 'b', platform: 'facebook' }),
    P({ id: 'off', platform: 'threads' }),
    P({ id: 'done', platform: 'instagram', status: 'posted' }),
  ];
  const r = selectDue([{ data: { posts } }], { now, settings, apps });
  assert.deepEqual(r.due.map((x) => x.post.id), ['ok']);
});

test('due: daily cap counts what was already posted today', () => {
  const posts = [
    P({ id: 'old', status: 'posted', posted_at: '2026-12-14T06:10:00Z' }),
    P({ id: 'second' }),
  ];
  const r = selectDue([{ data: { posts } }], { now, settings, apps });
  assert.equal(r.due.length, 0);
  assert.deepEqual(r.capped.map((x) => x.post.id), ['second']);
});

test('due: posts older than max_late_hours are missed, not posted late', () => {
  const r = selectDue([{ data: { posts: [P({ id: 'late', scheduled_at: '2026-12-12T09:00:00+03:00' })] } }], { now, settings, apps });
  assert.equal(r.due.length, 0);
  assert.equal(r.missed[0].post.id, 'late');
});

test('due: --force with id ignores time and cap', () => {
  const posts = [P({ id: 'x', scheduled_at: '2027-01-01T09:00:00+03:00' }), P({ id: 'y' })];
  const r = selectDue([{ data: { posts } }], { now, settings, apps, onlyId: 'x', force: true });
  assert.deepEqual(r.due.map((x) => x.post.id), ['x']);
});

test('text: link kept, caption shortened to fit platform limits', () => {
  const base = { caption: 'x'.repeat(2000), hashtags: ['#A', '#B'], link: 'https://play.google.com/store/apps/details?id=z' };
  const th = postText({ ...base, platform: 'threads' });
  assert.ok(th.length <= 500, `threads ${th.length}`);
  assert.ok(th.endsWith(base.link));
  assert.ok(!th.includes('#B'), 'threads gets one tag only');
  const tg = postText({ ...base, platform: 'telegram', images: ['a.jpg'] });
  assert.ok(tg.length <= 1024 && tg.endsWith(base.link), 'photo caption limit');
  const tgText = postText({ ...base, caption: 'x'.repeat(5000), platform: 'telegram' });
  assert.ok(tgText.length <= 4096 && tgText.endsWith(base.link), 'text message limit');
  const ig = postText({ ...base, caption: 'hi', platform: 'instagram' });
  assert.ok(!ig.includes('http'), 'instagram has no link');
});
