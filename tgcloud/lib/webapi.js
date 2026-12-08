// Логика API для Mini App. Пользователь берётся из проверенных платформой initData.
import { EndpointError } from 'sdk'
import * as S from './store.js'
import { DEFAULT_TZ } from './config.js'
import { completeTask, computeStats, createTask, reopenTask, setDue, skipTask, snoozeTask, tzOf } from './logic.js'
import { PRIO_NAG, REPEAT_NAME, TIMEZONES, tzLabel } from './texts.js'
import { localStr, offsetMin, parseHHMM, parseLocalStr, toLocal, toTs } from './time.js'
import { parse } from './timeparse.js'
import { del } from './tg.js'
import { encodeChecklist, getChecklist } from './checklist.js'
import { schedulerStatus } from './watchdog.js'

const ACCENTS = new Set(['forest', 'ocean', 'plum', 'ember'])

export async function userFromCtx(ctx) {
  const u = ctx?.initData?.user
  if (!u || !u.id) throw new EndpointError('Unauthorized', { code: 'UNAUTHORIZED' })
  const { user } = await S.ensureUser(u.id, u.id, u.first_name, DEFAULT_TZ)
  return user
}

const ls = (ts, tz) => (ts ? localStr(toLocal(ts, tz)) : null)

function taskJson(t, tz, logs) {
  const lg = logs && logs.get(t.id)
  return {
    log_count: lg ? lg.n : 0, last_log: lg ? { text: lg.text, at: ls(lg.created_at, tz) } : null,
    id: t.id, title: t.title, note: t.note, priority: t.priority, repeat: t.repeat, nag: t.nag_minutes,
    status: t.status, stage: t.stage, due: ls(t.due_at, tz), done: ls(t.done_at, tz), reminders: t.remind_count,
    checklist: getChecklist(t),
  }
}

export async function buildState(user) {
  const tz = tzOf(user)
  const now = S.nowTs()
  const active = await S.activeTasks(user.user_id)
  const done = await S.doneTasks(user.user_id, 60)
  const st = await computeStats(user, now)
  const comps = await S.completions(user.user_id, now - 62 * 86400, 4e12, 100000)
  // Массив, а не { 1:…, 2:…, 3:… }: платформа не передаёт объекты с числовыми ключами.
  const byPrio = [0, 0, 0, 0] // индекс = приоритет 1..3
  const sched = await schedulerStatus(now)
  const logs = new Map((await S.logSummary(user.user_id)).map((r) => [r.task_id, r]))
  for (const c of comps) if (c.done_at >= now - 30 * 86400) byPrio[c.priority || 2]++
  return {
    now: ls(now, tz),
    user: {
      name: user.name, tz: user.tz, tz_label: tzLabel(user.tz, offsetMin(user.tz, now)),
      morning: user.morning, evening: user.evening, quiet_start: user.quiet_start, quiet_end: user.quiet_end,
      accent: user.accent || 'forest', week_start: user.week_start ?? 1,
    },
    timezones: TIMEZONES.map(([z]) => ({ id: z, label: tzLabel(z, offsetMin(z, now)) })),
    tasks: [...active, ...done].map((t) => taskJson(t, tz, logs)),
    history: comps.slice(0, 300).map((c) => ({ title: c.title, priority: c.priority, done: ls(c.done_at, tz), on_time: !!c.on_time })),
    by_day: st.byDay,
    by_priority: byPrio,
    scheduler: { ok: sched.ok, last: ls(sched.last, tz) },
    stats: {
      today: st.today, week: st.week, month: st.month, total: st.total, on_time: st.on_time,
      streak: st.streak, best_streak: st.best_streak, active: st.active, doing: st.doing, overdue: st.overdue,
    },
  }
}

function localToTs(s, tz) {
  if (!s) return null
  const n = parseLocalStr(s)
  if (!n) throw new EndpointError('Неверная дата', { code: 'BAD_DATE' })
  return toTs(n, tz)
}

export async function createFromApp(input, ctx) {
  const user = await userFromCtx(ctx)
  const tz = tzOf(user)
  let title = String(input.title || '').trim()
  let due = localToTs(input.due, tz)
  let repeat = REPEAT_NAME[input.repeat] ? input.repeat : null
  if (due == null && input.smart !== false) {
    const p = parse(title, toLocal(S.nowTs(), tz))
    if (p.dt) { due = toTs(p.dt, tz); title = p.title || title }
    repeat = repeat && repeat !== 'none' ? repeat : p.repeat
  }
  if (!title) throw new EndpointError('Пустая задача', { code: 'EMPTY' })
  const prio = [1, 2, 3].includes(Number(input.priority)) ? Number(input.priority) : 2
  const nag = Number.isInteger(Number(input.nag)) && input.nag !== null && input.nag !== '' ? Math.max(0, Number(input.nag)) : PRIO_NAG[prio]
  await createTask(user, {
    title, dueAt: due, priority: prio, repeat, nag,
    note: String(input.note || '').trim() || null, stage: input.stage === 'doing' ? 'doing' : 'todo',
    checklist: encodeChecklist(input.checklist),
  })
  return buildState(user)
}

export async function taskOp(input, ctx) {
  const user = await userFromCtx(ctx)
  const tz = tzOf(user)
  const t = await S.getTask(Number(input.id), user.user_id)
  if (!t || t.status === 'deleted') throw new EndpointError('Задача не найдена', { code: 'NOT_FOUND' })
  const dropReminder = async () => { if (t.last_msg_id) { await del(user.chat_id, t.last_msg_id); await S.updateTask(t.id, { last_msg_id: null }) } }

  switch (input.action) {
    case 'done': if (t.status === 'active') { await dropReminder(); await completeTask(t, user) } break
    case 'reopen': if (t.status === 'done') await reopenTask(t); break
    case 'skip': await dropReminder(); await skipTask(t, user); break
    case 'snooze': await snoozeTask(t, user, String(input.value ?? '60')); break
    case 'delete': await dropReminder(); await S.deleteTask(t.id); break
    case 'check': { // отметить / снять отметку с подзадачи по номеру
      const ck = getChecklist(t), i = Number(input.value)
      if (!ck[i]) throw new EndpointError('Подзадача не найдена', { code: 'NOT_FOUND' })
      ck[i].d = ck[i].d ? 0 : 1
      await S.updateTask(t.id, { checklist: encodeChecklist(ck) })
      break
    }
    case 'update': {
      const f = input.fields || {}
      const upd = {}
      if ('title' in f && String(f.title).trim()) upd.title = String(f.title).trim().slice(0, 200)
      if ('note' in f) upd.note = String(f.note || '').trim() || null
      if ([1, 2, 3].includes(Number(f.priority))) upd.priority = Number(f.priority)
      if ('nag' in f && Number.isFinite(Number(f.nag))) upd.nag_minutes = Math.max(0, Number(f.nag))
      if (f.stage === 'todo' || f.stage === 'doing') upd.stage = f.stage
      if (REPEAT_NAME[f.repeat]) upd.repeat = f.repeat
      if (Array.isArray(f.checklist)) upd.checklist = encodeChecklist(f.checklist)
      if (Object.keys(upd).length) await S.updateTask(t.id, upd)
      if ('due' in f) {
        const due = localToTs(f.due, tz)
        if (due !== t.due_at) {
          await setDue(await S.getTask(t.id), due)
          if (due && upd.repeat) await S.updateTask(t.id, { repeat: upd.repeat })
        }
      }
      break
    }
    default: throw new EndpointError('Неизвестное действие', { code: 'BAD_ACTION' })
  }
  return buildState(user)
}

export async function saveSettings(input, ctx) {
  const user = await userFromCtx(ctx)
  const upd = {}
  if (input.tz && TIMEZONES.some(([z]) => z === input.tz)) upd.tz = input.tz
  for (const key of ['morning', 'evening', 'quiet_start', 'quiet_end']) {
    if (key in input) {
      upd[key] = input[key] ? parseHHMM(input[key]) : null
      if (key === 'morning' || key === 'evening') upd[`last_${key}`] = null
    }
  }
  if (ACCENTS.has(input.accent)) upd.accent = input.accent
  if (input.week_start === 0 || input.week_start === 1) upd.week_start = input.week_start
  if (Object.keys(upd).length) await S.updateUser(user.user_id, upd)
  return buildState(await S.getUser(user.user_id))
}

/**
 * Ход работы задачи: { id, add?: 'текст', del?: id записи } → { items, task }.
 * task — обновлённая задача (последняя запись и число записей) для карточек Mini App.
 */
export async function taskLogOp(input, ctx) {
  const user = await userFromCtx(ctx)
  const tz = tzOf(user)
  const t = await S.getTask(Number(input.id), user.user_id)
  if (!t || t.status === 'deleted') throw new EndpointError('Задача не найдена', { code: 'NOT_FOUND' })
  if (input.add != null) {
    const text = String(input.add).trim()
    if (!text) throw new EndpointError('Пустая запись', { code: 'EMPTY' })
    await S.addLog(t.id, user.user_id, text)
  }
  if (input.del != null) await S.deleteLog(Number(input.del), user.user_id)
  const rows = await S.taskLogs(t.id)
  const logs = new Map(rows.length ? [[t.id, { ...rows[0], n: rows.length }]] : [])
  return {
    items: rows.map((r) => ({ id: r.id, text: r.text, at: ls(r.created_at, tz) })),
    task: taskJson(t, tz, logs),
  }
}
