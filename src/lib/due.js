// Pure decision logic for the publisher (unit-tested): what is due, late, over cap.
import { riyadhParts, ymd } from './time.js';

export const riyadhDay = (iso) => ymd(riyadhParts(new Date(iso)));

// batches: [{ file, data: { posts } }]
// returns { due: [{ batch, post }], missed: [{ batch, post }], capped: [...] }
export function selectDue(batches, { now = new Date(), settings, apps, onlyId, force = false }) {
  const lateMs = (settings.publish?.max_late_hours ?? 24) * 3600000;
  const enabled = settings.platforms || {};
  const live = new Set(apps.filter((a) => a.status === 'live').map((a) => a.id));
  const today = riyadhDay(now.toISOString());

  // posts already published today per app|platform
  const used = {};
  for (const { data } of batches) {
    for (const p of data.posts) {
      if (p.status === 'posted' && p.posted_at && riyadhDay(p.posted_at) === today) {
        used[`${p.app}|${p.platform}`] = (used[`${p.app}|${p.platform}`] || 0) + 1;
      }
    }
  }

  const out = { due: [], missed: [], capped: [] };
  const all = batches.flatMap((batch) => batch.data.posts.map((post) => ({ batch, post })))
    .sort((a, b) => a.post.scheduled_at.localeCompare(b.post.scheduled_at));
  for (const item of all) {
    const p = item.post;
    if (onlyId && p.id !== onlyId) continue;
    if (p.status !== 'scheduled') continue;
    if (!enabled[p.platform]) continue;
    if (!force && !live.has(p.app)) continue;
    const at = Date.parse(p.scheduled_at);
    if (!force) {
      if (at > now.getTime()) continue;
      if (now.getTime() - at > lateMs) { out.missed.push(item); continue; }
      const key = `${p.app}|${p.platform}`;
      const cap = settings.daily_caps?.[p.platform] ?? 1;
      if ((used[key] || 0) >= cap) { out.capped.push(item); continue; }
      used[key] = (used[key] || 0) + 1;
    }
    out.due.push(item);
  }
  return out;
}

export const isTerminal = (p) => ['posted', 'failed', 'missed'].includes(p.status);
