// Extends the Threads long-lived token (60 days) before it expires.
// Threads returns a token; if it is the same string the secret needs no change.
// If it changed: saved with `gh secret set` when gh is available (local run),
// otherwise the owner gets a Telegram message to run `npm run refresh:threads` on the laptop.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { secret } from './lib/env.js';
import { log, maskSecret } from './lib/log.js';
import { fetchJson } from './lib/http.js';
import { notify } from './notify/telegram.js';

const old = secret('THREADS_TOKEN');
if (!old) {
  log.info('THREADS_TOKEN not set — nothing to refresh');
  process.exit(0);
}

try {
  const r = await fetchJson(`https://graph.threads.net/refresh_access_token?grant_type=th_refresh_token&access_token=${old}`, {}, { label: 'threads-refresh' });
  maskSecret(r.access_token);
  const until = new Date(Date.now() + r.expires_in * 1000).toISOString().slice(0, 10);
  if (r.access_token === old) {
    log.info(`✅ Threads token extended until ${until}`);
  } else if (process.env.GITHUB_ACTIONS !== 'true') {
    execFileSync('gh', ['secret', 'set', 'THREADS_TOKEN'], { input: r.access_token });
    if (existsSync('.env')) writeFileSync('.env', readFileSync('.env', 'utf8').replace(/^THREADS_TOKEN=.*$/m, `THREADS_TOKEN=${r.access_token}`));
    log.info(`✅ new Threads token saved to GitHub secret + .env (valid until ${until})`);
  } else {
    log.warn('Threads returned a NEW token; GitHub Actions cannot update secrets itself.');
    await notify(`⚠️ Threads token renew: laptop par project folder mein "npm run refresh:threads" chalayein (purana token ${until} se pehle khatam ho sakta hai).`);
  }
} catch (e) {
  log.error(`❌ Threads refresh failed: ${e.message}`);
  await notify(`❌ Threads token refresh failed: ${e.message}. SETUP.md mein Threads token dobara banane ka tareeqa dekhein.`);
  process.exit(1);
}
