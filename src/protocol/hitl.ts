import type { DatabaseQueries, HitlManager, HitlConfig } from '../types.js'
import type { MessagingGateway } from '../gateway/gateway.js'
import { logger } from '../logger.js'

export class HitlManagerImpl implements HitlManager {
  constructor(
    private db: DatabaseQueries,
    private gateway: MessagingGateway
  ) {}

  async createRequest(task: unknown, config: HitlConfig, outputSnapshot?: unknown): Promise<string> {
    const ticketRef = await this.db.hitl.generateTicketRef()
    const t = task as { id: string; processId: string }

    const timeoutAt = config.timeoutHours
      ? new Date(Date.now() + config.timeoutHours * 3600000)
      : undefined

    await this.db.hitl.create({
      task_id: t.id,
      process_id: t.processId,
      ticket_ref: ticketRef,
      type: config.type,
      channels: config.channels,
      message: config.message,
      required_role: config.roleRequired,
      min_approvals: config.minApprovals ?? 1,
      editable_fields: config.editableFields,
      present_data: config.presentData,
      input_schema: config.inputSchema,
      task_output_snapshot: outputSnapshot,
      timeout_at: timeoutAt,
    })

    // Send notification to channels
    for (const channel of config.channels) {
      await this.notifyChannel(channel, ticketRef, config.message)
    }

    logger.info({ ticketRef, type: config.type }, 'HITL request created')
    return ticketRef
  }

  async handleResponse(ticketRef: string, response: unknown, respondedBy: string): Promise<void> {
    const request = await this.db.hitl.getByTicket(ticketRef) as { id: string } | null
    if (!request) throw new Error(`HITL ticket not found: ${ticketRef}`)

    await this.db.hitl.updateResponse(request.id, response, 'approved', respondedBy)
    logger.info({ ticketRef, respondedBy }, 'HITL response recorded')
  }

  async checkTimeouts(): Promise<void> {
    const timedOut = await this.db.hitl.getTimedOut() as Array<{ id: string; ticket_ref: string; hitl_config: HitlConfig }>
    for (const request of timedOut) {
      const onTimeout = (request.hitl_config as HitlConfig)?.onTimeout ?? 'pause'
      await this.db.hitl.updateResponse(request.id, { timeout: true, onTimeout }, 'timeout', 'system')
      logger.warn({ ticketRef: request.ticket_ref, onTimeout }, 'HITL request timed out')
    }
  }

  async delegateTicket(ticketRef: string, delegateTo: string): Promise<void> {
    const request = await this.db.hitl.getByTicket(ticketRef) as { id: string } | null
    if (!request) throw new Error(`HITL ticket not found: ${ticketRef}`)
    await this.db.hitl.updateResponse(request.id, { delegated: true, delegateTo }, 'delegated', delegateTo)
    logger.info({ ticketRef, delegateTo }, 'HITL ticket delegated')
  }

  private async notifyChannel(channel: string, ticketRef: string, message: string): Promise<void> {
    try {
      const notificationText = `🔔 **Action Required** — Ticket ${ticketRef}\n\n${message}\n\nReply with /approve ${ticketRef} or /reject ${ticketRef}`
      await this.gateway.sendMessage({ chatId: channel, text: notificationText })
    } catch (err) {
      logger.error({ err, channel, ticketRef }, 'Failed to notify HITL channel')
    }
  }
}
