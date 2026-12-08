// Instagram (business account linked to the FB Page) via Graph API content publishing.
// Needs public JPEG URLs (raw.githubusercontent of this public repo).
import { fetchJson, form } from '../lib/http.js';
import { secret } from '../lib/env.js';
import { postText } from './text.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function publish(post, { imageUrls, settings, retries }) {
  const ig = secret('IG_USER_ID', post.app);
  const token = secret('META_PAGE_TOKEN', post.app);
  if (!ig || !token) throw new Error('instagram: IG_USER_ID / META_PAGE_TOKEN not set');
  if (!imageUrls.length) throw new Error('instagram: post has no image');
  const g = `https://graph.facebook.com/${settings.api.meta_graph_version}`;
  const o = { retries, label: 'instagram', timeoutMs: 120000 };
  const create = (params) => fetchJson(`${g}/${ig}/media`, { method: 'POST', body: form({ ...params, access_token: token }) }, o);

  const waitReady = async (id) => {
    for (let i = 0; i < 20; i++) {
      const s = await fetchJson(`${g}/${id}?fields=status_code,status&access_token=${token}`, {}, o);
      if (s.status_code === 'FINISHED') return;
      if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`instagram: container ${s.status_code} ${s.status || ''}`);
      await sleep(5000);
    }
    throw new Error('instagram: container not ready after 100s');
  };

  const caption = postText(post);
  let container;
  if (imageUrls.length > 1) {
    const children = [];
    for (const url of imageUrls.slice(0, 10)) {
      const c = await create({ image_url: url, is_carousel_item: true });
      await waitReady(c.id);
      children.push(c.id);
    }
    container = (await create({ media_type: 'CAROUSEL', children: children.join(','), caption })).id;
  } else {
    container = (await create({ image_url: imageUrls[0], caption })).id;
  }
  await waitReady(container);
  const { id } = await fetchJson(`${g}/${ig}/media_publish`, { method: 'POST', body: form({ creation_id: container, access_token: token }) }, o);
  const info = await fetchJson(`${g}/${id}?fields=permalink&access_token=${token}`, {}, o).catch(() => ({}));
  return { remote_id: id, url: info.permalink || '' };
}
