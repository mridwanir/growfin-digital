import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import { checkoutRequestSchema, createCheckoutSession } from '@/features/billing/server'
import { parseJsonBody, zodValidationErrorResponse } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const rateLimit = await checkRateLimit('checkout', authResult.tenantContext.currentTenant.id)
    if (!rateLimit.success) {
      return createRateLimitResponse(rateLimit)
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
      packageTier: parsed.data.packageTier,
      tenantContext: authResult.tenantContext,
    })

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json({
      amount: result.amount,
      paymentId: result.paymentId,
      redirectUrl: result.redirectUrl,
      token: result.token,
    })
  } catch (error: unknown) {
    console.error('[Checkout Route Error]:', error)
    return NextResponse.json({ error: 'Failed to create checkout transaction' }, { status: 500 })
  }
}
