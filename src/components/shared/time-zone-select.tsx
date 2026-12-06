'use client'

import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { INDONESIAN_TIME_ZONES, resolveIndonesianTimeZone } from '@/lib/i18n/timezone'

interface TimeZoneSelectProps {
  ariaDescribedBy?: string
  ariaInvalid?: boolean
  ariaLabelledBy?: string
  disabled?: boolean
  id: string
  onValueChange: (zone: IndonesianTimeZone) => void
  optionLabels: Record<IndonesianTimeZone, string>
  value: IndonesianTimeZone
}

export function TimeZoneSelect({
  ariaDescribedBy,
  ariaInvalid,
  ariaLabelledBy,
  disabled,
  id,
  onValueChange,
  optionLabels,
  value,
}: TimeZoneSelectProps) {
  const resolvedValue = resolveIndonesianTimeZone(value)

  return (
    <Select
      disabled={disabled}
      value={resolvedValue}
      onValueChange={nextValue => {
        if (!nextValue) return
        onValueChange(resolveIndonesianTimeZone(nextValue))
      }}
    >
      <SelectTrigger
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-labelledby={ariaLabelledBy}
        className="w-full"
        id={id}
      >
        <SelectValue>{optionLabels[resolvedValue]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {INDONESIAN_TIME_ZONES.map(zone => (
          <SelectItem key={zone} value={zone}>
            {optionLabels[zone]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
