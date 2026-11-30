import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { deleteFromStorage } from '@/lib/storage/s3'

export async function POST(request: NextRequest) {
  try {
    const tenantContext = await resolveActiveTenantContext()
    if (tenantContext.status === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (tenantContext.status === 'no_tenant') {
      return NextResponse.json({ error: 'Tenant not found or forbidden' }, { status: 403 })
    }

    const body = await request.json().catch(() => ({}))
    const rawKey = body.key || body.public_id || body.storageKey

    if (!rawKey || typeof rawKey !== 'string' || !rawKey.trim()) {
      return NextResponse.json({ error: 'Storage key is required' }, { status: 400 })
    }

    const key = rawKey.trim()

    // Prevent path traversal and dangerous keys
    if (key.includes('..') || key.includes('\\') || key.startsWith('/')) {
      return NextResponse.json({ error: 'Invalid storage key' }, { status: 400 })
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
