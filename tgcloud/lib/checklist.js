// Подзадачи (чек-лист) задачи. Хранятся в tasks.checklist как JSON: [{ t: 'текст', d: 0|1 }].
export const CK_MAX = 30
export const CK_LEN = 120

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, CK_LEN)

export function getChecklist(t) {
  let a = []
  try { a = t && t.checklist ? JSON.parse(t.checklist) : [] } catch { a = [] }
  if (!Array.isArray(a)) return []
  return a.map((x) => (typeof x === 'string' ? { t: clean(x), d: 0 } : { t: clean(x?.t), d: x?.d ? 1 : 0 }))
    .filter((x) => x.t).slice(0, CK_MAX)
}

/** Нормализует список из Mini App / разбора текста. Пустой список → null (поле очищается). */
export function encodeChecklist(items) {
  const a = (Array.isArray(items) ? items : []).map((x) => (typeof x === 'string' ? { t: clean(x), d: 0 } : { t: clean(x?.t), d: x?.d ? 1 : 0 }))
    .filter((x) => x.t).slice(0, CK_MAX)
  return a.length ? JSON.stringify(a) : null
}

export function ckProgress(items) {
  return { done: items.filter((x) => x.d).length, total: items.length }
}

/** Строки «каждый пункт с новой строки» → тексты подзадач (без маркеров и нумерации). */
export function splitLines(text) {
  return String(text || '').split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-•*–—▪◦·☐☑️✅✔️]+|\d{1,2}\s*[.)])\s*/u, '').trim())
    .filter(Boolean)
}
