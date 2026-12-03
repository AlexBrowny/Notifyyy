// Нажатия inline-кнопок. Платформа вызывает default export с объектом CallbackQuery.
import { onCallback } from '../lib/bot.js'
import { opportunisticTick } from '../lib/tick.js'

export default async function (callbackQuery, ctx) {
  await onCallback(callbackQuery)
  await opportunisticTick()
}
