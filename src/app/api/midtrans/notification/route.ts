import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { handleMidtransNotification } from '@/features/billing/server'
import { parseJsonBody } from '@/lib/http/request'

export async function POST(request: NextRequest) {
  try {
    const bodyResult = await parseJsonBody(request)
    if ('response' in bodyResult) {
      return bodyResult.response
    }

    const result = await handleMidtransNotification(bodyResult.data)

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
