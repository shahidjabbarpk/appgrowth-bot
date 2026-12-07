// Messages to the owner's private Telegram chat. Silent no-op if not configured.
import { secret } from '../lib/env.js';
import { log } from '../lib/log.js';

export async function notify(text) {
  const token = secret('TELEGRAM_BOT_TOKEN');
  const chat = secret('TELEGRAM_CHAT_ID');
  if (!token || !chat) {
    log.warn('[notify] Telegram not configured:', text);
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: `🤖 AppGrowth Bot\n${text}`.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) log.warn('[notify] Telegram error', res.status);
    return res.ok;
  } catch (e) {
    log.warn('[notify] failed:', e.message);
    return false;
  }
}
