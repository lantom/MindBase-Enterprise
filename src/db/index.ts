import type { DatabaseQueries } from '../types.js'
import type { Pool } from 'pg'
import * as usersQueries from './queries/users.js'
import * as sessionsQueries from './queries/sessions.js'
import { memoryStore } from './queries/memory.js'
import { documentStore } from './queries/documents.js'
import * as processesQueries from './queries/processes.js'
import * as tasksQueries from './queries/tasks.js'
import * as hitlQueries from './queries/hitl.js'
import * as agentsQueries from './queries/agents.js'
import * as auditQueries from './queries/audit.js'
import * as observerQueries from './queries/observer.js'
import * as schedulerQueries from './queries/scheduler.js'
import * as artifactsQueries from './queries/artifacts.js'
import * as healthQueries from './queries/health.js'

export function createDatabaseQueries(_pool: Pool): DatabaseQueries {
  return {
    users: {
      getByPlatformId: (platformId: string) => usersQueries.getByPlatformId(platformId, ''),
      upsert: usersQueries.upsert,
    },
    sessions: {
      get: sessionsQueries.get,
      upsert: sessionsQueries.upsert,
      delete: sessionsQueries.deleteSession,
    },
    memory: memoryStore,
    documents: documentStore,
    protocols: {
      get: processesQueries.getProtocol,
      list: processesQueries.listProtocols,
      save: processesQueries.saveProtocol,
    },
    processes: {
      create: processesQueries.create,
      get: processesQueries.get,
      updateStatus: processesQueries.updateStatus,
      list: processesQueries.list,
      getSlaStatus: processesQueries.getSlaStatus,
    },
    tasks: {
      create: tasksQueries.create,
      get: tasksQueries.get,
      getByPath: tasksQueries.getByPath,
      update: tasksQueries.update,
      getReady: tasksQueries.getReady,
      getByProcess: tasksQueries.getByProcess,
      getIndependentReady: tasksQueries.getIndependentReady,
    },
    dependencies: {
      create: tasksQueries.createDependency,
      areAllMet: tasksQueries.areAllDependenciesMet,
    },
    queue: {
      enqueue: tasksQueries.enqueue,
      dequeue: tasksQueries.dequeue,
      dequeueBatch: tasksQueries.dequeueBatch,
    },
    hitl: {
      create: hitlQueries.create,
      getByTicket: hitlQueries.getByTicket,
      updateResponse: hitlQueries.updateResponse,
      getTimedOut: hitlQueries.getTimedOut,
      generateTicketRef: hitlQueries.generateTicketRef,
    },
    agents: {
      get: agentsQueries.get,
      getLatestVersion: agentsQueries.getLatestVersion,
      list: agentsQueries.list,
      save: agentsQueries.save,
      updateStatus: agentsQueries.updateStatus,
    },
    audit: {
      logExecution: auditQueries.logExecution,
      logEvent: auditQueries.logEvent,
    },
    observer: {
      record: observerQueries.record,
      createNote: observerQueries.createNote,
      getNotes: observerQueries.getNotes,
      getActions: observerQueries.getActions,
      createProposal: observerQueries.createProposal,
      getProposal: observerQueries.getProposal,
      updateProposal: observerQueries.updateProposal,
      getPendingProposals: observerQueries.getPendingProposals,
      getProcessKpi: observerQueries.getProcessKpi,
      getAgentKpi: observerQueries.getAgentKpi,
    },
    scheduler: {
      getDue: schedulerQueries.getDue,
      updateNextRun: schedulerQueries.updateNextRun,
    },
    artifacts: {
      save: artifactsQueries.save,
      get: artifactsQueries.get,
    },
    health: {
      getProcess: healthQueries.getProcess,
      updateProcess: healthQueries.updateProcess,
    },
  }
}
