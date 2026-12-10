import type { TestTenantFixture } from '../../fixtures/tenant-fixture'
import type { StrictAppMessages } from '@/lib/i18n/messages'

import { eq } from 'drizzle-orm'
import { NextIntlClientProvider } from 'next-intl'
import crypto from 'node:crypto'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import OnboardingPage from '@/app/(auth)/onboarding/page'
import RegisterPage from '@/app/(auth)/register/page'
import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { auth } from '@/lib/auth/server'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import { createMerchantSession, createUnauthenticatedSession } from '../../fixtures/session-fixture'
import { createTestTenant } from '../../fixtures/tenant-fixture'

vi.mock('next/navigation', () => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
  useRouter: vi.fn(() => ({
    push: vi.fn(),
    refresh: vi.fn(),
    replace: vi.fn(),
  })),
}))

const IntlProvider = NextIntlClientProvider as React.ComponentType<{
  children?: React.ReactNode
  locale: 'id' | 'en'
  timeZone: string
  messages: {
    auth: StrictAppMessages['auth']
    common: StrictAppMessages['common']
  }
}>

function renderWithAuthIntl(element: React.ReactNode, locale: 'id' | 'en' = 'id'): string {
  const messages = getMessagesForLocale(locale)
  return renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      {
        locale,
        timeZone: 'Asia/Jakarta',
        messages: {
          auth: messages.auth,
          common: messages.common,
        },
      },
      element,
    ),
  )
}

describe('Auth registration and onboarding route gating', () => {
  const createdUserIds: string[] = []
  const fixtures: TestTenantFixture[] = []

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterAll(async () => {
    for (const fixture of fixtures) {
      await fixture.cleanup()
    }
    for (const userId of createdUserIds) {
      await db.delete(user).where(eq(user.id, userId))
    }
  })

  async function createUserWithoutTenant(): Promise<string> {
    const userId = crypto.randomUUID()
    createdUserIds.push(userId)
    await db.insert(user).values({
      id: userId,
      name: 'Zero Tenant Merchant',
      email: `zero-tenant-${userId}@example.com`,
      emailVerified: true,
    })
    return userId
  }

  describe('/register route', () => {
    it('renders unified registration form for unauthenticated visitors without Full name and handles invalid ?plan= safely', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(createUnauthenticatedSession())

      const element = await RegisterPage({
        searchParams: Promise.resolve({ plan: 'enterprise' }),
      })
      const html = renderWithAuthIntl(element, 'id')

      expect(html).toContain('Buat Akun MeracikWeb')
      expect(html).toContain('href="/terms"')
      expect(html).toContain('href="/privacy"')
      expect(html).not.toContain('Nama Lengkap')
      expect(html).not.toContain('Langkah 1 dari 5')
      expect(html).not.toContain('Langkah 3 dari 5')
    })

    it('redirects authenticated zero-tenant users to /onboarding and preserves valid ?plan=', async () => {
      const userId = await createUserWithoutTenant()
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          email: `zero-tenant-${userId}@example.com`,
          userId,
        }),
      )

      await expect(
        RegisterPage({ searchParams: Promise.resolve({ plan: 'pro_basic' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding?plan=pro_basic')

      await expect(
        RegisterPage({ searchParams: Promise.resolve({ plan: 'enterprise' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/onboarding')
    })

    it('redirects authenticated users with an existing Tenant to /dashboard', async () => {
      const userId = crypto.randomUUID()
      createdUserIds.push(userId)
      const fixture = await createTestTenant({
        name: 'Existing Register Tenant',
        userId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          email: `existing-${userId}@example.com`,
          userId,
        }),
      )

      await expect(
        RegisterPage({ searchParams: Promise.resolve({ plan: 'instan' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/dashboard')
    })
  })

  describe('/onboarding route', () => {
    it('renders business-first Step 1 onboarding wizard for unauthenticated visitors instead of registration form', async () => {
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(createUnauthenticatedSession())

      const element = await OnboardingPage({
        searchParams: Promise.resolve({ plan: 'pro_basic' }),
      })
      const html = renderWithAuthIntl(element, 'en')

      expect(html).toContain('Step 1 of 5')
      expect(html).toContain('Set up your business')
      expect(html).toContain('Import from Google Maps')
      expect(html).toContain('Enter business details manually')
      expect(html).not.toContain('Create your MeracikWeb account')
    })

    it('renders post-auth onboarding wizard for authenticated zero-tenant users', async () => {
      const userId = await createUserWithoutTenant()
      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          email: `zero-tenant-${userId}@example.com`,
          userId,
        }),
      )

      const element = await OnboardingPage({
        searchParams: Promise.resolve({ plan: 'pro_basic' }),
      })
      const html = renderWithAuthIntl(element, 'id')

      expect(html).toContain('Langkah 1 dari 5')
      expect(html).toContain('Siapkan usaha Anda')
      expect(html).toContain('Impor dari Google Maps')
      expect(html).toContain('Isi detail usaha secara manual')
      expect(html).not.toContain('Buat Akun MeracikWeb')
    })

    it('redirects authenticated users with an existing Tenant to /dashboard', async () => {
      const userId = crypto.randomUUID()
      createdUserIds.push(userId)
      const fixture = await createTestTenant({
        name: 'Existing Onboarding Tenant',
        userId,
      })
      fixtures.push(fixture)

      vi.spyOn(auth.api, 'getSession').mockResolvedValue(
        createMerchantSession({
          email: `existing-onboarding-${userId}@example.com`,
          userId,
        }),
      )

      await expect(
        OnboardingPage({ searchParams: Promise.resolve({ plan: 'pro_basic' }) }),
      ).rejects.toThrow('NEXT_REDIRECT:/dashboard')
    })
  })
})
