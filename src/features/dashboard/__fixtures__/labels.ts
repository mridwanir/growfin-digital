import type {
  CatalogRetryBannerLabels,
  DashboardSidebarLabels,
  OverviewCsvLabels,
  OverviewKpiCardsLabels,
  OverviewRangeSelectLabels,
} from '../components/labels'
import type { AppLocale } from '@/lib/i18n/locales'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import {
  buildCatalogRetryBannerLabels,
  buildDashboardSidebarLabels,
  buildOverviewCsvLabels,
  buildOverviewKpiCardsLabels,
  buildOverviewRangeSelectLabels,
} from '../components/labels'

export function createTestDashboardSidebarLabels(locale: AppLocale = 'id'): DashboardSidebarLabels {
  return buildDashboardSidebarLabels(
    createTestLocaleTranslator(locale, 'dashboard'),
    createTestLocaleTranslator(locale, 'billing'),
  )
}

export function createTestOverviewCsvLabels(
  locale: AppLocale = 'id',
  timeZone?: IndonesianTimeZone,
): OverviewCsvLabels {
  return buildOverviewCsvLabels(createTestLocaleTranslator(locale, 'dashboard'), timeZone)
}

export function createTestOverviewRangeSelectLabels(
  locale: AppLocale = 'id',
): OverviewRangeSelectLabels {
  return buildOverviewRangeSelectLabels(createTestLocaleTranslator(locale, 'dashboard'))
}

export function createTestOverviewKpiCardsLabels(locale: AppLocale = 'id'): OverviewKpiCardsLabels {
  return buildOverviewKpiCardsLabels(createTestLocaleTranslator(locale, 'dashboard'))
}

export function createTestCatalogRetryBannerLabels(
  locale: AppLocale = 'id',
): CatalogRetryBannerLabels {
  return buildCatalogRetryBannerLabels(createTestLocaleTranslator(locale, 'dashboard'))
}
