import type { AppLocale } from '@/lib/i18n/locales'

import { DEFAULT_LOCALE, resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { AuthEmailTemplate } from './_components/auth-email-template'

export interface AuthResetPasswordEmailProps {
  actionUrl: string
  locale?: AppLocale
}

export default function AuthResetPasswordEmail({
  actionUrl,
  locale = DEFAULT_LOCALE,
}: AuthResetPasswordEmailProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'auth')

  return (
    <AuthEmailTemplate
      actionUrl={actionUrl}
      cta={t('emails.resetPassword.cta')}
      fallbackLabel={t('emails.resetPassword.fallback')}
      footer={t('emails.resetPassword.footer')}
      heading={t('emails.resetPassword.heading')}
      intro={t('emails.resetPassword.intro')}
      locale={resolvedLocale}
    />
  )
}

AuthResetPasswordEmail.PreviewProps = {
  actionUrl: 'https://meracikweb.id/reset-password?token=preview-reset-token',
  locale: 'id',
} satisfies AuthResetPasswordEmailProps
