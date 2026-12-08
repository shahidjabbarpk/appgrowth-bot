import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitFull, joinFull, listingProblems, rankingsCsv, previousRanks } from '../src/lib/aso.js';

const limits = { title_max: 30, short_description_max: 80, full_description_max: 4000 };
const PREFIX = 'DISCLAIMER: independent app, NOT a government app.\n\nOFFICIAL SOURCES:\n• NJP: https://njp.gov.pk\n• PPSC: https://www.ppsc.gop.pk\n\nResults are also from these official websites.';
const BODY = `🏛️ GOVT JOBS\n• ${'Alerts for new government vacancies across Pakistan with filters. '.repeat(8).trim()}`;
const FOOTER = 'Website: https://example.app\nContact: a@b.com';
const full = joinFull({ prefix: PREFIX, body: BODY, footer: FOOTER });
const cur = { title: 'Pakjobs: Govt & Private Job', shortDescription: 'Pakistan govt jobs alerts: NJP, PPSC, FPSC, NTS, Army.', fullDescription: full };
const opts = { limits, current: cur, lockTitle: true, keepCompliance: true, competitorNames: ['Rozee'] };

test('splitFull keeps compliance block and footer apart from the body', () => {
  const s = splitFull(full);
  assert.equal(s.prefix, PREFIX);
  assert.equal(s.body, BODY.trim());
  assert.equal(s.footer, FOOTER);
  assert.equal(joinFull(s), full);
});

test('current listing passes; policy violations are caught', () => {
  assert.deepEqual(listingProblems(cur, opts), []);
  const p = (l, o = opts) => listingProblems({ ...cur, ...l }, o);
  assert.ok(p({ title: 'New Title' }).includes('title is locked'));
  const free = { ...opts, lockTitle: false };
  assert.ok(p({ title: 'Best Govt Jobs App' }, free).some((x) => x.startsWith('no best')));
  assert.ok(p({ title: 'GOVT JOBS PAKISTAN' }, free).includes('no ALL CAPS in title'));
  assert.ok(p({ title: 'Govt Jobs 🔥' }, free).includes('no emoji in title'));
  assert.ok(p({ title: 'x'.repeat(31) }, free).some((x) => x.startsWith('title length')));
  assert.ok(p({ shortDescription: 'y'.repeat(81) }).some((x) => x.startsWith('short description length')));
  assert.ok(p({ shortDescription: 'The #1 govt jobs app in Pakistan for everyone' }).some((x) => x.startsWith('no best')));
  assert.ok(p({ fullDescription: full.replace('Alerts for', 'Better than Rozee. Alerts for') }).includes('competitor name "Rozee"'));
  assert.ok(p({ fullDescription: full.replace('https://njp.gov.pk', 'https://njp.gov.pk/x') }).includes('compliance block (disclaimer + official sources) changed'));
  assert.ok(p({ fullDescription: full.replace('a@b.com', 'c@d.com') }).includes('footer (website/privacy/contact) changed'));
  assert.ok(p({ fullDescription: full.replace(BODY, `🏛️ JOBS\n${'sarkari naukri '.repeat(10)}`) }).some((x) => x.startsWith('keyword repeated too often')));
  assert.ok(p({ fullDescription: full.replace('Alerts for', 'Guaranteed job! Alerts for') }).includes('no guarantees'));
});

test('rankings csv replaces same-day rows and reads previous ranks', () => {
  let csv = rankingsCsv('', [{ date: '2026-11-01', country: 'pk', keyword: 'govt jobs', rank: 9 }]);
  csv = rankingsCsv(csv, [{ date: '2026-12-01', country: 'pk', keyword: 'govt jobs', rank: 3 }]);
  csv = rankingsCsv(csv, [{ date: '2026-12-01', country: 'pk', keyword: 'govt jobs', rank: 2 }]);
  assert.equal(csv.trim().split('\n').length, 3);
  assert.deepEqual(previousRanks(csv, '2026-12-01'), { 'govt jobs': 9 });
});
