import type { CSSProperties, ReactNode } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { Body, Container, Head, Heading, Hr, Html, Preview, Section, Text } from 'react-email'

export interface EmailLayoutProps {
  children: ReactNode
  footerContent?: ReactNode
  footerText?: string
  heading: string
  locale: AppLocale
  previewText: string
}

const bodyStyle: CSSProperties = {
  backgroundColor: '#f8fafc',
  color: '#0f172a',
  fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  margin: '0 auto',
  padding: '32px 16px',
}

const containerStyle: CSSProperties = {
  backgroundColor: '#ffffff',
  border: '1px solid #e2e8f0',
  borderRadius: '10px',
  margin: '0 auto',
  maxWidth: '580px',
  padding: '32px 28px',
}

const brandStyle: CSSProperties = {
  color: '#2563eb',
  fontSize: '15px',
  fontWeight: 700,
  letterSpacing: '-0.01em',
  margin: '0 0 12px 0',
}

const headingStyle: CSSProperties = {
  color: '#0f172a',
  fontSize: '22px',
  fontWeight: 700,
  lineHeight: '28px',
  margin: '0 0 16px 0',
}

const dividerStyle: CSSProperties = {
  borderColor: '#e2e8f0',
  margin: '28px 0 20px 0',
}

const footerTextStyle: CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  lineHeight: '20px',
  margin: '0',
}

export function EmailLayout({
  children,
  footerContent,
  footerText,
  heading,
  locale,
  previewText,
}: EmailLayoutProps) {
  return (
    <Html lang={locale}>
      <Head />
      <Body lang={locale} style={bodyStyle}>
        <Preview>{previewText}</Preview>
        <Container style={containerStyle}>
          <Text style={brandStyle}>MeracikWeb</Text>
          <Heading style={headingStyle}>{heading}</Heading>
          {children}
          <Hr style={dividerStyle} />
          <Section>
            {footerContent ??
              (footerText ? <Text style={footerTextStyle}>{footerText}</Text> : null)}
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
