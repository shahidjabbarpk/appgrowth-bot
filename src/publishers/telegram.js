// Telegram channel: photo (or album) with caption. Bot must be channel admin.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fetchJson } from '../lib/http.js';
import { secret } from '../lib/env.js';
import { postText } from './text.js';

export async function publish(post, { imagePaths, retries }) {
  const token = secret('TELEGRAM_BOT_TOKEN', post.app);
  const chat = secret('TELEGRAM_CHANNEL_ID', post.app);
  if (!token || !chat) throw new Error('telegram: TELEGRAM_BOT_TOKEN / TELEGRAM_CHANNEL_ID not set');
  const api = (m) => `https://api.telegram.org/bot${token}/${m}`;
  const caption = postText(post);
  const blob = (p) => new Blob([readFileSync(p)], { type: 'image/jpeg' });
  const o = { retries, label: 'telegram' };

  let msg;
  if (imagePaths.length > 1) {
    const f = new FormData();
    f.set('chat_id', chat);
    f.set('media', JSON.stringify(imagePaths.map((p, i) => ({ type: 'photo', media: `attach://f${i}`, ...(i === 0 ? { caption } : {}) }))));
    imagePaths.forEach((p, i) => f.set(`f${i}`, blob(p), basename(p)));
    msg = (await fetchJson(api('sendMediaGroup'), { method: 'POST', body: f }, o)).result[0];
  } else if (imagePaths.length === 1) {
    const f = new FormData();
    f.set('chat_id', chat);
    f.set('caption', caption);
    f.set('photo', blob(imagePaths[0]), basename(imagePaths[0]));
    msg = (await fetchJson(api('sendPhoto'), { method: 'POST', body: f }, o)).result;
  } else {
    msg = (await fetchJson(api('sendMessage'), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: caption }),
    }, o)).result;
  }
  const user = msg.chat?.username;
  return { remote_id: String(msg.message_id), url: user ? `https://t.me/${user}/${msg.message_id}` : '' };
}
