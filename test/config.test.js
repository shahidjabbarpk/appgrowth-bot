import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadApps, loadSettings, liveApps, validateApps, validateSettings } from '../src/lib/config.js';
import { playLink } from '../src/lib/links.js';
import { maskSecret, redact } from '../src/lib/log.js';

test('apps.yaml and settings.yaml are valid', () => {
  assert.deepEqual(validateApps(loadApps()), []);
  assert.deepEqual(validateSettings(loadSettings()), []);
});

test('only live apps are selected, PakJobs is live', () => {
  const live = liveApps(loadApps()).map((a) => a.id);
  assert.ok(live.includes('pakjob'));
  for (const a of loadApps()) if (a.status !== 'live') assert.ok(!live.includes(a.id));
});

test('yaml defaults merge into every app', () => {
  for (const a of loadApps()) assert.ok(a.tone && a.posts_per_week, a.id);
});

test('play link carries the referrer in the required format', () => {
  assert.equal(
    playLink('com.pakjobs.daily.mza', 'facebook'),
    'https://play.google.com/store/apps/details?id=com.pakjobs.daily.mza&referrer=utm_source%3Dfacebook%26utm_medium%3Dsocial%26utm_campaign%3Dappgrowth',
  );
});

test('validator catches bad entries', () => {
  const errs = validateApps([{ id: 'Bad Id', status: 'live', package_name: 'nope' }]);
  assert.ok(errs.length >= 3);
});

test('secrets are redacted from logs', () => {
  maskSecret('super-secret-token-123');
  assert.equal(redact('token=super-secret-token-123 ok'), 'token=*** ok');
});
