import type { InboundMessage, OutboundMessage, CallbackQuery } from '../types.js'

/**
 * MessagingGateway — implemented per-platform (Telegram, Teams, Slack, Webhook).
 * This interface is consumed by the scheduler and other modules.
 */
export interface MessagingGateway {
  readonly platform: string
  start(): Promise<void>
  stop(): Promise<void>
  onMessage(handler: (msg: InboundMessage) => Promise<void>): void
  onCallback?(handler: (callback: CallbackQuery) => Promise<void>): void
  sendMessage(msg: OutboundMessage): Promise<string>
  sendTypingIndicator(chatId: string): Promise<void>
  editMessage?(chatId: string, messageId: string, text: string): Promise<void>
}
