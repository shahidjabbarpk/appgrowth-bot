import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseReview, replyProblems, fallbackThanks, issueBody, draftFromIssue, complaintsText } from '../src/lib/reviews.js';

const EMAIL = 'support@example.com';

test('parseReview reads user + developer comments', () => {
  const r = parseReview({ reviewId: 'r1', authorName: 'Ali', comments: [{ userComment: { text: ' ok ', starRating: 2, reviewerLanguage: 'ur_PK', lastModified: { seconds: 1765000000 } } }, { developerComment: { text: 'x' } }] });
  assert.equal(r.id, 'r1'); assert.equal(r.stars, 2); assert.equal(r.lang, 'ur'); assert.equal(r.text, 'ok'); assert.equal(r.replied, true);
  assert.equal(r.author, undefined);
});

test('replyProblems enforces the review rules', () => {
  assert.deepEqual(replyProblems('Thank you so much for the kind words!', { stars: 5, supportEmail: EMAIL }), []);
  assert.ok(replyProblems('Sorry about that, we will check it.', { stars: 2, supportEmail: EMAIL }).includes('must include support email'));
  assert.deepEqual(replyProblems(`Sorry! Please email ${EMAIL} with details.`, { stars: 2, supportEmail: EMAIL }), []);
  assert.ok(replyProblems('Thanks! Please update your rating to 5 stars.', { stars: 5, supportEmail: EMAIL }).includes('never ask for a better rating'));
  assert.ok(replyProblems('Thanks! You win a free premium gift.', { stars: 5, supportEmail: EMAIL }).includes('no rewards'));
  assert.ok(replyProblems('Thanks, visit https://x.com for more.', { stars: 5, supportEmail: EMAIL }).includes('no links'));
  assert.ok(replyProblems(`Mail other@x.com or ${EMAIL}`, { stars: 2, supportEmail: EMAIL }).includes('only the support email is allowed'));
  assert.ok(replyProblems('x'.repeat(351), { stars: 5, supportEmail: EMAIL }).includes('over 350 chars'));
});

test('fallback thanks is valid and language-aware', () => {
  for (const lang of ['en', 'ur', 'ar', 'fr']) {
    const t = fallbackThanks({ id: 'abc' + lang, lang });
    assert.deepEqual(replyProblems(t, { stars: 5, supportEmail: EMAIL }), [], lang);
  }
});

test('issue body round-trips the (edited) draft and quotes the review', () => {
  const body = issueBody({ id: 'r9', stars: 2, lang: 'en', text: 'bad <b>app</b>\nline2', appVersion: '1.0', device: 'x' }, `Sorry! Email ${EMAIL}.`, 'PakJobs');
  assert.match(body, /Review id: `r9`/);
  assert.match(body, /> bad bapp\/b\n> line2/);
  assert.equal(draftFromIssue(body), `Sorry! Email ${EMAIL}.`);
  assert.equal(draftFromIssue(body.replace('Sorry!', 'Maazrat!')), `Maazrat! Email ${EMAIL}.`);
});

test('weekly complaints groups low-star topics', () => {
  const t = complaintsText([
    { stars: 1, topic: 'late alerts', text: 'alerts late', at: '2026-12-07' },
    { stars: 2, topic: 'late alerts', text: 'late', at: '2026-12-06' },
    { stars: 5, topic: 'praise', text: 'good', at: '2026-12-06' },
    { stars: 1, topic: 'ads', text: 'old', at: '2026-11-01' },
  ], { app: 'A', sinceIso: '2026-12-01' });
  assert.match(t, /3 \(avg 2\.7★\), low \(1-3★\): 2/);
  assert.match(t, /late alerts: 2×/);
  assert.ok(!t.includes('ads'));
});
