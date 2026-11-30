import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { deleteFromStorage } from '@/lib/storage/s3'

const storageKeyFieldSchema = z
  .string()
  .trim()
  .min(1, 'Storage key is required')
  .refine(val => !val.includes('..') && !val.includes('\\') && !val.startsWith('/'), {
    message: 'Invalid storage key',
  })

const deleteStorageSchema = z
  .object({
    key: storageKeyFieldSchema.optional(),
    public_id: storageKeyFieldSchema.optional(),
    storageKey: storageKeyFieldSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.key && !data.public_id && !data.storageKey) {
      ctx.addIssue({
        code: 'custom',
        message: 'Storage key is required',
        path: ['key'],
      })
    }
  })

export async function POST(request: NextRequest) {
  try {
    const tenantContext = await resolveActiveTenantContext()
    if (tenantContext.status === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (tenantContext.status === 'no_tenant') {
      return NextResponse.json({ error: 'Tenant not found or forbidden' }, { status: 403 })
    }

    let rawBody: unknown
    try {
      rawBody = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
    }

    const parsed = deleteStorageSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid storage delete payload',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )
    }

    const key = parsed.data.key ?? parsed.data.public_id ?? parsed.data.storageKey
    if (!key) {
      return NextResponse.json(
        {
          error: 'Storage key is required',
          fieldErrors: { key: ['Storage key is required'] },
        },
        { status: 400 },
      )
    }
    if (!key.startsWith(`uploads/${tenantContext.currentTenant.id}/`)) {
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
