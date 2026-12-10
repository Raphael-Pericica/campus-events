//dates and times shown the same way on every page, in Irish time

const TZ = 'Europe/Dublin'

//"Thu 26 Nov"
export function shortDate(iso) {
  return new Date(iso).toLocaleDateString('en-IE', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })
}

//"Thursday 26 November 2026"
export function longDate(iso) {
  return new Date(iso).toLocaleDateString('en-IE', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

//"18:00"
export function time(iso) {
  return new Date(iso).toLocaleTimeString('en-IE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' })
}

//"18:00 – 20:00", or with the end date if it goes past midnight
export function timeRange(start, end) {
  const sameDay = shortDate(start) === shortDate(end)
  return sameDay ? `${time(start)} – ${time(end)}` : `${time(start)} – ${shortDate(end)} ${time(end)}`
}

//"26 Nov, 14:05"
export function dateTime(iso) {
  return `${new Date(iso).toLocaleDateString('en-IE', { timeZone: TZ, day: 'numeric', month: 'short' })}, ${time(iso)}`
}

//"in 2 days", "in 3 hours", "5 minutes ago"
export function relative(iso) {
  const diff = new Date(iso).getTime() - Date.now()
  const abs = Math.abs(diff)
  const units = [
    ['day', 86400000],
    ['hour', 3600000],
    ['minute', 60000],
  ]
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  for (const [unit, ms] of units) {
    if (abs >= ms || unit === 'minute') return rtf.format(Math.round(diff / ms), unit)
  }
}

//a date for <input type="datetime-local">, which wants local time without a timezone
export function toInputValue(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

//and back again, the browser treats it as local time
export function fromInputValue(value) {
  return value ? new Date(value).toISOString() : null
}

//YYYY-MM-DD in Irish time, used for the date filter
export function dayKey(iso) {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ })
}

export const CATEGORIES = ['Academic', 'Social', 'Sports', 'Workshops', 'Careers', 'Arts']

//one colour per category for the badges
export const CATEGORY_COLOURS = {
  Academic: '#006778',
  Social: '#b45309',
  Sports: '#15803d',
  Workshops: '#7c3aed',
  Careers: '#1d4ed8',
  Arts: '#be185d',
}