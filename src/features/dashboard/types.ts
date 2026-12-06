import type { DashboardSettingsTab } from './search-params'
import type {
  BusinessType,
  IndonesianTimeZone,
  OperatingHours,
  StoreStatus,
  SubscriptionTier,
  Tenant,
  TransactionIntent,
} from '@/db/schema/auth'
import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { MerchantTenantSummary } from '@/features/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { DASHBOARD_SETTINGS_TABS } from './search-params'

export const SETTINGS_TABS = DASHBOARD_SETTINGS_TABS
export type SettingsTab = DashboardSettingsTab

const SETTINGS_TAB_SET: ReadonlySet<string> = new Set(SETTINGS_TABS)

export function resolveSettingsTab(tab?: string | null): SettingsTab {
  return tab && SETTINGS_TAB_SET.has(tab) ? (tab as SettingsTab) : 'general'
}
export type TenantSettings = Tenant
export type { MerchantTenantSummary }

export interface UpdateTenantSettingsInput {
  address?: string | null
  businessType?: BusinessType | null
  category?: string | null
  city?: string | null
  defaultLocale?: AppLocale
  name?: string
  operatingHours?: OperatingHours
  phone?: string | null
  timeZone?: IndonesianTimeZone
  transactionIntent?: TransactionIntent
}

export interface OverviewTenant {
  address: string | null
  businessType: BusinessType | null
  category: string | null
  city: string | null
  customDomain: string | null
  domainActiveUntil: Date | null
  id: string
  name: string
  packageTier: SubscriptionTier | null
  phone: string | null
  siteActiveUntil: Date | null
  slug: string
  status: StoreStatus
  timeZone: IndonesianTimeZone
  transactionIntent: TransactionIntent
}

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
  timeZone?: IndonesianTimeZone | null
  transactionIntent?: string | null
}

export interface DashboardOverviewData {
  metrics: TenantAnalyticsMetrics
  range: AnalyticsRange
  tenant: OverviewTenant
  userName: string
}
