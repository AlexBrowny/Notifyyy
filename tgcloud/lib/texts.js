// Тексты и форматирование сообщений.
import { dayDiff, hm, pad, toLocal, wdMon } from './time.js'
import { ckProgress, getChecklist } from './checklist.js'

export const PRIO_EMOJI = { 1: '🔴', 2: '🟡', 3: '🟢' }
export const PRIO_NAME = { 1: 'Важно', 2: 'Обычно', 3: 'Не срочно' }
export const PRIO_NAG = { 1: 15, 2: 30, 3: 120 }
export const REPEAT_NAME = {
  none: 'не повторять', daily: 'каждый день', weekdays: 'по будням',
  weekly: 'каждую неделю', monthly: 'каждый месяц',
}
export const NAG_OPTIONS = [5, 15, 30, 60, 180, 360, 720, 1440, 0]
export const WD_SHORT = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
export const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа',
  'сентября', 'октября', 'ноября', 'декабря']

export const TIMEZONES = [
  ['Europe/Kaliningrad', 'Калининград', 2], ['Europe/Moscow', 'Москва', 3], ['Europe/Kyiv', 'Киев', 2],
  ['Europe/Minsk', 'Минск', 3], ['Europe/Samara', 'Самара', 4], ['Asia/Baku', 'Баку', 4],
  ['Asia/Tbilisi', 'Тбилиси', 4], ['Asia/Yerevan', 'Ереван', 4], ['Asia/Dubai', 'Дубай', 4],
  ['Asia/Tashkent', 'Ташкент', 5], ['Asia/Dushanbe', 'Душанбе', 5], ['Asia/Yekaterinburg', 'Екатеринбург', 5],
  ['Asia/Almaty', 'Алматы', 5], ['Asia/Bishkek', 'Бишкек', 6], ['Asia/Omsk', 'Омск', 6],
  ['Asia/Novosibirsk', 'Новосибирск', 7], ['Asia/Krasnoyarsk', 'Красноярск', 7],
  ['Asia/Irkutsk', 'Иркутск', 8], ['Asia/Vladivostok', 'Владивосток', 10], ['Europe/Berlin', 'Берлин', 1],
]
const TZ_CITY = Object.fromEntries(TIMEZONES.map(([z, c]) => [z, c]))

export const PRAISE = [
  'Так держать! 💪', 'Отлично! 🔥', 'Минус одна задача! 🎯', 'Супер, продолжай в том же духе ⭐️',
  'Красота! Ещё один шаг вперёд 🚀', 'Сделано — и это главное ✅', 'Вот это контроль! 👏',
]
const NAG_HEADERS = ['⏰ <b>Напоминаю ещё раз</b>', '👀 <b>Задача всё ещё ждёт</b>', '⏰ <b>Не забудь!</b>']
const ANGRY_HEADERS = ['🚨 <b>Задача до сих пор не выполнена!</b>', '🚨 <b>Хватит откладывать!</b>',
  '🚨 <b>Это важно — займись прямо сейчас</b>']

export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)]
export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const plural = (n, a, b, c) => {
  const m10 = n % 10, m100 = n % 100
  return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c
}

export function tzLabel(tz, offsetMinutes) {
  const total = offsetMinutes
  const sign = total >= 0 ? '+' : '−'
  const h = Math.floor(Math.abs(total) / 60), m = Math.abs(total) % 60
  return `${TZ_CITY[tz] || tz} (UTC${sign}${h}${m ? ':' + pad(m) : ''})`
}

export function fmtDue(ts, tz, now) {
  if (ts == null) return 'без срока'
  const d = toLocal(ts, tz), n = toLocal(now, tz)
  const diff = dayDiff(d, n), t = hm(d)
  if (diff === 0) return `сегодня ${t}`
  if (diff === 1) return `завтра ${t}`
  if (diff === -1) return `вчера ${t}`
  const base = `${WD_SHORT[wdMon(d)]}, ${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`
  return d.getUTCFullYear() !== n.getUTCFullYear() ? `${base} ${d.getUTCFullYear()} ${t}` : `${base} ${t}`
}

export function fmtDueShort(ts, tz, now) {
  if (ts == null) return '—'
  const d = toLocal(ts, tz), diff = dayDiff(d, toLocal(now, tz))
  if (diff === 0) return hm(d)
  if (diff === 1) return 'завтра ' + hm(d)
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)} ${hm(d)}`
}

export function fmtSpan(seconds) {
  seconds = Math.abs(Math.trunc(seconds))
  if (seconds < 60) return 'меньше минуты'
  const minutes = Math.floor(seconds / 60)
  const d = Math.floor(minutes / 1440), h = Math.floor((minutes % 1440) / 60), m = minutes % 60
  const parts = []
  if (d) parts.push(`${d} д`)
  if (h) parts.push(`${h} ч`)
  if (m && !d) parts.push(`${m} мин`)
  return parts.join(' ')
}

export function nagName(minutes) {
  if (!minutes) return 'один раз'
  if (minutes < 60) return `каждые ${minutes} мин`
  if (minutes === 60) return 'каждый час'
  if (minutes === 1440) return 'раз в сутки'
  return `каждые ${Math.floor(minutes / 60)} ч`
}

export function progressBar(done, total, width = 10) {
  if (total <= 0) return ''
  const pct = Math.round((100 * done) / total), filled = Math.round((width * done) / total)
  return '▰'.repeat(filled) + '▱'.repeat(width - filled) + `  ${pct}%`
}

export const dateTitle = (d) => `${WD_SHORT[wdMon(d)]}, ${d.getUTCDate()} ${MONTHS_GEN[d.getUTCMonth()]}`

export const cutText = (s, n) => (s.length <= n ? s : s.slice(0, n - 1) + '…')

export function taskCard(t, tz, now, header) {
  const lines = []
  if (header) lines.push(header, '')
  lines.push(`${t.status === 'done' ? '✅ ' : ''}${PRIO_EMOJI[t.priority]} <b>${esc(t.title)}</b>`)
  if (t.note) lines.push(`<i>${esc(t.note)}</i>`)
  const ck = getChecklist(t)
  if (ck.length) {
    const p = ckProgress(ck)
    lines.push('', `☑️ <b>Подзадачи ${p.done}/${p.total}</b>`)
    for (const x of ck.slice(0, 15)) lines.push(x.d ? `  ✅ <s>${esc(x.t)}</s>` : `  ☐ ${esc(x.t)}`)
    if (ck.length > 15) lines.push(`  … ещё ${ck.length - 15}`)
  }
  if (t.last_log) lines.push('', `📝 <b>Ход работы</b> (${t.last_log.n}) · ${fmtDue(t.last_log.at, tz, now)}:`, `<i>${esc(cutText(t.last_log.text, 300))}</i>`)
  lines.push('━━━━━━━━━━━━━━━')
  if (t.due_at) {
    lines.push(`📅 Срок: <b>${fmtDue(t.due_at, tz, now)}</b>`)
    if (t.status === 'active') {
      lines.push(t.due_at < now ? `🚨 <b>Просрочено на ${fmtSpan(now - t.due_at)}</b>` : `⏳ Осталось: ${fmtSpan(t.due_at - now)}`)
    }
  } else lines.push('📅 Срок: не задан')
  lines.push(`🎯 Приоритет: ${PRIO_NAME[t.priority]}`)
  lines.push(`🔁 Повтор: ${REPEAT_NAME[t.repeat] || t.repeat}`)
  lines.push(`🔔 Напоминать: ${nagName(t.nag_minutes)}`)
  if (t.stage === 'doing' && t.status === 'active') lines.push('🛠 Статус: в работе')
  return lines.join('\n')
}

export function reminderText(t, tz, now) {
  const n = t.remind_count
  const head = n === 0 ? '🔔 <b>Напоминание</b>'
    : n < 3 ? `${pick(NAG_HEADERS)}  <i>#${n + 1}</i>` : `${pick(ANGRY_HEADERS)}  <i>#${n + 1}</i>`
  const lines = [head, '', `${PRIO_EMOJI[t.priority]} <b>${esc(t.title)}</b>`]
  if (t.note) lines.push(`<i>${esc(t.note)}</i>`)
  const ck = getChecklist(t)
  if (ck.length) {
    const p = ckProgress(ck), next = ck.find((x) => !x.d)
    lines.push(`☑️ Подзадачи: <b>${p.done}/${p.total}</b>${next ? ` · дальше: ${esc(next.t)}` : ''}`)
  }
  if (t.last_log) lines.push(`📝 Последнее (${fmtDue(t.last_log.at, tz, now)}): <i>${esc(cutText(t.last_log.text, 200))}</i>`)
  if (t.due_at) {
    const when = fmtDue(t.due_at, tz, now)
    lines.push(t.due_at < now - 60 ? `📅 ${when} · <b>просрочено на ${fmtSpan(now - t.due_at)}</b>` : `📅 ${when}`)
  }
  if (t.nag_minutes) lines.push('', `<i>Буду напоминать ${nagName(t.nag_minutes)}, пока не нажмёшь «✅ Сделано»</i>`)
  return lines.join('\n')
}

export const HELP = [
  '<b>Как пользоваться</b>', '',
  '✍️ <b>Добавить задачу</b> — просто напиши её одним сообщением:',
  '• <i>Позвонить маме завтра в 10:00</i>', '• <i>Оплатить интернет 25.12</i>',
  '• <i>Выпить таблетки каждый день в 8:00</i>', '• <i>Отправить отчёт через 2 часа</i>',
  '• <i>Тренировка по будням в 7 утра</i>', '• <i>Планёрка каждый понедельник в 10</i>', '',
  '📋 <b>Много задач сразу</b> — пришли список, каждая задача с новой строки (можно скопировать таблицу). ' +
  'Я разберу его и по каждой задаче спрошу важность и срок. Пункты с «-» под номером станут подзадачами.', '',
  '☑️ <b>Подзадачи</b> — в карточке задачи кнопка «☑️ Подзадачи»: чек-лист с отметками и прогрессом.', '',
  '📝 <b>Ход работы</b> — в карточке задачи: записывай, что сделано и что выяснилось (можно со ссылками).', '',
  '🔔 <b>Напоминания</b> приходят в срок и <b>повторяются</b>, пока ты не нажмёшь «✅ Сделано». ' +
  'Частоту можно менять для каждой задачи. Ночью (в тихие часы) повторов нет.', '',
  '☀️ Утром — план на день, 🌙 вечером — итоги и контроль невыполненного.', '',
  '📱 <b>Приложение</b> (кнопка «Задачи» слева от поля ввода) — дашборд, канбан, календарь и аналитика.', '',
  '<b>Команды</b>', '/today — план на сегодня', '/list — все задачи', '/stats — статистика',
  '/report — итоги дня', '/settings — настройки', '/cancel — отменить ввод',
].join('\n')
