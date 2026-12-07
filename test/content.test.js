import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApps, loadSettings, getApp } from '../src/lib/config.js';
import { nextMonday, isoWeek, riyadhIso } from '../src/lib/time.js';
import { finalize, validateBatch, schedule } from '../src/content/build.js';
import { buildPrompt, weekPlan, occasionsInWeek } from '../src/content/prompt.js';
import { honestyProblems } from '../src/lib/posts.js';
import { parseJsonLoose } from '../src/content/gemini.js';

const settings = loadSettings();
const apps = loadApps();
const app = getApp('pakjob', apps);

const raw = (over = {}) => ({
  platform: 'facebook', day: 1, type: 'feature', language: 'en',
  caption: 'Govt job alerts from official sources, in one app.', hashtags: ['#Jobs', '#Pakistan', '#GovtJobs'],
  image_template: 'hero', image_text: 'Job alerts', screenshot: 'en/01-home.jpg', ...over,
});

test('time helpers', () => {
  assert.equal(nextMonday(new Date('2026-12-13T06:00:00Z')), '2026-12-14'); // Sunday -> next day
  assert.equal(nextMonday(new Date('2026-12-14T06:00:00Z')), '2026-12-21'); // Monday -> next week
  assert.equal(nextMonday(new Date('2026-12-16T06:00:00Z')), '2026-12-21');
  assert.equal(isoWeek('2026-12-14'), '2026-W51');
  assert.equal(riyadhIso('2026-12-14', '09:00'), '2026-12-14T09:00:00+03:00');
});

test('valid post passes, link carries referrer per platform', () => {
  const posts = finalize([raw(), raw({ platform: 'telegram', caption: 'Different text for Telegram.' })], { app, settings, weekStart: '2026-12-14' });
  assert.deepEqual(validateBatch(posts, { apps, settings }), []);
  assert.match(posts[0].link, /utm_source%3D(facebook|telegram)/);
  assert.ok(posts[0].id.startsWith('pakjob-2026-W51-'));
});

test('honesty rules catch fake claims', () => {
  for (const bad of ['The #1 job app', 'Guaranteed job!', '1 million downloads', 'best app for jobs', 'Rate us 5 stars', 'visit https://x.com', 'verified jobs']) {
    assert.ok(honestyProblems(bad).length, bad);
  }
  assert.equal(honestyProblems('Job alerts from official sources').length, 0);
});

test('batch rejects duplicates, long threads posts, bad carousel', () => {
  const posts = finalize([
    raw(), raw({ platform: 'telegram' }),
    raw({ platform: 'threads', caption: 'x'.repeat(600) }),
    raw({ platform: 'telegram', type: 'carousel', caption: 'c', screenshots: ['en/01-home.jpg'] }),
  ], { app, settings, weekStart: '2026-12-14' });
  const errs = validateBatch(posts, { apps, settings }).join('\n');
  assert.match(errs, /same caption/);
  assert.match(errs, /too long for threads/);
  assert.match(errs, /carousel only on instagram/);
});

test('scheduler respects daily caps', () => {
  const many = Array.from({ length: 5 }, () => ({ platform: 'instagram', day: 3 }));
  const out = schedule(many, { weekStart: '2026-12-14', settings });
  const perDay = {};
  for (const p of out) perDay[p.scheduled_at.slice(0, 10)] = (perDay[p.scheduled_at.slice(0, 10)] || 0) + 1;
  assert.ok(Object.values(perDay).every((n) => n <= settings.daily_caps.instagram));
});

test('prompt has plan, rules, occasions', () => {
  const plan = weekPlan(app, settings);
  assert.ok(!('linkedin' in plan)); // disabled in settings
  const occasions = occasionsInWeek(settings, app, '2026-12-21'); // Quaid-e-Azam Day 25 Dec
  assert.ok(occasions.some((o) => o.name.includes('Quaid')));
  const p = buildPrompt({ app, settings, weekStart: '2026-12-21', plan, screenshots: {}, occasions, insights: null });
  assert.match(p, /NEVER/);
  assert.match(p, /Quaid/);
});

test('loose JSON parse handles code fences', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"posts":[]}\n```'), { posts: [] });
});
