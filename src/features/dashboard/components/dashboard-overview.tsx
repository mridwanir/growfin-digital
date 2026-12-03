import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { ChevronRightIcon, ExternalLink, Home } from 'lucide-react'
import Link from 'next/link'
import { Suspense } from 'react'

import { buttonVariants } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { createEmptyAnalyticsMetrics, resolveAnalyticsRange } from '@/features/analytics'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { CatalogRetryBanner } from './catalog-retry-banner'
import {
  buildCatalogRetryBannerLabels,
  buildOverviewCsvLabels,
  buildOverviewKpiCardsLabels,
  buildOverviewRangeSelectLabels,
} from './labels'
import { ActivityChart } from './overview/activity-chart'
import { CategoryInterestCard } from './overview/category-interest-card'
import { CheckoutFunnelCard } from './overview/checkout-funnel-card'
import { DraftLaunchBanner } from './overview/draft-launch-banner'
import { ExportCsvButton } from './overview/export-csv-button'
import { OverviewKpiCards } from './overview/kpi-cards'
import { OverviewRangeSelect } from './overview/overview-range-select'
import { PopularProductsCard } from './overview/popular-products-card'
import { StorefrontProfileCard } from './overview/storefront-profile-card'
import { TrafficSourcesCard } from './overview/traffic-sources-card'

export interface DashboardOverviewTenant {
  businessType?: string | null
  category?: string | null
  city?: string | null
  customDomain?: string | null
  domainActiveUntil?: Date | null
  id: string
  name: string
  packageTier?: string | null
  phone?: string | null
  siteActiveUntil?: Date | null
  slug: string
  status?: string | null
  transactionIntent?: string | null
}

export interface DashboardOverviewProps {
  baseDomain?: string
  locale?: AppLocale
  metrics?: TenantAnalyticsMetrics | null
  productCount?: number
  range?: AnalyticsRange
  tenant: DashboardOverviewTenant
  userName?: string | null
}

export function DashboardOverview({
  baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN,
  locale,
  metrics,
  productCount,
  range,
  tenant,
  userName,
}: DashboardOverviewProps) {
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const resolvedRange = resolveAnalyticsRange(range ?? metrics?.range)
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  const analytics = metrics ?? createEmptyAnalyticsMetrics(resolvedRange)

  const trimmedUserName = userName?.trim() ?? ''
  const greeting =
    trimmedUserName.length > 0
      ? t('overview.greetingNamed', { name: trimmedUserName })
      : t('overview.greetingFallback')

  const isPublished = tenant.status === 'published'
  const activeCustomDomain = !entitlements.isDomainExpired ? tenant.customDomain?.trim() : null
  const host = activeCustomDomain || `${tenant.slug}.${baseDomain}`
  const publicStorefrontUrl = `https://${host}`
  const storefrontHref = isPublished ? publicStorefrontUrl : `/preview/${tenant.slug}`
  const showDraftLaunchBanner = tenant.status === 'draft' || tenant.packageTier == null

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-1.5">
          <nav
            aria-label={t('overview.breadcrumbLabel')}
            className="text-secondary flex items-center gap-1.5 text-xs font-medium"
          >
            <Link
              aria-label={t('overview.breadcrumbHome')}
              className="hover:text-primary focus-visible:outline-focus inline-flex items-center rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/dashboard"
            >
              <Home aria-hidden="true" className="size-3.5" />
              <span className="sr-only">{t('overview.breadcrumbHome')}</span>
            </Link>
            <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            <span className="text-primary">{t('overview.breadcrumbOverview')}</span>
          </nav>

          <h1 className="font-heading text-h2 text-primary font-semibold tracking-tight text-balance">
            {greeting}
          </h1>
          <p className="text-secondary text-sm">{t('overview.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Suspense fallback={<Skeleton className="h-10 min-w-36 rounded-md" />}>
            <OverviewRangeSelect labels={buildOverviewRangeSelectLabels(t)} range={resolvedRange} />
          </Suspense>
          <ExportCsvButton
            csvLabels={buildOverviewCsvLabels(t)}
            label={t('overview.actions.exportCsv')}
            locale={resolvedLocale}
            metrics={analytics}
            range={resolvedRange}
            tenantName={tenant.name}
            tenantSlug={tenant.slug}
          />
          <Link
            className={buttonVariants({ size: 'default', variant: 'default' })}
            href={storefrontHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            {isPublished
              ? t('overview.actions.openStorefront')
              : t('overview.actions.previewDraft')}
            <ExternalLink aria-hidden="true" className="size-4" />
          </Link>
        </div>
      </header>

      {showDraftLaunchBanner && (
        <DraftLaunchBanner baseDomain={baseDomain} locale={resolvedLocale} slug={tenant.slug} />
      )}

      {productCount === 0 && <CatalogRetryBanner labels={buildCatalogRetryBannerLabels(t)} />}

      <OverviewKpiCards
        kpis={analytics.kpis}
        labels={buildOverviewKpiCardsLabels(t)}
        locale={resolvedLocale}
        range={resolvedRange}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <ActivityChart
            activitySeries={analytics.activitySeries}
            locale={resolvedLocale}
            range={resolvedRange}
          />
        </div>
        <div className="lg:col-span-5">
          <CategoryInterestCard
            categoryInterest={analytics.categoryInterest}
            locale={resolvedLocale}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <TrafficSourcesCard
            locale={resolvedLocale}
            range={resolvedRange}
            trafficSources={analytics.trafficSources}
          />
        </div>
        <div className="lg:col-span-8">
          <CheckoutFunnelCard checkoutFunnel={analytics.checkoutFunnel} locale={resolvedLocale} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <StorefrontProfileCard
            locale={resolvedLocale}
            storefrontUrl={publicStorefrontUrl}
            tenant={tenant}
          />
        </div>
        <div className="lg:col-span-6">
          <PopularProductsCard
            locale={resolvedLocale}
            popularProducts={analytics.popularProducts}
            storefrontUrl={publicStorefrontUrl}
          />
        </div>
      </div>
    </div>
  )
}
