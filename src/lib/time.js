// Riyadh time helpers (UTC+3, no daylight saving).
export const RIYADH_OFFSET_MIN = 180;

// Date -> { y, m, d, dow } as seen in Riyadh. dow: 0=Sun..6=Sat
export function riyadhParts(date = new Date()) {
  const t = new Date(date.getTime() + RIYADH_OFFSET_MIN * 60000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay() };
}

const pad = (n) => String(n).padStart(2, '0');

export function ymd({ y, m, d }) {
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function addDays(dateStr, n) {
  const t = new Date(`${dateStr}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
}

// The Monday on or after "now" in Riyadh (Sunday run -> next day).
export function nextMonday(now = new Date()) {
  const p = riyadhParts(now);
  const today = ymd(p);
  const delta = (8 - p.dow) % 7 || 7; // Mon=1: if today Monday, use next week's
  return p.dow === 0 ? addDays(today, 1) : addDays(today, delta);
}

// ISO week id like 2026-W50 for a YYYY-MM-DD date.
export function isoWeek(dateStr) {
  const t = new Date(`${dateStr}T00:00:00Z`);
  const day = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - day + 3);
  const firstThu = new Date(Date.UTC(t.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((t - firstThu) / 86400000 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
  return `${t.getUTCFullYear()}-W${pad(week)}`;
}

// "2026-12-14", "19:00" -> "2026-12-14T19:00:00+03:00"
export function riyadhIso(dateStr, hhmm) {
  return `${dateStr}T${hhmm}:00+03:00`;
}

// YYYY-MM-DD and HH:MM as seen in Riyadh.
export const riyadhDate = (date = new Date()) => ymd(riyadhParts(date));
export function riyadhHHMM(date = new Date()) {
  const t = new Date(date.getTime() + RIYADH_OFFSET_MIN * 60000);
  return `${pad(t.getUTCHours())}:${pad(t.getUTCMinutes())}`;
}
