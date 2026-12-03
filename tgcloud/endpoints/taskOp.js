// POST /api/taskOp — действие с задачей: done, reopen, skip, snooze, delete, update.
import { taskOp } from '../lib/webapi.js'

export default async function (input, ctx) {
  return taskOp(input, ctx)
}
