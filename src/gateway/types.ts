// Gateway-specific internal types
export interface TelegramUpdate {
  update_id: number
  message?: TelegramMessage
  callback_query?: TelegramCallbackQuery
}

export interface TelegramMessage {
  message_id: number
  from?: { id: number; first_name: string; username?: string; language_code?: string }
  chat: { id: number; type: string }
  text?: string
  voice?: { file_id: string; duration: number }
  photo?: Array<{ file_id: string }>
  document?: { file_id: string; mime_type: string; file_name: string }
  date: number
  reply_to_message?: { message_id: number }
}

export interface TelegramCallbackQuery {
  id: string
  from: { id: number; first_name: string }
  message?: { message_id: number; chat: { id: number } }
  data?: string
}
