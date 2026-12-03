'use client'

import type { OverviewRangeSelectLabels } from '../labels'
import type { AnalyticsRange } from '@/features/analytics'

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
import { cn } from '@/lib/utils'

import { dashboardSearchParams } from '../../search-params'

export type { OverviewRangeSelectLabels }

export interface OverviewRangeSelectProps {
  labels: OverviewRangeSelectLabels
  range?: AnalyticsRange
}

export function OverviewRangeSelect({ labels }: OverviewRangeSelectProps) {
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

  const rangeLabels = labels.options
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
        aria-label={labels.label}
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
