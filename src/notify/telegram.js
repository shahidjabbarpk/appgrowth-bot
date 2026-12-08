// Messages to the owner's private Telegram chat. Silent no-op if not configured.
import { secret } from '../lib/env.js';
import { log, redact } from '../lib/log.js';

export async function notify(text) {
  const token = secret('TELEGRAM_BOT_TOKEN');
  const chat = secret('TELEGRAM_CHAT_ID');
  if (!token || !chat) {
    log.warn('[notify] Telegram not configured:', text);
    return false;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: chat, text: redact(`🤖 AppGrowth Bot\n${text}`).replace(/(access_token|key|token)=[^\s&]+/gi, '$1=***').slice(0, 4000), link_preview_options: { is_disabled: true } }),
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) return true;
      log.warn('[notify] Telegram error', res.status, (await res.text()).slice(0, 200));
      if (res.status < 500) return false;
    } catch (e) {
      log.warn(`[notify] attempt ${attempt} failed:`, e.message, e.cause?.code || e.cause?.message || '');
    }
    await new Promise((r) => setTimeout(r, attempt * 3000));
  }
  return false;
}
