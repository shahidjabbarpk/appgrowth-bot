// Pure ASO helpers: compliance block, listing validation (limits + Play metadata policy), rankings CSV, report.
import { honestyProblems } from './posts.js';

const SOURCE_URL = /https?:\/\/[^\s)]*(\.gov\.pk|\.gop\.pk|\.gob\.pk|nts\.org\.pk)[^\s)]*/gi;
const FOOTER = /\n[^\n]*(Website|ویب سائٹ)\s*:/;

// Splits a full description into the locked compliance block (disclaimer + official sources, up to the
// paragraph after the last official source link), the editable body, and the locked footer (website/privacy/contact).
export function splitFull(full) {
  let last = -1;
  for (const m of full.matchAll(SOURCE_URL)) last = m.index + m[0].length;
  let prefixEnd = 0;
  if (last >= 0) {
    const a = full.indexOf('\n\n', last);
    const b = a >= 0 ? full.indexOf('\n\n', a + 2) : -1;
    // include the short paragraph right after the list ("results ... are from these official websites")
    prefixEnd = a < 0 ? full.length : (b >= 0 && b - a < 300 && !/^\s*\S*\p{Extended_Pictographic}/u.test(full.slice(a + 2, b)) ? b : a);
  }
  const f = full.slice(prefixEnd).search(FOOTER);
  const footerStart = f >= 0 ? prefixEnd + f : full.length;
  return { prefix: full.slice(0, prefixEnd).trim(), body: full.slice(prefixEnd, footerStart).trim(), footer: full.slice(footerStart).trim() };
}
export const joinFull = ({ prefix, body, footer }) => [prefix, body, footer].filter(Boolean).join('\n\n');

const CLAIMS = /#\s?1\b|\b(best|no\.?\s?1|number\s*one|top|free|official)\b|بہترین|نمبر\s?1|مفت|سرکاری ایپ(?! نہیں)/i;
const STOP = new Set('the a an and or of in for to on with your you is are be by from at as it this that all any our we jobs job ke ki ka aur mein se ko hai par اور کے کی کا میں سے کو ہے ہیں پر یا اپنے ایک'.split(' '));

export function listingProblems(l, { limits, competitorNames = [], current, lockTitle, keepCompliance }) {
  const p = [];
  const { title = '', shortDescription = '', fullDescription = '' } = l;
  if (!title.trim() || title.length > limits.title_max) p.push(`title length ${title.length}/${limits.title_max}`);
  if (shortDescription.length < 20 || shortDescription.length > limits.short_description_max) p.push(`short description length ${shortDescription.length}/${limits.short_description_max}`);
  if (fullDescription.length < 500 || fullDescription.length > limits.full_description_max) p.push(`full description length ${fullDescription.length}/${limits.full_description_max}`);
  if (lockTitle && current && title !== current.title) p.push('title is locked');
  if (!lockTitle || !current || title !== current.title) {
    if (/\p{Extended_Pictographic}/u.test(title)) p.push('no emoji in title');
    if (/\b[A-Z]{5,}\b/.test(title)) p.push('no ALL CAPS in title');
    if (CLAIMS.test(title)) p.push('no best/#1/top/free/official in title');
  }
  if (CLAIMS.test(shortDescription)) p.push('no best/#1/top/free/official in short description');
  for (const msg of honestyProblems(`${title} ${shortDescription} ${fullDescription}`.replace(/https?:\/\/\S+/g, ''))) if (!/URLs/.test(msg)) p.push(msg);
  const text = `${title} ${shortDescription} ${fullDescription}`.toLowerCase();
  for (const n of competitorNames) if (n.length >= 4 && text.includes(n.toLowerCase())) p.push(`competitor name "${n}"`);
  if (/"[^"]{10,}"\s*[-–—]\s*\p{L}+/u.test(fullDescription) || /\b(review|testimonial)s?\s*:/i.test(fullDescription)) p.push('no testimonials');
  // keyword stuffing: any word used more than 8 times in the editable body
  const counts = {};
  for (const w of splitFull(fullDescription).body.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []) if (!STOP.has(w)) counts[w] = (counts[w] || 0) + 1;
  const stuffed = Object.entries(counts).filter(([, n]) => n > 8).map(([w]) => w);
  if (stuffed.length) p.push(`keyword repeated too often: ${stuffed.join(', ')}`);
  if (keepCompliance && current) {
    const c = splitFull(current.fullDescription), n = splitFull(fullDescription);
    if (c.prefix && n.prefix !== c.prefix) p.push('compliance block (disclaimer + official sources) changed');
    if (c.footer && n.footer !== c.footer) p.push('footer (website/privacy/contact) changed');
  }
  return [...new Set(p)];
}

export function rankingsCsv(oldText, rows) {
  const head = 'date,country,keyword,rank';
  const lines = (oldText || head).trim().split('\n');
  if (lines[0] !== head) lines.unshift(head);
  const keep = lines.filter((l, i) => i === 0 || !rows.some((r) => l.startsWith(`${r.date},${r.country},"${r.keyword}",`)));
  return [...keep, ...rows.map((r) => `${r.date},${r.country},"${r.keyword}",${r.rank}`)].join('\n') + '\n';
}
export function previousRanks(csvText, before) {
  const out = {};
  for (const l of (csvText || '').trim().split('\n').slice(1)) {
    const m = l.match(/^([\d-]+),(\w+),"(.*)",(\d+)$/);
    if (m && m[1] < before) out[m[3]] = Number(m[4]);
  }
  return out;
}

const rankStr = (r) => (r ? `#${r}` : '50 se bahar');
export function reportMd({ app, month, ranks, prev, suggestions, competitors, current, proposed, problems, extras }) {
  const L = [`# ASO report – ${app.name} – ${month}`, '', '_Ye report bot ne banayi hai. PR merge karne par hi listing Play par jayegi._', '', '## Keyword ranking (Play search, Pakistan)', '', '| Keyword | Ab | Pichli dafa |', '|---|---|---|'];
  for (const r of ranks) L.push(`| ${r.keyword} | ${rankStr(r.rank)} | ${prev[r.keyword] !== undefined ? rankStr(prev[r.keyword]) : '–'} |`);
  L.push('', '## Log kya search karte hain (Play suggestions)', '', suggestions.map((s) => `\`${s}\``).join(', ') || '–');
  L.push('', '## Top competitors', '', ...competitors.slice(0, 8).map((c) => `- ${c.title} (${c.installs || '?'} installs, ★${c.score ? Number(c.score).toFixed(1) : '–'})`));
  L.push('', '## Proposed listing');
  for (const [lang, l] of Object.entries(proposed)) {
    const c = current[lang] || {};
    L.push('', `### ${lang}`, '', `- Title: ${l.title === c.title ? `${l.title} _(same)_` : `~~${c.title || ''}~~ → **${l.title}**`} (${l.title.length}/30)`, `- Short: ${l.shortDescription === c.shortDescription ? '_(same)_ ' : ''}${l.shortDescription} (${l.shortDescription.length}/80)`, `- Full description: ${l.fullDescription === c.fullDescription ? '_(same)_' : `badli – ${l.fullDescription.length}/4000 chars (disclaimer + official sources waisa hi)`}`);
    if (problems[lang]?.length) L.push(`- ⚠️ Is zabaan ka proposal policy check pass nahi kar saka (${problems[lang].join('; ')}) – purani listing hi rakhi gayi.`);
  }
  if (extras?.screenshot_captions?.length) L.push('', '## Screenshot captions (suggestion)', '', ...extras.screenshot_captions.map((s) => `- ${s}`));
  if (extras?.feature_graphic_text) L.push('', '## Feature graphic text (suggestion)', '', extras.feature_graphic_text);
  if (extras?.notes) L.push('', '## Mashwara', '', extras.notes);
  L.push('', '## Policy checks', '', '- Title ≤30, short ≤80, full ≤4000 (code mein check)', '- Best/#1/top/free/official claims, emoji/ALL CAPS title, competitor names, fake testimonials, keyword stuffing: check', '- Disclaimer + official source links ("Misleading Claims" fix) har zabaan mein waisa hi');
  return L.join('\n') + '\n';
}
