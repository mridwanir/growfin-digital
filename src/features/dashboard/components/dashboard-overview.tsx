import type { StoreStatus } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { ExternalLink, Package, Palette, Settings } from 'lucide-react'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { isSubscriptionTier, resolveTenantEntitlements } from '@/features/billing'
import { env } from '@/lib/env'

import { TenantStatusBadge, TenantTierBadge } from './tenant-badges'

export interface DashboardOverviewMetrics {
  checkoutCompletes: number
  checkoutStarts: number
  conversionRate: number
  pageViews: number
  topSources: Array<{ count: number; source: string }>
  uniqueVisitors: number
}

export interface DashboardOverviewTenant {
  address?: string | null
  category?: string | null
  city?: string | null
  customDomain?: string | null
  id: string
  name: string
  packageTier?: string | null
  phone?: string | null
  siteActiveUntil?: Date | string | null
  slug: string
  status?: string | null
}

export interface DashboardOverviewProps {
  baseDomain?: string
  locale?: AppLocale
  metrics?: DashboardOverviewMetrics | null
  tenant: DashboardOverviewTenant
}

export function DashboardOverview({
  baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN,
  locale,
  metrics,
  tenant,
}: DashboardOverviewProps) {
  const entitlements = resolveTenantEntitlements({
    customDomain: tenant.customDomain ?? null,
    domainActiveUntil: null,
    packageTier: isSubscriptionTier(tenant.packageTier) ? tenant.packageTier : null,
    siteActiveUntil: tenant.siteActiveUntil ?? null,
    status: (tenant.status as StoreStatus) ?? 'draft',
  })

  const analytics: DashboardOverviewMetrics = metrics ?? {
    checkoutCompletes: 0,
    checkoutStarts: 0,
    conversionRate: 0,
    pageViews: 0,
    topSources: [],
    uniqueVisitors: 0,
  }

  const liveUrl =
    tenant.status === 'published'
      ? `https://${tenant.slug}.${baseDomain}`
      : `/preview/${tenant.slug}`

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-primary text-2xl font-bold tracking-tight">
              {tenant.name}
            </h1>
            <TenantStatusBadge
              isPlanExpired={entitlements.isPlanExpired}
              locale={locale}
              status={tenant.status}
            />
            <TenantTierBadge locale={locale} tier={tenant.packageTier} />
          </div>
          <p className="text-secondary mt-1 text-sm">
            Ringkasan performa harian dan akses cepat pengelolaan toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
            href="/dashboard/products"
          >
            <Package className="mr-1.5 size-4" />
            Katalog Produk
          </Link>
          <Link
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
            href="/dashboard/settings"
          >
            <Settings className="mr-1.5 size-4" />
            Pengaturan
          </Link>
          <Link
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
            href="/dashboard/editor"
          >
            <Palette className="mr-1.5 size-4" />
            Editor Storefront
          </Link>
          <Link
            className={buttonVariants({ size: 'sm' })}
            href={liveUrl}
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLink className="mr-1.5 size-4" />
            Buka Website
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tayangan Hari Ini</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">{analytics.pageViews}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-secondary text-xs">Total kunjungan halaman storefront</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Pengunjung Unik</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {analytics.uniqueVisitors}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-secondary text-xs">Pengunjung teridentifikasi berbeda</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Mulai Checkout</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {analytics.checkoutStarts}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-secondary text-xs tabular-nums">
              {analytics.checkoutCompletes} transaksi selesai
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tingkat Konversi</CardDescription>
            <CardTitle className="text-2xl font-bold tabular-nums">
              {analytics.conversionRate}%
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-secondary text-xs">Rasio penyelesaian dari checkout</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Profil Toko</CardTitle>
            <CardDescription>Informasi ringkas usaha dan alamat storefront</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="border-separator flex items-center justify-between border-b pb-2">
              <span className="text-secondary">Kategori</span>
              <span className="text-primary font-medium">{tenant.category}</span>
            </div>
            <div className="border-separator flex items-center justify-between border-b pb-2">
              <span className="text-secondary">Domain Slug</span>
              <span className="text-primary font-mono text-xs">{tenant.slug}</span>
            </div>
            {tenant.customDomain && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">Custom Domain</span>
                <span className="text-accent-text font-mono text-xs">{tenant.customDomain}</span>
              </div>
            )}
            {tenant.city && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">Kota</span>
                <span className="text-primary">{tenant.city}</span>
              </div>
            )}
            {tenant.phone && (
              <div className="border-separator flex items-center justify-between border-b pb-2">
                <span className="text-secondary">Telepon / WhatsApp</span>
                <span className="text-primary tabular-nums">{tenant.phone}</span>
              </div>
            )}
            {tenant.address && (
              <div className="flex items-center justify-between">
                <span className="text-secondary">Alamat</span>
                <span className="text-primary max-w-[200px] truncate text-right">
                  {tenant.address}
                </span>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base font-semibold">Sumber Rujukan Teratas</CardTitle>
            <CardDescription>Kanal akuisisi pengunjung hari ini</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.topSources.length > 0 ? (
              <div className="flex flex-col gap-3">
                {analytics.topSources.map(source => (
                  <div
                    key={source.source}
                    className="border-separator flex items-center justify-between border-b pb-2 text-sm last:border-0 last:pb-0"
                  >
                    <span className="text-primary font-medium">{source.source}</span>
                    <span className="text-secondary font-mono text-xs tabular-nums">
                      {source.count} kunjungan
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-secondary flex flex-col items-center justify-center py-6 text-center text-sm">
                <p>Belum ada sumber rujukan tercatat hari ini.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
