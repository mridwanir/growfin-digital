import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { zodValidationErrorResponse } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'
import { generateStorageKey, uploadToStorage } from '@/lib/storage/s3'
import { storageUploadSchema } from '@/lib/storage/schemas'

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

    let formData: FormData
    try {
      formData = await request.formData()
    } catch {
      return NextResponse.json({ error: 'Invalid form data request body' }, { status: 400 })
    }

    const parsed = storageUploadSchema.safeParse({
      file: formData.get('file'),
      folder: formData.get('folder'),
    })
    if (!parsed.success) {
      return zodValidationErrorResponse(parsed.error, 'Invalid storage upload payload')
    }

    const { file, folder } = parsed.data
    const mimeType = file.type?.toLowerCase() || ''
    const fileName = file instanceof File ? file.name : 'upload.png'
    const key = generateStorageKey(authResult.tenantContext.currentTenant.id, fileName, folder)
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    const result = await uploadToStorage({
      key,
      body: buffer,
      contentType: mimeType || 'image/png',
    })

    return NextResponse.json(
      {
        key: result.key,
        contentType: result.contentType,
        publicId: result.key,
        size: file.size,
        url: result.url,
      },
      { status: 201 },
    )
  } catch (error) {
    console.error('Storage upload error:', error)
    return NextResponse.json({ error: 'Failed to upload media asset to storage' }, { status: 500 })
  }
}
