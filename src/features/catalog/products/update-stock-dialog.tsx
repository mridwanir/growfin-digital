'use client'

import type { CatalogProduct, StockAdjustmentMode } from '../types'

import { AlertCircleIcon } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useId, useRef, useState, useTransition } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { SelectableCard } from '@/components/ui/card'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { updateStockAction } from '../actions'

export interface UpdateStockDialogProps {
  onOpenChange: (open: boolean) => void
  onUpdated?: () => void
  open: boolean
  products: CatalogProduct[]
}

const MAX_BULK_PREVIEW_ITEMS = 5
const NON_NEGATIVE_INTEGER_REGEX = /^\d+$/

function parseNonNegativeInteger(value: string): number | null {
  const trimmed = value.trim()
  if (!NON_NEGATIVE_INTEGER_REGEX.test(trimmed)) {
    return null
  }
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null
}

function computeNextStock(
  currentStock: number | null,
  mode: StockAdjustmentMode,
  quantity: number,
): number {
  const base = currentStock ?? 0
  if (mode === 'set') {
    return quantity
  }
  if (mode === 'add') {
    return base + quantity
  }
  return Math.max(0, base - quantity)
}

interface UpdateStockDialogFormProps {
  onOpenChange: (open: boolean) => void
  onUpdated?: () => void
  products: CatalogProduct[]
}

function UpdateStockDialogForm({ onOpenChange, onUpdated, products }: UpdateStockDialogFormProps) {
  const t = useTranslations('catalog')
  const formatter = useFormatter()
  const router = useRouter()
  const quantityInputId = useId()
  const quantityErrorId = useId()
  const quantityInputRef = useRef<HTMLInputElement>(null)
  const [isPending, startTransition] = useTransition()

  const singleProduct = products.length === 1 ? products[0] : undefined
  const initialQuantity =
    singleProduct && singleProduct.stock !== null ? String(singleProduct.stock) : '0'

  const [mode, setMode] = useState<StockAdjustmentMode>('set')
  const [quantityText, setQuantityText] = useState<string>(initialQuantity)
  const [quantityError, setQuantityError] = useState<string | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const parsedQuantity = parseNonNegativeInteger(quantityText)

  const formatPreviewLine = (product: CatalogProduct) => {
    const effectiveQty = parsedQuantity ?? 0
    const nextStock = computeNextStock(product.stock, mode, effectiveQty)
    const formattedAfter = formatter.number(nextStock)

    if (product.stock === null) {
      return t('updateStockDialog.previewUnlimited', { after: formattedAfter })
    }

    return t('updateStockDialog.previewSingle', {
      after: formattedAfter,
      before: formatter.number(product.stock),
    })
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setServerError(null)

    const validQuantity = parseNonNegativeInteger(quantityText)
    if (validQuantity === null) {
      setQuantityError(t('updateStockDialog.quantityInvalid'))
      quantityInputRef.current?.focus()
      return
    }

    setQuantityError(null)
    const productIds = products.map(product => product.id)

    startTransition(async () => {
      const result = await updateStockAction({
        mode,
        productIds,
        quantity: validQuantity,
      })

      if (result.data === undefined) {
        setServerError(
          result.serverError ??
            result.validationErrors?.formErrors?.[0] ??
            Object.values(result.validationErrors?.fieldErrors ?? {}).flat()[0] ??
            t('errors.updateStockFailed'),
        )
        return
      }

      onOpenChange(false)
      router.refresh()
      onUpdated?.()
    })
  }

  const modeOptions: ReadonlyArray<{ label: string; value: StockAdjustmentMode }> = [
    { label: t('updateStockDialog.modeSet'), value: 'set' },
    { label: t('updateStockDialog.modeAdd'), value: 'add' },
    { label: t('updateStockDialog.modeSubtract'), value: 'subtract' },
  ]

  const previewProducts = products.slice(0, MAX_BULK_PREVIEW_ITEMS)
  const remainingPreviewCount = Math.max(0, products.length - MAX_BULK_PREVIEW_ITEMS)

  return (
    <form noValidate onSubmit={handleSubmit}>
      <DialogBody className="flex flex-col gap-5">
        {serverError && (
          <Alert variant="destructive">
            <AlertCircleIcon aria-hidden="true" />
            <AlertDescription>{serverError}</AlertDescription>
          </Alert>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="text-primary text-sm font-medium">
            {t('updateStockDialog.modeLabel')}
          </legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {modeOptions.map(option => {
              const checked = mode === option.value
              return (
                <SelectableCard
                  key={option.value}
                  as="label"
                  className="items-center justify-center px-3 py-2.5 text-center"
                  selected={checked}
                >
                  <input
                    checked={checked}
                    className="sr-only"
                    name="stock-adjustment-mode"
                    type="radio"
                    value={option.value}
                    onChange={() => setMode(option.value)}
                  />
                  <span className="text-primary text-sm font-medium">{option.label}</span>
                </SelectableCard>
              )
            })}
          </div>
        </fieldset>

        <Field data-invalid={quantityError ? 'true' : undefined}>
          <FieldLabel htmlFor={quantityInputId}>{t('updateStockDialog.quantityLabel')}</FieldLabel>
          <Input
            ref={quantityInputRef}
            aria-describedby={quantityError ? quantityErrorId : undefined}
            aria-invalid={quantityError ? 'true' : undefined}
            id={quantityInputId}
            inputMode="numeric"
            min={0}
            step={1}
            type="number"
            value={quantityText}
            onChange={event => {
              setQuantityText(event.target.value)
              if (quantityError) {
                setQuantityError(null)
              }
            }}
          />
          {quantityError && <FieldError id={quantityErrorId}>{quantityError}</FieldError>}
        </Field>

        <div className="border-subtle bg-sunken flex flex-col gap-2 rounded-lg border px-3.5 py-3">
          <span className="text-secondary text-xs font-semibold tracking-wider uppercase">
            {t('updateStockDialog.previewLabel')}
          </span>
          {singleProduct ? (
            <p className="text-primary text-sm font-medium tabular-nums">
              {formatPreviewLine(singleProduct)}
            </p>
          ) : (
            <div className="flex flex-col gap-1.5">
              <ul className="flex flex-col gap-1.5">
                {previewProducts.map(product => (
                  <li key={product.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-body truncate">{product.name}</span>
                    <span className="text-primary shrink-0 font-medium tabular-nums">
                      {formatPreviewLine(product)}
                    </span>
                  </li>
                ))}
              </ul>
              {remainingPreviewCount > 0 && (
                <p className="text-secondary text-xs">
                  {t('updateStockDialog.previewMore', {
                    count: formatter.number(remainingPreviewCount),
                  })}
                </p>
              )}
            </div>
          )}
        </div>
      </DialogBody>

      <DialogFooter>
        <Button
          disabled={isPending}
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          {t('updateStockDialog.cancel')}
        </Button>
        <Button disabled={isPending} type="submit" variant="default">
          {isPending ? t('updateStockDialog.saving') : t('updateStockDialog.save')}
        </Button>
      </DialogFooter>
    </form>
  )
}

export function UpdateStockDialog({
  onOpenChange,
  onUpdated,
  open,
  products,
}: UpdateStockDialogProps) {
  const t = useTranslations('catalog')
  const tCommon = useTranslations('common')
  const formatter = useFormatter()

  const singleProduct = products.length === 1 ? products[0] : undefined
  const description = singleProduct
    ? t('updateStockDialog.singleDescription', { name: singleProduct.name })
    : t('updateStockDialog.bulkDescription', { count: formatter.number(products.length) })

  const formKey = products.map(product => product.id).join(',')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" closeLabel={tCommon('actions.close')}>
        <DialogHeader>
          <DialogTitle>{t('updateStockDialog.title')}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {open && products.length > 0 && (
          <UpdateStockDialogForm
            key={formKey}
            products={products}
            onOpenChange={onOpenChange}
            onUpdated={onUpdated}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
