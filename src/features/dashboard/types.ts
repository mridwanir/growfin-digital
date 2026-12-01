import type {
  BusinessType,
  OperatingHours,
  StoreStatus,
  SubscriptionTier,
  Tenant,
  TransactionIntent,
} from '@/db/schema/auth'
import type { AnalyticsRange, TenantAnalyticsMetrics } from '@/features/analytics'
import type { MerchantTenantSummary } from '@/features/auth'
import type { AppLocale } from '@/lib/i18n/locales'

export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }

export const SETTINGS_TABS = ['general', 'hours', 'billing', 'domain'] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]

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
  transactionIntent?: TransactionIntent
}

export interface SerializedOverviewTenant {
  address: string | null
  businessType: BusinessType | null
  category: string | null
  city: string | null
  customDomain: string | null
  domainActiveUntil: string | null
  id: string
  name: string
  packageTier: SubscriptionTier | null
  phone: string | null
  siteActiveUntil: string | null
  slug: string
  status: StoreStatus
  transactionIntent: TransactionIntent
}

export interface DashboardOverviewData {
  metrics: TenantAnalyticsMetrics
  range: AnalyticsRange
  tenant: SerializedOverviewTenant
  userName: string
}
