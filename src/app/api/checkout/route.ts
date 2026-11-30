import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { createCheckoutSession } from '@/features/billing/server'

const checkoutRequestSchema = z.object({
  amount: z.unknown().optional(),
  package_tier: z.string().optional(),
  packageTier: z.string().optional(),
  slug: z.string().optional(),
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

    const parsed = checkoutRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid checkout request payload' }, { status: 400 })
    }

    if (parsed.data.amount !== undefined) {
      return NextResponse.json({ error: 'Client-supplied amount is not allowed' }, { status: 400 })
    }

    const result = await createCheckoutSession({
      amount: parsed.data.amount,
      packageTier: parsed.data.packageTier ?? parsed.data.package_tier,
      slug: parsed.data.slug,
      tenantContext,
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
