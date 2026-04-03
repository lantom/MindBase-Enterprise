import type { FastifyRequest, FastifyReply } from 'fastify'
import type { AppConfig } from '../../config.js'
import { logger } from '../../logger.js'

/**
 * Entra ID authentication middleware — STUB.
 *
 * When ENTRA_AUTH_ENABLED=false (default on-prem):
 *   - Pass-through. Sets request.entraUser = { id: 'local-admin', role: 'admin' }.
 *
 * When ENTRA_AUTH_ENABLED=true:
 *   - Validates Azure AD Bearer token (requires ENTRA_TENANT_ID + ENTRA_CLIENT_ID).
 *   - TODO: implement full JWT validation when cloud deployment is needed.
 */
export function createEntraAuthMiddleware(config: AppConfig) {
  return async function entraAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    if (!config.entraAuthEnabled) {
      // On-prem: inject local admin identity, no token required
      ;(request as FastifyRequest & { entraUser: EntraUser }).entraUser = {
        id: 'local-admin',
        displayName: 'Local Admin',
        role: 'admin',
        tenantId: 'on-prem',
      }
      return
    }

    // Cloud stub: extract Bearer token from Authorization header
    const authHeader = request.headers['authorization']
    if (!authHeader?.startsWith('Bearer ')) {
      logger.warn({ url: request.url }, 'entra_auth_missing_token')
      return reply.code(401).send({ error: 'Missing Bearer token' })
    }

    // TODO: validate JWT against Entra ID JWKS endpoint
    // For now: stub accepts any token and injects placeholder user
    logger.warn({ url: request.url }, 'entra_auth_stub_enabled')
    ;(request as FastifyRequest & { entraUser: EntraUser }).entraUser = {
      id: 'stub-user',
      displayName: 'Stub User',
      role: 'viewer',
      tenantId: config.entraTenantId || 'unknown',
    }
  }
}

export interface EntraUser {
  id: string
  displayName: string
  role: 'admin' | 'viewer' | 'operator'
  tenantId: string
}
