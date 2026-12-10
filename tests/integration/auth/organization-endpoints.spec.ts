import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { POST } from '@/app/api/auth/[...all]/route'
import { db } from '@/db'
import { organization, user } from '@/db/schema/auth'
import { auth } from '@/lib/auth/server'
import { resend } from '@/lib/email/resend'

import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next/headers', () => ({
  headers: vi.fn(async () => new Headers()),
  cookies: vi.fn(async () => ({
    delete: vi.fn(),
    get: vi.fn(),
    getAll: vi.fn(() => []),
    has: vi.fn(() => false),
    set: vi.fn(),
  })),
}))

/**
 * F-11 (P0): the Better Auth organization plugin must not let a website owner change plan, status,
 * expiry dates, or custom domain, and must not let clients create or delete websites, because those
 * writes bypass billing and lifecycle rules enforced on the server.
 */
describe('F-11: Better Auth organization endpoints are closed to clients', () => {
  const email = `f11-owner-${Date.now()}@growfin.test`
  const password = 'SecurePassword123!'
  let cookie = ''
  let userId = ''
  let tenantId = ''
  let cleanupTenant: (() => Promise<void>) | undefined

  async function callAuth(path: string, body: unknown): Promise<Response> {
    return POST(
      new Request(`http://localhost:3000/api/auth${path}`, {
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json', cookie },
        method: 'POST',
      }),
    )
  }

  async function readTenant() {
    const [row] = await db.select().from(organization).where(eq(organization.id, tenantId))
    return row
  }

  beforeAll(async () => {
    vi.spyOn(resend.emails, 'send').mockResolvedValue({
      data: { id: 'email_f11' },
      error: null,
      headers: null,
    })
    const signUp = await POST(
      new Request('http://localhost:3000/api/auth/sign-up/email', {
        body: JSON.stringify({ name: 'F11 Owner', email, password }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    if (signUp.status !== 200) throw new Error(`sign-up failed: ${signUp.status}`)
    userId = (await signUp.json()).user.id

    const signIn = await POST(
      new Request('http://localhost:3000/api/auth/sign-in/email', {
        body: JSON.stringify({ email, password }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      }),
    )
    cookie = (signIn.headers.get('set-cookie') ?? '').split(';')[0]

    const fixture = await createTestTenant({
      packageTier: 'instan',
      status: 'published',
      userId,
    })
    tenantId = fixture.tenant.id
    cleanupTenant = fixture.cleanup
  })

  afterAll(async () => {
    await cleanupTenant?.()
    await db.delete(user).where(eq(user.email, email))
  })

  it('has a real owner session for the tenant (test precondition)', async () => {
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
    expect(session?.user.id).toBe(userId)
  })

  it('marks every organization additional field as server-only (input: false)', () => {
    const plugin = auth.options.plugins?.find(candidate => candidate.id === 'organization')
    const additionalFields = (
      plugin as unknown as {
        options: {
          schema: { organization: { additionalFields: Record<string, { input?: boolean }> } }
        }
      }
    ).options.schema.organization.additionalFields
    expect(Object.keys(additionalFields).length).toBeGreaterThan(0)
    for (const [name, field] of Object.entries(additionalFields)) {
      expect(field.input, `${name} must be input: false`).toBe(false)
    }
    for (const sensitive of [
      'packageTier',
      'status',
      'siteActiveUntil',
      'domainActiveUntil',
      'customDomain',
    ]) {
      expect(additionalFields[sensitive]).toBeDefined()
    }
  })

  it('does not let an owner set packageTier, status, siteActiveUntil, domainActiveUntil, or customDomain via /organization/update', async () => {
    const before = await readTenant()

    const response = await callAuth('/organization/update', {
      organizationId: tenantId,
      data: {
        customDomain: 'free-domain.com',
        domainActiveUntil: '2099-01-01T00:00:00.000Z',
        packageTier: 'enterprise',
        siteActiveUntil: '2099-01-01T00:00:00.000Z',
        status: 'published',
      },
    })
    expect(response.status).toBeGreaterThanOrEqual(400)

    const after = await readTenant()
    expect(after.packageTier).toBe('instan')
    expect(after.status).toBe(before.status)
    expect(after.siteActiveUntil).toEqual(before.siteActiveUntil)
    expect(after.domainActiveUntil).toEqual(before.domainActiveUntil)
    expect(after.customDomain).toBe(before.customDomain)
  })

  it('does not even apply a name or slug change via /organization/update', async () => {
    const before = await readTenant()
    const response = await callAuth('/organization/update', {
      data: { name: 'Renamed By Client', slug: 'client-chosen-slug' },
      organizationId: tenantId,
    })
    expect(response.status).toBeGreaterThanOrEqual(400)
    const after = await readTenant()
    expect(after.name).toBe(before.name)
    expect(after.slug).toBe(before.slug)
  })

  it('does not let a client create an organization with a plan via /organization/create', async () => {
    const slug = `f11-created-${Date.now()}`
    const response = await callAuth('/organization/create', {
      name: 'Client Created',
      packageTier: 'enterprise',
      slug,
      status: 'published',
    })
    expect(response.status).toBeGreaterThanOrEqual(400)
    const rows = await db.select().from(organization).where(eq(organization.slug, slug))
    expect(rows).toHaveLength(0)
  })

  it('does not offer organization delete to clients via /organization/delete', async () => {
    const response = await callAuth('/organization/delete', { organizationId: tenantId })
    expect(response.status).toBeGreaterThanOrEqual(400)
    const after = await readTenant()
    expect(after).toBeDefined()
    expect(after.id).toBe(tenantId)
  })
})
