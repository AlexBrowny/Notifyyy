// Разбор времени из русского текста: «завтра в 10:00», «через 2 часа», «25.12»,
// «в пятницу в 10», «в 9 вечера», «каждый день в 8:00», «по будням», «каждый понедельник».
// Работает с «наивными» датами из time.js.
import { addDays, addMinutes, dayStart, mk, sameDay, wdMon } from './time.js'

const B = '(?<![\\p{L}\\p{N}_])' // граница слова (\b не работает с кириллицей)
const E = '(?![\\p{L}\\p{N}_])'
const R = (src) => new RegExp(src, 'iu')

const WEEKDAYS = {
  пн: 0, понедельник: 0, вт: 1, вторник: 1, ср: 2, среда: 2, среду: 2, чт: 3, четверг: 3,
  пт: 4, пятница: 4, пятницу: 4, сб: 5, суббота: 5, субботу: 5, вс: 6, воскресенье: 6,
}
const WDS = 'понедельник|вторник|среду|среда|четверг|пятницу|пятница|субботу|суббота|воскресенье|пн|вт|ср|чт|пт|сб|вс'

const RE_REPEAT = [
  [R(`${B}(?:ежедневно|каждый\\s+день|каждое\\s+утро|каждый\\s+вечер)${E}`), 'daily'],
  [R(`${B}(?:по\\s+будням|каждый\\s+будний\\s+день)${E}`), 'weekdays'],
  [R(`${B}(?:еженедельно|каждую\\s+неделю)${E}`), 'weekly'],
  [R(`${B}(?:ежемесячно|каждый\\s+месяц)${E}`), 'monthly'],
  [R(`${B}кажд(?:ый|ую|ое)\\s+(?=(?:${WDS})${E})`), 'weekly'],
]
const RE_REL = R(`${B}через\\s+(?:(\\d+(?:[.,]\\d+)?)\\s*)?(полчаса|полтора\\s+часа|минут[уы]?|мин|час(?:а|ов)?|ч|дн(?:я|ей)|день|сутки|недел[юиь]|нед)${E}`)
const RE_TIME = R(`(?:${B}(?:в|к)\\s*)?(?<!\\p{N})([01]?\\d|2[0-3]):([0-5]\\d)(?!\\p{N})`)
const RE_TIME_DOT = R(`${B}(?:в|к)\\s*([01]?\\d|2[0-3])\\.([0-5]\\d)(?!\\p{N})`)
const RE_HOUR = R(`${B}(?:в|к)\\s+(\\d{1,2})(?:\\s*(утра|дня|вечера|ночи)${E}|\\s*(?:ч|час(?:а|ов)?)${E})?(?=\\s|$|[,.!?;])`)
const RE_PART = R(`${B}(утром|днем|днём|вечером|ночью)${E}`)
const RE_DAYWORD = R(`${B}(сегодня|завтра|послезавтра)${E}`)
const RE_WEEKDAY = R(`${B}(?:(?:в|во)\\s+)?(${WDS})${E}`)
const RE_DATE = R('(?<!\\p{N})(\\d{1,2})[./](\\d{1,2})(?:[./](\\d{4}|\\d{2}))?(?!\\p{N})')

const PART_HOURS = { утром: 9, днем: 13, днём: 13, вечером: 19, ночью: 23 }

const mask = (s, m) => s.slice(0, m.index) + ' '.repeat(m[0].length) + s.slice(m.index + m[0].length)

function clean(s) {
  s = s.replace(/\s+/g, ' ').trim()
  for (let i = 0; i < 3; i++) {
    s = s.replace(/^(?:в|во|и)\s+/iu, '').replace(/\s+(?:в|во|на|к|до|и)$/iu, '')
    s = s.replace(/^[\s,.;:\-—–]+|[\s,.;:\-—–]+$/g, '')
  }
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

const withTime = (d, h, mi) => mk(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, mi)

/**
 * @param {string} text
 * @param {Date} now наивное «сейчас» пользователя
 * @returns {{dt: Date|null, title: string, repeat: string|null}}
 */
export function parse(text, now, defaultHour = 9) {
  let s = String(text || '')
  let repeat = null
  for (const [rx, kind] of RE_REPEAT) {
    const m = rx.exec(s)
    if (m) { repeat = kind; s = mask(s, m); break }
  }

  let hour = null, minute = null
  let m = RE_TIME.exec(s) || RE_TIME_DOT.exec(s)
  if (m) {
    hour = +m[1]; minute = +m[2]; s = mask(s, m)
  } else {
    m = RE_HOUR.exec(s)
    if (m && +m[1] <= 23) {
      hour = +m[1]; minute = 0
      const part = (m[2] || '').toLowerCase()
      if ((part === 'дня' || part === 'вечера') && hour < 12) hour += 12
      else if (part === 'ночи' && hour === 12) hour = 0
      s = mask(s, m)
    }
  }
  m = RE_PART.exec(s)
  if (m) {
    const w = m[1].toLowerCase()
    if (hour === null) { hour = PART_HOURS[w]; minute = 0 } else if (['вечером', 'днем', 'днём'].includes(w) && hour < 12) hour += 12
    s = mask(s, m)
  }

  m = RE_REL.exec(s)
  if (m) {
    const n = m[1] ? parseFloat(m[1].replace(',', '.')) : 1
    const unit = m[2].toLowerCase()
    let mins
    if (unit === 'полчаса') mins = 30
    else if (unit.startsWith('полтора')) mins = 90
    else if (unit.startsWith('мин')) mins = n
    else if (unit.startsWith('ч')) mins = n * 60
    else if (unit.startsWith('д') || unit === 'сутки') mins = n * 1440
    else mins = n * 10080
    s = mask(s, m)
    let dt = addMinutes(now, Math.round(mins))
    dt = new Date(Math.floor(dt.getTime() / 6e4) * 6e4)
    if (hour !== null && mins >= 1440) dt = withTime(dt, hour, minute)
    return { dt, title: clean(s), repeat }
  }

  let day = null, explicitDate = false, yearGiven = false
  m = RE_DAYWORD.exec(s)
  if (m) {
    day = addDays(dayStart(now), { сегодня: 0, завтра: 1, послезавтра: 2 }[m[1].toLowerCase()])
    s = mask(s, m)
  } else if ((m = RE_WEEKDAY.exec(s))) {
    const wd = WEEKDAYS[m[1].toLowerCase()]
    let ahead = (wd - wdMon(now) + 7) % 7
    if (ahead === 0) ahead = withTime(now, hour ?? defaultHour, minute ?? 0) > now ? 0 : 7
    day = addDays(dayStart(now), ahead)
    s = mask(s, m)
  } else if ((m = RE_DATE.exec(s))) {
    const d = +m[1], mo = +m[2], y = m[3]
    const year = y ? (y.length === 2 ? 2000 + +y : +y) : now.getUTCFullYear()
    const cand = mk(year, mo - 1, d)
    if (mo >= 1 && mo <= 12 && cand.getUTCDate() === d && cand.getUTCMonth() === mo - 1) {
      day = cand; explicitDate = true; yearGiven = !!y; s = mask(s, m)
    }
  }

  if (day === null && hour === null) {
    if (repeat) { hour = defaultHour; minute = 0 } else return { dt: null, title: clean(s), repeat }
  }

  let dt
  if (day === null) {
    dt = withTime(now, hour, minute)
    if (dt <= now) dt = addDays(dt, 1)
  } else {
    if (hour === null) { hour = defaultHour; minute = 0 }
    dt = withTime(day, hour, minute)
    if (dt <= now) {
      if (explicitDate && !yearGiven) dt = mk(dt.getUTCFullYear() + 1, dt.getUTCMonth(), dt.getUTCDate(), hour, minute)
      else if (sameDay(day, now)) {
        const t = addMinutes(now, 60)
        dt = mk(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours(), 0)
      }
    }
  }
  if (repeat === 'weekdays') while (wdMon(dt) >= 5) dt = addDays(dt, 1)
  return { dt, title: clean(s), repeat }
}
