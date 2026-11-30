import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { getCheckoutOrderStatus, verifyCheckoutOrder } from '@/features/billing/server'

const verifyQuerySchema = z
  .object({
    order_id: z.string().uuid('Invalid order ID format').optional(),
    orderId: z.string().uuid('Invalid order ID format').optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.order_id && !data.orderId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Order ID is required',
        path: ['orderId'],
      })
    }
  })

const verifyPostBodySchema = z
  .object({
    order_id: z.string().uuid('Invalid order ID format').optional(),
    orderId: z.string().uuid('Invalid order ID format').optional(),
    payment_gateway_ref: z.string().trim().min(1).optional(),
    payment_method: z.string().trim().min(1).optional(),
    paymentGatewayRef: z.string().trim().min(1).optional(),
    paymentMethod: z.string().trim().min(1).optional(),
    slug: z.string().trim().min(1).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.order_id && !data.orderId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Order ID is required',
        path: ['orderId'],
      })
    }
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
    const rawQuery: Record<string, string> = {}
    const orderIdParam = searchParams.get('order_id')
    const orderIdCamelParam = searchParams.get('orderId')
    if (orderIdParam !== null) {
      rawQuery.order_id = orderIdParam
    }
    if (orderIdCamelParam !== null) {
      rawQuery.orderId = orderIdCamelParam
    }

    const parsedQuery = verifyQuerySchema.safeParse(rawQuery)
    if (!parsedQuery.success) {
      return NextResponse.json(
        {
          error: parsedQuery.error.issues[0]?.message || 'Invalid verification query parameters',
          fieldErrors: parsedQuery.error.flatten().fieldErrors,
        },
        { status: 400 },
      )
    }

    const orderId = parsedQuery.data.order_id ?? parsedQuery.data.orderId ?? ''

    const result = await getCheckoutOrderStatus(orderId, tenantContext)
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
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid verification request payload',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )
    }

    const orderId = parsed.data.order_id ?? parsed.data.orderId ?? ''
    const paymentMethod = parsed.data.payment_method ?? parsed.data.paymentMethod
    const paymentGatewayRef = parsed.data.payment_gateway_ref ?? parsed.data.paymentGatewayRef

    const result = await verifyCheckoutOrder({
      orderId,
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
