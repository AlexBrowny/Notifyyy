// Админ-модуль: добавляет пачку задач пользователю и присылает ему сводку в Telegram.
// Не деплоится (лежит вне tgcloud/): tools/admin.sh копирует его во временный
// endpoint, выполняет через `tgcloud run` и удаляет. Вход:
// { user_id?, dryRun?, notify?=true, tasks: [{ title, checklist?: ['пункт', ...], due?: 'YYYY-MM-DDTHH:MM' | when?: 'завтра в 10',
//   priority?: 1|2|3, repeat?: 'none'|'daily'|'weekdays'|'weekly'|'monthly', nag?: минуты, note?, stage?: 'todo'|'doing' }] }
import { EndpointError } from 'sdk'
import * as S from '../lib/store.js'
import { completeTask, createTask, tzOf } from '../lib/logic.js'
import { PRIO_EMOJI, PRIO_NAG, REPEAT_NAME, esc, fmtDue } from '../lib/texts.js'
import { localStr, parseLocalStr, toLocal, toTs } from '../lib/time.js'
import { parse } from '../lib/timeparse.js'
import { send } from '../lib/tg.js'
import { encodeChecklist } from '../lib/checklist.js'
import { ik, webAppRow } from '../lib/kb.js'

export default async function (input, ctx) {
  if (ctx?.initData?.user?.id !== 0) throw new EndpointError('Forbidden', { code: 'FORBIDDEN' })
  const user = input.user_id ? await S.getUser(Number(input.user_id)) : (await S.activeUsers())[0]
  if (!user) throw new EndpointError('Пользователь не найден — сначала нажмите /start в боте', { code: 'NO_USER' })
  const tz = tzOf(user), now = S.nowTs()
  const items = []
  for (const raw of input.tasks || []) {
    let title = String(raw.title || '').trim()
    let due = null, repeat = REPEAT_NAME[raw.repeat] ? raw.repeat : null
    if (raw.due) {
      const n = parseLocalStr(raw.due)
      if (!n) throw new EndpointError(`Неверная дата: ${raw.due}`, { code: 'BAD_DATE' })
      due = toTs(n, tz)
    } else if (raw.when) {
      const p = parse(String(raw.when), toLocal(now, tz))
      if (!p.dt) throw new EndpointError(`Не понял срок: ${raw.when}`, { code: 'BAD_DATE' })
      due = toTs(p.dt, tz); repeat = repeat || p.repeat
    }
    if (!title) throw new EndpointError('Пустая задача', { code: 'EMPTY' })
    const priority = [1, 2, 3].includes(Number(raw.priority)) ? Number(raw.priority) : 2
    const nag = raw.nag != null ? Math.max(0, Number(raw.nag)) : PRIO_NAG[priority]
    items.push({ title, due, priority, repeat: due ? (repeat || 'none') : 'none', nag, note: raw.note || null, stage: raw.stage === 'doing' ? 'doing' : 'todo', done: !!raw.done, checklist: encodeChecklist(raw.checklist) })
  }
  const view = (t) => ({ title: t.title, done: !!t.done, due: t.due ? localStr(toLocal(t.due, tz)) : null, priority: t.priority, repeat: t.repeat, nag: t.nag })
  if (input.dryRun) return { user: user.user_id, tz, dryRun: true, tasks: items.map(view) }

  const created = []
  for (const it of items) {
    let t = await createTask(user, { title: it.title, dueAt: it.due, priority: it.priority, repeat: it.repeat, nag: it.nag, note: it.note, stage: it.stage, checklist: it.checklist })
    if (it.done) { await completeTask(t, user, now); t = await S.getTask(t.id) }
    created.push(t)
  }
  if (input.notify !== false && created.length) {
    const lines = [`📥 <b>Добавлено задач: ${created.length}</b>`, '']
    for (const t of created) {
      const when = t.status === 'done' ? 'выполнено ✅' : t.due_at ? fmtDue(t.due_at, tz, now) : 'без срока'
      lines.push(`${PRIO_EMOJI[t.priority]} <b>${esc(t.title)}</b> — ${when}${t.repeat !== 'none' ? ' 🔁 ' + REPEAT_NAME[t.repeat].toLowerCase() : ''}`)
    }
    lines.push('', '<i>Напомню в срок и буду повторять, пока не отметишь ✅</i>')
    const w = webAppRow()
    await send(user.chat_id, lines.join('\n'), w ? ik([w]) : undefined)
  }
  return { user: user.user_id, created: created.map((t) => ({ id: t.id, ...view({ ...t, due: t.due_at, nag: t.nag_minutes, done: t.status === 'done' }) })) }
}
