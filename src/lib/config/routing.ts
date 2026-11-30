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
