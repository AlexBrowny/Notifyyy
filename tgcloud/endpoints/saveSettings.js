// POST /api/saveSettings — настройки из Mini App.
import { saveSettings } from '../lib/webapi.js'

export default async function (input, ctx) {
  return saveSettings(input, ctx)
}
