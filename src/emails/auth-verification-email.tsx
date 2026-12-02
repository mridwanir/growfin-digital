import type { AppLocale } from '@/lib/i18n/locales'

import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { AuthEmailTemplate } from './_components/auth-email-template'

export interface AuthVerificationEmailProps {
  actionUrl: string
  locale?: AppLocale
}

export default function AuthVerificationEmail({
  actionUrl,
  locale = DEFAULT_LOCALE,
}: AuthVerificationEmailProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'auth')

  return (
    <AuthEmailTemplate
      actionUrl={actionUrl}
      cta={t('emails.verification.cta')}
      fallbackLabel={t('emails.verification.fallback')}
      footer={t('emails.verification.footer')}
      heading={t('emails.verification.heading')}
      intro={t('emails.verification.intro')}
      locale={resolvedLocale}
    />
  )
}

AuthVerificationEmail.PreviewProps = {
  actionUrl: 'https://meracikweb.id/api/auth/verify-email?token=preview-verify-token',
  locale: 'id',
} satisfies AuthVerificationEmailProps
