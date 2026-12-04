import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { parseJsonBody, zodValidationErrorResponse } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'
import { deleteFromStorage, isTenantStorageKey } from '@/lib/storage/s3'
import { storageDeleteSchema } from '@/lib/storage/schemas'

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const rateLimit = await checkRateLimit('storage', authResult.tenantContext.currentTenant.id)
    if (!rateLimit.success) {
      return createRateLimitResponse(rateLimit)
    }

    const bodyResult = await parseJsonBody(request)
    if ('response' in bodyResult) {
      return bodyResult.response
    }

    const parsed = storageDeleteSchema.safeParse(bodyResult.data)
    if (!parsed.success) {
      return zodValidationErrorResponse(parsed.error, 'Invalid storage delete payload')
    }

    const key = parsed.data.key ?? parsed.data.public_id ?? parsed.data.storageKey ?? ''
    if (!isTenantStorageKey(authResult.tenantContext.currentTenant.id, key)) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    await deleteFromStorage(key)

    return NextResponse.json({
      key,
      success: true,
    })
  } catch (error) {
    console.error('Storage deletion error:', error)
    return NextResponse.json(
      { error: 'Failed to delete media asset from storage' },
      { status: 500 },
    )
  }
}
