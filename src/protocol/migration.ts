import type { DatabaseQueries } from '../types.js'
import type { ProtocolTemplate } from './types.js'
import { logger } from '../logger.js'

export class MigrationManager {
  constructor(private db: DatabaseQueries) {}

  async migrateProcess(processId: string, newTemplate: ProtocolTemplate): Promise<string> {
    const oldProcess = await this.db.processes.get(processId) as {
      id: string; protocol_id: string; inputs: unknown; status: string
    }

    if (!newTemplate.migrationFrom) {
      throw new Error('New template does not have a migrationFrom spec')
    }

    const migration = newTemplate.migrationFrom
    const oldTasks = await this.db.tasks.getByProcess(processId) as Array<{
      task_path: string; output: unknown; status: string
    }>

    // Create new process
    const newProcessId = await this.db.processes.create({
      protocol_id: newTemplate.protocolId,
      protocol_version: newTemplate.version,
      name: newTemplate.name,
      inputs: oldProcess.inputs,
      status: 'running',
      started_by: 'migration',
      migrated_from_id: processId,
    })

    // Map old task outputs to new tasks
    for (const newNode of newTemplate.nodes) {
      const migrationRule = migration.taskMapping[newNode.id]
      if (!migrationRule) continue

      const oldTask = migrationRule.from
        ? oldTasks.find(t => t.task_path === migrationRule.from)
        : null

      if (oldTask && migrationRule.outputCompatible && !migrationRule.requiresRerun) {
        // Copy output from old task
        await this.db.tasks.create({
          process_id: newProcessId,
          task_path: newNode.id,
          node_type: newNode.type,
          name: newNode.name,
          status: 'completed',
          output: oldTask.output,
        })
      }
      // Tasks not mapped or requiresRerun will be created fresh by the engine
    }

    logger.info({ oldProcessId: processId, newProcessId }, 'Process migrated to new template version')
    return newProcessId
  }
}
