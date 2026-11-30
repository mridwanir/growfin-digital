import type { NextRequest } from 'next/server'

import createMiddleware from 'next-intl/middleware'
import { NextResponse } from 'next/server'

import { routing } from '@/i18n/routing'
import { auth } from '@/lib/auth/server'
import { env } from '@/lib/env'

const handleMarketingI18n = createMiddleware(routing)
const authMiddleware = auth.middleware({
  loginUrl: '/login',
  publicRoutes: [
    '/',
    '/login',
    '/register',
    '/onboarding',
    '/api/generate',
    '/demo',
    '/site',
    '/preview',
  ],
})

const RESERVED_PATHS = [
  '/dashboard',
  '/login',
  '/register',
  '/onboarding',
  '/help',
  '/terms',
  '/privacy',
  '/id',
  '/en',
  '/demo',
  '/checkout',
  '/api',
  '/site',
  '/preview',
]

const MARKETING_EXACT_PATHS: Record<string, true> = {
  '/': true,
  '/en': true,
  '/en/help': true,
  '/en/privacy': true,
  '/en/terms': true,
  '/help': true,
  '/privacy': true,
  '/terms': true,
}

function isMarketingPathname(pathname: string): boolean {
  return pathname in MARKETING_EXACT_PATHS || pathname === '/id' || pathname.startsWith('/id/')
}
export default async function proxy(request: NextRequest) {
  const url = request.nextUrl
  const pathname = url.pathname

  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || 'growfin.my.id'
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

  // 1. Subdomains & Custom Domains (e.g. kopisenja.growfin.my.id or kopisenja.com)
  if (!isRootDomain) {
    let currentHost = hostname.replace(/^www\./, '')
    if (currentHost.endsWith(`.${baseDomain}`)) {
      currentHost = currentHost.slice(0, -(baseDomain.length + 1))
    }

    const rewritePath = pathname === '/' ? '' : pathname
    return NextResponse.rewrite(new URL(`/site/${currentHost}${rewritePath}`, request.url))
  }

  if (isMarketingPathname(pathname)) {
    return handleMarketingI18n(request)
  }

  // 2. Root domain top-level slugs (e.g. growfin.my.id/kopisenja)
  const isReserved =
    pathname === '/' ||
    pathname.startsWith('/_next') ||
    RESERVED_PATHS.some(reserved => pathname === reserved || pathname.startsWith(`${reserved}/`))

  if (!isReserved) {
    return NextResponse.rewrite(new URL(`/site${pathname}`, request.url))
  }

  // 3. Fall through to authentication middleware for protected routes and static/public handlers
  const response = await authMiddleware(request)
  if (pathname.startsWith('/preview')) {
    response.headers.set('Content-Security-Policy', "frame-ancestors 'self'")
  }
  return response
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}
