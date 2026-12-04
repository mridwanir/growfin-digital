'use client'

import type { ProductFormApi } from './use-product-form'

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

import { createEmptyVariantDraft, createEmptyVariantOptionDraft } from './use-product-form'

export interface VariantsBuilderProps {
  disabled?: boolean
  form: ProductFormApi
}

function parseSignedIntegerDraft(draft: string): number {
  if (!/^-?\d+$/.test(draft)) {
    return 0
  }
  const parsed = Number.parseInt(draft, 10)
  return parsed === 0 ? 0 : parsed
}

interface VariantOptionRowProps {
  disabled: boolean
  form: ProductFormApi
  groupId: string
  onDeleteOption: () => void
  optionIndex: number
  optionKey: string
  trimmedVariantName: string
  variantIndex: number
}

function VariantOptionRow({
  disabled,
  form,
  groupId,
  onDeleteOption,
  optionIndex,
  optionKey,
  trimmedVariantName,
  variantIndex,
}: VariantOptionRowProps) {
  const tCatalog = useTranslations('catalog')
  const [priceDraft, setPriceDraft] = useState<string | null>(null)

  const optionInputId = `${groupId}-option-${optionKey}-label`
  const optionErrorId = `${groupId}-option-${optionKey}-label-error`
  const priceInputId = `${groupId}-option-${optionKey}-price`
  const priceErrorId = `${groupId}-option-${optionKey}-price-error`
  const deleteOptionAria = trimmedVariantName
    ? tCatalog('variantsBuilder.deleteOptionAria', {
        index: String(optionIndex + 1),
        variant: trimmedVariantName,
      })
    : tCatalog('variantsBuilder.deleteOptionUnnamedAria', {
        index: String(optionIndex + 1),
      })

  return (
    <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[1fr_11rem_auto]">
      <form.Field name={`variants[${variantIndex}].options[${optionIndex}].label`}>
        {labelField => {
          const isInvalid = labelField.state.meta.errors.length > 0
          return (
            <Field data-invalid={isInvalid ? true : undefined}>
              <FieldLabel htmlFor={optionInputId}>
                {tCatalog('variantsBuilder.optionLabel')}
              </FieldLabel>
              <Input
                aria-describedby={isInvalid ? optionErrorId : undefined}
                aria-invalid={isInvalid ? true : undefined}
                disabled={disabled}
                id={optionInputId}
                name={labelField.name}
                placeholder={tCatalog('variantsBuilder.optionPlaceholder')}
                value={labelField.state.value}
                onBlur={labelField.handleBlur}
                onChange={event => labelField.handleChange(event.target.value)}
              />
              <FieldError errors={labelField.state.meta.errors} id={optionErrorId} />
            </Field>
          )
        }}
      </form.Field>

      <form.Field name={`variants[${variantIndex}].options[${optionIndex}].priceModifier`}>
        {priceField => {
          const isPriceInvalid = priceField.state.meta.errors.length > 0
          const displayValue =
            priceDraft !== null ? priceDraft : String(priceField.state.value ?? 0)
          return (
            <Field data-invalid={isPriceInvalid ? true : undefined}>
              <FieldLabel htmlFor={priceInputId}>
                {tCatalog('variantsBuilder.priceModifierLabel')}
              </FieldLabel>
              <InputGroup>
                <InputGroupAddon align="inline-start">
                  <InputGroupText>{tCatalog('variantsBuilder.currencyPrefix')}</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  aria-describedby={isPriceInvalid ? priceErrorId : undefined}
                  aria-invalid={isPriceInvalid ? true : undefined}
                  className="tabular-nums"
                  disabled={disabled}
                  id={priceInputId}
                  inputMode="text"
                  name={priceField.name}
                  placeholder="0"
                  type="text"
                  value={displayValue}
                  onBlur={() => {
                    setPriceDraft(null)
                    priceField.handleBlur()
                  }}
                  onChange={event => {
                    const sanitized = event.target.value
                      .replace(/[^\d-]/g, '')
                      .replace(/(?!^)-/g, '')
                    setPriceDraft(sanitized)
                    priceField.handleChange(parseSignedIntegerDraft(sanitized))
                  }}
                />
              </InputGroup>
              <FieldError errors={priceField.state.meta.errors} id={priceErrorId} />
            </Field>
          )
        }}
      </form.Field>

      <div className="flex items-end sm:pt-7">
        <Button
          aria-label={deleteOptionAria}
          className="text-secondary hover:text-primary"
          disabled={disabled}
          size="icon"
          type="button"
          variant="ghost"
          onClick={onDeleteOption}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

interface VariantGroupCardProps {
  baseId: string
  disabled: boolean
  form: ProductFormApi
  onRemoveVariant: () => void
  variantIndex: number
  variantKey: string
}

function VariantGroupCard({
  baseId,
  disabled,
  form,
  onRemoveVariant,
  variantIndex,
  variantKey,
}: VariantGroupCardProps) {
  const tCatalog = useTranslations('catalog')
  const groupId = `${baseId}-variant-${variantKey}`
  const nameInputId = `${groupId}-name`
  const nameErrorId = `${groupId}-name-error`
  const requiredSwitchId = `${groupId}-required`
  const optionsErrorId = `${groupId}-options-error`

  return (
    <div className="border-subtle bg-card flex flex-col gap-4 rounded-md border p-4">
      <form.Field name={`variants[${variantIndex}].name`}>
        {nameField => {
          const isNameInvalid = nameField.state.meta.errors.length > 0
          const trimmedName = nameField.state.value.trim()
          const removeVariantAria = trimmedName
            ? tCatalog('variantsBuilder.removeVariantAria', { name: trimmedName })
            : tCatalog('variantsBuilder.removeVariantUnnamedAria', {
                index: String(variantIndex + 1),
              })

          return (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <Field className="flex-1" data-invalid={isNameInvalid ? true : undefined}>
                  <FieldLabel htmlFor={nameInputId}>
                    {tCatalog('variantsBuilder.variantNameLabel')}
                  </FieldLabel>
                  <Input
                    aria-describedby={isNameInvalid ? nameErrorId : undefined}
                    aria-invalid={isNameInvalid ? true : undefined}
                    disabled={disabled}
                    id={nameInputId}
                    name={nameField.name}
                    placeholder={tCatalog('variantsBuilder.variantNamePlaceholder')}
                    value={nameField.state.value}
                    onBlur={nameField.handleBlur}
                    onChange={event => nameField.handleChange(event.target.value)}
                  />
                  <FieldError errors={nameField.state.meta.errors} id={nameErrorId} />
                </Field>

                <div className="flex items-center justify-between gap-4 sm:pb-1">
                  <form.Field name={`variants[${variantIndex}].required`}>
                    {requiredField => (
                      <div className="flex items-center gap-2.5">
                        <Switch
                          checked={Boolean(requiredField.state.value)}
                          disabled={disabled}
                          id={requiredSwitchId}
                          size="sm"
                          onBlur={requiredField.handleBlur}
                          onCheckedChange={checked => requiredField.handleChange(checked)}
                        />
                        <Label className="text-sm" htmlFor={requiredSwitchId}>
                          {tCatalog('variantsBuilder.requiredLabel')}
                        </Label>
                      </div>
                    )}
                  </form.Field>

                  <Button
                    aria-label={removeVariantAria}
                    className="text-secondary hover:text-primary"
                    disabled={disabled}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                    onClick={onRemoveVariant}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <form.Field mode="array" name={`variants[${variantIndex}].options`}>
                {optionsField => {
                  const options = optionsField.state.value
                  return (
                    <div className="border-separator flex flex-col gap-3 border-t pt-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-primary text-xs font-medium">
                          {tCatalog('variantsBuilder.optionsHeading')}
                        </span>
                        <span className="text-secondary text-xs">
                          {tCatalog('variantsBuilder.priceModifierHint')}
                        </span>
                      </div>

                      {options.length > 0 && (
                        <div className="flex flex-col gap-2.5">
                          {options.map((option, optionIndex) => (
                            <VariantOptionRow
                              key={option._key}
                              disabled={disabled}
                              form={form}
                              groupId={groupId}
                              optionIndex={optionIndex}
                              optionKey={option._key}
                              trimmedVariantName={trimmedName}
                              variantIndex={variantIndex}
                              onDeleteOption={() => {
                                if (!disabled) {
                                  void optionsField.removeValue(optionIndex)
                                }
                              }}
                            />
                          ))}
                        </div>
                      )}

                      <FieldError errors={optionsField.state.meta.errors} id={optionsErrorId} />

                      <div>
                        <Button
                          disabled={disabled}
                          size="sm"
                          type="button"
                          variant="outline"
                          onClick={() => {
                            if (!disabled) {
                              optionsField.pushValue(createEmptyVariantOptionDraft(options.length))
                            }
                          }}
                        >
                          <Plus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
                          <span>{tCatalog('variantsBuilder.addOption')}</span>
                        </Button>
                      </div>
                    </div>
                  )
                }}
              </form.Field>
            </>
          )
        }}
      </form.Field>
    </div>
  )
}

export function VariantsBuilder({ disabled = false, form }: VariantsBuilderProps) {
  const tCatalog = useTranslations('catalog')
  const baseId = useId()

  return (
    <form.Field mode="array" name="variants">
      {variantsField => {
        const variants = variantsField.state.value

        if (variants.length === 0) {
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
                  onClick={() => {
                    if (!disabled) {
                      variantsField.pushValue(createEmptyVariantDraft())
                    }
                  }}
                >
                  <Plus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
                  <span>{tCatalog('variantsBuilder.addVariant')}</span>
                </Button>
              </div>

              <FieldError errors={variantsField.state.meta.errors} />
            </div>
          )
        }

        return (
          <div className="flex flex-col gap-4">
            {variants.map((variant, variantIndex) => (
              <VariantGroupCard
                key={variant._key}
                baseId={baseId}
                disabled={disabled}
                form={form}
                variantIndex={variantIndex}
                variantKey={variant._key}
                onRemoveVariant={() => {
                  if (!disabled) {
                    void variantsField.removeValue(variantIndex)
                  }
                }}
              />
            ))}

            <FieldError errors={variantsField.state.meta.errors} />

            <div>
              <Button
                disabled={disabled}
                size="sm"
                type="button"
                variant="outline"
                onClick={() => {
                  if (!disabled) {
                    variantsField.pushValue(createEmptyVariantDraft())
                  }
                }}
              >
                <Plus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
                <span>{tCatalog('variantsBuilder.addVariant')}</span>
              </Button>
            </div>
          </div>
        )
      }}
    </form.Field>
  )
}
