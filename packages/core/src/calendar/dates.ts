export const DAY = 86_400_000

export function parseDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export function ymOf(d: Date): string {
  return ymd(d).slice(0, 7)
}
export function today(): Date {
  const n = new Date()
  return new Date(n.getFullYear(), n.getMonth(), n.getDate())
}
/** The default time zone of "today" (spec 013 S-22). */
export const DEFAULT_TIMEZONE = 'Asia/Seoul'
/**
 * The canonical spelling of an IANA time zone name this runtime knows ('asia/seoul' → 'Asia/Seoul'), or null for
 * anything else, a UTC offset like '+09:00' included (spec 013 S-26: an IANA name).
 */
export function timeZoneName(tz: string): string | null {
  if (typeof tz !== 'string' || !/^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+)*$/.test(tz))
    return null
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone
  } catch {
    return null
  }
}
/** Is `tz` an IANA time zone name this runtime knows (spec 013 S-26)? */
export const isTimeZone = (tz: string): boolean => timeZoneName(tz) !== null
/**
 * Today's date in the time zone `tz` (spec 013 S-22), as a local midnight Date like today(); `now` for tests.
 * An unknown or missing zone falls back to the default one.
 */
export function todayIn(tz: string | null | undefined, now: Date = new Date()): Date {
  const zone = tz && isTimeZone(tz) ? tz : DEFAULT_TIMEZONE
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(now)
  const n = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  return new Date(n('year'), n('month') - 1, n('day'))
}
export function addMonths(d: Date, n: number): Date {
  const y = d.getFullYear()
  const m = d.getMonth() + n
  const last = new Date(y, m + 1, 0).getDate()
  return new Date(y, m, Math.min(d.getDate(), last))
}
export function addYm(ym: string, n: number): string {
  return ymOf(addMonths(parseDate(ym + '-01'), n))
}
export function ymRange(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addYm(from, i))
}

/** The first calendar day after `from` + `days` (local dates; no millisecond math, so a clock change cannot move it). */
export const dayPlus = (from: Date, days: number) =>
  new Date(from.getFullYear(), from.getMonth(), from.getDate() + days)
