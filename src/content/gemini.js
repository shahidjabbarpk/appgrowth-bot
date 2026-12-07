// Gemini free tier, text only. One call returns the whole week as JSON.
import { secret } from '../lib/env.js';

export class QuotaError extends Error {}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 500/503 ("high demand") are temporary: retry with backoff (30s, 90s, 180s).
export async function geminiJson(prompt) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await geminiOnce(prompt);
    } catch (e) {
      if (!e.retryable || attempt >= 3) throw e;
      const wait = [30, 90, 180][attempt] * 1000;
      console.warn(`Gemini busy (${e.message.slice(0, 60)}), retry in ${wait / 1000}s`);
      await sleep(wait);
    }
  }
}

async function geminiOnce(prompt) {
  const key = secret('GEMINI_API_KEY');
  const model = secret('GEMINI_MODEL').replace(/^models\//, '');
  if (!key || !model) throw new Error('GEMINI_API_KEY / GEMINI_MODEL not set');
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.9 },
    }),
    signal: AbortSignal.timeout(180000),
  });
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
