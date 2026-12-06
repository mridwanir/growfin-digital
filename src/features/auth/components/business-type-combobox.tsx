'use client'

import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { BusinessPresetKey } from '@/lib/config/business-types'

import { useTranslations } from 'next-intl'
import { Fragment, useMemo } from 'react'

import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxSeparator,
  ComboboxTrigger,
} from '@/components/ui/combobox'
import {
  BUSINESS_TYPE_GROUPS,
  findBusinessPreset,
  OTHER_BUSINESS_CATEGORY,
} from '@/lib/config/business-types'
import { cn } from '@/lib/utils'

interface ComboboxOptionItem {
  businessType: BusinessType | null
  category: string
  defaultIntent: TransactionIntent
  label: string
}

interface ComboboxOptionGroup {
  id: BusinessType | 'other'
  items: ComboboxOptionItem[]
  label: string | null
}

export interface BusinessTypeComboboxProps {
  ariaDescribedBy?: string
  ariaInvalid?: boolean
  disabled?: boolean
  id: string
  labelId?: string
  value: string
  onSelect: (selection: {
    businessType: BusinessType | null
    category: string
    defaultIntent: TransactionIntent
  }) => void
}

function getPresetTranslationKey(
  key: BusinessPresetKey,
): `onboarding.step2.businessPresets.${BusinessPresetKey}` {
  return `onboarding.step2.businessPresets.${key}`
}

function getGroupTranslationKey(
  group: BusinessType,
): `onboarding.step2.businessTypeGroups.${BusinessType}` {
  return `onboarding.step2.businessTypeGroups.${group}`
}

function filterBusinessOption(item: ComboboxOptionItem, query: string): boolean {
  const normalizedQuery = query.trim().toLowerCase()
  if (!normalizedQuery) {
    return true
  }
  return (
    item.label.toLowerCase().includes(normalizedQuery) ||
    item.category.toLowerCase().includes(normalizedQuery)
  )
}

export function BusinessTypeCombobox({
  ariaDescribedBy,
  ariaInvalid = false,
  disabled = false,
  id,
  labelId,
  value,
  onSelect,
}: BusinessTypeComboboxProps) {
  const t = useTranslations('auth')

  const groupedItems = useMemo<ComboboxOptionGroup[]>(() => {
    const groups: ComboboxOptionGroup[] = BUSINESS_TYPE_GROUPS.map(group => ({
      id: group.id,
      label: t(getGroupTranslationKey(group.id)),
      items: group.presets.map(preset => ({
        businessType: group.id,
        category: preset.value,
        defaultIntent: preset.defaultIntent,
        label: t(getPresetTranslationKey(preset.key)),
      })),
    }))

    groups.push({
      id: 'other',
      label: null,
      items: [
        {
          businessType: null,
          category: OTHER_BUSINESS_CATEGORY,
          defaultIntent: 'direct_order',
          label: t('onboarding.step2.businessPresets.other'),
        },
      ],
    })

    return groups
  }, [t])

  const selectedOption = useMemo<ComboboxOptionItem | null>(() => {
    if (!value) {
      return null
    }
    for (const group of groupedItems) {
      const match = group.items.find(item => item.category === value)
      if (match) {
        return match
      }
    }
    return null
  }, [groupedItems, value])

  const selectedLabel = useMemo(() => {
    if (!value) {
      return ''
    }
    if (selectedOption) {
      return selectedOption.label
    }
    const matched = findBusinessPreset(value)
    if (matched) {
      return t(getPresetTranslationKey(matched.preset.key))
    }
    return value
  }, [selectedOption, t, value])

  return (
    <Combobox
      disabled={disabled}
      filter={filterBusinessOption}
      isItemEqualToValue={(item, selected) => item.category === selected.category}
      items={groupedItems}
      itemToStringLabel={item => item.label}
      itemToStringValue={item => item.category}
      value={selectedOption}
      onValueChange={nextItem => {
        if (!nextItem) {
          return
        }
        onSelect({
          businessType: nextItem.businessType,
          category: nextItem.category,
          defaultIntent: nextItem.defaultIntent,
        })
      }}
    >
      <ComboboxTrigger
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid ? true : undefined}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        disabled={disabled}
        id={id}
        className={cn(
          'border-control bg-card hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid disabled:bg-sunken flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45',
          selectedLabel ? 'text-primary' : 'text-secondary',
        )}
      >
        <span className="truncate">
          {selectedLabel || t('onboarding.step2.categoryPlaceholder')}
        </span>
      </ComboboxTrigger>

      <ComboboxContent className="w-(--anchor-width) min-w-(--anchor-width)">
        <ComboboxInput
          aria-label={t('onboarding.step2.categorySearchLabel')}
          placeholder={t('onboarding.step2.categorySearchPlaceholder')}
          showTrigger={false}
        />
        <ComboboxEmpty>{t('onboarding.step2.categoryEmpty')}</ComboboxEmpty>
        <ComboboxList>
          {(group: ComboboxOptionGroup) =>
            group.label ? (
              <ComboboxGroup key={group.id} items={group.items}>
                <ComboboxLabel>{group.label}</ComboboxLabel>
                <ComboboxCollection>
                  {(item: ComboboxOptionItem) => (
                    <ComboboxItem key={item.category} value={item}>
                      {item.label}
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            ) : (
              <Fragment key={group.id}>
                <ComboboxSeparator className="first:hidden" />
                {group.items.map(item => (
                  <ComboboxItem key={item.category} value={item}>
                    {item.label}
                  </ComboboxItem>
                ))}
              </Fragment>
            )
          }
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
