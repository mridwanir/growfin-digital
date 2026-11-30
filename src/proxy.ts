import type { NextRequest } from 'next/server'

import { getSessionCookie } from 'better-auth/cookies'
import createMiddleware from 'next-intl/middleware'
import { NextResponse } from 'next/server'

import { routing } from '@/i18n/routing'
import {
  MARKETING_PATHS,
  RESERVED_SLUGS,
  ROOT_PLATFORM_PREFIXES,
  STATIC_ASSET_EXTENSION_REGEX,
  TENANT_SLUG_REGEX,
} from '@/lib/config/routing'
import { env } from '@/lib/env'

const handleMarketingI18n = createMiddleware(routing)
const ROOT_METADATA_FILES: Record<string, true> = {
  '/favicon.ico': true,
  '/manifest.webmanifest': true,
  '/robots.txt': true,
  '/sitemap.xml': true,
}

function hasDottedSegment(pathname: string): boolean {
  const segments = pathname.split('/').filter(Boolean)
  if (segments.length === 0) {
    return false
  }
  if (segments.some(segment => segment.startsWith('.'))) {
    return true
  }
  return segments[segments.length - 1].includes('.')
}

function isEarlyPassThroughPathname(pathname: string): boolean {
  if (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/_next' ||
    pathname.startsWith('/_next/') ||
    pathname === '/images' ||
    pathname.startsWith('/images/') ||
    Object.hasOwn(ROOT_METADATA_FILES, pathname)
  ) {
    return true
  }

  return STATIC_ASSET_EXTENSION_REGEX.test(pathname) || hasDottedSegment(pathname)
}

function isMarketingPathname(pathname: string): boolean {
  if ((MARKETING_PATHS as readonly string[]).includes(pathname)) {
    return true
  }
  if (pathname === '/en') {
    return true
  }
  if (pathname.startsWith('/en/')) {
    const unprefixed = pathname.slice('/en'.length)
    return (MARKETING_PATHS as readonly string[]).includes(unprefixed)
  }
  return pathname === '/id' || pathname.startsWith('/id/')
}

function handleRootDomainRequest(request: NextRequest, pathname: string, search: string) {
  // Optimistic /dashboard edge gate
  if (pathname === '/dashboard' || pathname.startsWith('/dashboard/')) {
    if (!getSessionCookie(request)) {
      return NextResponse.redirect(new URL('/login', request.url))
    }
    return NextResponse.next()
  }

  // /preview and /preview/* framing headers
  if (pathname === '/preview' || pathname.startsWith('/preview/')) {
    const response = NextResponse.next()
    response.headers.set('Content-Security-Policy', "frame-ancestors 'self'")
    return response
  }

  // Flat platform prefixes bypassing next-intl and /site/<slug> rewrites
  if (
    ROOT_PLATFORM_PREFIXES.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return NextResponse.next()
  }

  // Bilingual marketing routes via next-intl middleware
  if (isMarketingPathname(pathname)) {
    return handleMarketingI18n(request)
  }

  // Single-segment tenant slug fallback (e.g. meracikweb.id/kopisenja)
  const singleSegment = pathname.startsWith('/') ? pathname.slice(1) : pathname
  if (
    !singleSegment.includes('/') &&
    TENANT_SLUG_REGEX.test(singleSegment) &&
    !(RESERVED_SLUGS as readonly string[]).includes(singleSegment)
  ) {
    return NextResponse.rewrite(new URL(`/site/${singleSegment}${search}`, request.url))
  }

  return NextResponse.next()
}

export default async function proxy(request: NextRequest) {
  const url = request.nextUrl
  const pathname = url.pathname

  if (isEarlyPassThroughPathname(pathname)) {
    return NextResponse.next()
  }

  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id'
  const rawHost = request.headers.get('host') || url.host || ''

  // Normalize host: strip port and normalize local testing aliases (*.localhost)
  let hostname = rawHost.split(':')[0].toLowerCase()
  if (hostname.endsWith('.localhost')) {
    const subdomain = hostname.slice(0, -'.localhost'.length)
    hostname = `${subdomain}.${baseDomain}`
  }

  const isRootDomain =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === baseDomain ||
    hostname === `www.${baseDomain}`

  // 1. Subdomains & Custom Domains (e.g. kopisenja.meracikweb.id or kopisenja.com)
  if (!isRootDomain) {
    let currentHost = hostname.replace(/^www\./, '')
    if (currentHost.endsWith(`.${baseDomain}`)) {
      currentHost = currentHost.slice(0, -(baseDomain.length + 1))
    }

    const rewritePath = pathname === '/' ? '' : pathname
    return NextResponse.rewrite(
      new URL(`/site/${currentHost}${rewritePath}${url.search}`, request.url),
    )
  }

  return handleRootDomainRequest(request, pathname, url.search)
}

export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next/static(?:/|$)|_next/image(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|manifest\\.webmanifest$|images(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|css|js|map|txt|xml|webmanifest)$).*)',
  ],
}
