import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const ROOT = new URL('../../', import.meta.url);
const STATUSES = ['live', 'planned', 'paused'];
const PLATFORMS = ['facebook', 'instagram', 'threads', 'linkedin', 'telegram'];

export function loadYaml(rel) {
  return parse(readFileSync(new URL(rel, ROOT), 'utf8'), { merge: true });
}

export function loadSettings() {
  return loadYaml('config/settings.yaml');
}

export function loadApps() {
  return loadYaml('config/apps.yaml').apps;
}

export function liveApps(apps = loadApps()) {
  return apps.filter((a) => a.status === 'live');
}

export function getApp(id, apps = loadApps()) {
  const app = apps.find((a) => a.id === id);
  if (!app) throw new Error(`Unknown app "${id}". Known: ${apps.map((a) => a.id).join(', ')}`);
  return app;
}

// Returns a list of problems (empty = ok).
export function validateApps(apps) {
  const errs = [];
  const ids = new Set();
  for (const a of apps) {
    const where = `app "${a.id ?? '?'}"`;
    if (!a.id || !/^[a-z0-9-]+$/.test(a.id)) errs.push(`${where}: id must be lowercase letters, digits, dashes`);
    if (ids.has(a.id)) errs.push(`${where}: duplicate id`);
    ids.add(a.id);
    for (const f of ['name', 'package_name', 'status', 'one_line_pitch']) if (!a[f]) errs.push(`${where}: missing ${f}`);
    if (!STATUSES.includes(a.status)) errs.push(`${where}: status must be one of ${STATUSES.join('/')}`);
    if (!Array.isArray(a.key_features) || !a.key_features.length) errs.push(`${where}: key_features empty`);
    if (!Array.isArray(a.languages) || !a.languages.length) errs.push(`${where}: languages empty`);
    if (!Array.isArray(a.hashtags)) errs.push(`${where}: hashtags must be a list`);
    for (const p of Object.keys(a.posts_per_week ?? {})) {
      if (!PLATFORMS.includes(p)) errs.push(`${where}: unknown platform "${p}" in posts_per_week`);
    }
    const pkgOk = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(a.package_name ?? '');
    if (a.status === 'live' && !pkgOk) errs.push(`${where}: live app needs a real package_name`);
    if (a.package_name !== 'TODO' && !pkgOk) errs.push(`${where}: package_name looks wrong`);
    for (const c of Object.values(a.brand_colors ?? {})) {
      if (!/^#[0-9a-fA-F]{6}$/.test(c)) errs.push(`${where}: brand color ${c} is not #RRGGBB`);
    }
  }
  return errs;
}

export function validateSettings(s) {
  const errs = [];
  if (!['pr', 'auto'].includes(s.approval_mode)) errs.push('settings: approval_mode must be "pr" or "auto"');
  if (s.timezone !== 'Asia/Riyadh') errs.push('settings: timezone should be Asia/Riyadh');
  for (const p of ['x', 'tiktok']) if (s.platforms?.[p]) errs.push(`settings: ${p} is disabled by design (see DECISIONS.md)`);
  for (const [p, n] of Object.entries(s.daily_caps ?? {})) {
    if (!Number.isInteger(n) || n < 0) errs.push(`settings: daily_caps.${p} must be a whole number`);
  }
  if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s.support_email ?? '')) errs.push('settings: support_email missing');
  return errs;
}
