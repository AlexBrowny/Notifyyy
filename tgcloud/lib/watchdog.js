// Сторож будильника. Такты приходят от Cloudflare раз в минуту; если их нет дольше
// STALE_SEC, владелец бота получает предупреждение (не чаще раза в WARN_EVERY_SEC),
// а когда такты возобновляются — сообщение «снова работает».
// Проверку запускают: действия пользователя (handlers), Mini App и запасной GitHub-workflow.
import * as S from './store.js'
import { fmtSpan } from './texts.js'
import { send } from './tg.js'

export const STALE_SEC = 15 * 60
export const WARN_EVERY_SEC = 6 * 3600

export async function schedulerStatus(now = S.nowTs()) {
  const last = (await S.recentTicks())[0] ?? null
  return { last, ok: last != null && now - last <= STALE_SEC }
}

const warningText = (st, now) => [
  '⚠️ <b>Будильник не работает</b>', '',
  st.last ? `Последний запуск был <b>${fmtSpan(now - st.last)} назад</b>.` : 'Будильник ещё ни разу не запускался.',
  'Напоминания и сводки по расписанию сейчас не приходят — только когда ты пишешь боту.', '',
  '<b>Что проверить в Cloudflare</b> (воркер <code>notifyyy-cron</code>):',
  '1. Settings → Trigger events — есть Cron <code>* * * * *</code>',
  '2. Settings → Variables and Secrets — Secret <code>TGCLOUD_TOKEN</code> (если меняли токен в BotFather — вставьте новый)',
  '3. Logs — нет ли красных ошибок', '',
  '<i>Как только будильник заработает, я напишу ✅</i>',
].join('\n')

/** Проверяет такты и при необходимости предупреждает владельца. Возвращает статус. */
export async function watchdog(now = S.nowTs()) {
  const st = await schedulerStatus(now)
  if (st.ok) return st
  const warned = Number(await S.getMeta('sched_warned')) || 0
  if (now - warned < WARN_EVERY_SEC) return st
  const owner = await S.ownerUser()
  if (!owner) return st
  await S.setMeta('sched_warned', now)
  try { await send(owner.chat_id, warningText(st, now)) } catch (e) { console.warn('watchdog warn failed', e) }
  return { ...st, warned: true }
}

/** Вызывается из настоящего такта: если было предупреждение — сообщает, что всё снова работает. */
export async function schedulerRecovered() {
  if (!(await S.getMeta('sched_warned'))) return
  await S.setMeta('sched_warned', null)
  const owner = await S.ownerUser()
  if (owner) {
    try { await send(owner.chat_id, '✅ <b>Будильник снова работает</b> — напоминания и сводки идут по расписанию.') } catch (e) { console.warn(e) }
  }
}
