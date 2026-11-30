'use client'

import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { BusinessPresetKey } from '@/lib/config/business-types'

import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  BUSINESS_TYPE_GROUPS,
  findBusinessPreset,
  OTHER_BUSINESS_CATEGORY,
} from '@/lib/config/business-types'

type FilterTab = 'all' | BusinessType

const FILTER_TABS: readonly FilterTab[] = [
  'all',
  'fnb',
  'beauty_wellness',
  'services',
  'hospitality',
  'retail',
]

interface ComboboxOptionItem {
  businessType: BusinessType | null
  category: string
  defaultIntent: TransactionIntent
  id: string
  label: string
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
  group: FilterTab,
): `onboarding.step2.businessTypeGroups.${FilterTab}` {
  return `onboarding.step2.businessTypeGroups.${group}`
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
  const listboxId = useId()
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [open, setOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all')
  const [activeIndex, setActiveIndex] = useState(0)

  const selectedLabel = useMemo(() => {
    if (!value) {
      return ''
    }
    if (value === OTHER_BUSINESS_CATEGORY) {
      return t('onboarding.step2.businessPresets.other')
    }
    const matched = findBusinessPreset(value)
    if (matched) {
      return t(getPresetTranslationKey(matched.preset.key))
    }
    return value
  }, [t, value])

  const { flatOptions, groupedSections, showOther } = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    const sections: Array<{
      groupId: BusinessType
      groupLabel: string
      options: ComboboxOptionItem[]
    }> = []

    const optionsList: ComboboxOptionItem[] = []

    for (const group of BUSINESS_TYPE_GROUPS) {
      if (activeFilter !== 'all' && activeFilter !== group.id) {
        continue
      }

      const groupLabel = t(getGroupTranslationKey(group.id))
      const matchedOptions: ComboboxOptionItem[] = []

      for (const preset of group.presets) {
        const localizedLabel = t(getPresetTranslationKey(preset.key))
        const matchesQuery =
          !query ||
          localizedLabel.toLowerCase().includes(query) ||
          preset.value.toLowerCase().includes(query)

        if (!matchesQuery) {
          continue
        }

        const item: ComboboxOptionItem = {
          id: `${listboxId}-${group.id}-${preset.key}`,
          businessType: group.id,
          category: preset.value,
          defaultIntent: preset.defaultIntent,
          label: localizedLabel,
        }
        matchedOptions.push(item)
        optionsList.push(item)
      }

      if (matchedOptions.length > 0) {
        sections.push({
          groupId: group.id,
          groupLabel,
          options: matchedOptions,
        })
      }
    }

    const otherLocalized = t('onboarding.step2.businessPresets.other')
    const matchesOtherQuery =
      !query ||
      otherLocalized.toLowerCase().includes(query) ||
      OTHER_BUSINESS_CATEGORY.toLowerCase().includes(query) ||
      'other'.includes(query) ||
      'lainnya'.includes(query)

    const isExplicitOtherQuery =
      query.length >= 4 && ('other'.includes(query) || 'lainnya'.includes(query))

    const shouldShowOther = (activeFilter === 'all' || isExplicitOtherQuery) && matchesOtherQuery

    if (shouldShowOther) {
      optionsList.push({
        id: `${listboxId}-other`,
        businessType: null,
        category: OTHER_BUSINESS_CATEGORY,
        defaultIntent: 'direct_order',
        label: otherLocalized,
      })
    }

    return {
      flatOptions: optionsList,
      groupedSections: sections,
      showOther: shouldShowOther,
    }
  }, [activeFilter, listboxId, searchQuery, t])

  useEffect(() => {
    if (!open) {
      return
    }
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(frameId)
  }, [open])

  const safeActiveIndex =
    flatOptions.length > 0 ? Math.min(Math.max(activeIndex, 0), flatOptions.length - 1) : -1
  const activeOption = safeActiveIndex >= 0 ? flatOptions[safeActiveIndex] : undefined

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      setSearchQuery('')
      setActiveFilter('all')
      setActiveIndex(0)
    }
  }

  const handleSelectOption = (option: ComboboxOptionItem) => {
    onSelect({
      businessType: option.businessType,
      category: option.category,
      defaultIntent: option.defaultIntent,
    })
    setOpen(false)
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus()
    })
  }

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (flatOptions.length > 0) {
        setActiveIndex(prev => (prev + 1) % flatOptions.length)
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (flatOptions.length > 0) {
        setActiveIndex(prev => (prev - 1 + flatOptions.length) % flatOptions.length)
      }
      return
    }
    if (event.key === 'Enter' && activeOption) {
      event.preventDefault()
      handleSelectOption(activeOption)
    }
  }

  const otherOption = flatOptions.find(option => option.category === OTHER_BUSINESS_CATEGORY)

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        ref={triggerRef}
        aria-controls={listboxId}
        aria-describedby={ariaDescribedBy}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-invalid={ariaInvalid ? true : undefined}
        aria-labelledby={labelId ? `${labelId} ${id}` : undefined}
        disabled={disabled}
        id={id}
        role="combobox"
        type="button"
        className={`border-control bg-card hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid disabled:bg-sunken flex min-h-11 w-full items-center justify-between gap-2 rounded-md border px-3.5 py-2 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 ${
          selectedLabel ? 'text-primary' : 'text-secondary'
        }`}
      >
        <span className="truncate">
          {selectedLabel || t('onboarding.step2.categoryPlaceholder')}
        </span>
        <ChevronsUpDown aria-hidden="true" className="text-secondary size-4 shrink-0" />
      </PopoverTrigger>

      <PopoverContent align="start" className="w-[min(calc(100vw-2rem),26rem)] gap-0 p-0">
        <div className="border-separator flex items-center gap-2 border-b px-3 py-2">
          <Search aria-hidden="true" className="text-secondary size-4 shrink-0" />
          <Input
            ref={searchInputRef}
            aria-activedescendant={activeOption?.id}
            aria-controls={listboxId}
            aria-label={t('onboarding.step2.categorySearchLabel')}
            className="h-9 border-0 p-1 text-sm shadow-none focus-visible:outline-none"
            placeholder={t('onboarding.step2.categorySearchPlaceholder')}
            type="text"
            value={searchQuery}
            onChange={event => {
              setSearchQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleSearchKeyDown}
          />
        </div>

        <div
          aria-label={t('onboarding.step2.categoryLabel')}
          className="border-separator flex flex-wrap gap-1.5 border-b px-3 py-2"
          role="group"
        >
          {FILTER_TABS.map(filterTab => {
            const isSelected = activeFilter === filterTab
            return (
              <button
                key={filterTab}
                aria-pressed={isSelected}
                type="button"
                onClick={() => {
                  setActiveFilter(filterTab)
                  setActiveIndex(0)
                }}
                className={`focus-visible:outline-focus min-h-7 rounded-full px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  isSelected
                    ? 'bg-accent-solid text-on-accent'
                    : 'bg-sunken text-secondary hover:text-primary'
                }`}
              >
                {t(getGroupTranslationKey(filterTab))}
              </button>
            )
          })}
        </div>

        <div
          aria-label={t('onboarding.step2.categoryLabel')}
          className="max-h-64 overflow-y-auto p-1.5"
          id={listboxId}
          role="listbox"
        >
          {groupedSections.length === 0 && !showOther && (
            <p className="text-secondary px-3 py-6 text-center text-sm">
              {t('onboarding.step2.categoryEmpty')}
            </p>
          )}

          {groupedSections.map(section => {
            const groupHeadingId = `${listboxId}-group-${section.groupId}`
            return (
              <div
                key={section.groupId}
                aria-labelledby={groupHeadingId}
                className="mb-1.5 last:mb-0"
                role="group"
              >
                <div
                  className="text-secondary px-2.5 py-1 text-xs font-semibold"
                  id={groupHeadingId}
                >
                  {section.groupLabel}
                </div>
                <div className="flex flex-col gap-0.5">
                  {section.options.map(option => {
                    const isSelected = value === option.category
                    const isActive = activeOption?.id === option.id
                    return (
                      <button
                        key={option.id}
                        aria-selected={isSelected}
                        id={option.id}
                        role="option"
                        type="button"
                        onClick={() => handleSelectOption(option)}
                        className={`focus-visible:outline-focus flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                          isSelected
                            ? 'bg-accent-subtle text-accent-text font-medium'
                            : isActive
                              ? 'bg-sunken text-primary'
                              : 'text-primary hover:bg-sunken'
                        }`}
                      >
                        <span>{option.label}</span>
                        {isSelected && (
                          <Check aria-hidden="true" className="text-accent-text size-4 shrink-0" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {showOther && otherOption && (
            <div
              className={
                groupedSections.length > 0 ? 'border-separator mt-1.5 border-t pt-1.5' : ''
              }
            >
              <button
                aria-selected={value === OTHER_BUSINESS_CATEGORY}
                id={otherOption.id}
                role="option"
                type="button"
                onClick={() => handleSelectOption(otherOption)}
                className={`focus-visible:outline-focus flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                  value === OTHER_BUSINESS_CATEGORY
                    ? 'bg-accent-subtle text-accent-text font-medium'
                    : activeOption?.id === otherOption.id
                      ? 'bg-sunken text-primary'
                      : 'text-primary hover:bg-sunken'
                }`}
              >
                <span>{otherOption.label}</span>
                {value === OTHER_BUSINESS_CATEGORY && (
                  <Check aria-hidden="true" className="text-accent-text size-4 shrink-0" />
                )}
              </button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
