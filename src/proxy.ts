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
    response.headers.set('X-Robots-Tag', 'noindex, nofollow')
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

function parseHostname(rawHost: string): string | null {
  const trimmedHost = rawHost.trim()
  if (!trimmedHost) {
    return null
  }

  let hostname: string
  if (trimmedHost.startsWith('[')) {
    const closingBracketIndex = trimmedHost.indexOf(']')
    if (closingBracketIndex === -1) {
      return null
    }

    hostname = trimmedHost.slice(1, closingBracketIndex).toLowerCase()
    const remainder = trimmedHost.slice(closingBracketIndex + 1)
    if (remainder.length > 0 && !/^:\d+$/.test(remainder)) {
      return null
    }
  } else {
    const portMatch = /^(.*):\d+$/.exec(trimmedHost)
    hostname = (portMatch ? portMatch[1] : trimmedHost).toLowerCase()
    if (hostname.endsWith('.')) {
      hostname = hostname.slice(0, -1)
    }
  }

  if (hostname === '::1') {
    return hostname
  }

  if (
    hostname.length === 0 ||
    !/^[a-z0-9.-]+$/.test(hostname) ||
    hostname.includes('..') ||
    hostname.startsWith('.') ||
    hostname.endsWith('.') ||
    hostname.startsWith('-') ||
    hostname.endsWith('-')
  ) {
    return null
  }

  return hostname
}

function isRootOrLoopbackHost(hostname: string, baseDomain: string): boolean {
  return (
    hostname === baseDomain ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1'
  )
}

function resolveCanonicalRedirectProtocol(urlProtocol: string): 'http:' | 'https:' {
  if (process.env.NODE_ENV === 'production') {
    return 'https:'
  }
  return urlProtocol === 'http:' ? 'http:' : 'https:'
}

function handleTenantHostRequest(
  request: NextRequest,
  hostname: string,
  baseDomain: string,
  pathname: string,
  search: string,
) {
  const rewritePath = pathname === '/' ? '' : pathname
  const subdomainSuffix = hostname.endsWith('.localhost')
    ? '.localhost'
    : hostname.endsWith(`.${baseDomain}`)
      ? `.${baseDomain}`
      : null

  if (subdomainSuffix !== null) {
    const subdomain = hostname.slice(0, -subdomainSuffix.length)
    if (
      subdomain.includes('.') ||
      !TENANT_SLUG_REGEX.test(subdomain) ||
      (RESERVED_SLUGS as readonly string[]).includes(subdomain)
    ) {
      return new NextResponse(null, { status: 404 })
    }

    return NextResponse.rewrite(new URL(`/site/${subdomain}${rewritePath}${search}`, request.url))
  }

  const customDomain = hostname.startsWith('www.') ? hostname.slice(4) : hostname
  return NextResponse.rewrite(new URL(`/site/${customDomain}${rewritePath}${search}`, request.url))
}

export default async function proxy(request: NextRequest) {
  const url = request.nextUrl
  const pathname = url.pathname

  if (isEarlyPassThroughPathname(pathname)) {
    return NextResponse.next()
  }

  const baseDomain = (env.NEXT_PUBLIC_BASE_DOMAIN || 'meracikweb.id').toLowerCase()
  const headerHost = request.headers.get('host')
  const rawHost = headerHost !== null ? headerHost : url.host || ''
  const hostname = parseHostname(rawHost)

  if (hostname === null) {
    return new NextResponse(null, { status: 400 })
  }

  if (hostname === `www.${baseDomain}`) {
    const protocol = resolveCanonicalRedirectProtocol(url.protocol)
    return NextResponse.redirect(new URL(`${protocol}//${baseDomain}${pathname}${url.search}`), 308)
  }

  if (isRootOrLoopbackHost(hostname, baseDomain)) {
    return handleRootDomainRequest(request, pathname, url.search)
  }

  return handleTenantHostRequest(request, hostname, baseDomain, pathname, url.search)
}

export const config = {
  matcher: [
    '/((?!api(?:/|$)|_next/static(?:/|$)|_next/image(?:/|$)|favicon\\.ico$|robots\\.txt$|sitemap\\.xml$|manifest\\.webmanifest$|images(?:/|$)|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff|woff2|ttf|css|js|map|txt|xml|webmanifest)$).*)',
  ],
}
