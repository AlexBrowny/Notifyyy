// Доступ к базе (сырые SQL-запросы с именованными параметрами :name).
import { db } from 'sdk'

const P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [':' + k, v === undefined ? null : v]))
const all = (q, p = {}) => db.all(q, P(p))
const get = (q, p = {}) => db.get(q, P(p))
const run = (q, p = {}) => db.run(q, P(p))
export const nowTs = () => Math.floor(Date.now() / 1000)

const USER_FIELDS = new Set(['chat_id', 'name', 'tz', 'morning', 'evening', 'quiet_start', 'quiet_end',
  'accent', 'week_start', 'last_morning', 'last_evening', 'active', 'state'])
const TASK_FIELDS = new Set(['title', 'note', 'due_at', 'priority', 'repeat', 'nag_minutes', 'next_remind_at',
  'remind_count', 'last_msg_id', 'status', 'stage', 'done_at', 'checklist'])

function setClause(fields, allowed) {
  const keys = Object.keys(fields).filter((k) => allowed.has(k))
  return { keys, sql: keys.map((k) => `${k} = :${k}`).join(', ') }
}

// ---------- users ----------
export const getUser = (userId) => get('SELECT * FROM users WHERE user_id = :u', { u: userId })
export const activeUsers = () => all('SELECT * FROM users WHERE active = 1')
/** Владелец бота — тот, кто первым нажал /start: ему приходят служебные предупреждения. */
export const ownerUser = () => get('SELECT * FROM users WHERE active = 1 ORDER BY created_at, user_id LIMIT 1')

export async function updateUser(userId, fields) {
  const { keys, sql } = setClause(fields, USER_FIELDS)
  if (!keys.length) return
  await run(`UPDATE users SET ${sql} WHERE user_id = :__id`, { ...pickKeys(fields, keys), __id: userId })
}

export async function ensureUser(userId, chatId, name, defaultTz) {
  let u = await getUser(userId)
  if (!u) {
    await run('INSERT INTO users (user_id, chat_id, name, tz, morning, evening, quiet_start, quiet_end, accent, week_start, active, created_at) ' +
      "VALUES (:u, :c, :n, :tz, '09:00', '21:00', '23:00', '08:00', 'forest', 1, 1, :t)",
    { u: userId, c: chatId, n: name ?? null, tz: defaultTz, t: nowTs() })
    return { user: await getUser(userId), created: true }
  }
  if (!u.active || u.chat_id !== chatId || (name && u.name !== name)) {
    if (!u.active) {
      await run('UPDATE tasks SET next_remind_at = MAX(due_at, :now) WHERE user_id = :u AND status = \'active\' AND due_at IS NOT NULL',
        { now: nowTs(), u: userId })
    }
    await updateUser(userId, { chat_id: chatId, name: name || u.name, active: 1 })
    u = await getUser(userId)
  }
  return { user: u, created: false }
}

export const getState = (user) => { try { return user.state ? JSON.parse(user.state) : null } catch { return null } }
export const setState = (userId, st) => updateUser(userId, { state: st ? JSON.stringify(st) : null })

// ---------- tasks ----------
export async function addTask(userId, { title, dueAt = null, priority = 2, repeat = 'none', nag = 30, note = null, stage = 'todo', checklist = null }) {
  const r = await run('INSERT INTO tasks (user_id, title, note, due_at, priority, repeat, nag_minutes, next_remind_at, remind_count, status, stage, created_at, checklist) ' +
    "VALUES (:u, :title, :note, :due, :prio, :rep, :nag, :due, 0, 'active', :stage, :t, :ck)",
  { u: userId, title, note, due: dueAt, prio: priority, rep: repeat, nag, stage, t: nowTs(), ck: checklist })
  return getTask(r.lastInsertRowid)
}

export const getTask = (id, userId) => userId == null
  ? get('SELECT * FROM tasks WHERE id = :id', { id })
  : get('SELECT * FROM tasks WHERE id = :id AND user_id = :u', { id, u: userId })

export async function updateTask(id, fields) {
  const { keys, sql } = setClause(fields, TASK_FIELDS)
  if (!keys.length) return
  await run(`UPDATE tasks SET ${sql} WHERE id = :__id`, { ...pickKeys(fields, keys), __id: id })
}

export const deleteTask = (id) => run("UPDATE tasks SET status = 'deleted', next_remind_at = NULL WHERE id = :id", { id })

export const activeTasks = (userId) => all(
  "SELECT * FROM tasks WHERE user_id = :u AND status = 'active' ORDER BY due_at IS NULL, due_at, priority, id", { u: userId })

export const activeDueBefore = (userId, ts) => all(
  "SELECT * FROM tasks WHERE user_id = :u AND status = 'active' AND due_at IS NOT NULL AND due_at <= :ts ORDER BY due_at, priority",
  { u: userId, ts })

export const dueReminders = (now, limit = 100) => all(
  "SELECT * FROM tasks WHERE status = 'active' AND next_remind_at IS NOT NULL AND next_remind_at <= :now ORDER BY next_remind_at LIMIT :lim",
  { now, lim: limit })

export const doneTasks = (userId, limit = 50) => all(
  "SELECT * FROM tasks WHERE user_id = :u AND status = 'done' ORDER BY done_at DESC LIMIT :lim", { u: userId, lim: limit })

// ---------- completions ----------
export const addCompletion = (t, doneAt, onTime) => run(
  'INSERT INTO completions (task_id, user_id, title, priority, due_at, done_at, on_time) VALUES (:tid, :u, :title, :p, :due, :done, :ok)',
  { tid: t.id, u: t.user_id, title: t.title, p: t.priority, due: t.due_at, done: doneAt, ok: onTime ? 1 : 0 })

export const undoLastCompletion = (taskId) => run(
  'DELETE FROM completions WHERE id = (SELECT MAX(id) FROM completions WHERE task_id = :t)', { t: taskId })

export const completions = (userId, since, until = 4e12, limit = 1000) => all(
  'SELECT * FROM completions WHERE user_id = :u AND done_at >= :s AND done_at < :e ORDER BY done_at DESC LIMIT :lim',
  { u: userId, s: since, e: until, lim: limit })

// ---------- ход работы ----------
export const LOG_MAX_LEN = 1000
export const addLog = (taskId, userId, text) => run(
  'INSERT INTO task_log (task_id, user_id, text, created_at) VALUES (:t, :u, :x, :c)',
  { t: taskId, u: userId, x: String(text).trim().slice(0, LOG_MAX_LEN), c: nowTs() })
export const taskLogs = (taskId, limit = 200) => all(
  'SELECT * FROM task_log WHERE task_id = :t ORDER BY id DESC LIMIT :l', { t: taskId, l: limit })
export const deleteLog = (id, userId) => run('DELETE FROM task_log WHERE id = :id AND user_id = :u', { id, u: userId })
/** Последняя запись и число записей по каждой задаче пользователя. */
export const logSummary = (userId) => all(
  'SELECT l.task_id, l.text, l.created_at, c.n FROM task_log l JOIN ' +
  '(SELECT task_id, MAX(id) AS mid, COUNT(*) AS n FROM task_log WHERE user_id = :u GROUP BY task_id) c ON l.id = c.mid',
  { u: userId })
export async function lastLog(taskId) {
  const r = await get('SELECT text, created_at, (SELECT COUNT(*) FROM task_log WHERE task_id = :t) AS n FROM task_log WHERE task_id = :t ORDER BY id DESC LIMIT 1', { t: taskId })
  return r ? { text: r.text, at: r.created_at, n: r.n } : null
}
/** Добавляет к задаче поле last_log ({ text, at, n }) для карточек и напоминаний. */
export async function withLog(t) {
  if (!t) return t
  return { ...t, last_log: await lastLog(t.id) }
}

// ---------- meta ----------
export async function getMeta(key) {
  const row = await get('SELECT value FROM meta WHERE key = :k', { k: key })
  return row ? row.value : null
}
export async function setMeta(key, value) {
  if (value == null) await run('DELETE FROM meta WHERE key = :k', { k: key })
  else await run('INSERT INTO meta (key, value) VALUES (:k, :v) ON CONFLICT(key) DO UPDATE SET value = excluded.value', { k: key, v: String(value) })
}

/** Запоминает время такта: последние 30 отметок, чтобы видеть, как часто срабатывает будильник. */
export async function recordTick(now) {
  const row = await get("SELECT value FROM meta WHERE key = 'ticks'")
  let ticks = []
  try { ticks = row ? JSON.parse(row.value) : [] } catch { ticks = [] }
  ticks = [now, ...ticks].slice(0, 30)
  await run("INSERT INTO meta (key, value) VALUES ('ticks', :v) ON CONFLICT(key) DO UPDATE SET value = excluded.value", { v: JSON.stringify(ticks) })
}

export async function recentTicks() {
  const row = await get("SELECT value FROM meta WHERE key = 'ticks'")
  try { return row ? JSON.parse(row.value) : [] } catch { return [] }
}

function pickKeys(o, keys) {
  const r = {}
  for (const k of keys) r[k] = o[k] === undefined ? null : o[k]
  return r
}
