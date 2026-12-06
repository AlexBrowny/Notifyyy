// Сквозные тесты: обработчики бота, такт планировщика и эндпоинты Mini App
// на имитации SDK (SQLite в памяти + записывающий фейковый Bot API).
// Запуск: npm test  (node --import ./tests/mock/register.js --test tests/*.test.js)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sqlite, calls, failures } from './mock/sdk.js'
import * as schema from '../tgcloud/schema.js'
import onMessageHandler from '../tgcloud/handlers/message.js'
import onCallbackHandler from '../tgcloud/handlers/callback_query.js'
import stateEpRaw from '../tgcloud/endpoints/state.js'
import createEpRaw from '../tgcloud/endpoints/createTask.js'
import taskOpEpRaw from '../tgcloud/endpoints/taskOp.js'
import settingsEpRaw from '../tgcloud/endpoints/saveSettings.js'
import tickEpRaw from '../tgcloud/endpoints/tick.js'

const stateEp = ep(stateEpRaw), createEp = ep(createEpRaw), taskOpEp = ep(taskOpEpRaw)
const settingsEp = ep(settingsEpRaw), tickEp = ep(tickEpRaw)
for (const t of Object.values(schema)) for (const q of t.ddl) sqlite.exec(q)

// Часы: Ташкент (UTC+5). 2026-12-03 10:00 по Ташкенту = 05:00 UTC.
let NOW = Date.UTC(2026, 11, 3, 5, 0) / 1000
Date.now = () => NOW * 1000
// Тесты перематывают время; чтобы сторож будильника не вмешивался, «будильник» считается живым
// (отметка такта = текущее время). Сторож проверяется отдельно в tests/features.test.js.
const heartbeat = () => sqlite.prepare("INSERT INTO meta (key, value) VALUES ('ticks', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify([NOW]))
const setNow = (t) => { NOW = t; heartbeat() }
heartbeat()
const at = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h - 5, mi) / 1000 // местное → UTC ts

const UID = 777
const from = { id: UID, first_name: 'Али' }
const chat = { id: UID, type: 'private' }
let mid = 1
const msg = (text) => onMessageHandler({ message_id: mid++, from, chat, text, date: NOW }, {})
const cb = (data, messageId = 500) => onCallbackHandler({ id: 'cq' + mid++, from, data, message: { message_id: messageId, chat } }, {})
const ctx = { initData: { user: { id: UID, first_name: 'Али' } } }
const last = (method) => [...calls].reverse().find((c) => c.method === method)
const task = (id) => sqlite.prepare('SELECT * FROM tasks WHERE id = ?').get(id)
const tasks = () => sqlite.prepare('SELECT * FROM tasks ORDER BY id').all()
// Платформа не сериализует объекты с числовыми ключами («v8::Object key is not a string»).
function assertSerializable(v, path = 'result') {
  if (v && typeof v === 'object') {
    if (!Array.isArray(v)) for (const k of Object.keys(v)) assert.ok(!/^\d+$/.test(k), `числовой ключ ${path}.${k}`)
    for (const [k, x] of Object.entries(v)) assertSerializable(x, `${path}.${k}`)
  }
  return v
}
function ep(fn) { return async (input, c) => assertSerializable(await fn(input, c)) }
const buttons = (m) => (m.reply_markup?.inline_keyboard || []).flat()

test('/start: приветствие, меню и команды', async () => {
  await msg('/start')
  const s = calls.find((c) => c.method === 'sendMessage' && /Привет/.test(c.text))
  assert.match(s.text, /Привет, <b>Али<\/b>/)
  assert.match(s.text, /UTC\+5/)
  assert.ok(s.reply_markup.keyboard, 'главное меню')
  assert.ok(last('setMyCommands'))
})

test('быстрое добавление с временем → карточка и выбор важности', async () => {
  await msg('Оплатить интернет завтра в 10:00')
  const t = tasks().at(-1)
  assert.equal(t.title, 'Оплатить интернет')
  assert.equal(t.due_at, at(2026, 12, 4, 10))
  assert.equal(t.next_remind_at, t.due_at)
  const s = last('sendMessage')
  assert.match(s.text, /Задача добавлена/)
  const cpr = buttons(s).find((b) => b.callback_data === `t:cpr:${t.id}:1`)
  assert.ok(cpr)
  await cb(cpr.callback_data, 900)
  assert.equal(task(t.id).priority, 1)
  assert.equal(task(t.id).nag_minutes, 15)
  assert.equal(last('editMessageText').message_id, 900)
})

test('такт: напоминание в срок, повтор через 15 мин, удаление старого', async () => {
  const id = tasks().at(-1).id
  setNow(at(2026, 12, 4, 10, 0))
  calls.length = 0
  const r1 = await tickEp({}, { initData: { user: { id: 0 } } })
  assert.equal(r1.reminders, 1)
  const rem = calls.find((c) => c.method === 'sendMessage' && /Оплатить интернет/.test(c.text) && buttons(c).some((b) => b.callback_data.startsWith('t:rdone')))
  assert.ok(rem, 'напоминание с кнопкой «Сделано»')
  let t = task(id)
  assert.equal(t.remind_count, 1)
  assert.equal(t.next_remind_at, NOW + 15 * 60)
  const firstMsg = t.last_msg_id

  setNow(NOW + 5 * 60)
  assert.equal((await tickEp({}, { initData: { user: { id: 0 } } })).reminders, 0, 'рано')
  setNow(NOW + 10 * 60)
  calls.length = 0
  assert.equal((await tickEp({}, { initData: { user: { id: 0 } } })).reminders, 1)
  assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.message_id === firstMsg))
  t = task(id)
  assert.equal(t.remind_count, 2)
  assert.notEqual(t.last_msg_id, firstMsg)

  await cb(`t:rdone:${id}:`, t.last_msg_id)
  t = task(id)
  assert.equal(t.status, 'done')
  assert.equal(t.next_remind_at, null)
  const c = sqlite.prepare('SELECT * FROM completions WHERE task_id = ?').get(id)
  assert.equal(c.on_time, 1)
})

test('такт запрещён для обычных пользователей', async () => {
  await assert.rejects(() => tickEp({}, ctx), /Forbidden/)
  await assert.rejects(() => tickEp({}, {}), /Forbidden/)
})

test('пошаговое создание: текст → срок → важность → повтор', async () => {
  setNow(at(2026, 12, 4, 11, 0))
  await msg('➕ Новая задача')
  assert.match(last('sendMessage').text, /Что нужно сделать/)
  await msg('Спортзал')
  const ask = last('sendMessage')
  assert.match(ask.text, /Когда напомнить/)
  assert.ok(buttons(ask).some((b) => b.callback_data === 'n:due:t18'))
  await cb('n:due:t18', 901)
  assert.match(last('editMessageText').text, /Насколько это важно/)
  await cb('n:pr:3', 901)
  assert.match(last('editMessageText').text, /Повторять/)
  await cb('n:rp:daily', 901)
  const t = tasks().at(-1)
  assert.equal(t.title, 'Спортзал')
  assert.equal(t.due_at, at(2026, 12, 4, 18))
  assert.equal(t.repeat, 'daily')
  assert.equal(t.priority, 3)
  assert.equal(t.nag_minutes, 120)
  assert.match(last('editMessageText').text, /Задача создана/)
  // повторяющаяся: выполнение переносит срок на завтра
  await cb(`t:done:${t.id}:`, 902)
  assert.equal(task(t.id).status, 'active')
  assert.equal(task(t.id).due_at, at(2026, 12, 5, 18))
})

test('устаревшая кнопка формы — понятный ответ', async () => {
  await cb('n:pr:2', 903)
  assert.match(last('answerCallbackQuery').text, /неактуальна/)
})

test('тихие часы откладывают повторные напоминания до утра', async () => {
  setNow(at(2026, 12, 4, 22, 0))
  await msg('Выключить утюг сегодня в 22:30')
  const t = tasks().at(-1)
  setNow(at(2026, 12, 4, 22, 30))
  await tickEp({}, { initData: { user: { id: 0 } } }) // первое — приходит
  assert.equal(task(t.id).remind_count, 1)
  setNow(at(2026, 12, 4, 23, 5))
  await tickEp({}, { initData: { user: { id: 0 } } })
  assert.equal(task(t.id).remind_count, 1, 'в тихие часы не шлём')
  assert.equal(task(t.id).next_remind_at, at(2026, 12, 5, 8, 0))
  await cb(`t:delok:${t.id}:`, 904)
  assert.equal(task(t.id).status, 'deleted')
})

test('утренний и вечерний дайджесты — по одному разу в день', async () => {
  setNow(at(2026, 12, 6, 9, 1))
  calls.length = 0
  const r = await tickEp({}, { initData: { user: { id: 0 } } })
  assert.ok(r.digests >= 1)
  assert.ok(calls.some((c) => c.method === 'sendMessage' && /Доброе утро, Али/.test(c.text)))
  setNow(NOW + 120)
  calls.length = 0
  await tickEp({}, { initData: { user: { id: 0 } } })
  assert.ok(!calls.some((c) => /Доброе утро/.test(c.text || '')), 'повторно не шлём')
  setNow(at(2026, 12, 6, 21, 3))
  calls.length = 0
  await tickEp({}, { initData: { user: { id: 0 } } })
  assert.ok(calls.some((c) => c.method === 'sendMessage' && /Итоги дня/.test(c.text)))
})

test('меню: сегодня, список, статистика, настройки', async () => {
  await msg('📅 Сегодня')
  assert.match(last('sendMessage').text, /План на сегодня/)
  await msg('📋 Мои задачи')
  assert.match(last('sendMessage').text, /Активные задачи/)
  await msg('📊 Статистика')
  assert.match(last('sendMessage').text, /Серия/)
  await msg('⚙️ Настройки')
  assert.match(last('sendMessage').text, /Часовой пояс/)
  await cb('s:ask:quiet', 905)
  await msg('22:00-07:30')
  assert.match(last('sendMessage').text, /Сохранено/)
  const u = sqlite.prepare('SELECT * FROM users WHERE user_id = ?').get(UID)
  assert.equal(u.quiet_start, '22:00')
  assert.equal(u.quiet_end, '07:30')
  await cb('s:tz:0', 906)
  assert.match(last('answerCallbackQuery').text, /Часовой пояс/)
})

test('Mini App: state / createTask / taskOp / saveSettings', async () => {
  await settingsEp({ tz: 'Asia/Tashkent' }, ctx)
  setNow(at(2026, 12, 7, 12, 0))
  await assert.rejects(() => stateEp({}, {}), /Unauthorized/)
  let st = await stateEp({}, ctx)
  assert.equal(st.now, '2026-12-07T12:00')
  assert.equal(st.user.name, 'Али')
  assert.ok(st.timezones.length > 5)
  assert.ok('streak' in st.stats)

  st = await createEp({ title: 'Позвонить врачу через 2 часа', priority: 1 }, ctx)
  const created = st.tasks.find((t) => t.title === 'Позвонить врачу')
  assert.ok(created, 'умный разбор текста')
  assert.equal(created.due, '2026-12-07T14:00')
  assert.equal(created.nag, 15)

  st = await createEp({ title: 'Отчёт', due: '2026-12-08T18:30', repeat: 'weekly', stage: 'doing' }, ctx)
  const rep = st.tasks.find((t) => t.title === 'Отчёт')
  assert.equal(rep.due, '2026-12-08T18:30')
  assert.equal(rep.repeat, 'weekly')
  assert.equal(rep.stage, 'doing')

  st = await taskOpEp({ id: created.id, action: 'update', fields: { title: 'Позвонить врачу 🩺', due: '2026-12-07T16:00', priority: 2 } }, ctx)
  let t = st.tasks.find((x) => x.id === created.id)
  assert.equal(t.title, 'Позвонить врачу 🩺')
  assert.equal(t.due, '2026-12-07T16:00')
  assert.equal(task(created.id).next_remind_at, at(2026, 12, 7, 16))

  st = await taskOpEp({ id: created.id, action: 'done' }, ctx)
  assert.equal(st.tasks.find((x) => x.id === created.id).status, 'done')
  assert.ok(st.stats.today >= 1)
  st = await taskOpEp({ id: created.id, action: 'reopen' }, ctx)
  assert.equal(st.tasks.find((x) => x.id === created.id).status, 'active')
  await taskOpEp({ id: created.id, action: 'snooze', value: '30' }, ctx)
  assert.equal(task(created.id).next_remind_at, NOW + 1800)
  st = await taskOpEp({ id: created.id, action: 'delete' }, ctx)
  assert.ok(!st.tasks.some((x) => x.id === created.id))
  await assert.rejects(() => taskOpEp({ id: created.id, action: 'done' }, ctx), /не найдена/)
  await assert.rejects(() => taskOpEp({ id: rep.id, action: 'zzz' }, ctx), /Неизвестное/)
  // чужую задачу не трогаем
  await assert.rejects(() => taskOpEp({ id: rep.id, action: 'done' }, { initData: { user: { id: 999 } } }), /не найдена/)

  st = await settingsEp({ accent: 'plum', week_start: 0, morning: '07:45', evening: null, tz: 'Europe/Moscow' }, ctx)
  assert.equal(st.user.accent, 'plum')
  assert.equal(st.user.week_start, 0)
  assert.equal(st.user.morning, '07:45')
  assert.equal(st.user.evening, null)
  assert.equal(st.user.tz, 'Europe/Moscow')
  assert.match(st.user.tz_label, /UTC\+3/)
  await settingsEp({ tz: 'Asia/Tashkent', evening: '21:00' }, ctx)
})

test('заблокировавший бота пользователь отключается', async () => {
  setNow(at(2026, 12, 8, 10, 0))
  await createEp({ title: 'Проверка', due: '2026-12-08T10:00' }, ctx)
  failures.set(UID, 403)
  try {
    await tickEp({}, { initData: { user: { id: 0 } } })
  } finally { failures.delete(UID) }
  const u = sqlite.prepare('SELECT * FROM users WHERE user_id = ?').get(UID)
  assert.equal(u.active, 0)
  // вернулся — снова активен, напоминания восстановлены
  await msg('/start')
  assert.equal(sqlite.prepare('SELECT active FROM users WHERE user_id = ?').get(UID).active, 1)
  // попутный такт сразу присылает пропущенное напоминание и ставит следующее через 30 мин
  const t = tasks().find((x) => x.title === 'Проверка')
  assert.equal(t.remind_count, 1)
  assert.equal(t.next_remind_at, NOW + 30 * 60)
  assert.ok(calls.some((c) => c.method === 'sendMessage' && c.chat_id === UID && /Проверка/.test(c.text)))
})
