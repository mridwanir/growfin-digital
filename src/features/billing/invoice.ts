import type { InvoiceEmailParams } from './types'

import { eq } from 'drizzle-orm'
import { createElement } from 'react'

import { db } from '@/db'
import { user } from '@/db/schema/auth'
import SubscriptionInvoiceEmail from '@/emails/subscription-invoice-email'
import { TENANT_SLUG_REGEX } from '@/lib/config/routing'
import { SUPPORT_CONFIG } from '@/lib/config/support'
import { renderEmailHtml } from '@/lib/email/render'
import { sendTransactionalEmail } from '@/lib/email/resend'
import { sanitizeEmailHref, sanitizeEmailSubject } from '@/lib/email/sanitize'
import { env } from '@/lib/env'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import 'server-only'

const MAX_DNS_LABEL_LENGTH = 63

function validateTenantSlug(slug: string): string {
  if (!slug || slug.length > MAX_DNS_LABEL_LENGTH || !TENANT_SLUG_REGEX.test(slug)) {
    throw new Error(`Invalid tenant slug for invoice URL: ${slug}`)
  }
  return slug
}

export interface InvoiceEmailRecipient {
  email: string
  name?: string | null
}

export interface InvoiceEmailPayload {
  from: string
  html: string
  subject: string
  to: string
}

async function lookupUserRecipient(userId: string): Promise<InvoiceEmailRecipient | null> {
  const [foundUser] = await db
    .select({ name: user.name, email: user.email })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)

  if (!foundUser?.email) {
    return null
  }

  return {
    name: foundUser.name,
    email: foundUser.email,
  }
}

export async function buildInvoiceEmailPayload(
  params: InvoiceEmailParams,
  recipient: string | InvoiceEmailRecipient,
): Promise<InvoiceEmailPayload> {
  const to = typeof recipient === 'string' ? recipient : recipient.email
  const locale = resolveSupportedLocale(params.locale)
  const t = createLocaleTranslator(locale, 'billing')

  const validSlug = validateTenantSlug(params.slug)
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || SUPPORT_CONFIG.domain
  const siteUrl = sanitizeEmailHref(`https://${validSlug}.${baseDomain}`)
  const from = env.EMAIL_FROM || `MeracikWeb <noreply@${SUPPORT_CONFIG.domain}>`

  const html = await renderEmailHtml(
    createElement(SubscriptionInvoiceEmail, {
      amount: params.amount,
      businessName: params.businessName,
      locale,
      orderId: params.orderId,
      packageTier: params.packageTier,
      paidAt: params.paidAt ?? new Date(),
      paymentMethod: params.paymentMethod,
      siteUrl,
    }),
  )

  return {
    from,
    html,
    to,
    subject: sanitizeEmailSubject(
      t('invoice.subject', {
        businessName: params.businessName,
        orderId: params.orderId,
      }),
    ),
  }
}

export async function sendInvoiceEmail(params: InvoiceEmailParams) {
  let recipient: InvoiceEmailRecipient | null = params.toEmail ? { email: params.toEmail } : null

  if (!recipient && params.userId) {
    try {
      recipient = await lookupUserRecipient(params.userId)
    } catch (err) {
      console.warn('[Invoice Email] Could not resolve user email:', err)
    }
  }

  if (!recipient) {
    console.warn('[Invoice Email] No recipient email found for order:', params.orderId)
    return null
  }

  try {
    const payload = await buildInvoiceEmailPayload(params, recipient)
    const response = await sendTransactionalEmail(payload, {
      idempotencyKey: `invoice/${params.orderId}`,
      throwOnError: false,
    })
    if (response?.error) {
      console.error('[Invoice Email] Resend returned an error:', response.error)
      return null
    }
    return response
  } catch (err) {
    console.error('[Invoice Email] Failed to send invoice email:', err)
    return null
  }
}
