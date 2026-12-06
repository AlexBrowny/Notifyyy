# Notifyyy — бот-контролёр дел на Telegram Serverless

Телеграм-бот, который **напоминает о задаче снова и снова, пока ты не нажмёшь «✅ Сделано»**,
и Mini App с дашбордом, канбаном, календарём и аналитикой.

Работает целиком внутри Telegram Serverless: без своего сервера, VPS и `.env`.

![Дашборд](docs/dashboard.png)

## Возможности

- **Быстрое добавление одним сообщением**: «Оплатить интернет завтра в 10:00», «Позвонить врачу через 2 часа»,
  «Спортзал каждый день в 7 утра», «Отчёт в пятницу в 18», «25.12 15:00».
- **Настойчивые напоминания**. Повтор зависит от важности: 🔴 каждые 15 мин, 🟡 каждые 30 мин, 🟢 каждые 2 часа.
  Частоту можно настроить. Старое напоминание удаляется, чтобы чат не засорялся.
- Кнопки в напоминании: ✅ Сделано · 😴 15 мин / 1 час / 3 часа · 🌅 Завтра утром · ⏭ Пропустить (для повторяющихся).
- **Повторы**: каждый день, по будням, каждую неделю, каждый месяц.
- **☀️ Утренний план и 🌙 вечерние итоги**. В итогах можно отметить сделанное или перенести всё на завтра.
- **🔕 Тихие часы**: ночью повторные напоминания не приходят.
- **Статистика**: серия дней подряд, процент задач в срок, график за неделю.
- **Mini App**: дашборд, канбан (К выполнению / В работе / Готово), календарь, аналитика, настройки
  (часовой пояс, акцент Forest / Ocean / Plum / Ember, начало недели).

## Как устроено

```
tgcloud/
  schema.js              таблицы users, tasks, completions
  handlers/message.js    сообщения боту
  handlers/callback_query.js  нажатия кнопок
  endpoints/state.js, createTask.js, taskOp.js, saveSettings.js   API для Mini App
  endpoints/tick.js      «такт»: рассылка напоминаний и сводок (только для будильника)
  lib/                   логика, тексты, клавиатуры, разбор дат
webapp/                  Mini App (публикуется на https://app<id>.tgcloud.ai/)
.github/workflows/tick.yml   будильник: каждые 5 минут запускает endpoints/tick
```

У Telegram Serverless нет встроенного таймера: код выполняется, только когда приходит сообщение
или Mini App вызывает endpoint. Поэтому напоминания будит **GitHub Actions**: раз в 5 минут он выполняет
`npx tgcloud run endpoints/tick`.

Кроме того, каждое действие пользователя попутно отправляет наступившие напоминания.
GitHub иногда опаздывает на несколько минут, так что напоминание может прийти с небольшой задержкой.

## Установка (можно с телефона)

1. **@BotFather** → твой бот → **Serverless** → включить.
2. Там же: **CLI Access** → **Access token** → скопировать токен вида `app123456:AbC…`.
   ⚠️ Никому не отправляй его в чат: он даёт полный доступ к боту.
3. Загрузить код и создать таблицы (с компьютера или из облачной сессии Claude Code):
   ```bash
   npm ci
   export TGCLOUD_TOKEN='app123456:…'
   mkdir -p .tgcloud
   npx tgcloud push
   npx tgcloud migrate
   ```
4. В `tgcloud/lib/config.js` вписать адрес Mini App `https://app123456.tgcloud.ai/` и снова выполнить `npx tgcloud push`.
   После этого у бота появится кнопка «Задачи».
5. **Будильник**. Нужен **публичный** репозиторий на GitHub: для них Actions бесплатны без лимита.
   В репозитории: **Settings → Secrets and variables → Actions → New repository secret**,
   имя `TGCLOUD_TOKEN`, значение — токен из шага 2.
   Проверить: **Actions → tick → Run workflow**.

> Расписание GitHub на практике срабатывало раз в 5–9 часов, поэтому основной будильник —
> Cloudflare (см. ниже), а workflow `tick` оставлен только для ручного запуска.

## Добавление задач со стороны (админ-инструмент)

`tools/admin/` — модули, которые не деплоятся, а выполняются разово через `tgcloud run`:

```bash
tools/admin.sh addTasks "{ tasks: [ { title: 'Сдать отчёт', due: '2026-12-08T18:00', priority: 1 },
                                    { title: 'Спортзал', when: 'по будням в 7 утра', priority: 2 } ] }"
tools/admin.sh addTasks "{ dryRun: true, tasks: [...] }"   # только проверить разбор
tools/admin.sh listTasks                                     # активные и выполненные за неделю
```

После добавления бот присылает сводку в Telegram. Приоритет: 1 — важно, 2 — обычно, 3 — не срочно.

## Точный будильник: Cloudflare Workers (рекомендуется)

GitHub запускает расписание нерегулярно: на практике раз в несколько часов. Cloudflare Cron Triggers
срабатывают каждую минуту и бесплатны. Воркер — один файл [`cloudflare/worker.js`](cloudflare/worker.js):

1. dash.cloudflare.com → **Workers & Pages → Create → Hello World** → имя `notifyyy-cron` → **Deploy**.
2. **Edit code** → заменить код содержимым `cloudflare/worker.js` → **Deploy**.
3. **Settings → Variables and Secrets → Add → Secret**: `TGCLOUD_TOKEN` = токен CLI Access.
4. **Settings → Trigger events → Add → Cron Triggers**: `* * * * *`.

Из командной строки: `cd cloudflare && npx wrangler deploy && npx wrangler secret put TGCLOUD_TOKEN`.

## Разработка

```bash
npm test       # тесты на имитации SDK (SQLite в памяти + фейковый Bot API)
npm run demo   # Mini App локально: http://localhost:8080
npm run tick   # один такт в облаке (нужен TGCLOUD_TOKEN)
```

| Задачи | Аналитика | Телефон |
|---|---|---|
| ![](docs/tasks.png) | ![](docs/analytics.png) | ![](docs/mobile.png) |
