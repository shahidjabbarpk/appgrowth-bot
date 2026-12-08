// Pure helpers for weekly insights: normalize platform metrics, score, CSV merge, summary.
export const METRICS = ['reach', 'views', 'likes', 'comments', 'shares', 'saves', 'clicks'];
export const CSV_COLS = ['app', 'platform', 'post_id', 'source', 'type', 'template', 'language', 'posted_at', ...METRICS, 'score', 'url', 'collected_at'];

const v = (rows, name) => {
  const r = rows.find((d) => d.name === name);
  const x = r?.values?.[0]?.value ?? r?.total_value?.value;
  return typeof x === 'object' && x ? Object.values(x).reduce((a, b) => a + (Number(b) || 0), 0) : Number(x) || 0;
};
const obj = (rows, name) => rows.find((d) => d.name === name)?.values?.[0]?.value || {};

export function fromFacebook(rows) {
  const act = obj(rows, 'post_activity_by_action_type');
  return {
    reach: v(rows, 'post_total_media_view_unique'), views: v(rows, 'post_media_view'), clicks: v(rows, 'post_clicks'),
    likes: v(rows, 'post_reactions_by_type_total'), comments: Number(act.comment) || 0, shares: Number(act.share) || 0, saves: 0,
  };
}
export function fromInstagram(rows) {
  return { reach: v(rows, 'reach'), views: v(rows, 'views'), likes: v(rows, 'likes'), comments: v(rows, 'comments'), shares: v(rows, 'shares'), saves: v(rows, 'saved'), clicks: 0 };
}
export function fromThreads(rows) {
  return { reach: 0, views: v(rows, 'views'), likes: v(rows, 'likes'), comments: v(rows, 'replies'), shares: v(rows, 'reposts') + v(rows, 'quotes') + v(rows, 'shares'), saves: 0, clicks: 0 };
}

export const score = (m) => m.likes + 2 * m.comments + 3 * m.shares + 3 * m.saves + m.clicks;

// Posts to measure: our batch posts + new-jobs digests, posted on a measurable platform since `sinceIso`.
export function postsToMeasure({ batches, jobsStates, sinceIso, platforms = ['facebook', 'instagram', 'threads'] }) {
  const out = [];
  for (const b of batches) for (const p of b.posts || []) {
    if (p.status === 'posted' && p.remote_id && platforms.includes(p.platform) && p.posted_at >= sinceIso) {
      out.push({ app: p.app || b.app, platform: p.platform, post_id: p.remote_id, source: 'batch', type: p.type, template: p.image_template, language: p.language, posted_at: p.posted_at, url: p.url, caption: p.caption });
    }
  }
  for (const [app, st] of Object.entries(jobsStates)) for (const l of st.log || []) {
    if (l.remote_id && platforms.includes(l.platform) && (l.posted_at || l.day) >= sinceIso.slice(0, 10)) {
      out.push({ app, platform: l.platform, post_id: l.remote_id, source: 'jobs', type: l.kind || 'jobs', template: '', language: '', posted_at: l.posted_at || l.day, url: l.url, caption: '' });
    }
  }
  return out;
}

const cell = (x) => { const s = String(x ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function parseCsv(text) {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return [];
  const head = lines[0].split(',');
  return lines.slice(1).map((line) => {
    const cells = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { cells.push(cur); cur = ''; } else cur += c;
    }
    cells.push(cur);
    return Object.fromEntries(head.map((h, i) => [h, cells[i] ?? '']));
  });
}
// Upsert by platform+post_id (latest metrics win).
export function mergeCsv(oldText, rows) {
  const map = new Map(parseCsv(oldText || '').map((r) => [`${r.platform}:${r.post_id}`, r]));
  for (const r of rows) map.set(`${r.platform}:${r.post_id}`, r);
  return [CSV_COLS.join(','), ...[...map.values()].map((r) => CSV_COLS.map((c) => cell(r[c])).join(','))].join('\n') + '\n';
}

// Per-app summary for the next content batch + the Telegram report.
export function summarize(rows) {
  const byApp = {};
  for (const r of rows) (byApp[r.app] ||= []).push(r);
  const out = {};
  for (const [app, list] of Object.entries(byApp)) {
    const totals = {};
    for (const r of list) {
      const t = (totals[r.platform] ||= { posts: 0, ...Object.fromEntries(METRICS.map((m) => [m, 0])) });
      t.posts++;
      for (const m of METRICS) t[m] += Number(r[m]) || 0;
    }
    const ranked = list.filter((r) => r.source === 'batch').sort((a, b) => b.score - a.score);
    const brief = (r) => ({ platform: r.platform, type: r.type, template: r.template, language: r.language, score: r.score, caption: String(r.caption || '').slice(0, 80) });
    out[app] = {
      week_ending: new Date().toISOString().slice(0, 10), totals,
      top: ranked.slice(0, 3).map(brief),
      bottom: ranked.length > 3 ? ranked.slice(-3).reverse().map(brief) : [],
      jobs_posts: list.filter((r) => r.source === 'jobs').length,
    };
  }
  return out;
}

export function reportText(summary, days = 7) {
  const lines = [`📊 Insights (last ${days} days)`];
  for (const [app, s] of Object.entries(summary)) {
    lines.push(`\n${app}`);
    for (const [p, t] of Object.entries(s.totals)) lines.push(`• ${p}: ${t.posts} posts | reach ${t.reach} | views ${t.views} | likes ${t.likes} | comments ${t.comments} | shares ${t.shares}${t.saves ? ` | saves ${t.saves}` : ''}${t.clicks ? ` | clicks ${t.clicks}` : ''}`);
    if (s.top[0]) lines.push(`🏆 Best: ${s.top[0].platform}/${s.top[0].type}/${s.top[0].template} (score ${s.top[0].score})`);
    if (s.bottom[0]) lines.push(`🔻 Weakest: ${s.bottom[0].platform}/${s.bottom[0].type}/${s.bottom[0].template} (score ${s.bottom[0].score})`);
  }
  lines.push('\nTelegram channel stats Bot API se nahi milte (sirf FB/IG/Threads).');
  return lines.join('\n');
}
