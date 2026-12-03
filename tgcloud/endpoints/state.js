// POST /api/state — всё, что нужно Mini App: задачи, история, статистика, настройки.
import { buildState, userFromCtx } from '../lib/webapi.js'

export default async function (input, ctx) {
  return buildState(await userFromCtx(ctx))
}
