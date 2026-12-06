// Такт планировщика. Запускается будильником Cloudflare (cloudflare/worker.js) каждую минуту,
// вручную — командой  npx tgcloud run endpoints/tick '{}' --ctx '{ initData: { user: { id: 0 } } }'
// Из Mini App вызвать нельзя: у настоящих пользователей Telegram id никогда не равен 0.
import { EndpointError } from 'sdk'
import { backupTick, tick } from '../lib/tick.js'

export default async function (input, ctx) {
  if (ctx?.initData?.user?.id !== 0) throw new EndpointError('Forbidden', { code: 'FORBIDDEN' })
  // { watchdog: true } — запасная проверка из GitHub: такт только если основной будильник молчит
  return input?.watchdog ? backupTick() : tick()
}
