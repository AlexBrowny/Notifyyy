// «Такт» планировщика: рассылает наступившие напоминания (с повторами) и
// утренний/вечерний дайджест. Запускается внешним будильником (GitHub Actions)
// и попутно при каждом действии пользователя.
import { BotApiError } from 'sdk'
import * as S from './store.js'
import { reminderKb } from './kb.js'
import { buildEvening, buildToday, tzOf } from './logic.js'
import { reminderText } from './texts.js'
import { addDays, mk, toLocal, toTs, ymd } from './time.js'
import { del, send } from './tg.js'
import { schedulerRecovered, schedulerStatus, watchdog } from './watchdog.js'

const DIGEST_WINDOW = 2 * 3600

const hmToMin = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m }

/** Если сейчас тихие часы — момент их окончания, иначе null. */
export function quietUntil(user, now) {
  const qs = user.quiet_start, qe = user.quiet_end
  if (!qs || !qe || qs === qe) return null
  const loc = toLocal(now, tzOf(user))
  const cur = loc.getUTCHours() * 60 + loc.getUTCMinutes()
  const s = hmToMin(qs), e = hmToMin(qe)
  const inside = s < e ? cur >= s && cur < e : cur >= s || cur < e
  if (!inside) return null
  let end = mk(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), Math.floor(e / 60), e % 60)
  if (end <= loc) end = addDays(end, 1)
  return toTs(end, tzOf(user))
}

const isBlocked = (e) => e instanceof BotApiError ? e.code === 403 : /403|blocked|deactivated/i.test(String(e?.description || e?.message))

export async function sendReminders(now, limit = 100) {
  const users = new Map()
  let sent = 0
  for (const t of await S.dueReminders(now, limit)) {
    if (!users.has(t.user_id)) users.set(t.user_id, await S.getUser(t.user_id))
    const user = users.get(t.user_id)
    if (!user || !user.active) { await S.updateTask(t.id, { next_remind_at: null }); continue }
    if (t.remind_count > 0) {
      const q = quietUntil(user, now)
      if (q) { await S.updateTask(t.id, { next_remind_at: q }); continue }
    }
    // помечаем заранее, чтобы параллельный такт не отправил дубль
    const nag = t.nag_minutes
    await S.updateTask(t.id, { next_remind_at: nag ? now + nag * 60 : null, remind_count: t.remind_count + 1 })
    await del(user.chat_id, t.last_msg_id)
    try {
      const msg = await send(user.chat_id, reminderText(await S.withLog(t), tzOf(user), now), reminderKb(t))
      await S.updateTask(t.id, { last_msg_id: msg.message_id })
      sent++
    } catch (e) {
      if (isBlocked(e)) {
        await S.updateUser(user.user_id, { active: 0 }); user.active = 0
        await S.updateTask(t.id, { next_remind_at: null })
      } else {
        console.error('reminder failed', t.id, e)
        await S.updateTask(t.id, { next_remind_at: now + 60, remind_count: t.remind_count })
      }
    }
  }
  return sent
}

export async function sendDigests(now) {
  let sent = 0
  for (const user of await S.activeUsers()) {
    const loc = toLocal(now, tzOf(user))
    const today = ymd(loc)
    for (const kind of ['morning', 'evening']) {
      const at = user[kind]
      if (!at || user[`last_${kind}`] === today) continue
      const [h, m] = at.split(':').map(Number)
      const target = toTs(mk(loc.getUTCFullYear(), loc.getUTCMonth(), loc.getUTCDate(), h, m), tzOf(user))
      if (!(now >= target && now < target + DIGEST_WINDOW)) continue
      await S.updateUser(user.user_id, { [`last_${kind}`]: today })
      const { text, kb } = kind === 'morning' ? await buildToday(user, now, true) : await buildEvening(user, now)
      if (!text) continue
      try { await send(user.chat_id, text, kb); sent++ } catch (e) {
        if (isBlocked(e)) { await S.updateUser(user.user_id, { active: 0 }); break }
        console.error('digest failed', user.user_id, e)
      }
    }
  }
  return sent
}

export async function tick(now = S.nowTs()) {
  const reminders = await sendReminders(now)
  const digests = await sendDigests(now)
  try { await S.recordTick(now); await schedulerRecovered() } catch (e) { console.warn('heartbeat failed', e) }
  return { reminders, digests, at: now }
}

/**
 * Запасная проверка (GitHub, раз в несколько часов): если основной будильник молчит —
 * предупредить владельца и выполнить такт за него, не записывая его как «живой».
 */
export async function backupTick(now = S.nowTs()) {
  const st = await schedulerStatus(now)
  if (st.ok) return { ok: true, last: st.last }
  const w = await watchdog(now)
  const reminders = await sendReminders(now)
  const digests = await sendDigests(now)
  return { ok: false, last: st.last, warned: !!w.warned, reminders, digests }
}

/** Быстрый такт при действиях пользователя: ошибки не мешают ответу. */
export async function opportunisticTick() {
  try { await sendReminders(S.nowTs(), 20) } catch (e) { console.warn('tick skipped', e) }
  try { await watchdog() } catch (e) { console.warn('watchdog skipped', e) }
}
