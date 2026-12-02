'use client'

import type {
  CatalogCategory,
  CatalogProduct,
  CreateProductInput,
  ProductVariantInput,
  UpdateProductFieldsInput,
} from '../types'
import type { TransactionIntent } from '@/db/schema/auth'
import type { ProductStatus, SpecificationItem } from '@/db/schema/catalog'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { AlertCircle, CheckCircle2, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useRef, useState, useTransition } from 'react'

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SelectableCard,
} from '@/components/ui/card'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { PRODUCT_STATUSES } from '@/db/schema/catalog'
import { getDiscountPercentage, hasValidDiscount } from '@/features/storefront'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'

import { createProductAction, updateProductAction } from '../actions'
import {
  createProductSchema,
  DEFAULT_LOW_STOCK_THRESHOLD,
  PRODUCT_FIELD_MESSAGES,
  updateProductFieldsSchema,
} from '../schemas'
import { DeleteProductsDialog } from './delete-products-dialog'
import { MediaGalleryField } from './media-gallery-field'
import { VariantsBuilder } from './variants-builder'

const UNCATEGORIZED_VALUE = '__uncategorized__'

const FIELD_ELEMENT_IDS: Record<string, string> = {
  name: 'product-name',
  basePrice: 'product-base-price',
  categoryId: 'product-category',
  description: 'product-description',
  duration: 'product-duration',
  lowStockThreshold: 'product-low-stock-threshold',
  originalPrice: 'product-original-price',
  sku: 'product-sku',
  stock: 'product-stock',
}

export interface ProductMediaState {
  imageGallery: string[]
  imageStorageKey: string | null
  imageUrl: string | null
}

export interface ProductFormProps {
  categories: CatalogCategory[]
  initialProduct?: CatalogProduct
  mode: 'create' | 'edit'
  tenantTransactionIntent: TransactionIntent
}

interface SpecificationDraftRow {
  key: string
  label: string
  value: string
}

interface FormBaselineSnapshot {
  name: string
  basePriceInput: string
  categoryId: string | null
  description: string
  durationInput: string
  lowStockThresholdInput: string
  media: ProductMediaState
  originalPriceInput: string
  sku: string
  specifications: SpecificationItem[]
  status: ProductStatus
  stockInput: string
  trackInventory: boolean
  variants: ProductVariantInput[]
}

interface ProductSubmissionInput {
  basePriceInput: string
  categoryId: string | null
  description: string
  durationInput: string
  includeVariantsOnEdit: boolean
  lowStockThresholdInput: string
  media: ProductMediaState
  mode: 'create' | 'edit'
  name: string
  originalPriceInput: string
  sku: string
  specRows: SpecificationDraftRow[]
  stockInput: string
  targetStatus: ProductStatus
  trackInventory: boolean
  variants: ProductVariantInput[]
}

type CatalogTranslator = LocaleTranslator<'catalog'>
type CommonTranslator = LocaleTranslator<'common'>
type FieldErrorRecord = Record<string, string[] | undefined>

function mapSerializedVariantsToInput(
  variants: CatalogProduct['variants'] | undefined,
): ProductVariantInput[] {
  return (variants ?? []).map(variant => ({
    name: variant.name,
    required: variant.required,
    options: variant.options.map(option => ({
      label: option.label,
      priceModifier: option.priceModifier,
      sortOrder: option.sortOrder,
    })),
  }))
}

function buildBaselineSnapshot(product?: CatalogProduct): FormBaselineSnapshot {
  const trackInventory = product ? product.stock !== null : false
  return {
    name: product?.name ?? '',
    basePriceInput: product ? String(product.basePrice) : '',
    categoryId: product?.categoryId ?? null,
    description: product?.description ?? '',
    durationInput: product?.duration != null ? String(product.duration) : '',
    originalPriceInput: product?.originalPrice != null ? String(product.originalPrice) : '',
    sku: product?.sku ?? '',
    status: product?.status ?? 'active',
    stockInput: trackInventory && product?.stock != null ? String(product.stock) : '',
    trackInventory,
    variants: mapSerializedVariantsToInput(product?.variants),
    lowStockThresholdInput:
      trackInventory && product?.lowStockThreshold != null ? String(product.lowStockThreshold) : '',
    media: {
      imageGallery: product?.imageGallery ? [...product.imageGallery] : [],
      imageStorageKey: product?.imageStorageKey ?? null,
      imageUrl: product?.imageUrl ?? null,
    },
    specifications: (product?.specifications ?? []).map(item => ({
      label: item.label,
      value: item.value,
    })),
  }
}

function areVariantsEqual(a: ProductVariantInput[], b: ProductVariantInput[]): boolean {
  if (a.length !== b.length) return false
  return a.every((variant, vIdx) => {
    const other = b[vIdx]
    if (
      !other ||
      variant.name !== other.name ||
      Boolean(variant.required) !== Boolean(other.required)
    ) {
      return false
    }
    if (variant.options.length !== other.options.length) return false
    return variant.options.every((opt, oIdx) => {
      const otherOpt = other.options[oIdx]
      return (
        Boolean(otherOpt) &&
        opt.label === otherOpt.label &&
        opt.priceModifier === otherOpt.priceModifier &&
        opt.sortOrder === otherOpt.sortOrder
      )
    })
  })
}

function areFormSnapshotsEqual(a: FormBaselineSnapshot, b: FormBaselineSnapshot): boolean {
  const scalarsMatch =
    a.name === b.name &&
    a.basePriceInput === b.basePriceInput &&
    a.categoryId === b.categoryId &&
    a.description === b.description &&
    a.durationInput === b.durationInput &&
    a.lowStockThresholdInput === b.lowStockThresholdInput &&
    a.originalPriceInput === b.originalPriceInput &&
    a.sku === b.sku &&
    a.status === b.status &&
    a.stockInput === b.stockInput &&
    a.trackInventory === b.trackInventory

  const mediaMatch =
    a.media.imageUrl === b.media.imageUrl &&
    a.media.imageStorageKey === b.media.imageStorageKey &&
    a.media.imageGallery.length === b.media.imageGallery.length &&
    a.media.imageGallery.every((url, idx) => url === b.media.imageGallery[idx])

  const specsMatch =
    a.specifications.length === b.specifications.length &&
    a.specifications.every(
      (item, idx) =>
        item.label === b.specifications[idx]?.label && item.value === b.specifications[idx]?.value,
    )

  return scalarsMatch && mediaMatch && specsMatch && areVariantsEqual(a.variants, b.variants)
}

function toSpecDraftRows(specs: SpecificationItem[]): SpecificationDraftRow[] {
  return specs.map((item, idx) => ({
    key: `spec-${idx}-${item.label}`,
    label: item.label,
    value: item.value,
  }))
}

function parseIntegerInput(raw: string): {
  empty: boolean
  integer: boolean
  value: number | null
} {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { empty: true, integer: true, value: null }
  }
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return { empty: false, integer: false, value: null }
  }
  return { empty: false, integer: true, value: parsed }
}

function buildFieldErrorMap(
  issues: ReadonlyArray<{ message: string; path: ReadonlyArray<PropertyKey> }>,
): Record<string, string[]> {
  const errors: Record<string, string[]> = {}
  for (const issue of issues) {
    const field = String(issue.path[0] ?? 'form')
    if (!errors[field]) {
      errors[field] = []
    }
    if (!errors[field].includes(issue.message)) {
      errors[field].push(issue.message)
    }
  }
  return errors
}

function mergeFieldErrors(
  primary: Record<string, string[]>,
  secondary: Record<string, string[]>,
): Record<string, string[]> {
  const merged: Record<string, string[]> = { ...primary }
  for (const [key, messages] of Object.entries(secondary)) {
    const existing = merged[key] ?? []
    const combined = [...existing]
    for (const msg of messages) {
      if (!combined.includes(msg)) {
        combined.push(msg)
      }
    }
    merged[key] = combined
  }
  return merged
}

function validatePricingFields(
  basePriceInput: string,
  originalPriceInput: string,
  tCatalog: CatalogTranslator,
): {
  basePrice: number
  errors: Record<string, string[]>
  originalPrice: number | null
} {
  const errors: Record<string, string[]> = {}
  const baseCheck = parseIntegerInput(basePriceInput)
  if (baseCheck.empty || !baseCheck.integer || (baseCheck.value ?? 0) < 1) {
    errors.basePrice = [tCatalog('validation.basePricePositive')]
  }

  const originalCheck = parseIntegerInput(originalPriceInput)
  if (
    !originalCheck.empty &&
    (!originalCheck.integer ||
      (originalCheck.value ?? 0) < 1 ||
      (baseCheck.integer &&
        baseCheck.value != null &&
        originalCheck.value != null &&
        originalCheck.value <= baseCheck.value))
  ) {
    errors.originalPrice = [tCatalog('validation.originalPriceMustExceedBase')]
  }

  return {
    basePrice: baseCheck.value ?? 0,
    errors,
    originalPrice: originalCheck.empty ? null : originalCheck.value,
  }
}

function validateInventoryFields(
  trackInventory: boolean,
  stockInput: string,
  lowStockThresholdInput: string,
  tCatalog: CatalogTranslator,
): {
  errors: Record<string, string[]>
  lowStockThreshold: number | null
  stock: number | null
} {
  if (!trackInventory) {
    return { errors: {}, lowStockThreshold: null, stock: null }
  }

  const errors: Record<string, string[]> = {}
  let stock: number | null = null
  let lowStockThreshold: number | null = null

  const stockCheck = parseIntegerInput(stockInput)
  if (stockCheck.empty || !stockCheck.integer || (stockCheck.value ?? -1) < 0) {
    errors.stock = [tCatalog('validation.stockNonNegative')]
  } else {
    stock = stockCheck.value
  }

  const thresholdCheck = parseIntegerInput(lowStockThresholdInput)
  if (!thresholdCheck.empty) {
    if (!thresholdCheck.integer || (thresholdCheck.value ?? -1) < 0) {
      errors.lowStockThreshold = [tCatalog('validation.thresholdNonNegative')]
    } else {
      lowStockThreshold = thresholdCheck.value
    }
  }

  return { errors, lowStockThreshold, stock }
}

function validateAdditionalFields(
  durationInput: string,
  specRows: SpecificationDraftRow[],
  tCatalog: CatalogTranslator,
): {
  duration: number | null
  errors: Record<string, string[]>
  specifications: SpecificationItem[]
} {
  const errors: Record<string, string[]> = {}
  const durationCheck = parseIntegerInput(durationInput)
  let duration: number | null = null

  if (!durationCheck.empty) {
    if (!durationCheck.integer || (durationCheck.value ?? 0) < 1) {
      errors.duration = [tCatalog('validation.durationPositive')]
    } else {
      duration = durationCheck.value
    }
  }

  const hasIncompleteSpec = specRows.some(row => {
    const hasLabel = row.label.trim().length > 0
    const hasValue = row.value.trim().length > 0
    return hasLabel !== hasValue
  })
  if (hasIncompleteSpec) {
    errors.specifications = [tCatalog('form.specificationRowIncomplete')]
  }

  const specifications = specRows
    .filter(row => row.label.trim().length > 0 && row.value.trim().length > 0)
    .map(row => ({ label: row.label.trim(), value: row.value.trim() }))

  return { duration, errors, specifications }
}

function validateVariantsFields(
  variants: ProductVariantInput[],
  tCatalog: CatalogTranslator,
): Record<string, string[]> {
  const variantMessages: string[] = []
  const pushMessage = (message: string) => {
    if (!variantMessages.includes(message)) {
      variantMessages.push(message)
    }
  }

  for (const variant of variants) {
    if (!variant.name.trim()) {
      pushMessage(tCatalog('validation.variantNameRequired'))
    }
    if (variant.options.length === 0) {
      pushMessage(tCatalog('validation.variantOptionsMin'))
    }
    for (const option of variant.options) {
      if (!option.label.trim()) {
        pushMessage(tCatalog('validation.optionLabelRequired'))
      }
    }
  }

  return variantMessages.length > 0 ? { variants: variantMessages } : {}
}

function extractActionFieldErrors(
  fieldErrors: Record<string, string[] | undefined> | undefined,
): Record<string, string[]> {
  const result: Record<string, string[]> = {}
  if (!fieldErrors) {
    return result
  }
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages && messages.length > 0) {
      result[key] = messages
    }
  }
  return result
}

function collectCombinedSchemaErrors(
  parsed: { error?: { issues: Parameters<typeof buildFieldErrorMap>[0] }; success: boolean },
  preValidationErrors: Record<string, string[]>,
  hasCustomVariantErrors: boolean,
): Record<string, string[]> | null {
  const schemaErrors =
    parsed.success || !parsed.error ? {} : buildFieldErrorMap(parsed.error.issues)
  if (hasCustomVariantErrors && schemaErrors.variants) {
    delete schemaErrors.variants
  }
  const combinedErrors = mergeFieldErrors(preValidationErrors, schemaErrors)
  if (Object.keys(combinedErrors).length > 0 || !parsed.success) {
    return combinedErrors
  }
  return null
}

function validateAndBuildProductPayload(
  input: ProductSubmissionInput,
  tCatalog: CatalogTranslator,
  tCommon: CommonTranslator,
):
  | { data: CreateProductInput; mode: 'create'; success: true }
  | { data: UpdateProductFieldsInput; mode: 'edit'; success: true }
  | { errors: Record<string, string[]>; success: false } {
  const pricing = validatePricingFields(input.basePriceInput, input.originalPriceInput, tCatalog)
  const inventory = validateInventoryFields(
    input.trackInventory,
    input.stockInput,
    input.lowStockThresholdInput,
    tCatalog,
  )
  const additional = validateAdditionalFields(input.durationInput, input.specRows, tCatalog)
  const shouldIncludeVariants =
    input.mode === 'create' ? input.variants.length > 0 : input.includeVariantsOnEdit
  const variantsErrors = shouldIncludeVariants
    ? validateVariantsFields(input.variants, tCatalog)
    : {}

  const preValidationErrors = mergeFieldErrors(
    pricing.errors,
    mergeFieldErrors(inventory.errors, mergeFieldErrors(additional.errors, variantsErrors)),
  )

  const candidatePayload: CreateProductInput | UpdateProductFieldsInput = {
    name: input.name.trim(),
    basePrice: pricing.basePrice,
    categoryId: input.categoryId,
    description: input.description.trim() ? input.description.trim() : null,
    duration: additional.duration,
    imageGallery: input.media.imageGallery,
    imageStorageKey: input.media.imageStorageKey,
    imageUrl: input.media.imageUrl,
    lowStockThreshold: inventory.lowStockThreshold,
    originalPrice: pricing.originalPrice,
    sku: input.sku.trim() ? input.sku.trim() : null,
    specifications: additional.specifications,
    status: input.targetStatus,
    stock: inventory.stock,
    ...(shouldIncludeVariants ? { variants: input.variants } : {}),
  }

  const translateZodKey = (key: string, values?: Record<string, number | string>) => {
    if (key.startsWith('catalog.validation.')) {
      const subKey = key.slice('catalog.'.length)
      return tCatalog(subKey as 'validation.productNameRequired')
    }
    if (key === 'common.validation.invalidType') {
      return tCommon('validation.invalidType', { expected: String(values?.expected ?? '') })
    }
    if (
      key === 'common.validation.exactLength' ||
      key === 'common.validation.minItems' ||
      key === 'common.validation.minLength' ||
      key === 'common.validation.minNumber'
    ) {
      const subKey = key.slice('common.'.length) as 'validation.minNumber'
      return tCommon(subKey, { minimum: String(values?.minimum ?? 0) })
    }
    if (
      key === 'common.validation.maxItems' ||
      key === 'common.validation.maxLength' ||
      key === 'common.validation.maxNumber'
    ) {
      const subKey = key.slice('common.'.length) as 'validation.maxNumber'
      return tCommon(subKey, { maximum: String(values?.maximum ?? 0) })
    }
    if (key.startsWith('common.validation.')) {
      const subKey = key.slice('common.'.length)
      return tCommon(subKey as 'validation.required')
    }
    return undefined
  }

  const zodOptions = {
    error: createZodErrorMap(translateZodKey, { fieldMessages: PRODUCT_FIELD_MESSAGES }),
  }
  const hasCustomVariantErrors = Boolean(variantsErrors.variants?.length)

  if (input.mode === 'create') {
    const parsed = createProductSchema.safeParse(candidatePayload, zodOptions)
    const errors = collectCombinedSchemaErrors(parsed, preValidationErrors, hasCustomVariantErrors)
    if (errors || !parsed.success) {
      return { errors: errors ?? preValidationErrors, success: false }
    }
    return { data: parsed.data, mode: 'create', success: true }
  }

  const parsed = updateProductFieldsSchema.safeParse(candidatePayload, zodOptions)
  const errors = collectCombinedSchemaErrors(parsed, preValidationErrors, hasCustomVariantErrors)
  if (errors || !parsed.success) {
    return { errors: errors ?? preValidationErrors, success: false }
  }
  return { data: parsed.data, mode: 'edit', success: true }
}

function computeDiscountPercent(basePriceInput: string, originalPriceInput: string): number {
  const base = parseIntegerInput(basePriceInput)
  const original = parseIntegerInput(originalPriceInput)
  if (!base.integer || base.value == null || base.value <= 0) {
    return 0
  }
  if (!original.integer || original.value == null) {
    return 0
  }
  if (!hasValidDiscount(base.value, original.value)) {
    return 0
  }
  return getDiscountPercentage(base.value, original.value)
}

function ProductFormHeader({
  isDraftFlow,
  isPending,
  mode,
  onDiscard,
  onSaveDraft,
  onPublish,
  tCatalog,
}: {
  isDraftFlow: boolean
  isPending: boolean
  mode: 'create' | 'edit'
  tCatalog: CatalogTranslator
  onDiscard: () => void
  onPublish: () => void
  onSaveDraft: () => void
}) {
  return (
    <div className="border-separator flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex flex-col gap-1.5">
        <nav
          aria-label={tCatalog('breadcrumbLabel')}
          className="text-secondary flex items-center gap-1.5 text-sm"
        >
          <Link
            className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/dashboard"
          >
            {tCatalog('form.breadcrumbHome')}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          <Link
            className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/dashboard/products"
          >
            {tCatalog('form.breadcrumbProducts')}
          </Link>
          <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
          <span aria-current="page" className="text-primary font-medium">
            {mode === 'create' ? tCatalog('form.breadcrumbAdd') : tCatalog('form.breadcrumbEdit')}
          </span>
        </nav>

        <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
          {mode === 'create' ? tCatalog('form.createTitle') : tCatalog('form.editTitle')}
        </h1>
        <p className="text-secondary text-sm text-pretty">
          {mode === 'create' ? tCatalog('form.createSubtitle') : tCatalog('form.editSubtitle')}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Button disabled={isPending} type="button" variant="outline" onClick={onDiscard}>
          {tCatalog('form.discard')}
        </Button>

        {isDraftFlow ? (
          <>
            <Button disabled={isPending} type="button" variant="outline" onClick={onSaveDraft}>
              {isPending ? <Spinner className="size-4" /> : null}
              <span>{tCatalog('form.saveDraft')}</span>
            </Button>
            <Button disabled={isPending} type="button" variant="default" onClick={onPublish}>
              {isPending ? <Spinner className="size-4" /> : null}
              <span>{tCatalog('form.publishProduct')}</span>
            </Button>
          </>
        ) : (
          <Button disabled={isPending} form="product-editor-form" type="submit" variant="default">
            {isPending ? <Spinner className="size-4" /> : null}
            <span>{isPending ? tCatalog('form.saving') : tCatalog('form.saveChanges')}</span>
          </Button>
        )}
      </div>
    </div>
  )
}

function BasicInformationCard({
  categories,
  categoryId,
  clearFieldError,
  description,
  fieldErrors,
  isPending,
  name,
  onCategoryChange,
  onDescriptionChange,
  onNameChange,
  onSkuChange,
  sku,
  tCatalog,
}: {
  name: string
  categories: CatalogCategory[]
  categoryId: string | null
  description: string
  fieldErrors: FieldErrorRecord
  isPending: boolean
  sku: string
  tCatalog: CatalogTranslator
  clearFieldError: (field: string) => void
  onCategoryChange: (value: string | null) => void
  onDescriptionChange: (value: string) => void
  onNameChange: (value: string) => void
  onSkuChange: (value: string) => void
}) {
  const selectedCategoryLabel =
    categoryId === null
      ? tCatalog('product.uncategorized')
      : (categories.find(category => category.id === categoryId)?.name ??
        tCatalog('product.uncategorized'))

  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.basicInfoTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.basicInfoDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <Field data-invalid={Boolean(fieldErrors.name?.length)}>
          <FieldLabel htmlFor="product-name">{tCatalog('form.nameLabel')}</FieldLabel>
          <Input
            required
            aria-describedby={fieldErrors.name?.length ? 'product-name-error' : undefined}
            aria-invalid={Boolean(fieldErrors.name?.length)}
            disabled={isPending}
            id="product-name"
            name="name"
            placeholder={tCatalog('form.namePlaceholder')}
            value={name}
            onChange={e => {
              onNameChange(e.target.value)
              clearFieldError('name')
            }}
          />
          <FieldError id="product-name-error">{fieldErrors.name?.[0]}</FieldError>
        </Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field data-invalid={Boolean(fieldErrors.sku?.length)}>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="product-sku">{tCatalog('form.skuLabel')}</FieldLabel>
              <span className="text-secondary text-xs">{tCatalog('form.skuOptional')}</span>
            </div>
            <Input
              aria-describedby={fieldErrors.sku?.length ? 'product-sku-error' : 'product-sku-hint'}
              aria-invalid={Boolean(fieldErrors.sku?.length)}
              disabled={isPending}
              id="product-sku"
              name="sku"
              placeholder={tCatalog('form.skuPlaceholder')}
              value={sku}
              onChange={e => {
                onSkuChange(e.target.value)
                clearFieldError('sku')
              }}
            />
            {fieldErrors.sku?.length ? (
              <FieldError id="product-sku-error">{fieldErrors.sku[0]}</FieldError>
            ) : (
              <FieldDescription id="product-sku-hint">{tCatalog('form.skuHint')}</FieldDescription>
            )}
          </Field>

          <Field data-invalid={Boolean(fieldErrors.categoryId?.length)}>
            <FieldLabel htmlFor="product-category">{tCatalog('form.categoryLabel')}</FieldLabel>
            <Select
              disabled={isPending}
              value={categoryId ?? UNCATEGORIZED_VALUE}
              onValueChange={nextValue => {
                if (!nextValue) return
                onCategoryChange(nextValue === UNCATEGORIZED_VALUE ? null : nextValue)
                clearFieldError('categoryId')
              }}
            >
              <SelectTrigger
                aria-invalid={Boolean(fieldErrors.categoryId?.length)}
                className="w-full"
                id="product-category"
                aria-describedby={
                  fieldErrors.categoryId?.length ? 'product-category-error' : undefined
                }
              >
                <SelectValue>{selectedCategoryLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNCATEGORIZED_VALUE}>
                  {tCatalog('product.uncategorized')}
                </SelectItem>
                {categories.map(category => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError id="product-category-error">{fieldErrors.categoryId?.[0]}</FieldError>
          </Field>
        </div>

        <Field data-invalid={Boolean(fieldErrors.description?.length)}>
          <FieldLabel htmlFor="product-description">{tCatalog('form.descriptionLabel')}</FieldLabel>
          <Textarea
            aria-invalid={Boolean(fieldErrors.description?.length)}
            disabled={isPending}
            id="product-description"
            name="description"
            placeholder={tCatalog('form.descriptionPlaceholder')}
            rows={4}
            value={description}
            onChange={e => {
              onDescriptionChange(e.target.value)
              clearFieldError('description')
            }}
            aria-describedby={
              fieldErrors.description?.length ? 'product-description-error' : undefined
            }
          />
          <FieldError id="product-description-error">{fieldErrors.description?.[0]}</FieldError>
        </Field>
      </CardContent>
    </Card>
  )
}

function ProductMediaCard({
  fieldErrors,
  isPending,
  media,
  name,
  onMediaChange,
  tCatalog,
}: {
  name: string
  fieldErrors: FieldErrorRecord
  isPending: boolean
  media: ProductMediaState
  tCatalog: CatalogTranslator
  onMediaChange: (next: ProductMediaState) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.mediaTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.mediaDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <MediaGalleryField
          disabled={isPending}
          fieldErrors={fieldErrors}
          productName={name}
          value={media}
          onChange={onMediaChange}
        />
      </CardContent>
    </Card>
  )
}

function ProductVariantsCard({
  fieldErrors,
  isPending,
  onVariantsChange,
  tCatalog,
  variants,
}: {
  fieldErrors: FieldErrorRecord
  isPending: boolean
  tCatalog: CatalogTranslator
  variants: ProductVariantInput[]
  onVariantsChange: (next: ProductVariantInput[]) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.variantsTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.variantsDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <VariantsBuilder
          disabled={isPending}
          fieldErrors={fieldErrors}
          value={variants}
          onChange={onVariantsChange}
        />
      </CardContent>
    </Card>
  )
}

function StatusAndPricingCards({
  basePriceInput,
  clearFieldError,
  discountPercent,
  fieldErrors,
  isPending,
  onBasePriceChange,
  onOriginalPriceChange,
  onStatusChange,
  originalPriceInput,
  status,
  tCatalog,
}: {
  basePriceInput: string
  discountPercent: number
  fieldErrors: FieldErrorRecord
  isPending: boolean
  originalPriceInput: string
  status: ProductStatus
  tCatalog: CatalogTranslator
  clearFieldError: (field: string) => void
  onBasePriceChange: (value: string) => void
  onOriginalPriceChange: (value: string) => void
  onStatusChange: (status: ProductStatus) => void
}) {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{tCatalog('form.statusTitle')}</CardTitle>
          <CardDescription>{tCatalog('form.statusDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div
            aria-label={tCatalog('form.statusGroupLabel')}
            className="flex flex-col gap-2.5"
            role="radiogroup"
          >
            {PRODUCT_STATUSES.map(option => {
              const isSelected = status === option
              return (
                <SelectableCard
                  key={option}
                  as="label"
                  className="gap-1 p-3.5"
                  selected={isSelected}
                >
                  <input
                    checked={isSelected}
                    className="sr-only"
                    disabled={isPending}
                    name="status"
                    type="radio"
                    value={option}
                    onChange={() => {
                      onStatusChange(option)
                      clearFieldError('status')
                    }}
                  />
                  <span className="text-primary text-sm font-semibold">
                    {tCatalog(`form.statuses.${option}.label`)}
                  </span>
                  <span className="text-secondary text-xs text-pretty">
                    {tCatalog(`form.statuses.${option}.description`)}
                  </span>
                </SelectableCard>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tCatalog('form.pricingTitle')}</CardTitle>
          <CardDescription>{tCatalog('form.pricingDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field data-invalid={Boolean(fieldErrors.basePrice?.length)}>
            <FieldLabel htmlFor="product-base-price">{tCatalog('form.basePriceLabel')}</FieldLabel>
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <InputGroupText>{tCatalog('form.currencyPrefix')}</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                required
                aria-invalid={Boolean(fieldErrors.basePrice?.length)}
                className="tabular-nums"
                disabled={isPending}
                id="product-base-price"
                inputMode="numeric"
                min={1}
                name="basePrice"
                placeholder={tCatalog('form.basePricePlaceholder')}
                step={1}
                type="number"
                value={basePriceInput}
                onChange={e => {
                  onBasePriceChange(e.target.value)
                  clearFieldError('basePrice')
                  clearFieldError('originalPrice')
                }}
                aria-describedby={
                  fieldErrors.basePrice?.length ? 'product-base-price-error' : undefined
                }
              />
            </InputGroup>
            <FieldError id="product-base-price-error">{fieldErrors.basePrice?.[0]}</FieldError>
          </Field>

          <Field data-invalid={Boolean(fieldErrors.originalPrice?.length)}>
            <div className="flex items-center justify-between gap-2">
              <FieldLabel htmlFor="product-original-price">
                {tCatalog('form.originalPriceLabel')}
              </FieldLabel>
              {discountPercent > 0 && (
                <Badge className="tabular-nums" size="sm" tone="success">
                  {tCatalog('form.discountBadge', { percent: String(discountPercent) })}
                </Badge>
              )}
            </div>
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <InputGroupText>{tCatalog('form.currencyPrefix')}</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                aria-invalid={Boolean(fieldErrors.originalPrice?.length)}
                className="tabular-nums"
                disabled={isPending}
                id="product-original-price"
                inputMode="numeric"
                min={1}
                name="originalPrice"
                placeholder={tCatalog('form.originalPricePlaceholder')}
                step={1}
                type="number"
                value={originalPriceInput}
                onChange={e => {
                  onOriginalPriceChange(e.target.value)
                  clearFieldError('originalPrice')
                }}
                aria-describedby={
                  fieldErrors.originalPrice?.length
                    ? 'product-original-price-error'
                    : 'product-original-price-hint'
                }
              />
            </InputGroup>
            {fieldErrors.originalPrice?.length ? (
              <FieldError id="product-original-price-error">
                {fieldErrors.originalPrice[0]}
              </FieldError>
            ) : (
              <FieldDescription id="product-original-price-hint">
                {tCatalog('form.originalPriceHint')}
              </FieldDescription>
            )}
          </Field>
        </CardContent>
      </Card>
    </>
  )
}

function InventoryCard({
  clearFieldError,
  fieldErrors,
  isPending,
  lowStockThresholdInput,
  onLowStockThresholdChange,
  onStockChange,
  onTrackInventoryChange,
  stockInput,
  tCatalog,
  trackInventory,
}: {
  fieldErrors: FieldErrorRecord
  isPending: boolean
  lowStockThresholdInput: string
  stockInput: string
  tCatalog: CatalogTranslator
  trackInventory: boolean
  clearFieldError: (field: string) => void
  onLowStockThresholdChange: (value: string) => void
  onStockChange: (value: string) => void
  onTrackInventoryChange: (checked: boolean) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.inventoryTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.inventoryDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-0.5">
            <Label htmlFor="product-track-inventory">{tCatalog('form.trackInventoryLabel')}</Label>
            <p className="text-secondary text-xs">{tCatalog('form.trackInventoryDescription')}</p>
          </div>
          <Switch
            checked={trackInventory}
            disabled={isPending}
            id="product-track-inventory"
            onCheckedChange={onTrackInventoryChange}
          />
        </div>

        {trackInventory && (
          <div className="border-separator grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2">
            <Field data-invalid={Boolean(fieldErrors.stock?.length)}>
              <FieldLabel htmlFor="product-stock">{tCatalog('form.stockLabel')}</FieldLabel>
              <Input
                aria-describedby={fieldErrors.stock?.length ? 'product-stock-error' : undefined}
                aria-invalid={Boolean(fieldErrors.stock?.length)}
                className="tabular-nums"
                disabled={isPending}
                id="product-stock"
                inputMode="numeric"
                min={0}
                name="stock"
                placeholder={tCatalog('form.stockPlaceholder')}
                step={1}
                type="number"
                value={stockInput}
                onChange={e => {
                  onStockChange(e.target.value)
                  clearFieldError('stock')
                }}
              />
              <FieldError id="product-stock-error">{fieldErrors.stock?.[0]}</FieldError>
            </Field>

            <Field data-invalid={Boolean(fieldErrors.lowStockThreshold?.length)}>
              <FieldLabel htmlFor="product-low-stock-threshold">
                {tCatalog('form.lowStockThresholdLabel')}
              </FieldLabel>
              <Input
                aria-invalid={Boolean(fieldErrors.lowStockThreshold?.length)}
                className="tabular-nums"
                disabled={isPending}
                id="product-low-stock-threshold"
                inputMode="numeric"
                min={0}
                name="lowStockThreshold"
                placeholder={tCatalog('form.lowStockThresholdPlaceholder')}
                step={1}
                type="number"
                value={lowStockThresholdInput}
                onChange={e => {
                  onLowStockThresholdChange(e.target.value)
                  clearFieldError('lowStockThreshold')
                }}
                aria-describedby={
                  fieldErrors.lowStockThreshold?.length
                    ? 'product-low-stock-threshold-error'
                    : 'product-low-stock-threshold-hint'
                }
              />
              {fieldErrors.lowStockThreshold?.length ? (
                <FieldError id="product-low-stock-threshold-error">
                  {fieldErrors.lowStockThreshold[0]}
                </FieldError>
              ) : (
                <FieldDescription id="product-low-stock-threshold-hint">
                  {tCatalog('form.lowStockThresholdHint')}
                </FieldDescription>
              )}
            </Field>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function DurationField({
  clearFieldError,
  durationInput,
  fieldErrors,
  isPending,
  onDurationChange,
  tCatalog,
}: {
  durationInput: string
  fieldErrors: FieldErrorRecord
  isPending: boolean
  tCatalog: CatalogTranslator
  clearFieldError: (field: string) => void
  onDurationChange: (value: string) => void
}) {
  return (
    <Field data-invalid={Boolean(fieldErrors.duration?.length)}>
      <FieldLabel htmlFor="product-duration">{tCatalog('form.durationLabel')}</FieldLabel>
      <Input
        aria-invalid={Boolean(fieldErrors.duration?.length)}
        className="tabular-nums"
        disabled={isPending}
        id="product-duration"
        inputMode="numeric"
        min={1}
        name="duration"
        placeholder={tCatalog('form.durationPlaceholder')}
        step={1}
        type="number"
        value={durationInput}
        onChange={e => {
          onDurationChange(e.target.value)
          clearFieldError('duration')
        }}
        aria-describedby={
          fieldErrors.duration?.length ? 'product-duration-error' : 'product-duration-hint'
        }
      />
      {fieldErrors.duration?.length ? (
        <FieldError id="product-duration-error">{fieldErrors.duration[0]}</FieldError>
      ) : (
        <FieldDescription id="product-duration-hint">
          {tCatalog('form.durationHint')}
        </FieldDescription>
      )}
    </Field>
  )
}

function AdditionalDetailsCard({
  additionalAccordionValue,
  clearFieldError,
  durationInput,
  fieldErrors,
  isPending,
  onAccordionChange,
  onAddSpecification,
  onDurationChange,
  onRemoveSpecification,
  onUpdateSpecification,
  specRows,
  tCatalog,
  tenantTransactionIntent,
}: {
  additionalAccordionValue: string[]
  durationInput: string
  fieldErrors: FieldErrorRecord
  isPending: boolean
  specRows: SpecificationDraftRow[]
  tCatalog: CatalogTranslator
  tenantTransactionIntent: TransactionIntent
  clearFieldError: (field: string) => void
  onAccordionChange: (value: string[]) => void
  onAddSpecification: () => void
  onDurationChange: (value: string) => void
  onRemoveSpecification: (rowKey: string) => void
  onUpdateSpecification: (rowKey: string, field: 'label' | 'value', nextValue: string) => void
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.additionalDetailsTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.additionalDetailsDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {tenantTransactionIntent === 'appointment_booking' ? (
          <DurationField
            clearFieldError={clearFieldError}
            durationInput={durationInput}
            fieldErrors={fieldErrors}
            isPending={isPending}
            tCatalog={tCatalog}
            onDurationChange={onDurationChange}
          />
        ) : (
          <Accordion value={additionalAccordionValue} onValueChange={onAccordionChange}>
            <AccordionItem className="border-b-0" value="service-duration">
              <AccordionTrigger className="py-1 text-sm">
                {tCatalog('form.additionalDetailsTrigger')}
              </AccordionTrigger>
              <AccordionContent>
                <div className="pt-2">
                  <DurationField
                    clearFieldError={clearFieldError}
                    durationInput={durationInput}
                    fieldErrors={fieldErrors}
                    isPending={isPending}
                    tCatalog={tCatalog}
                    onDurationChange={onDurationChange}
                  />
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}

        <div className="border-separator flex flex-col gap-3 border-t pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-col gap-0.5">
              <span className="text-primary text-sm font-medium">
                {tCatalog('form.specificationsLabel')}
              </span>
              <p className="text-secondary text-xs">{tCatalog('form.specificationsHint')}</p>
            </div>
            <Button
              disabled={isPending}
              size="sm"
              type="button"
              variant="outline"
              onClick={onAddSpecification}
            >
              <Plus className="size-3.5" data-icon="inline-start" />
              <span>{tCatalog('form.addSpecification')}</span>
            </Button>
          </div>

          {specRows.length > 0 && (
            <div className="flex flex-col gap-2.5">
              {specRows.map((row, index) => {
                const specsDescribedBy = fieldErrors.specifications?.length
                  ? 'product-specifications-error'
                  : undefined
                return (
                  <div key={row.key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                    <Field>
                      <FieldLabel htmlFor={`spec-label-${row.key}`}>
                        {tCatalog('form.specificationLabelField')}
                      </FieldLabel>
                      <Input
                        aria-describedby={specsDescribedBy}
                        disabled={isPending}
                        id={`spec-label-${row.key}`}
                        placeholder={tCatalog('form.specificationLabelPlaceholder')}
                        value={row.label}
                        onChange={e => onUpdateSpecification(row.key, 'label', e.target.value)}
                      />
                    </Field>
                    <Field>
                      <FieldLabel htmlFor={`spec-value-${row.key}`}>
                        {tCatalog('form.specificationValueField')}
                      </FieldLabel>
                      <Input
                        aria-describedby={specsDescribedBy}
                        disabled={isPending}
                        id={`spec-value-${row.key}`}
                        placeholder={tCatalog('form.specificationValuePlaceholder')}
                        value={row.value}
                        onChange={e => onUpdateSpecification(row.key, 'value', e.target.value)}
                      />
                    </Field>
                    <Button
                      className="text-secondary hover:text-primary"
                      disabled={isPending}
                      size="icon"
                      type="button"
                      variant="ghost"
                      onClick={() => onRemoveSpecification(row.key)}
                      aria-label={tCatalog('form.removeSpecification', {
                        index: String(index + 1),
                      })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                )
              })}
            </div>
          )}

          <FieldError id="product-specifications-error">
            {fieldErrors.specifications?.[0]}
          </FieldError>
        </div>
      </CardContent>
    </Card>
  )
}

export function ProductForm({
  categories,
  initialProduct,
  mode,
  tenantTransactionIntent,
}: ProductFormProps) {
  const tCatalog = useTranslations('catalog')
  const tCommon = useTranslations('common')
  const router = useRouter()

  const [baseline, setBaseline] = useState<FormBaselineSnapshot>(() =>
    buildBaselineSnapshot(initialProduct),
  )
  const [persistedProduct, setPersistedProduct] = useState<CatalogProduct | undefined>(
    initialProduct,
  )

  const [name, setName] = useState(baseline.name)
  const [sku, setSku] = useState(baseline.sku)
  const [categoryId, setCategoryId] = useState<string | null>(baseline.categoryId)
  const [description, setDescription] = useState(baseline.description)
  const [status, setStatus] = useState<ProductStatus>(baseline.status)
  const [basePriceInput, setBasePriceInput] = useState(baseline.basePriceInput)
  const [originalPriceInput, setOriginalPriceInput] = useState(baseline.originalPriceInput)
  const [trackInventory, setTrackInventory] = useState(baseline.trackInventory)
  const [stockInput, setStockInput] = useState(baseline.stockInput)
  const [lowStockThresholdInput, setLowStockThresholdInput] = useState(
    baseline.lowStockThresholdInput,
  )
  const [durationInput, setDurationInput] = useState(baseline.durationInput)
  const [specRows, setSpecRows] = useState<SpecificationDraftRow[]>(() =>
    toSpecDraftRows(baseline.specifications),
  )
  const [media, setMedia] = useState<ProductMediaState>(baseline.media)
  const [variants, setVariants] = useState<ProductVariantInput[]>(baseline.variants)
  const [variantsDirty, setVariantsDirty] = useState(false)

  const [fieldErrors, setFieldErrors] = useState<FieldErrorRecord>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isDiscardOpen, setIsDiscardOpen] = useState(false)
  const [isDeleteOpen, setIsDeleteOpen] = useState(false)
  const [additionalAccordionValue, setAdditionalAccordionValue] = useState<string[]>(() =>
    baseline.durationInput ? ['service-duration'] : [],
  )
  const [isPending, startTransition] = useTransition()

  const specCounterRef = useRef(specRows.length)
  const errorSummaryRef = useRef<HTMLDivElement>(null)

  const currentSnapshot: FormBaselineSnapshot = useMemo(
    () => ({
      name,
      basePriceInput,
      categoryId,
      description,
      durationInput,
      lowStockThresholdInput,
      media,
      originalPriceInput,
      sku,
      specifications: specRows.map(row => ({ label: row.label.trim(), value: row.value.trim() })),
      status,
      stockInput,
      trackInventory,
      variants,
    }),
    [
      basePriceInput,
      categoryId,
      description,
      durationInput,
      lowStockThresholdInput,
      media,
      name,
      originalPriceInput,
      sku,
      specRows,
      status,
      stockInput,
      trackInventory,
      variants,
    ],
  )

  const isDirty = !areFormSnapshotsEqual(baseline, currentSnapshot)
  const isDraftFlow = mode === 'create' || persistedProduct?.status === 'draft'
  const discountPercent = computeDiscountPercent(basePriceInput, originalPriceInput)

  const clearFieldError = (field: string) => {
    setFieldErrors(prev => {
      if (!prev[field]) return prev
      const next = { ...prev }
      delete next[field]
      return next
    })
  }

  const focusFirstError = (errors: FieldErrorRecord) => {
    const firstKey = Object.keys(errors).find(key => (errors[key]?.length ?? 0) > 0)
    if (firstKey && FIELD_ELEMENT_IDS[firstKey]) {
      const element = document.getElementById(FIELD_ELEMENT_IDS[firstKey])
      if (element) {
        element.focus()
        return
      }
    }
    errorSummaryRef.current?.focus()
  }

  const handleTrackInventoryChange = (checked: boolean) => {
    setTrackInventory(checked)
    clearFieldError('stock')
    clearFieldError('lowStockThreshold')

    if (!checked) {
      setStockInput('')
      setLowStockThresholdInput('')
      return
    }

    if (!stockInput.trim()) {
      setStockInput('0')
    }
    if (!lowStockThresholdInput.trim()) {
      setLowStockThresholdInput(String(DEFAULT_LOW_STOCK_THRESHOLD))
    }
  }

  const handleAddSpecification = () => {
    specCounterRef.current += 1
    setSpecRows(prev => [
      ...prev,
      { key: `spec-new-${specCounterRef.current}`, label: '', value: '' },
    ])
    clearFieldError('specifications')
  }

  const handleUpdateSpecification = (
    rowKey: string,
    field: 'label' | 'value',
    nextValue: string,
  ) => {
    setSpecRows(prev =>
      prev.map(row => (row.key === rowKey ? { ...row, [field]: nextValue } : row)),
    )
    clearFieldError('specifications')
  }

  const handleRemoveSpecification = (rowKey: string) => {
    setSpecRows(prev => prev.filter(row => row.key !== rowKey))
    clearFieldError('specifications')
  }

  const applySavedProduct = (savedProduct: CatalogProduct) => {
    const nextBaseline = buildBaselineSnapshot(savedProduct)
    setPersistedProduct(savedProduct)
    setBaseline(nextBaseline)
    setStatus(savedProduct.status)
    setName(nextBaseline.name)
    setSku(nextBaseline.sku)
    setCategoryId(nextBaseline.categoryId)
    setDescription(nextBaseline.description)
    setBasePriceInput(nextBaseline.basePriceInput)
    setOriginalPriceInput(nextBaseline.originalPriceInput)
    setTrackInventory(nextBaseline.trackInventory)
    setStockInput(nextBaseline.stockInput)
    setLowStockThresholdInput(nextBaseline.lowStockThresholdInput)
    setDurationInput(nextBaseline.durationInput)
    setSpecRows(toSpecDraftRows(nextBaseline.specifications))
    setMedia(nextBaseline.media)
    setVariants(nextBaseline.variants)
    setVariantsDirty(false)
    setSuccessMessage(tCatalog('form.saveSuccess'))
    router.refresh()
  }

  const submitWithStatus = (targetStatus: ProductStatus) => {
    if (isPending) {
      return
    }

    setServerError(null)
    setSuccessMessage(null)

    const validation = validateAndBuildProductPayload(
      {
        name,
        basePriceInput,
        categoryId,
        description,
        durationInput,
        includeVariantsOnEdit: variantsDirty,
        lowStockThresholdInput,
        media,
        mode,
        originalPriceInput,
        sku,
        specRows,
        stockInput,
        targetStatus,
        trackInventory,
        variants,
      },
      tCatalog,
      tCommon,
    )

    if (!validation.success) {
      setFieldErrors(validation.errors)
      if (validation.errors.duration?.length && tenantTransactionIntent !== 'appointment_booking') {
        setAdditionalAccordionValue(['service-duration'])
      }
      requestAnimationFrame(() => focusFirstError(validation.errors))
      return
    }

    setFieldErrors({})

    startTransition(async () => {
      const result =
        validation.mode === 'create'
          ? await createProductAction(validation.data)
          : persistedProduct
            ? await updateProductAction({ productId: persistedProduct.id, ...validation.data })
            : null

      if (!result) {
        setServerError(tCatalog('errors.productNotFound'))
        return
      }

      if (result.data === undefined) {
        const nextFieldErrors = extractActionFieldErrors(result.validationErrors?.fieldErrors)
        if (Object.keys(nextFieldErrors).length > 0) {
          setFieldErrors(nextFieldErrors)
          requestAnimationFrame(() => focusFirstError(nextFieldErrors))
        }
        setServerError(
          result.serverError ??
            result.validationErrors?.formErrors?.[0] ??
            Object.values(nextFieldErrors).flat()[0] ??
            tCatalog(
              mode === 'create' ? 'errors.createProductFailed' : 'errors.updateProductFailed',
            ),
        )
        return
      }

      if (mode === 'create') {
        router.push('/dashboard/products')
        router.refresh()
        return
      }

      applySavedProduct(result.data)
    })
  }

  const activeFieldErrors = Object.entries(fieldErrors).filter(
    ([, messages]) => (messages?.length ?? 0) > 0,
  )
  const fieldErrorCount = activeFieldErrors.length
  const hasAlertSummary = fieldErrorCount > 0 || Boolean(serverError)

  return (
    <div className="flex flex-col gap-6">
      <ProductFormHeader
        isDraftFlow={isDraftFlow}
        isPending={isPending}
        mode={mode}
        tCatalog={tCatalog}
        onDiscard={() => {
          if (!isDirty) {
            router.push('/dashboard/products')
            return
          }
          setIsDiscardOpen(true)
        }}
        onPublish={() => submitWithStatus('active')}
        onSaveDraft={() => submitWithStatus('draft')}
      />

      <form
        noValidate
        className="flex flex-col gap-6"
        id="product-editor-form"
        onSubmit={event => {
          event.preventDefault()
          submitWithStatus(status)
        }}
      >
        {hasAlertSummary && (
          <Alert
            ref={errorSummaryRef}
            data-slot="validation-summary"
            tabIndex={-1}
            variant="destructive"
          >
            <AlertCircle className="size-4" />
            <AlertTitle>
              {fieldErrorCount > 0
                ? tCatalog('form.validationSummaryTitle', { count: String(fieldErrorCount) })
                : serverError}
            </AlertTitle>
            {fieldErrorCount > 0 && (
              <AlertDescription>
                <ul className="ml-4 flex list-disc flex-col gap-1">
                  {activeFieldErrors.map(([field, messages]) => (
                    <li key={field}>{messages?.[0]}</li>
                  ))}
                </ul>
              </AlertDescription>
            )}
          </Alert>
        )}

        {successMessage && !hasAlertSummary && (
          <Alert className="border-success-border bg-success-subtle text-success-text">
            <CheckCircle2 className="size-4" />
            <AlertDescription>{successMessage}</AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <BasicInformationCard
              categories={categories}
              categoryId={categoryId}
              clearFieldError={clearFieldError}
              description={description}
              fieldErrors={fieldErrors}
              isPending={isPending}
              name={name}
              sku={sku}
              tCatalog={tCatalog}
              onCategoryChange={setCategoryId}
              onDescriptionChange={setDescription}
              onNameChange={setName}
              onSkuChange={setSku}
            />

            <ProductMediaCard
              fieldErrors={fieldErrors}
              isPending={isPending}
              media={media}
              name={name}
              tCatalog={tCatalog}
              onMediaChange={nextMedia => {
                setMedia(nextMedia)
                clearFieldError('imageUrl')
                clearFieldError('imageGallery')
              }}
            />

            <ProductVariantsCard
              fieldErrors={fieldErrors}
              isPending={isPending}
              tCatalog={tCatalog}
              variants={variants}
              onVariantsChange={nextVariants => {
                setVariants(nextVariants)
                setVariantsDirty(true)
                clearFieldError('variants')
              }}
            />
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            <StatusAndPricingCards
              basePriceInput={basePriceInput}
              clearFieldError={clearFieldError}
              discountPercent={discountPercent}
              fieldErrors={fieldErrors}
              isPending={isPending}
              originalPriceInput={originalPriceInput}
              status={status}
              tCatalog={tCatalog}
              onBasePriceChange={setBasePriceInput}
              onOriginalPriceChange={setOriginalPriceInput}
              onStatusChange={setStatus}
            />

            <InventoryCard
              clearFieldError={clearFieldError}
              fieldErrors={fieldErrors}
              isPending={isPending}
              lowStockThresholdInput={lowStockThresholdInput}
              stockInput={stockInput}
              tCatalog={tCatalog}
              trackInventory={trackInventory}
              onLowStockThresholdChange={setLowStockThresholdInput}
              onStockChange={setStockInput}
              onTrackInventoryChange={handleTrackInventoryChange}
            />

            <AdditionalDetailsCard
              additionalAccordionValue={additionalAccordionValue}
              clearFieldError={clearFieldError}
              durationInput={durationInput}
              fieldErrors={fieldErrors}
              isPending={isPending}
              specRows={specRows}
              tCatalog={tCatalog}
              tenantTransactionIntent={tenantTransactionIntent}
              onAccordionChange={setAdditionalAccordionValue}
              onAddSpecification={handleAddSpecification}
              onDurationChange={setDurationInput}
              onRemoveSpecification={handleRemoveSpecification}
              onUpdateSpecification={handleUpdateSpecification}
            />

            {mode === 'edit' && persistedProduct && (
              <Card className="border-danger-border">
                <CardHeader>
                  <CardTitle className="text-danger-text">
                    {tCatalog('form.dangerZoneTitle')}
                  </CardTitle>
                  <CardDescription>{tCatalog('form.dangerZoneDescription')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    disabled={isPending}
                    type="button"
                    variant="destructive"
                    onClick={() => setIsDeleteOpen(true)}
                  >
                    <Trash2 className="size-4" data-icon="inline-start" />
                    <span>{tCatalog('form.deleteProductButton')}</span>
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </form>

      <Dialog open={isDiscardOpen} onOpenChange={setIsDiscardOpen}>
        <DialogContent closeLabel={tCommon('actions.close')}>
          <DialogHeader>
            <DialogTitle>{tCatalog('discardDialog.title')}</DialogTitle>
            <DialogDescription>{tCatalog('discardDialog.description')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="py-2" />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsDiscardOpen(false)}>
              {tCatalog('discardDialog.keepEditing')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setIsDiscardOpen(false)
                router.push('/dashboard/products')
              }}
            >
              {tCatalog('discardDialog.discardChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {mode === 'edit' && persistedProduct && (
        <DeleteProductsDialog
          open={isDeleteOpen}
          products={[{ id: persistedProduct.id, name: persistedProduct.name }]}
          onDeleted={() => {
            router.push('/dashboard/products')
            router.refresh()
          }}
          onOpenChange={setIsDeleteOpen}
        />
      )}
    </div>
  )
}
