// Будильник Notifyyy на Cloudflare Workers (Cron Trigger, каждую минуту).
// Берёт загруженный в Telegram Serverless код и выполняет endpoints/tick:
// бот рассылает наступившие напоминания и утренние/вечерние сводки.
//
// Настройка в панели Cloudflare:
//   1) Variables and Secrets → Secret  TGCLOUD_TOKEN = токен из BotFather → Serverless → CLI Access
//   2) Triggers → Cron Triggers → "* * * * *"
const API = 'https://cloud.telegram.org'

async function call(token, method, path, body) {
  const appId = token.split(':')[0]
  const res = await fetch(`${API}/${appId}/manage${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) throw new Error(`${path}: HTTP ${res.status} ${data.description || ''}`.trim())
  return data.result
}

export async function tick(env) {
  const token = (env.TGCLOUD_TOKEN || '').trim()
  if (!/^app\d+:.+/.test(token)) throw new Error('Секрет TGCLOUD_TOKEN не задан или в неверном формате')
  const { canonical_modules: sources, revision } = await call(token, 'GET', '/get')
  if (!sources || !sources['endpoints/tick']) throw new Error('В облаке нет endpoints/tick — выполните tgcloud push')
  const run = await call(token, 'POST', '/run', {
    module: 'endpoints/tick', sources, args: {}, ctx: { initData: { user: { id: 0 } } },
  })
  return { revision, ...run.result }
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(tick(env).then((r) => console.log('tick', JSON.stringify(r))))
  },
  async fetch() {
    return new Response('Notifyyy: будильник работает по расписанию (Cron Trigger).', { headers: { 'content-type': 'text/plain; charset=utf-8' } })
  },
}
