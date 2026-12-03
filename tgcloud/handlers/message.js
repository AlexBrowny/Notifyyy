// Входящие сообщения. Платформа вызывает default export с объектом Message.
import { onMessage } from '../lib/bot.js'
import { opportunisticTick } from '../lib/tick.js'

export default async function (message, ctx) {
  await onMessage(message)
  await opportunisticTick()
}
