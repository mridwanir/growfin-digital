import { describe, expect, it } from 'vitest'

import { buildDashboardSettingsHref, DASHBOARD_SETTINGS_TABS } from '@/lib/config/routing'

import {
  dashboardSearchParams,
  loadDashboardSearchParams,
  serializeSettingsTabHref,
  settingsSearchParams,
} from './search-params'

describe('Dashboard URL search params and settings route helpers', () => {
  it('parses settings tab values with general default and rejects unknown tabs', () => {
    expect(settingsSearchParams.tab.defaultValue).toBe('general')
    expect(settingsSearchParams.tab.parse('billing')).toBe('billing')
    expect(settingsSearchParams.tab.parse('hours')).toBe('hours')
    expect(settingsSearchParams.tab.parse('domain')).toBe('domain')
    expect(settingsSearchParams.tab.parse('unknown')).toBeNull()
  })

  it('serializes settings deep-link hrefs preserving explicit tab parameters', () => {
    expect(DASHBOARD_SETTINGS_TABS).toEqual(['general', 'hours', 'billing', 'domain'])
    expect(serializeSettingsTabHref()).toBe('/dashboard/settings')
    expect(serializeSettingsTabHref('general')).toBe('/dashboard/settings?tab=general')
    expect(serializeSettingsTabHref('billing')).toBe('/dashboard/settings?tab=billing')
    expect(serializeSettingsTabHref('hours')).toBe('/dashboard/settings?tab=hours')
    expect(serializeSettingsTabHref('domain')).toBe('/dashboard/settings?tab=domain')

    expect(buildDashboardSettingsHref()).toBe('/dashboard/settings')
    expect(buildDashboardSettingsHref('general')).toBe('/dashboard/settings?tab=general')
    expect(buildDashboardSettingsHref('billing')).toBe('/dashboard/settings?tab=billing')
  })

  it('loads dashboard overview range search params with 30d default for missing or invalid values', async () => {
    expect(dashboardSearchParams.range.defaultValue).toBe('30d')

    expect(loadDashboardSearchParams({})).toEqual({ range: '30d' })
    await expect(loadDashboardSearchParams(Promise.resolve({ range: 'today' }))).resolves.toEqual({
      range: 'today',
    })
    await expect(loadDashboardSearchParams(Promise.resolve({ range: '7d' }))).resolves.toEqual({
      range: '7d',
    })
    await expect(loadDashboardSearchParams(Promise.resolve({ range: '90d' }))).resolves.toEqual({
      range: '30d',
    })
  })
})
