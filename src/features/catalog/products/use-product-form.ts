'use client'

import type {
  FormValidateAsyncFn,
  FormValidateFn,
  ReactFormExtendedApi,
} from '@tanstack/react-form'

import type {
  CatalogProduct,
  CreateProductInput,
  ProductVariantInput,
  UpdateProductFieldsInput,
  UpdateProductInput,
} from '../types'
import type { ProductStatus } from '@/db/schema/catalog'
import type { LocaleTranslator } from '@/lib/i18n/messages'
import type { ActionResultLike, FormServerErrors } from '@/lib/safe-action-client'

import { revalidateLogic, useForm } from '@tanstack/react-form'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { toFormFieldErrorsFromIssues, toFormServerErrors } from '@/lib/safe-action-client'

import { createProductAction, updateProductAction } from '../actions'
import { buildCreateProductSchema, buildUpdateProductFieldsSchema } from '../schemas'

export interface ProductVariantOptionDraft {
  _key: string
  label: string
  priceModifier: number
  sortOrder: number
}

export interface ProductVariantDraft {
  _key: string
  name: string
  options: ProductVariantOptionDraft[]
  required: boolean
}

export interface SpecificationDraftRow {
  _key: string
  label: string
  value: string
}

export interface ProductFormValues {
  basePrice: string
  categoryId: string | null
  description: string
  duration: string
  imageGallery: string[]
  imageStorageKey: string | null
  imageUrl: string | null
  lowStockThreshold: string
  name: string
  originalPrice: string
  sku: string
  specifications: SpecificationDraftRow[]
  status: ProductStatus
  stock: string
  trackInventory: boolean
  variants: ProductVariantDraft[]
}

export interface ProductSubmitMeta {
  targetStatus?: ProductStatus
}

export interface UseProductFormOptions {
  initialProduct?: CatalogProduct
  initialValues?: Partial<ProductFormValues>
  mode?: 'create' | 'edit'
  onClearMessages?: () => void
  onCreateSuccess?: (product: CatalogProduct) => void
  onServerError?: (
    result: ActionResultLike | null | undefined,
    serverErrors: FormServerErrors,
  ) => void
  onSubmitInvalid?: (fieldsWithErrors: string[]) => void
  onUpdateSuccess?: (product: CatalogProduct) => void
  persistedProductId?: string
}

export function createClientRowKey(): string {
  return crypto.randomUUID()
}

export function createEmptyVariantOptionDraft(sortOrder = 0): ProductVariantOptionDraft {
  return {
    _key: createClientRowKey(),
    label: '',
    priceModifier: 0,
    sortOrder,
  }
}

export function createEmptyVariantDraft(): ProductVariantDraft {
  return {
    name: '',
    _key: createClientRowKey(),
    options: [createEmptyVariantOptionDraft(0)],
    required: false,
  }
}

export function createEmptySpecificationDraft(): SpecificationDraftRow {
  return {
    _key: createClientRowKey(),
    label: '',
    value: '',
  }
}

export function toVariantDrafts(
  variants: ReadonlyArray<ProductVariantInput> | undefined,
): ProductVariantDraft[] {
  return (variants ?? []).map(variant => ({
    name: variant.name,
    _key: createClientRowKey(),
    required: Boolean(variant.required),
    options: variant.options.map((option, index) => ({
      _key: createClientRowKey(),
      label: option.label,
      priceModifier: option.priceModifier ?? 0,
      sortOrder: option.sortOrder ?? index,
    })),
  }))
}

export function stripVariantDraftKeys(
  variants: ReadonlyArray<ProductVariantDraft>,
): ProductVariantInput[] {
  return variants.map(variant => ({
    name: variant.name,
    required: Boolean(variant.required),
    options: variant.options.map((option, index) => ({
      label: option.label,
      priceModifier: option.priceModifier,
      sortOrder: index,
    })),
  }))
}

export function buildProductFormDefaults(
  product?: CatalogProduct,
  overrides?: Partial<ProductFormValues>,
): ProductFormValues {
  const trackInventory = product ? product.stock !== null : false
  return {
    name: product?.name ?? '',
    basePrice: product ? String(product.basePrice) : '',
    categoryId: product?.categoryId ?? null,
    description: product?.description ?? '',
    duration: product?.duration != null ? String(product.duration) : '',
    imageGallery: product?.imageGallery ? [...product.imageGallery] : [],
    imageStorageKey: product?.imageStorageKey ?? null,
    imageUrl: product?.imageUrl ?? null,
    originalPrice: product?.originalPrice != null ? String(product.originalPrice) : '',
    sku: product?.sku ?? '',
    status: product?.status ?? 'active',
    stock: trackInventory && product?.stock != null ? String(product.stock) : '',
    trackInventory,
    variants: toVariantDrafts(product?.variants),
    lowStockThreshold:
      trackInventory && product?.lowStockThreshold != null ? String(product.lowStockThreshold) : '',
    specifications: (product?.specifications ?? []).map(item => ({
      _key: createClientRowKey(),
      label: item.label,
      value: item.value,
    })),
    ...overrides,
  }
}

function parseOptionalNumberInput(raw: string): { empty: boolean; value: number | null } {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { empty: true, value: null }
  }
  const parsed = Number(trimmed)
  return { empty: false, value: Number.isFinite(parsed) ? parsed : Number.NaN }
}

function hasIncompleteSpecificationRow(rows: ReadonlyArray<SpecificationDraftRow>): boolean {
  return rows.some(row => {
    const hasLabel = row.label.trim().length > 0
    const hasValue = row.value.trim().length > 0
    return hasLabel !== hasValue
  })
}

function hasDirtyVariantFields(fieldMeta: Partial<Record<string, { isDirty?: boolean }>>): boolean {
  return Object.entries(fieldMeta).some(
    ([key, meta]) => (key === 'variants' || key.startsWith('variants[')) && Boolean(meta?.isDirty),
  )
}

function toProductSchemaCandidate(
  values: ProductFormValues,
  options: {
    includeVariants: boolean
    targetStatus?: ProductStatus
  },
) {
  const baseCheck = parseOptionalNumberInput(values.basePrice)
  const originalCheck = parseOptionalNumberInput(values.originalPrice)
  const stockCheck = parseOptionalNumberInput(values.stock)
  const thresholdCheck = parseOptionalNumberInput(values.lowStockThreshold)
  const durationCheck = parseOptionalNumberInput(values.duration)

  const stock = !values.trackInventory ? null : stockCheck.empty ? -1 : stockCheck.value
  const lowStockThreshold = !values.trackInventory
    ? null
    : thresholdCheck.empty
      ? null
      : thresholdCheck.value

  const specifications = values.specifications
    .filter(row => row.label.trim().length > 0 && row.value.trim().length > 0)
    .map(row => ({ label: row.label.trim(), value: row.value.trim() }))

  return {
    name: values.name.trim(),
    basePrice: baseCheck.empty ? 0 : (baseCheck.value ?? Number.NaN),
    categoryId: values.categoryId,
    description: values.description.trim() ? values.description.trim() : null,
    duration: durationCheck.empty ? null : durationCheck.value,
    imageGallery: values.imageGallery,
    imageStorageKey: values.imageStorageKey,
    imageUrl: values.imageUrl,
    lowStockThreshold,
    originalPrice: originalCheck.empty ? null : originalCheck.value,
    sku: values.sku,
    specifications,
    status: options.targetStatus ?? values.status,
    stock,
    ...(options.includeVariants ? { variants: stripVariantDraftKeys(values.variants) } : {}),
  }
}

function buildProductFormValidator(
  mode: 'create' | 'edit',
  tCatalog: LocaleTranslator<'catalog'>,
  tCommon: LocaleTranslator<'common'>,
): FormValidateFn<ProductFormValues> {
  const schema =
    mode === 'create'
      ? buildCreateProductSchema(tCatalog, tCommon)
      : buildUpdateProductFieldsSchema(tCatalog, tCommon)

  return ({ value }) => {
    const candidate = toProductSchemaCandidate(value, {
      includeVariants: true,
      targetStatus: value.status,
    })
    const result = schema.safeParse(candidate)
    const fields = result.success ? {} : toFormFieldErrorsFromIssues(result.error.issues)

    if (hasIncompleteSpecificationRow(value.specifications)) {
      const existing = fields.specifications ?? []
      fields.specifications = [
        ...existing,
        { message: tCatalog('form.specificationRowIncomplete') },
      ]
    }

    return Object.keys(fields).length > 0 ? { fields } : undefined
  }
}

export function extractFieldErrorMessages(errors: ReadonlyArray<unknown>): string[] {
  const messages: string[] = []
  for (const error of errors) {
    let message: string | undefined
    if (typeof error === 'string') {
      message = error
    } else if (error && typeof error === 'object' && 'message' in error) {
      const rawMessage = error.message
      if (typeof rawMessage === 'string') {
        message = rawMessage
      }
    }
    if (message && !messages.includes(message)) {
      messages.push(message)
    }
  }
  return messages
}

export type ProductFormApi = ReactFormExtendedApi<
  ProductFormValues,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  FormValidateFn<ProductFormValues>,
  undefined,
  FormValidateAsyncFn<ProductFormValues>,
  ProductSubmitMeta
>

export function setFormServerErrors(
  form: Pick<ProductFormApi, 'setErrorMap'>,
  serverErrors: FormServerErrors | undefined,
): void {
  form.setErrorMap({ onServer: serverErrors })
}

export function useProductForm({
  initialProduct,
  initialValues,
  mode = 'create',
  onClearMessages,
  onCreateSuccess,
  onServerError,
  onSubmitInvalid,
  onUpdateSuccess,
  persistedProductId,
}: UseProductFormOptions = {}): ProductFormApi {
  const tCatalog = useTranslations('catalog')
  const tCommon = useTranslations('common')

  const defaultValues = useMemo(
    () => buildProductFormDefaults(initialProduct, initialValues),
    [initialProduct, initialValues],
  )

  const createSchema = useMemo(
    () => buildCreateProductSchema(tCatalog, tCommon),
    [tCatalog, tCommon],
  )
  const updateSchema = useMemo(
    () => buildUpdateProductFieldsSchema(tCatalog, tCommon),
    [tCatalog, tCommon],
  )
  const formValidator = useMemo(
    () => buildProductFormValidator(mode, tCatalog, tCommon),
    [mode, tCatalog, tCommon],
  )

  return useForm<
    ProductFormValues,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    FormValidateFn<ProductFormValues>,
    undefined,
    FormValidateAsyncFn<ProductFormValues>,
    ProductSubmitMeta
  >({
    defaultValues,
    validationLogic: revalidateLogic(),
    listeners: {
      onChange: ({ fieldApi, formApi }) => {
        if (fieldApi.state.meta.errorMap.onServer) {
          fieldApi.setMeta(prev => ({
            ...prev,
            errorMap: {
              ...prev.errorMap,
              onServer: undefined,
            },
          }))
        }
        if (formApi.state.errorMap.onServer) {
          setFormServerErrors(formApi, undefined)
        }
      },
    },
    validators: {
      onDynamic: formValidator,
    },
    onSubmitMeta: {} satisfies ProductSubmitMeta,
    onSubmit: async ({ value, formApi, meta }) => {
      onClearMessages?.()
      setFormServerErrors(formApi, { fields: {}, form: undefined })

      if (hasIncompleteSpecificationRow(value.specifications)) {
        setFormServerErrors(formApi, {
          fields: {
            specifications: [{ message: tCatalog('form.specificationRowIncomplete') }],
          },
        })
        onSubmitInvalid?.(['specifications'])
        return
      }

      const includeVariants =
        mode === 'create'
          ? value.variants.length > 0
          : hasDirtyVariantFields(formApi.state.fieldMeta)

      const candidatePayload = toProductSchemaCandidate(value, {
        includeVariants,
        targetStatus: meta?.targetStatus,
      })

      if (mode === 'create') {
        const parsed = createSchema.safeParse(candidatePayload)
        if (!parsed.success) {
          return
        }

        const payload: CreateProductInput = parsed.data
        const result = await createProductAction(payload)
        if (!result || result.data === undefined) {
          const serverErrors = toFormServerErrors(result)
          setFormServerErrors(formApi, serverErrors)
          onServerError?.(result, serverErrors)
          return
        }

        formApi.reset()
        onCreateSuccess?.(result.data)
        return
      }

      const targetProductId = persistedProductId ?? initialProduct?.id
      if (!targetProductId) {
        onServerError?.(null, { fields: {}, form: tCatalog('errors.productNotFound') })
        return
      }

      const parsed = updateSchema.safeParse(candidatePayload)
      if (!parsed.success) {
        return
      }

      const updateFields: UpdateProductFieldsInput = parsed.data
      const payload: UpdateProductInput = {
        productId: targetProductId,
        ...updateFields,
      }
      const result = await updateProductAction(payload)
      if (!result || result.data === undefined) {
        const serverErrors = toFormServerErrors(result)
        setFormServerErrors(formApi, serverErrors)
        onServerError?.(result, serverErrors)
        return
      }

      formApi.reset(buildProductFormDefaults(result.data))
      onUpdateSuccess?.(result.data)
    },
    onSubmitInvalid: ({ formApi }) => {
      const errorFields = Object.entries(formApi.state.fieldMeta)
        .filter(([, meta]) => (meta?.errors.length ?? 0) > 0)
        .map(([field]) => field)
      onSubmitInvalid?.(errorFields)
    },
  })
}
