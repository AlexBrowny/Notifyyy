// Диалоги бота в чате: команды, кнопки меню, создание и редактирование задач, настройки.
import { api } from 'sdk'
import * as S from './store.js'
import { DEFAULT_TZ, WEBAPP_URL } from './config.js'
import * as K from './kb.js'
import {
  buildEvening, buildList, buildStats, buildToday, completeTask, createTask, moveUndoneToTomorrow,
  reopenTask, setDue, skipTask, snoozeTask, tzOf,
} from './logic.js'
import { HELP, PRAISE, PRIO_EMOJI, PRIO_NAG, TIMEZONES, cutText, esc, fmtDue, pick, progressBar, taskCard, tzLabel } from './texts.js'
import { parse } from './timeparse.js'
import { hm, offsetMin, parseHHMM, toLocal, toTs } from './time.js'
import { answer, del, edit, send } from './tg.js'
import { onBulkCb, onBulkText, parseList, startBulk } from './bulk.js'
import { ckProgress, encodeChecklist, getChecklist, splitLines } from './checklist.js'

const localNow = (user) => toLocal(S.nowTs(), tzOf(user))
const tzLabelOf = (tz) => tzLabel(tz, offsetMin(tz, S.nowTs()))

const COMMANDS = [
  ['today', '📅 План на сегодня'], ['add', '➕ Новая задача'], ['list', '📋 Все задачи'],
  ['stats', '📊 Статистика'], ['report', '🌙 Итоги дня'], ['settings', '⚙️ Настройки'], ['help', '❓ Помощь'],
]

// ======================= сообщения =======================
export async function onMessage(msg) {
  if (!msg.chat || msg.chat.type !== 'private' || !msg.from || typeof msg.text !== 'string') return
  const { user, created } = await S.ensureUser(msg.from.id, msg.chat.id, msg.from.first_name, DEFAULT_TZ)
  const chat = msg.chat.id
  const text = msg.text.trim()
  const cmd = text.startsWith('/') ? text.slice(1).split(/[\s@]/)[0].toLowerCase() : null
  const menu = K.MENU_ALL.has(text)

  if (cmd || menu) await S.setState(user.user_id, null)

  if (cmd === 'start') return start(user, chat, msg.from.first_name, created)
  if (cmd === 'help' || text === K.MENU.HELP) return send(chat, HELP, K.mainMenu())
  if (cmd === 'cancel') return send(chat, 'Отменено.', K.mainMenu())
  if (cmd === 'app') {
    const w = K.webAppRow()
    return send(chat, w ? '📱 Твой дашборд задач:' : 'Приложение ещё не подключено.', w ? K.ik([w]) : undefined)
  }
  if (cmd === 'today' || text === K.MENU.TODAY) { const r = await buildToday(user, S.nowTs()); return send(chat, r.text, r.kb) }
  if (cmd === 'list' || text === K.MENU.LIST) { const r = await buildList(user, 'active', 0, S.nowTs()); return send(chat, r.text, r.kb) }
  if (cmd === 'stats' || text === K.MENU.STATS) {
    const w = K.webAppRow('#analytics')
    return send(chat, await buildStats(user, S.nowTs()), w ? K.ik([w]) : undefined)
  }
  if (cmd === 'settings' || text === K.MENU.SETTINGS) return send(chat, settingsText(user), K.settingsKb())
  if (cmd === 'report') {
    const r = await buildEvening(user, S.nowTs())
    return send(chat, r.text || 'Сегодня ещё нечего подводить 🙂', r.kb || undefined)
  }
  if (cmd === 'add' || text === K.MENU.NEW) {
    const arg = cmd === 'add' ? text.split(/\s+/).slice(1).join(' ') : ''
    if (arg) return quickAdd(user, chat, arg)
    await S.setState(user.user_id, { s: 'new_title' })
    return send(chat, '✍️ <b>Что нужно сделать?</b>\n\nМожно сразу со временем, например:\n<i>Сдать отчёт завтра в 18:00</i>\n\n📋 Или пришли <b>список</b> — каждая задача с новой строки, я спрошу важность и срок для каждой.', K.cancelKb())
  }
  if (cmd) return send(chat, 'Не знаю такой команды. /help — список команд.')

  const st = S.getState(user)
  if (!st || ['new_title', 'new_deadline', 'bulk'].includes(st.s)) {
    const items = parseList(text, localNow(user))
    if (items) return startBulk(user, chat, items)
  }
  if (st) return onStateInput(user, chat, text, st)
  return quickAdd(user, chat, text)
}

async function start(user, chat, firstName, created) {
  const lines = [
    `👋 Привет, <b>${esc(firstName)}</b>!`, '',
    'Я — твой личный <b>контролёр дел</b>. Я не просто напомню о задаче — я буду <b>напоминать снова и снова</b>, ' +
    'пока ты не отметишь её выполненной ✅', '',
    '<b>Добавить задачу просто</b> — напиши одним сообщением:',
    '• <i>Оплатить интернет завтра в 10:00</i>', '• <i>Позвонить врачу через 2 часа</i>', '• <i>Спортзал по будням в 7 утра</i>', '',
    '☀️ Утром пришлю план на день, 🌙 вечером — итоги.',
    `🌍 Часовой пояс: <b>${tzLabelOf(user.tz)}</b> — сменить можно в ⚙️ Настройках.`,
  ]
  await send(chat, lines.join('\n'), K.mainMenu())
  try {
    if (created) await api.setMyCommands({ commands: COMMANDS.map(([command, description]) => ({ command, description })) })
    if (WEBAPP_URL) {
      await api.setChatMenuButton({ chat_id: chat, menu_button: { type: 'web_app', text: 'Задачи', web_app: { url: WEBAPP_URL } } })
      await send(chat, '📱 Дашборд, канбан, календарь и аналитика — в приложении (кнопка «Задачи» слева от поля ввода):', K.ik([K.webAppRow()]))
    }
  } catch (e) { console.warn('setup failed', e) }
}

async function quickAdd(user, chat, text) {
  const p = parse(text, localNow(user))
  if (!p.title) return send(chat, '🤔 Не понял задачу. Напиши, например: <i>Позвонить маме завтра в 10:00</i>')
  if (!p.dt) {
    await S.setState(user.user_id, { s: 'new_deadline', title: p.title, repeat: p.repeat })
    return askDeadline(user, chat, p.title)
  }
  const t = await createTask(user, { title: p.title, dueAt: toTs(p.dt, tzOf(user)), priority: 2, repeat: p.repeat })
  const card = taskCard(t, tzOf(user), S.nowTs(), '✅ <b>Задача добавлена!</b>') +
    '\n\n<i>Выбери важность — от неё зависит, как часто я буду напоминать:</i>'
  return send(chat, card, K.createdKb(t))
}

function askDeadline(user, chat, title, messageId) {
  const text = `📝 <b>${esc(title)}</b>\n\n⏰ <b>Когда напомнить?</b>\nВыбери вариант или напиши: <i>25.12 15:00</i>, <i>в пятницу в 10</i>, <i>через 40 минут</i>`
  return messageId ? edit(chat, messageId, text, K.dueKbNew(localNow(user))) : send(chat, text, K.dueKbNew(localNow(user)))
}

const PRIORITY_Q = '🎯 <b>Насколько это важно?</b>\n\n🔴 Важно — напоминаю каждые 15 мин\n🟡 Обычно — каждые 30 мин\n🟢 Не срочно — каждые 2 часа'

async function onStateInput(user, chat, text, st) {
  const tz = tzOf(user)
  if (st.s === 'new_title') {
    const p = parse(text, localNow(user))
    if (!p.title) return send(chat, 'Напиши, пожалуйста, саму задачу 🙂')
    if (p.dt) {
      await S.setState(user.user_id, { s: 'new_priority', title: p.title, repeat: p.repeat, due: toTs(p.dt, tz) })
      return send(chat, PRIORITY_Q, K.prioKbNew())
    }
    await S.setState(user.user_id, { s: 'new_deadline', title: p.title, repeat: p.repeat })
    return askDeadline(user, chat, p.title)
  }
  if (st.s === 'new_deadline') {
    const p = parse(text, localNow(user))
    if (!p.dt) return send(chat, '🤔 Не понял время. Попробуй так: <i>завтра в 10:00</i>, <i>25.12</i>, <i>через 2 часа</i> — или выбери кнопку выше.')
    await S.setState(user.user_id, { ...st, s: 'new_priority', due: toTs(p.dt, tz), repeat: p.repeat || st.repeat })
    return send(chat, PRIORITY_Q, K.prioKbNew())
  }
  if (st.s === 'edit_title') {
    await S.setState(user.user_id, null)
    const t = await S.getTask(st.tid, user.user_id)
    if (!t) return
    await S.updateTask(t.id, { title: text.slice(0, 200) })
    const t2 = await S.getTask(t.id)
    return send(chat, taskCard(t2, tz, S.nowTs(), '✏️ Текст обновлён'), K.taskKb(t2))
  }
  if (st.s === 'edit_deadline') {
    const p = parse(text, localNow(user))
    if (!p.dt) return send(chat, '🤔 Не понял время. Например: <i>завтра в 15:00</i>, <i>28.12</i>, <i>через 3 часа</i>')
    await S.setState(user.user_id, null)
    const t = await S.getTask(st.tid, user.user_id)
    if (!t) return
    await setDue(t, toTs(p.dt, tz))
    if (p.repeat) await S.updateTask(t.id, { repeat: p.repeat })
    const t2 = await S.getTask(t.id)
    return send(chat, taskCard(t2, tz, S.nowTs(), '📅 Срок обновлён'), K.taskKb(t2))
  }
  if (st.s === 'setting') return settingValue(user, chat, text, st.key)
  if (st.s === 'bulk') return onBulkText(user, chat, text, st)
  if (st.s === 'add_log') {
    await S.setState(user.user_id, null)
    const t = await S.getTask(st.tid, user.user_id)
    if (!t || t.status === 'deleted') return
    await S.addLog(t.id, user.user_id, text)
    return showLog(chat, null, t, user, '✅ Запись добавлена')
  }
  if (st.s === 'add_sub') {
    await S.setState(user.user_id, null)
    const t = await S.getTask(st.tid, user.user_id)
    if (!t || t.status === 'deleted') return
    const add = splitLines(text)
    if (!add.length) return send(chat, 'Пусто — пришли пункты текстом, каждый с новой строки.')
    await S.updateTask(t.id, { checklist: encodeChecklist([...getChecklist(t), ...add.map((x) => ({ t: x, d: 0 }))]) })
    const t2 = await S.getTask(t.id)
    return send(chat, ckText(t2, false, `➕ Добавлено пунктов: ${add.length}`), K.checklistKb(t2))
  }
  if (st.s === 'new_priority' || st.s === 'new_repeat') {
    return send(chat, 'Выбери вариант кнопкой выше 👆 или нажми /cancel')
  }
  await S.setState(user.user_id, null)
  return quickAdd(user, chat, text)
}

// ======================= кнопки =======================
export async function onCallback(cq) {
  const msg = cq.message
  if (!msg || !cq.data) return answer(cq.id)
  const { user } = await S.ensureUser(cq.from.id, msg.chat.id, cq.from.first_name, DEFAULT_TZ)
  const [kind, a, b = '', c = ''] = cq.data.split(':')
  const chat = msg.chat.id, mid = msg.message_id
  if (kind === 'n') return onNewCb(cq, user, chat, mid, a, b)
  if (kind === 'l') {
    await S.setState(user.user_id, null)
    const r = await buildList(user, a, Number(b) || 0, S.nowTs())
    await edit(chat, mid, r.text, r.kb)
    return answer(cq.id)
  }
  if (kind === 's') return onSettingsCb(cq, user, chat, mid, a, b)
  if (kind === 'b') return onBulkCb(cq, user, chat, mid, a, b)
  if (kind === 't') return onTaskCb(cq, user, chat, mid, a, Number(b), c)
  return answer(cq.id)
}

async function onNewCb(cq, user, chat, mid, step, v) {
  const st = S.getState(user)
  if (step === 'cancel') {
    await S.setState(user.user_id, null)
    await edit(chat, mid, '✖️ Отменено.')
    return answer(cq.id)
  }
  if (step === 'due' && st?.s === 'new_deadline') {
    const dt = K.resolveDue(v, localNow(user))
    await S.setState(user.user_id, { ...st, s: 'new_priority', due: dt ? toTs(dt, tzOf(user)) : null })
    await edit(chat, mid, PRIORITY_Q, K.prioKbNew())
    return answer(cq.id)
  }
  if (step === 'pr' && st?.s === 'new_priority') {
    const next = { ...st, priority: Number(v) }
    if (next.due && !next.repeat) {
      await S.setState(user.user_id, { ...next, s: 'new_repeat' })
      await edit(chat, mid, '🔁 <b>Повторять задачу?</b>', K.repeatKbNew())
    } else await finishNew(user, chat, mid, next)
    return answer(cq.id)
  }
  if (step === 'rp' && st?.s === 'new_repeat') {
    await finishNew(user, chat, mid, { ...st, repeat: v })
    return answer(cq.id)
  }
  return answer(cq.id, 'Эта форма уже неактуальна. Нажми «➕ Новая задача».', true)
}

async function finishNew(user, chat, mid, st) {
  await S.setState(user.user_id, null)
  const t = await createTask(user, { title: st.title, dueAt: st.due ?? null, priority: st.priority || 2, repeat: st.repeat })
  let text = taskCard(t, tzOf(user), S.nowTs(), '✅ <b>Задача создана!</b>')
  if (t.due_at) text += '\n\n<i>Напомню в срок и буду повторять, пока не отметишь выполнение.</i>'
  await edit(chat, mid, text, K.taskKb(t))
}

const card = async (chat, mid, t, user, header) => {
  const tl = await S.withLog(t)
  return edit(chat, mid, taskCard(tl, tzOf(user), S.nowTs(), header), K.taskKb(tl))
}

async function onTaskCb(cq, user, chat, mid, a, id, v) {
  const now = S.nowTs(), tz = tzOf(user)
  if (a === 'mvall') {
    const n = await moveUndoneToTomorrow(user, now)
    await edit(chat, mid, `🌙 <b>Итоги дня</b>\n\n➡️ Перенесено на завтра: <b>${n}</b>. Завтра напомню!`)
    return answer(cq.id, 'Перенесено ➡️')
  }
  const t = await S.getTask(id, user.user_id)
  if (!t || t.status === 'deleted') {
    try { await api.editMessageReplyMarkup({ chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [] } }) } catch { /* noop */ }
    return answer(cq.id, 'Задача не найдена или удалена', true)
  }
  const fresh = () => S.getTask(id)
  const isReminder = mid === t.last_msg_id

  switch (a) {
    case 'open':
      await S.setState(user.user_id, null); await card(chat, mid, t, user); break
    case 'ropen':
      await S.updateTask(id, { last_msg_id: null }); await card(chat, mid, await fresh(), user); break
    case 'done': case 'rdone': case 'edone': {
      if (t.status !== 'active') return answer(cq.id, 'Уже выполнено ✅')
      if (t.last_msg_id && t.last_msg_id !== mid) await del(chat, t.last_msg_id)
      const nxt = await completeTask(t, user, now)
      const praise = pick(PRAISE)
      const extra = nxt ? `\n🔁 Следующий раз: <b>${fmtDue(nxt, tz, now)}</b>` : ''
      if (a === 'edone') {
        const r = await buildEvening(user, now)
        await edit(chat, mid, r.text || '🌙 Все задачи закрыты! 🏆', r.kb)
      } else if (a === 'rdone') {
        await edit(chat, mid, `✅ <s>${esc(t.title)}</s>\n\n<b>${praise}</b>${extra}`)
      } else await card(chat, mid, await fresh(), user, `<b>${praise}</b>${extra}`)
      return answer(cq.id, `✅ ${praise}`)
    }
    case 'reopen':
      await reopenTask(t); await card(chat, mid, await fresh(), user, '↩️ Задача снова в работе'); break
    case 'rskip': {
      const nxt = await skipTask(t, user, now)
      await edit(chat, mid, `⏭ <b>${esc(t.title)}</b> — пропущено.\n🔁 Следующий раз: <b>${fmtDue(nxt, tz, now)}</b>`)
      break
    }
    case 'snzm':
      await edit(chat, mid, `😴 <b>Отложить «${esc(t.title)}»</b>\n\nНа сколько?`, K.snoozeKb(id)); break
    case 'sz': case 'rsz': {
      const at = await snoozeTask(t, user, v, now)
      const when = fmtDue(at, tz, now)
      if (a === 'rsz' || isReminder) {
        await S.updateTask(id, { last_msg_id: null })
        await edit(chat, mid, `😴 <b>${esc(t.title)}</b>\nНапомню ${when}`)
      } else await card(chat, mid, await fresh(), user, `😴 Напомню ${when}`)
      return answer(cq.id, `Напомню ${when}`)
    }
    case 'stage':
      await S.updateTask(id, { stage: v === 'doing' ? 'doing' : 'todo' })
      await card(chat, mid, await fresh(), user, v === 'doing' ? '▶️ Взято в работу' : undefined); break
    case 'title':
      await S.setState(user.user_id, { s: 'edit_title', tid: id })
      await send(chat, `✏️ Пришли новый текст задачи\n\nСейчас: <code>${esc(t.title)}</code>`, K.cancelKb()); break
    case 'duem':
      await S.setState(user.user_id, { s: 'edit_deadline', tid: id })
      await edit(chat, mid, `📅 <b>Новый срок для «${esc(t.title)}»</b>\n\nВыбери вариант или напиши: <i>завтра в 15:00</i>, <i>28.12</i>, <i>через 3 часа</i>`,
        K.dueKbEdit(id, localNow(user)))
      break
    case 'due': {
      await S.setState(user.user_id, null)
      const dt = K.resolveDue(v, localNow(user))
      await setDue(t, dt ? toTs(dt, tz) : null)
      await card(chat, mid, await fresh(), user, '📅 Срок обновлён'); break
    }
    case 'prm':
      await edit(chat, mid, '🎯 <b>Приоритет</b>', K.prioKb(id)); break
    case 'pr': case 'cpr': {
      const p = Number(v)
      await S.updateTask(id, { priority: p, nag_minutes: PRIO_NAG[p] })
      const t2 = await fresh()
      if (a === 'cpr') await edit(chat, mid, taskCard(t2, tz, now, '✅ <b>Задача добавлена!</b>'), K.createdKb(t2))
      else await card(chat, mid, t2, user)
      break
    }
    case 'rpm':
      if (!t.due_at) return answer(cq.id, 'Сначала укажи срок 📅', true)
      await edit(chat, mid, '🔁 <b>Как часто повторять?</b>', K.repeatKb(id)); break
    case 'rp':
      await S.updateTask(id, { repeat: v }); await card(chat, mid, await fresh(), user); break
    case 'ngm':
      await edit(chat, mid, '🔔 <b>Как часто напоминать, пока задача не выполнена?</b>', K.nagKb(id)); break
    case 'ng':
      await S.updateTask(id, { nag_minutes: Number(v) }); await card(chat, mid, await fresh(), user); break
    case 'ckm':
      await S.setState(user.user_id, null); await edit(chat, mid, ckText(t), K.checklistKb(t)); break
    case 'ckdm':
      await edit(chat, mid, ckText(t, true), K.checklistKb(t, true)); break
    case 'ck': case 'ckd': {
      const ck = getChecklist(t), i = Number(v)
      if (!ck[i]) return answer(cq.id, 'Пункт уже изменён — обнови список', true)
      let note
      if (a === 'ck') { ck[i].d = ck[i].d ? 0 : 1; note = ck[i].d ? '✅ Отмечено' : '↩️ Отметка снята' } else { ck.splice(i, 1); note = '🗑 Удалено' }
      await S.updateTask(id, { checklist: encodeChecklist(ck) })
      const t2 = await fresh(), p = ckProgress(getChecklist(t2))
      await edit(chat, mid, ckText(t2, a === 'ckd'), K.checklistKb(t2, a === 'ckd'))
      return answer(cq.id, a === 'ck' && p.total && p.done === p.total ? '🎉 Все подзадачи готовы!' : note)
    }
    case 'logm':
      await S.setState(user.user_id, null); await showLog(chat, mid, t, user); break
    case 'logd': {
      const [lastRow] = await S.taskLogs(id, 1)
      if (lastRow) await S.deleteLog(lastRow.id, user.user_id)
      await showLog(chat, mid, t, user)
      return answer(cq.id, lastRow ? '🗑 Запись удалена' : 'Записей нет')
    }
    case 'loga':
      await S.setState(user.user_id, { s: 'add_log', tid: id })
      await send(chat, `📝 <b>Ход работы: «${esc(t.title)}»</b>\n\nНапиши, что сделано или что выяснилось. Можно вставить ссылку, например:\n<i>Позвонил в IT Park, ждут документы до пятницы</i>`, K.cancelKb()); break
    case 'cka':
      await S.setState(user.user_id, { s: 'add_sub', tid: id })
      await send(chat, `➕ <b>Подзадачи для «${esc(t.title)}»</b>\n\nПришли пункты — каждый с новой строки, например:\n<i>Найти специалиста\nСравнить серверы\nПосчитать бюджет</i>`, K.cancelKb()); break
    case 'del':
      await edit(chat, mid, `🗑 Удалить задачу «${esc(t.title)}»?`, K.deleteKb(id)); break
    case 'delok':
      if (t.last_msg_id && t.last_msg_id !== mid) await del(chat, t.last_msg_id)
      await S.deleteTask(id)
      await edit(chat, mid, `🗑 <s>${esc(t.title)}</s> — удалено.`); break
  }
  return answer(cq.id)
}

/** Экран «Ход работы»: последние записи, новые сверху. */
async function showLog(chat, mid, t, user, header) {
  const tz = tzOf(user), now = S.nowTs()
  const items = await S.taskLogs(t.id, 15)
  const lines = []
  if (header) lines.push(header, '')
  lines.push(`📝 <b>Ход работы</b> · ${PRIO_EMOJI[t.priority]} <b>${esc(t.title)}</b>`, '')
  if (!items.length) lines.push('Записей пока нет. Добавляй, что сделано и что выяснилось — так легко вспомнить, на чём остановился.')
  for (const r of items) lines.push(`<b>${fmtDue(r.created_at, tz, now)}</b>`, esc(cutText(r.text, 500)), '')
  const text = lines.join('\n').trimEnd()
  return mid ? edit(chat, mid, text, K.logKb(t.id, items.length > 0)) : send(chat, text, K.logKb(t.id, items.length > 0))
}

/** Экран подзадач задачи. */
function ckText(t, delMode = false, header) {
  const ck = getChecklist(t), p = ckProgress(ck)
  const lines = []
  if (header) lines.push(header, '')
  lines.push(`☑️ <b>Подзадачи</b> · ${PRIO_EMOJI[t.priority]} <b>${esc(t.title)}</b>`, '')
  if (!ck.length) lines.push('Пока пусто. Нажми «➕ Добавить» и пришли пункты — каждый с новой строки.')
  else {
    lines.push(`Готово: <b>${p.done} из ${p.total}</b>`, progressBar(p.done, p.total), '')
    lines.push(delMode ? '<i>Нажми на пункт, чтобы удалить его.</i>' : '<i>Нажми на пункт, чтобы отметить.</i>')
  }
  return lines.join('\n')
}

// ======================= настройки =======================
export function settingsText(user) {
  const quiet = user.quiet_start && user.quiet_end ? `${user.quiet_start}–${user.quiet_end}` : 'выкл'
  return [
    '⚙️ <b>Настройки</b>', '',
    `🌍 Часовой пояс: <b>${tzLabelOf(user.tz)}</b>`, `      сейчас у тебя ${hm(localNow(user))}`,
    `☀️ Утренний план: <b>${user.morning || 'выкл'}</b>`,
    `🌙 Вечерний отчёт: <b>${user.evening || 'выкл'}</b>`,
    `🔕 Тихие часы: <b>${quiet}</b>`,
    '<i>В тихие часы повторные напоминания не приходят.</i>',
  ].join('\n')
}

const SETTING_PROMPTS = {
  morning: '☀️ Во сколько присылать <b>план на день</b>?\nНапиши время, например <code>08:30</code>',
  evening: '🌙 Во сколько присылать <b>итоги дня</b>?\nНапиши время, например <code>21:00</code>',
  quiet: '🔕 Напиши <b>тихие часы</b> через дефис, например <code>23:00-08:00</code>',
}

async function onSettingsCb(cq, user, chat, mid, a, v) {
  if (a === 'back') {
    await S.setState(user.user_id, null)
    await edit(chat, mid, settingsText(user), K.settingsKb())
  } else if (a === 'tzm') {
    await edit(chat, mid, '🌍 <b>Выбери свой город / часовой пояс</b>', K.tzKb())
  } else if (a === 'tz') {
    const tz = TIMEZONES[Number(v)]?.[0]
    if (tz) await S.updateUser(user.user_id, { tz })
    const u = await S.getUser(user.user_id)
    await edit(chat, mid, settingsText(u), K.settingsKb())
    return answer(cq.id, `Часовой пояс: ${tzLabelOf(u.tz)}`)
  } else if (a === 'ask' && SETTING_PROMPTS[v]) {
    await S.setState(user.user_id, { s: 'setting', key: v })
    await edit(chat, mid, SETTING_PROMPTS[v], K.settingInputKb())
  } else if (a === 'off') {
    const st = S.getState(user)
    await S.setState(user.user_id, null)
    if (st?.key === 'quiet') await S.updateUser(user.user_id, { quiet_start: null, quiet_end: null })
    else if (st?.key === 'morning' || st?.key === 'evening') await S.updateUser(user.user_id, { [st.key]: null })
    await edit(chat, mid, settingsText(await S.getUser(user.user_id)), K.settingsKb())
  }
  return answer(cq.id)
}

async function settingValue(user, chat, text, key) {
  const t = text.trim().toLowerCase()
  let fields
  if (['выкл', 'off', 'нет'].includes(t)) fields = key === 'quiet' ? { quiet_start: null, quiet_end: null } : { [key]: null }
  else if (key === 'quiet') {
    const parts = t.replace(/[—–]/g, '-').split('-').filter((x) => x.trim())
    const a = parts.length === 2 ? parseHHMM(parts[0]) : null
    const b = parts.length === 2 ? parseHHMM(parts[1]) : null
    if (!a || !b) return send(chat, 'Формат: <code>23:00-08:00</code> или «выкл»')
    fields = { quiet_start: a, quiet_end: b }
  } else {
    const v = parseHHMM(t)
    if (!v) return send(chat, 'Формат времени: <code>08:30</code> или «выкл»')
    fields = { [key]: v, [`last_${key}`]: null }
  }
  await S.setState(user.user_id, null)
  await S.updateUser(user.user_id, fields)
  const u = await S.getUser(user.user_id)
  return send(chat, '✅ Сохранено\n\n' + settingsText(u), K.settingsKb())
}
