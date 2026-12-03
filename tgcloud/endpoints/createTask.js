// POST /api/createTask — новая задача из Mini App.
import { createFromApp } from '../lib/webapi.js'

export default async function (input, ctx) {
  return createFromApp(input, ctx)
}
