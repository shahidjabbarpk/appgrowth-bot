// Facebook Page via Graph API. Single photo -> /photos; several -> unpublished photos + /feed.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fetchJson, form } from '../lib/http.js';
import { secret } from '../lib/env.js';
import { postText } from './text.js';

export async function publish(post, { imagePaths, settings, retries }) {
  const page = secret('META_PAGE_ID', post.app);
  const token = secret('META_PAGE_TOKEN', post.app);
  if (!page || !token) throw new Error('facebook: META_PAGE_ID / META_PAGE_TOKEN not set');
  const g = `https://graph.facebook.com/${settings.api.meta_graph_version}`;
  const o = { retries, label: 'facebook', timeoutMs: 120000 };
  const message = postText(post);

  const upload = async (p, extra) => {
    const f = new FormData();
    f.set('access_token', token);
    for (const [k, v] of Object.entries(extra)) f.set(k, v);
    f.set('source', new Blob([readFileSync(p)], { type: 'image/jpeg' }), basename(p));
    return fetchJson(`${g}/${page}/photos`, { method: 'POST', body: f }, o);
  };

  let id;
  if (imagePaths.length === 1) {
    const r = await upload(imagePaths[0], { message });
    id = r.post_id || r.id;
  } else if (imagePaths.length > 1) {
    const media = [];
    for (const p of imagePaths) media.push({ media_fbid: (await upload(p, { published: 'false' })).id });
    id = (await fetchJson(`${g}/${page}/feed`, { method: 'POST', body: form({ message, attached_media: media, access_token: token }) }, o)).id;
  } else {
    id = (await fetchJson(`${g}/${page}/feed`, { method: 'POST', body: form({ message, link: post.link, access_token: token }) }, o)).id;
  }
  return { remote_id: id, url: `https://www.facebook.com/${id}` };
}
