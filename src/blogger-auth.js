// One-time local helper: gets a Blogger refresh token (loopback OAuth, Desktop client).
// Run: npm run auth:blogger  → open the printed URL, click Allow. Saves BLOGGER_REFRESH_TOKEN
// to .env and GitHub Secrets (gh). Never prints the token.
import './lib/env.js';
import http from 'node:http';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const { BLOGGER_CLIENT_ID: id, BLOGGER_CLIENT_SECRET: secret } = process.env;
if (!id || !secret) { console.error('BLOGGER_CLIENT_ID / BLOGGER_CLIENT_SECRET missing in .env'); process.exit(1); }

const PORT = 53682;
const redirect = `http://127.0.0.1:${PORT}`;
const url = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
  client_id: id, redirect_uri: redirect, response_type: 'code', access_type: 'offline',
  prompt: 'consent', scope: 'https://www.googleapis.com/auth/blogger',
});

const srv = http.createServer(async (req, res) => {
  const code = new URL(req.url, redirect).searchParams.get('code');
  if (!code) { res.end('No code'); return; }
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ code, client_id: id, client_secret: secret, redirect_uri: redirect, grant_type: 'authorization_code' }),
  }).then((x) => x.json());
  if (!r.refresh_token) { res.end('Failed: ' + (r.error || 'no refresh_token')); console.error('Failed', r.error); srv.close(); return; }
  const env = readFileSync('.env', 'utf8');
  if (/^BLOGGER_REFRESH_TOKEN=/m.test(env)) writeFileSync('.env', env.replace(/^BLOGGER_REFRESH_TOKEN=.*$/m, `BLOGGER_REFRESH_TOKEN=${r.refresh_token}`));
  else appendFileSync('.env', `\nBLOGGER_REFRESH_TOKEN=${r.refresh_token}\n`);
  for (const [k, v] of [['BLOGGER_CLIENT_ID', id], ['BLOGGER_CLIENT_SECRET', secret], ['BLOGGER_REFRESH_TOKEN', r.refresh_token]]) {
    try { execFileSync('gh', ['secret', 'set', k], { input: v }); } catch { console.error(`gh secret set ${k} failed`); }
  }
  res.end('Blogger connected. You can close this tab.');
  console.log('OK: refresh token saved (.env + GitHub Secrets).');
  srv.close();
});
srv.listen(PORT, '127.0.0.1', () => console.log('Open:\n' + url));
