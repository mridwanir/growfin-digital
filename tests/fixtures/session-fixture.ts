import type { AuthSession } from '@/lib/auth/server'

export interface MockSessionOptions {
  name?: string
  email?: string
  emailVerified?: boolean
  expiresAt?: Date
  user?: null
  userId?: string
  activeOrganizationId?: string | null
}

export function createMerchantSession(options: MockSessionOptions = {}): AuthSession {
  const userId = options.userId !== undefined ? options.userId : crypto.randomUUID()
  return {
    session: {
      id: `sess-${crypto.randomUUID()}`,
      activeOrganizationId: options.activeOrganizationId ?? null,
      createdAt: new Date(),
      expiresAt: options.expiresAt ?? new Date(Date.now() + 86400000),
      ipAddress: null,
      token: `tok-${crypto.randomUUID()}`,
      updatedAt: new Date(),
      userAgent: null,
      userId,
    },
    // Retained for route-protection integration tests verifying 401 when session.user is missing.
    user:
      options.user === null
        ? (null as unknown as AuthSession['user'])
        : {
            id: userId,
            name: options.name ?? 'Test Merchant',
            createdAt: new Date(),
            email: options.email ?? `merchant-${userId.slice(0, 6)}@growfin.test`,
            emailVerified: options.emailVerified ?? true,
            image: null,
            updatedAt: new Date(),
          },
  }
}

export function createUnauthenticatedSession(): null {
  return null
}
