import type { MessagingGateway } from './gateway.js'
import type { InboundMessage, OutboundMessage } from '../types.js'
import { logger } from '../logger.js'

export class WebhookGateway implements MessagingGateway {
  readonly platform = 'webhook'
  private messageHandler?: (msg: InboundMessage) => Promise<void>
  private lastResponses = new Map<string, string>()

  constructor() {}

  async start(): Promise<void> {
    logger.info('Webhook gateway started')
  }

  async stop(): Promise<void> {}

  onMessage(handler: (msg: InboundMessage) => Promise<void>): void {
    this.messageHandler = handler
  }

  // Called by API route handler
  async handleIncoming(chatId: string, text: string, mediaUrl?: string): Promise<{ messageId: string; response: string }> {
    const messageId = 'wh-' + Date.now()
    if (!this.messageHandler) return { messageId, response: '' }

    const msg: InboundMessage = {
      id: messageId,
      platform: 'webhook',
      userId: chatId,
      chatId,
      text,
      mediaUrl,
      timestamp: new Date(),
      raw: { chatId, text, mediaUrl },
    }

    await this.messageHandler(msg)
    const response = this.lastResponses.get(chatId) ?? ''
    this.lastResponses.delete(chatId)
    return { messageId, response }
  }

  async sendMessage(msg: OutboundMessage): Promise<string> {
    this.lastResponses.set(msg.chatId, msg.text ?? '')
    return 'wh-out-' + Date.now()
  }

  async sendTypingIndicator(_chatId: string): Promise<void> {}
}
