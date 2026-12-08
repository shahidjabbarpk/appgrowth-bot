// Pure helpers for the daily "today's jobs" digest and the manual-task reminder texts.
// Only real jobs from the app's own feed. Never fees, never "guaranteed".
const fmt = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const clean = (s, n = 90) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);

// Jobs first seen today (feed time zone) that are still open.
export function todaysJobs(jobs, today) {
  return jobs.filter((j) => j.id && j.title && String(j.firstSeen || '').slice(0, 10) === today && (!j.lastDate || j.lastDate >= today))
    .sort((a, b) => String(a.lastDate || '9999').localeCompare(String(b.lastDate || '9999')));
}

export const cityOf = (j) => (Array.isArray(j.cities) && j.cities.length ? j.cities[0] : 'All Pakistan');

export function groupByCity(jobs) {
  const m = new Map();
  for (const j of jobs) { const c = cityOf(j); if (!m.has(c)) m.set(c, []); m.get(c).push(j); }
  return [...m].sort((a, b) => b[1].length - a[1].length);
}

const line = (j) => `• ${clean(j.title)}${j.organization ? ` – ${clean(j.organization, 50)}` : ''}${j.lastDate ? ` (last date ${fmt(j.lastDate)})` : ''}`;

export function digestText(jobs, { today, link, maxLines = 25, maxChars = 3800 }) {
  if (!jobs.length) return '';
  const head = `📋 Aaj ki nayi sarkari naukriyan – ${fmt(today)} (${jobs.length})\nCity ke hisaab se:`;
  const tail = `\n\nPoori detail, eligibility aur official apply link app mein. Har job ka official ishtihar zaroor check karein; naukri ke liye kabhi kisi ko paise na dein.\n📲 Free app: ${link}\n\n#GovtJobs #PakistanJobs #SarkariNaukri`;
  const parts = [];
  let n = 0;
  for (const [city, list] of groupByCity(jobs)) {
    if (n >= maxLines) break;
    const take = list.slice(0, Math.max(1, Math.min(list.length, maxLines - n)));
    n += take.length;
    parts.push(`\n📍 ${clean(city, 40)} (${list.length})\n${take.map(line).join('\n')}${list.length > take.length ? `\n  + ${list.length - take.length} aur` : ''}`);
  }
  let body = parts.join('\n');
  const room = maxChars - head.length - tail.length;
  if (body.length > room) body = body.slice(0, body.lastIndexOf('\n', room)) + '\n…';
  return `${head}\n${body}${tail}`;
}

// Ready-to-copy texts for tasks that have no official API (FB groups, WhatsApp Channel, Pinterest, Quora).
export function manualTexts(jobs, { today, links, imageUrl }) {
  const top = jobs.slice(0, 6).map((j) => `✅ ${clean(j.title, 70)}${cityOf(j) !== 'All Pakistan' ? `, ${clean(cityOf(j), 25)}` : ''}${j.lastDate ? ` – last date ${fmt(j.lastDate)}` : ''}`).join('\n');
  const intro = jobs.length ? `Aaj ${jobs.length} nayi sarkari naukriyan aayi hain:\n${top}` : 'Roz nayi sarkari naukriyan aati hain – apne district ki jobs ka alert mobile par paayein.';
  return {
    fb_groups: `${intro}\n\nHar job ki poori detail, last date reminder aur official link is free app mein:\n${links.fb_groups}`,
    whatsapp: `*PakJobs Daily – ${fmt(today)}*\n\n${intro}\n\n📲 Free app: ${links.whatsapp}`,
    pinterest: `Govt Jobs in Pakistan – ${fmt(today)}\n${jobs.length ? `${jobs.length} new government jobs today. ` : ''}Daily job alerts, last date reminders, mock tests and CV maker.\nLink: ${links.pinterest}${imageUrl ? `\nImage: ${imageUrl}` : ''}`,
    quora: `Quora: "How to find government jobs in Pakistan?" jaise kisi sawal ka apne alfaaz mein jawab dein (NJP / PSC websites batayein) aur aakhir mein disclosure ke saath app link: "I made this free app: ${links.quora}"`,
  };
}
