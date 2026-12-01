'use client'

import type { AnalyticsRange } from '@/features/analytics'
import type { AppLocale } from '@/lib/i18n/locales'

import { Calendar } from 'lucide-react'
import { usePathname, useRouter } from 'next/navigation'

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

export interface OverviewRangeSelectProps {
  locale?: AppLocale
  range: AnalyticsRange
}

export function OverviewRangeSelect({ locale, range }: OverviewRangeSelectProps) {
  const router = useRouter()
  const pathname = usePathname() || '/dashboard'
  const resolvedLocale = resolveSupportedLocale(locale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')
  const resolvedRange = resolveAnalyticsRange(range)

  const rangeLabels: Record<AnalyticsRange, string> = {
    '7d': t('overview.range.options.7d'),
    '30d': t('overview.range.options.30d'),
    today: t('overview.range.options.today'),
  }

  const handleValueChange = (nextValue: string | null) => {
    const nextRange = resolveAnalyticsRange(nextValue)
    const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
    params.set('range', nextRange)
    router.replace(`${pathname}?${params.toString()}`, { scroll: false })
  }

  return (
    <Select
      key={resolvedRange}
      defaultValue={resolvedRange}
      items={rangeLabels}
      onValueChange={handleValueChange}
    >
      <SelectTrigger
        aria-label={t('overview.range.label')}
        className="h-10 min-w-36 px-3 text-xs font-medium"
        size="sm"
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
