'use client'

import type { ProductVariantInput } from '../types'

import { Layers, Plus, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'

export interface VariantsBuilderProps {
  disabled?: boolean
  fieldErrors?: Record<string, string[] | undefined>
  onChange: (next: ProductVariantInput[]) => void
  value: ProductVariantInput[]
}

function parseSignedIntegerDraft(draft: string): number {
  if (!/^-?\d+$/.test(draft)) {
    return 0
  }
  const parsed = Number.parseInt(draft, 10)
  return parsed === 0 ? 0 : parsed
}

function normalizeVariantOptions(
  options: ProductVariantInput['options'],
): ProductVariantInput['options'] {
  return options.map((option, index) => ({
    label: option.label,
    priceModifier: option.priceModifier ?? 0,
    sortOrder: index,
  }))
}

export function VariantsBuilder({
  disabled = false,
  fieldErrors,
  onChange,
  value,
}: VariantsBuilderProps) {
  const tCatalog = useTranslations('catalog')
  const baseId = useId()
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({})
  const [rowKeys, setRowKeys] = useState<Array<{ id: string; optionIds: string[] }>>(() =>
    value.map(variant => ({
      id: crypto.randomUUID(),
      optionIds: variant.options.map(() => crypto.randomUUID()),
    })),
  )
  const hasVariantsError = Boolean(fieldErrors?.variants?.length)

  const handleAddVariant = () => {
    if (disabled) return
    setRowKeys(prev => [...prev, { id: crypto.randomUUID(), optionIds: [crypto.randomUUID()] }])
    onChange([
      ...value,
      {
        name: '',
        options: [{ label: '', priceModifier: 0, sortOrder: 0 }],
        required: false,
      },
    ])
  }

  const handleRemoveVariant = (variantIndex: number) => {
    if (disabled) return
    setPriceDrafts({})
    setRowKeys(prev => prev.filter((_, idx) => idx !== variantIndex))
    onChange(value.filter((_, idx) => idx !== variantIndex))
  }

  const handleUpdateVariantName = (variantIndex: number, name: string) => {
    onChange(value.map((variant, idx) => (idx === variantIndex ? { ...variant, name } : variant)))
  }

  const handleToggleRequired = (variantIndex: number, required: boolean) => {
    onChange(
      value.map((variant, idx) => (idx === variantIndex ? { ...variant, required } : variant)),
    )
  }

  const handleAddOption = (variantIndex: number) => {
    if (disabled) return
    setRowKeys(prev =>
      prev.map((row, idx) =>
        idx === variantIndex ? { ...row, optionIds: [...row.optionIds, crypto.randomUUID()] } : row,
      ),
    )
    onChange(
      value.map((variant, idx) => {
        if (idx !== variantIndex) return variant
        return {
          ...variant,
          options: normalizeVariantOptions([
            ...variant.options,
            { label: '', priceModifier: 0, sortOrder: variant.options.length },
          ]),
        }
      }),
    )
  }

  const handleDeleteOption = (variantIndex: number, optionIndex: number) => {
    if (disabled) return
    setPriceDrafts({})
    setRowKeys(prev =>
      prev.map((row, idx) =>
        idx === variantIndex
          ? { ...row, optionIds: row.optionIds.filter((_, oIdx) => oIdx !== optionIndex) }
          : row,
      ),
    )
    onChange(
      value.map((variant, idx) => {
        if (idx !== variantIndex) return variant
        return {
          ...variant,
          options: normalizeVariantOptions(
            variant.options.filter((_, oIdx) => oIdx !== optionIndex),
          ),
        }
      }),
    )
  }

  const handleUpdateOptionLabel = (variantIndex: number, optionIndex: number, label: string) => {
    onChange(
      value.map((variant, idx) => {
        if (idx !== variantIndex) return variant
        return {
          ...variant,
          options: normalizeVariantOptions(
            variant.options.map((opt, oIdx) => (oIdx === optionIndex ? { ...opt, label } : opt)),
          ),
        }
      }),
    )
  }

  const handleUpdateOptionPrice = (variantIndex: number, optionIndex: number, raw: string) => {
    const draftKey = `${variantIndex}:${optionIndex}`
    const sanitized = raw.replace(/[^\d-]/g, '').replace(/(?!^)-/g, '')
    setPriceDrafts(prev => ({ ...prev, [draftKey]: sanitized }))

    const nextModifier = parseSignedIntegerDraft(sanitized)
    onChange(
      value.map((variant, idx) => {
        if (idx !== variantIndex) return variant
        return {
          ...variant,
          options: normalizeVariantOptions(
            variant.options.map((opt, oIdx) =>
              oIdx === optionIndex ? { ...opt, priceModifier: nextModifier } : opt,
            ),
          ),
        }
      }),
    )
  }

  const handleBlurOptionPrice = (variantIndex: number, optionIndex: number) => {
    const draftKey = `${variantIndex}:${optionIndex}`
    setPriceDrafts(prev => {
      if (!(draftKey in prev)) return prev
      const next = { ...prev }
      delete next[draftKey]
      return next
    })
  }

  let matchedInlineError = false
  for (const [vIdx, variant] of value.entries()) {
    if (fieldErrors?.[`variants.${vIdx}.name`]?.[0] || (hasVariantsError && !variant.name.trim())) {
      matchedInlineError = true
    }
    if (
      fieldErrors?.[`variants.${vIdx}.options`]?.[0] ||
      (hasVariantsError && variant.options.length === 0)
    ) {
      matchedInlineError = true
    }
    for (const [oIdx, opt] of variant.options.entries()) {
      if (
        fieldErrors?.[`variants.${vIdx}.options.${oIdx}.label`]?.[0] ||
        (hasVariantsError && !opt.label.trim())
      ) {
        matchedInlineError = true
      }
    }
  }

  if (value.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <div className="border-subtle bg-sunken flex flex-col items-start justify-between gap-4 rounded-md border border-dashed p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="bg-card text-secondary border-subtle flex size-10 shrink-0 items-center justify-center rounded-sm border">
              <Layers aria-hidden="true" className="size-5" />
            </div>
            <div className="flex flex-col gap-0.5">
              <p className="text-primary text-sm font-medium">
                {tCatalog('variantsBuilder.emptyTitle')}
              </p>
              <p className="text-secondary text-xs text-pretty">
                {tCatalog('variantsBuilder.emptyDescription')}
              </p>
            </div>
          </div>

          <Button
            disabled={disabled}
            size="sm"
            type="button"
            variant="outline"
            onClick={handleAddVariant}
          >
            <Plus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
            <span>{tCatalog('variantsBuilder.addVariant')}</span>
          </Button>
        </div>

        {hasVariantsError && <FieldError>{fieldErrors?.variants?.[0]}</FieldError>}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {value.map((variant, variantIndex) => {
        const groupKey = rowKeys[variantIndex]?.id ?? `${baseId}-${variant.name}`
        const groupId = `${baseId}-variant-${groupKey}`
        const nameInputId = `${groupId}-name`
        const nameErrorId = `${groupId}-name-error`
        const requiredSwitchId = `${groupId}-required`
        const optionsErrorId = `${groupId}-options-error`

        const variantNameError =
          fieldErrors?.[`variants.${variantIndex}.name`]?.[0] ??
          (hasVariantsError && !variant.name.trim()
            ? tCatalog('validation.variantNameRequired')
            : undefined)

        const variantOptionsError =
          fieldErrors?.[`variants.${variantIndex}.options`]?.[0] ??
          (hasVariantsError && variant.options.length === 0
            ? tCatalog('validation.variantOptionsMin')
            : undefined)

        const trimmedName = variant.name.trim()
        const removeVariantAria = trimmedName
          ? tCatalog('variantsBuilder.removeVariantAria', { name: trimmedName })
          : tCatalog('variantsBuilder.removeVariantUnnamedAria', {
              index: String(variantIndex + 1),
            })

        return (
          <div
            key={groupKey}
            className="border-subtle bg-card flex flex-col gap-4 rounded-md border p-4"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <Field className="flex-1" data-invalid={Boolean(variantNameError)}>
                <FieldLabel htmlFor={nameInputId}>
                  {tCatalog('variantsBuilder.variantNameLabel')}
                </FieldLabel>
                <Input
                  aria-describedby={variantNameError ? nameErrorId : undefined}
                  aria-invalid={Boolean(variantNameError)}
                  disabled={disabled}
                  id={nameInputId}
                  placeholder={tCatalog('variantsBuilder.variantNamePlaceholder')}
                  value={variant.name}
                  onChange={event => handleUpdateVariantName(variantIndex, event.target.value)}
                />
                <FieldError id={nameErrorId}>{variantNameError}</FieldError>
              </Field>

              <div className="flex items-center justify-between gap-4 sm:pb-1">
                <div className="flex items-center gap-2.5">
                  <Switch
                    checked={Boolean(variant.required)}
                    disabled={disabled}
                    id={requiredSwitchId}
                    size="sm"
                    onCheckedChange={checked => handleToggleRequired(variantIndex, checked)}
                  />
                  <Label className="text-sm" htmlFor={requiredSwitchId}>
                    {tCatalog('variantsBuilder.requiredLabel')}
                  </Label>
                </div>

                <Button
                  aria-label={removeVariantAria}
                  className="text-secondary hover:text-primary"
                  disabled={disabled}
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                  onClick={() => handleRemoveVariant(variantIndex)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </div>
            </div>

            <div className="border-separator flex flex-col gap-3 border-t pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-primary text-xs font-medium">
                  {tCatalog('variantsBuilder.optionsHeading')}
                </span>
                <span className="text-secondary text-xs">
                  {tCatalog('variantsBuilder.priceModifierHint')}
                </span>
              </div>

              {variant.options.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {variant.options.map((option, optionIndex) => {
                    const optionInputId = `${groupId}-option-${optionIndex}-label`
                    const optionErrorId = `${groupId}-option-${optionIndex}-label-error`
                    const priceInputId = `${groupId}-option-${optionIndex}-price`
                    const draftKey = `${variantIndex}:${optionIndex}`
                    const priceValue =
                      draftKey in priceDrafts
                        ? priceDrafts[draftKey]
                        : String(option.priceModifier ?? 0)

                    const optionLabelError =
                      fieldErrors?.[`variants.${variantIndex}.options.${optionIndex}.label`]?.[0] ??
                      (hasVariantsError && !option.label.trim()
                        ? tCatalog('validation.optionLabelRequired')
                        : undefined)

                    const deleteOptionAria = trimmedName
                      ? tCatalog('variantsBuilder.deleteOptionAria', {
                          index: String(optionIndex + 1),
                          variant: trimmedName,
                        })
                      : tCatalog('variantsBuilder.deleteOptionUnnamedAria', {
                          index: String(optionIndex + 1),
                        })

                    const optionKey =
                      rowKeys[variantIndex]?.optionIds[optionIndex] ??
                      `${groupKey}-opt-${option.sortOrder ?? 0}`

                    return (
                      <div
                        key={optionKey}
                        className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[1fr_11rem_auto]"
                      >
                        <Field data-invalid={Boolean(optionLabelError)}>
                          <FieldLabel htmlFor={optionInputId}>
                            {tCatalog('variantsBuilder.optionLabel')}
                          </FieldLabel>
                          <Input
                            aria-describedby={optionLabelError ? optionErrorId : undefined}
                            aria-invalid={Boolean(optionLabelError)}
                            disabled={disabled}
                            id={optionInputId}
                            placeholder={tCatalog('variantsBuilder.optionPlaceholder')}
                            value={option.label}
                            onChange={event =>
                              handleUpdateOptionLabel(variantIndex, optionIndex, event.target.value)
                            }
                          />
                          <FieldError id={optionErrorId}>{optionLabelError}</FieldError>
                        </Field>

                        <Field>
                          <FieldLabel htmlFor={priceInputId}>
                            {tCatalog('variantsBuilder.priceModifierLabel')}
                          </FieldLabel>
                          <InputGroup>
                            <InputGroupAddon align="inline-start">
                              <InputGroupText>
                                {tCatalog('variantsBuilder.currencyPrefix')}
                              </InputGroupText>
                            </InputGroupAddon>
                            <InputGroupInput
                              className="tabular-nums"
                              disabled={disabled}
                              id={priceInputId}
                              inputMode="text"
                              placeholder="0"
                              type="text"
                              value={priceValue}
                              onBlur={() => handleBlurOptionPrice(variantIndex, optionIndex)}
                              onChange={event =>
                                handleUpdateOptionPrice(
                                  variantIndex,
                                  optionIndex,
                                  event.target.value,
                                )
                              }
                            />
                          </InputGroup>
                        </Field>

                        <div className="flex items-end sm:pt-7">
                          <Button
                            aria-label={deleteOptionAria}
                            className="text-secondary hover:text-primary"
                            disabled={disabled}
                            size="icon"
                            type="button"
                            variant="ghost"
                            onClick={() => handleDeleteOption(variantIndex, optionIndex)}
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              <FieldError id={optionsErrorId}>{variantOptionsError}</FieldError>

              <div>
                <Button
                  disabled={disabled}
                  size="sm"
                  type="button"
                  variant="outline"
                  onClick={() => handleAddOption(variantIndex)}
                >
                  <Plus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
                  <span>{tCatalog('variantsBuilder.addOption')}</span>
                </Button>
              </div>
            </div>
          </div>
        )
      })}

      {hasVariantsError && !matchedInlineError && (
        <FieldError>{fieldErrors?.variants?.[0]}</FieldError>
      )}

      <div>
        <Button
          disabled={disabled}
          size="sm"
          type="button"
          variant="outline"
          onClick={handleAddVariant}
        >
          <Plus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
          <span>{tCatalog('variantsBuilder.addVariant')}</span>
        </Button>
      </div>
    </div>
  )
}
