// Обёртки над Bot API.
import { api } from 'sdk'

export async function send(chatId, text, replyMarkup) {
  return api.sendMessage({
    chat_id: chatId, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  })
}

/** Редактирует сообщение; если нельзя — отправляет новое. */
export async function edit(chatId, messageId, text, replyMarkup) {
  try {
    return await api.editMessageText({
      chat_id: chatId, message_id: messageId, text, parse_mode: 'HTML',
      link_preview_options: { is_disabled: true }, reply_markup: replyMarkup || { inline_keyboard: [] },
    })
  } catch (e) {
    if (String(e.description || e.message).includes('not modified')) return null
    return send(chatId, text, replyMarkup)
  }
}

export async function del(chatId, messageId) {
  if (!messageId) return
  try { await api.deleteMessage({ chat_id: chatId, message_id: messageId }) } catch { /* уже удалено или старше 48 ч */ }
}

export async function answer(callbackId, text, alert = false) {
  try { await api.answerCallbackQuery({ callback_query_id: callbackId, ...(text ? { text, show_alert: alert } : {}) }) } catch { /* устарел */ }
}
