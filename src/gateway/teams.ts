import type { MessagingGateway } from './gateway.js'
import type { InboundMessage, OutboundMessage } from '../types.js'
import { logger } from '../logger.js'

export interface TeamsConfig {
  appId: string
  appPassword: string
  entraTenantId?: string
  entraClientId?: string
}

// Teams adapter — botbuilder is optional
export class TeamsGateway implements MessagingGateway {
  readonly platform = 'teams'
  private messageHandler?: (msg: InboundMessage) => Promise<void>
  private adapter: unknown = null

  constructor(private config: TeamsConfig) {}

  async start(): Promise<void> {
    try {
      const { BotFrameworkAdapter } = await import('botbuilder')
      this.adapter = new BotFrameworkAdapter({
        appId: this.config.appId,
        appPassword: this.config.appPassword,
      })
      logger.info('Teams Bot Framework adapter initialized')
    } catch {
      logger.warn('botbuilder not available — Teams gateway in stub mode')
    }
  }

  async stop(): Promise<void> {}

  onMessage(handler: (msg: InboundMessage) => Promise<void>): void {
    this.messageHandler = handler
  }

  async sendMessage(msg: OutboundMessage): Promise<string> {
    logger.warn({ chatId: msg.chatId }, 'Teams sendMessage: not fully implemented without active conversation reference')
    return 'teams-msg-' + Date.now()
  }

  async sendTypingIndicator(_chatId: string): Promise<void> {
    // Teams handles typing indicators differently (per-activity)
  }

  // Handle incoming activity from Bot Framework webhook
  async handleActivity(req: unknown, res: unknown): Promise<void> {
    if (!this.adapter || !this.messageHandler) return
    try {
      const { BotFrameworkAdapter } = await import('botbuilder')
      const adapter = this.adapter as InstanceType<typeof BotFrameworkAdapter>
      await adapter.processActivity(
        req as Parameters<typeof adapter.processActivity>[0],
        res as Parameters<typeof adapter.processActivity>[1],
        async (context) => {
          if (context.activity.type === 'message') {
            const msg: InboundMessage = {
              id: context.activity.id ?? String(Date.now()),
              platform: 'teams',
              userId: context.activity.from?.id ?? '',
              chatId: context.activity.conversation?.id ?? '',
              text: context.activity.text,
              timestamp: new Date(context.activity.timestamp ?? Date.now()),
              raw: context.activity,
            }
            await this.messageHandler!(msg)
          }
        }
      )
    } catch (err) {
      logger.error({ err }, 'Teams activity processing error')
    }
  }
}
