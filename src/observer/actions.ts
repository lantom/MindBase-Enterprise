import type { DatabaseQueries } from '../types.js'
import type { ObserverActionRule } from './types.js'
import { evaluateExpression } from '../protocol/expressions.js'
import { logger } from '../logger.js'

export class ObserverActions {
  constructor(
    private db: DatabaseQueries,
    private notifier: (channels: string[], message: string) => Promise<void>
  ) {}

  async checkThresholds(): Promise<void> {
    const rules = await this.getActiveRules()
    const observations = await this.db.observer.getNotes() as Array<{ metric_type?: string; value?: unknown }>

    for (const rule of rules) {
      if (this.isCoolingDown(rule)) continue

      const relevantObs = observations.filter(o =>
        (o as Record<string, unknown>).metric_type === rule.metricType || !rule.metricType
      )

      for (const obs of relevantObs) {
        try {
          const context = { value: (obs as Record<string, unknown>).value, obs }
          const triggered = Boolean(evaluateExpression(rule.condition, context))

          if (triggered) {
            await this.executeAction(rule, obs)
            // Update last_triggered in DB
            break // one trigger per rule per check
          }
        } catch (err) {
          logger.debug({ err, rule: rule.name }, 'Action rule evaluation error')
        }
      }
    }
  }

  async getActiveRules(): Promise<ObserverActionRule[]> {
    const rows = await this.db.observer.getActions() as Record<string, unknown>[]
    return rows.map(r => ({
      name: r.name as string,
      metricType: r.metric_type as string,
      condition: r.condition as string,
      actionType: r.action_type as ObserverActionRule['actionType'],
      channels: r.channels as string[] | undefined,
      messageTemplate: r.message_template as string | undefined,
      cooldownMinutes: r.cooldown_minutes as number,
      lastTriggered: r.last_triggered ? new Date(r.last_triggered as string) : undefined,
    }))
  }

  private isCoolingDown(rule: ObserverActionRule): boolean {
    if (!rule.lastTriggered) return false
    const cooldownMs = rule.cooldownMinutes * 60 * 1000
    return Date.now() - rule.lastTriggered.getTime() < cooldownMs
  }

  private async executeAction(rule: ObserverActionRule, obs: unknown): Promise<void> {
    const message = rule.messageTemplate
      ? rule.messageTemplate.replace('{{value}}', JSON.stringify((obs as Record<string, unknown>).value))
      : `Observer action triggered: ${rule.name}`

    switch (rule.actionType) {
      case 'notify':
        await this.notifier(rule.channels ?? [], message)
        break
      case 'log_note':
        await this.db.observer.createNote({
          scope: 'system', category: 'observer_action', content: message, severity: 'info'
        })
        break
      default:
        logger.warn({ actionType: rule.actionType }, 'Action type not handled in ObserverActions')
    }
    logger.info({ rule: rule.name, actionType: rule.actionType }, 'Observer action triggered')
  }
}
