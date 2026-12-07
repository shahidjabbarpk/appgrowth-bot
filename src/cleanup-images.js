// Deletes content/images/<YYYY-MM-DD>-*.jpg older than settings.images.keep_days.
import { readdirSync, unlinkSync } from 'node:fs';
import { loadSettings } from './lib/config.js';
import { log } from './lib/log.js';

const keep = loadSettings().images.keep_days;
const cutoff = new Date(Date.now() - keep * 86400000).toISOString().slice(0, 10);
let n = 0;
for (const f of readdirSync('content/images')) {
  const d = f.match(/^(\d{4}-\d{2}-\d{2})-/)?.[1];
  if (d && d < cutoff) {
    unlinkSync(`content/images/${f}`);
    n++;
  }
}
log.info(`cleanup: removed ${n} image(s) older than ${cutoff}`);
