import { createLoader, createSerializer, parseAsStringLiteral } from 'nuqs/server'

import { ANALYTICS_RANGES } from '@/features/analytics'

export const DASHBOARD_SETTINGS_TABS = ['general', 'hours', 'billing', 'domain'] as const
export type DashboardSettingsTab = (typeof DASHBOARD_SETTINGS_TABS)[number]

export const settingsSearchParams = {
  tab: parseAsStringLiteral(DASHBOARD_SETTINGS_TABS).withDefault('general'),
}

const serializeSettingsUrl = createSerializer(settingsSearchParams, {
  clearOnDefault: false,
})

export function serializeSettingsTabHref(tab?: DashboardSettingsTab): string {
  return tab ? serializeSettingsUrl('/dashboard/settings', { tab }) : '/dashboard/settings'
}

export function buildDashboardSettingsHref(tab?: DashboardSettingsTab): string {
  return serializeSettingsTabHref(tab)
}
export const dashboardSearchParams = {
  range: parseAsStringLiteral(ANALYTICS_RANGES).withDefault('30d'),
}

export const loadDashboardSearchParams = createLoader(dashboardSearchParams)
