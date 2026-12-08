// Клавиатуры. callback_data: «t:действие:id:значение», «l:фильтр:страница»,
// «n:шаг:значение» (создание задачи), «s:действие:значение» (настройки).
import { WEBAPP_URL } from './config.js'
import { NAG_OPTIONS, PRIO_EMOJI, PRIO_NAME, REPEAT_NAME, TIMEZONES, nagName } from './texts.js'
import { addDays, addMinutes, mk } from './time.js'
import { ckProgress, getChecklist } from './checklist.js'

export const MENU = {
  NEW: '➕ Новая задача', TODAY: '📅 Сегодня', LIST: '📋 Мои задачи',
  STATS: '📊 Статистика', SETTINGS: '⚙️ Настройки', HELP: '❓ Помощь',
}
export const MENU_ALL = new Set(Object.values(MENU))

const btn = (text, data) => ({ text, callback_data: data })
export const T = (a, id, v = '') => `t:${a}:${id}:${v}`

/** раскладывает кнопки по строкам: rows(buttons, 2, 1, 2 …); последний размер повторяется */
export function rows(buttons, ...sizes) {
  const out = []
  let i = 0, k = 0
  while (i < buttons.length) {
    const n = sizes[Math.min(k, sizes.length - 1)] || 1
    out.push(buttons.slice(i, i + n)); i += n; k++
  }
  return out
}
export const ik = (keyboard) => ({ inline_keyboard: keyboard })

export function mainMenu() {
  return {
    keyboard: [[{ text: MENU.NEW }, { text: MENU.TODAY }], [{ text: MENU.LIST }, { text: MENU.STATS }],
      [{ text: MENU.SETTINGS }, { text: MENU.HELP }]],
    resize_keyboard: true, is_persistent: true, input_field_placeholder: 'Напиши задачу и время…',
  }
}

export function webAppRow(path = '') {
  return WEBAPP_URL ? [{ text: '📱 Открыть приложение', web_app: { url: WEBAPP_URL + path } }] : null
}

// ----- выбор срока -----
export function dueChoices(now) {
  const h = now.getUTCHours()
  const opts = [['h1', '⏱ Через 1 час'], ['h3', '⏱ Через 3 часа']]
  if (h < 17) opts.push(['t18', '🌆 Сегодня 18:00'])
  if (h < 20) opts.push(['t21', '🌙 Сегодня 21:00'])
  opts.push(['m9', '🌅 Завтра 9:00'], ['m18', '📆 Завтра 18:00'], ['w9', '🗓 Через неделю'])
  return opts
}

export function resolveDue(code, now) {
  const base = new Date(Math.floor(now.getTime() / 6e4) * 6e4)
  const at = (d, h) => mk(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, 0)
  switch (code) {
    case 'h1': return addMinutes(base, 60)
    case 'h3': return addMinutes(base, 180)
    case 't18': return at(base, 18)
    case 't21': return at(base, 21)
    case 'm9': return at(addDays(base, 1), 9)
    case 'm18': return at(addDays(base, 1), 18)
    case 'w9': return at(addDays(base, 7), 9)
    default: return null
  }
}

export const dueKbNew = (now) => ik(rows([
  ...dueChoices(now).map(([c, l]) => btn(l, `n:due:${c}`)),
  btn('♾ Без срока', 'n:due:none'), btn('✖️ Отмена', 'n:cancel:'),
], 2))

export const dueKbEdit = (id, now) => ik(rows([
  ...dueChoices(now).map(([c, l]) => btn(l, T('due', id, c))),
  btn('♾ Убрать срок', T('due', id, 'none')), btn('« Назад', T('open', id)),
], 2))

export const prioKbNew = () => ik([[1, 2, 3].map((p) => btn(`${PRIO_EMOJI[p]} ${PRIO_NAME[p]}`, `n:pr:${p}`)),
  [btn('✖️ Отмена', 'n:cancel:')]])

export const repeatKbNew = () => ik(rows(Object.entries(REPEAT_NAME).map(([k, n]) =>
  btn(k === 'none' ? '1️⃣ Один раз' : `🔁 ${n[0].toUpperCase()}${n.slice(1)}`, `n:rp:${k}`)), 1, 2))

export const cancelKb = () => ik([[btn('✖️ Отмена', 'n:cancel:')]])

// ----- карточка задачи -----
export function taskKb(t) {
  const id = t.id
  if (t.status !== 'active') return ik([[btn('↩️ Вернуть в работу', T('reopen', id))], [btn('« К списку', 'l:active:0')]])
  const b = [
    btn('✅ Выполнено', T('done', id)), btn('😴 Отложить', T('snzm', id)),
    t.stage === 'doing' ? btn('⏸ Вернуть в «К выполнению»', T('stage', id, 'todo')) : btn('▶️ Взять в работу', T('stage', id, 'doing')),
    btn(ckLabel(t), T('ckm', id)), btn(t.last_log ? `📝 Ход работы (${t.last_log.n})` : '📝 Ход работы', T('logm', id)),
    btn('✏️ Текст', T('title', id)), btn('📅 Срок', T('duem', id)),
    btn(`🎯 ${PRIO_NAME[t.priority]}`, T('prm', id)), btn('🔁 Повтор', T('rpm', id)),
    btn(`🔔 ${nagName(t.nag_minutes)}`, T('ngm', id)), btn('🗑 Удалить', T('del', id)),
    btn('« К списку', 'l:active:0'),
  ]
  return ik(rows(b, 2, 1, 2, 2, 2, 2, 1))
}

function ckLabel(t) {
  const ck = getChecklist(t)
  if (!ck.length) return '☑️ Подзадачи'
  const p = ckProgress(ck)
  return `☑️ Подзадачи ${p.done}/${p.total}`
}

/** Экран «Ход работы». */
export const logKb = (id, hasItems) => ik([
  [btn('➕ Добавить запись', T('loga', id))],
  ...(hasItems ? [[btn('🗑 Удалить последнюю', T('logd', id))]] : []),
  [btn('« К задаче', T('open', id))],
])

/** Экран подзадач: нажатие на пункт отмечает его; в режиме удаления — удаляет. */
export function checklistKb(t, delMode = false) {
  const id = t.id, ck = getChecklist(t)
  const short = (s) => (s.length <= 40 ? s : s.slice(0, 39) + '…')
  const kb = []
  const p = ckProgress(ck)
  if (!delMode && p.total && p.done === p.total && t.status === 'active') kb.push([btn('✅ Всё готово — закрыть задачу', T('done', id))])
  ck.forEach((x, i) => kb.push([delMode ? btn(`🗑 ${short(x.t)}`, T('ckd', id, i)) : btn(`${x.d ? '✅' : '☐'} ${short(x.t)}`, T('ck', id, i))]))
  kb.push(delMode
    ? [btn('✔️ Готово', T('ckm', id))]
    : [btn('➕ Добавить', T('cka', id)), ...(ck.length ? [btn('🗑 Удалить', T('ckdm', id))] : [])])
  kb.push([btn('« К задаче', T('open', id))])
  return ik(kb)
}

export const snoozeKb = (id, a = 'sz') => ik(rows([
  ...[['15', '15 мин'], ['30', '30 мин'], ['60', '1 час'], ['180', '3 часа']].map(([v, l]) => btn(`😴 ${l}`, T(a, id, v))),
  btn('🌅 Завтра утром', T(a, id, 'tm')), btn('« Назад', T('open', id)),
], 2, 2, 1, 1))

export const prioKb = (id) => ik([[1, 2, 3].map((p) => btn(`${PRIO_EMOJI[p]} ${PRIO_NAME[p]}`, T('pr', id, p))),
  [btn('« Назад', T('open', id))]])

export const repeatKb = (id) => ik(rows([
  ...Object.entries(REPEAT_NAME).map(([k, n]) => btn(n[0].toUpperCase() + n.slice(1), T('rp', id, k))),
  btn('« Назад', T('open', id)),
], 1, 2, 2, 1))

export const nagKb = (id) => ik(rows([
  ...NAG_OPTIONS.map((m) => { const n = nagName(m); return btn(n[0].toUpperCase() + n.slice(1), T('ng', id, m)) }),
  btn('« Назад', T('open', id)),
], 3, 3, 3, 1, 1))

export const deleteKb = (id) => ik([[btn('🗑 Да, удалить', T('delok', id)), btn('Нет', T('open', id))]])

export function reminderKb(t) {
  const id = t.id
  return ik([
    [btn('✅ Сделано', T('rdone', id))],
    [btn('😴 15 мин', T('rsz', id, '15')), btn('😴 1 час', T('rsz', id, '60')), btn('😴 3 часа', T('rsz', id, '180'))],
    [btn('🌅 Завтра утром', T('rsz', id, 'tm')),
      t.repeat !== 'none' ? btn('⏭ Пропустить', T('rskip', id)) : btn('⋯ Открыть', T('ropen', id))],
  ])
}

export function createdKb(t) {
  const id = t.id
  return ik([
    [1, 2, 3].map((p) => btn(`${t.priority === p ? '• ' : ''}${PRIO_EMOJI[p]} ${PRIO_NAME[p]}`, T('cpr', id, p))),
    [btn('📅 Изменить срок', T('duem', id)), btn('⚙️ Ещё', T('open', id))],
    [btn('↩️ Отменить', T('delok', id))],
  ])
}

// ----- настройки -----
export function settingsKb() {
  const k = [
    [btn('🌍 Часовой пояс', 's:tzm:')],
    [btn('☀️ Утренний план', 's:ask:morning'), btn('🌙 Вечерний отчёт', 's:ask:evening')],
    [btn('🔕 Тихие часы', 's:ask:quiet')],
  ]
  const w = webAppRow('#settings')
  if (w) k.push(w)
  return ik(k)
}
export const tzKb = () => ik(rows([...TIMEZONES.map(([, c], i) => btn(c, `s:tz:${i}`)), btn('« Назад', 's:back:')], 3))
export const settingInputKb = () => ik([[btn('🔕 Выключить', 's:off:'), btn('« Назад', 's:back:')]])
