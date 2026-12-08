// Publishes aso/<app>/proposed.json to Google Play — run ONLY by aso-publish.yml after the ASO PR is merged.
// Safety: aborts if the live listing changed since the research (someone edited in Play Console),
// re-validates every language, saves the previous listing to aso/<app>/history/ for rollback.
//   node src/aso/publish.js --app pakjob [--dry-run]
// Rollback: copy a history file's "listings" into proposed.json (base = current live) and merge a PR.
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { loadSettings, getApp } from '../lib/config.js';
import { isDryRun } from '../lib/env.js';
import { log } from '../lib/log.js';
import { notify } from '../notify/telegram.js';
import { playClient } from './play.js';
import { listingProblems } from '../lib/aso.js';

const { values: args } = parseArgs({ options: { app: { type: 'string', default: 'pakjob' }, 'dry-run': { type: 'boolean', default: false } } });
const settings = loadSettings();
const dry = args['dry-run'] || isDryRun(settings);
const app = getApp(args.app);
const dir = `aso/${app.id}`;
const file = `${dir}/proposed.json`;
if (!existsSync(file)) { log.info('no proposed.json'); process.exit(0); }
const prop = JSON.parse(readFileSync(file, 'utf8'));
if (prop.published_at) { log.info(`already published ${prop.published_at}`); process.exit(0); }
if (!prop.changed?.length) { log.info('nothing changed in the proposal'); process.exit(0); }

const play = await playClient();
const live = await play.listings(app.package_name);
const drift = Object.keys(prop.base).filter((l) => JSON.stringify(prop.base[l]) !== JSON.stringify(live[l]));
if (drift.length) {
  const msg = `⚠️ ASO ${app.name}: live listing badal chuki hai (${drift.join(', ')}) research ke baad – publish rok diya. Naya ASO research chalayein.`;
  log.error(msg); await notify(msg); process.exit(1);
}
const cfg = app.aso || {};
const toSend = {};
for (const lang of prop.changed) {
  const p = listingProblems(prop.listings[lang], { limits: settings.aso, current: live[lang], lockTitle: cfg.lock_title, keepCompliance: cfg.keep_compliance_block });
  if (p.length) { const msg = `❌ ASO ${app.name} ${lang} failed checks: ${p.join('; ')}`; log.error(msg); await notify(msg); process.exit(1); }
  toSend[lang] = prop.listings[lang];
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-');
if (dry) { log.info(`[dry] would publish ${Object.keys(toSend).join(', ')} for ${app.package_name}`); process.exit(0); }
mkdirSync(`${dir}/history`, { recursive: true });
writeFileSync(`${dir}/history/${stamp}.json`, JSON.stringify({ app: app.id, saved_at: new Date().toISOString(), listings: live }, null, 1) + '\n');
await play.publish(app.package_name, toSend);
prop.published_at = new Date().toISOString();
writeFileSync(file, JSON.stringify(prop, null, 1) + '\n');
const msg = `✅ ASO ${app.name}: listing (${Object.keys(toSend).join(', ')}) Play par bhej di – Google review ke baad live hogi. Purani listing: ${dir}/history/${stamp}.json`;
log.info(msg); await notify(msg);
