// Final text per platform. Links are not clickable on Instagram, so it gets no URL
// (the Play link sits in the profile). Caption is shortened, never the link.
const LIMITS = { telegram: 1024, threads: 500, instagram: 2200, facebook: 60000, linkedin: 3000 };

const cut = (s, n) => (s.length <= n ? s : s.slice(0, Math.max(n - 1, 0)).trimEnd() + '…');

export function postText(post) {
  if (post.raw_text) { // already final (e.g. new-jobs posts) – still never over the platform limit
    const limit = post.platform === 'telegram' ? 4096 : LIMITS[post.platform] ?? 2000;
    if (post.raw_text.length <= limit) return post.raw_text;
    const keep = post.raw_text.slice(-400); // tail = call to action + Play link + tags
    return `${post.raw_text.slice(0, limit - keep.length - 3).trimEnd()}
…
${keep}`;
  }
  const tags = post.platform === 'threads' ? (post.hashtags || []).slice(0, 1) : post.hashtags || []; // Threads: one topic tag
  const tail = [tags.join(' '), post.platform === 'instagram' ? '' : post.link].filter(Boolean).join('\n\n');
  // Telegram: 1024 is the photo-caption limit; a plain text message may be 4096
  const limit = post.platform === 'telegram' && !post.images?.length ? 4096 : LIMITS[post.platform] ?? 2000;
  const room = limit - (tail ? tail.length + 2 : 0);
  return [cut(post.caption, room), tail].filter(Boolean).join('\n\n');
}
