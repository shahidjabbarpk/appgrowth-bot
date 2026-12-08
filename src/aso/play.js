// Google Play store-listing API helpers (official Android Publisher v3: edits + listings).
import { googleAccessToken } from '../lib/google.js';
import { playServiceAccount } from '../lib/env.js';
import { fetchJson } from '../lib/http.js';

const AP = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';

export async function playClient() {
  const sa = playServiceAccount();
  if (!sa) throw new Error('PLAY_SERVICE_ACCOUNT_JSON missing');
  const token = await googleAccessToken(sa);
  const call = (url, opts = {}) => fetchJson(url, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } }, { label: 'play', retries: 2 });
  return {
    // Read-only: opens an edit, reads listings, deletes the edit (nothing changes).
    async listings(pkg) {
      const e = await call(`${AP}/${pkg}/edits`, { method: 'POST' });
      try {
        const l = await call(`${AP}/${pkg}/edits/${e.id}/listings`);
        return Object.fromEntries((l.listings || []).map((x) => [x.language, { title: x.title, shortDescription: x.shortDescription, fullDescription: x.fullDescription }]));
      } finally {
        await call(`${AP}/${pkg}/edits/${e.id}`, { method: 'DELETE' }).catch(() => {});
      }
    },
    // Read-only: a release track (e.g. production) with versions + release notes.
    async track(pkg, name) {
      const e = await call(`${AP}/${pkg}/edits`, { method: 'POST' });
      try { return await call(`${AP}/${pkg}/edits/${e.id}/tracks/${name}`); } finally { await call(`${AP}/${pkg}/edits/${e.id}`, { method: 'DELETE' }).catch(() => {}); }
    },
    // Writes listings in ONE edit and commits it (sends the change to Google review).
    async publish(pkg, listings) {
      const e = await call(`${AP}/${pkg}/edits`, { method: 'POST' });
      try {
        for (const [lang, l] of Object.entries(listings)) {
          await call(`${AP}/${pkg}/edits/${e.id}/listings/${encodeURIComponent(lang)}`, { method: 'PUT', body: JSON.stringify({ language: lang, ...l }) });
        }
        return await call(`${AP}/${pkg}/edits/${e.id}:commit`, { method: 'POST' });
      } catch (err) {
        await call(`${AP}/${pkg}/edits/${e.id}`, { method: 'DELETE' }).catch(() => {});
        throw err;
      }
    },
  };
}
