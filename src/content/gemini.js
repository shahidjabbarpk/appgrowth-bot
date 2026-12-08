// Gemini free tier, text only. One call returns the whole week as JSON.
import { secret } from '../lib/env.js';

export class QuotaError extends Error {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 500/503 ("high demand") are temporary: retry with backoff, then try the fallback model
// (GEMINI_FALLBACK_MODEL, default gemini-3.5-flash — also free tier).
export async function geminiJson(prompt) {
  const primary = secret('GEMINI_MODEL').replace(/^models\//, '');
  const fallback = (secret('GEMINI_FALLBACK_MODEL') || 'gemini-3.5-flash').replace(/^models\//, '');
  const models = fallback && fallback !== primary ? [primary, fallback] : [primary];
  let last;
  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await geminiOnce(prompt, model);
      } catch (e) {
        last = e;
        // Free-tier quotas are per model: on a daily quota error go straight to the next model.
        if (e instanceof QuotaError) { console.warn(`Gemini ${model} quota exceeded, trying next model`); break; }
        if (!e.retryable) throw e;
        if (attempt < 2) {
          const wait = [30, 90][attempt] * 1000;
          console.warn(`Gemini ${model} busy (${e.message.slice(0, 60)}), retry in ${wait / 1000}s`);
          await sleep(wait);
        }
      }
    }
    if (!(last instanceof QuotaError)) console.warn(`Gemini ${model} still busy, trying next model`);
  }
  throw last;
}

async function geminiOnce(prompt, model) {
  const key = secret('GEMINI_API_KEY');
  if (!key || !model) throw new Error('GEMINI_API_KEY / GEMINI_MODEL not set');
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
      }),
      signal: AbortSignal.timeout(300000),
    });
  } catch (e) {
    const err = new Error(`Gemini network/timeout: ${e.message}`);
    err.retryable = true;
    throw err;
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 429) throw new QuotaError(data?.error?.message || 'Gemini quota exceeded');
  if (!res.ok) {
    const err = new Error(`Gemini ${res.status}: ${data?.error?.message || 'error'}`);
    err.retryable = res.status >= 500;
    throw err;
  }
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return parseJsonLoose(text);
}

export function parseJsonLoose(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(cleaned);
}
