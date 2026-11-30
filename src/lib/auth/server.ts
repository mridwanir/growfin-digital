import type { AppLocale } from '@/lib/i18n/locales'

import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { organization } from 'better-auth/plugins'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'

import { db } from '@/db'
import * as authSchema from '@/db/schema/auth'
import { resend } from '@/lib/email/resend'
import { env } from '@/lib/env'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
} from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import 'server-only'

function normalizeHostForCookieDomain(rawDomain: string): string {
  const trimmed = rawDomain.trim().toLowerCase()
  if (!trimmed) return ''
  if (trimmed.startsWith('[')) {
    const closeIndex = trimmed.indexOf(']')
    if (closeIndex !== -1) {
      return trimmed.slice(1, closeIndex)
    }
  }
  if (trimmed === '::1') {
    return '::1'
  }
  return trimmed.replace(/:\d+$/, '')
}

function isLoopbackHost(host: string): boolean {
  return (
    host === 'localhost' || host.endsWith('.localhost') || host === '127.0.0.1' || host === '::1'
  )
}

function buildTrustedOrigins(): string[] {
  const origins = new Set<string>()
  const betterAuthUrl =
    env.BETTER_AUTH_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000'

  try {
    const parsed = new URL(betterAuthUrl)
    origins.add(parsed.origin)
    if (
      process.env.NODE_ENV !== 'production' &&
      isLoopbackHost(normalizeHostForCookieDomain(parsed.hostname))
    ) {
      origins.add('http://localhost:3000')
    }
  } catch {
    if (process.env.NODE_ENV !== 'production') {
      origins.add('http://localhost:3000')
    }
  }

  const rawBaseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'
  const baseHost = normalizeHostForCookieDomain(rawBaseDomain).replace(/^\./, '')
  if (baseHost && !isLoopbackHost(baseHost)) {
    origins.add(`https://${baseHost}`)
    origins.add(`https://www.${baseHost}`)
  }

  return [...origins]
}

function readCookieFromHeader(
  cookieHeader: string | null | undefined,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim()
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    if (trimmed.slice(0, eqIndex) === name) {
      const rawValue = trimmed.slice(eqIndex + 1)
      try {
        return decodeURIComponent(rawValue)
      } catch {
        return rawValue
      }
    }
  }
  return undefined
}

async function resolveAuthEmailLocale(request?: Request): Promise<AppLocale> {
  const headerLocale = readCookieFromHeader(request?.headers.get('cookie'), NEXT_LOCALE_COOKIE)
  if (headerLocale !== undefined) {
    return isSupportedLocale(headerLocale) ? headerLocale : DEFAULT_LOCALE
  }
  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return DEFAULT_LOCALE
  }
}

/**
 * Computes the cookie domain for session persistence. In production, sets
 * `.${env.NEXT_PUBLIC_BASE_DOMAIN}` (e.g. `.meracikweb.id`) to allow cross-subdomain sharing while
 * guarding loopback hosts. In development, returns localhost to support local cross-subdomain
 * sessions.
 */
export function getSessionCookieDomain(
  nodeEnv: string = process.env.NODE_ENV || 'development',
  baseDomain?: string,
): string | undefined {
  if (nodeEnv === 'development') return 'localhost'
  if (nodeEnv !== 'production') return undefined

  const rawDomain = baseDomain ?? env.NEXT_PUBLIC_BASE_DOMAIN
  if (!rawDomain) return undefined

  const host = normalizeHostForCookieDomain(rawDomain)
  if (!host || isLoopbackHost(host)) {
    return undefined
  }

  return host.startsWith('.') ? host : `.${host}`
}

const cookieDomain = getSessionCookieDomain()
const isTestEnv = process.env.NODE_ENV === 'test'
const googleClientId = env.GOOGLE_CLIENT_ID || (isTestEnv ? 'test_google_client_id' : undefined)
const googleClientSecret =
  env.GOOGLE_CLIENT_SECRET || (isTestEnv ? 'test_google_client_secret' : undefined)

const baseAuth = betterAuth({
  baseURL: env.BETTER_AUTH_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000',
  trustedOrigins: buildTrustedOrigins(),
  advanced: {
    crossSubDomainCookies: cookieDomain ? { domain: cookieDomain, enabled: true } : undefined,
    // Disabled until #80/#82 add businessType, googlePlaceId, googlePlaceTypes, and transactionIntent columns to src/db/schema/auth.ts.
    database: { validateSchema: false },
    defaultCookieAttributes: cookieDomain ? { domain: cookieDomain } : undefined,
  },
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      account: authSchema.account,
      invitation: authSchema.invitation,
      member: authSchema.member,
      organization: authSchema.organization,
      session: authSchema.session,
      user: authSchema.user,
      verification: authSchema.verification,
    },
  }),
  emailAndPassword: {
    enabled: true,
    sendResetPassword: async ({ user, url }, request) => {
      const locale = await resolveAuthEmailLocale(request)
      const t = createLocaleTranslator(locale, 'auth')
      await resend.emails.send({
        from: env.EMAIL_FROM,
        subject: t('emails.resetPassword.subject'),
        to: user.email,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111;">
            <h2 style="font-size: 22px; font-weight: 700; margin-bottom: 16px;">${t('emails.resetPassword.heading')}</h2>
            <p style="font-size: 15px; line-height: 1.5; color: #444; margin-bottom: 24px;">${t('emails.resetPassword.intro')}</p>
            <div style="text-align: center; margin-bottom: 28px;">
              <a href="${url}" style="background-color: #000; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 15px; font-weight: 600; display: inline-block;">${t('emails.resetPassword.cta')}</a>
            </div>
            <p style="font-size: 13px; color: #666; word-break: break-all;">${t('emails.resetPassword.fallback')}<br/><a href="${url}" style="color: #2563eb;">${url}</a></p>
            <p style="font-size: 13px; color: #888; margin-top: 24px;">${t('emails.resetPassword.footer')}</p>
          </div>
        `,
      })
    },
  },
  emailVerification: {
    sendOnSignUp: true,
    sendVerificationEmail: async ({ user, url }, request) => {
      const locale = await resolveAuthEmailLocale(request)
      const t = createLocaleTranslator(locale, 'auth')
      await resend.emails.send({
        from: env.EMAIL_FROM,
        subject: t('emails.verification.subject'),
        to: user.email,
        html: `
          <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111;">
            <h2 style="font-size: 22px; font-weight: 700; margin-bottom: 16px;">${t('emails.verification.heading')}</h2>
            <p style="font-size: 15px; line-height: 1.5; color: #444; margin-bottom: 24px;">${t('emails.verification.intro')}</p>
            <div style="text-align: center; margin-bottom: 28px;">
              <a href="${url}" style="background-color: #000; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 15px; font-weight: 600; display: inline-block;">${t('emails.verification.cta')}</a>
            </div>
            <p style="font-size: 13px; color: #666; word-break: break-all;">${t('emails.verification.fallback')}<br/><a href="${url}" style="color: #2563eb;">${url}</a></p>
            <p style="font-size: 13px; color: #888; margin-top: 24px;">${t('emails.verification.footer')}</p>
          </div>
        `,
      })
    },
  },
  plugins: [
    organization({
      schema: {
        organization: {
          additionalFields: {
            address: { type: 'string', required: false },
            businessType: { type: 'string', required: false },
            category: { type: 'string', required: false },
            city: { type: 'string', required: false },
            customDomain: { type: 'string', required: false },
            defaultLocale: { type: 'string', defaultValue: 'id', required: false },
            domainActiveUntil: { type: 'date', required: false },
            googleMapsUrl: { type: 'string', required: false },
            googlePlaceId: { type: 'string', required: false },
            googlePlaceTypes: { type: 'json', required: false },
            operatingHours: { type: 'json', required: false },
            packageTier: { type: 'string', required: false },
            phone: { type: 'string', required: false },
            siteActiveUntil: { type: 'date', required: false },
            status: { type: 'string', defaultValue: 'draft', required: false },
            transactionIntent: { type: 'string', defaultValue: 'direct_order', required: false },
          },
        },
      },
    }),
  ],
  secret: isTestEnv
    ? env.BETTER_AUTH_SECRET || 'test_better_auth_secret_at_least_32_characters_long'
    : env.BETTER_AUTH_SECRET,
  socialProviders:
    googleClientId && googleClientSecret
      ? {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
            enabled: true,
          },
        }
      : undefined,
})
export interface SessionPayload {
  session: {
    id: string
    activeOrganizationId?: string | null
    createdAt: Date
    expiresAt: Date
    ipAddress?: string | null
    token: string
    updatedAt: Date
    userAgent?: string | null
    userId: string
  }
  user: {
    id: string
    name: string
    createdAt: Date
    email: string
    emailVerified: boolean
    image?: string | null
    role?: string | null
    updatedAt: Date
  }
}

export interface SessionResult {
  data: SessionPayload | null
  error: null
}

const getSessionFromHeaders = async (customHeaders?: Headers): Promise<SessionResult> => {
  try {
    const reqHeaders = customHeaders ?? (await headers())
    const session = await baseAuth.api.getSession({ headers: reqHeaders })
    if (!session) {
      return { data: null, error: null }
    }
    return {
      error: null,
      data: {
        session: session.session as unknown as typeof authSchema.session.$inferSelect,
        user: session.user as unknown as typeof authSchema.user.$inferSelect,
      },
    }
  } catch {
    return { data: null, error: null }
  }
}

export interface BetterAuthServer {
  api: typeof baseAuth.api
  handler: typeof baseAuth.handler
  options: typeof baseAuth.options
  getSession: (customHeaders?: Headers) => Promise<SessionResult>
}

export const auth: BetterAuthServer = Object.assign(baseAuth, {
  getSession: getSessionFromHeaders,
})

/**
 * Per-request cached helper to retrieve the authenticated session in React Server Components,
 * Server Actions, or Route Handlers.
 */
export const getSession = cache(async (customHeaders?: Headers): Promise<SessionResult> => {
  return auth.getSession(customHeaders)
})
/**
 * Server guard ensuring the request is authenticated. Redirects unauthenticated requests to
 * `/login`.
 */
export const requireAuth = cache(async (customHeaders?: Headers) => {
  const { data: session } = await getSession(customHeaders)
  if (!session?.user) {
    redirect('/login')
  }
  return session
})
