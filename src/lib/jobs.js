// Pure logic for "new job" + "last date soon" posts (unit-tested). Ported from
// pakjobs-daily/scripts/new-jobs-post.mjs. Every link is the direct Play Store link.
export const dayAt = (offsetH, n = 0, now = Date.now()) =>
  new Date(now + offsetH * 3600e3 + n * 86400e3).toISOString().slice(0, 10);

const FRESH_DAYS = 3; // never dump an old backlog: jobs first seen earlier are skipped silently

// state per platform: { posted: [], reminded: [] }
export function pickJobs(jobs, st, { offsetH = 5, now = Date.now() } = {}) {
  const today = dayAt(offsetH, 0, now);
  const soon = [dayAt(offsetH, 1, now), dayAt(offsetH, 2, now)];
  const posted = new Set(st.posted), reminded = new Set(st.reminded);
  const open = jobs.filter((j) => j.id && (!j.lastDate || j.lastDate >= today));
  const cutoff = now - FRESH_DAYS * 86400e3;
  const unposted = open.filter((j) => !posted.has(j.id));
  const stale = unposted.filter((j) => j.firstSeen && Date.parse(j.firstSeen) < cutoff);
  const staleIds = new Set(stale.map((j) => j.id));
  const fresh = unposted.filter((j) => !staleIds.has(j.id)).sort((a, b) => String(b.firstSeen).localeCompare(String(a.firstSeen)));
  const freshIds = new Set(fresh.map((j) => j.id));
  const remind = open.filter((j) => soon.includes(j.lastDate) && !reminded.has(j.id) && !freshIds.has(j.id))
    .sort((a, b) => a.lastDate.localeCompare(b.lastDate));
  return { fresh, remind, stale, soon };
}

const fmt = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

export function jobsText({ fresh, remind, soon }, { platform, link, max = 8 }) {
  const left = (d) => (d === soon[0] ? 'KAL last date hai!' : 'Sirf 2 din baqi!');
  const tags = '#GovtJobs #PakistanJobs #SarkariNaukri #JobsInPakistan';
  const cta = '🔔 Har nayi job aur last date ka reminder seedha mobile par (apne district ke hisab se). Free app:';

  if (platform === 'threads') {
    // 500-char limit: short lines, fewest jobs that fit
    for (let n = Math.min(3, fresh.length + remind.length); n >= 1; n--) {
      const line = (j, r) => `🔹 ${j.title}${j.lastDate ? ` – ${r ? '⏰ ' : ''}last date ${fmt(j.lastDate)}` : ''}`;
      const items = [...fresh.map((j) => line(j)), ...remind.map((j) => line(j, true))];
      const head = fresh.length ? `🆕 ${fresh.length} nayi sarkari job${fresh.length > 1 ? 's' : ''} aa gayi!` : '⏰ Last date qareeb!';
      const more = items.length > n ? `\n➕ ${items.length - n} aur app mein` : '';
      const t = `${head}\n\n${items.slice(0, n).join('\n')}${more}\n\n#GovtJobs\n${link}`;
      if (t.length <= 500) return t;
    }
    const t = `🆕 Nayi sarkari jobs aa gayi! Detail free app mein:\n\n#GovtJobs\n${link}`;
    return t;
  }

  const block = (j, r) =>
    `🔹 ${j.title}${j.grade ? ` (${j.grade})` : ''}\n   🏢 ${j.organization || ''}` +
    `${j.cities?.length ? `\n   📍 ${j.cities.slice(0, 4).join(', ')}` : ''}${j.qualification ? ` · 🎓 ${j.qualification}` : ''}` +
    `${j.lastDate ? `\n   ⏳ Last date: ${fmt(j.lastDate)}${r ? ` – ${left(j.lastDate)}` : ''}` : ''}`;
  const parts = [];
  if (fresh.length) {
    parts.push(`${fresh.length === 1 ? '🆕 Nayi Job Aa Gayi!' : `🆕 ${fresh.length} Nayi Jobs Aa Gayi!`}\n\n` +
      fresh.slice(0, max).map((j) => block(j)).join('\n\n') +
      (fresh.length > max ? `\n\n➕ ${fresh.length - max} aur nayi jobs app mein dekhein` : ''));
  }
  if (remind.length) {
    parts.push(`⏰ LAST DATE QAREEB! Jaldi apply karein – ${remind.length === 1 ? 'is job' : `in ${remind.length} jobs`} ki last date 1-2 din mein hai:\n\n` +
      remind.slice(0, max).map((j) => block(j, true)).join('\n\n') +
      (remind.length > max ? `\n\n➕ ${remind.length - max} aur app mein dekhein` : ''));
  }
  return `${parts.join('\n\n━━━━━━━━━━━━\n\n')}\n\n${cta}\n${link}\n\n${tags}`;
}

export function jobsLink(packageName, platform, kind) {
  const referrer = encodeURIComponent(`utm_source=${platform}&utm_medium=${kind}&utm_campaign=appgrowth`);
  return `https://play.google.com/store/apps/details?id=${packageName}&referrer=${referrer}`;
}
