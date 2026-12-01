import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { ChevronRightIcon, ExternalLink, Package, Palette, Settings } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { createEmptyAnalyticsMetrics, resolveAnalyticsRange } from '@/features/analytics'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { createLocaleFormatter } from '@/lib/i18n/format'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { CatalogRetryBanner } from './catalog-retry-banner'
import { DraftLaunchBanner } from './overview/draft-launch-banner'
import { OverviewKpiCards } from './overview/kpi-cards'
import { OverviewRangeSelect } from './overview/overview-range-select'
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
  const formatter = createLocaleFormatter(resolvedLocale)
  const resolvedRange = resolveAnalyticsRange(range ?? metrics?.range)
  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  const analytics = metrics ?? createEmptyAnalyticsMetrics(resolvedRange)

  const trimmedUserName = userName?.trim() ?? ''
  const greeting =
    trimmedUserName.length > 0
      ? t('overview.greetingNamed', { name: trimmedUserName })
      : t('overview.greetingFallback')

  const isPublished = tenant.status === 'published'
  const host = tenant.customDomain?.trim() || `${tenant.slug}.${baseDomain}`
  const storefrontHref = isPublished ? `https://${host}` : `/preview/${tenant.slug}`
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

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-base font-semibold">
                {t('overview.profile.title')}
              </CardTitle>
              <CardDescription>{t('overview.profile.description')}</CardDescription>
            </div>
            <Link
              className={buttonVariants({ size: 'sm', variant: 'outline' })}
              href="/dashboard/settings"
            >
              <Settings aria-hidden="true" className="size-3.5" />
              {t('overview.profile.editInSettings')}
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="border-separator flex items-center justify-between border-b pb-2">
              <span className="text-secondary">{t('overview.profile.name')}</span>
              <span className="text-primary font-medium">{tenant.name}</span>
            </div>
            {tenant.category && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">{t('overview.profile.category')}</span>
                <span className="text-primary font-medium">{tenant.category}</span>
              </div>
            )}
            <div className="border-separator flex items-center justify-between border-b pb-2">
              <span className="text-secondary">{t('overview.profile.slug')}</span>
              <span className="text-primary font-mono text-xs">{tenant.slug}</span>
            </div>
            {tenant.customDomain && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">{t('overview.profile.customDomain')}</span>
                <span className="text-accent-text font-mono text-xs">{tenant.customDomain}</span>
              </div>
            )}
            {tenant.city && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">{t('overview.profile.city')}</span>
                <span className="text-primary">{tenant.city}</span>
              </div>
            )}
            {tenant.phone && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">{t('overview.profile.phone')}</span>
                <span className="text-primary tabular-nums">{tenant.phone}</span>
              </div>
            )}
            {tenant.address && (
              <div className="flex items-center justify-between">
                <span className="text-secondary">{t('overview.profile.address')}</span>
                <span className="text-primary max-w-[200px] truncate text-right">
                  {tenant.address}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-base font-semibold">
                {t('overview.traffic.title')}
              </CardTitle>
              <CardDescription>{t('overview.traffic.description')}</CardDescription>
            </div>
            <Link
              className={buttonVariants({ size: 'sm', variant: 'outline' })}
              href="/dashboard/products"
            >
              <Package aria-hidden="true" className="size-3.5" />
              {t('overview.traffic.manageProducts')}
            </Link>
          </CardHeader>
          <CardContent>
            {analytics.trafficSources.items.length > 0 ? (
              <div className="flex flex-col gap-3">
                {analytics.trafficSources.items.slice(0, 5).map(source => (
                  <div
                    key={source.channelKey}
                    className="border-separator flex items-center justify-between border-b pb-2 text-sm last:border-0 last:pb-0"
                  >
                    <span className="text-primary font-medium">{source.label}</span>
                    <span className="text-secondary font-mono text-xs tabular-nums">
                      {t('overview.traffic.visitsCount', {
                        count: formatter.number(source.visits),
                      })}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-secondary flex flex-col items-center justify-center py-6 text-center text-sm">
                <p>{t('overview.traffic.empty')}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
