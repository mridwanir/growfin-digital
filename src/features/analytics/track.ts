import type { NextRequest } from 'next/server'

import type { AnalyticsEventData } from '@/db/schema/analytics'

import { eq, or } from 'drizzle-orm'
import { NextResponse } from 'next/server'

import { db } from '@/db'
import { analyticsEvents } from '@/db/schema/analytics'
import { tenants } from '@/features/auth/server'
import { parseJsonBody } from '@/lib/http/request'

import { parseAcquisition } from './acquisition'
import { analyticsTrackSchema } from './types'
import { computeVisitorHash } from './visitor-hash'

import 'server-only'

interface RateLimitRecord {
  count: number
  resetAt: number
}

const rateLimitMap = new Map<string, RateLimitRecord>()

export async function handleAnalyticsTrack(request: NextRequest): Promise<Response> {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    request.headers.get('x-real-ip') ||
    '127.0.0.1'

  const now = Date.now()
  const rateLimitRecord = rateLimitMap.get(ip)
  if (!rateLimitRecord || now > rateLimitRecord.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + 60_000 })
  } else {
    if (rateLimitRecord.count >= 60) {
      return new NextResponse('Too Many Requests', { status: 429 })
    }
    rateLimitRecord.count++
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
        fieldErrors: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    )
  }

  const { event, metadata, slug } = parsed.data

  const [tenant] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(or(eq(tenants.slug, slug), eq(tenants.customDomain, slug)))
    .limit(1)
  if (!tenant) {
    return NextResponse.json({ error: 'Tenant not found' }, { status: 400 })
  }

  const userAgent = request.headers.get('user-agent') || ''
  const visitorHash = computeVisitorHash(ip, userAgent, tenant.id)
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
