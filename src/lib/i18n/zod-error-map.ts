import type { z } from 'zod'

import type { LocaleTranslator } from './messages'

export type ZodErrorTranslator =
  | LocaleTranslator
  | LocaleTranslator<'auth'>
  | LocaleTranslator<'billing'>
  | LocaleTranslator<'catalog'>
  | LocaleTranslator<'common'>
  | LocaleTranslator<'storefront'>
  | ((key: string, values?: Record<string, number | string>) => string | undefined)
export interface CreateZodErrorMapOptions {
  fieldMessages?: Record<string, string>
}

function translateCommonKey(
  t: LocaleTranslator<'common'>,
  key: string,
  values?: Record<string, number | string>,
): string | undefined {
  const normalized = key.startsWith('common.') ? key.slice('common.'.length) : key
  switch (normalized) {
    case 'validation.exactLength':
      return t('validation.exactLength', { minimum: String(values?.minimum ?? 0) })
    case 'validation.fallback':
      return t('validation.fallback')
    case 'validation.invalidEmail':
      return t('validation.invalidEmail')
    case 'validation.invalidInput':
      return t('validation.invalidInput')
    case 'validation.invalidRegex':
      return t('validation.invalidRegex')
    case 'validation.invalidSlug':
      return t('validation.invalidSlug')
    case 'validation.invalidType':
      return t('validation.invalidType', { expected: String(values?.expected ?? '') })
    case 'validation.invalidUrl':
      return t('validation.invalidUrl')
    case 'validation.invalidUuid':
      return t('validation.invalidUuid')
    case 'validation.invalidValue':
      return t('validation.invalidValue')
    case 'validation.maxItems':
      return t('validation.maxItems', { maximum: String(values?.maximum ?? 0) })
    case 'validation.maxLength':
      return t('validation.maxLength', { maximum: String(values?.maximum ?? 0) })
    case 'validation.maxNumber':
      return t('validation.maxNumber', { maximum: String(values?.maximum ?? 0) })
    case 'validation.minItems':
      return t('validation.minItems', { minimum: String(values?.minimum ?? 0) })
    case 'validation.minLength':
      return t('validation.minLength', { minimum: String(values?.minimum ?? 0) })
    case 'validation.minNumber':
      return t('validation.minNumber', { minimum: String(values?.minimum ?? 0) })
    case 'validation.required':
      return t('validation.required')
    default:
      return undefined
  }
}

function translateAuthKey(t: LocaleTranslator<'auth'>, key: string): string | undefined {
  const normalized = key.startsWith('auth.') ? key.slice('auth.'.length) : key
  switch (normalized) {
    case 'onboarding.validation.categoryRequired':
      return t('onboarding.validation.categoryRequired')
    case 'onboarding.validation.emailInvalid':
      return t('onboarding.validation.emailInvalid')
    case 'onboarding.validation.googleMapsUrlInvalid':
      return t('onboarding.validation.googleMapsUrlInvalid')
    case 'onboarding.validation.nameMax':
      return t('onboarding.validation.nameMax')
    case 'onboarding.validation.nameRequired':
      return t('onboarding.validation.nameRequired')
    case 'onboarding.validation.passwordMin':
      return t('onboarding.validation.passwordMin')
    case 'onboarding.validation.phoneInvalid':
      return t('onboarding.validation.phoneInvalid')
    case 'onboarding.validation.phoneMax':
      return t('onboarding.validation.phoneMax')
    case 'onboarding.validation.phoneRequired':
      return t('onboarding.validation.phoneRequired')
    case 'onboarding.validation.slugInvalid':
      return t('onboarding.validation.slugInvalid')
    case 'onboarding.validation.slugMax':
      return t('onboarding.validation.slugMax')
    case 'onboarding.validation.slugRequired':
      return t('onboarding.validation.slugRequired')
    case 'onboarding.validation.userNameRequired':
      return t('onboarding.validation.userNameRequired')
    default:
      return undefined
  }
}

function translateBillingKey(t: LocaleTranslator<'billing'>, key: string): string | undefined {
  const normalized = key.startsWith('billing.') ? key.slice('billing.'.length) : key
  switch (normalized) {
    case 'validation.invalidOrderId':
      return t('validation.invalidOrderId')
    case 'validation.orderIdRequired':
      return t('validation.orderIdRequired')
    case 'validation.packageTierRequired':
      return t('validation.packageTierRequired')
    default:
      return undefined
  }
}

function translateCatalogKey(t: LocaleTranslator<'catalog'>, key: string): string | undefined {
  const normalized = key.startsWith('catalog.') ? key.slice('catalog.'.length) : key
  switch (normalized) {
    case 'validation.basePriceNonNegative':
      return t('validation.basePriceNonNegative')
    case 'validation.basePricePositive':
      return t('validation.basePricePositive')
    case 'validation.bulkIdsRequired':
      return t('validation.bulkIdsRequired')
    case 'validation.categoryNameRequired':
      return t('validation.categoryNameRequired')
    case 'validation.durationPositive':
      return t('validation.durationPositive')
    case 'validation.duplicateCategoryOrder':
      return t('validation.duplicateCategoryOrder')
    case 'validation.imageGalleryMax':
      return t('validation.imageGalleryMax')
    case 'validation.invalidCategoryId':
      return t('validation.invalidCategoryId')
    case 'validation.invalidProductId':
      return t('validation.invalidProductId')
    case 'validation.invalidSlug':
      return t('validation.invalidSlug')
    case 'validation.optionLabelRequired':
      return t('validation.optionLabelRequired')
    case 'validation.originalPriceMustExceedBase':
      return t('validation.originalPriceMustExceedBase')
    case 'validation.productNameRequired':
      return t('validation.productNameRequired')
    case 'validation.productSkuExists':
      return t('validation.productSkuExists')
    case 'validation.skuMaxLength':
      return t('validation.skuMaxLength')
    case 'validation.stockNonNegative':
      return t('validation.stockNonNegative')
    case 'validation.thresholdNonNegative':
      return t('validation.thresholdNonNegative')
    case 'validation.variantNameRequired':
      return t('validation.variantNameRequired')
    case 'validation.variantOptionsMin':
      return t('validation.variantOptionsMin')
    default:
      return undefined
  }
}

function translateStorefrontKey(
  t: LocaleTranslator<'storefront'>,
  key: string,
): string | undefined {
  const normalized = key.startsWith('storefront.') ? key.slice('storefront.'.length) : key
  switch (normalized) {
    case 'validation.addressMinLength':
      return t('validation.addressMinLength')
    case 'validation.checkInOrDateRequired':
      return t('validation.checkInOrDateRequired')
    case 'validation.companyOrProjectRequired':
      return t('validation.companyOrProjectRequired')
    case 'validation.customerNameRequired':
      return t('validation.customerNameRequired')
    case 'validation.guestCountMin':
      return t('validation.guestCountMin')
    case 'validation.preferredDateRequired':
      return t('validation.preferredDateRequired')
    case 'validation.preferredTimeRequired':
      return t('validation.preferredTimeRequired')
    case 'validation.tableNumberRequired':
      return t('validation.tableNumberRequired')
    default:
      return undefined
  }
}

function translateRootKey(
  t: LocaleTranslator,
  key: string,
  values?: Record<string, number | string>,
): string | undefined {
  switch (key) {
    case 'common.validation.exactLength':
      return t('common.validation.exactLength', { minimum: String(values?.minimum ?? 0) })
    case 'common.validation.fallback':
      return t('common.validation.fallback')
    case 'common.validation.invalidEmail':
      return t('common.validation.invalidEmail')
    case 'common.validation.invalidInput':
      return t('common.validation.invalidInput')
    case 'common.validation.invalidRegex':
      return t('common.validation.invalidRegex')
    case 'common.validation.invalidSlug':
      return t('common.validation.invalidSlug')
    case 'common.validation.invalidType':
      return t('common.validation.invalidType', { expected: String(values?.expected ?? '') })
    case 'common.validation.invalidUrl':
      return t('common.validation.invalidUrl')
    case 'common.validation.invalidUuid':
      return t('common.validation.invalidUuid')
    case 'common.validation.invalidValue':
      return t('common.validation.invalidValue')
    case 'common.validation.maxItems':
      return t('common.validation.maxItems', { maximum: String(values?.maximum ?? 0) })
    case 'common.validation.maxLength':
      return t('common.validation.maxLength', { maximum: String(values?.maximum ?? 0) })
    case 'common.validation.maxNumber':
      return t('common.validation.maxNumber', { maximum: String(values?.maximum ?? 0) })
    case 'common.validation.minItems':
      return t('common.validation.minItems', { minimum: String(values?.minimum ?? 0) })
    case 'common.validation.minLength':
      return t('common.validation.minLength', { minimum: String(values?.minimum ?? 0) })
    case 'common.validation.minNumber':
      return t('common.validation.minNumber', { minimum: String(values?.minimum ?? 0) })
    case 'common.validation.required':
      return t('common.validation.required')
    case 'auth.onboarding.validation.categoryRequired':
      return t('auth.onboarding.validation.categoryRequired')
    case 'auth.onboarding.validation.emailInvalid':
      return t('auth.onboarding.validation.emailInvalid')
    case 'auth.onboarding.validation.googleMapsUrlInvalid':
      return t('auth.onboarding.validation.googleMapsUrlInvalid')
    case 'auth.onboarding.validation.nameMax':
      return t('auth.onboarding.validation.nameMax')
    case 'auth.onboarding.validation.nameRequired':
      return t('auth.onboarding.validation.nameRequired')
    case 'auth.onboarding.validation.passwordMin':
      return t('auth.onboarding.validation.passwordMin')
    case 'auth.onboarding.validation.phoneInvalid':
      return t('auth.onboarding.validation.phoneInvalid')
    case 'auth.onboarding.validation.phoneMax':
      return t('auth.onboarding.validation.phoneMax')
    case 'auth.onboarding.validation.phoneRequired':
      return t('auth.onboarding.validation.phoneRequired')
    case 'auth.onboarding.validation.slugInvalid':
      return t('auth.onboarding.validation.slugInvalid')
    case 'auth.onboarding.validation.slugMax':
      return t('auth.onboarding.validation.slugMax')
    case 'auth.onboarding.validation.slugRequired':
      return t('auth.onboarding.validation.slugRequired')
    case 'auth.onboarding.validation.userNameRequired':
      return t('auth.onboarding.validation.userNameRequired')
    case 'billing.validation.invalidOrderId':
      return t('billing.validation.invalidOrderId')
    case 'billing.validation.orderIdRequired':
      return t('billing.validation.orderIdRequired')
    case 'billing.validation.packageTierRequired':
      return t('billing.validation.packageTierRequired')
    case 'catalog.validation.basePriceNonNegative':
      return t('catalog.validation.basePriceNonNegative')
    case 'catalog.validation.basePricePositive':
      return t('catalog.validation.basePricePositive')
    case 'catalog.validation.bulkIdsRequired':
      return t('catalog.validation.bulkIdsRequired')
    case 'catalog.validation.categoryNameRequired':
      return t('catalog.validation.categoryNameRequired')
    case 'catalog.validation.durationPositive':
      return t('catalog.validation.durationPositive')
    case 'catalog.validation.duplicateCategoryOrder':
      return t('catalog.validation.duplicateCategoryOrder')
    case 'catalog.validation.imageGalleryMax':
      return t('catalog.validation.imageGalleryMax')
    case 'catalog.validation.invalidCategoryId':
      return t('catalog.validation.invalidCategoryId')
    case 'catalog.validation.invalidProductId':
      return t('catalog.validation.invalidProductId')
    case 'catalog.validation.invalidSlug':
      return t('catalog.validation.invalidSlug')
    case 'catalog.validation.optionLabelRequired':
      return t('catalog.validation.optionLabelRequired')
    case 'catalog.validation.originalPriceMustExceedBase':
      return t('catalog.validation.originalPriceMustExceedBase')
    case 'catalog.validation.productNameRequired':
      return t('catalog.validation.productNameRequired')
    case 'catalog.validation.productSkuExists':
      return t('catalog.validation.productSkuExists')
    case 'catalog.validation.skuMaxLength':
      return t('catalog.validation.skuMaxLength')
    case 'catalog.validation.stockNonNegative':
      return t('catalog.validation.stockNonNegative')
    case 'catalog.validation.thresholdNonNegative':
      return t('catalog.validation.thresholdNonNegative')
    case 'catalog.validation.variantNameRequired':
      return t('catalog.validation.variantNameRequired')
    case 'catalog.validation.variantOptionsMin':
      return t('catalog.validation.variantOptionsMin')
    case 'dashboard.errors.invalidPhone':
      return t('dashboard.errors.invalidPhone')
    case 'storefront.validation.addressMinLength':
      return t('storefront.validation.addressMinLength')
    case 'storefront.validation.checkInOrDateRequired':
      return t('storefront.validation.checkInOrDateRequired')
    case 'storefront.validation.companyOrProjectRequired':
      return t('storefront.validation.companyOrProjectRequired')
    case 'storefront.validation.customerNameRequired':
      return t('storefront.validation.customerNameRequired')
    case 'storefront.validation.guestCountMin':
      return t('storefront.validation.guestCountMin')
    case 'storefront.validation.preferredDateRequired':
      return t('storefront.validation.preferredDateRequired')
    case 'storefront.validation.preferredTimeRequired':
      return t('storefront.validation.preferredTimeRequired')
    case 'storefront.validation.tableNumberRequired':
      return t('storefront.validation.tableNumberRequired')
    default:
      return undefined
  }
}

function resolveKey(
  translator: ZodErrorTranslator,
  key: string,
  values?: Record<string, number | string>,
): string | undefined {
  if (!('has' in translator)) {
    return translator(key, values)
  }
  switch (translator.__namespace) {
    case 'common':
      return translateCommonKey(translator, key, values)
    case 'auth':
      return translateAuthKey(translator, key)
    case 'billing':
      return translateBillingKey(translator, key)
    case 'catalog':
      return translateCatalogKey(translator, key)
    case 'storefront':
      return translateStorefrontKey(translator, key)
    case 'root':
      return translateRootKey(translator, key, values)
    default:
      return undefined
  }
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
  return (issue: z.core.$ZodRawIssue) => {
    const { key, values } = resolveIssueSpec(issue, options?.fieldMessages)
    const message = resolveKey(t, key, values) ?? resolveKey(t, 'common.validation.fallback')
    return message ? { message } : undefined
  }
}
