// Post schema + honesty rules. Used by the generator, /make-posts import and the publisher.
export const POST_TYPES = ['feature', 'how_to', 'problem_solution', 'carousel', 'update', 'question', 'occasion'];
export const TEMPLATES = ['hero', 'phone', 'tip', 'question', 'split', 'occasion', 'update', 'carousel'];
export const STATUSES = ['draft', 'scheduled', 'posted', 'failed'];

// Max caption length we allow per platform (caption + hashtags + link must fit).
export const CAPTION_LIMITS = { facebook: 1500, instagram: 2000, threads: 480, linkedin: 2500, telegram: 900 };

const BANNED = [
  [/#\s?1\b|number\s*one|no\.?\s*1\b/i, 'no "#1 / number one" claims'],
  [/guarantee|guaranteed|100\s*%/i, 'no guarantees'],
  [/\b(lakh|lakhs|million|thousand)s?\s+(of\s+)?(downloads|users|installs)/i, 'no download/user counts'],
  [/\b(best|top)\s+(app|job app|application)\b/i, 'no "best/top app" claims'],
  [/sab\s+se\s+(behtareen|acha|achi)\s+app/i, 'no "best app" claims'],
  [/پاکستان کی (سب سے )?بہترین ایپ|نمبر\s?1/u, 'no "best app" claims'],
  [/rate us|5[- ]?star|give us .* stars/i, 'never ask for ratings'],
  [/https?:\/\//i, 'no URLs in caption (link is added separately)'],
  [/\bverified\b|مصدقہ|تصدیق شدہ/iu, 'say "from official sources", not "verified"'],
];

export function honestyProblems(text) {
  return BANNED.filter(([re]) => re.test(text)).map(([, msg]) => msg);
}

// Full text as it will appear on the platform.
export function fullText(post) {
  const tags = (post.hashtags || []).join(' ');
  return [post.caption, tags, post.link].filter(Boolean).join('\n\n');
}

export function validatePost(p, { apps, platforms } = {}) {
  const errs = [];
  const where = `post ${p.id || '?'}`;
  for (const f of ['id', 'app', 'platform', 'language', 'scheduled_at', 'caption', 'link', 'image_template', 'image_text', 'status', 'type']) {
    if (!p[f] && p[f] !== 0) errs.push(`${where}: missing ${f}`);
  }
  if (p.type && !POST_TYPES.includes(p.type)) errs.push(`${where}: bad type ${p.type}`);
  if (p.image_template && !TEMPLATES.includes(p.image_template)) errs.push(`${where}: bad image_template ${p.image_template}`);
  if (p.status && !STATUSES.includes(p.status)) errs.push(`${where}: bad status ${p.status}`);
  if (platforms && !platforms.includes(p.platform)) errs.push(`${where}: platform ${p.platform} not enabled`);
  if (apps) {
    const app = apps.find((a) => a.id === p.app);
    if (!app) errs.push(`${where}: unknown app ${p.app}`);
    else if (!app.languages.includes(p.language)) errs.push(`${where}: language ${p.language} not in app languages`);
  }
  if (!Array.isArray(p.hashtags) || p.hashtags.length < 3 || p.hashtags.length > 8) errs.push(`${where}: needs 3-8 hashtags`);
  else if (p.hashtags.some((h) => !/^#[\p{L}\p{N}_]+$/u.test(h))) errs.push(`${where}: hashtags must look like #Word`);
  if (p.scheduled_at && Number.isNaN(Date.parse(p.scheduled_at))) errs.push(`${where}: bad scheduled_at`);
  if (p.link && !/^https:\/\/play\.google\.com\/store\/apps\/details\?id=[\w.]+&referrer=utm_source%3D\w+%26utm_medium%3Dsocial%26utm_campaign%3Dappgrowth$/.test(p.link)) {
    errs.push(`${where}: link must be the Play link with referrer`);
  }
  if ((p.image_text || '').length > 70) errs.push(`${where}: image_text over 70 chars`);
  const limit = CAPTION_LIMITS[p.platform];
  if (limit && fullText(p).length > limit) errs.push(`${where}: too long for ${p.platform} (${fullText(p).length}/${limit})`);
  for (const h of honestyProblems(`${p.caption} ${p.image_text} ${p.image_sub || ''}`)) errs.push(`${where}: ${h}`);
  return errs;
}

// Same caption on two platforms = not adapted.
export function duplicateCaptionProblems(posts) {
  const seen = new Map();
  const errs = [];
  for (const p of posts) {
    const key = p.caption.trim().toLowerCase();
    if (seen.has(key)) errs.push(`post ${p.id}: same caption as ${seen.get(key)} — adapt per platform`);
    else seen.set(key, p.id);
  }
  return errs;
}
