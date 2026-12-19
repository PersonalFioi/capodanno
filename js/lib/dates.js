// Date come stringhe 'YYYY-MM-DD', calcolate in UTC per evitare problemi con l'ora legale.

const DAY = 86400000;
const pad = (n) => String(n).padStart(2, '0');

export function parseISO(s) {
  const [y, m, d] = s.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

export function toISO(t) {
  return new Date(t).toISOString().slice(0, 10);
}

export function addDays(s, n) {
  return toISO(parseISO(s) + n * DAY);
}

// Numero di notti tra arrivo e partenza (partenza esclusa).
export function nightsBetween(a, b) {
  return Math.round((parseISO(b) - parseISO(a)) / DAY);
}

// Tutti i giorni da a a b compresi.
export function daysRange(a, b) {
  const out = [];
  for (let t = parseISO(a), end = parseISO(b); t <= end; t += DAY) out.push(toISO(t));
  return out;
}

// La data di oggi secondo l'orologio locale (non toISOString, che è in UTC).
export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const fmt = (opts) => new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', ...opts });
const fLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const fShort = fmt({ day: 'numeric', month: 'short' });
const fDay = fmt({ weekday: 'short', day: 'numeric' });
const fNum = fmt({ day: '2-digit', month: '2-digit', year: 'numeric' });

export const longDate = (s) => fLong.format(parseISO(s));
export const shortDate = (s) => fShort.format(parseISO(s));
export const dayLabel = (s) => fDay.format(parseISO(s));
export const numDate = (s) => (s ? fNum.format(parseISO(s)) : '');

export function timeAgo(ts) {
  const diff = (Date.now() - new Date(ts).getTime()) / 1000;
  if (diff < 60) return 'adesso';
  if (diff < 3600) return `${Math.floor(diff / 60)} min fa`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h fa`;
  const d = new Date(ts);
  return new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' }).format(d);
}
