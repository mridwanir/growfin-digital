'use client'

import type { CatalogCategory, CatalogProduct } from '../types'
import type { ProductFeatureAccess } from './feature-access'
import type { ProductFormApi } from './use-product-form'
import type { TransactionIntent } from '@/db/schema/auth'
import type { ProductStatus } from '@/db/schema/catalog'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { useSelector } from '@tanstack/react-form'
import { AlertCircle, CheckCircle2, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLayoutEffect, useRef, useState } from 'react'

import { ChoiceCard } from '@/components/shared/choice-card'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { RadioGroup } from '@/components/ui/radio-group'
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
import { getActionErrorMessage } from '@/lib/safe-action-client'

import { DEFAULT_LOW_STOCK_THRESHOLD } from '../schemas'
import { ArchiveProductsDialog } from './archive-products-dialog'
import { DEFAULT_PRODUCT_FEATURE_ACCESS } from './feature-access'
import { ProductFeatureAccessProvider, useIsFeatureLocked } from './feature-access-context'
import { FeatureAccessHint } from './feature-access-hint'
import { MediaGalleryField } from './media-gallery-field'
import {
  createEmptySpecificationDraft,
  extractFieldErrorMessages,
  setFormServerErrors,
  useProductForm,
} from './use-product-form'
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
  /**
   * Which plan-gated fields are included in the website's plan. Defaults to all included.
   */
  featureAccess?: ProductFeatureAccess
  initialProduct?: CatalogProduct
  mode: 'create' | 'edit'
  tenantTransactionIntent: TransactionIntent
}

type CatalogTranslator = LocaleTranslator<'catalog'>

function parseIntegerInput(raw: string): {
  integer: boolean
  value: number | null
} {
  const trimmed = raw.trim()
  if (!trimmed) {
    return { integer: true, value: null }
  }
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return { integer: false, value: null }
  }
  return { integer: true, value: parsed }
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
  onPublish,
  onSaveDraft,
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
  form,
  isPending,
  tCatalog,
}: {
  categories: CatalogCategory[]
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.basicInfoTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.basicInfoDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form.Field name="name">
          {field => {
            const isInvalid = field.state.meta.errors.length > 0
            return (
              <Field data-invalid={isInvalid ? true : undefined}>
                <FieldLabel htmlFor="product-name">{tCatalog('form.nameLabel')}</FieldLabel>
                <Input
                  required
                  aria-describedby={isInvalid ? 'product-name-error' : undefined}
                  aria-invalid={isInvalid ? true : undefined}
                  disabled={isPending}
                  id="product-name"
                  name={field.name}
                  placeholder={tCatalog('form.namePlaceholder')}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={e => field.handleChange(e.target.value)}
                />
                <FieldError errors={field.state.meta.errors} id="product-name-error" />
              </Field>
            )
          }}
        </form.Field>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <form.Field name="sku">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="product-sku">{tCatalog('form.skuLabel')}</FieldLabel>
                    <span className="text-secondary text-xs">{tCatalog('form.skuOptional')}</span>
                  </div>
                  <Input
                    aria-describedby={isInvalid ? 'product-sku-error' : 'product-sku-hint'}
                    aria-invalid={isInvalid ? true : undefined}
                    disabled={isPending}
                    id="product-sku"
                    name={field.name}
                    placeholder={tCatalog('form.skuPlaceholder')}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={e => field.handleChange(e.target.value)}
                  />
                  {isInvalid ? (
                    <FieldError errors={field.state.meta.errors} id="product-sku-error" />
                  ) : (
                    <FieldDescription id="product-sku-hint">
                      {tCatalog('form.skuHint')}
                    </FieldDescription>
                  )}
                </Field>
              )
            }}
          </form.Field>

          <form.Field name="categoryId">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              const categoryId = field.state.value
              const selectedCategoryLabel =
                categoryId === null
                  ? tCatalog('product.uncategorized')
                  : (categories.find(category => category.id === categoryId)?.name ??
                    tCatalog('product.uncategorized'))

              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <FieldLabel htmlFor="product-category">
                    {tCatalog('form.categoryLabel')}
                  </FieldLabel>
                  <Select
                    disabled={isPending}
                    value={categoryId ?? UNCATEGORIZED_VALUE}
                    onValueChange={nextValue => {
                      if (!nextValue) return
                      field.handleChange(nextValue === UNCATEGORIZED_VALUE ? null : nextValue)
                    }}
                  >
                    <SelectTrigger
                      aria-describedby={isInvalid ? 'product-category-error' : undefined}
                      aria-invalid={isInvalid ? true : undefined}
                      className="w-full"
                      id="product-category"
                      onBlur={field.handleBlur}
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
                  <FieldError errors={field.state.meta.errors} id="product-category-error" />
                </Field>
              )
            }}
          </form.Field>
        </div>

        <form.Field name="description">
          {field => {
            const isInvalid = field.state.meta.errors.length > 0
            return (
              <Field data-invalid={isInvalid ? true : undefined}>
                <FieldLabel htmlFor="product-description">
                  {tCatalog('form.descriptionLabel')}
                </FieldLabel>
                <Textarea
                  aria-describedby={isInvalid ? 'product-description-error' : undefined}
                  aria-invalid={isInvalid ? true : undefined}
                  disabled={isPending}
                  id="product-description"
                  name={field.name}
                  placeholder={tCatalog('form.descriptionPlaceholder')}
                  rows={4}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={e => field.handleChange(e.target.value)}
                />
                <FieldError errors={field.state.meta.errors} id="product-description-error" />
              </Field>
            )
          }}
        </form.Field>
      </CardContent>
    </Card>
  )
}

function ProductMediaCard({
  form,
  isPending,
  tCatalog,
}: {
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.mediaTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.mediaDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <FeatureAccessHint
          feature="marketplaceCatalog"
          subject={tCatalog('gating.subjectGallery')}
        />
        <form.Subscribe
          selector={state => ({
            name: state.values.name,
            imageGallery: state.values.imageGallery,
            imageStorageKey: state.values.imageStorageKey,
            imageUrl: state.values.imageUrl,
          })}
        >
          {mediaState => (
            <form.Field name="imageUrl">
              {imageUrlField => (
                <form.Field name="imageGallery">
                  {imageGalleryField => (
                    <MediaGalleryField
                      disabled={isPending}
                      productName={mediaState.name}
                      onChange={nextMedia => {
                        imageUrlField.handleChange(nextMedia.imageUrl)
                        form.setFieldValue('imageStorageKey', nextMedia.imageStorageKey)
                        imageGalleryField.handleChange(nextMedia.imageGallery)
                      }}
                      fieldErrors={{
                        imageUrl: extractFieldErrorMessages(imageUrlField.state.meta.errors),
                        imageGallery: extractFieldErrorMessages(
                          imageGalleryField.state.meta.errors,
                        ),
                      }}
                      value={{
                        imageGallery: mediaState.imageGallery,
                        imageStorageKey: mediaState.imageStorageKey,
                        imageUrl: mediaState.imageUrl,
                      }}
                    />
                  )}
                </form.Field>
              )}
            </form.Field>
          )}
        </form.Subscribe>
      </CardContent>
    </Card>
  )
}

function ProductVariantsCard({
  form,
  isPending,
  tCatalog,
}: {
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.variantsTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.variantsDescription')}</CardDescription>
      </CardHeader>
      <CardContent>
        <VariantsBuilder disabled={isPending} form={form} />
      </CardContent>
    </Card>
  )
}

function StatusAndPricingCards({
  form,
  isPending,
  tCatalog,
}: {
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
}) {
  const promoLocked = useIsFeatureLocked('promo')
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{tCatalog('form.statusTitle')}</CardTitle>
          <CardDescription>{tCatalog('form.statusDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form.Field name="status">
            {field => (
              <RadioGroup
                aria-label={tCatalog('form.statusGroupLabel')}
                className="flex flex-col gap-2.5"
                disabled={isPending}
                name={field.name}
                value={field.state.value}
                onValueChange={nextValue => {
                  const matchedStatus = PRODUCT_STATUSES.find(status => status === nextValue)
                  if (matchedStatus) {
                    field.handleChange(matchedStatus)
                  }
                }}
              >
                {PRODUCT_STATUSES.map(option => (
                  <ChoiceCard
                    key={option}
                    className="p-3.5"
                    description={tCatalog(`form.statuses.${option}.description`)}
                    title={tCatalog(`form.statuses.${option}.label`)}
                    value={option}
                    variant="radio"
                  />
                ))}
              </RadioGroup>
            )}
          </form.Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{tCatalog('form.pricingTitle')}</CardTitle>
          <CardDescription>{tCatalog('form.pricingDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <form.Field name="basePrice">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <FieldLabel htmlFor="product-base-price">
                    {tCatalog('form.basePriceLabel')}
                  </FieldLabel>
                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <InputGroupText>{tCatalog('form.currencyPrefix')}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      required
                      aria-describedby={isInvalid ? 'product-base-price-error' : undefined}
                      aria-invalid={isInvalid ? true : undefined}
                      className="tabular-nums"
                      disabled={isPending}
                      id="product-base-price"
                      inputMode="numeric"
                      min={1}
                      name={field.name}
                      placeholder={tCatalog('form.basePricePlaceholder')}
                      step={1}
                      type="number"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={e => field.handleChange(e.target.value)}
                    />
                  </InputGroup>
                  <FieldError errors={field.state.meta.errors} id="product-base-price-error" />
                </Field>
              )
            }}
          </form.Field>

          <form.Field name="originalPrice">
            {field => {
              const isInvalid = field.state.meta.errors.length > 0
              return (
                <Field data-invalid={isInvalid ? true : undefined}>
                  <div className="flex items-center justify-between gap-2">
                    <FieldLabel htmlFor="product-original-price">
                      {tCatalog('form.originalPriceLabel')}
                    </FieldLabel>
                    <form.Subscribe
                      selector={state =>
                        computeDiscountPercent(state.values.basePrice, state.values.originalPrice)
                      }
                    >
                      {discountPercent =>
                        discountPercent > 0 ? (
                          <Badge className="tabular-nums" size="sm" tone="success">
                            {tCatalog('form.discountBadge', { percent: String(discountPercent) })}
                          </Badge>
                        ) : null
                      }
                    </form.Subscribe>
                  </div>
                  <InputGroup>
                    <InputGroupAddon align="inline-start">
                      <InputGroupText>{tCatalog('form.currencyPrefix')}</InputGroupText>
                    </InputGroupAddon>
                    <InputGroupInput
                      aria-invalid={isInvalid ? true : undefined}
                      className="tabular-nums"
                      disabled={isPending || promoLocked}
                      id="product-original-price"
                      inputMode="numeric"
                      min={1}
                      name={field.name}
                      placeholder={tCatalog('form.originalPricePlaceholder')}
                      step={1}
                      type="number"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={e => field.handleChange(e.target.value)}
                      aria-describedby={
                        isInvalid ? 'product-original-price-error' : 'product-original-price-hint'
                      }
                    />
                  </InputGroup>
                  {isInvalid ? (
                    <FieldError
                      errors={field.state.meta.errors}
                      id="product-original-price-error"
                    />
                  ) : (
                    <FieldDescription id="product-original-price-hint">
                      {tCatalog('form.originalPriceHint')}
                    </FieldDescription>
                  )}
                  <FeatureAccessHint
                    feature="promo"
                    subject={tCatalog('form.originalPriceLabel')}
                  />
                </Field>
              )
            }}
          </form.Field>
        </CardContent>
      </Card>
    </>
  )
}

function InventoryCard({
  form,
  isPending,
  tCatalog,
}: {
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.inventoryTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.inventoryDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form.Field name="trackInventory">
          {trackField => (
            <>
              <div className="flex items-center justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                  <Label htmlFor="product-track-inventory">
                    {tCatalog('form.trackInventoryLabel')}
                  </Label>
                  <p className="text-secondary text-xs">
                    {tCatalog('form.trackInventoryDescription')}
                  </p>
                </div>
                <Switch
                  checked={trackField.state.value}
                  disabled={isPending}
                  id="product-track-inventory"
                  onCheckedChange={checked => {
                    trackField.handleChange(checked)
                    if (!checked) {
                      form.setFieldValue('stock', '')
                      form.setFieldValue('lowStockThreshold', '')
                      return
                    }
                    if (!form.getFieldValue('stock').trim()) {
                      form.setFieldValue('stock', '0')
                    }
                    if (!form.getFieldValue('lowStockThreshold').trim()) {
                      form.setFieldValue('lowStockThreshold', String(DEFAULT_LOW_STOCK_THRESHOLD))
                    }
                  }}
                />
              </div>

              {trackField.state.value && (
                <div className="border-separator grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2">
                  <form.Field name="stock">
                    {stockField => {
                      const isInvalid = stockField.state.meta.errors.length > 0
                      return (
                        <Field data-invalid={isInvalid ? true : undefined}>
                          <FieldLabel htmlFor="product-stock">
                            {tCatalog('form.stockLabel')}
                          </FieldLabel>
                          <Input
                            aria-describedby={isInvalid ? 'product-stock-error' : undefined}
                            aria-invalid={isInvalid ? true : undefined}
                            className="tabular-nums"
                            disabled={isPending}
                            id="product-stock"
                            inputMode="numeric"
                            min={0}
                            name={stockField.name}
                            placeholder={tCatalog('form.stockPlaceholder')}
                            step={1}
                            type="number"
                            value={stockField.state.value}
                            onBlur={stockField.handleBlur}
                            onChange={e => stockField.handleChange(e.target.value)}
                          />
                          <FieldError
                            errors={stockField.state.meta.errors}
                            id="product-stock-error"
                          />
                        </Field>
                      )
                    }}
                  </form.Field>

                  <form.Field name="lowStockThreshold">
                    {thresholdField => {
                      const isInvalid = thresholdField.state.meta.errors.length > 0
                      return (
                        <Field data-invalid={isInvalid ? true : undefined}>
                          <FieldLabel htmlFor="product-low-stock-threshold">
                            {tCatalog('form.lowStockThresholdLabel')}
                          </FieldLabel>
                          <Input
                            aria-invalid={isInvalid ? true : undefined}
                            className="tabular-nums"
                            disabled={isPending}
                            id="product-low-stock-threshold"
                            inputMode="numeric"
                            min={0}
                            name={thresholdField.name}
                            placeholder={tCatalog('form.lowStockThresholdPlaceholder')}
                            step={1}
                            type="number"
                            value={thresholdField.state.value}
                            onBlur={thresholdField.handleBlur}
                            onChange={e => thresholdField.handleChange(e.target.value)}
                            aria-describedby={
                              isInvalid
                                ? 'product-low-stock-threshold-error'
                                : 'product-low-stock-threshold-hint'
                            }
                          />
                          {isInvalid ? (
                            <FieldError
                              errors={thresholdField.state.meta.errors}
                              id="product-low-stock-threshold-error"
                            />
                          ) : (
                            <FieldDescription id="product-low-stock-threshold-hint">
                              {tCatalog('form.lowStockThresholdHint')}
                            </FieldDescription>
                          )}
                        </Field>
                      )
                    }}
                  </form.Field>
                </div>
              )}
            </>
          )}
        </form.Field>
      </CardContent>
    </Card>
  )
}

function DurationField({
  form,
  isPending,
  tCatalog,
}: {
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
}) {
  return (
    <form.Field name="duration">
      {field => {
        const isInvalid = field.state.meta.errors.length > 0
        return (
          <Field data-invalid={isInvalid ? true : undefined}>
            <FieldLabel htmlFor="product-duration">{tCatalog('form.durationLabel')}</FieldLabel>
            <Input
              aria-describedby={isInvalid ? 'product-duration-error' : 'product-duration-hint'}
              aria-invalid={isInvalid ? true : undefined}
              className="tabular-nums"
              disabled={isPending}
              id="product-duration"
              inputMode="numeric"
              min={1}
              name={field.name}
              placeholder={tCatalog('form.durationPlaceholder')}
              step={1}
              type="number"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={e => field.handleChange(e.target.value)}
            />
            {isInvalid ? (
              <FieldError errors={field.state.meta.errors} id="product-duration-error" />
            ) : (
              <FieldDescription id="product-duration-hint">
                {tCatalog('form.durationHint')}
              </FieldDescription>
            )}
          </Field>
        )
      }}
    </form.Field>
  )
}

function AdditionalDetailsCard({
  additionalAccordionValue,
  form,
  isPending,
  onAccordionChange,
  tCatalog,
  tenantTransactionIntent,
}: {
  additionalAccordionValue: string[]
  form: ProductFormApi
  isPending: boolean
  tCatalog: CatalogTranslator
  tenantTransactionIntent: TransactionIntent
  onAccordionChange: (value: string[]) => void
}) {
  const specsLocked = useIsFeatureLocked('marketplaceCatalog')
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tCatalog('form.additionalDetailsTitle')}</CardTitle>
        <CardDescription>{tCatalog('form.additionalDetailsDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {tenantTransactionIntent === 'appointment_booking' ? (
          <DurationField form={form} isPending={isPending} tCatalog={tCatalog} />
        ) : (
          <Accordion value={additionalAccordionValue} onValueChange={onAccordionChange}>
            <AccordionItem className="border-b-0" value="service-duration">
              <AccordionTrigger className="py-1 text-sm">
                {tCatalog('form.additionalDetailsTrigger')}
              </AccordionTrigger>
              <AccordionContent>
                <div className="pt-2">
                  <DurationField form={form} isPending={isPending} tCatalog={tCatalog} />
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}

        <form.Field mode="array" name="specifications">
          {specsField => {
            const specRows = specsField.state.value
            const hasSpecsError = specsField.state.meta.errors.length > 0
            const specsDescribedBy = hasSpecsError ? 'product-specifications-error' : undefined

            return (
              <div className="border-separator flex flex-col gap-3 border-t pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-primary text-sm font-medium">
                      {tCatalog('form.specificationsLabel')}
                    </span>
                    <p className="text-secondary text-xs">{tCatalog('form.specificationsHint')}</p>
                    <FeatureAccessHint
                      feature="marketplaceCatalog"
                      subject={tCatalog('form.specificationsLabel')}
                    />
                  </div>
                  <Button
                    disabled={isPending || specsLocked}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => specsField.pushValue(createEmptySpecificationDraft())}
                  >
                    <Plus className="size-3.5" data-icon="inline-start" />
                    <span>{tCatalog('form.addSpecification')}</span>
                  </Button>
                </div>

                {specRows.length > 0 && (
                  <div className="flex flex-col gap-2.5">
                    {specRows.map((row, index) => (
                      <div key={row._key} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
                        <form.Field name={`specifications[${index}].label`}>
                          {labelField => (
                            <Field>
                              <FieldLabel htmlFor={`spec-label-${row._key}`}>
                                {tCatalog('form.specificationLabelField')}
                              </FieldLabel>
                              <Input
                                aria-describedby={specsDescribedBy}
                                disabled={isPending || specsLocked}
                                id={`spec-label-${row._key}`}
                                name={labelField.name}
                                placeholder={tCatalog('form.specificationLabelPlaceholder')}
                                value={labelField.state.value}
                                onBlur={labelField.handleBlur}
                                onChange={e => labelField.handleChange(e.target.value)}
                              />
                            </Field>
                          )}
                        </form.Field>

                        <form.Field name={`specifications[${index}].value`}>
                          {valueField => (
                            <Field>
                              <FieldLabel htmlFor={`spec-value-${row._key}`}>
                                {tCatalog('form.specificationValueField')}
                              </FieldLabel>
                              <Input
                                aria-describedby={specsDescribedBy}
                                disabled={isPending || specsLocked}
                                id={`spec-value-${row._key}`}
                                name={valueField.name}
                                placeholder={tCatalog('form.specificationValuePlaceholder')}
                                value={valueField.state.value}
                                onBlur={valueField.handleBlur}
                                onChange={e => valueField.handleChange(e.target.value)}
                              />
                            </Field>
                          )}
                        </form.Field>

                        <Button
                          className="text-secondary hover:text-primary"
                          disabled={isPending}
                          size="icon"
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            void specsField.removeValue(index)
                          }}
                          aria-label={tCatalog('form.removeSpecification', {
                            index: String(index + 1),
                          })}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <FieldError
                  errors={specsField.state.meta.errors}
                  id="product-specifications-error"
                />
              </div>
            )
          }}
        </form.Field>
      </CardContent>
    </Card>
  )
}

export function ProductForm({ featureAccess, ...props }: ProductFormProps) {
  return (
    <ProductFeatureAccessProvider value={featureAccess ?? DEFAULT_PRODUCT_FEATURE_ACCESS}>
      <ProductFormContent {...props} />
    </ProductFeatureAccessProvider>
  )
}

function ProductFormContent({
  categories,
  initialProduct,
  mode,
  tenantTransactionIntent,
}: Omit<ProductFormProps, 'featureAccess'>) {
  const tCatalog = useTranslations('catalog')
  const tCommon = useTranslations('common')
  const router = useRouter()

  const [persistedProduct, setPersistedProduct] = useState<CatalogProduct | undefined>(
    initialProduct,
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [isDiscardOpen, setIsDiscardOpen] = useState(false)
  const [isArchiveOpen, setIsArchiveOpen] = useState(false)
  const [additionalAccordionValue, setAdditionalAccordionValue] = useState<string[]>(() =>
    initialProduct?.duration != null ? ['service-duration'] : [],
  )

  const errorSummaryRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    return () => {
      setServerError(null)
      setSuccessMessage(null)
    }
  }, [])

  const focusFirstError = (fieldNames: string[]) => {
    for (const fieldName of fieldNames) {
      const elementId = FIELD_ELEMENT_IDS[fieldName]
      if (elementId) {
        const element = document.getElementById(elementId)
        if (element) {
          element.focus()
          return
        }
      }
    }
    const firstInvalidElement = document.querySelector<HTMLElement>(
      '#product-editor-form [aria-invalid="true"]',
    )
    if (firstInvalidElement) {
      firstInvalidElement.focus()
      return
    }
    errorSummaryRef.current?.focus()
  }

  const form = useProductForm({
    initialProduct,
    mode,
    persistedProductId: persistedProduct?.id,
    onClearMessages: () => {
      setServerError(null)
      setSuccessMessage(null)
    },
    onCreateSuccess: () => {
      setServerError(null)
      setSuccessMessage(null)
      router.push('/dashboard/products')
      router.refresh()
    },
    onServerError: (result, serverErrors) => {
      const errorFieldKeys = Object.keys(serverErrors.fields)
      if (
        errorFieldKeys.includes('duration') &&
        tenantTransactionIntent !== 'appointment_booking'
      ) {
        setAdditionalAccordionValue(['service-duration'])
      }
      setServerError(
        getActionErrorMessage(
          result,
          tCatalog(mode === 'create' ? 'errors.createProductFailed' : 'errors.updateProductFailed'),
        ),
      )
      requestAnimationFrame(() => focusFirstError(errorFieldKeys))
    },
    onSubmitInvalid: fieldsWithErrors => {
      if (
        fieldsWithErrors.includes('duration') &&
        tenantTransactionIntent !== 'appointment_booking'
      ) {
        setAdditionalAccordionValue(['service-duration'])
      }
      requestAnimationFrame(() => focusFirstError(fieldsWithErrors))
    },
    onUpdateSuccess: savedProduct => {
      setPersistedProduct(savedProduct)
      setSuccessMessage(tCatalog('form.saveSuccess'))
      router.refresh()
    },
  })

  const isPending = useSelector(form.store, state => state.isSubmitting)
  const isDraftFlow = mode === 'create' || persistedProduct?.status === 'draft'

  const submitWithStatus = (targetStatus?: ProductStatus) => {
    if (isPending) {
      return
    }
    setServerError(null)
    setSuccessMessage(null)
    setFormServerErrors(form, { fields: {}, form: undefined })
    if (targetStatus) {
      void form.handleSubmit({ targetStatus })
    } else {
      void form.handleSubmit()
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <ProductFormHeader
        isDraftFlow={isDraftFlow}
        isPending={isPending}
        mode={mode}
        tCatalog={tCatalog}
        onDiscard={() => {
          if (!form.state.isDirty) {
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
          event.stopPropagation()
          submitWithStatus()
        }}
      >
        <form.Subscribe selector={state => ({ fieldMeta: state.fieldMeta })}>
          {({ fieldMeta }) => {
            const activeFieldErrors = Object.entries(fieldMeta)
              .map(
                ([field, meta]) => [field, extractFieldErrorMessages(meta?.errors ?? [])] as const,
              )
              .filter(([, messages]) => messages.length > 0)
            const fieldErrorCount = activeFieldErrors.length
            const hasAlertSummary = fieldErrorCount > 0 || Boolean(serverError)

            return (
              <>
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
                        ? tCatalog('form.validationSummaryTitle', {
                            count: String(fieldErrorCount),
                          })
                        : serverError}
                    </AlertTitle>
                    {fieldErrorCount > 0 && (
                      <AlertDescription>
                        <ul className="ml-4 flex list-disc flex-col gap-1">
                          {activeFieldErrors.map(([field, messages]) => (
                            <li key={field}>{messages[0]}</li>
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
              </>
            )
          }}
        </form.Subscribe>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <BasicInformationCard
              categories={categories}
              form={form}
              isPending={isPending}
              tCatalog={tCatalog}
            />

            <ProductMediaCard form={form} isPending={isPending} tCatalog={tCatalog} />

            <ProductVariantsCard form={form} isPending={isPending} tCatalog={tCatalog} />
          </div>

          <div className="flex flex-col gap-6 lg:col-span-5">
            <StatusAndPricingCards form={form} isPending={isPending} tCatalog={tCatalog} />

            <InventoryCard form={form} isPending={isPending} tCatalog={tCatalog} />

            <AdditionalDetailsCard
              additionalAccordionValue={additionalAccordionValue}
              form={form}
              isPending={isPending}
              tCatalog={tCatalog}
              tenantTransactionIntent={tenantTransactionIntent}
              onAccordionChange={setAdditionalAccordionValue}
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
                    onClick={() => setIsArchiveOpen(true)}
                  >
                    <Trash2 className="size-4" data-icon="inline-start" />
                    <span>{tCatalog('form.archiveProductButton')}</span>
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
        <ArchiveProductsDialog
          open={isArchiveOpen}
          products={[{ id: persistedProduct.id, name: persistedProduct.name }]}
          onArchived={() => {
            router.push('/dashboard/products')
            router.refresh()
          }}
          onOpenChange={setIsArchiveOpen}
        />
      )}
    </div>
  )
}
