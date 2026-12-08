// Threads API: create container (image or text), wait, publish.
import { fetchJson, form } from '../lib/http.js';
import { secret } from '../lib/env.js';
import { postText } from './text.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function publish(post, { imageUrls, settings, retries }) {
  const uid = secret('THREADS_USER_ID', post.app);
  const token = secret('THREADS_TOKEN', post.app);
  if (!uid || !token) throw new Error('threads: THREADS_USER_ID / THREADS_TOKEN not set');
  const g = `https://graph.threads.net/${settings.api.threads_version}`;
  const o = { retries, label: 'threads', timeoutMs: 120000 };
  const text = postText(post);
  const create = (params) => fetchJson(`${g}/${uid}/threads`, { method: 'POST', body: form({ ...params, access_token: token }) }, o);

  const waitReady = async (id) => {
    for (let i = 0; i < 20; i++) {
      const s = await fetchJson(`${g}/${id}?fields=status,error_message&access_token=${token}`, {}, o);
      if (s.status === 'FINISHED') return;
      if (s.status === 'ERROR' || s.status === 'EXPIRED') throw new Error(`threads: container ${s.status} ${s.error_message || ''}`);
      await sleep(5000);
    }
    throw new Error('threads: container not ready after 100s');
  };

  let container;
  if (imageUrls.length > 1) {
    const children = [];
    for (const url of imageUrls.slice(0, 20)) children.push((await create({ media_type: 'IMAGE', image_url: url, is_carousel_item: true })).id);
    for (const c of children) await waitReady(c);
    container = (await create({ media_type: 'CAROUSEL', children: children.join(','), text })).id;
  } else if (imageUrls.length === 1) {
    container = (await create({ media_type: 'IMAGE', image_url: imageUrls[0], text })).id;
  } else {
    container = (await create({ media_type: 'TEXT', text })).id;
  }
  await waitReady(container);
  const { id } = await fetchJson(`${g}/${uid}/threads_publish`, { method: 'POST', body: form({ creation_id: container, access_token: token }) }, o);
  const info = await fetchJson(`${g}/${id}?fields=permalink&access_token=${token}`, {}, o).catch(() => ({}));
  return { remote_id: id, url: info.permalink || '' };
}
