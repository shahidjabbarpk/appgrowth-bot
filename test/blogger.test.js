import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roundupPost, checkGuide, esc, localDay } from '../src/lib/blogger.js';

const words = (n) => Array.from({ length: n }, (_, i) => `lafz${i}`).join(' ');

test('roundup escapes feed text, skips expired, links only to Play', () => {
  const jobs = [
    { title: '<script>x</script>Clerk', organization: 'PPSC', lastDate: '2026-12-20', firstSeen: '2026-12-07' },
    { title: 'Old', organization: 'NTS', lastDate: '2026-12-01', firstSeen: '2026-11-01' },
  ];
  const p = roundupPost(jobs, { today: '2026-12-08', pkg: 'com.pakjobs.daily.mza' });
  assert.match(p.title, /1 open vacancies/);
  assert.ok(!p.html.includes('<script>'));
  assert.ok(p.html.includes('&lt;script&gt;'));
  assert.ok(!p.html.includes('Old'));
  const links = [...p.html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(links.length, 1);
  assert.match(links[0], /^https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.pakjobs\.daily\.mza&referrer=/);
  assert.equal(roundupPost([jobs[1]], { today: '2026-12-08', pkg: 'x' }), null);
});

test('checkGuide accepts clean html and rejects links/tags/claims', () => {
  const ok = checkGuide({ title: 'Domicile Kaise Banwayein – Asaan Tareeqa', labels: ['Guides'], html: `<h2>Intro</h2><p>${words(400)}</p>` });
  assert.deepEqual(ok.problems, []);
  const bad = checkGuide({ title: 'Short', html: `<p onclick="x">${words(50)} visit www.x.com 100% guaranteed</p><a>x</a>` }, { usedTitles: [] });
  for (const k of ['title length', 'tag <a>', 'attributes not allowed', 'links not allowed', 'no guarantees']) assert.ok(bad.problems.some((p) => p.startsWith(k)), k);
  const dup = checkGuide({ title: 'Domicile Kaise Banwayein – Asaan Tareeqa', html: `<p>${words(400)}</p>` }, { usedTitles: ['domicile kaise banwayein – asaan tareeqa'] });
  assert.ok(dup.problems.includes('duplicate title'));
});

test('esc and localDay', () => {
  assert.equal(esc(`a&<"'`), 'a&amp;&lt;&quot;&#39;');
  assert.deepEqual(localDay(5, Date.UTC(2026, 11, 7, 20)), { dow: 2, day: '2026-12-08' });
});
