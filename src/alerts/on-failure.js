// Final "if: failure()" step of every workflow: finds the failed step + a short error via the GitHub API,
// sends an instant Roman Urdu Telegram alert (deduped) and records "failed" in the run ledger.
//   env: TASK (task id), APP (optional), GITHUB_TOKEN (actions: read)
import { record } from '../lib/ledger.js';
import { log, maskSecret } from '../lib/log.js';

const { GITHUB_REPOSITORY: repo, GITHUB_RUN_ID: runId, GITHUB_TOKEN: token, TASK = process.env.GITHUB_WORKFLOW || 'unknown', APP = '' } = process.env;
maskSecret(token);

async function failedStep() {
  if (!token || !repo || !runId) return { step: '', error: '' };
  const h = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };
  try {
    const jobs = await (await fetch(`https://api.github.com/repos/${repo}/actions/runs/${runId}/jobs`, { headers: h })).json();
    for (const j of jobs.jobs || []) {
      const s = (j.steps || []).find((x) => x.conclusion === 'failure');
      if (!s) continue;
      let error = '';
      const res = await fetch(`https://api.github.com/repos/${repo}/actions/jobs/${j.id}/logs`, { headers: h });
      if (res.ok) {
        const lines = (await res.text()).split('\n').map((l) => l.replace(/^\S+Z\s/, ''));
        const errs = lines.filter((l) => /❌|error|failed|exception|Error:/i.test(l) && !/^##\[group\]|::add-mask::/.test(l));
        error = (errs.at(-1) || lines.filter(Boolean).at(-2) || '').replace(/##\[error\]/, '').trim();
      }
      return { step: s.name, error };
    }
  } catch (e) { log.warn(`GitHub API: ${e.message}`); }
  return { step: '', error: '' };
}

const { step, error } = await failedStep();
await record({ task: TASK, status: 'failed', app: APP, error: `${step ? `${step}: ` : ''}${error || 'workflow failed'}`, note: step });
