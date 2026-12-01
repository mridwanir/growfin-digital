import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'
import { Suspense } from 'react'

import {
  buildFooterLabels,
  buildHelpPageLabels,
  buildMarketingMetadata,
  buildNavbarLabels,
  HelpCenter,
} from '@/features/marketing'
import { HelpAuthActions, HelpAuthActionsFallback } from '@/features/marketing/server'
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

  setRequestLocale(rawLocale)
  const t = await getTranslations({ locale: rawLocale, namespace: 'marketing' })

  const labels = buildHelpPageLabels(t)
  const navbarLabels = buildNavbarLabels(t)
  const authActionProps = {
    backToDashboardLabel: labels.backToDashboard,
    loginLabel: navbarLabels.login,
    registerLabel: navbarLabels.register,
  }

  return (
    <HelpCenter
      footerLabels={buildFooterLabels(t)}
      labels={labels}
      locale={rawLocale}
      navbarLabels={navbarLabels}
      desktopActionsSlot={
        <Suspense
          fallback={
            <HelpAuthActionsFallback
              loginLabel={navbarLabels.login}
              registerLabel={navbarLabels.register}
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
              loginLabel={navbarLabels.login}
              registerLabel={navbarLabels.register}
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
              loginLabel={navbarLabels.login}
              registerLabel={navbarLabels.register}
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
