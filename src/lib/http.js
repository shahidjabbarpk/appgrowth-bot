// JSON fetch with retries on 5xx / 429 / network errors. Never logs URLs (they can hold tokens).
export class ApiError extends Error {
  constructor(message, { status, body, retryable } = {}) {
    super(message);
    this.status = status;
    this.body = body;
    this.retryable = retryable;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function fetchJson(url, opts = {}, { retries = 3, timeoutMs = 60000, label = 'api', backoffMs = 5000 } = {}) {
  let last;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
      const text = await res.text();
      let body;
      try { body = text ? JSON.parse(text) : {}; } catch { body = { raw: text.slice(0, 300) }; }
      const apiErr = body?.error || (body?.ok === false ? { message: body.description } : null);
      if (res.ok && !apiErr) return body;
      const msg = apiErr?.message || apiErr?.error_user_msg || body?.description || `HTTP ${res.status}`;
      const retryable = res.status >= 500 || res.status === 429 || apiErr?.is_transient === true || [1, 2, 4, 17, 341].includes(apiErr?.code);
      last = new ApiError(`${label}: ${msg}`, { status: res.status, body, retryable });
      if (!retryable) throw last;
    } catch (e) {
      if (e instanceof ApiError && !e.retryable) throw e;
      last = e instanceof ApiError ? e : new ApiError(`${label}: ${e.message}`, { retryable: true });
    }
    if (attempt < retries) await sleep(attempt * backoffMs);
  }
  throw last;
}

export const form = (obj) => {
  const f = new URLSearchParams();
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null) f.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
  return f;
};
