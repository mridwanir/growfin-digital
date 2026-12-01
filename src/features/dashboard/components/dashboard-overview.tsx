import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { ChevronRightIcon, ExternalLink, Palette } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { createEmptyAnalyticsMetrics, resolveAnalyticsRange } from '@/features/analytics'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { CatalogRetryBanner } from './catalog-retry-banner'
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
import { TenantStatusBadge, TenantTierBadge } from './tenant-badges'

export interface DashboardOverviewTenant {
  address?: string | null
  businessType?: string | null
  category?: string | null
  city?: string | null
  customDomain?: string | null
  domainActiveUntil?: Date | string | null
  id: string
  name: string
  packageTier?: string | null
  phone?: string | null
  siteActiveUntil?: Date | string | null
  slug: string
  status?: string | null
  transactionIntent?: string | null
}

export interface DashboardOverviewProps {
  baseDomain?: string
  locale?: AppLocale
  metrics?: TenantAnalyticsMetrics | null
  onExportDownload?: (csvContent: string, filename: string) => void
  productCount?: number
  range?: AnalyticsRange
  tenant: DashboardOverviewTenant
  userName?: string | null
}

export function DashboardOverview({
  baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN,
  locale,
  metrics,
  onExportDownload,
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
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex flex-col gap-1.5">
          <nav
            aria-label={t('overview.breadcrumbLabel')}
            className="text-secondary flex items-center gap-1.5 text-xs font-medium"
          >
            <Link
              className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
              href="/dashboard"
            >
              {t('overview.breadcrumbHome')}
            </Link>
            <ChevronRightIcon aria-hidden="true" className="size-3.5" />
            <span className="text-primary">{t('overview.breadcrumbOverview')}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
              {greeting}
            </h1>
            <TenantStatusBadge
              isPlanExpired={entitlements.isPlanExpired}
              locale={resolvedLocale}
              status={tenant.status}
            />
            <TenantTierBadge locale={resolvedLocale} tier={tenant.packageTier} />
          </div>
          <p className="text-secondary text-sm">{t('overview.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OverviewRangeSelect locale={resolvedLocale} range={resolvedRange} />
          <ExportCsvButton
            locale={resolvedLocale}
            metrics={analytics}
            range={resolvedRange}
            tenantName={tenant.name}
            tenantSlug={tenant.slug}
            onExportDownload={onExportDownload}
          />
          <Link
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
            href="/dashboard/editor"
          >
            <Palette aria-hidden="true" className="size-4" />
            {t('overview.actions.storefrontEditor')}
          </Link>
          <Link
            className={buttonVariants({ size: 'sm', variant: 'primary' })}
            href={storefrontHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            <ExternalLink aria-hidden="true" className="size-4" />
            {isPublished
              ? t('overview.actions.openStorefront')
              : t('overview.actions.previewDraft')}
          </Link>
        </div>
      </header>

      {showDraftLaunchBanner && (
        <DraftLaunchBanner baseDomain={baseDomain} locale={resolvedLocale} slug={tenant.slug} />
      )}

      {productCount === 0 && <CatalogRetryBanner />}

      <OverviewKpiCards kpis={analytics.kpis} locale={resolvedLocale} />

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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <TrafficSourcesCard locale={resolvedLocale} trafficSources={analytics.trafficSources} />
        <CheckoutFunnelCard checkoutFunnel={analytics.checkoutFunnel} locale={resolvedLocale} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <StorefrontProfileCard baseDomain={baseDomain} locale={resolvedLocale} tenant={tenant} />
        </div>
        <div className="lg:col-span-7">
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
