import type { InvoiceEmailParams } from './types'

import { eq } from 'drizzle-orm'

import { db } from '@/db'
import { user } from '@/db/schema/auth'
import { buildSupportWhatsAppUrl, SUPPORT_CONFIG } from '@/lib/config/support'
import { resend } from '@/lib/email/resend'
import { env } from '@/lib/env'
import { createLocaleFormatter, formatCurrency } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { isSubscriptionTier } from './plans'

import 'server-only'

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function resolvePaidAtDate(dateValue?: Date | string): Date {
  if (dateValue instanceof Date) {
    return Number.isNaN(dateValue.getTime()) ? new Date() : dateValue
  }
  if (typeof dateValue === 'string') {
    const parsed = new Date(dateValue)
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed
  }
  return new Date()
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

export function buildInvoiceEmailPayload(
  params: InvoiceEmailParams,
  recipient: string | InvoiceEmailRecipient,
): InvoiceEmailPayload {
  const to = typeof recipient === 'string' ? recipient : recipient.email
  const locale = resolveSupportedLocale(params.locale)
  const t = createLocaleTranslator(locale, 'billing')
  const formatter = createLocaleFormatter(locale)

  const formattedAmount = formatCurrency(params.amount)
  const tierName = isSubscriptionTier(params.packageTier)
    ? t(`tiers.${params.packageTier}`)
    : t('tiers.defaultTitle')
  const formattedDateTime = formatter.dateTime(resolvePaidAtDate(params.paidAt), {
    day: 'numeric',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  const formattedDate = t('invoice.paidAtValue', { dateTime: formattedDateTime })
  const paymentMethod = params.paymentMethod?.trim() || t('invoice.defaultPaymentMethod')
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || SUPPORT_CONFIG.domain
  const siteUrl = `https://${params.slug}.${baseDomain}`
  const from = env.EMAIL_FROM || `MeracikWeb <noreply@${SUPPORT_CONFIG.domain}>`

  const safeBusinessName = escapeHtml(params.businessName)
  const safeOrderId = escapeHtml(params.orderId)
  const safeTierName = escapeHtml(tierName)
  const safePaymentMethod = escapeHtml(paymentMethod)
  const safeFormattedDate = escapeHtml(formattedDate)
  const safeFormattedAmount = escapeHtml(formattedAmount)
  const safeSiteUrl = escapeHtml(siteUrl)
  const safeSupportEmail = escapeHtml(SUPPORT_CONFIG.email)
  const safeSupportWhatsAppUrl = escapeHtml(buildSupportWhatsAppUrl())

  const heading = t('invoice.heading')
  const intro = t('invoice.intro', { businessName: safeBusinessName })
  const cta = t('invoice.cta')
  const footerNote = t('invoice.footerNote')

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #0f172a; margin-top: 0;">${heading}</h2>
      <p style="color: #475569; font-size: 16px; line-height: 24px;">
        ${intro}
      </p>
      
      <div style="background-color: #f8fafc; border-radius: 6px; padding: 16px; margin: 24px 0;">
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; color: #334155;">
          <tr>
            <td style="padding: 8px 0; color: #64748b;">${t('invoice.orderIdLabel')}</td>
            <td style="padding: 8px 0; font-weight: bold; text-align: right;">${safeOrderId}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b;">${t('invoice.tierLabel')}</td>
            <td style="padding: 8px 0; font-weight: bold; text-align: right;">${safeTierName}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b;">${t('invoice.paymentMethodLabel')}</td>
            <td style="padding: 8px 0; font-weight: bold; text-align: right;">${safePaymentMethod}</td>
          </tr>
          <tr>
            <td style="padding: 8px 0; color: #64748b;">${t('invoice.paidAtLabel')}</td>
            <td style="padding: 8px 0; font-weight: bold; text-align: right;">${safeFormattedDate}</td>
          </tr>
          <tr style="border-top: 1px solid #cbd5e1;">
            <td style="padding: 12px 0 4px 0; font-size: 16px; font-weight: bold; color: #0f172a;">${t('invoice.totalLabel')}</td>
            <td style="padding: 12px 0 4px 0; font-size: 16px; font-weight: bold; color: #0284c7; text-align: right;">${safeFormattedAmount}</td>
          </tr>
        </table>
      </div>

      <div style="margin: 24px 0; text-align: center;">
        <a href="${safeSiteUrl}" style="background-color: #0284c7; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
          ${cta}
        </a>
      </div>

      <p style="color: #64748b; font-size: 13px; margin-top: 32px; border-top: 1px solid #e2e8f0; padding-top: 16px;">
        ${footerNote}
        <br />
        MeracikWeb · <a href="${safeSupportWhatsAppUrl}" style="color: #0284c7; text-decoration: none;">WhatsApp</a> · <a href="mailto:${safeSupportEmail}" style="color: #0284c7; text-decoration: none;">${safeSupportEmail}</a>
      </p>
    </div>
  `

  return {
    from,
    html,
    to,
    subject: t('invoice.subject', {
      businessName: params.businessName,
      orderId: params.orderId,
    }),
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
    const response = await resend.emails.send(buildInvoiceEmailPayload(params, recipient))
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
