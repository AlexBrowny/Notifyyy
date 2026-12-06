// Операции над задачами и сборка экранов: «Сегодня», «Итоги дня», «Статистика», списки.
import * as S from './store.js'
import { getChecklist } from './checklist.js'
import { T, ik, webAppRow } from './kb.js'
import {
  PRIO_EMOJI, PRIO_NAG, WD_SHORT, dateTitle, esc, fmtDueShort, fmtSpan, plural, progressBar,
} from './texts.js'
import { addDays, dayStart, hm, mk, nextOccurrence, pad, toLocal, toTs, wdMon, ymd } from './time.js'

const PAGE = 8
const ListBtn = (text, f, p) => ({ text, callback_data: `l:${f}:${p}` })
const ON_TIME_GRACE = 30 * 60

export const tzOf = (user) => user.tz || 'UTC'

export function dayBounds(user, now, offsetDays = 0) {
  const tz = tzOf(user)
  const start = addDays(dayStart(toLocal(now, tz)), offsetDays)
  return [toTs(start, tz), toTs(addDays(start, 1), tz)]
}

export function morningTs(user, now, days = 1) {
  const tz = tzOf(user)
  const [h, m] = (user.morning || '09:00').split(':').map(Number)
  const d = addDays(toLocal(now, tz), days)
  return toTs(mk(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m), tz)
}

// ---------------- операции ----------------
export async function createTask(user, { title, dueAt = null, priority = 2, repeat = null, nag = null, note = null, stage = 'todo', checklist = null }) {
  return S.addTask(user.user_id, {
    title: String(title).slice(0, 200), dueAt, priority,
    repeat: repeat && dueAt ? repeat : 'none',
    nag: nag == null ? PRIO_NAG[priority] : nag, note, stage, checklist,
  })
}

function nextTs(task, user, now) {
  const tz = tzOf(user)
  return toTs(nextOccurrence(toLocal(task.due_at, tz), task.repeat, toLocal(now, tz)), tz)
}

/** Отмечает выполнение. Для повторяющихся задач возвращает время следующего срока. */
export async function completeTask(task, user, now = S.nowTs()) {
  const onTime = task.due_at == null || now <= task.due_at + ON_TIME_GRACE
  await S.addCompletion(task, now, onTime)
  if (task.repeat !== 'none' && task.due_at) {
    const nxt = nextTs(task, user, now)
    // у повторяющейся задачи чек-лист начинается заново
    const ck = getChecklist(task)
    const reset = ck.length ? { checklist: JSON.stringify(ck.map((x) => ({ ...x, d: 0 }))) } : {}
    await S.updateTask(task.id, { due_at: nxt, next_remind_at: nxt, remind_count: 0, last_msg_id: null, stage: 'todo', ...reset })
    return nxt
  }
  await S.updateTask(task.id, { status: 'done', done_at: now, next_remind_at: null, last_msg_id: null })
  return null
}

export async function skipTask(task, user, now = S.nowTs()) {
  if (task.repeat === 'none' || !task.due_at) return null
  const nxt = nextTs(task, user, now)
  await S.updateTask(task.id, { due_at: nxt, next_remind_at: nxt, remind_count: 0, last_msg_id: null })
  return nxt
}

export async function reopenTask(task) {
  const now = S.nowTs()
  await S.updateTask(task.id, { status: 'active', done_at: null, next_remind_at: task.due_at ? Math.max(task.due_at, now) : null, remind_count: 0 })
  await S.undoLastCompletion(task.id)
}

/** value: минуты или 'tm' (завтра утром). Возвращает время следующего напоминания. */
export async function snoozeTask(task, user, value, now = S.nowTs()) {
  if (value === 'tm') {
    const due = morningTs(user, now, 1)
    await S.updateTask(task.id, { due_at: due, next_remind_at: due, remind_count: 0 })
    return due
  }
  const at = now + Number(value) * 60
  await S.updateTask(task.id, { next_remind_at: at })
  return at
}

export async function setDue(task, dueAt) {
  const f = { due_at: dueAt, next_remind_at: dueAt, remind_count: 0 }
  if (dueAt == null) f.repeat = 'none'
  await S.updateTask(task.id, f)
}

export async function moveUndoneToTomorrow(user, now) {
  const tz = tzOf(user)
  const [, end] = dayBounds(user, now)
  const undone = await S.activeDueBefore(user.user_id, end)
  const tomorrow = addDays(toLocal(now, tz), 1)
  for (const t of undone) {
    const old = toLocal(t.due_at, tz)
    const ts = toTs(mk(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth(), tomorrow.getUTCDate(), old.getUTCHours(), old.getUTCMinutes()), tz)
    await S.updateTask(t.id, { due_at: ts, next_remind_at: ts, remind_count: 0 })
  }
  return undone.length
}

// ---------------- экраны ----------------
function taskButton(t, tz, now) {
  const over = t.due_at != null && t.due_at < now
  const icon = over ? '❗' : PRIO_EMOJI[t.priority]
  const title = t.title.length <= 32 ? t.title : t.title.slice(0, 31) + '…'
  const rep = t.repeat !== 'none' ? ' 🔁' : ''
  return { text: t.due_at ? `${icon} ${fmtDueShort(t.due_at, tz, now)} · ${title}${rep}` : `${icon} ${title}`, callback_data: T('open', t.id) }
}

export async function buildToday(user, now, morning = false) {
  const tz = tzOf(user)
  const [start, end] = dayBounds(user, now)
  const active = await S.activeTasks(user.user_id)
  const overdue = active.filter((t) => t.due_at != null && t.due_at < now)
  const today = active.filter((t) => t.due_at != null && t.due_at >= now && t.due_at < end)
  const nodue = active.filter((t) => t.due_at == null)
  const doneToday = await S.completions(user.user_id, start)
  const loc = toLocal(now, tz)
  const name = esc(user.name || '')
  const lines = [morning
    ? `☀️ <b>Доброе утро${name ? ', ' + name : ''}!</b>\nВот твой план на ${dateTitle(loc)}`
    : `📅 <b>План на сегодня</b> · ${dateTitle(loc)}`, '']
  if (overdue.length) {
    lines.push(`🚨 <b>Просрочено (${overdue.length})</b>`)
    for (const t of overdue.slice(0, 10)) lines.push(`  ${PRIO_EMOJI[t.priority]} ${esc(t.title)} — <i>${fmtSpan(now - t.due_at)} назад</i>`)
    lines.push('')
  }
  if (today.length) {
    lines.push(`⏳ <b>На сегодня (${today.length})</b>`)
    for (const t of today.slice(0, 15)) {
      lines.push(`  <code>${hm(toLocal(t.due_at, tz))}</code> ${PRIO_EMOJI[t.priority]} ${esc(t.title)}${t.repeat !== 'none' ? ' 🔁' : ''}`)
    }
    lines.push('')
  }
  if (nodue.length) {
    lines.push(`📌 <b>Без срока (${nodue.length})</b>`)
    for (const t of nodue.slice(0, 5)) lines.push(`  ${PRIO_EMOJI[t.priority]} ${esc(t.title)}`)
    lines.push('')
  }
  if (!overdue.length && !today.length && !nodue.length) lines.push('🎉 Задач на сегодня нет. Напиши, что нужно сделать — я прослежу!', '')
  const total = doneToday.length + overdue.length + today.length
  if (total) lines.push(`✅ Выполнено сегодня: <b>${doneToday.length}</b> из ${total}`, progressBar(doneToday.length, total))
  if (morning && (overdue.length || today.length)) lines.push('', '<i>Я буду напоминать о каждой задаче, пока ты её не закроешь 💪</i>')

  const kb = [...overdue, ...today].slice(0, 10).concat(nodue.slice(0, 3)).map((t) => [taskButton(t, tz, now)])
  const w = webAppRow()
  if (w) kb.push(w)
  return { text: lines.join('\n'), kb: ik(kb) }
}

export async function buildEvening(user, now) {
  const [start, end] = dayBounds(user, now)
  const done = await S.completions(user.user_id, start)
  const undone = await S.activeDueBefore(user.user_id, end)
  if (!done.length && !undone.length) return { text: null, kb: null }
  const total = done.length + undone.length
  const pct = Math.round((100 * done.length) / total)
  const lines = ['🌙 <b>Итоги дня</b>', '', `✅ Выполнено: <b>${done.length}</b>`]
  for (const c of done.slice(0, 8)) lines.push(`  <s>${esc(c.title)}</s>`)
  if (undone.length) {
    lines.push('', `⏳ Не выполнено: <b>${undone.length}</b>`)
    for (const t of undone.slice(0, 8)) lines.push(`  ${PRIO_EMOJI[t.priority]} ${esc(t.title)}`)
  }
  lines.push('', progressBar(done.length, total), '')
  lines.push(pct === 100 ? '🏆 <b>Идеальный день!</b> Все задачи закрыты.'
    : pct >= 70 ? '💪 Хороший день! Осталось совсем немного.'
      : pct >= 40 ? '🙂 Неплохо, но можно лучше.' : '😤 Сегодня было тяжело. Завтра соберись — ты можешь больше!')
  if (undone.length) lines.push('', '<b>Что с невыполненным?</b> Отметь сделанное или перенеси на завтра:')
  const kb = undone.slice(0, 6).map((t) => [{ text: `✅ ${t.title.length <= 34 ? t.title : t.title.slice(0, 33) + '…'}`, callback_data: T('edone', t.id) }])
  if (undone.length) kb.push([{ text: '➡️ Перенести всё на завтра', callback_data: T('mvall', 0) }])
  return { text: lines.join('\n'), kb: ik(kb) }
}

export async function computeStats(user, now) {
  const tz = tzOf(user)
  const [startToday] = dayBounds(user, now)
  const comps = await S.completions(user.user_id, now - 400 * 86400, 4e12, 100000)
  const active = await S.activeTasks(user.user_id)
  const byDay = {}
  for (const c of comps) { const k = ymd(toLocal(c.done_at, tz)); byDay[k] = (byDay[k] || 0) + 1 }
  const today = dayStart(toLocal(now, tz))
  let streak = 0
  let d = byDay[ymd(today)] ? today : addDays(today, -1)
  while (byDay[ymd(d)]) { streak++; d = addDays(d, -1) }
  let best = 0, cur = 0
  for (let i = 400; i >= 0; i--) { if (byDay[ymd(addDays(today, -i))]) { cur++; best = Math.max(best, cur) } else cur = 0 }
  const month = comps.filter((c) => c.done_at >= now - 30 * 86400)
  const withDue = month.filter((c) => c.due_at)
  return {
    today: comps.filter((c) => c.done_at >= startToday).length,
    week: comps.filter((c) => c.done_at >= now - 7 * 86400).length,
    month: month.length,
    total: comps.length,
    on_time: withDue.length ? Math.round((100 * withDue.reduce((a, c) => a + (c.on_time ? 1 : 0), 0)) / withDue.length) : null,
    streak, best_streak: best,
    active: active.length,
    doing: active.filter((t) => t.stage === 'doing').length,
    overdue: active.filter((t) => t.due_at != null && t.due_at < now).length,
    byDay, todayDate: today,
  }
}

export async function buildStats(user, now) {
  const s = await computeStats(user, now)
  const lines = ['📊 <b>Статистика</b>', '',
    `✅ Сегодня: <b>${s.today}</b>`,
    `📆 За 7 дней: <b>${s.week}</b>   ·   за 30 дней: <b>${s.month}</b>`]
  if (s.on_time != null) lines.push(`🎯 В срок: <b>${s.on_time}%</b> (за 30 дней)`)
  lines.push(`🔥 Серия: <b>${s.streak}</b> ${plural(s.streak, 'день', 'дня', 'дней')} подряд   ·   рекорд: ${s.best_streak}`)
  lines.push(`⏳ Активных: <b>${s.active}</b>   ·   🚨 просрочено: <b>${s.overdue}</b>`, '', '<b>Последние 7 дней</b>')
  const days = [6, 5, 4, 3, 2, 1, 0].map((i) => addDays(s.todayDate, -i))
  const counts = days.map((d) => s.byDay[ymd(d)] || 0)
  const mx = Math.max(1, ...counts)
  days.forEach((d, i) => {
    const c = counts[i]
    lines.push(`<code>${WD_SHORT[wdMon(d)]} ${pad(d.getUTCDate())}</code> ${c ? '█'.repeat(Math.round((10 * c) / mx)) : '·'} ${c}`)
  })
  return lines.join('\n')
}

export async function buildList(user, f, page, now) {
  const tz = tzOf(user)
  const tabs = [['active', 'Активные'], ['overdue', 'Просрочены'], ['done', 'Выполнены']]
    .map(([k, n]) => ({ text: k === f ? `• ${n} •` : n, callback_data: `l:${k}:0` }))
  const kb = [tabs]
  if (f === 'done') {
    const comps = await S.completions(user.user_id, 0, 4e12, 200)
    const items = await S.doneTasks(user.user_id, 5)
    const lines = [`✅ <b>Выполненные</b> (${comps.length})`, '']
    for (const c of comps.slice(page * 15, (page + 1) * 15)) {
      const d = toLocal(c.done_at, tz)
      lines.push(`<code>${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)} ${hm(d)}</code> ${esc(c.title)}${c.on_time ? '' : ' ⏰'}`)
    }
    if (!comps.length) lines.push('Пока пусто. Закрой первую задачу! 💪')
    for (const t of items) kb.push([{ text: `↩️ ${t.title.length <= 30 ? t.title : t.title.slice(0, 29) + '…'}`, callback_data: T('open', t.id) }])
    nav(kb, f, page, comps.length, 15)
    return { text: lines.join('\n'), kb: ik(kb) }
  }
  const active = await S.activeTasks(user.user_id)
  const overdue = active.filter((t) => t.due_at != null && t.due_at < now)
  let tasks, title, empty
  if (f === 'overdue') {
    tasks = overdue; title = `🚨 <b>Просроченные задачи</b> (${tasks.length})`; empty = 'Просроченных задач нет 👏'
  } else {
    tasks = [...overdue, ...active.filter((t) => !overdue.includes(t))]
    title = `📋 <b>Активные задачи</b> (${tasks.length})`
    empty = 'Задач нет. Напиши мне, что нужно сделать, например:\n<i>Купить продукты сегодня в 19:00</i>'
  }
  for (const t of tasks.slice(page * PAGE, (page + 1) * PAGE)) kb.push([taskButton(t, tz, now)])
  nav(kb, f, page, tasks.length, PAGE)
  return { text: `${title}\n\n${tasks.length ? 'Нажми на задачу, чтобы открыть её.' : empty}`, kb: ik(kb) }
}

function nav(kb, f, page, total, per) {
  const pages = Math.ceil(total / per)
  if (pages <= 1) return
  const r = []
  if (page > 0) r.push(ListBtn('◀️', f, page - 1))
  r.push(ListBtn(`${page + 1}/${pages}`, f, page))
  if (page < pages - 1) r.push(ListBtn('▶️', f, page + 1))
  kb.push(r)
}
