// Weekly content generator.
//   node src/generate.js                       -> Gemini, next week, all live apps
//   node src/generate.js --app pakjob --week 2026-12-14
//   node src/generate.js --app pakjob --from-file content/drafts/pakjob.json   (/make-posts, no API cost)
//   --no-images  skip rendering   --force  overwrite an existing batch   --preview <file>  write PR body
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { isDryRun } from './lib/env.js';
import { log } from './lib/log.js';
import { loadApps, loadSettings, liveApps, getApp } from './lib/config.js';
import { nextMonday, isoWeek } from './lib/time.js';
import { buildPrompt, weekPlan, screenshotsFor, occasionsInWeek, insightsSummary } from './content/prompt.js';
import { geminiJson, QuotaError } from './content/gemini.js';
import { finalize, validateBatch } from './content/build.js';
import { previewMarkdown } from './content/preview.js';
import { notify } from './notify/telegram.js';
import { record } from './lib/ledger.js';

const { values: args } = parseArgs({
  options: {
    app: { type: 'string' },
    week: { type: 'string' },
    'from-file': { type: 'string' },
    'no-images': { type: 'boolean', default: false },
    force: { type: 'boolean', default: false },
    preview: { type: 'string' },
    'print-prompt': { type: 'boolean', default: false },
  },
});

const settings = loadSettings();
const apps = loadApps();
const weekStart = args.week || nextMonday();
const week = isoWeek(weekStart);
const targets = args.app ? [getApp(args.app, apps)] : liveApps(apps);
if (args.app && targets[0].status !== 'live') log.warn(`note: ${args.app} is "${targets[0].status}" — generating anyway because you asked for it`);

const batches = [];
let quotaHit = false;
let failed = 0;

for (const app of targets) {
  const out = `content/queue/${app.id}-${week}.json`;
  if (existsSync(out) && !args.force) {
    log.info(`skip ${app.id}: ${out} already exists`);
    continue;
  }
  const plan = weekPlan(app, settings);
  const ctx = {
    app, settings, weekStart, plan,
    screenshots: screenshotsFor(app.id),
    occasions: occasionsInWeek(settings, app, weekStart),
    insights: insightsSummary(app.id),
  };
  const prompt = buildPrompt(ctx);
  if (args['print-prompt']) {
    console.log(prompt);
    continue;
  }

  try {
    let raw;
    let source;
    if (args['from-file']) {
      raw = JSON.parse(readFileSync(args['from-file'], 'utf8'));
      source = 'claude-code';
    } else {
      raw = await geminiJson(prompt);
      source = 'gemini';
    }
    let posts = finalize(raw.posts || [], { app, settings, weekStart });
    let errs = validateBatch(posts, { apps, settings });

    // One repair round with the errors (Gemini only — costs one more free request)
    if (errs.length && source === 'gemini') {
      log.warn(`${app.id}: ${errs.length} problems, asking Gemini to fix once`);
      try {
        const fixed = await geminiJson(`${prompt}\n\nYour previous answer had these problems, fix ALL of them and return the full JSON again:\n- ${errs.join('\n- ')}\n\nPrevious answer:\n${JSON.stringify(raw)}`);
        const fixedPosts = finalize(fixed.posts || [], { app, settings, weekStart });
        const fixedErrs = validateBatch(fixedPosts, { apps, settings });
        if (fixedErrs.length <= errs.length) [posts, errs] = [fixedPosts, fixedErrs];
      } catch (e) {
        if (e instanceof QuotaError) throw e;
        log.warn(`${app.id}: repair request failed (${e.message.slice(0, 80)}) — keeping the valid posts from the first answer`);
      }
    }
    if (errs.length) {
      const bad = new Set(errs.map((e) => e.match(/^post (\S+)/)?.[1]));
      log.warn(`${app.id}: dropping ${bad.size} invalid post(s):\n  ${errs.join('\n  ')}`);
      posts = posts.filter((p) => !bad.has(p.id));
    }
    if (!posts.length) throw new Error('no valid posts');

    if (!args['no-images']) {
      const { openRenderer } = await import('./images/render.js');
      const r = await openRenderer();
      try {
        for (const p of posts) p.images = await r.render(p, app, settings);
      } finally {
        await r.close();
      }
    }

    mkdirSync('content/queue', { recursive: true });
    const batch = { app: app.id, week, week_start: weekStart, generated_at: new Date().toISOString(), source, plan, posts };
    writeFileSync(out, JSON.stringify(batch, null, 2) + '\n');
    batches.push(batch);
    log.info(`✅ ${app.id}: ${posts.length} posts for ${week} → ${out}`);
  } catch (e) {
    failed++;
    if (e instanceof QuotaError) {
      quotaHit = true;
      log.error(`${app.id}: Gemini quota hit — ${e.message}`);
    } else {
      log.error(`${app.id}: ${e.message}`);
    }
  }
}

if (args.preview && batches.length) {
  writeFileSync(args.preview, previewMarkdown(batches, { settings, dryRun: isDryRun(settings) }));
}

await record({ task: 'generate-content', dry: isDryRun(settings), status: quotaHit || failed ? (batches.length ? 'partial' : 'failed') : 'ok', counts: { batches: batches.length, failed }, error: quotaHit ? 'Gemini free quota khatam' : failed ? `${failed} app(s) fail` : '' }, { notifyAlerts: false });
if (quotaHit) {
  await notify(`⚠️ Gemini free quota khatam (${week}). Kal dobara try hoga. Jaldi chahiye to Claude Code mein /make-posts chalayen.`);
  process.exit(3);
}
if (failed) {
  await notify(`❌ Content generator: ${failed} app(s) fail (${week}). GitHub Actions log dekhein.`);
  process.exit(1);
}
