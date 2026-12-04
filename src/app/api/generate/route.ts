import type { NextRequest } from 'next/server'

import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { generateCatalogForTenant } from '@/features/generator/server'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'

export const maxDuration = 30

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const rl = await checkRateLimit('generate', authResult.tenantContext.currentTenant.id)
    if (!rl.success) {
      return createRateLimitResponse(rl)
    }

    let rawBody: unknown = {}
    try {
      const rawText = await request.text()
      if (rawText.trim().length > 0) {
        rawBody = JSON.parse(rawText) as unknown
      }
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
    }

    const result = await generateCatalogForTenant(authResult.tenantContext.currentTenant, rawBody)
    if (!result.success) {
      return NextResponse.json(
        result.fieldErrors
          ? { error: result.error, fieldErrors: result.fieldErrors }
          : { error: result.error },
        { status: result.status },
      )
    }

    try {
      revalidatePath('/dashboard')
      revalidatePath('/dashboard/products')
      revalidatePath(`/site/${result.slug}`)
      revalidatePath(`/preview/${result.slug}`)
      revalidateTag(`storefront-${result.slug}`, { expire: 0 })
      if (authResult.tenantContext.currentTenant.customDomain) {
        revalidateTag(`storefront-${authResult.tenantContext.currentTenant.customDomain}`, {
          expire: 0,
        })
      }
    } catch {
      // Ignored outside Next.js request context
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Website generation error:', error)
    return NextResponse.json({ error: 'Failed to generate storefront catalog' }, { status: 500 })
  }
}
