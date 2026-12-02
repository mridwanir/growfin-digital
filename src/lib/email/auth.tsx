import type { CreateEmailResponse } from 'resend'

import type { AppLocale } from '@/lib/i18n/locales'

import AuthResetPasswordEmail from '@/emails/auth-reset-password-email'
import AuthVerificationEmail from '@/emails/auth-verification-email'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { renderEmailHtml } from './render'
import { sendTransactionalEmail } from './resend'
import { sanitizeEmailHref } from './sanitize'

import 'server-only'

export interface SendAuthActionEmailParams {
  actionUrl: string
  locale?: AppLocale
  to: string
}

export async function sendPasswordResetEmail({
  actionUrl,
  locale,
  to,
}: SendAuthActionEmailParams): Promise<CreateEmailResponse> {
  const resolvedLocale = resolveSupportedLocale(locale)
  const safeActionUrl = sanitizeEmailHref(actionUrl)
  const t = createLocaleTranslator(resolvedLocale, 'auth')
  const html = await renderEmailHtml(
    <AuthResetPasswordEmail actionUrl={safeActionUrl} locale={resolvedLocale} />,
  )

  return sendTransactionalEmail({
    html,
    subject: t('emails.resetPassword.subject'),
    to,
  })
}

export async function sendVerificationEmail({
  actionUrl,
  locale,
  to,
}: SendAuthActionEmailParams): Promise<CreateEmailResponse> {
  const resolvedLocale = resolveSupportedLocale(locale)
  const safeActionUrl = sanitizeEmailHref(actionUrl)
  const t = createLocaleTranslator(resolvedLocale, 'auth')
  const html = await renderEmailHtml(
    <AuthVerificationEmail actionUrl={safeActionUrl} locale={resolvedLocale} />,
  )

  return sendTransactionalEmail({
    html,
    subject: t('emails.verification.subject'),
    to,
  })
}
