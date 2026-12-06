import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import {
  getCheckoutPaymentStatus,
  verifyCheckoutBodySchema,
  verifyCheckoutPayment,
  verifyPaymentIdSchema,
} from '@/features/billing/server'
import { parseJsonBody, zodValidationErrorResponse } from '@/lib/http/request'
import { checkRateLimit, createRateLimitResponse } from '@/lib/rate-limit'

export const maxDuration = 30
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const searchParams = request.nextUrl.searchParams
    const rawQuery: Record<string, string> = {}
    const paymentIdParam = searchParams.get('payment_id')
    const orderIdParam = searchParams.get('order_id')
    if (paymentIdParam !== null) {
      rawQuery.payment_id = paymentIdParam
    }
    if (orderIdParam !== null) {
      rawQuery.order_id = orderIdParam
    }

    const parsedQuery = verifyPaymentIdSchema.safeParse(rawQuery)
    if (!parsedQuery.success) {
      return zodValidationErrorResponse(parsedQuery.error, 'Invalid verification query parameters')
    }

    const paymentId = parsedQuery.data.payment_id ?? parsedQuery.data.order_id ?? ''

    const result = await getCheckoutPaymentStatus(paymentId, authResult.tenantContext)
    if ('error' in result && typeof result.status === 'number') {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json(result)
  } catch (error: unknown) {
    console.error('[Checkout Verify GET Error]:', error)
    return NextResponse.json({ error: 'Failed to verify checkout payment' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const rateLimit = await checkRateLimit(
      'checkoutVerify',
      authResult.tenantContext.currentTenant.id,
    )
    if (!rateLimit.success) {
      return createRateLimitResponse(rateLimit)
    }

    const bodyResult = await parseJsonBody(request)
    if ('response' in bodyResult) {
      return bodyResult.response
    }

    const parsed = verifyCheckoutBodySchema.safeParse(bodyResult.data)
    if (!parsed.success) {
      return zodValidationErrorResponse(parsed.error, 'Invalid verification request payload')
    }

    const result = await verifyCheckoutPayment({
      paymentId: parsed.data.paymentId,
      tenantContext: authResult.tenantContext,
    })
    if (!result.success) {
      if ('status' in result && typeof result.status === 'number') {
        return NextResponse.json({ error: result.error }, { status: result.status })
      }
      return NextResponse.json(result, { status: 400 })
    }

    return NextResponse.json(result)
  } catch (error: unknown) {
    console.error('[Checkout Verify POST Error]:', error)
    return NextResponse.json({ error: 'Failed to verify checkout payment' }, { status: 500 })
  }
}
