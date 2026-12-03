export const DEFAULT_BASE_DOMAIN = 'meracikweb.id'

export const RESERVED_SLUGS = [
  'id',
  'en',
  'dashboard',
  'login',
  'register',
  'onboarding',
  'help',
  'terms',
  'privacy',
  'api',
  'site',
  'preview',
  'auth',
  'admin',
  'www',
  'images',
  'static',
] as const

export const ROOT_PLATFORM_PREFIXES = [
  '/login',
  '/register',
  '/onboarding',
  '/dashboard',
  '/site',
  '/preview',
] as const

export const MARKETING_PATHS = ['/', '/help', '/terms', '/privacy'] as const

export const TENANT_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export const STATIC_ASSET_EXTENSION_REGEX =
  /\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|css|js|map|txt|xml|webmanifest)$/i

const RESERVED_SLUG_SET: ReadonlySet<string> = new Set(RESERVED_SLUGS)

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUG_SET.has(slug.toLowerCase())
}

export function extractHostnameWithoutPort(rawHost: string): string | null {
  const trimmed = rawHost.trim()
  if (!trimmed) {
    return null
  }

  let hostname: string
  if (trimmed.startsWith('[')) {
    const closingBracketIndex = trimmed.indexOf(']')
    if (closingBracketIndex === -1) {
      return null
    }
    hostname = trimmed.slice(1, closingBracketIndex).toLowerCase()
    if (!hostname) {
      return null
    }
    const remainder = trimmed.slice(closingBracketIndex + 1)
    if (remainder.length > 0 && !/^:\d+$/.test(remainder)) {
      return null
    }
    return hostname
  }

  if (trimmed === '::1') {
    return '::1'
  }

  if (trimmed.includes(':')) {
    const portMatch = /^([^:]+):\d+$/.exec(trimmed)
    if (!portMatch) {
      return null
    }
    hostname = portMatch[1].toLowerCase()
  } else {
    hostname = trimmed.toLowerCase()
  }

  if (hostname.endsWith('.')) {
    hostname = hostname.slice(0, -1)
  }

  return hostname || null
}

export function isLoopbackHost(hostname: string): boolean {
  const normalized = extractHostnameWithoutPort(hostname)
  if (!normalized) {
    return false
  }
  return (
    normalized === 'localhost' ||
    normalized.endsWith('.localhost') ||
    normalized === '127.0.0.1' ||
    normalized === '::1'
  )
}

export const DASHBOARD_SETTINGS_TABS = ['general', 'hours', 'billing', 'domain'] as const
export type DashboardSettingsTab = (typeof DASHBOARD_SETTINGS_TABS)[number]

export function buildDashboardSettingsHref(tab?: DashboardSettingsTab): string {
  return tab ? `/dashboard/settings?tab=${tab}` : '/dashboard/settings'
}
