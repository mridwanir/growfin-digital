import type { AppLocale } from '@/lib/i18n/locales'

import { Resend } from 'resend'

import { env } from '@/lib/env'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export const resend = new Resend(env.RESEND_API_KEY || 're_mock_test_key')

const DEFAULT_FROM = env.EMAIL_FROM

interface AuthEmailHtmlOptions {
  code?: string
  cta?: string
  ctaUrl?: string
  fallbackLabel?: string
  footer: string
  heading: string
  intro: string
}

export function renderAuthEmailHtml({
  code,
  cta,
  ctaUrl,
  fallbackLabel,
  footer,
  heading,
  intro,
}: AuthEmailHtmlOptions): string {
  const codeBlock = code
    ? `<div style="background-color: #f3f4f6; border-radius: 8px; padding: 16px 24px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #000;">${code}</span>
        </div>`
    : ''

  const ctaBlock =
    cta && ctaUrl
      ? `<div style="text-align: center; margin-bottom: 28px;">
          <a href="${ctaUrl}" style="background-color: #000; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 15px; font-weight: 600; display: inline-block;">${cta}</a>
        </div>`
      : ''

  const fallbackBlock =
    fallbackLabel && ctaUrl
      ? `<p style="font-size: 13px; color: #666; word-break: break-all;">${fallbackLabel}<br/><a href="${ctaUrl}" style="color: #2563eb;">${ctaUrl}</a></p>`
      : ''

  const footerStyle = ctaUrl
    ? 'font-size: 13px; color: #888; margin-top: 24px;'
    : 'font-size: 13px; color: #888;'

  return `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111;">
        <h2 style="font-size: 22px; font-weight: 700; margin-bottom: 16px;">${heading}</h2>
        <p style="font-size: 15px; line-height: 1.5; color: #444; margin-bottom: 24px;">${intro}</p>
        ${codeBlock}
        ${ctaBlock}
        ${fallbackBlock}
        <p style="${footerStyle}">${footer}</p>
      </div>
    `
}
export interface SendOtpEmailParams {
  email: string
  code: string
  appName?: string
  locale?: AppLocale
}

export interface SendMagicLinkEmailParams {
  email: string
  linkUrl: string
  appName?: string
  locale?: AppLocale
}

export async function sendOtpEmail({
  email,
  code,
  appName = 'MeracikWeb',
  locale = DEFAULT_LOCALE,
}: SendOtpEmailParams) {
  const t = createLocaleTranslator(resolveSupportedLocale(locale), 'auth')
  const { data, error } = await resend.emails.send({
    from: DEFAULT_FROM,
    subject: t('emails.otp.subject', { appName, code }),
    to: email,
    html: renderAuthEmailHtml({
      code,
      footer: t('emails.otp.footer'),
      heading: t('emails.otp.heading', { appName }),
      intro: t('emails.otp.intro', { appName }),
    }),
  })

  if (error) {
    throw new Error(`Failed to send OTP email: ${error.message}`)
  }

  return data
}

export async function sendMagicLinkEmail({
  email,
  linkUrl,
  appName = 'MeracikWeb',
  locale = DEFAULT_LOCALE,
}: SendMagicLinkEmailParams) {
  const t = createLocaleTranslator(resolveSupportedLocale(locale), 'auth')
  const { data, error } = await resend.emails.send({
    from: DEFAULT_FROM,
    subject: t('emails.magicLink.subject', { appName }),
    to: email,
    html: renderAuthEmailHtml({
      cta: t('emails.magicLink.cta', { appName }),
      ctaUrl: linkUrl,
      fallbackLabel: t('emails.magicLink.fallback'),
      footer: t('emails.magicLink.footer'),
      heading: t('emails.magicLink.heading', { appName }),
      intro: t('emails.magicLink.intro', { appName }),
    }),
  })

  if (error) {
    throw new Error(`Failed to send magic link email: ${error.message}`)
  }

  return data
}
