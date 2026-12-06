import type { NextRequest } from 'next/server'

import type { AnalyticsEventData } from '@/db/schema/analytics'

import { eq, or } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { tenants } from '@/features/auth/server'
import { getTrustedClientIp } from '@/lib/http/client-ip'
import { parseJsonBody } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'

import { parseAcquisition } from './acquisition'
import { analyticsTrackSchema } from './types'
import { computeVisitorHash } from './visitor-hash'

import 'server-only'

export async function handleAnalyticsTrack(request: NextRequest): Promise<Response> {
  const { rawIp, rateLimitIp } = getTrustedClientIp(request.headers)

  const rateLimit = await checkRateLimit('analytics', rateLimitIp)
  if (!rateLimit.success) {
    return createRateLimitResponse(rateLimit)
  }

  const bodyResult = await parseJsonBody(request)
  if ('response' in bodyResult) {
    return bodyResult.response
  }

  const parsed = analyticsTrackSchema.safeParse(bodyResult.data)
  if (!parsed.success) {
    const isInvalidEvent = parsed.error.issues.some(
      issue => issue.code === 'invalid_union' || issue.path[0] === 'event',
    )
    const errorMessage = isInvalidEvent
      ? 'Invalid event type'
      : parsed.error.issues[0]?.message || 'Invalid analytics tracking payload'
    return NextResponse.json(
      {
        error: errorMessage,
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      { status: 400 },
    )
  }

  const { event, metadata, slug } = parsed.data

  const [tenant] = await db
    .select({ id: tenants.id, timeZone: tenants.timeZone })
    .from(tenants)
    .where(or(eq(tenants.slug, slug), eq(tenants.customDomain, slug)))
    .limit(1)
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 400 })
  }

  const userAgent = request.headers.get('user-agent') || ''
  const visitorHash = computeVisitorHash(rawIp, userAgent, tenant.id, tenant.timeZone)
  const acquisition = parseAcquisition(request, event)
  const eventData: AnalyticsEventData | null = metadata ?? null

  await db.insert(analyticsEvents).values({
    acquisition,
    event,
    eventData,
    organizationId: tenant.id,
    visitorHash,
  })
  return new Response(null, { status: 204 })
}
