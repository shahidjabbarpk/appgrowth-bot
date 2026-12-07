// Gemini free tier, text only. One call returns the whole week as JSON.
import { secret } from '../lib/env.js';

export class QuotaError extends Error {}

export async function geminiJson(prompt) {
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
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${data?.error?.message || 'error'}`);
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
  return parseJsonLoose(text);
}

export function parseJsonLoose(text) {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(cleaned);
}
