// Turns raw model output into final, validated, scheduled posts.
import { addDays, riyadhIso, isoWeek } from '../lib/time.js';
import { playLink } from '../lib/links.js';
import { validatePost, duplicateCaptionProblems } from '../lib/posts.js';

const normTag = (h) => `#${String(h).replace(/^#+/, '').replace(/[^\p{L}\p{N}_]/gu, '')}`;

// Assign real times: requested day, slots from settings, never above the daily cap.
export function schedule(raw, { weekStart, settings }) {
  const slots = settings.posting_slots;
  const used = {}; // `${platform}|${day}` -> count
  return raw.map((p) => {
    const cap = settings.daily_caps?.[p.platform] ?? 1;
    let day = Math.min(Math.max(parseInt(p.day, 10) || 1, 1), 7);
    for (let tries = 0; tries < 7 && (used[`${p.platform}|${day}`] || 0) >= cap; tries++) day = (day % 7) + 1;
    const n = used[`${p.platform}|${day}`] || 0;
    used[`${p.platform}|${day}`] = n + 1;
    // offset per platform so platforms don't all fire in the same slot
    const pi = ['telegram', 'facebook', 'instagram', 'threads', 'linkedin'].indexOf(p.platform);
    const slot = slots[(n + Math.max(pi, 0)) % slots.length];
    return { ...p, day, scheduled_at: riyadhIso(addDays(weekStart, day - 1), slot) };
  });
}

export function finalize(rawPosts, { app, settings, weekStart, status = 'scheduled' }) {
  const week = isoWeek(weekStart);
  const timed = schedule(rawPosts, { weekStart, settings }).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const counters = {};
  return timed.map((p) => {
    counters[p.platform] = (counters[p.platform] || 0) + 1;
    const id = `${app.id}-${week}-${p.platform}-${String(counters[p.platform]).padStart(2, '0')}`;
    const shots = p.type === 'carousel' ? (p.screenshots || []).slice(0, 4) : p.screenshot ? [p.screenshot] : [];
    return {
      id,
      app: app.id,
      platform: p.platform,
      type: p.type,
      language: p.language,
      scheduled_at: p.scheduled_at,
      caption: String(p.caption || '').trim(),
      hashtags: [...new Set((p.hashtags || []).map(normTag))].slice(0, 8),
      link: playLink(app.package_name, p.platform),
      image_template: p.type === 'carousel' ? 'carousel' : p.image_template,
      image_text: String(p.image_text || '').trim(),
      image_sub: p.image_sub ? String(p.image_sub).trim() : undefined,
      screenshots: shots,
      images: [],
      status,
    };
  });
}

export function validateBatch(posts, { apps, settings }) {
  const platforms = Object.keys(settings.platforms).filter((k) => settings.platforms[k]);
  const errs = posts.flatMap((p) => validatePost(p, { apps, platforms }));
  errs.push(...duplicateCaptionProblems(posts));
  for (const p of posts) {
    if (p.type === 'carousel' && !['instagram', 'facebook'].includes(p.platform)) errs.push(`post ${p.id}: carousel only on instagram/facebook`);
    if (p.type === 'carousel' && p.screenshots.length < 2) errs.push(`post ${p.id}: carousel needs 2-4 screenshots`);
  }
  return errs;
}
