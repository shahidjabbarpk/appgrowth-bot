// Retries/backoff, idempotency (no double posts), timezone, text limits, secret redaction, RTL images, digest, feed health.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fetchJson, ApiError } from '../src/lib/http.js';
import { selectDue } from '../src/lib/due.js';
import { riyadhDate, riyadhHHMM } from '../src/lib/time.js';
import { postText } from '../src/publishers/text.js';
import { maskSecret, redact } from '../src/lib/log.js';
import { templates } from '../src/images/templates.js';
import { todaysJobs, digestText, manualTexts, groupByCity } from '../src/lib/digest.js';
import { feedProblems } from '../src/lib/feed.js';
import { pickJobs } from '../src/lib/jobs.js';

const mockFetch = (responses) => {
  const calls = [];
  globalThis.fetch = async (url) => {
    calls.push(url);
    const r = responses.shift();
    if (r instanceof Error) throw r;
    return { ok: r.status < 400, status: r.status, text: async () => JSON.stringify(r.body ?? {}) };
  };
  return calls;
};

test('fetchJson retries 429/5xx/network with backoff, not 4xx', async () => {
  const real = globalThis.fetch;
  try {
    let calls = mockFetch([{ status: 429, body: { error: { message: 'slow down' } } }, new Error('ECONNRESET'), { status: 200, body: { ok: 1 } }]);
    assert.deepEqual(await fetchJson('https://x', {}, { backoffMs: 1 }), { ok: 1 });
    assert.equal(calls.length, 3);
    calls = mockFetch([{ status: 400, body: { error: { message: 'bad', code: 100 } } }]);
    await assert.rejects(fetchJson('https://x', {}, { backoffMs: 1 }), (e) => e instanceof ApiError && !e.retryable);
    assert.equal(calls.length, 1);
    mockFetch([{ status: 500 }, { status: 500 }]);
    await assert.rejects(fetchJson('https://x', {}, { retries: 2, backoffMs: 1 }), /HTTP 500/);
    mockFetch([{ status: 200, body: { error: { message: 'temporary', is_transient: true } } }, { status: 200, body: { id: 1 } }]);
    assert.deepEqual(await fetchJson('https://x', {}, { backoffMs: 1 }), { id: 1 });
  } finally { globalThis.fetch = real; }
});

const settings = { platforms: { telegram: true, facebook: true }, daily_caps: { telegram: 2, facebook: 1 }, publish: { max_late_hours: 24 } };
const apps = [{ id: 'pakjob', status: 'live' }];
const post = (id, platform, at, extra = {}) => ({ id, app: 'pakjob', platform, scheduled_at: at, status: 'scheduled', ...extra });

test('idempotency: posted/failed posts are never selected again; caps count today (Riyadh)', () => {
  const now = new Date('2026-12-14T10:00:00Z'); // 13:00 Riyadh
  const data = { posts: [
    post('a', 'facebook', '2026-12-14T09:00:00+03:00', { status: 'posted', posted_at: '2026-12-14T06:05:00Z' }),
    post('b', 'facebook', '2026-12-14T12:00:00+03:00'),
    post('c', 'telegram', '2026-12-14T12:00:00+03:00'),
    post('d', 'telegram', '2026-12-14T12:30:00+03:00', { status: 'failed' }),
    post('e', 'telegram', '2026-12-12T09:00:00+03:00'),
    post('f', 'telegram', '2026-12-14T20:00:00+03:00'),
  ] };
  const r = selectDue([{ data }], { now, settings, apps });
  assert.deepEqual(r.due.map((x) => x.post.id), ['c']);
  assert.deepEqual(r.capped.map((x) => x.post.id), ['b'], 'facebook cap 1 already used today');
  assert.deepEqual(r.missed.map((x) => x.post.id), ['e'], 'too late -> missed, not posted late');
  assert.deepEqual(selectDue([{ data: { posts: [] } }], { now, settings, apps }), { due: [], missed: [], capped: [] }, 'empty queue does not crash');
});

test('new-jobs: a job is never posted twice on the same platform', () => {
  const now = Date.parse('2026-12-08T06:00:00Z');
  const jobs = [{ id: '1', title: 'A', firstSeen: '2026-12-08T09:00:00+05:00', lastDate: '2026-12-20' }];
  const first = pickJobs(jobs, { posted: [], reminded: [] }, { now });
  assert.equal(first.fresh.length, 1);
  const again = pickJobs(jobs, { posted: ['1'], reminded: [] }, { now });
  assert.equal(again.fresh.length, 0);
});

test('Riyadh timezone helpers at day boundaries', () => {
  assert.equal(riyadhDate(new Date('2026-12-08T20:59:00Z')), '2026-12-08');
  assert.equal(riyadhDate(new Date('2026-12-08T21:00:00Z')), '2026-12-09');
  assert.equal(riyadhHHMM(new Date('2026-12-08T02:00:00Z')), '05:00');
});

test('raw text never exceeds platform limits and keeps the Play link', () => {
  const link = 'https://play.google.com/store/apps/details?id=x';
  const long = `${'🔹 Job title line\n'.repeat(400)}\n\nFree app:\n${link}\n\n#GovtJobs`;
  for (const [platform, limit] of [['telegram', 4096], ['threads', 500], ['facebook', 60000]]) {
    const t = postText({ platform, raw_text: long });
    assert.ok(t.length <= limit, `${platform} ${t.length}`);
    assert.ok(t.includes(link), platform);
  }
});

test('secrets are redacted in logs and alert texts', () => {
  maskSecret('EAAB-super-secret-token-123');
  assert.equal(redact('token=EAAB-super-secret-token-123 failed'), 'token=*** failed');
});

const app = { name: 'PakJobs Daily', brand_colors: { primary: '#0B7A3E', secondary: '#fff', accent: '#F4B400' } };
const fonts = Object.fromEntries(['sans400', 'sans700', 'sans800', 'naskh400', 'naskh700', 'nastaliq400', 'nastaliq700'].map((k) => [k, 'data:font/woff2;base64,AA==']));
test('image templates: Urdu/Arabic are RTL with the right font, text is escaped', () => {
  for (const [name, tpl] of Object.entries(templates)) {
    for (const [lang, rtl, font] of [['ur', true, 'Nastaliq'], ['ar', true, 'Naskh'], ['en', false, 'NotoSans']]) {
      const html = tpl({ app, post: { image_text: 'نوکری <b>', image_sub: 'سب & کچھ', language: lang, image_template: name }, W: 1080, H: 1350, fonts, iconUrl: '', shotUrls: [], rtl, lang, slide: 0, slides: 1 });
      assert.match(html, new RegExp(`dir="${rtl ? 'rtl' : 'ltr'}"`), `${name}/${lang}`);
      assert.match(html, new RegExp(`font-family:'${font}'`), `${name}/${lang}`);
      assert.ok(!html.includes('<b>') || html.includes('&lt;b&gt;'), `${name} escapes`);
    }
  }
});

test('image rendering (real Chromium) works for Urdu', { skip: !process.env.RENDER_TEST && 'set RENDER_TEST=1 (needs playwright chromium)' }, async () => {
  const { openRenderer } = await import('../src/images/render.js');
  const r = await openRenderer();
  try {
    const files = await r.render({ id: 'test-ur', image_template: 'hero', language: 'ur', image_text: 'سرکاری نوکریاں', image_sub: 'ایک ہی ایپ میں', scheduled_at: '2099-01-01T09:00:00+03:00', screenshots: [] },
      { id: 'pakjob', ...app }, { images: { sizes: { feed: [1080, 1350], square: [1080, 1080] } } });
    assert.ok(files.every(existsSync));
  } finally { await r.close(); }
});

const feedJobs = [
  { id: '1', title: 'Clerk', organization: 'PPSC', cities: ['Lahore'], lastDate: '2026-12-20', firstSeen: '2026-12-08T08:00:00+05:00', fee: 'Rs 500' },
  { id: '2', title: 'Driver', cities: [], lastDate: '2026-12-10', firstSeen: '2026-12-08T09:00:00+05:00' },
  { id: '3', title: 'Old', cities: ['Lahore'], lastDate: '2026-12-01', firstSeen: '2026-12-08T09:00:00+05:00' },
  { id: '4', title: 'Yesterday', cities: ['Karachi'], firstSeen: '2026-12-07T09:00:00+05:00' },
];
test('daily digest: only real open jobs of today, grouped by city, no fees, Play link', () => {
  const jobs = todaysJobs(feedJobs, '2026-12-08');
  assert.deepEqual(jobs.map((j) => j.id), ['2', '1']);
  assert.deepEqual(groupByCity(jobs).map(([c]) => c).sort(), ['All Pakistan', 'Lahore']);
  const t = digestText(jobs, { today: '2026-12-08', link: 'https://play.google.com/x' });
  assert.match(t, /📍 Lahore \(1\)/);
  assert.match(t, /last date 20 Dec/);
  assert.ok(t.includes('https://play.google.com/x'));
  assert.ok(!/Rs 500|guarantee/i.test(t));
  assert.equal(digestText([], { today: '2026-12-08', link: 'x' }), '');
  const m = manualTexts(jobs, { today: '2026-12-08', links: { fb_groups: 'L1', whatsapp: 'L2', pinterest: 'L3', quora: 'L4' }, imageUrl: 'I' });
  assert.ok(m.fb_groups.endsWith('L1') && m.whatsapp.includes('L2') && m.pinterest.includes('I'));
});

test('feed health: stale feed, failing vs known-blocked sources', () => {
  const meta = { sources: { njp: { ok: true }, ppsc: { ok: false, error: 'timeout (Caused by X)' }, nts: { ok: false, error: '500' } } };
  const p = feedProblems({ meta, feed: { updatedAt: '2026-12-08T07:00:00+05:00' }, now: new Date('2026-12-08T10:00:00Z'), maxAgeHours: 6, knownBlocked: ['ppsc'] });
  assert.equal(p.stale, true);
  assert.deepEqual(p.failing.map((s) => s.name), ['nts']);
  assert.deepEqual(p.blocked, ['ppsc']);
  assert.equal(p.failing[0].error, '500');
});
