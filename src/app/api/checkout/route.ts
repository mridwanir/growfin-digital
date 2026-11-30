import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { createCheckoutSession } from '@/features/billing/server'

const SELF_SERVE_TIERS = ['instan', 'instant', 'pro', 'pro-basic', 'pro-advanced'] as const

const checkoutRequestSchema = z
  .object({
    package_tier: z.enum(SELF_SERVE_TIERS).optional(),
    packageTier: z.enum(SELF_SERVE_TIERS).optional(),
    slug: z.string().trim().min(1).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.packageTier && !data.package_tier) {
      ctx.addIssue({
        code: 'custom',
        message: 'Package tier is required',
        path: ['packageTier'],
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

    const parsed = checkoutRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid checkout request payload',
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 },
      )
    }

    const result = await createCheckoutSession({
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
