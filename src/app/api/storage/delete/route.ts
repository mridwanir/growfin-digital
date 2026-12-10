import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { isMediaAssetReferenced } from '@/features/catalog/storage-cleanup'
import { parseJsonBody, zodValidationErrorResponse } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'
import { deleteMediaAsset, isTenantStorageKey, MediaNotConfiguredError } from '@/lib/storage'
import { storageDeleteSchema } from '@/lib/storage/schemas'

function errorResponse(status: number, code: string, error: string) {
  return NextResponse.json({ code, error }, { status })
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const tenantId = authResult.tenantContext.currentTenant.id
    const rateLimit = await checkRateLimit('storage', tenantId)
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
    if (!isTenantStorageKey(tenantId, key)) {
      return errorResponse(403, 'forbidden', 'Forbidden')
    }

    // An asset that a product, the logo, or a storefront block still uses must not disappear.
    if (await isMediaAssetReferenced(tenantId, key)) {
      return errorResponse(409, 'asset_in_use', 'Media asset is still in use')
    }

    await deleteMediaAsset(key)

    return NextResponse.json({
      key,
      success: true,
    })
  } catch (error) {
    if (error instanceof MediaNotConfiguredError) {
      return errorResponse(503, 'media_not_configured', 'Media storage is not configured')
    }
    console.error('Storage deletion error:', error)
    return errorResponse(502, 'upload_failed', 'Failed to delete media asset')
  }
}
