// Loads .env locally (GitHub Actions passes secrets as env vars) and gives
// per-app secret lookup: NAME_<APPID> first, then NAME.
import { existsSync, readFileSync } from 'node:fs';
import { maskSecret } from './log.js';

if (existsSync('.env') && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile('.env');
}

for (const [k, v] of Object.entries(process.env)) {
  if (v && v.length >= 8 && /TOKEN|KEY|SECRET|JSON/.test(k)) maskSecret(v);
}

export function appSuffix(appId) {
  return appId.toUpperCase().replace(/[^A-Z0-9]/g, '_');
}

export function secret(name, appId) {
  if (appId) {
    const v = process.env[`${name}_${appSuffix(appId)}`];
    if (v) return v.trim();
  }
  const v = process.env[name];
  return v ? v.trim() : '';
}

export function isDryRun(settings) {
  const v = process.env.DRY_RUN;
  if (v !== undefined && v !== '') return v.toLowerCase() !== 'false';
  return settings?.dry_run !== false;
}

// PLAY_SERVICE_ACCOUNT_JSON may be the JSON itself or (locally) a file path.
export function playServiceAccount() {
  const raw = secret('PLAY_SERVICE_ACCOUNT_JSON');
  if (!raw) return null;
  const text = raw.startsWith('{') ? raw : readFileSync(raw, 'utf8');
  const sa = JSON.parse(text);
  maskSecret(sa.private_key);
  return sa;
}
