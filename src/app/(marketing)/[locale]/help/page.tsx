import type { Metadata } from 'next'

import { getTranslations, setRequestLocale } from 'next-intl/server'
import NextLink from 'next/link'
import { notFound } from 'next/navigation'
import { locale as getRootLocale } from 'next/root-params'
import { Suspense } from 'react'

import { buttonVariants } from '@/components/ui/button'
import { getSession } from '@/features/auth/server'
import { buildMarketingMetadata, HelpCenter } from '@/features/marketing'
import { isSupportedLocale, resolveSupportedLocale } from '@/lib/i18n/locales'

const MARKETING_COPYRIGHT_YEAR = '2026'

interface HelpPageProps {
  params: Promise<{ locale: string }>
}

interface HelpAuthActionsProps {
  backToDashboardLabel: string
  loginLabel: string
  registerLabel: string
  variant: 'desktop' | 'mobile'
}

interface HelpAuthActionsFallbackProps {
  loginLabel: string
  registerLabel: string
  variant: 'desktop' | 'mobile'
}

function HelpAuthActionsFallback({
  loginLabel,
  registerLabel,
  variant,
}: HelpAuthActionsFallbackProps) {
  if (variant === 'mobile') {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <NextLink className={buttonVariants({ size: 'sm', variant: 'ghost' })} href="/login">
          {loginLabel}
        </NextLink>
        <NextLink className={buttonVariants({ size: 'sm', variant: 'primary' })} href="/register">
          {registerLabel}
        </NextLink>
      </div>
    )
  }

  return (
    <>
      <NextLink className={buttonVariants({ size: 'lg', variant: 'ghost' })} href="/login">
        {loginLabel}
      </NextLink>
      <NextLink className={buttonVariants({ size: 'lg', variant: 'primary' })} href="/register">
        {registerLabel}
      </NextLink>
    </>
  )
}

async function HelpAuthActions({
  backToDashboardLabel,
  loginLabel,
  registerLabel,
  variant,
}: HelpAuthActionsProps) {
  const sessionResult = await getSession()

  if (sessionResult.data?.user) {
    return (
      <NextLink
        href="/dashboard"
        className={buttonVariants({
          size: variant === 'mobile' ? 'sm' : 'lg',
          variant: 'primary',
        })}
      >
        {backToDashboardLabel}
      </NextLink>
    )
  }

  return (
    <HelpAuthActionsFallback
      loginLabel={loginLabel}
      registerLabel={registerLabel}
      variant={variant}
    />
  )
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

  const backToDashboardLabel = t('help.backToDashboard')
  const loginLabel = t('navbar.login')
  const registerLabel = t('navbar.register')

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
          <HelpAuthActions
            backToDashboardLabel={backToDashboardLabel}
            loginLabel={loginLabel}
            registerLabel={registerLabel}
            variant="desktop"
          />
        </Suspense>
      }
      footerLabels={{
        copyright: t('footer.copyright', { year: MARKETING_COPYRIGHT_YEAR }),
        privacyLink: t('footer.privacyLink'),
        tagline: t('footer.tagline'),
        termsLink: t('footer.termsLink'),
      }}
      labels={{
        backToDashboard: backToDashboardLabel,
        emailCta: t('help.emailCta'),
        faqHeading: t('help.faqHeading'),
        faqSubhead: t('help.faqSubhead'),
        guidesHeading: t('help.guidesHeading'),
        guidesSubhead: t('help.guidesSubhead'),
        subtitle: t('help.subtitle'),
        supportHeading: t('help.supportHeading'),
        supportSubhead: t('help.supportSubhead'),
        title: t('help.title'),
        whatsappCta: t('help.whatsappCta'),
        whatsappMessage: t('help.whatsappMessage'),
        faqs: {
          analyticsPrivacy: {
            answer: t('help.faqs.analyticsPrivacy.answer'),
            question: t('help.faqs.analyticsPrivacy.question'),
          },
          customDomain: {
            answer: t('help.faqs.customDomain.answer'),
            question: t('help.faqs.customDomain.question'),
          },
          draftStatus: {
            answer: t('help.faqs.draftStatus.answer'),
            question: t('help.faqs.draftStatus.question'),
          },
          whatsappButton: {
            answer: t('help.faqs.whatsappButton.answer'),
            question: t('help.faqs.whatsappButton.question'),
          },
        },
        guides: {
          billing: {
            ctaLabel: t('help.guides.billing.ctaLabel'),
            description: t('help.guides.billing.description'),
            title: t('help.guides.billing.title'),
          },
          editor: {
            ctaLabel: t('help.guides.editor.ctaLabel'),
            description: t('help.guides.editor.description'),
            title: t('help.guides.editor.title'),
          },
          googleMaps: {
            ctaLabel: t('help.guides.googleMaps.ctaLabel'),
            description: t('help.guides.googleMaps.description'),
            title: t('help.guides.googleMaps.title'),
          },
          products: {
            ctaLabel: t('help.guides.products.ctaLabel'),
            description: t('help.guides.products.description'),
            title: t('help.guides.products.title'),
          },
          whatsapp: {
            ctaLabel: t('help.guides.whatsapp.ctaLabel'),
            description: t('help.guides.whatsapp.description'),
            title: t('help.guides.whatsapp.title'),
          },
        },
      }}
      mobileActionsSlot={
        <Suspense
          fallback={
            <HelpAuthActionsFallback
              loginLabel={loginLabel}
              registerLabel={registerLabel}
              variant="mobile"
            />
          }
        >
          <HelpAuthActions
            backToDashboardLabel={backToDashboardLabel}
            loginLabel={loginLabel}
            registerLabel={registerLabel}
            variant="mobile"
          />
        </Suspense>
      }
      navbarLabels={{
        closeMenu: t('navbar.closeMenu'),
        faq: t('navbar.faq'),
        features: t('navbar.features'),
        help: t('navbar.help'),
        login: loginLabel,
        menuDescription: t('navbar.menuDescription'),
        menuTitle: t('navbar.menuTitle'),
        openMenu: t('navbar.openMenu'),
        pricing: t('navbar.pricing'),
        register: registerLabel,
        skipToContent: t('navbar.skipToContent'),
        themes: t('navbar.themes'),
      }}
    />
  )
}
