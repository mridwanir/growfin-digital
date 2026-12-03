import type { Metadata } from 'next'

import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'
import { Suspense } from 'react'

import {
  buildMarketingMetadata,
  HelpAuthActions,
  HelpAuthActionsFallback,
  HelpCenter,
} from '@/features/marketing/server'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

interface HelpPageProps {
  params: Promise<{ locale: string }>
}

export async function generateMetadata({ params }: HelpPageProps): Promise<Metadata> {
  const { locale } = await params
  const resolvedLocale = resolveSupportedLocale(locale)
  return buildMarketingMetadata(resolvedLocale, 'help')
}

export default async function HelpPage() {
  const rawLocale: unknown = await getRootLocale()

  if (!isSupportedLocale(rawLocale)) {
    notFound()
  }

  const t = await getTranslations({ locale: rawLocale, namespace: 'marketing' })
  const loginLabel = t('navbar.login')
  const registerLabel = t('navbar.register')
  const authActionProps = {
    backToDashboardLabel: t('help.backToDashboard'),
    loginLabel,
    registerLabel,
  }

  return (
    <HelpCenter
      locale={rawLocale}
      desktopActionsSlot={
        <Suspense
          fallback={
            <HelpAuthActionsFallback
              loginLabel={loginLabel}
              registerLabel={registerLabel}
              variant="desktop"
            />
          }
        >
          <HelpAuthActions {...authActionProps} variant="desktop" />
        </Suspense>
      }
      mobileDrawerActionsSlot={
        <Suspense
          fallback={
            <HelpAuthActionsFallback
              loginLabel={loginLabel}
              registerLabel={registerLabel}
              variant="mobile-drawer"
            />
          }
        >
          <HelpAuthActions {...authActionProps} variant="mobile-drawer" />
        </Suspense>
      }
      mobileHeaderActionSlot={
        <Suspense
          fallback={
            <HelpAuthActionsFallback
              loginLabel={loginLabel}
              registerLabel={registerLabel}
              variant="mobile-header"
            />
          }
        >
          <HelpAuthActions {...authActionProps} variant="mobile-header" />
        </Suspense>
      }
    />
  )
}
