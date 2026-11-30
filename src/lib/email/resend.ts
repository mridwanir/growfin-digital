import type { AppLocale } from '@/lib/i18n/locales'

import { Resend } from 'resend'

import { env } from '@/lib/env'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export const resend = new Resend(env.RESEND_API_KEY || 're_mock_test_key')

const DEFAULT_FROM = env.EMAIL_FROM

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
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111;">
        <h2 style="font-size: 22px; font-weight: 700; margin-bottom: 16px;">${t('emails.otp.heading', { appName })}</h2>
        <p style="font-size: 15px; line-height: 1.5; color: #444; margin-bottom: 24px;">${t('emails.otp.intro', { appName })}</p>
        <div style="background-color: #f3f4f6; border-radius: 8px; padding: 16px 24px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #000;">${code}</span>
        </div>
        <p style="font-size: 13px; color: #888;">${t('emails.otp.footer')}</p>
      </div>
    `,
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
    html: `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #111;">
        <h2 style="font-size: 22px; font-weight: 700; margin-bottom: 16px;">${t('emails.magicLink.heading', { appName })}</h2>
        <p style="font-size: 15px; line-height: 1.5; color: #444; margin-bottom: 24px;">${t('emails.magicLink.intro', { appName })}</p>
        <div style="text-align: center; margin-bottom: 28px;">
          <a href="${linkUrl}" style="background-color: #000; color: #fff; text-decoration: none; padding: 12px 24px; border-radius: 6px; font-size: 15px; font-weight: 600; display: inline-block;">${t('emails.magicLink.cta', { appName })}</a>
        </div>
        <p style="font-size: 13px; color: #666; word-break: break-all;">${t('emails.magicLink.fallback')}<br/><a href="${linkUrl}" style="color: #2563eb;">${linkUrl}</a></p>
        <p style="font-size: 13px; color: #888; margin-top: 24px;">${t('emails.magicLink.footer')}</p>
      </div>
    `,
  })

  if (error) {
    throw new Error(`Failed to send magic link email: ${error.message}`)
  }

  return data
}
