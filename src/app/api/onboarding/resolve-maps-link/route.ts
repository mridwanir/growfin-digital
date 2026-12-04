import type { NextRequest } from 'next/server'

import type { AppLocale } from '@/lib/i18n/locales'

import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'

import { resolveMapsLinkInputSchema } from '@/features/generator'
import { resolveOnboardingMapsLink } from '@/features/generator/server'
import { getSession } from '@/lib/auth/server'
import { parseJsonBody } from '@/lib/http/request'
import { NEXT_LOCALE_COOKIE, resolveSupportedLocale } from '@/lib/i18n/locales'

export const maxDuration = 30

async function resolveRequestLocale(
  request: NextRequest,
  bodyLocale?: AppLocale,
): Promise<AppLocale> {
  if (bodyLocale) {
    return resolveSupportedLocale(bodyLocale)
  }

  const requestCookieLocale = request.cookies.get(NEXT_LOCALE_COOKIE)?.value
  if (requestCookieLocale) {
    return resolveSupportedLocale(requestCookieLocale)
  }

  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return resolveSupportedLocale(undefined)
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getSession(request.headers)
    if (!session.data?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const bodyResult = await parseJsonBody(request)
    if ('response' in bodyResult) {
      return bodyResult.response
    }

    const parsed = resolveMapsLinkInputSchema.safeParse(bodyResult.data)
    if (!parsed.success) {
      return NextResponse.json(
        {
          code: 'INVALID_INPUT',
          error: parsed.error.issues[0]?.message || 'Google Maps link or Place ID is required',
          fallbackToManual: true,
          fieldErrors: z.flattenError(parsed.error).fieldErrors,
          status: 'error',
        },
        { status: 400 },
      )
    }

    const locale = await resolveRequestLocale(request, parsed.data.locale)
    const result = await resolveOnboardingMapsLink({
      locale,
      rawInput: parsed.data.input,
      sessionId: session.data.session?.id ?? null,
      userId: session.data.user.id,
    })

    if (result.status === 'error') {
      return NextResponse.json(
        {
          code: result.code,
          error: result.error,
          fallbackToManual: result.fallbackToManual,
          status: 'error',
        },
        {
          status: result.httpStatus,
          ...(result.retryAfterSeconds !== undefined
            ? { headers: { 'Retry-After': String(result.retryAfterSeconds) } }
            : {}),
        },
      )
    }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Resolve Google Maps link error:', error)
    return NextResponse.json(
      {
        code: 'UPSTREAM_ERROR',
        error: 'Failed to resolve Google Maps link',
        fallbackToManual: true,
        status: 'error',
      },
      { status: 500 },
    )
  }
}
