import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { handleMidtransNotification } from '@/features/billing/server'

export async function POST(request: NextRequest) {
  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
    }

    const result = await handleMidtransNotification(body)

    if (result.error) {
      return NextResponse.json(
        result.fieldErrors
          ? { error: result.error, fieldErrors: result.fieldErrors }
          : { error: result.error },
        { status: result.status },
      )
    }
    return NextResponse.json({ message: result.message }, { status: result.status })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Internal webhook error'
    console.error('[Midtrans Webhook Error]:', error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
