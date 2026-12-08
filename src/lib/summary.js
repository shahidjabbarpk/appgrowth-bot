// Builds the daily Telegram summary text (pure, testable).
export function dailySummaryText({ now = new Date(), batches = [], jobsStates = {}, bloggerStates = {}, reviewsStates = {}, threadsExpires = '' }) {
  const since = new Date(now.getTime() - 864e5).toISOString();
  const lines = ['🗓 AppGrowth – last 24h'];
  const counts = {};
  const problems = [];
  for (const b of batches) for (const p of b.posts || []) {
    const when = p.posted_at || p.updated_at || p.scheduled_at || '';
    const touched = p.status === 'posted' ? p.posted_at >= since : ['failed', 'missed'].includes(p.status) && when >= since && when <= now.toISOString();
    if (!touched) continue;
    const c = (counts[p.platform] ||= { posted: 0, failed: 0, missed: 0 });
    c[p.status]++;
    if (p.status !== 'posted') problems.push(`${p.id}: ${p.status}${p.last_error ? ` – ${String(p.last_error).slice(0, 80)}` : ''}`);
  }
  const plat = Object.entries(counts);
  lines.push(plat.length ? `Scheduled posts: ${plat.map(([k, c]) => `${k} ${c.posted}✅${c.failed ? ` ${c.failed}❌` : ''}${c.missed ? ` ${c.missed}⏭` : ''}`).join(', ')}` : 'Scheduled posts: none');

  const jobs = {};
  for (const st of Object.values(jobsStates)) for (const l of st.log || []) {
    if (l.posted_at ? l.posted_at >= since : l.day >= since.slice(0, 10)) jobs[l.platform] = (jobs[l.platform] || 0) + 1;
  }
  const j = Object.entries(jobs);
  lines.push(j.length ? `New-jobs posts: ${j.map(([k, n]) => `${k} ${n}`).join(', ')}` : 'New-jobs posts: none');

  const blog = [];
  for (const st of Object.values(bloggerStates)) for (const p of st.posts || []) if (p.day >= since.slice(0, 10)) blog.push(`${p.kind}: ${p.title}`);
  lines.push(blog.length ? `Blogger: ${blog.join(' | ')}` : 'Blogger: none');

  const rv = { replied: 0, pending: 0 };
  for (const st of Object.values(reviewsStates)) for (const h of Object.values(st.handled || {})) if (h.at >= since && rv[h.status] !== undefined) rv[h.status]++;
  const waiting = Object.values(reviewsStates).reduce((a, st) => a + Object.values(st.handled || {}).filter((h) => h.status === 'pending').length, 0);
  lines.push(`Play reviews: ${rv.replied} replied, ${rv.pending} new drafts${waiting ? ` (${waiting} waiting for approval in GitHub Issues)` : ''}`);

  if (threadsExpires) {
    const days = Math.floor((new Date(threadsExpires) - now) / 864e5);
    if (days <= 10) lines.push(`⚠️ Threads token ${days < 0 ? 'expired' : `expires in ${days} days`} – run: npm run refresh:threads`);
  }
  if (problems.length) lines.push('', 'Problems:', ...problems.slice(0, 10).map((p) => `• ${p}`));
  return lines.join('\n');
}
