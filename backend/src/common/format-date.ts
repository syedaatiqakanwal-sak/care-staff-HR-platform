/**
 * UK date formatting helpers (Europe/London).
 *
 *  - formatDateGB      DD/MM/YYYY             (tables, reports)
 *  - formatDateTimeGB  DD/MM/YYYY HH:mm       (timestamps)
 *  - formatDateLongGB  D Month YYYY           (emails, notifications)
 *
 * Date-only strings (YYYY-MM-DD) are reformatted as text so they never shift by timezone.
 * Anything that cannot be read as a date is returned unchanged (or `fallback` when empty).
 */

const TZ = 'Europe/London';
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_LIKE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === 'string' && ISO_LIKE.test(value.trim())) {
    const s = value.trim();
    // "YYYY-MM-DD HH:mm:ss" without a zone is read as server-local time, matching how the DB driver stored it.
    const d = new Date(/[zZ]|[+-]\d{2}(:?\d{2})?$/.test(s.slice(10)) ? s : s.replace(' ', 'T'));
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function londonParts(d: Date) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return { dd: get('day'), mm: get('month'), yyyy: get('year'), hh: get('hour'), mi: get('minute') };
}

export function formatDateGB(value: unknown, fallback = '-'): string {
  if (isEmpty(value)) return fallback;
  if (typeof value === 'string') {
    const m = DATE_ONLY.exec(value.trim());
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = toDate(value);
  if (!d) return String(value);
  const p = londonParts(d);
  return `${p.dd}/${p.mm}/${p.yyyy}`;
}

export function formatDateTimeGB(value: unknown, fallback = '-'): string {
  if (isEmpty(value)) return fallback;
  if (typeof value === 'string') {
    const m = DATE_ONLY.exec(value.trim());
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  }
  const d = toDate(value);
  if (!d) return String(value);
  const p = londonParts(d);
  return `${p.dd}/${p.mm}/${p.yyyy} ${p.hh}:${p.mi}`;
}

export function formatDateLongGB(value: unknown, fallback = '-'): string {
  if (isEmpty(value)) return fallback;
  if (typeof value === 'string') {
    const m = DATE_ONLY.exec(value.trim());
    if (m) return `${parseInt(m[3], 10)} ${MONTHS[parseInt(m[2], 10) - 1] ?? m[2]} ${m[1]}`;
  }
  const d = toDate(value);
  if (!d) return String(value);
  const p = londonParts(d);
  return `${parseInt(p.dd, 10)} ${MONTHS[parseInt(p.mm, 10) - 1]} ${p.yyyy}`;
}
