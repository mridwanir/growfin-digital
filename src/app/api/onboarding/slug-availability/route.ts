import type { NextRequest } from 'next/server'

import { unstable_rethrow } from 'next/navigation'
import { NextResponse } from 'next/server'

import { isTenantSlugTaken } from '@/features/auth/server'
import { slugAvailabilityQuerySchema } from '@/features/generator'
import { isReservedSlug } from '@/lib/config/routing'
import { getTrustedClientIp } from '@/lib/http/client-ip'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'

export async function GET(request: NextRequest) {
  try {
    const { rateLimitIp } = getTrustedClientIp(request.headers)
    const rateLimit = await checkRateLimit('slugAvailability', rateLimitIp)
    if (!rateLimit.success) {
      return createRateLimitResponse(rateLimit)
    }

    const rawSlug = request.nextUrl.searchParams.get('slug') ?? ''
    const normalizedSlug = rawSlug.trim().toLowerCase()
    const parsed = slugAvailabilityQuerySchema.safeParse({ slug: rawSlug })

    if (!parsed.success) {
      return NextResponse.json({
        available: false,
        reason: 'invalid',
        slug: normalizedSlug,
      })
    }

    const slug = parsed.data.slug
    if (isReservedSlug(slug)) {
      return NextResponse.json({
        available: false,
        reason: 'reserved',
        slug,
      })
    }

    const isTaken = await isTenantSlugTaken(slug)

    return NextResponse.json({
      available: !isTaken,
      reason: isTaken ? 'taken' : null,
      slug,
    })
  } catch (error) {
    unstable_rethrow(error)
    console.error('Slug availability check error:', error)
    return NextResponse.json({ error: 'Failed to check slug availability' }, { status: 500 })
  }
}
