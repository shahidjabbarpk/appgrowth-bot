// Logging that never prints secrets: every registered secret is replaced by ***.
const secrets = new Set();

export function maskSecret(value) {
  if (!value || typeof value !== 'string' || value.length < 6) return;
  secrets.add(value);
  // GitHub Actions also hides it in the live log
  if (process.env.GITHUB_ACTIONS === 'true') {
    for (const line of value.split('\n')) if (line.trim()) console.log(`::add-mask::${line.trim()}`);
  }
}

export function redact(text) {
  let out = String(text);
  for (const s of secrets) out = out.split(s).join('***');
  return out;
}

export const log = {
  info: (...a) => console.log(redact(a.join(' '))),
  warn: (...a) => console.warn(redact(a.join(' '))),
  error: (...a) => console.error(redact(a.join(' '))),
};
