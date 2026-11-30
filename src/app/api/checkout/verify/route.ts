import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { requireActiveTenantApiContext } from '@/features/auth/server'
import {
  getCheckoutOrderStatus,
  verifyCheckoutBodySchema,
  verifyCheckoutOrder,
  verifyOrderIdSchema,
} from '@/features/billing/server'
import { parseJsonBody, zodValidationErrorResponse } from '@/lib/http/request'

export async function GET(request: NextRequest) {
  try {
    const authResult = await requireActiveTenantApiContext()
    if ('response' in authResult) {
      return authResult.response
    }

    const searchParams = request.nextUrl.searchParams
    const rawQuery: Record<string, string> = {}
    const orderIdParam = searchParams.get('order_id')
    const orderIdCamelParam = searchParams.get('orderId')
    if (orderIdParam !== null) {
      rawQuery.order_id = orderIdParam
    }
    if (orderIdCamelParam !== null) {
      rawQuery.orderId = orderIdCamelParam
    }

    const parsedQuery = verifyOrderIdSchema.safeParse(rawQuery)
    if (!parsedQuery.success) {
      return zodValidationErrorResponse(parsedQuery.error, 'Invalid verification query parameters')
    }

    const orderId = parsedQuery.data.order_id ?? parsedQuery.data.orderId ?? ''

    const result = await getCheckoutOrderStatus(orderId, authResult.tenantContext)
    if ('error' in result && typeof result.status === 'number') {
      return NextResponse.json({ error: result.error }, { status: result.status })
    }

    return NextResponse.json(result)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to verify checkout order'
    console.error('[Checkout Verify GET Error]:', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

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

    const parsed = verifyCheckoutBodySchema.safeParse(bodyResult.data)
    if (!parsed.success) {
      return zodValidationErrorResponse(parsed.error, 'Invalid verification request payload')
    }

    const orderId = parsed.data.order_id ?? parsed.data.orderId ?? ''

    const result = await verifyCheckoutOrder({
      orderId,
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
    const message = error instanceof Error ? error.message : 'Failed to verify checkout order'
    console.error('[Checkout Verify POST Error]:', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
