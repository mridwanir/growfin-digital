import type {
  FlattenedValidationErrors,
  SafeActionResult,
  ValidationErrors,
} from 'next-safe-action'

import type { AppLocale } from '@/lib/i18n/locales'

import {
  createSafeActionClient,
  DEFAULT_SERVER_ERROR_MESSAGE,
  isNavigationError,
  returnServerError,
  returnValidationErrors,
} from 'next-safe-action'
import { cookies } from 'next/headers'

import { resolveActiveTenantContext } from '@/features/auth/server'
import { getSession } from '@/lib/auth/server'
import {
  DEFAULT_LOCALE,
  isSupportedLocale,
  NEXT_LOCALE_COOKIE,
  resolveSupportedLocale,
} from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import 'server-only'

export {
  DEFAULT_SERVER_ERROR_MESSAGE,
  isNavigationError,
  returnServerError,
  returnValidationErrors,
}
export type { FlattenedValidationErrors, SafeActionResult, ValidationErrors }

export async function flattenNestedValidationErrors(validationErrors: unknown): Promise<{
  fieldErrors: Record<string, string[] | undefined>
  formErrors: string[]
}> {
  const flattened: { fieldErrors: Record<string, string[] | undefined>; formErrors: string[] } = {
    fieldErrors: {},
    formErrors: [],
  }
  const visit = (node: unknown, prefix: string) => {
    if (node === null || typeof node !== 'object') {
      return
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === '_errors' && Array.isArray(value)) {
        const messages = value.filter((item): item is string => typeof item === 'string')
        if (messages.length > 0) {
          if (prefix) {
            flattened.fieldErrors[prefix] = messages
          } else {
            flattened.formErrors = messages
          }
        }
        continue
      }
      const nextPrefix = prefix ? `${prefix}.${key}` : key
      visit(value, nextPrefix)
    }
  }

  visit(validationErrors, '')
  return flattened
}

function extractClientInputLocale(clientInput: unknown): AppLocale | undefined {
  if (
    clientInput !== null &&
    typeof clientInput === 'object' &&
    'locale' in clientInput &&
    isSupportedLocale(clientInput.locale)
  ) {
    return clientInput.locale
  }
  return undefined
}

export async function resolveActionLocale(overrideLocale?: unknown): Promise<AppLocale> {
  if (isSupportedLocale(overrideLocale)) {
    return overrideLocale
  }
  try {
    const cookieStore = await cookies()
    return resolveSupportedLocale(cookieStore.get(NEXT_LOCALE_COOKIE)?.value)
  } catch {
    return DEFAULT_LOCALE
  }
}

export class ActionAuthError extends Error {
  readonly customMessage?: string

  constructor(customMessage?: string) {
    super(customMessage ?? 'Unauthorized')
    this.name = 'ActionAuthError'
    this.customMessage = customMessage
  }
}

export class ActionTenantError extends Error {
  readonly customMessage?: string

  constructor(customMessage?: string) {
    super(customMessage ?? 'Tenant not found or forbidden')
    this.name = 'ActionTenantError'
    this.customMessage = customMessage
  }
}

export class ActionServerError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ActionServerError'
  }
}

export interface PgErrorInfo {
  code?: string
  constraint?: string
  detail?: string
}

function readStringProperty(target: object, key: string): string | undefined {
  const value: unknown = Reflect.get(target, key)
  return typeof value === 'string' ? value : undefined
}

export function extractPgErrorInfo(error: unknown): PgErrorInfo {
  let current: unknown = error
  for (let depth = 0; depth < 5 && typeof current === 'object' && current !== null; depth++) {
    const code = readStringProperty(current, 'code')
    if (code !== undefined) {
      return {
        code,
        constraint: readStringProperty(current, 'constraint'),
        detail: readStringProperty(current, 'detail'),
      }
    }
    current = Reflect.get(current, 'cause')
  }
  return {}
}

export const publicActionClient = createSafeActionClient({
  defaultValidationErrorsShape: 'flattened',
  handleServerError: async (error, { clientInput, ctx }) => {
    const unknownError: unknown = error
    if (isNavigationError(unknownError)) {
      throw error
    }
    const ctxLocale =
      ctx !== null && typeof ctx === 'object' && 'locale' in ctx && isSupportedLocale(ctx.locale)
        ? ctx.locale
        : undefined
    const locale = ctxLocale ?? (await resolveActionLocale(extractClientInputLocale(clientInput)))
    const dashboardT = createLocaleTranslator(locale, 'dashboard')
    if (error instanceof ActionAuthError) {
      return error.customMessage ?? dashboardT('errors.unauthorized')
    }
    if (error instanceof ActionTenantError) {
      return error.customMessage ?? dashboardT('errors.tenantNotFound')
    }
    if (error instanceof ActionServerError) {
      return error.message
    }

    const pgError = extractPgErrorInfo(error)
    if (pgError.code === '23505') {
      console.error('[SafeAction:PG:23505]', error)
      return dashboardT('errors.duplicateRecord')
    }
    if (pgError.code === '23503') {
      console.error('[SafeAction:PG:23503]', error)
      return dashboardT('errors.referencedRecordNotFound')
    }
    if (pgError.code === '22P02') {
      console.error('[SafeAction:PG:22P02]', error)
      return dashboardT('errors.invalidIdentifier')
    }

    const commonT = createLocaleTranslator(locale, 'common')
    console.error('[SafeAction]', error)
    return commonT('status.error')
  },
}).use(async ({ clientInput, next }) => {
  const locale = await resolveActionLocale(extractClientInputLocale(clientInput))
  return next({ ctx: { locale } })
})

export const authActionClient = publicActionClient.use(async ({ next }) => {
  const { data: sessionPayload } = await getSession()
  if (!sessionPayload?.user?.id) {
    throw new ActionAuthError()
  }
  return next({
    ctx: {
      session: sessionPayload,
      user: sessionPayload.user,
    },
  })
})

export const tenantActionClient = publicActionClient.use(async ({ next }) => {
  const tenantContext = await resolveActiveTenantContext()
  if (tenantContext.status === 'unauthenticated') {
    throw new ActionAuthError()
  }
  if (tenantContext.status === 'no_tenant') {
    throw new ActionTenantError()
  }
  return next({
    ctx: {
      session: tenantContext.session,
      tenant: tenantContext.currentTenant,
      tenants: tenantContext.tenants,
      user: tenantContext.session.user,
    },
  })
})
