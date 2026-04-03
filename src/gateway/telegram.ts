import type { MessagingGateway } from './gateway.js'
import type { InboundMessage, OutboundMessage, CallbackQuery } from '../types.js'
import type { TelegramUpdate, TelegramMessage } from './types.js'
import { logger } from '../logger.js'

const TELEGRAM_API = 'https://api.telegram.org'
const MAX_MESSAGE_LENGTH = 4096

export class TelegramGateway implements MessagingGateway {
  readonly platform = 'telegram'
  private messageHandler?: (msg: InboundMessage) => Promise<void>
  private callbackHandler?: (cb: CallbackQuery) => Promise<void>
  private typingIntervals = new Map<string, ReturnType<typeof setInterval>>()

  constructor(
    private token: string,
    private webhookUrl: string
  ) {}

  private async apiCall(method: string, body: unknown): Promise<unknown> {
    const response = await fetch(`${TELEGRAM_API}/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = await response.json() as { ok: boolean; result?: unknown; description?: string }
    if (!data.ok) throw new Error(`Telegram API error: ${data.description}`)
    return data.result
  }

  async start(): Promise<void> {
    if (this.webhookUrl) {
      await this.apiCall('setWebhook', { url: this.webhookUrl })
      logger.info({ webhookUrl: this.webhookUrl }, 'Telegram webhook set')
    }
  }

  async stop(): Promise<void> {
    await this.apiCall('deleteWebhook', {})
    for (const [, interval] of this.typingIntervals) clearInterval(interval)
    this.typingIntervals.clear()
  }

  onMessage(handler: (msg: InboundMessage) => Promise<void>): void {
    this.messageHandler = handler
  }

  onCallback(handler: (cb: CallbackQuery) => Promise<void>): void {
    this.callbackHandler = handler
  }

  async handleUpdate(update: TelegramUpdate): Promise<void> {
    if (update.callback_query) {
      const cq = update.callback_query
      if (this.callbackHandler) {
        await this.callbackHandler({
          id: cq.id,
          chatId: String(cq.message?.chat.id ?? ''),
          userId: String(cq.from.id),
          data: cq.data ?? '',
          messageId: String(cq.message?.message_id ?? ''),
        })
      }
      // Answer callback query to remove loading state
      await this.apiCall('answerCallbackQuery', { callback_query_id: cq.id }).catch(() => {})
      return
    }

    if (!update.message || !this.messageHandler) return
    const msg = this.convertMessage(update.message)
    if (msg) await this.messageHandler(msg)
  }

  private convertMessage(m: TelegramMessage): InboundMessage | null {
    if (!m.text && !m.voice && !m.photo && !m.document) return null
    return {
      id: String(m.message_id),
      platform: 'telegram',
      userId: String(m.from?.id ?? ''),
      chatId: String(m.chat.id),
      text: m.text,
      mediaType: m.voice ? 'voice' : m.photo ? 'photo' : m.document ? 'document' : undefined,
      mediaUrl: undefined, // File URLs fetched on demand
      replyToMessageId: m.reply_to_message ? String(m.reply_to_message.message_id) : undefined,
      timestamp: new Date(m.date * 1000),
      raw: m,
    }
  }

  async sendMessage(msg: OutboundMessage): Promise<string> {
    this.stopTyping(msg.chatId)

    const text = msg.text ?? ''
    const chunks = this.splitMessage(text)

    let lastMessageId = ''
    for (let i = 0; i < chunks.length; i++) {
      const isLast = i === chunks.length - 1
      const body: Record<string, unknown> = {
        chat_id: msg.chatId,
        text: chunks[i],
        parse_mode: 'MarkdownV2',
      }
      if (msg.replyToMessageId && i === 0) body.reply_to_message_id = msg.replyToMessageId
      if (isLast && msg.inlineKeyboard) {
        body.reply_markup = {
          inline_keyboard: msg.inlineKeyboard.map(row =>
            row.map(btn => ({ text: btn.text, callback_data: btn.callbackData }))
          ),
        }
      }
      const result = await this.apiCall('sendMessage', body) as { message_id: number }
      lastMessageId = String(result.message_id)
    }
    return lastMessageId
  }

  async sendTypingIndicator(chatId: string): Promise<void> {
    const send = (): void => {
      this.apiCall('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {})
    }
    send()
    // Refresh every 4 seconds
    if (!this.typingIntervals.has(chatId)) {
      const interval = setInterval(send, 4000)
      this.typingIntervals.set(chatId, interval)
    }
  }

  async editMessage(chatId: string, messageId: string, text: string): Promise<void> {
    const escaped = escapeMarkdownV2(text)
    await this.apiCall('editMessageText', {
      chat_id: chatId,
      message_id: Number(messageId),
      text: escaped,
      parse_mode: 'MarkdownV2',
    })
  }

  private stopTyping(chatId: string): void {
    const interval = this.typingIntervals.get(chatId)
    if (interval) {
      clearInterval(interval)
      this.typingIntervals.delete(chatId)
    }
  }

  private splitMessage(text: string): string[] {
    const escaped = escapeMarkdownV2(text)
    if (escaped.length <= MAX_MESSAGE_LENGTH) return [escaped]
    const chunks: string[] = []
    let remaining = escaped
    while (remaining.length > 0) {
      chunks.push(remaining.slice(0, MAX_MESSAGE_LENGTH))
      remaining = remaining.slice(MAX_MESSAGE_LENGTH)
    }
    return chunks
  }
}

function escapeMarkdownV2(text: string): string {
  // Escape special MarkdownV2 characters
  return text.replace(/[_*[\]()~`>#+=|{}.!\\-]/g, '\\$&')
}
