import type { z } from 'zod'

import type { LocaleTranslator } from './messages'

export type ZodErrorTranslator =
  | LocaleTranslator<'common'>
  | LocaleTranslator
  | ((key: string, values?: Record<string, number | string>) => string)
export interface CreateZodErrorMapOptions {
  fieldMessages?: Record<string, string>
}

interface DynamicTranslator {
  (key: string, values?: Record<string, number | string>): string
  has?: (key: string) => boolean
}

function resolveKey(
  translator: DynamicTranslator,
  key: string,
  values?: Record<string, number | string>,
): string | undefined {
  if (typeof translator.has === 'function') {
    if (translator.has(key)) {
      return translator(key, values)
    }
    if (key.startsWith('common.')) {
      const stripped = key.slice('common.'.length)
      if (translator.has(stripped)) {
        return translator(stripped, values)
      }
    }
    return undefined
  }
  return translator(key, values)
}

function resolveTooSmall(issue: Extract<z.core.$ZodRawIssue, { code: 'too_small' }>): {
  key: string
  values?: Record<string, number | string>
} {
  const minimum = Number(issue.minimum)
  if (issue.exact && issue.origin === 'string') {
    return { key: 'common.validation.exactLength', values: { minimum } }
  }
  if (issue.origin === 'string') {
    if (minimum === 1 && issue.inclusive !== false) {
      return { key: 'common.validation.required' }
    }
    return { key: 'common.validation.minLength', values: { minimum } }
  }
  if (issue.origin === 'array' || issue.origin === 'set') {
    return { key: 'common.validation.minItems', values: { minimum } }
  }
  if (issue.origin === 'number' || issue.origin === 'int' || issue.origin === 'bigint') {
    return { key: 'common.validation.minNumber', values: { minimum } }
  }
  return { key: 'common.validation.fallback' }
}

function resolveTooBig(issue: Extract<z.core.$ZodRawIssue, { code: 'too_big' }>): {
  key: string
  values?: Record<string, number | string>
} {
  const maximum = Number(issue.maximum)
  if (issue.origin === 'string') {
    return { key: 'common.validation.maxLength', values: { maximum } }
  }
  if (issue.origin === 'array' || issue.origin === 'set') {
    return { key: 'common.validation.maxItems', values: { maximum } }
  }
  if (issue.origin === 'number' || issue.origin === 'int' || issue.origin === 'bigint') {
    return { key: 'common.validation.maxNumber', values: { maximum } }
  }
  return { key: 'common.validation.fallback' }
}

function resolveInvalidFormat(
  issue: Extract<z.core.$ZodRawIssue, { code: 'invalid_format' }>,
): string {
  switch (issue.format) {
    case 'email':
      return 'common.validation.invalidEmail'
    case 'url':
      return 'common.validation.invalidUrl'
    case 'uuid':
    case 'uuidv4':
    case 'uuidv6':
    case 'guid':
      return 'common.validation.invalidUuid'
    case 'regex':
      return 'common.validation.invalidRegex'
    default:
      return 'common.validation.invalidInput'
  }
}

function resolveFieldOverrideKey(
  issue: z.core.$ZodRawIssue,
  fieldMessages?: Record<string, string>,
): string | undefined {
  if (!fieldMessages || !issue.path || issue.path.length === 0) {
    return undefined
  }
  const pathKey = issue.path.map(String).join('.')
  return fieldMessages[`${pathKey}.${issue.code}`] ?? fieldMessages[pathKey]
}

function resolveCustomValues(
  params?: Record<string, unknown>,
): Record<string, number | string> | undefined {
  if (!params) return undefined
  const values: Record<string, number | string> = {}
  for (const [k, v] of Object.entries(params)) {
    if (k !== 'i18nKey' && (typeof v === 'string' || typeof v === 'number')) {
      values[k] = v
    }
  }
  return Object.keys(values).length > 0 ? values : undefined
}

function resolveIssueSpec(
  issue: z.core.$ZodRawIssue,
  fieldMessages?: Record<string, string>,
): { key: string; values?: Record<string, number | string> } {
  if (issue.code === 'custom' && typeof issue.params?.i18nKey === 'string') {
    return {
      key: issue.params.i18nKey,
      values: resolveCustomValues(issue.params),
    }
  }

  const overrideKey = resolveFieldOverrideKey(issue, fieldMessages)
  if (overrideKey) {
    return { key: overrideKey }
  }

  switch (issue.code) {
    case 'too_small':
      return resolveTooSmall(issue)
    case 'too_big':
      return resolveTooBig(issue)
    case 'invalid_format':
      return { key: resolveInvalidFormat(issue) }
    case 'invalid_type':
      return issue.input === undefined
        ? { key: 'common.validation.required' }
        : { key: 'common.validation.invalidType', values: { expected: String(issue.expected) } }
    case 'invalid_value':
      return { key: 'common.validation.invalidValue' }
    case 'custom':
      return { key: 'common.validation.invalidInput' }
    default:
      return { key: 'common.validation.fallback' }
  }
}

export function createZodErrorMap(
  t: ZodErrorTranslator,
  options?: CreateZodErrorMapOptions,
): z.core.$ZodErrorMap {
  const translator = t as unknown as DynamicTranslator

  return (issue: z.core.$ZodRawIssue) => {
    const { key, values } = resolveIssueSpec(issue, options?.fieldMessages)
    const message =
      resolveKey(translator, key, values) ?? resolveKey(translator, 'common.validation.fallback')
    return message ? { message } : undefined
  }
}
