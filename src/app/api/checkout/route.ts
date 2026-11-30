import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { checkoutRequestSchema, createCheckoutSession } from '@/features/billing/server'
import { parseJsonBody, zodValidationErrorResponse } from '@/lib/http/request'

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const bodyResult = await parseJsonBody(request)
    if ('response' in bodyResult) {
      return bodyResult.response
    }

    const parsed = checkoutRequestSchema.safeParse(bodyResult.data)
    if (!parsed.success) {
      return zodValidationErrorResponse(parsed.error, 'Invalid checkout request payload')
    }

    const result = await createCheckoutSession({
      packageTier: parsed.data.packageTier ?? parsed.data.package_tier,
      slug: parsed.data.slug,
      tenantContext: authResult.tenantContext,
    })

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({
      amount: result.amount,
      orderId: result.orderId,
      redirectUrl: result.redirectUrl,
      token: result.token,
    })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to create checkout transaction'
    console.error('[Checkout Route Error]:', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
