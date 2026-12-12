/** Preserve the local fields of a synthetic calendar cell. Use businessDate for instants. */
export function localDateStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export const BUSINESS_TIME_ZONE = 'Asia/Shanghai'
const businessDayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: BUSINESS_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
})

/** Format an instant for learning records. A YYYY-MM-DD already denotes a calendar day. */
export function businessDate(value: string | Date): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value
  const date = typeof value === 'string' ? new Date(value) : value
  return Number.isFinite(date.getTime()) ? businessDayFormat.format(date) : ''
}

export function todayStr(): string {
  return businessDate(new Date())
}

/** Shift a synthetic calendar day without applying the device's UTC offset or DST. */
export function shiftCalendarDay(day: string, offset: number): string {
  const date = new Date(day + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : ''
}

/** Signed number of midnights between two plain calendar dates. */
export function calendarDayDiff(start: string, end: string): number {
  return (Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86_400_000
}

export function calendarDayCount(start: string, end: string): number {
  const span = calendarDayDiff(start, end)
  return span >= 0 ? span + 1 : 0
}

/** Half-open Shanghai day bounds for timestamptz filters. */
export function businessDayRange(day: string): { start: string; end: string } {
  return {
    start: new Date(day + 'T00:00:00+08:00').toISOString(),
    end: new Date(shiftCalendarDay(day, 1) + 'T00:00:00+08:00').toISOString(),
  }
}

export function getWeekStart(date: Date | string = new Date(), startDay = 4): string {
  const day = businessDate(date)
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay()
  return shiftCalendarDay(day, -((weekday - startDay + 7) % 7))
}
