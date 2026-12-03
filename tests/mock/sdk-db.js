// Мини-реализация DSL схемы: строит CREATE TABLE, чтобы проверить tgcloud/schema.js.
import { db } from './sdk.js'

class Col {
  constructor(type, name) { this.type = type; this.name = name; this.mods = [] }
  primaryKey(o) { this.mods.push('PRIMARY KEY' + (o?.autoIncrement ? ' AUTOINCREMENT' : '')); return this }
  notNull() { this.mods.push('NOT NULL'); return this }
  unique() { this.mods.push('UNIQUE'); return this }
  default(v) { this.mods.push('DEFAULT ' + (typeof v === 'string' ? `'${v}'` : v)); return this }
  references() { throw new Error('foreign keys are not supported') }
}
const col = (type) => (name) => new Col(type, name)
export const integer = col('INTEGER'), text = col('TEXT'), real = col('REAL')
export function index(name) { return { on: (...cols) => ({ name, cols }) } }
export function table(name, cols, extra) {
  const refs = {}
  for (const [k, c] of Object.entries(cols)) { c.name = c.name || k; refs[k] = c }
  const idx = extra ? Object.values(extra(refs)) : []
  const ddl = [`CREATE TABLE ${name} (${Object.values(cols).map((c) => [c.name, c.type, ...c.mods].join(' ')).join(', ')})`,
    ...idx.map((i) => `CREATE INDEX ${i.name} ON ${name} (${i.cols.map((c) => c.name).join(', ')})`)]
  return { __table: name, ddl }
}
export const sql = (s) => s
export default { ...db, table, integer, text, index }
