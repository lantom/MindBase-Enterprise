import type { DatabaseQueries, User } from '../types.js'
import { logger } from '../logger.js'

type Platform = User['platform']
type Role = User['role']

const ROLE_HIERARCHY: Record<Role, number> = {
  admin: 3,
  user: 2,
  viewer: 1,
}

export class UserService {
  private firstUserBootstrapped = false

  constructor(private db: DatabaseQueries) {}

  async resolveUser(platformId: string, platform: Platform, displayName?: string): Promise<User> {
    const existing = await this.db.users.getByPlatformId(platformId)
    if (existing) {
      // Update last_active_at by upserting
      await this.db.users.upsert({ platformId, platform, displayName: displayName ?? existing.displayName })
      return { ...existing, lastActiveAt: new Date() }
    }

    // First user in this process instance becomes admin
    const role: Role = this.firstUserBootstrapped ? 'user' : 'admin'
    if (!this.firstUserBootstrapped) {
      this.firstUserBootstrapped = true
    }

    const id = await this.db.users.upsert({
      platformId,
      platform,
      role,
      displayName: displayName ?? platformId,
      language: 'en',
      voiceMode: false,
    })

    logger.info({ userId: id, platformId, platform, role }, 'New user created')

    return {
      id,
      platformId,
      platform,
      role,
      displayName: displayName ?? platformId,
      language: 'en',
      voiceMode: false,
      createdAt: new Date(),
      lastActiveAt: new Date(),
    }
  }

  hasRole(user: User, requiredRole: Role): boolean {
    return ROLE_HIERARCHY[user.role] >= ROLE_HIERARCHY[requiredRole]
  }

  async bootstrapFirstUser(platformId: string, platform: Platform, displayName: string): Promise<User> {
    if (this.firstUserBootstrapped) throw new Error('Admin already bootstrapped')
    this.firstUserBootstrapped = true
    const id = await this.db.users.upsert({ platformId, platform, role: 'admin', displayName })
    logger.info({ platformId, platform }, 'First user bootstrapped as admin')
    return {
      id, platformId, platform, role: 'admin', displayName,
      language: 'en', voiceMode: false, createdAt: new Date(), lastActiveAt: new Date(),
    }
  }
}
