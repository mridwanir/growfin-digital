import type { CSSProperties } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { Button, Link, Section, Text } from 'react-email'

import { sanitizeEmailHref } from '@/lib/email/sanitize'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { EmailLayout } from './_components/email-layout'

export interface AuthResetPasswordEmailProps {
  actionUrl: string
  locale?: AppLocale
}

const paragraphStyle: CSSProperties = {
  color: '#334155',
  fontSize: '15px',
  lineHeight: '24px',
  margin: '0 0 24px 0',
}

const ctaSectionStyle: CSSProperties = {
  margin: '0 0 24px 0',
  textAlign: 'center',
}

const buttonStyle: CSSProperties = {
  backgroundColor: '#2563eb',
  borderRadius: '6px',
  boxSizing: 'border-box',
  color: '#ffffff',
  display: 'inline-block',
  fontSize: '15px',
  fontWeight: 600,
  padding: '12px 24px',
  textDecoration: 'none',
}

const fallbackStyle: CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  lineHeight: '20px',
  margin: '0',
  wordBreak: 'break-all',
}

const fallbackLinkStyle: CSSProperties = {
  color: '#2563eb',
  textDecoration: 'underline',
}

export default function AuthResetPasswordEmail({
  actionUrl,
  locale = DEFAULT_LOCALE,
}: AuthResetPasswordEmailProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'auth')
  const safeActionUrl = sanitizeEmailHref(actionUrl)

  const heading = t('emails.resetPassword.heading')
  const intro = t('emails.resetPassword.intro')
  const cta = t('emails.resetPassword.cta')
  const fallbackLabel = t('emails.resetPassword.fallback')
  const footer = t('emails.resetPassword.footer')

  return (
    <EmailLayout footerText={footer} heading={heading} locale={resolvedLocale} previewText={intro}>
      <Text style={paragraphStyle}>{intro}</Text>
      <Section style={ctaSectionStyle}>
        <Button href={safeActionUrl} style={buttonStyle}>
          {cta}
        </Button>
      </Section>
      <Text style={fallbackStyle}>
        {fallbackLabel}
        <br />
        <Link href={safeActionUrl} style={fallbackLinkStyle}>
          {safeActionUrl}
        </Link>
      </Text>
    </EmailLayout>
  )
}

AuthResetPasswordEmail.PreviewProps = {
  actionUrl: 'https://meracikweb.id/reset-password?token=preview-reset-token',
  locale: 'id',
} satisfies AuthResetPasswordEmailProps
