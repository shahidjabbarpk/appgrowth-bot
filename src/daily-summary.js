// Daily Telegram summary of the last 24h: scheduled posts (posted/failed/missed), new-jobs digests,
// Blogger posts, and the Threads token expiry. Read-only.   node src/daily-summary.js [--no-notify]
import { parseArgs } from 'node:util';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { notify } from './notify/telegram.js';
import { log } from './lib/log.js';
import { dailySummaryText } from './lib/summary.js';

const { values: args } = parseArgs({ options: { 'no-notify': { type: 'boolean', default: false } } });
const readDir = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f.replace(/\.json$/, ''), JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))]) : []);

const text = dailySummaryText({
  now: new Date(),
  batches: [...readDir('content/queue'), ...readDir('content/posted')].map(([, b]) => b),
  jobsStates: Object.fromEntries(readDir('data/jobs-state')),
  bloggerStates: Object.fromEntries(readDir('data/blogger-state')),
  reviewsStates: Object.fromEntries(readDir('data/reviews-state')),
  threadsExpires: process.env.THREADS_TOKEN_EXPIRES || '',
});
log.info(text);
if (!args['no-notify']) await notify(text);
