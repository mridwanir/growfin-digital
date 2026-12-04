import { NextResponse } from 'next/server'
import { z } from 'zod'

export async function parseJsonBody(
  request: Request,
): Promise<{ data: unknown } | { response: NextResponse }> {
  try {
    const data: unknown = await request.json()
    return { data }
  } catch {
    return {
      response: NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 }),
    }
  }
}

export function zodValidationErrorResponse(
  zodError: z.ZodError,
  fallbackMessage: string,
): NextResponse {
  return NextResponse.json(
    {
      error: zodError.issues[0]?.message || fallbackMessage,
      fieldErrors: z.flattenError(zodError).fieldErrors,
    },
    { status: 400 },
  )
}
