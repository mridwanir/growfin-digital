import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { getCheckoutOrderStatus, verifyCheckoutOrder } from '@/features/billing/server'

const verifyPostBodySchema = z.object({
  order_id: z.string().optional(),
  orderId: z.string().optional(),
  payment_gateway_ref: z.string().optional(),
  payment_method: z.string().optional(),
  paymentGatewayRef: z.string().optional(),
  paymentMethod: z.string().optional(),
})

export async function GET(request: NextRequest) {
  try {
    const tenantContext = await resolveActiveTenantContext()
    if (tenantContext.status === 'unauthenticated') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (tenantContext.status === 'no_tenant') {
      return NextResponse.json({ error: 'Tenant not found or forbidden' }, { status: 403 })
    }

    const searchParams = request.nextUrl.searchParams
    const orderId = searchParams.get('order_id') || searchParams.get('orderId')

    const result = await getCheckoutOrderStatus(orderId ?? '', tenantContext)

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

    const parsed = verifyPostBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid verification request payload' }, { status: 400 })
    }

    const orderId = parsed.data.order_id || parsed.data.orderId
    const paymentMethod = parsed.data.payment_method || parsed.data.paymentMethod
    const paymentGatewayRef = parsed.data.payment_gateway_ref || parsed.data.paymentGatewayRef

    const result = await verifyCheckoutOrder({
      orderId: orderId ?? '',
      paymentGatewayRef,
      paymentMethod,
      tenantContext,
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
