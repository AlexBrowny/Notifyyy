// Такт планировщика. Запускается будильником GitHub Actions командой
//   npx tgcloud run endpoints/tick '{}' --ctx '{ initData: { user: { id: 0 } } }'
// Из Mini App вызвать нельзя: у настоящих пользователей Telegram id никогда не равен 0.
import { EndpointError } from 'sdk'
import { tick } from '../lib/tick.js'

export default async function (input, ctx) {
  if (ctx?.initData?.user?.id !== 0) throw new EndpointError('Forbidden', { code: 'FORBIDDEN' })
  return tick()
}
