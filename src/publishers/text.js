// Final text per platform. Links are not clickable on Instagram, so it gets no URL
// (the Play link sits in the profile). Caption is shortened, never the link.
const LIMITS = { telegram: 1024, threads: 500, instagram: 2200, facebook: 60000, linkedin: 3000 };

const cut = (s, n) => (s.length <= n ? s : s.slice(0, Math.max(n - 1, 0)).trimEnd() + '…');

export function postText(post) {
  const tags = post.platform === 'threads' ? (post.hashtags || []).slice(0, 1) : post.hashtags || []; // Threads: one topic tag
  const tail = [tags.join(' '), post.platform === 'instagram' ? '' : post.link].filter(Boolean).join('\n\n');
  const limit = LIMITS[post.platform] ?? 2000;
  const room = limit - (tail ? tail.length + 2 : 0);
  return [cut(post.caption, room), tail].filter(Boolean).join('\n\n');
}
