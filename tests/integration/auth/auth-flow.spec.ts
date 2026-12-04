import { eq } from 'drizzle-orm'
import { delay, http, HttpResponse } from 'msw'
import { redirect } from 'next/navigation'
import React from 'react'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { POST } from '@/app/api/auth/[...all]/route'
import { db } from '@/db'
import { member, organization, session as sessionTable, user } from '@/db/schema/auth'
import { DashboardGuard } from '@/features/dashboard/server'
import { authClient } from '@/lib/auth/client'
import {
  auth,
  createAuthServer,
  resetAuthSecondaryStorageFallbackForTests,
} from '@/lib/auth/server'
import { resend } from '@/lib/email/resend'
import { env } from '@/lib/env'
import { resetRedisClientForTests } from '@/lib/redis'

import { createMerchantSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'
import { server } from '../setup'

const mockCookieStore = {
  delete: vi.fn(),
  get: vi.fn(),
  getAll: vi.fn(() => []),
  has: vi.fn(() => false),
  set: vi.fn(),
}

vi.mock('next/headers', () => ({
  cookies: vi.fn(async () => mockCookieStore),
  headers: vi.fn(async () => new Headers()),
}))

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  updateTag: vi.fn(),
}))

vi.mock('next/navigation', () => ({
  usePathname: vi.fn(() => ''),
  permanentRedirect: vi.fn((url: string) => {
    throw new Error(`NEXT_PERMANENT_REDIRECT:${url}`)
  }),
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
  })),
}))
const AdditionalFieldSchema = z.object({
  type: z.string(),
  defaultValue: z.unknown().optional(),
  required: z.boolean().optional(),
})

const OrganizationPluginSchema = z.object({
  id: z.literal('organization'),
  options: z.object({
    schema: z.object({
      organization: z.object({
        additionalFields: z.record(z.string(), AdditionalFieldSchema),
      }),
    }),
  }),
})

describe('Self-Managed Better Auth Core Flow', () => {
  const testEmail = `merchant-${Date.now()}@growfin.test`
  const testPassword = 'SecurePassword123!'
  const testName = 'Test Merchant'

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterAll(async () => {
    try {
      await db.delete(user).where(eq(user.email, testEmail))
    } catch {}
  })

  it('registers a new merchant with email and password and dispatches verification email via Resend', async () => {
    const resendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: { id: 'email_test_123' },
      error: null,
      headers: null,
    })

    const request = new Request('http://localhost:3000/api/auth/sign-up/email', {
      method: 'POST',
      body: JSON.stringify({
        name: testName,
        email: testEmail,
        password: testPassword,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    })

    const response = await POST(request)
    expect(response.status).toBe(200)

    const responseBody = await response.json()
    expect(responseBody.user).toBeDefined()
    expect(responseBody.user.email).toBe(testEmail)
    expect(responseBody.user.name).toBe(testName)

    expect(resendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'MeracikWeb <noreply@meracikweb.id>',
        html: expect.stringContaining('MeracikWeb'),
        subject: 'Verifikasi alamat email Anda - MeracikWeb',
        to: testEmail,
      }),
    )

    const [dbUser] = await db.select().from(user).where(eq(user.email, testEmail))
    expect(dbUser).toBeDefined()
    expect(dbUser.email).toBe(testEmail)
  })

  it('signs in an existing merchant with email and password and returns session cookie', async () => {
    const request = new Request('http://localhost:3000/api/auth/sign-in/email', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    })

    const response = await POST(request)
    expect(response.status).toBe(200)

    const setCookie = response.headers.get('set-cookie')
    expect(setCookie).toBeDefined()
    expect(setCookie).toContain('session_token')
  })

  it('dispatches password reset email directly via Resend', async () => {
    const resendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: { id: 'reset_email_123' },
      error: null,
      headers: null,
    })

    const request = new Request('http://localhost:3000/api/auth/request-password-reset', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    })

    const response = await POST(request)
    expect(response.status).toBe(200)

    expect(resendSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'MeracikWeb <noreply@meracikweb.id>',
        html: expect.stringContaining('MeracikWeb'),
        subject: 'Reset kata sandi Anda - MeracikWeb',
        to: testEmail,
      }),
    )
  })

  it('dispatches English verification and password reset emails when NEXT_LOCALE=en cookie is present', async () => {
    const enEmail = `merchant-en-${Date.now()}@growfin.test`
    const resendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'en_email_123' },
      error: null,
      headers: null,
    })

    try {
      const signUpReq = new Request('http://localhost:3000/api/auth/sign-up/email', {
        method: 'POST',
        body: JSON.stringify({
          name: 'English Merchant',
          email: enEmail,
          password: testPassword,
        }),
        headers: {
          'Content-Type': 'application/json',
          cookie: 'NEXT_LOCALE=en',
        },
      })
      const signUpRes = await POST(signUpReq)
      expect(signUpRes.status).toBe(200)

      expect(resendSpy).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: expect.stringContaining('Verify Email'),
          subject: 'Verify your email address - MeracikWeb',
          to: enEmail,
        }),
      )

      const resetReq = new Request('http://localhost:3000/api/auth/request-password-reset', {
        method: 'POST',
        body: JSON.stringify({
          email: enEmail,
        }),
        headers: {
          'Content-Type': 'application/json',
          cookie: 'NEXT_LOCALE=en',
        },
      })
      const resetRes = await POST(resetReq)
      expect(resetRes.status).toBe(200)

      expect(resendSpy).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          from: 'MeracikWeb <noreply@meracikweb.id>',
          html: expect.stringContaining('Reset Password'),
          subject: 'Reset your password - MeracikWeb',
          to: enEmail,
        }),
      )
    } finally {
      await db.delete(user).where(eq(user.email, enEmail))
    }
  })

  it('blocks javascript: and data: URLs and escapes HTML characters in auth email callbacks', async () => {
    const sendSpy = vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'escaped_email_1' },
      error: null,
      headers: null,
    })

    await expect(
      auth.options.emailVerification?.sendVerificationEmail?.(
        {
          token: 'tok',
          url: 'javascript:alert(1)',
          user: {
            id: 'u-1',
            name: 'Test',
            createdAt: new Date(),
            email: testEmail,
            emailVerified: false,
            updatedAt: new Date(),
          },
        },
        undefined,
      ),
    ).rejects.toThrow()

    await expect(
      auth.options.emailAndPassword?.sendResetPassword?.(
        {
          token: 'tok',
          url: 'data:text/html,<script>alert(1)</script>',
          user: {
            id: 'u-1',
            name: 'Test',
            createdAt: new Date(),
            email: testEmail,
            emailVerified: true,
            updatedAt: new Date(),
          },
        },
        undefined,
      ),
    ).rejects.toThrow()

    expect(sendSpy).not.toHaveBeenCalled()

    await auth.options.emailVerification?.sendVerificationEmail?.(
      {
        token: 'tok',
        url: 'https://meracikweb.id/verify?next="/dashboard"<script>',
        user: {
          id: 'u-1',
          name: 'Test',
          createdAt: new Date(),
          email: testEmail,
          emailVerified: false,
          updatedAt: new Date(),
        },
      },
      undefined,
    )

    const payload = sendSpy.mock.calls[0]?.[0]
    const html = payload && 'html' in payload ? (payload.html ?? '') : ''
    expect(html).not.toContain('<script>')
    expect(html).toContain('https://meracikweb.id/verify?next=%22/dashboard%22%3Cscript%3E')
  })

  it('surfaces Resend { data: null, error } failures in auth email callbacks instead of dropping them', async () => {
    vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
      data: null,
      error: { name: 'validation_error', message: 'Resend API key invalid', statusCode: 403 },
      headers: null,
    })

    await expect(
      auth.options.emailAndPassword?.sendResetPassword?.(
        {
          token: 'tok',
          url: 'https://meracikweb.id/reset-password?token=abc',
          user: {
            id: 'u-1',
            name: 'Test',
            createdAt: new Date(),
            email: testEmail,
            emailVerified: true,
            updatedAt: new Date(),
          },
        },
        undefined,
      ),
    ).rejects.toThrow('Resend API key invalid')
  })

  it('configures trustedOrigins and organization additionalFields on Better Auth', () => {
    const expectedBaseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'
    expect(auth.options.trustedOrigins).toEqual(
      expect.arrayContaining([
        'http://localhost:3000',
        `https://${expectedBaseDomain}`,
        `https://www.${expectedBaseDomain}`,
      ]),
    )

    const rawOrgPlugin = auth.options.plugins?.find(plugin => plugin.id === 'organization')
    const parsedOrgPlugin = OrganizationPluginSchema.safeParse(rawOrgPlugin)
    expect(parsedOrgPlugin.success).toBe(true)
    if (!parsedOrgPlugin.success) return

    const { additionalFields } = parsedOrgPlugin.data.options.schema.organization
    expect(additionalFields.businessType).toEqual({ type: 'string', required: false })
    expect(additionalFields.googlePlaceId).toEqual({ type: 'string', required: false })
    expect(additionalFields.googlePlaceTypes).toEqual({ type: 'json', required: false })
    expect(additionalFields.transactionIntent).toEqual({
      type: 'string',
      defaultValue: 'direct_order',
      required: false,
    })
    expect(additionalFields.defaultLocale).toEqual({
      type: 'string',
      defaultValue: 'id',
      required: false,
    })
    expect(additionalFields.packageTier).toEqual({ type: 'string', required: false })
    expect(additionalFields.packageTier?.defaultValue).toBeUndefined()
  })

  it('retrieves valid session via auth.api.getSession and server getSession helper', async () => {
    const signInReq = new Request('http://localhost:3000/api/auth/sign-in/email', {
      method: 'POST',
      body: JSON.stringify({
        email: testEmail,
        password: testPassword,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    })

    const signInRes = await POST(signInReq)
    const cookieHeader = signInRes.headers.get('set-cookie') || ''
    const cookie = cookieHeader.split(';')[0]

    const headers = new Headers({
      cookie,
    })

    const apiSession = await auth.api.getSession({ headers })
    expect(apiSession).toBeDefined()
    expect(apiSession?.user.email).toBe(testEmail)

    const sessionResult = await auth.getSession(headers)
    expect(sessionResult.data).toBeDefined()
    expect(sessionResult.data?.user.email).toBe(testEmail)
  })

  describe('better Auth session activeOrganizationId initialization', () => {
    it('leaves activeOrganizationId null at session creation when user owns zero tenants', async () => {
      const zeroTenantEmail = `zero-tenant-hook-${Date.now()}@growfin.test`
      vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'zero_tenant_email' },
        error: null,
        headers: null,
      })

      try {
        const signUpRes = await POST(
          new Request('http://localhost:3000/api/auth/sign-up/email', {
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            body: JSON.stringify({
              name: 'Zero Tenant Merchant',
              email: zeroTenantEmail,
              password: testPassword,
            }),
          }),
        )
        expect(signUpRes.status).toBe(200)
        const signUpBody = await signUpRes.json()
        const userId = signUpBody.user.id as string

        const [createdSession] = await db
          .select()
          .from(sessionTable)
          .where(eq(sessionTable.userId, userId))
        expect(createdSession).toBeDefined()
        expect(createdSession.activeOrganizationId).toBeNull()

        const cookie = (signUpRes.headers.get('set-cookie') || '').split(';')[0]
        const sessionResult = await auth.getSession(new Headers({ cookie }))
        expect(sessionResult.data?.session.activeOrganizationId ?? null).toBeNull()
      } finally {
        await db.delete(user).where(eq(user.email, zeroTenantEmail))
      }
    })

    it('initializes activeOrganizationId to newest owned tenant on sign-in', async () => {
      const multiEmail = `multi-tenant-hook-${Date.now()}@growfin.test`
      vi.spyOn(resend.emails, 'send').mockResolvedValueOnce({
        data: { id: 'multi_tenant_email' },
        error: null,
        headers: null,
      })

      let createdUserId: string | undefined
      const createdOrgIds: string[] = []

      try {
        const signUpRes = await POST(
          new Request('http://localhost:3000/api/auth/sign-up/email', {
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            body: JSON.stringify({
              name: 'Multi Tenant Merchant',
              email: multiEmail,
              password: testPassword,
            }),
          }),
        )
        expect(signUpRes.status).toBe(200)
        const signUpBody = await signUpRes.json()
        createdUserId = signUpBody.user.id as string

        const olderCreatedAt = new Date('2026-01-01T00:00:00.000Z')
        const newerCreatedAt = new Date('2026-06-01T00:00:00.000Z')

        const [olderTenant] = await db
          .insert(organization)
          .values({
            name: 'Older Tenant',
            createdAt: olderCreatedAt,
            slug: `older-hook-${Date.now()}`,
          })
          .returning()
        const [newerTenant] = await db
          .insert(organization)
          .values({
            name: 'Newer Tenant',
            createdAt: newerCreatedAt,
            slug: `newer-hook-${Date.now()}`,
          })
          .returning()
        createdOrgIds.push(olderTenant.id, newerTenant.id)

        await db.insert(member).values([
          { organizationId: olderTenant.id, role: 'owner', userId: createdUserId },
          { organizationId: newerTenant.id, role: 'owner', userId: createdUserId },
        ])

        const signInRes = await POST(
          new Request('http://localhost:3000/api/auth/sign-in/email', {
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
            body: JSON.stringify({
              email: multiEmail,
              password: testPassword,
            }),
          }),
        )
        expect(signInRes.status).toBe(200)

        const cookie = (signInRes.headers.get('set-cookie') || '').split(';')[0]
        const sessionResult = await auth.getSession(new Headers({ cookie }))
        expect(sessionResult.data?.session.activeOrganizationId).toBe(newerTenant.id)
      } finally {
        for (const orgId of createdOrgIds) {
          await db.delete(organization).where(eq(organization.id, orgId))
        }
        if (createdUserId) {
          await db.delete(user).where(eq(user.id, createdUserId))
        }
      }
    })
  })

  describe('google OAuth integration and onboarding flow (Issue 15)', () => {
    it('configures Google OAuth provider with required client credentials and enabled flag', () => {
      expect(auth.options.socialProviders?.google).toBeDefined()
      expect(auth.options.socialProviders?.google?.enabled).toBe(true)
      expect(auth.options.socialProviders?.google?.clientId).toBeDefined()
      expect(auth.options.socialProviders?.google?.clientSecret).toBeDefined()
    })

    it('exposes signIn.social method on authClient for social provider authentication', () => {
      expect(authClient.signIn).toBeDefined()
      expect(authClient.signIn.social).toBeDefined()
      expect(typeof authClient.signIn.social).toBe('function')
    })

    it('processes server-side sign-in social request for Google provider and returns OAuth URL', async () => {
      const request = new Request('http://localhost:3000/api/auth/sign-in/social', {
        method: 'POST',
        body: JSON.stringify({
          callbackURL: '/dashboard',
          provider: 'google',
        }),
        headers: {
          'Content-Type': 'application/json',
        },
      })

      const response = await POST(request)
      expect(response.status).toBe(200)
      const responseBody = await response.json()
      expect(responseBody.url).toBeDefined()
      expect(responseBody.url).toContain('accounts.google.com')
    })

    it('redirects first-time Google OAuth merchants lacking an organization to /onboarding', async () => {
      const zeroOrgUserId = `google-user-zero-${Date.now()}`
      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          email: 'first-time-google@growfin.test',
          userId: zeroOrgUserId,
        }),
      )

      await expect(
        DashboardGuard({
          children: React.createElement('div', null, 'Protected Dashboard Content'),
        }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding')

      expect(redirect).toHaveBeenCalledWith('/onboarding')
    })

    it('allows returning Google OAuth merchants with an organization to enter /dashboard with active store context', async () => {
      const orgUserId = `google-user-org-${Date.now()}`
      const fixture = await createTestTenant({
        name: 'Google Merchant Store',
        userId: orgUserId,
      })

      vi.spyOn(auth, 'getSession').mockResolvedValueOnce(
        createMerchantSession({
          activeOrganizationId: fixture.tenantId,
          email: 'returning-google@growfin.test',
          userId: orgUserId,
        }),
      )

      const element = await DashboardGuard({
        children: React.createElement('div', null, 'Protected Dashboard Content'),
      })

      expect(element).toBeDefined()
      expect(redirect).not.toHaveBeenCalled()

      await fixture.cleanup()
    })
  })

  describe('better Auth secondaryStorage, advanced.ipAddress, and Redis outage resilience', () => {
    const UPSTASH_URL = 'https://mock-auth-redis.upstash.io'
    const UPSTASH_TOKEN = 'mock-auth-upstash-token'

    beforeEach(() => {
      vi.stubEnv('UPSTASH_REDIS_REST_URL', UPSTASH_URL)
      vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', UPSTASH_TOKEN)
      resetRedisClientForTests()
      resetAuthSecondaryStorageFallbackForTests()
    })

    afterEach(() => {
      vi.unstubAllEnvs()
      resetRedisClientForTests()
      resetAuthSecondaryStorageFallbackForTests()
    })

    it('enforces secondaryStorage MULTI INCR + EXPIRE NX rate limit with trusted proxy IP extraction and caches session JSON strings', async () => {
      vi.stubEnv('TRUSTED_PROXIES', '10.0.0.0/8')
      const kvStore = new Map<string, string>()
      const counters = new Map<string, number>()
      const multiExecCommands: Array<Array<Array<string | number>>> = []

      const execRedisCommand = (cmd: Array<string | number>) => {
        const op = String(cmd[0] ?? '').toLowerCase()
        const key = String(cmd[1] ?? '')
        if (op === 'set') {
          kvStore.set(key, String(cmd[2] ?? ''))
          return { result: 'OK' }
        }
        if (op === 'get') {
          return { result: kvStore.get(key) ?? null }
        }
        if (op === 'getdel') {
          const val = kvStore.get(key) ?? null
          kvStore.delete(key)
          return { result: val }
        }
        if (op === 'del') {
          return { result: kvStore.delete(key) ? 1 : 0 }
        }
        return { result: null }
      }

      server.use(
        http.post(`${UPSTASH_URL}/multi-exec`, async ({ request }) => {
          expect(request.headers.get('authorization')).toBe(`Bearer ${UPSTASH_TOKEN}`)
          const commands = (await request.json()) as Array<Array<string | number>>
          multiExecCommands.push(commands)
          const key = String(commands[0]?.[1] ?? '')
          const next = (counters.get(key) ?? 0) + 1
          counters.set(key, next)
          return HttpResponse.json([{ result: next }, { result: next === 1 ? 1 : 0 }])
        }),
        http.post(`${UPSTASH_URL}/pipeline`, async ({ request }) => {
          const commands = (await request.json()) as Array<Array<string | number>>
          return HttpResponse.json(commands.map(execRedisCommand))
        }),
        http.post(UPSTASH_URL, async ({ request }) => {
          const cmd = (await request.json()) as Array<string | number>
          return HttpResponse.json(execRedisCommand(cmd))
        }),
      )

      const redisAuth = createAuthServer({ rateLimitEnabled: true })
      const clientIp = '198.51.100.77'

      let lastSignInRes: Response | undefined
      for (let i = 0; i < 3; i++) {
        const res = await redisAuth.handler(
          new Request('http://localhost:3000/api/auth/sign-in/email', {
            body: JSON.stringify({ email: testEmail, password: testPassword }),
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-forwarded-for': `203.0.113.${i + 1}, ${clientIp}, 10.0.0.5`,
            },
          }),
        )
        expect(res.status).toBe(200)
        lastSignInRes = res
      }

      const blockedRes = await redisAuth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/email', {
          body: JSON.stringify({ email: testEmail, password: testPassword }),
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': `203.0.113.99, ${clientIp}, 10.0.0.6`,
          },
        }),
      )
      expect(blockedRes.status).toBe(429)
      expect(Number(blockedRes.headers.get('X-Retry-After'))).toBeGreaterThanOrEqual(1)

      expect(multiExecCommands).toHaveLength(4)
      expect(multiExecCommands[0]).toEqual([
        ['incr', `better-auth:${clientIp}|/sign-in/email`],
        ['expire', `better-auth:${clientIp}|/sign-in/email`, 10, 'NX'],
      ])

      const cookie = (lastSignInRes?.headers.get('set-cookie') || '').split(';')[0]
      const cachedSession = await redisAuth.api.getSession({
        headers: new Headers({ cookie }),
      })
      expect(cachedSession?.user.email).toBe(testEmail)
      expect([...kvStore.keys()].some(k => k.startsWith('better-auth:'))).toBe(true)
    })

    it('degrades gracefully without returning HTTP 500 when Upstash Redis returns 500 or times out', async () => {
      server.use(
        http.post(`${UPSTASH_URL}/*`, () =>
          HttpResponse.json({ error: 'Redis 500 outage' }, { status: 500 }),
        ),
        http.post(UPSTASH_URL, () =>
          HttpResponse.json({ error: 'Redis 500 outage' }, { status: 500 }),
        ),
      )

      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const redisAuth = createAuthServer({ rateLimitEnabled: true })

      const resOn500 = await redisAuth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/email', {
          body: JSON.stringify({ email: testEmail, password: testPassword }),
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-real-ip': '203.0.113.150',
          },
        }),
      )
      expect(resOn500.status).toBe(200)
      expect(warnSpy).toHaveBeenCalled()

      server.use(
        http.post(`${UPSTASH_URL}/*`, async () => {
          await delay(1_250)
          return HttpResponse.json([{ result: 1 }, { result: 1 }])
        }),
        http.post(UPSTASH_URL, async () => {
          await delay(1_250)
          return HttpResponse.json({ result: null })
        }),
      )

      const resOnTimeout = await redisAuth.handler(
        new Request('http://localhost:3000/api/auth/sign-in/email', {
          body: JSON.stringify({ email: testEmail, password: testPassword }),
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-real-ip': '203.0.113.151',
          },
        }),
      )
      expect(resOnTimeout.status).toBe(200)
    })
  })
})
