// POST /api/taskLog — ход работы по задаче: { id, add?: 'текст', del?: id записи } → { items, task }.
import { taskLogOp } from '../lib/webapi.js'

export default async function (input, ctx) {
  return taskLogOp(input, ctx)
}
