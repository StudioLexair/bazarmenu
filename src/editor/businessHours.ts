// Horarios semanales locales al negocio; una franja por día, inclusive inicio y exclusivo fin.
export const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'] as const;
export type ScheduleDay = { enabled: boolean; start: string; end: string };
export type HoursStatus = 'open' | 'closed' | 'unconfigured' | 'invalid';

export function isValidZone(zone: unknown): zone is string {
  if (typeof zone !== 'string' || zone.length > 100 || !zone) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: zone }).format(0); return true; } catch { return false; }
}
export function validTime(s: unknown): s is string {
  return typeof s === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s);
}
export function defaultSchedule(): ScheduleDay[] {
  return WEEKDAYS.map(() => ({ enabled: false, start: '09:00', end: '18:00' }));
}
export function normalizeSchedule(raw: unknown): ScheduleDay[] {
  const src = Array.isArray(raw) ? raw : [];
  return WEEKDAYS.map((_, i) => {
    const item = src[i];
    const start = validTime(item?.start) ? item.start : (item?.enabled === true ? '' : '09:00');
    const end = validTime(item?.end) ? item.end : (item?.enabled === true ? '' : '18:00');
    return { enabled: item?.enabled === true, start, end };
  });
}
const minutes = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));

/** Estado según hora real en la zona del negocio; contempla intervalos que pasan medianoche y DST. */
export function businessHoursStatus(days: ScheduleDay[], zone: string, now: Date): HoursStatus {
  if (!isValidZone(zone) || !Number.isFinite(now.getTime()) || !Array.isArray(days) || days.length !== 7) return 'invalid';
  const enabled = days.filter((d) => d?.enabled);
  if (!enabled.length) return 'unconfigured';
  if (enabled.some((d) => !validTime(d.start) || !validTime(d.end) || d.start === d.end)) return 'invalid';
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: zone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  const day = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(get('weekday') ?? '');
  const hour = Number(get('hour')); const minute = Number(get('minute'));
  if (day < 0 || !Number.isFinite(hour) || !Number.isFinite(minute)) return 'invalid';
  const t = hour * 60 + minute;
  const today = days[day]; const yesterday = days[(day + 6) % 7];
  const inToday = today.enabled && (minutes(today.start) < minutes(today.end)
    ? t >= minutes(today.start) && t < minutes(today.end)
    : t >= minutes(today.start));
  const fromYesterday = yesterday.enabled && minutes(yesterday.start) > minutes(yesterday.end) && t < minutes(yesterday.end);
  return inToday || fromYesterday ? 'open' : 'closed';
}
