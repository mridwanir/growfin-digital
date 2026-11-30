import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { generateStorageKey, uploadToStorage } from '@/lib/storage/s3'

const uploadFolderSchema = z.object({
  folder: z
    .string()
    .trim()
    .min(1, 'Folder cannot be empty')
    .max(64, 'Folder must be 64 characters or fewer')
    .regex(/^[\w-]+$/, 'Folder may only contain letters, numbers, underscores, and hyphens'),
})

function resolveUploadFolder(
  rawFolderEntry: FormDataEntryValue | null,
): { errorResponse: NextResponse } | { folder: string } {
  if (rawFolderEntry === null) {
    return { folder: 'media' }
  }
  if (typeof rawFolderEntry !== 'string') {
    return {
      errorResponse: NextResponse.json(
        {
          error: 'Invalid folder parameter',
          fieldErrors: { folder: ['Folder must be a string'] },
        },
        { status: 400 },
      ),
    }
  }
  if (rawFolderEntry.trim() === '') {
    return { folder: 'media' }
  }
  const parsedFolder = uploadFolderSchema.safeParse({ folder: rawFolderEntry })
  if (!parsedFolder.success) {
    return {
      errorResponse: NextResponse.json(
        {
          error: parsedFolder.error.issues[0]?.message || 'Invalid folder parameter',
          fieldErrors: parsedFolder.error.flatten().fieldErrors,
        },
        { status: 400 },
      ),
    }
  }
  return { folder: parsedFolder.data.folder }
}

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5 MB

const ALLOWED_MIME_TYPES: Record<string, true> = {
  'image/gif': true,
  'image/jpeg': true,
  'image/png': true,
  'image/svg+xml': true,
  'image/webp': true,
}

export async function POST(request: NextRequest) {
  try {
    const tenantContext = await resolveActiveTenantContext()
    if (tenantContext.status === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (tenantContext.status === 'no_tenant') {
      return NextResponse.json({ error: 'Tenant not found or forbidden' }, { status: 403 })
    }

    let formData: FormData
    try {
      formData = await request.formData()
    } catch {
      return NextResponse.json({ error: 'Invalid form data request body' }, { status: 400 })
    }
    const file = formData.get('file')

    if (!file || typeof file === 'string' || !(file instanceof Blob)) {
      return NextResponse.json({ error: 'File is required' }, { status: 400 })
    }

    // Validate image MIME type
    const mimeType = file.type?.toLowerCase() || ''
    if (!ALLOWED_MIME_TYPES[mimeType] && !mimeType.startsWith('image/')) {
      return NextResponse.json(
        { error: 'Invalid file type. Only image files are allowed.' },
        { status: 400 },
      )
    }

    // Validate file size limit
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds maximum allowed limit of 5MB` },
        { status: 400 },
      )
    }

    const folderResolution = resolveUploadFolder(formData.get('folder'))
    if ('errorResponse' in folderResolution) {
      return folderResolution.errorResponse
    }
    const folder = folderResolution.folder

    const fileName = file instanceof File ? file.name : 'upload.png'
    const key = generateStorageKey(tenantContext.currentTenant.id, fileName, folder)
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
