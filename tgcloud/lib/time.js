// Часовые пояса без зависимостей.
// «Наивная» дата — объект Date, у которого UTC-поля (getUTCHours и т.д.) равны
// местному времени пользователя. Так арифметика дней не зависит от поясов рантайма.

// Запасные смещения (минуты), если в рантайме нет данных Intl о поясах.
const FIXED = {
  UTC: 0, 'Europe/Berlin': 60, 'Europe/Kaliningrad': 120, 'Europe/Kyiv': 120,
  'Europe/Moscow': 180, 'Europe/Minsk': 180, 'Europe/Samara': 240, 'Asia/Baku': 240,
  'Asia/Tbilisi': 240, 'Asia/Yerevan': 240, 'Asia/Dubai': 240, 'Asia/Tashkent': 300,
  'Asia/Samarkand': 300, 'Asia/Dushanbe': 300, 'Asia/Yekaterinburg': 300, 'Asia/Almaty': 300,
  'Asia/Bishkek': 360, 'Asia/Omsk': 360, 'Asia/Novosibirsk': 420, 'Asia/Krasnoyarsk': 420,
  'Asia/Irkutsk': 480, 'Asia/Vladivostok': 600,
}

const fmtCache = new Map()
let intlOk = null

function intlOffset(tz, ts) {
  let f = fmtCache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric',
    })
    fmtCache.set(tz, f)
  }
  const p = {}
  for (const x of f.formatToParts(new Date(ts * 1000))) p[x.type] = x.value
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute) / 1000
  return Math.round((asUtc - Math.floor(ts / 60) * 60) / 60)
}

export function offsetMin(tz, ts) {
  if (intlOk === null) {
    try { intlOk = intlOffset('Asia/Tashkent', 1767225600) === 300 } catch { intlOk = false }
  }
  if (intlOk) {
    try { return intlOffset(tz, ts) } catch { /* неизвестный пояс */ }
  }
  return FIXED[tz] ?? 0
}

/** UNIX-время → наивная местная дата */
export const toLocal = (ts, tz) => new Date((ts + offsetMin(tz, ts) * 60) * 1000)

/** наивная местная дата → UNIX-время */
export function toTs(n, tz) {
  const guess = Math.floor(n.getTime() / 1000)
  let ts = guess - offsetMin(tz, guess) * 60
  ts = guess - offsetMin(tz, ts) * 60
  return ts
}

export const mk = (y, m, d, h = 0, mi = 0) => new Date(Date.UTC(y, m, d, h, mi))
export const addDays = (n, k) => new Date(n.getTime() + k * 864e5)
export const addMinutes = (n, k) => new Date(n.getTime() + k * 6e4)
export const dayStart = (n) => mk(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())
/** день недели: 0 — понедельник … 6 — воскресенье */
export const wdMon = (n) => (n.getUTCDay() + 6) % 7
export const pad = (x) => String(x).padStart(2, '0')
export const hm = (n) => `${pad(n.getUTCHours())}:${pad(n.getUTCMinutes())}`
export const ymd = (n) => `${n.getUTCFullYear()}-${pad(n.getUTCMonth() + 1)}-${pad(n.getUTCDate())}`
export const localStr = (n) => `${ymd(n)}T${hm(n)}`
export const sameDay = (a, b) => ymd(a) === ymd(b)
export const dayDiff = (a, b) => Math.round((dayStart(a) - dayStart(b)) / 864e5)

export function parseLocalStr(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || '')
  if (!m) return null
  return mk(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
}

export function addMonths(n, k) {
  const y = n.getUTCFullYear(), m = n.getUTCMonth() + k
  const ny = y + Math.floor(m / 12), nm = ((m % 12) + 12) % 12
  const last = new Date(Date.UTC(ny, nm + 1, 0)).getUTCDate()
  return mk(ny, nm, Math.min(n.getUTCDate(), last), n.getUTCHours(), n.getUTCMinutes())
}

/** Следующая дата повтора строго позже now (обе наивные). */
export function nextOccurrence(due, repeat, now) {
  let dt = due
  for (let i = 0; i < 5000; i++) {
    if (repeat === 'daily') dt = addDays(dt, 1)
    else if (repeat === 'weekdays') { dt = addDays(dt, 1); while (wdMon(dt) >= 5) dt = addDays(dt, 1) }
    else if (repeat === 'weekly') dt = addDays(dt, 7)
    else if (repeat === 'monthly') dt = addMonths(dt, 1)
    else return dt
    if (dt > now) return dt
  }
  return dt
}

export function parseHHMM(text) {
  const m = /^\s*([01]?\d|2[0-3])[:.]?([0-5]\d)?\s*$/.exec(text || '')
  if (!m) return null
  return `${pad(+m[1])}:${pad(+(m[2] || 0))}`
}
