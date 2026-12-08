// Pure helpers for Blogger posts: roundup HTML from the jobs feed, guide sanitizing, CTA.
// Feed text is scraped from other sites -> always HTML-escaped. Only link = Play Store CTA.
import { honestyProblems } from './posts.js';
import { jobsLink } from './jobs.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function cta(pkg, medium) {
  const link = jobsLink(pkg, 'blogger', medium);
  return `<div style="background:#e9f7ef;border:1px solid #17A45C;border-radius:12px;padding:14px 16px;margin:18px 0"><b>📲 Har nayi sarkari naukri ka alert – free app</b><br>Apne district ki nayi jobs ka notification, last date reminder, mock tests, past papers aur CV maker – English aur Urdu mein.<br><a href="${link}" style="display:inline-block;margin-top:8px;background:#006400;color:#fff;padding:8px 14px;border-radius:8px;text-decoration:none;font-weight:bold">Download PakJobs Daily (Google Play)</a></div>`;
}

export const DISCLAIMER = '<p><small>PakJobs Daily kisi sarkari idare se mutaliq nahi. Har job ka official ishtihar zaroor check karein aur sirf official website par apply karein. Naukri ke liye kabhi kisi ko paise na dein.</small></p>';

// Open jobs (last date today or later), newest first, grouped by organization.
export function roundupPost(jobs, { today, pkg, maxOrgs = 25, perOrg = 6 }) {
  const open = jobs.filter((j) => j.title && (!j.lastDate || j.lastDate >= today))
    .sort((a, b) => String(b.firstSeen || '').localeCompare(String(a.firstSeen || '')));
  if (!open.length) return null;
  const byOrg = new Map();
  for (const j of open) { const k = j.organization || 'Other'; if (!byOrg.has(k)) byOrg.set(k, []); byOrg.get(k).push(j); }
  const title = `Latest Govt Jobs in Pakistan – ${fmt(today)} (${open.length} open vacancies)`;
  const groups = [...byOrg].slice(0, maxOrgs).map(([org, l]) => `<h3>${esc(org)} (${l.length})</h3><ul>${l.slice(0, perOrg).map((j) =>
    `<li><b>${esc(j.title)}</b>${j.grade ? ` – ${esc(j.grade)}` : ''}${j.qualification ? ` – ${esc(j.qualification)}` : ''}${j.lastDate ? ` – <b>last date ${fmt(j.lastDate)}</b>` : ''}</li>`).join('')}</ul>`).join('\n');
  const html = `<p>Is waqt Pakistan mein <b>${open.length} sarkari naukriyan</b> open hain – National Jobs Portal, NTS, armed forces, public service commissions aur doosre idaron se. Neeche department-wise list hai; poori detail, eligibility aur official apply link PakJobs Daily app mein dekhein.</p>\n${groups}\n${cta(pkg, 'roundup')}\n${DISCLAIMER}`;
  return { title, labels: ['Govt Jobs', 'Weekly Jobs'], html };
}

const ALLOWED = new Set(['p', 'h2', 'h3', 'ul', 'ol', 'li', 'b', 'strong', 'i', 'em', 'br']);

// Validates a Gemini guide {title, labels, html}. Returns { post, problems }.
export function checkGuide(g, { usedTitles = [] } = {}) {
  const problems = [];
  const title = String(g?.title || '').trim();
  const html = String(g?.html || '').trim();
  const labels = (Array.isArray(g?.labels) ? g.labels : []).map((l) => String(l).trim()).filter((l) => /^[\w .'-]{2,30}$/.test(l)).slice(0, 4);
  if (title.length < 15 || title.length > 100) problems.push('title length');
  if (usedTitles.some((t) => t.toLowerCase() === title.toLowerCase())) problems.push('duplicate title');
  for (const [, tag] of html.matchAll(/<\/?\s*([a-z0-9]+)[^>]*>/gi)) if (!ALLOWED.has(tag.toLowerCase())) problems.push(`tag <${tag}>`);
  if (/<[a-z0-9]+\s+[^>]+>/i.test(html)) problems.push('attributes not allowed');
  if (/www\.|https?:|\.com\b|\.pk\b/i.test(html + title)) problems.push('links not allowed');
  if (/\bRs\.?\s*\d|rupees?\s*\d|\d[\d,]*\s*(rs|rupees)\b/i.test(html)) problems.push('no money figures');
  if (/official app/i.test(html + title)) problems.push('not an official app');
  problems.push(...honestyProblems(html.replace(/https?:\/\//g, '') + ' ' + title));
  const words = html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  if (words < 350) problems.push(`too short (${words} words)`);
  return { post: { title: title.replace(/[<>]/g, ''), labels: labels.length ? labels : ['Guides'], html }, problems: [...new Set(problems)] };
}

export function guidePrompt({ usedTitles, lang }) {
  return `You write helpful blog posts for Pakistani job seekers on the blog "PakJobs Daily – Govt Jobs".
Write ONE new, original guide in ${lang === 'ur-roman' ? 'Roman Urdu (Urdu in English letters, simple words)' : 'simple English'}.
Topic: anything practical about finding, applying, preparing for or staying safe while looking for government jobs in Pakistan
(tests like NTS/PPSC/FPSC/ETEA, documents, domicile, CV, interview, age relaxation, job scams, typing tests, physical tests etc.).
Do NOT repeat these existing titles: ${usedTitles.slice(-40).join(' | ') || '(none)'}.
Rules: 450-800 words. Honest, general advice only. No exact salaries, fees, seat counts or dates (they change; say "check the official advertisement").
No links, no URLs, no website names with domains, no phone numbers. Do not claim to be official. No promises or guarantees.
Do not mention any app (a call-to-action is added separately).
HTML: only <p>, <h2>, <h3>, <ul>, <ol>, <li>, <b>, <i>, <br> with NO attributes.
Return JSON: {"title": "...", "labels": ["2-3 short labels"], "html": "..."}`;
}

// Day of week (0=Sun) and YYYY-MM-DD at a UTC offset.
export function localDay(offsetH, now = Date.now()) {
  const d = new Date(now + offsetH * 3600e3);
  return { dow: d.getUTCDay(), day: d.toISOString().slice(0, 10) };
}
