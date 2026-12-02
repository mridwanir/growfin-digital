import type { StorefrontOperatingHoursLabels } from '../i18n'
import type { OperatingHoursBlockContent, SerializedTenant, StorefrontBlock } from '../types'
import type { DailySchedule, OperatingHours } from '@/db/schema/auth'

import { cn } from 'cn'
import { Clock, ExternalLink, MapPin, Phone } from 'lucide-react'

import { WEEKDAY_KEYS } from '@/lib/config/operating-hours'

import { DEFAULT_OPERATING_HOURS_LABELS } from '../i18n'

const WEEKDAY_INDEX_BY_KEY: Record<string, number> = {
  friday: 4,
  monday: 0,
  saturday: 5,
  sunday: 6,
  thursday: 3,
  tuesday: 1,
  wednesday: 2,
}

function resolveScheduleDayLabel(
  day: string | undefined,
  weekdays: readonly [string, string, string, string, string, string, string],
  fallbackIndex: number,
): string {
  if (!day) {
    return weekdays[fallbackIndex % 7] ?? ''
  }
  const index = WEEKDAY_INDEX_BY_KEY[day.trim().toLowerCase()]
  if (typeof index === 'number') {
    return weekdays[index]
  }
  return day
}

export interface OperatingHoursBlockProps {
  block: StorefrontBlock<OperatingHoursBlockContent>
  tenant: SerializedTenant
  labels?: Partial<StorefrontOperatingHoursLabels>
  className?: string
}

export function OperatingHoursBlock({
  block,
  tenant,
  labels,
  className,
}: OperatingHoursBlockProps) {
  const resolvedLabels = { ...DEFAULT_OPERATING_HOURS_LABELS, ...labels }
  const operatingHours = (tenant.operatingHours as OperatingHours | null) ?? {}

  const sectionTitle = block.content?.title?.trim() || resolvedLabels.defaultTitle
  const sectionDescription = block.content?.description?.trim() || resolvedLabels.defaultDescription
  const isOpen = block.content?.isOpen ?? operatingHours.isOpen !== false
  const openTime = block.content?.openTime || operatingHours.openTime || '08:00'
  const closeTime = block.content?.closeTime || operatingHours.closeTime || '21:00'
  const defaultHours = block.content?.raw || operatingHours.raw || `${openTime} - ${closeTime}`

  let schedules: DailySchedule[] = []
  if (Array.isArray(block.content?.schedules) && block.content.schedules.length > 0) {
    schedules = block.content.schedules
  } else if (Array.isArray(operatingHours.schedules) && operatingHours.schedules.length > 0) {
    schedules = operatingHours.schedules
  } else {
    schedules = WEEKDAY_KEYS.map(day => ({
      close: closeTime,
      day,
      isClosed: false,
      open: openTime,
    }))
  }

  const address = tenant.address || null
  const city = tenant.city || null
  const phone = tenant.phone || null
  const googleMapsUrl = tenant.googleMapsUrl || null
  return (
    <section
      className={cn('w-full border-t border-(--rc-border,#E8E1D7) font-sans', className)}
      data-block-id={block.id}
      data-slot="storefront-operating-hours"
      id="operating-hours"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Left column: Dark Espresso Schedule Panel */}
        <div className="bg-(--rc-espresso,#110D0A) p-8 text-white md:p-12 lg:p-16">
          <div className="mx-auto max-w-xl">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-widest text-(--storefront-accent-hover,#D4A37D) uppercase">
                <Clock aria-hidden="true" className="size-3.5" />
                <span>{resolvedLabels.badge}</span>
              </span>

              <span
                className="inline-flex items-center gap-2 rounded-full border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) px-3 py-1 text-xs font-semibold"
                data-slot="operational-badge"
              >
                <span
                  className={cn(
                    'inline-flex size-2 rounded-full',
                    isOpen ? 'bg-emerald-500' : 'bg-rose-500',
                  )}
                />
                <span>{isOpen ? resolvedLabels.openNow : resolvedLabels.closed}</span>
              </span>
            </div>

            <h2 className="font-heading text-2xl font-bold text-white md:text-3xl">
              {sectionTitle}
            </h2>
            {sectionDescription && (
              <p className="mt-2 text-sm leading-relaxed text-white/75">{sectionDescription}</p>
            )}
            <p className="mt-2 text-xs text-white/50">{resolvedLabels.timezoneLabel}</p>

            <div className="mt-8 flex flex-col gap-2">
              {schedules.map((schedule, index) => {
                const dayLabel = resolveScheduleDayLabel(
                  schedule.day,
                  resolvedLabels.weekdays,
                  index,
                )
                const isClosedDay =
                  schedule.isClosed === true ||
                  schedule.closed === true ||
                  schedule.isOpen === false
                const hoursDisplay =
                  schedule.open && schedule.close
                    ? `${schedule.open} - ${schedule.close}`
                    : defaultHours

                return (
                  <div
                    key={`${dayLabel}-${schedule.open}-${schedule.close}-${isClosedDay}`}
                    className="flex items-center justify-between border-b border-(--rc-border-dark,#2A221C) py-2.5 text-sm"
                  >
                    <span className="font-medium text-white/85">{dayLabel}</span>
                    {isClosedDay ? (
                      <span className="text-xs font-medium text-white/50">
                        {resolvedLabels.closedDay}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-(--storefront-accent-hover,#D4A37D) tabular-nums">
                        {hoursDisplay}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* Right column: Ivory Location Panel */}
        <div className="bg-(--rc-ivory,#FBF8F3) p-8 text-(--rc-espresso,#110D0A) md:p-12 lg:p-16">
          <div className="mx-auto flex h-full max-w-xl flex-col justify-between gap-8">
            <div className="flex flex-col gap-6">
              <div className="flex items-center gap-3 border-b border-(--rc-border,#E8E1D7) pb-5">
                <div className="flex size-10 items-center justify-center rounded-xl bg-(--rc-espresso,#110D0A) text-white">
                  <MapPin aria-hidden="true" className="size-5" />
                </div>
                <div>
                  <h3 className="font-heading text-xl font-bold text-(--rc-espresso,#110D0A)">
                    {resolvedLabels.locationContactTitle}
                  </h3>
                  <p className="text-xs text-(--rc-muted,#6E655D)">{tenant.name}</p>
                </div>
              </div>

              {address && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold tracking-wider text-(--rc-muted,#6E655D) uppercase">
                    {resolvedLabels.fullAddressLabel}
                  </span>
                  <p className="text-sm leading-relaxed font-medium text-(--rc-espresso,#110D0A)">
                    {address}
                    {city ? `, ${city}` : ''}
                  </p>
                </div>
              )}

              {phone && (
                <div className="flex flex-col gap-1">
                  <span className="text-xs font-semibold tracking-wider text-(--rc-muted,#6E655D) uppercase">
                    {resolvedLabels.phoneLabel}
                  </span>
                  <p className="flex items-center gap-2 text-sm font-semibold text-(--rc-espresso,#110D0A)">
                    <Phone aria-hidden="true" className="size-4 text-(--rc-muted,#6E655D)" />
                    <span>{phone}</span>
                  </p>
                </div>
              )}
            </div>

            {googleMapsUrl && (
              <div>
                <a
                  className="inline-flex items-center gap-2 rounded-full bg-(--rc-espresso,#110D0A) px-6 py-3 text-xs font-bold text-white transition-colors hover:bg-(--rc-border-dark,#2A221C)"
                  href={googleMapsUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <MapPin aria-hidden="true" className="size-3.5" />
                  <span>{resolvedLabels.openInGoogleMaps}</span>
                  <ExternalLink aria-hidden="true" className="size-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
