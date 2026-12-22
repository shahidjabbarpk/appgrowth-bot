#!/usr/bin/env node
// Commit + push bot state files without ever losing a run, even when another workflow pushed the same file.
//   node .github/scripts/commit-state.mjs "<message>" <path>...
// Works in a temp worktree on top of the latest origin/main: our files are copied in; ledger files
// (data/runs/**.json) are merged with the remote copy; everything else: ours wins (single writer).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { mergeLedger } from '../../src/lib/ledger.js';

const [msg, ...paths] = process.argv.slice(2);
const git = (args, opts = {}) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });
const existing = paths.filter((p) => existsSync(p) || git(['ls-files', '--', p]).trim());
if (!msg || !existing.length) process.exit(0);

// our changes vs HEAD (tracked + untracked)
const changed = git(['status', '--porcelain', '-uall', '-z', '--', ...existing]).split('\0').filter(Boolean)
  .map((l) => ({ path: l.slice(3), deleted: l[0] === 'D' || l[1] === 'D' }));
if (!changed.length) { console.log('state: nothing to commit'); process.exit(0); }
const ours = Object.fromEntries(changed.map((c) => [c.path, c.deleted ? null : readFileSync(c.path)]));

const name = 'appgrowth-bot', email = '41898282+github-actions[bot]@users.noreply.github.com';
for (let n = 1; n <= 5; n++) {
  const wt = mkdtempSync(join(tmpdir(), 'state-'));
  try {
    git(['fetch', '-q', 'origin', 'main']);
    git(['worktree', 'add', '-q', '--detach', wt, 'origin/main']);
    for (const [p, buf] of Object.entries(ours)) {
      const dst = join(wt, p);
      if (buf === null) { rmSync(dst, { force: true }); continue; }
      mkdirSync(dirname(dst), { recursive: true });
      if (/^data\/runs\/.+\.json$/.test(p) && existsSync(dst)) {
        writeFileSync(dst, JSON.stringify(mergeLedger(JSON.parse(readFileSync(dst, 'utf8')), JSON.parse(buf.toString('utf8'))), null, 1) + '\n');
      } else writeFileSync(dst, buf);
    }
    // Fresh worktree = only our changes. Naming paths fails when a file we deleted is already gone on main.
    git(['-C', wt, 'add', '-A']);
    if (!git(['-C', wt, 'diff', '--cached', '--name-only']).trim()) { console.log('state: already up to date'); process.exit(0); }
    git(['-C', wt, '-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '-q', '-m', msg]);
    git(['-C', wt, 'push', '-q', 'origin', 'HEAD:main']);
    console.log(`state: pushed (${Object.keys(ours).length} files, try ${n})`);
    process.exit(0);
  } catch (e) {
    console.log(`state: try ${n} failed: ${(e.stderr || e.message).toString().split('\n')[0]}`);
    await new Promise((r) => setTimeout(r, n * 4000));
  } finally {
    try { git(['worktree', 'remove', '--force', wt]); } catch { rmSync(wt, { recursive: true, force: true }); }
  }
}
console.log('state: push failed after retries'); process.exit(1);
