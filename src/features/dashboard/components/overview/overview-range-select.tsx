'use client'

import type { AnalyticsRange } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Calendar } from 'lucide-react'
import { useQueryState } from 'nuqs'
import { useTransition } from 'react'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ANALYTICS_RANGES, resolveAnalyticsRange } from '@/features/analytics'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { cn } from '@/lib/utils'

import { dashboardSearchParams } from '../../search-params'

export interface OverviewRangeSelectProps {
  locale?: AppLocale
  range?: AnalyticsRange
}

export function OverviewRangeSelect({ locale }: OverviewRangeSelectProps) {
  const [isPending, startTransition] = useTransition()
  const [selectedRange, setSelectedRange] = useQueryState(
    'range',
    dashboardSearchParams.range.withOptions({
      clearOnDefault: true,
      history: 'replace',
      shallow: false,
      startTransition,
    }),
  )
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')

  const rangeLabels: Record<AnalyticsRange, string> = {
    '7d': t('overview.range.options.7d'),
    '30d': t('overview.range.options.30d'),
    today: t('overview.range.options.today'),
  }

  const handleValueChange = (nextValue: string | null) => {
    const nextRange = resolveAnalyticsRange(nextValue)
    startTransition(async () => {
      await setSelectedRange(nextRange)
    })
  }

  return (
    <Select
      items={rangeLabels}
      readOnly={isPending}
      value={selectedRange}
      onValueChange={handleValueChange}
    >
      <SelectTrigger
        aria-busy={isPending}
        aria-label={t('overview.range.label')}
        data-pending={isPending ? '' : undefined}
        size="sm"
        className={cn(
          'h-10 min-w-36 px-3 text-xs font-medium transition-opacity',
          isPending && 'opacity-70',
        )}
      >
        <Calendar aria-hidden="true" className="text-secondary size-3.5" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {ANALYTICS_RANGES.map(option => (
          <SelectItem key={option} value={option}>
            {rangeLabels[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
