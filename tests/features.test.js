// Тесты новых возможностей: добавление списком, подзадачи (чек-листы), сторож будильника.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sqlite, calls } from './mock/sdk.js'
import * as schema from '../tgcloud/schema.js'
import onMessageHandler from '../tgcloud/handlers/message.js'
import onCallbackHandler from '../tgcloud/handlers/callback_query.js'
import taskOpEp from '../tgcloud/endpoints/taskOp.js'
import createEp from '../tgcloud/endpoints/createTask.js'
import stateEp from '../tgcloud/endpoints/state.js'
import tickEp from '../tgcloud/endpoints/tick.js'
import { parseList } from '../tgcloud/lib/bulk.js'

for (const t of Object.values(schema)) for (const q of t.ddl) sqlite.exec(q)

let NOW = Date.UTC(2026, 11, 6, 13, 0) / 1000 // вс 6 дек, 18:00 Ташкент
Date.now = () => NOW * 1000
const at = (y, mo, d, h, mi = 0) => Date.UTC(y, mo - 1, d, h - 5, mi) / 1000
const localNow = () => new Date((NOW + 5 * 3600) * 1000)
const heartbeat = () => sqlite.prepare("INSERT INTO meta (key, value) VALUES ('ticks', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(JSON.stringify([NOW]))
heartbeat()

const UID = 555
const from = { id: UID, first_name: 'Алишер' }
const chat = { id: UID, type: 'private' }
let n = 1
const msg = (text) => onMessageHandler({ message_id: n++, from, chat, text, date: NOW }, {})
const cb = (data, messageId) => onCallbackHandler({ id: 'cq' + n++, from, data, message: { message_id: messageId, chat } }, {})
const ctx = { initData: { user: { id: UID, first_name: 'Алишер' } } }
const SYS = { initData: { user: { id: 0 } } }
const sent = (re) => [...calls].reverse().find((c) => c.method === 'sendMessage' && re.test(c.text))
const lastOut = () => [...calls].reverse().find((c) => c.method === 'sendMessage' || c.method === 'editMessageText')
const lastAnswer = () => [...calls].reverse().find((c) => c.method === 'answerCallbackQuery')
const buttons = (m) => (m.reply_markup?.inline_keyboard || []).flat()
const tasks = () => sqlite.prepare("SELECT * FROM tasks WHERE status != 'deleted' ORDER BY id").all()
const user = () => sqlite.prepare('SELECT * FROM users WHERE user_id = ?').get(UID)
const state = () => JSON.parse(user().state || 'null')

// ---------------- разбор списков ----------------
const TABLE = `ПЛАН РАЗВИТИЯ СПИСОК ВАЖНЫХ ЗАДАЧ
№\tНаправление\tЗадачи\tСтатус
1\tУправление компанией и IT Park\tНаучиться управлять компанией. Изучить правила резидентства.\t⬜️
2\tЛицензия\tИзучить порядок получения лицензии на обучение.\t🟡
3\tБот-напоминание\tСоздать Telegram-бота.\t🟢
Обозначения статусов: ⬜️ Не начато · 🟡 В процессе · 🟢 Выполнено · 🔴 Срочно`

const LIST = `1. Изучить фармацевтическую отрасль и как там используется ИИ (сколько аптек, сколько главных кроме Егис)
2. Изучить какой должен быть Штат сотрудников(посмотреть другие компании) и предложить Шоира Опе, помочь ей с документами. И узнать что за проблемы с документами.
3. Обязательно ей написать о своем трудоустройстве

Узнать кто главный в фармацевтической отрасль
Вот еще задачи добавились`

test('таблица из Excel: заголовки и легенда отброшены, колонки → название и заметка, статусы учтены', () => {
  const it = parseList(TABLE, localNow())
  const main = it.filter((x) => !x.maybe)
  assert.deepEqual(main.map((x) => x.title), ['Управление компанией и IT Park', 'Лицензия'])
  assert.match(main[0].note, /Изучить правила резидентства/)
  assert.equal(main[1].stage, 'doing') // 🟡 — в процессе
  const done = it.find((x) => x.title === 'Бот-напоминание')
  assert.equal(done.inc, false) // 🟢 — уже выполнено, по умолчанию не добавляем
  assert.ok(it.filter((x) => x.maybe && x.inc === false).length >= 2) // заголовок и легенда — «не добавлять?»
})

test('нумерованный список: длинный пункт делится на название и заметку, строки без номера — под вопросом', () => {
  const it = parseList(LIST, localNow())
  assert.equal(it.length, 5)
  assert.equal(it.filter((x) => x.inc).length, 3)
  assert.equal(it[1].title, 'Изучить какой должен быть Штат сотрудников(посмотреть другие компании) и предложить Шоира Опе, помочь ей с документами')
  assert.equal(it[1].note, 'И узнать что за проблемы с документами.')
  assert.equal(it[3].title, 'Узнать кто главный в фармацевтической отрасль')
  assert.equal(it[3].inc, false)
})

test('маркеры под номером → подзадачи; дата в тексте → срок; строка-дата прикрепляется к задаче', () => {
  const it = parseList('1. Workshop и серверы\n- найти специалиста\n- подобрать серверы\n2. Сдать отчёт завтра в 15:00\n3. Позвонить в банк\nв пятницу в 11', localNow())
  assert.equal(it.length, 3)
  assert.deepEqual(it[0].sub, ['найти специалиста', 'подобрать серверы'])
  assert.equal(it[1].title, 'Сдать отчёт')
  assert.equal(it[1].dueLocal.toISOString().slice(0, 16), '2026-12-07T15:00')
  assert.equal(it[2].title, 'Позвонить в банк')
  assert.equal(it[2].dueLocal.toISOString().slice(0, 16), '2026-12-11T11:00')
})

test('простые строки — список; одна задача с датой на второй строке — не список', () => {
  assert.equal(parseList('Купить хлеб\nПозвонить маме\nОплатить свет', localNow()).length, 3)
  assert.equal(parseList('Позвонить маме\nзавтра в 10', localNow()), null)
  assert.equal(parseList('Одна задача', localNow()), null)
})

// ---------------- диалог списка в боте ----------------
test('список в боте: убрать пункт, важность и срок кнопками, срок текстом, подзадачи, редкие повторы', async () => {
  await msg('/start')
  calls.length = 0
  await msg('1. Workshop и серверы\n- найти специалиста\n- подобрать серверы\n2. Офис на 30 человек\n3. Лишняя задача\n4. Сдать отчёт завтра в 15:00')
  const review = sent(/Нашёл задач: 4/)
  assert.ok(review, 'экран проверки списка')
  const st0 = state()
  assert.equal(st0.s, 'bulk')
  const m = st0.mid
  await cb('b:x:2', m) // убрать «Лишняя задача»
  assert.equal(state().items[2].inc, false)
  assert.match(lastOut().text, /<s>Лишняя задача<\/s>/)
  await cb('b:go:', m)
  assert.match(lastOut().text, /Задача 1 из 3/)
  await cb('b:pr:1', m)
  assert.match(lastOut().text, /Когда напомнить/)
  assert.ok(buttons(lastOut()).some((b) => b.callback_data === 'b:due:d1'))
  await cb('b:due:d1', m) // завтра 10:00
  assert.match(lastOut().text, /Задача 2 из 3/)
  await cb('b:pr:2', m)
  await msg('пт 15:00') // срок текстом
  const st = state()
  assert.equal(st.i, 3)
  const m2 = st.mid
  assert.match(lastOut().text, /Задача 3 из 3/)
  await cb('b:pr:3', m2) // у «Сдать отчёт» срок уже есть в тексте — сразу финиш
  assert.equal(state(), null)
  assert.ok(sent(/Добавлено задач: 3/) || calls.some((c) => /Добавлено задач: 3/.test(c.text || '')))
  const ts = tasks()
  const ws = ts.find((t) => t.title === 'Workshop и серверы')
  assert.equal(ws.priority, 1)
  assert.equal(ws.nag_minutes, 360)
  assert.equal(ws.due_at, at(2026, 12, 7, 10))
  assert.deepEqual(JSON.parse(ws.checklist).map((x) => x.t), ['найти специалиста', 'подобрать серверы'])
  const of = ts.find((t) => t.title === 'Офис на 30 человек')
  assert.equal(of.due_at, at(2026, 12, 11, 15))
  assert.equal(of.nag_minutes, 720)
  const rep = ts.find((t) => t.title === 'Сдать отчёт')
  assert.equal(rep.due_at, at(2026, 12, 7, 15))
  assert.equal(rep.nag_minutes, 1440)
  assert.ok(!ts.some((t) => t.title === 'Лишняя задача'))
})

test('кнопки старого списка не срабатывают; отмена ничего не добавляет', async () => {
  const before = tasks().length
  await msg('Купить хлеб\nПозвонить маме\nОплатить свет')
  const m = state().mid
  await cb('b:go:', 12345)
  assert.match(lastAnswer().text, /неактуален/)
  await cb('b:cancel:', m)
  assert.equal(state(), null)
  assert.equal(tasks().length, before)
  await cb('b:go:', m)
  assert.match(lastAnswer().text, /неактуален/)
})

// ---------------- подзадачи в боте ----------------
test('подзадачи: экран, добавление текстом, отметки, прогресс, «всё готово — закрыть»', async () => {
  const t = tasks().find((x) => x.title === 'Офис на 30 человек')
  await cb(`t:open:${t.id}:`, 700)
  assert.ok(buttons(lastOut()).some((b) => b.callback_data === `t:ckm:${t.id}:`))
  await cb(`t:ckm:${t.id}:`, 700)
  assert.match(lastOut().text, /Пока пусто/)
  await cb(`t:cka:${t.id}:`, 700)
  await msg('- Найти 3 варианта\n- Съездить посмотреть\n- Подписать договор')
  let row = tasks().find((x) => x.id === t.id)
  assert.equal(JSON.parse(row.checklist).length, 3)
  assert.match(lastOut().text, /Добавлено пунктов: 3/)
  await cb(`t:ck:${t.id}:0`, 701)
  assert.match(lastOut().text, /Готово: <b>1 из 3<\/b>/)
  assert.ok(buttons(lastOut()).some((b) => b.text.startsWith('✅ Найти 3 варианта')))
  await cb(`t:ckd:${t.id}:2`, 701)
  await cb(`t:ck:${t.id}:1`, 701)
  assert.match(lastAnswer().text, /Все подзадачи готовы/)
  assert.ok(buttons(lastOut()).some((b) => b.callback_data === `t:done:${t.id}:`), 'кнопка закрыть задачу')
  row = tasks().find((x) => x.id === t.id)
  assert.deepEqual(JSON.parse(row.checklist), [{ t: 'Найти 3 варианта', d: 1 }, { t: 'Съездить посмотреть', d: 1 }])
  // в карточке и напоминании виден прогресс
  await cb(`t:open:${t.id}:`, 702)
  assert.match(lastOut().text, /Подзадачи 2\/2/)
})

test('подзадачи в Mini App: создание, отметка, замена списка; повторяющаяся задача сбрасывает отметки', async () => {
  let st = await createEp({ title: 'Спортзал', due: '2026-12-07T07:00', repeat: 'daily', checklist: ['Разминка', { t: 'Жим', d: 1 }, ''] }, ctx)
  let t = st.tasks.find((x) => x.title === 'Спортзал')
  assert.deepEqual(t.checklist, [{ t: 'Разминка', d: 0 }, { t: 'Жим', d: 1 }])
  st = await taskOpEp({ id: t.id, action: 'check', value: 0 }, ctx)
  t = st.tasks.find((x) => x.id === t.id)
  assert.deepEqual(t.checklist.map((x) => x.d), [1, 1])
  await assert.rejects(() => taskOpEp({ id: t.id, action: 'check', value: 9 }, ctx), /не найдена/)
  st = await taskOpEp({ id: t.id, action: 'done' }, ctx)
  t = st.tasks.find((x) => x.id === t.id)
  assert.equal(t.due, '2026-12-08T07:00')
  assert.deepEqual(t.checklist.map((x) => x.d), [0, 0], 'новый день — чек-лист заново')
  st = await taskOpEp({ id: t.id, action: 'update', fields: { checklist: [{ t: 'Бег', d: 0 }] } }, ctx)
  assert.deepEqual(st.tasks.find((x) => x.id === t.id).checklist, [{ t: 'Бег', d: 0 }])
  st = await taskOpEp({ id: t.id, action: 'update', fields: { checklist: [] } }, ctx)
  assert.deepEqual(st.tasks.find((x) => x.id === t.id).checklist, [])
  assert.equal(st.scheduler.ok, true)
})

// ---------------- сторож будильника ----------------
test('сторож: тишина > 15 мин → одно предупреждение владельцу; такт → «снова работает»', async () => {
  NOW += 20 * 60 // такты прекратились 20 минут назад
  calls.length = 0
  let st = await stateEp({}, ctx)
  assert.equal(st.scheduler.ok, false)
  await msg('📅 Сегодня')
  const warn = calls.filter((c) => c.method === 'sendMessage' && /Будильник не работает/.test(c.text))
  assert.equal(warn.length, 1)
  assert.match(warn[0].text, /20 мин назад/)
  NOW += 60
  await msg('📅 Сегодня')
  assert.equal(calls.filter((c) => /Будильник не работает/.test(c.text || '')).length, 1, 'не спамим')
  await tickEp({}, SYS) // будильник ожил
  assert.ok(calls.some((c) => /Будильник снова работает/.test(c.text || '')))
  st = await stateEp({}, ctx)
  assert.equal(st.scheduler.ok, true)
  calls.length = 0
  await tickEp({}, SYS)
  assert.ok(!calls.some((c) => /снова работает/.test(c.text || '')), 'сообщение о восстановлении — один раз')
})

test('запасная проверка из GitHub: если будильник жив — ничего не делает; если молчит — такт и предупреждение', async () => {
  let r = await tickEp({ watchdog: true }, SYS)
  assert.deepEqual(Object.keys(r).sort(), ['last', 'ok'])
  assert.equal(r.ok, true)
  NOW += 7 * 3600 // 7 часов тишины (и прошло > 6 ч с прошлого предупреждения)
  calls.length = 0
  r = await tickEp({ watchdog: true }, SYS)
  assert.equal(r.ok, false)
  assert.equal(r.warned, true)
  assert.ok(calls.some((c) => /Будильник не работает/.test(c.text || '')))
  const ticks = JSON.parse(sqlite.prepare("SELECT value FROM meta WHERE key = 'ticks'").get().value)
  assert.ok(ticks[0] < NOW - 3600, 'запасной такт не считается «живым» будильником')
})

// ---------------- ход работы ----------------
import taskLogEp from '../tgcloud/endpoints/taskLog.js'

test('ход работы в боте: запись текстом, лента, удаление; видно в карточке и напоминании', async () => {
  const t = tasks().find((x) => x.title === 'Workshop и серверы')
  await cb(`t:open:${t.id}:`, 800)
  assert.ok(buttons(lastOut()).some((b) => b.callback_data === `t:logm:${t.id}:` && b.text === '📝 Ход работы'))
  await cb(`t:logm:${t.id}:`, 800)
  assert.match(lastOut().text, /Записей пока нет/)
  await cb(`t:loga:${t.id}:`, 800)
  await msg('Позвонил в IT Park, ждут документы до пятницы')
  assert.match(lastOut().text, /Запись добавлена/)
  assert.match(lastOut().text, /ждут документы до пятницы/)
  await cb(`t:loga:${t.id}:`, 801)
  await msg('Нашёл специалиста: https://t.me/example')
  await cb(`t:open:${t.id}:`, 802)
  const card = lastOut()
  assert.match(card.text, /Ход работы<\/b> \(2\)/)
  assert.match(card.text, /Нашёл специалиста/)
  assert.ok(buttons(card).some((b) => b.text === '📝 Ход работы (2)'))
  await cb(`t:logd:${t.id}:`, 802)
  assert.match(lastAnswer().text, /удалена/)
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM task_log WHERE task_id = ?').get(t.id).n, 1)
  // напоминание показывает последнюю запись
  NOW = at(2026, 12, 7, 10, 1); heartbeat()
  calls.length = 0
  await tickEp({}, SYS)
  const rem = calls.find((c) => c.method === 'sendMessage' && /Workshop и серверы/.test(c.text))
  assert.ok(rem)
  assert.match(rem.text, /Последнее .*ждут документы до пятницы/)
})

test('ход работы в Mini App: добавить, список, удалить; чужая задача недоступна; сводка в state', async () => {
  const t = tasks().find((x) => x.title === 'Офис на 30 человек')
  let r = await taskLogEp({ id: t.id }, ctx)
  assert.deepEqual(r.items, [])
  assert.equal(r.task.log_count, 0)
  r = await taskLogEp({ id: t.id, add: 'Смотрел офис на Чиланзаре — дорого' }, ctx)
  r = await taskLogEp({ id: t.id, add: '  Второй вариант: https://olx.uz/office  ' }, ctx)
  assert.equal(r.items.length, 2)
  assert.equal(r.items[0].text, 'Второй вариант: https://olx.uz/office')
  assert.equal(r.task.log_count, 2)
  assert.equal(r.task.last_log.text, 'Второй вариант: https://olx.uz/office')
  await assert.rejects(() => taskLogEp({ id: t.id, add: '   ' }, ctx), /Пустая запись/)
  await assert.rejects(() => taskLogEp({ id: t.id }, { initData: { user: { id: 999 } } }), /не найдена/)
  r = await taskLogEp({ id: t.id, del: r.items[1].id }, ctx)
  assert.deepEqual(r.items.map((x) => x.text), ['Второй вариант: https://olx.uz/office'])
  const st = await stateEp({}, ctx)
  const tj = st.tasks.find((x) => x.id === t.id)
  assert.equal(tj.log_count, 1)
  assert.match(tj.last_log.at, /^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
})

test('перенос из недельного вида: новый срок сохраняет время, напоминание перезаводится; «без срока» убирает срок', async () => {
  const t = tasks().find((x) => x.title === 'Офис на 30 человек')
  let st = await taskOpEp({ id: t.id, action: 'update', fields: { due: '2026-12-12T15:00' } }, ctx)
  assert.equal(st.tasks.find((x) => x.id === t.id).due, '2026-12-12T15:00')
  const row = tasks().find((x) => x.id === t.id)
  assert.equal(row.next_remind_at, at(2026, 12, 12, 15))
  assert.equal(row.remind_count, 0)
  st = await taskOpEp({ id: t.id, action: 'update', fields: { due: null } }, ctx)
  assert.equal(st.tasks.find((x) => x.id === t.id).due, null)
  assert.equal(tasks().find((x) => x.id === t.id).next_remind_at, null)
})
