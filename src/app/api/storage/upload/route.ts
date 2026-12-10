import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { zodValidationErrorResponse } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'
import {
  detectImageMimeType,
  generateStorageKey,
  MAX_UPLOAD_FILE_SIZE_BYTES,
  MediaNotConfiguredError,
  uploadMediaAsset,
} from '@/lib/storage'
import { storageUploadSchema } from '@/lib/storage/schemas'

// Multipart framing adds a few KB around the file; anything far above the limit is refused early.
const MAX_REQUEST_BODY_BYTES = MAX_UPLOAD_FILE_SIZE_BYTES + 64 * 1024

function errorResponse(status: number, code: string, error: string) {
  return NextResponse.json({ code, error }, { status })
}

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

    const declaredLength = Number(request.headers.get('content-length'))
    if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BODY_BYTES) {
      return errorResponse(413, 'file_too_large', 'File size exceeds the 1 MB limit')
    }

    let formData: FormData
    try {
      formData = await request.formData()
    } catch {
      return errorResponse(400, 'invalid_request', 'Invalid form data request body')
    }

    const parsed = storageUploadSchema.safeParse({
      file: formData.get('file'),
      folder: formData.get('folder'),
    })
    if (!parsed.success) {
      return zodValidationErrorResponse(parsed.error, 'Invalid storage upload payload')
    }

    const { file, folder } = parsed.data
    if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      return errorResponse(413, 'file_too_large', 'File size exceeds the 1 MB limit')
    }

    // The declared MIME type is not trusted: the real type comes from the leading bytes.
    const bytes = new Uint8Array(await file.arrayBuffer())
    const contentType = detectImageMimeType(bytes)
    if (!contentType) {
      return errorResponse(415, 'unsupported_type', 'Only JPEG, PNG, and WebP images are allowed')
    }

    const result = await uploadMediaAsset({
      key: generateStorageKey(authResult.tenantContext.currentTenant.id, folder),
      body: bytes,
      contentType,
    })

    return NextResponse.json(
      {
        key: result.key,
        contentType: result.contentType,
        publicId: result.key,
        size: result.size,
        url: result.url,
      },
      { status: 201 },
    )
  } catch (error) {
    if (error instanceof MediaNotConfiguredError) {
      return errorResponse(503, 'media_not_configured', 'Media storage is not configured')
    }
    console.error('Storage upload error:', error)
    return errorResponse(502, 'upload_failed', 'Failed to upload media asset')
  }
}
