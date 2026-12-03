// Имитация SDK Telegram Serverless для локальных тестов: SQLite (node:sqlite) + фейковый Bot API.
import { DatabaseSync } from 'node:sqlite'

export const sqlite = new DatabaseSync(':memory:')

function norm(params) {
  const o = {}
  for (const [k, v] of Object.entries(params || {})) o[k.replace(/^:/, '')] = typeof v === 'boolean' ? (v ? 1 : 0) : v
  return o
}
const plain = (r) => (r ? { ...r } : null)

export const db = {
  async all(q, p) { return sqlite.prepare(q).all(norm(p)).map(plain) },
  async get(q, p) { return plain(sqlite.prepare(q).get(norm(p))) },
  async run(q, p) {
    const r = sqlite.prepare(q).run(norm(p))
    return { rowsAffected: Number(r.changes), lastInsertRowid: Number(r.lastInsertRowid), rows: [] }
  },
}

export class BotApiError extends Error {
  constructor(method, code, description) { super(description); this.method = method; this.code = code; this.description = description }
}
export class EndpointError extends Error {
  constructor(description, parameters = {}) { super(description); this.description = description; this.parameters = parameters }
}

export const calls = []
let mid = 1000
export const failures = new Map() // chat_id -> code
export const api = new Proxy({}, {
  get(_, method) {
    return async (params = {}) => {
      calls.push({ method, ...params })
      if (failures.has(params.chat_id)) throw new BotApiError(method, failures.get(params.chat_id), 'Forbidden: bot was blocked by the user')
      if (method === 'sendMessage') return { message_id: ++mid, chat: { id: params.chat_id }, text: params.text }
      if (method === 'editMessageText') return { message_id: params.message_id, chat: { id: params.chat_id }, text: params.text }
      return true
    }
  },
})
export const fetch = globalThis.fetch
export class InputFile {}
