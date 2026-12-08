// Админ-модуль: показывает активные задачи и выполненное за 7 дней (только чтение).
import { EndpointError } from 'sdk'
import * as S from '../lib/store.js'
import { tzOf } from '../lib/logic.js'
import { localStr, toLocal } from '../lib/time.js'
import { getChecklist } from '../lib/checklist.js'

export default async function (input, ctx) {
  if (ctx?.initData?.user?.id !== 0) throw new EndpointError('Forbidden', { code: 'FORBIDDEN' })
  const user = input.user_id ? await S.getUser(Number(input.user_id)) : (await S.activeUsers())[0]
  if (!user) throw new EndpointError('Пользователь не найден', { code: 'NO_USER' })
  const tz = tzOf(user), now = S.nowTs(), ls = (ts) => (ts ? localStr(toLocal(ts, tz)) : null)
  return {
    now: ls(now), tz,
    ticks: (await S.recentTicks()).slice(0, 10).map(ls),
    active: (await S.activeTasks(user.user_id)).map((t) => ({ id: t.id, title: t.title, due: ls(t.due_at), priority: t.priority, repeat: t.repeat, reminders: t.remind_count, stage: t.stage, checklist: getChecklist(t) })),
    done7d: (await S.completions(user.user_id, now - 7 * 86400)).map((c) => ({ title: c.title, done: ls(c.done_at), on_time: !!c.on_time })),
  }
}
