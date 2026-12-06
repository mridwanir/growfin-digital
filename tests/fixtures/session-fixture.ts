import type { AuthSession, SessionResult } from '@/lib/auth/server'

export interface MockSessionOptions {
  name?: string
  email?: string
  emailVerified?: boolean
  expiresAt?: Date
  user?: null
  userId?: string
  activeOrganizationId?: string | null
}

export type MockSessionResult = SessionResult

export function createMerchantSession(options: MockSessionOptions = {}): MockSessionResult {
  const userId = options.userId !== undefined ? options.userId : crypto.randomUUID()
  return {
    error: null,
    data: {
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
    },
  }
}

export function createUnauthenticatedSession(): MockSessionResult {
  return {
    data: null,
    error: null,
  }
}
