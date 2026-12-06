// Добавление задач списком. Пользователь присылает список (нумерованный, с маркерами
// или таблицу, скопированную из Excel/Word), бот делит его на задачи, даёт убрать
// лишнее и по каждой задаче спрашивает важность и срок кнопками.
// Состояние диалога хранится в users.state: { s: 'bulk', step, i, rare, mid, items }.
import * as S from './store.js'
import { createTask, tzOf } from './logic.js'
import { PRIO_EMOJI, PRIO_NAG, PRIO_NAME, REPEAT_NAME, WD_SHORT, esc, fmtDue } from './texts.js'
import { addDays, mk, pad, toLocal, toTs, wdMon } from './time.js'
import { parse } from './timeparse.js'
import { encodeChecklist } from './checklist.js'
import { ik, rows, webAppRow } from './kb.js'
import { answer, edit, send } from './tg.js'

export const BULK_MAX = 30
/** «Редкие» повторы для крупных задач из списка: 🔴 раз в 6 ч, 🟡 раз в 12 ч, 🟢 раз в сутки. */
export const RARE_NAG = { 1: 360, 2: 720, 3: 1440 }

const NUM = /^\s*(?:№\s*)?\d{1,3}\s*[.)]\s*(.+)$/u
const BUL = /^(\s*)[-•*–—▪◦·]\s+(.+)$/u
const STATUS_ONLY = /^[\s⬜⬛◻🟡🟢🔴✅☐☑✔️]+$/u
const STATUS_TAIL = /[\s⬜⬛◻🟡🟢🔴✅☐☑✔️]+$/u
const HEADER = /^(№|#|направлени[ея]|задач[аи]|статус|название|описание|срок)$/iu

const btn = (text, data) => ({ text, callback_data: data })
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…')

/**
 * Разбирает текст как список задач. Возвращает null, если это не список
 * (тогда сообщение обрабатывается как одна задача).
 * nowLocal — «наивное» местное время пользователя (для дат вроде «завтра в 10»).
 */
export function parseList(text, nowLocal) {
  const lines = String(text || '').split(/\r?\n/)
  if (lines.filter((l) => l.trim()).length < 2) return null
  const raw = []
  let last = null, blank = false, marked = 0
  const push = (it) => { raw.push(it); last = it; if (it.marked) marked++ }

  for (const line of lines) {
    if (!line.trim()) { blank = true; continue }
    const cells = line.includes('\t') ? line.split('\t').map(clean).filter(Boolean) : null
    let m
    if (cells && cells.length >= 2) {
      if (cells.some((c) => HEADER.test(c))) { last = null; blank = false; continue }
      if (/^\d{1,3}$/.test(cells[0])) {
        const rest = cells.slice(1)
        const status = rest.length > 1 && STATUS_ONLY.test(rest[rest.length - 1]) ? rest.pop() : ''
        push({ text: rest[0], note: rest.slice(1).join(' — '), marked: true, numbered: true, status, sub: [], extra: [] })
      } else push({ text: cells.join(' — '), note: '', marked: false, sub: [], extra: [] })
    } else if ((m = NUM.exec(line))) {
      push({ text: m[1], note: '', marked: true, numbered: true, sub: [], extra: [] })
    } else if ((m = BUL.exec(line))) {
      // маркер сразу под нумерованным пунктом (или с отступом) — это подзадача
      if (last && !blank && (last.numbered || m[1].length > 0)) last.sub.push(clean(m[2]))
      else push({ text: m[2], note: '', marked: true, sub: [], extra: [] })
    } else if (/^\s+\S/.test(line) && last && !blank) {
      last.extra.push(clean(line)) // продолжение описания с отступом
    } else {
      const p = parse(clean(line), nowLocal)
      if (last && !blank && p.dt && !p.title) last.when = clean(line) // строка только с датой — срок предыдущей задачи
      else push({ text: line, note: '', marked: false, sub: [], extra: [] })
    }
    blank = false
  }

  const items = raw.map((it) => finalize(it, nowLocal)).filter((it) => it.title)
  if (items.length < 2) return null
  // если в списке есть нумерация/маркеры, строки без них — скорее заголовки и комментарии
  if (marked >= 2) for (const it of items) if (!it.marked) { it.inc = false; it.maybe = true }
  return items.slice(0, BULK_MAX).map(({ marked: _m, ...it }) => it)
}

function finalize(it, nowLocal) {
  const text = clean(it.text).replace(STATUS_TAIL, '').trim()
  let title = text, note = clean([it.note, ...it.extra].filter(Boolean).join(' '))
  if (!note && title.length > 90) {
    const m = /^(.{10,140}?[.!?])\s+(.+)$/su.exec(title)
    if (m) { title = m[1].replace(/\.$/, ''); note = m[2] } else { note = title; title = cut(title, 80) }
  }
  const out = { title: cut(title, 200), note: note ? cut(note, 600) : null, sub: it.sub.filter(Boolean).slice(0, 30), inc: true, marked: it.marked }
  if (it.status && /🟢|✅/u.test(it.status)) { out.inc = false; out.maybe = true } // уже выполнено
  if (it.status && /🟡/u.test(it.status)) out.stage = 'doing'
  const p = parse(out.title + (it.when ? ' ' + it.when : ''), nowLocal)
  if (p.dt && p.title) { out.title = cut(p.title, 200); out.dueLocal = p.dt; out.rep = p.repeat || null }
  return out
}

// ======================= диалог =======================
const included = (st) => st.items.map((x, i) => (x.inc ? i : -1)).filter((i) => i >= 0)
const nextIncluded = (st, from) => included(st).find((i) => i >= from)

export async function startBulk(user, chat, items) {
  const tz = tzOf(user)
  const st = {
    s: 'bulk', step: 'review', i: 0, rare: true,
    items: items.map(({ dueLocal, ...x }) => ({ ...x, due: dueLocal ? toTs(dueLocal, tz) : null, fixedDue: !!dueLocal })),
  }
  const msg = await send(chat, reviewText(st, user), reviewKb(st))
  st.mid = msg?.message_id
  await S.setState(user.user_id, st)
}

function reviewText(st, user) {
  const tz = tzOf(user), now = S.nowTs()
  const n = included(st).length
  const lines = [`📋 <b>Нашёл задач: ${st.items.length}</b> · добавлю: <b>${n}</b>`, '']
  st.items.forEach((x, i) => {
    const extra = [x.sub.length ? `☑️ ${x.sub.length}` : '', x.due ? `📅 ${fmtDue(x.due, tz, now)}` : ''].filter(Boolean).join(' · ')
    const title = esc(cut(x.title, 70))
    lines.push(x.inc ? `<b>${i + 1}.</b> ${title}${extra ? ` <i>(${extra})</i>` : ''}`
      : `<b>${i + 1}.</b> <s>${title}</s>${x.maybe ? ' — <i>не добавлять?</i>' : ''}`)
  })
  lines.push('', '<i>Нажми номер, чтобы убрать или вернуть пункт.</i>',
    `🔔 Повторы, если не выполнено: <b>${st.rare ? 'редко — 🔴 6 ч · 🟡 12 ч · 🟢 сутки' : 'часто — 🔴 15 мин · 🟡 30 мин · 🟢 2 ч'}</b>`,
    'Дальше спрошу важность и срок для каждой задачи.')
  return lines.join('\n')
}

function reviewKb(st) {
  const nums = st.items.map((x, i) => btn(`${x.inc ? '✅' : '▫️'} ${i + 1}`, `b:x:${i}`))
  const kb = rows(nums, 5)
  kb.push([btn(st.rare ? '🔔 Сделать повторы частыми' : '🔕 Сделать повторы редкими', 'b:rare:')])
  if (included(st).length) kb.push([btn(`▶️ Далее: важность и сроки (${included(st).length})`, 'b:go:')])
  kb.push([btn('✖️ Отмена', 'b:cancel:')])
  return ik(kb)
}

function stepText(st, user) {
  const tz = tzOf(user), now = S.nowTs()
  const inc = included(st), x = st.items[st.i]
  const lines = [`📝 <b>Задача ${inc.indexOf(st.i) + 1} из ${inc.length}</b>`, '',
    `${x.pr ? PRIO_EMOJI[x.pr] + ' ' : ''}<b>${esc(x.title)}</b>`]
  if (x.note) lines.push(`<i>${esc(cut(x.note, 300))}</i>`)
  if (x.sub.length) lines.push(`☑️ Подзадач: ${x.sub.length}`)
  if (x.due) lines.push(`📅 ${fmtDue(x.due, tz, now)}${x.rep && x.rep !== 'none' ? ' · 🔁 ' + REPEAT_NAME[x.rep].toLowerCase() : ''}`)
  lines.push('')
  if (st.step === 'prio') lines.push('🎯 <b>Насколько это важно?</b>')
  else if (st.step === 'due') lines.push('⏰ <b>Когда напомнить?</b>', 'Выбери день (в 10:00) или напиши: <i>пт 15:00</i>, <i>25.12 9:30</i>, <i>через 2 часа</i>')
  return lines.join('\n')
}

function bulkDueChoices(nowLocal) {
  const out = []
  if (nowLocal.getUTCHours() < 17) out.push(['t18', 'Сегодня 18:00'])
  out.push(['d1', 'Завтра 10:00'])
  for (let d = 2; d <= 6; d++) {
    const x = addDays(nowLocal, d)
    out.push([`d${d}`, `${WD_SHORT[wdMon(x)]} ${pad(x.getUTCDate())}.${pad(x.getUTCMonth() + 1)} 10:00`])
  }
  out.push(['d7', 'Через неделю'], ['none', '♾ Без срока'])
  return out
}

function resolveBulkDue(code, nowLocal) {
  const at = (d, h) => mk(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, 0)
  if (code === 't18') return at(nowLocal, 18)
  const m = /^d(\d)$/.exec(code)
  return m ? at(addDays(nowLocal, Number(m[1])), 10) : null
}

function stepKb(st, user) {
  if (st.step === 'prio') {
    return ik([
      [1, 2, 3].map((p) => btn(`${PRIO_EMOJI[p]} ${PRIO_NAME[p]}`, `b:pr:${p}`)),
      [btn('⏭ Пропустить задачу', 'b:skip:'), btn('✖️ Отмена', 'b:cancel:')],
    ])
  }
  const nowLocal = toLocal(S.nowTs(), tzOf(user))
  return ik([
    ...rows(bulkDueChoices(nowLocal).map(([c, l]) => btn(l, `b:due:${c}`)), 2),
    [btn('« Важность', 'b:back:'), btn('⏭ Пропустить', 'b:skip:')],
  ])
}

async function show(chat, mid, st, user, text, kb) {
  const r = await edit(chat, mid, text, kb)
  if (r && typeof r === 'object' && r.message_id) st.mid = r.message_id
}

/** Следующая задача списка или финиш. */
async function advance(user, chat, mid, st, fresh = false) {
  const nxt = nextIncluded(st, st.i + 1)
  if (nxt == null) return finish(user, chat, mid, st, fresh)
  st.i = nxt; st.step = 'prio'
  if (fresh) { const m = await send(chat, stepText(st, user), stepKb(st, user)); st.mid = m?.message_id }
  else await show(chat, mid, st, user, stepText(st, user), stepKb(st, user))
  await S.setState(user.user_id, st)
}

async function finish(user, chat, mid, st, fresh) {
  await S.setState(user.user_id, null)
  const tz = tzOf(user), now = S.nowTs()
  const todo = st.items.filter((x) => x.inc && !x.skip && x.pr)
  const created = []
  for (const x of todo) {
    created.push(await createTask(user, {
      title: x.title, note: x.note, dueAt: x.due ?? null, priority: x.pr,
      repeat: x.due && x.rep && x.rep !== 'none' ? x.rep : null,
      nag: st.rare ? RARE_NAG[x.pr] : PRIO_NAG[x.pr], stage: x.stage || 'todo',
      checklist: encodeChecklist(x.sub),
    }))
  }
  const skipped = st.items.filter((x) => x.inc && x.skip).length
  const lines = [created.length ? `📥 <b>Добавлено задач: ${created.length}</b>` : 'Ничего не добавлено.', '']
  for (const t of created) {
    const when = t.due_at ? fmtDue(t.due_at, tz, now) : 'без срока'
    const ck = st.items.find((x) => x.title === t.title)?.sub.length
    lines.push(`${PRIO_EMOJI[t.priority]} <b>${esc(t.title)}</b> — ${when}${ck ? ` · ☑️ ${ck}` : ''}`)
  }
  if (skipped) lines.push('', `⏭ Пропущено: ${skipped}`)
  if (created.some((t) => !t.due_at)) lines.push('', '<i>Задачи без срока не напоминают — срок можно поставить в карточке задачи.</i>')
  if (created.length) lines.push('', `<i>Напомню в срок и буду повторять (${st.rare ? '🔴 раз в 6 ч, 🟡 12 ч, 🟢 сутки' : '🔴 15 мин, 🟡 30 мин, 🟢 2 ч'}), пока не отметишь ✅</i>`)
  const kb = [[btn('📋 Мои задачи', 'l:active:0')]]
  const w = webAppRow()
  if (w) kb.push(w)
  if (fresh) await send(chat, lines.join('\n'), ik(kb))
  else await edit(chat, mid, lines.join('\n'), ik(kb))
}

/** Нажатия кнопок списка: b:<действие>:<значение>. */
export async function onBulkCb(cq, user, chat, mid, a, v) {
  const st = S.getState(user)
  if (!st || st.s !== 'bulk' || (st.mid && st.mid !== mid)) {
    return answer(cq.id, 'Этот список уже неактуален. Пришли список заново.', true)
  }
  if (a === 'cancel') {
    await S.setState(user.user_id, null)
    await edit(chat, mid, '✖️ Список отменён — ничего не добавлено.')
    return answer(cq.id)
  }
  if (st.step === 'review') {
    if (a === 'x' && st.items[Number(v)]) {
      const x = st.items[Number(v)]
      x.inc = !x.inc
      await show(chat, mid, st, user, reviewText(st, user), reviewKb(st))
    } else if (a === 'rare') {
      st.rare = !st.rare
      await show(chat, mid, st, user, reviewText(st, user), reviewKb(st))
    } else if (a === 'go' && included(st).length) {
      st.i = -1
      return advance(user, chat, mid, st).then(() => answer(cq.id))
    }
    await S.setState(user.user_id, st)
    return answer(cq.id)
  }
  const x = st.items[st.i]
  if (a === 'skip') { x.skip = true; await advance(user, chat, mid, st); return answer(cq.id, '⏭ Пропущено') }
  if (a === 'pr' && st.step === 'prio' && [1, 2, 3].includes(Number(v))) {
    x.pr = Number(v)
    if (x.fixedDue) { await advance(user, chat, mid, st); return answer(cq.id, `${PRIO_EMOJI[x.pr]} ${PRIO_NAME[x.pr]}`) }
    st.step = 'due'
    await show(chat, mid, st, user, stepText(st, user), stepKb(st, user))
    await S.setState(user.user_id, st)
    return answer(cq.id)
  }
  if (a === 'back' && st.step === 'due') {
    st.step = 'prio'
    await show(chat, mid, st, user, stepText(st, user), stepKb(st, user))
    await S.setState(user.user_id, st)
    return answer(cq.id)
  }
  if (a === 'due' && st.step === 'due') {
    const dt = resolveBulkDue(v, toLocal(S.nowTs(), tzOf(user)))
    x.due = dt ? toTs(dt, tzOf(user)) : null
    await advance(user, chat, mid, st)
    return answer(cq.id)
  }
  return answer(cq.id, 'Эта кнопка уже неактуальна')
}

/** Текст во время диалога списка: на шаге срока — дата словами. */
export async function onBulkText(user, chat, text, st) {
  if (st.step !== 'due') return send(chat, 'Выбери вариант кнопкой выше 👆 или нажми /cancel')
  const tz = tzOf(user)
  const p = parse(text, toLocal(S.nowTs(), tz))
  if (!p.dt) return send(chat, '🤔 Не понял срок. Например: <i>пт 15:00</i>, <i>25.12 9:30</i>, <i>завтра в 11</i> — или выбери кнопку выше.')
  const x = st.items[st.i]
  x.due = toTs(p.dt, tz)
  if (p.repeat) x.rep = p.repeat
  if (st.mid) await edit(chat, st.mid, stepText({ ...st, step: 'done' }, user).trimEnd())
  return advance(user, chat, st.mid, st, true)
}
