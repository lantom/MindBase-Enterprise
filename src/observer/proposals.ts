import type { Client } from 'pg'
import type { DatabaseQueries, HitlManager, ObserverProposal } from '../types.js'
import { logger } from '../logger.js'

export class ProposalManager {
  constructor(
    private db: DatabaseQueries,
    private hitlManager: HitlManager
  ) {}

  async submit(proposal: ObserverProposal): Promise<string> {
    const ticketRef = await this.hitlManager.createRequest(
      { id: proposal.id, processId: 'observer' },
      {
        type: 'approval',
        channels: ['admin'],
        message: `Observer Proposal: ${proposal.description}\n\nEvidence: ${JSON.stringify(proposal.evidence, null, 2)}\n\nProposed change: ${JSON.stringify(proposal.proposedChange, null, 2)}`,
        roleRequired: 'admin',
        onTimeout: 'pause',
      }
    )
    logger.info({ proposalId: proposal.id, ticketRef }, 'Proposal submitted for approval')
    return ticketRef
  }

  async onApproved(proposalId: string, approvedBy: string): Promise<void> {
    await this.db.observer.updateProposal(proposalId, 'approved', approvedBy)
    logger.info({ proposalId, approvedBy }, 'Proposal approved')
  }

  async onRejected(proposalId: string, _reason?: string): Promise<void> {
    await this.db.observer.updateProposal(proposalId, 'rejected')
    logger.info({ proposalId }, 'Proposal rejected')
  }

  async getPending(): Promise<ObserverProposal[]> {
    return this.db.observer.getPendingProposals() as Promise<ObserverProposal[]>
  }

  async startListening(notifyClient: Client): Promise<void> {
    await notifyClient.query('LISTEN proposal_status_changed')
    notifyClient.on('notification', async (msg) => {
      if (msg.channel !== 'proposal_status_changed') return
      try {
        const payload = JSON.parse(msg.payload ?? '{}') as { proposalId: string; newStatus: string; approvedBy: string }
        if (payload.newStatus === 'approved') {
          await this.onApproved(payload.proposalId, payload.approvedBy)
        } else if (payload.newStatus === 'rejected') {
          await this.onRejected(payload.proposalId)
        }
      } catch (err) {
        logger.error({ err }, 'Error handling proposal notification')
      }
    })
  }
}
