import type { TenantAnalyticsMetrics } from '@/features/analytics'

import { describe, expect, it } from 'vitest'

import { serializeOverviewReportToCsv } from './overview-csv'

function createMetricsFixture(): TenantAnalyticsMetrics {
  return {
    range: '7d',
    activitySeries: [
      {
        bucketKey: '2026-11-29',
        bucketLabel: '2026-11-29',
        dispatches: 2,
        views: 45,
      },
      {
        bucketKey: '2026-11-30',
        bucketLabel: '2026-11-30',
        dispatches: 5,
        views: 80,
      },
    ],
    categoryInterest: {
      totalClicks: 24,
      items: [
        {
          name: 'Signature Coffee',
          categoryId: 'cat-1',
          clicks: 24,
          sharePercent: 100,
        },
      ],
    },
    checkoutFunnel: [
      { count: 125, dropPercent: null, step: 'storefront_views' },
      { count: 40, dropPercent: 68, step: 'product_clicks' },
      { count: 20, dropPercent: 50, step: 'tray_additions' },
      { count: 12, dropPercent: 40, step: 'checkout_starts' },
      { count: 7, dropPercent: 41.7, step: 'whatsapp_dispatches' },
    ],
    kpis: {
      checkoutStarts: 12,
      conversionRate: 10,
      conversionRateDelta: 2.5,
      conversionRatePrevious: 7.5,
      storefrontViews: 125,
      storefrontViewsDeltaPercent: 25,
      storefrontViewsPrevious: 100,
      uniqueDailyVisits: 70,
      uniqueDailyVisitsDeltaPercent: 16.7,
      uniqueDailyVisitsPrevious: 60,
      whatsappDispatches: 7,
      whatsappDispatchesDeltaPercent: 40,
      whatsappDispatchesPrevious: 5,
    },
    popularProducts: [
      {
        name: 'Es Kopi "Awan"',
        basePrice: 28000,
        categoryName: 'Minuman, Dingin',
        clicks: 18,
        dispatches: 5,
        imageUrl: null,
        productId: 'prod-1',
      },
    ],
    trafficSources: {
      totalVisits: 100,
      items: [
        {
          channelKey: 'direct',
          deltaPercent: 20,
          isCanonicalGroup: true,
          label: 'Direct & Bookmarks',
          previousVisits: 50,
          sharePercent: 60,
          visits: 60,
        },
        {
          channelKey: 'instagram.com',
          deltaPercent: null,
          isCanonicalGroup: false,
          label: 'instagram.com',
          previousVisits: 0,
          sharePercent: 40,
          visits: 40,
        },
      ],
      topDriver: {
        channelKey: 'direct',
        deltaPercent: 20,
        isCanonicalGroup: true,
        label: 'Direct & Bookmarks',
        previousVisits: 50,
        sharePercent: 60,
        visits: 60,
      },
    },
  }
}

describe('serializeOverviewReportToCsv', () => {
  it('emits UTF-8 BOM, CRLF row endings, and localized English headers and sections without revenue totals', () => {
    const csv = serializeOverviewReportToCsv(
      {
        generatedAt: new Date('2026-12-01T05:30:00.000Z'),
        metrics: createMetricsFixture(),
        tenantName: 'Kopi Senja',
        tenantSlug: 'kopi-senja',
      },
      { locale: 'en' },
    )

    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv.includes('\r\n')).toBe(true)
    expect(csv.replaceAll('\r\n', '')).not.toContain('\n')

    expect(csv).toContain('Storefront Analytics Overview Report')
    expect(csv).toContain('Tenant,Kopi Senja (kopi-senja)')
    expect(csv).toContain('Range,Last 7 days')
    expect(csv).toContain('Summary KPIs')
    expect(csv).toContain('Metric,Value,Prior Period,Change')
    expect(csv).toContain("Storefront Views,125,100,'+25%")
    expect(csv).toContain("Unique Daily Visits,70,60,'+16.7%")
    expect(csv).toContain("WhatsApp Dispatches,7,5,'+40%")
    expect(csv).toContain('Checkout Starts,12,,')
    expect(csv).toContain("Conversion Rate (%),10%,7.5%,'+2.5%")

    expect(csv).toContain('Storefront Activity')
    expect(csv).toContain('Bucket (WIB),Storefront Views,WhatsApp Dispatches')
    expect(csv).toContain('Nov 29,45,2')
    expect(csv).toContain('Nov 30,80,5')

    expect(csv).toContain('Traffic Sources')
    expect(csv).toContain('Acquisition Channel,Visits,Share (%),Prior Period,Change')
    expect(csv).toContain("Direct & Bookmarks,60,60%,50,'+20%")
    expect(csv).toContain('instagram.com,40,40%,0,')
    expect(csv).toContain('"Es Kopi ""Awan""","Minuman, Dingin",28000,18,5')

    expect(csv).not.toContain('Total Revenue')
    expect(csv).not.toContain('Average Order Value')
    expect(csv).not.toContain('Items Sold')
  })

  it('localizes report headers, metric names, and canonical channels into Indonesian when locale is id', () => {
    const csv = serializeOverviewReportToCsv(
      {
        generatedAt: new Date('2026-12-01T05:30:00.000Z'),
        metrics: createMetricsFixture(),
        tenantName: 'Kopi Senja',
        tenantSlug: 'kopi-senja',
      },
      { locale: 'id' },
    )

    expect(csv).toContain('Laporan Ringkasan Analitik Etalase')
    expect(csv).toContain('Rentang,7 hari terakhir')
    expect(csv).toContain('Ringkasan KPI')
    expect(csv).toContain('Metrik,Nilai,Periode Sebelumnya,Perubahan')
    expect(csv).toContain("Tayangan Etalase,125,100,'+25%")
    expect(csv).toContain(`Kunjungan Unik Harian,70,60,"'+16,7%"`)
    expect(csv).toContain("Langsung & Bookmark,60,60%,50,'+20%")
    expect(csv).toContain('Produk,Kategori,Harga Dasar (IDR),Klik,WhatsApp')
  })

  it('prefixes spreadsheet formula triggers (=, +, -, @, tab, CR) and quotes RFC 4180 special characters', () => {
    const metrics = createMetricsFixture()
    metrics.trafficSources.items = [
      {
        channelKey: '+evil.example',
        deltaPercent: null,
        isCanonicalGroup: false,
        label: '+SUM(A1:A2)',
        previousVisits: 0,
        sharePercent: 50,
        visits: 10,
      },
      {
        channelKey: '-dash.example',
        deltaPercent: null,
        isCanonicalGroup: false,
        label: '-1+1',
        previousVisits: 0,
        sharePercent: 50,
        visits: 10,
      },
    ]
    metrics.popularProducts = [
      {
        name: '=HYPERLINK("https://evil.test","Click")',
        basePrice: 15000,
        categoryName: '@cat',
        clicks: 3,
        dispatches: 1,
        imageUrl: null,
        productId: 'prod-evil-1',
      },
      {
        name: '\rCarriageItem',
        basePrice: 12000,
        categoryName: '\tTabCat',
        clicks: 2,
        dispatches: 0,
        imageUrl: null,
        productId: 'prod-evil-2',
      },
    ]

    const csv = serializeOverviewReportToCsv(
      {
        generatedAt: new Date('2026-12-01T05:30:00.000Z'),
        metrics,
        tenantName: '=CMD()',
        tenantSlug: 'evil-shop',
      },
      { locale: 'en' },
    )

    expect(csv).toContain("Tenant,'=CMD() (evil-shop)")
    expect(csv).toContain("'+SUM(A1:A2),10,50%,0,")
    expect(csv).toContain("'-1+1,10,50%,0,")
    expect(csv).toContain(`"'\rCarriageItem",'\tTabCat,12000,2,0`)
  })
})
