import type { SettingsTab } from './types'

import { createLoader, createSerializer, parseAsStringLiteral } from 'nuqs/server'

import { ANALYTICS_RANGES } from '@/features/analytics'

import { SETTINGS_TABS } from './types'

export const settingsSearchParams = {
  tab: parseAsStringLiteral(SETTINGS_TABS).withDefault('general'),
}

const serializeSettingsUrl = createSerializer(settingsSearchParams, {
  clearOnDefault: false,
})

export function serializeSettingsTabHref(tab?: SettingsTab): string {
  return tab ? serializeSettingsUrl('/dashboard/settings', { tab }) : '/dashboard/settings'
}

export const dashboardSearchParams = {
  range: parseAsStringLiteral(ANALYTICS_RANGES).withDefault('30d'),
}

export const loadDashboardSearchParams = createLoader(dashboardSearchParams)
