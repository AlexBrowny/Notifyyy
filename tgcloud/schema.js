// Схема базы данных Notifyyy. Миграции применяются командой `npx tgcloud migrate`.
// Все моменты времени — UNIX-время (UTC, секунды).
import { table, integer, text, index } from 'sdk/db'

export const users = table('users', {
  userId: integer('user_id').primaryKey(),
  chatId: integer('chat_id').notNull(),
  name: text('name'),
  tz: text('tz').notNull().default('Asia/Tashkent'),
  morning: text('morning').default('09:00'),
  evening: text('evening').default('21:00'),
  quietStart: text('quiet_start').default('23:00'),
  quietEnd: text('quiet_end').default('08:00'),
  accent: text('accent').default('forest'),
  weekStart: integer('week_start').default(1),
  lastMorning: text('last_morning'),
  lastEvening: text('last_evening'),
  active: integer('active').default(1),
  state: text('state'), // JSON: шаг диалога (создание задачи, ввод настроек)
  createdAt: integer('created_at'),
})

export const tasks = table('tasks', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('user_id').notNull(),
  title: text('title').notNull(),
  note: text('note'),
  dueAt: integer('due_at'),
  priority: integer('priority').default(2),
  repeat: text('repeat').default('none'),
  nagMinutes: integer('nag_minutes').default(30),
  nextRemindAt: integer('next_remind_at'),
  remindCount: integer('remind_count').default(0),
  lastMsgId: integer('last_msg_id'),
  status: text('status').default('active'),
  stage: text('stage').default('todo'),
  createdAt: integer('created_at'),
  doneAt: integer('done_at'),
  checklist: text('checklist'), // JSON: [{ t: 'подзадача', d: 0|1 }]
}, (t) => ({
  remindIdx: index('idx_tasks_remind').on(t.status, t.nextRemindAt),
  userIdx: index('idx_tasks_user').on(t.userId, t.status),
}))

export const completions = table('completions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  taskId: integer('task_id'),
  userId: integer('user_id').notNull(),
  title: text('title'),
  priority: integer('priority').default(2),
  dueAt: integer('due_at'),
  doneAt: integer('done_at').notNull(),
  onTime: integer('on_time').default(1),
}, (t) => ({
  userIdx: index('idx_compl_user').on(t.userId, t.doneAt),
}))

// Служебные значения: например, время последних тактов планировщика (для проверки будильника).
export const meta = table('meta', {
  key: text('key').primaryKey(),
  value: text('value'),
})

// Ход работы по задаче: лента заметок («позвонил в IT Park, ждут документы до пятницы»).
export const taskLog = table('task_log', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  taskId: integer('task_id').notNull(),
  userId: integer('user_id').notNull(),
  text: text('text').notNull(),
  createdAt: integer('created_at').notNull(),
}, (t) => ({
  taskIdx: index('idx_log_task').on(t.taskId, t.id),
}))
