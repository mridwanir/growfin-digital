import type { NextRequest } from 'next/server'

import { unstable_rethrow } from 'next/navigation'
import { NextResponse } from 'next/server'

import { getSession, isOrganizationSlugTaken } from '@/features/auth/server'
import { slugAvailabilityQuerySchema } from '@/features/generator'
import { isReservedSlug } from '@/lib/config/routing'

export async function GET(request: NextRequest) {
  try {
    const session = await getSession(request.headers)
    if (!session.data?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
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

    const isTaken = await isOrganizationSlugTaken(slug)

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
