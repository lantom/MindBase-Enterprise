import type { MessagingGateway } from './gateway.js'
import type { DatabaseQueries, InboundMessage, User, ParsedCommand, ChatHandler, ProtocolHandler } from '../types.js'
import { logger } from '../logger.js'

// Command regex: /command subcommand arg1 arg2 --key=val
const COMMAND_REGEX = /^\/([a-z_]+)(?:\s+([a-z_]+))?(?:\s+(.*))?$/i
const OPTION_REGEX = /--([a-z_]+)=([^\s]+)/g

export class MessageRouter {
  constructor(
    private gateway: MessagingGateway,
    private chatHandler: ChatHandler,
    private protocolHandler: ProtocolHandler,
    private db: DatabaseQueries
  ) {}

  async handleMessage(msg: InboundMessage): Promise<void> {
    try {
      // 1. Resolve user
      const user = await this.resolveUser(msg)

      // 2. Parse command
      const text = msg.text ?? ''
      const command = this.parseCommand(text)

      if (command) {
        // 3. Route to protocol handler for commands
        const response = await this.protocolHandler.handleCommand(command, msg, user)
        await this.gateway.sendMessage(response)
        return
      }

      // 4. Show typing indicator
      await this.gateway.sendTypingIndicator(msg.chatId).catch(() => {})

      // 5. Route to chat handler
      const response = await this.chatHandler.handle(msg, user)
      await this.gateway.sendMessage(response)

      // 6. Update session
      await this.db.sessions.upsert(user.id, msg.id).catch(() => {})

    } catch (err) {
      logger.error({ err, chatId: msg.chatId }, 'Message routing error')
      await this.gateway.sendMessage({
        chatId: msg.chatId,
        text: '⚠️ An error occurred. Please try again.',
      }).catch(() => {})
    }
  }

  private async resolveUser(msg: InboundMessage): Promise<User> {
    const existing = await this.db.users.getByPlatformId(msg.userId)
    if (existing) return existing

    const id = await this.db.users.upsert({
      platformId: msg.userId,
      platform: msg.platform as User['platform'],
      role: 'user',
      displayName: msg.userId,
    })
    return {
      id,
      platformId: msg.userId,
      platform: msg.platform as User['platform'],
      role: 'user',
      displayName: msg.userId,
      language: 'en',
      voiceMode: false,
      createdAt: new Date(),
      lastActiveAt: new Date(),
    }
  }

  private parseCommand(text: string): ParsedCommand | null {
    const match = text.match(COMMAND_REGEX)
    if (!match) return null

    const command = match[1].toLowerCase()
    const subcommand = match[2]?.toLowerCase()
    const rest = match[3] ?? ''

    const options: Record<string, string> = {}
    // Reset lastIndex before using OPTION_REGEX in a loop (it's module-level with /g flag)
    const optionRegex = /--([a-z_]+)=([^\s]+)/g
    let optMatch: RegExpExecArray | null
    while ((optMatch = optionRegex.exec(rest)) !== null) {
      options[optMatch[1]] = optMatch[2]
    }

    const args = rest.replace(/--([a-z_]+)=([^\s]+)/g, '').split(/\s+/).filter(Boolean)

    return { command, subcommand, args, options }
  }
}
