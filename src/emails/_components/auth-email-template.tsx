import type { CSSProperties } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { Button, Link, Section, Text } from 'react-email'

import { sanitizeEmailHref } from '@/lib/email/sanitize'

import { EmailLayout } from './email-layout'

export interface AuthEmailTemplateProps {
  actionUrl: string
  cta: string
  fallbackLabel: string
  footer: string
  heading: string
  intro: string
  locale: AppLocale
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

export function AuthEmailTemplate({
  actionUrl,
  cta,
  fallbackLabel,
  footer,
  heading,
  intro,
  locale,
}: AuthEmailTemplateProps) {
  const safeActionUrl = sanitizeEmailHref(actionUrl)

  return (
    <EmailLayout footerText={footer} heading={heading} locale={locale} previewText={intro}>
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
