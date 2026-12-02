import type { CSSProperties } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { Button, Column, Link, Row, Section, Text } from 'react-email'

import { isSubscriptionTier } from '@/features/billing/plans'
import { buildSupportWhatsAppUrl, SUPPORT_CONFIG } from '@/lib/config/support'
import { sanitizeEmailHref } from '@/lib/email/sanitize'
import { createLocaleFormatter, formatCurrency } from '@/lib/i18n/format'
import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { EmailLayout } from './_components/email-layout'

export interface SubscriptionInvoiceEmailProps {
  amount: number
  businessName: string
  locale?: AppLocale
  orderId: string
  packageTier?: string | null
  paidAt: Date | string
  paymentMethod?: string | null
  siteUrl: string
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

const paragraphStyle: CSSProperties = {
  color: '#334155',
  fontSize: '15px',
  lineHeight: '24px',
  margin: '0 0 20px 0',
}

const detailsBoxStyle: CSSProperties = {
  backgroundColor: '#f8fafc',
  border: '1px solid #e2e8f0',
  borderRadius: '8px',
  margin: '0 0 24px 0',
  padding: '16px 20px',
}

const detailRowStyle: CSSProperties = {
  borderBottom: '1px solid #e2e8f0',
}

const totalRowStyle: CSSProperties = {
  paddingTop: '8px',
}

const labelColumnStyle: CSSProperties = {
  color: '#64748b',
  fontSize: '14px',
  lineHeight: '20px',
  padding: '8px 0',
  verticalAlign: 'top',
  width: '48%',
}

const valueColumnStyle: CSSProperties = {
  color: '#0f172a',
  fontSize: '14px',
  fontWeight: 600,
  lineHeight: '20px',
  padding: '8px 0',
  textAlign: 'right',
  verticalAlign: 'top',
  width: '52%',
}

const totalLabelColumnStyle: CSSProperties = {
  color: '#0f172a',
  fontSize: '15px',
  fontWeight: 700,
  lineHeight: '22px',
  padding: '12px 0 4px 0',
  width: '48%',
}

const totalValueColumnStyle: CSSProperties = {
  color: '#2563eb',
  fontSize: '16px',
  fontWeight: 700,
  lineHeight: '22px',
  padding: '12px 0 4px 0',
  textAlign: 'right',
  width: '52%',
}

const ctaSectionStyle: CSSProperties = {
  margin: '0 0 8px 0',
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

const footerTextStyle: CSSProperties = {
  color: '#64748b',
  fontSize: '13px',
  lineHeight: '20px',
  margin: '0',
}

const footerLinkStyle: CSSProperties = {
  color: '#2563eb',
  textDecoration: 'none',
}

export default function SubscriptionInvoiceEmail({
  amount,
  businessName,
  locale = DEFAULT_LOCALE,
  orderId,
  packageTier,
  paidAt,
  paymentMethod,
  siteUrl,
}: SubscriptionInvoiceEmailProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'billing')
  const formatter = createLocaleFormatter(resolvedLocale)

  const safeSiteUrl = sanitizeEmailHref(siteUrl)
  const safeSupportWhatsAppUrl = sanitizeEmailHref(buildSupportWhatsAppUrl())
  const safeSupportMailtoUrl = sanitizeEmailHref(`mailto:${SUPPORT_CONFIG.email}`)

  const formattedAmount = formatCurrency(amount)
  const tierName = isSubscriptionTier(packageTier)
    ? t(`tiers.${packageTier}`)
    : t('tiers.defaultTitle')
  const formattedDateTime = formatter.dateTime(resolvePaidAtDate(paidAt), {
    day: 'numeric',
    hour: '2-digit',
    hour12: false,
    minute: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  const formattedDate = t('invoice.paidAtValue', { dateTime: formattedDateTime })
  const resolvedPaymentMethod = paymentMethod?.trim() || t('invoice.defaultPaymentMethod')

  const heading = t('invoice.heading')
  const intro = t('invoice.intro', { businessName })
  const cta = t('invoice.cta')
  const footerNote = t('invoice.footerNote')

  const footerContent = (
    <Text style={footerTextStyle}>
      {footerNote}
      <br />
      MeracikWeb ·{' '}
      <Link href={safeSupportWhatsAppUrl} style={footerLinkStyle}>
        WhatsApp
      </Link>{' '}
      ·{' '}
      <Link href={safeSupportMailtoUrl} style={footerLinkStyle}>
        {SUPPORT_CONFIG.email}
      </Link>
    </Text>
  )

  return (
    <EmailLayout
      footerContent={footerContent}
      heading={heading}
      locale={resolvedLocale}
      previewText={intro}
    >
      <Text style={paragraphStyle}>{intro}</Text>
      <Section style={detailsBoxStyle}>
        <Row style={detailRowStyle}>
          <Column style={labelColumnStyle}>{t('invoice.orderIdLabel')}</Column>
          <Column style={valueColumnStyle}>{orderId}</Column>
        </Row>
        <Row style={detailRowStyle}>
          <Column style={labelColumnStyle}>{t('invoice.tierLabel')}</Column>
          <Column style={valueColumnStyle}>{tierName}</Column>
        </Row>
        <Row style={detailRowStyle}>
          <Column style={labelColumnStyle}>{t('invoice.paymentMethodLabel')}</Column>
          <Column style={valueColumnStyle}>{resolvedPaymentMethod}</Column>
        </Row>
        <Row style={detailRowStyle}>
          <Column style={labelColumnStyle}>{t('invoice.paidAtLabel')}</Column>
          <Column style={valueColumnStyle}>{formattedDate}</Column>
        </Row>
        <Row style={totalRowStyle}>
          <Column style={totalLabelColumnStyle}>{t('invoice.totalLabel')}</Column>
          <Column style={totalValueColumnStyle}>{formattedAmount}</Column>
        </Row>
      </Section>
      <Section style={ctaSectionStyle}>
        <Button href={safeSiteUrl} style={buttonStyle}>
          {cta}
        </Button>
      </Section>
    </EmailLayout>
  )
}

SubscriptionInvoiceEmail.PreviewProps = {
  amount: 299000,
  businessName: 'Kopi Senja',
  locale: 'id',
  orderId: 'ORD-PREVIEW-001',
  packageTier: 'starter',
  paidAt: new Date('2026-03-15T17:30:00.000Z'),
  paymentMethod: 'QRIS',
  siteUrl: 'https://kopi-senja.meracikweb.id',
} satisfies SubscriptionInvoiceEmailProps
