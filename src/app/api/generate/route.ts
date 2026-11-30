import type { NextRequest } from 'next/server'

import { NextResponse } from 'next/server'

import { generateStorefrontDraft } from '@/features/generator/server'
import { parseJsonBody } from '@/lib/http/request'

export async function POST(request: NextRequest) {
  try {
    const bodyResult = await parseJsonBody(request)
    if ('response' in bodyResult) {
      return bodyResult.response
    }

    const result = await generateStorefrontDraft(bodyResult.data)
    if (!result.success) {
      return NextResponse.json(
        result.fieldErrors
          ? { error: result.error, fieldErrors: result.fieldErrors }
          : { error: result.error },
        { status: result.status },
      )
    }

    return NextResponse.json(result)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal Server Error'
    console.error('Website generation error:', error)

    return NextResponse.json({ error: `Failed to generate website: ${message}` }, { status: 500 })
  }
}
