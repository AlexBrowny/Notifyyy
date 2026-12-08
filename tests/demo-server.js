// Локальное демо Mini App на имитации SDK: npm run demo → http://localhost:8080
// Отдаёт webapp/ и вызывает tgcloud/endpoints/<name>.js как POST /api/<name>.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sqlite } from './mock/sdk.js'
import * as schema from '../tgcloud/schema.js'
import * as S from '../tgcloud/lib/store.js'
import { completeTask, createTask } from '../tgcloud/lib/logic.js'
import { encodeChecklist } from '../tgcloud/lib/checklist.js'

for (const t of Object.values(schema)) for (const q of t.ddl) sqlite.exec(q)

const ROOT = fileURLToPath(new URL('../webapp/', import.meta.url))
const PORT = Number(process.env.PORT || 8080)
const ctx = { initData: { user: { id: 1, first_name: 'Алишер' } } }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png' }

async function seed() {
  const { user } = await S.ensureUser(1, 1, 'Алишер', 'Asia/Tashkent')
  const now = S.nowTs(), H = 3600, D = 86400
  const done = [
    ['Утренняя пробежка', 3, 13], ['Отправить счёт клиенту', 1, 12], ['Прочитать 20 страниц', 3, 11],
    ['Созвон с командой', 2, 10], ['Оплатить аренду', 1, 9], ['Разобрать почту', 3, 8], ['Код-ревью', 2, 7],
    ['Купить продукты', 3, 6], ['Подготовить презентацию', 1, 5], ['Спортзал', 2, 5], ['Позвонить родителям', 2, 4],
    ['Обновить резюме', 3, 3], ['Отчёт за неделю', 1, 2], ['Записаться к стоматологу', 2, 2], ['Помыть машину', 3, 1],
    ['Планирование спринта', 1, 1], ['Разминка', 3, 0], ['Ответить партнёрам', 2, 0],
  ]
  for (const [title, p, ago] of done) {
    for (let k = 0; k < (ago % 3 === 0 ? 2 : 1); k++) {
      const t = await createTask(user, { title, priority: p, dueAt: now - ago * D - 2 * H + k * H })
      await completeTask(t, user, now - ago * D - (ago % 4 === 0 ? -H : 3 * H) + k * H)
    }
  }
  const active = [
    ['Сдать квартальный отчёт', 1, 3 * H, 'none', 'doing'], ['Оплатить интернет', 1, -2 * H, 'none', 'todo'],
    ['Спортзал', 2, 8 * H, 'daily', 'todo'], ['Купить подарок маме', 2, 2 * D, 'none', 'todo'],
    ['Позвонить врачу', 2, 5 * H, 'none', 'doing'], ['Продлить страховку', 1, 4 * D, 'none', 'todo'],
    ['Планёрка', 3, D + 2 * H, 'weekly', 'todo'], ['Выучить 10 слов', 3, null, 'none', 'todo'],
  ]
  const CK = { 'Сдать квартальный отчёт': [{ t: 'Собрать цифры по продажам', d: 1 }, { t: 'Свести таблицу', d: 1 }, { t: 'Написать выводы', d: 0 }] }
  for (const [title, p, off, repeat, stage] of active) {
    await createTask(user, { title, priority: p, dueAt: off == null ? null : now + off, repeat, stage, checklist: encodeChecklist(CK[title]) })
  }
  const doctor = (await S.activeTasks(user.user_id)).find((t) => t.title === 'Позвонить врачу')
  if (doctor) {
    await S.addLog(doctor.id, user.user_id, 'Позвонил в регистратуру — запись только через сайт https://med.example.uz/booking')
    await S.addLog(doctor.id, user.user_id, 'Записался на пятницу, нужно взять анализы')
  }
  // DEMO_NO_TICK=1 — показать плашку «будильник не работает»
  if (!process.env.DEMO_NO_TICK) await S.recordTick(now)
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x')
    const m = /^\/api\/([A-Za-z_]\w*)$/.exec(url.pathname)
    if (m && req.method === 'POST') {
      let body = ''
      for await (const ch of req) body += ch
      const input = body ? JSON.parse(body) : {}
      try {
        const mod = await import(`../tgcloud/endpoints/${m[1]}.js`)
        const result = await mod.default(input, ctx)
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, result }))
      } catch (e) {
        const code = e.constructor?.name === 'EndpointError' ? 400 : 500
        res.writeHead(code, { 'Content-Type': 'application/json' })
          .end(JSON.stringify({ ok: false, description: e.description || e.message, parameters: e.parameters }))
      }
      return
    }
    const rel = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '') || 'index.html'
    if (rel.startsWith('..')) return res.writeHead(403).end()
    const data = await readFile(join(ROOT, rel))
    res.writeHead(200, { 'Content-Type': TYPES[extname(rel)] || 'application/octet-stream' }).end(data)
  } catch {
    res.writeHead(404).end('not found')
  }
})

await seed()
server.listen(PORT, () => console.log(`Demo: http://localhost:${PORT}`))
