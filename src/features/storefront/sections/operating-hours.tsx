import type { StorefrontOperatingHoursLabels } from '../i18n'
import type { DailySchedule, OperatingHours as OperatingHoursType, Tenant } from '@/db/schema/auth'
import type { OperatingHoursSectionContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { Calendar, Clock, MapPin, Phone } from 'lucide-react'

import { DEFAULT_OPERATING_HOURS_LABELS } from '../i18n'

export interface OperatingHoursSectionProps {
  tenant: Tenant
  content?: OperatingHoursSectionContent
  title?: string
  description?: string
  labels?: Partial<StorefrontOperatingHoursLabels>
  className?: string
}

export function OperatingHours({
  tenant,
  content,
  title,
  description,
  labels,
  className,
}: OperatingHoursSectionProps) {
  const resolvedLabels = { ...DEFAULT_OPERATING_HOURS_LABELS, ...labels }
  const operatingHours = (tenant.operatingHours as OperatingHoursType) || {}

  const sectionTitle = content?.title || title || resolvedLabels.defaultTitle
  const sectionDescription =
    content?.description || description || resolvedLabels.defaultDescription
  const isOpen = content?.isOpen ?? operatingHours.isOpen !== false
  const openTime = content?.openTime || operatingHours.openTime || '08:00'
  const closeTime = content?.closeTime || operatingHours.closeTime || '21:00'
  const defaultHours = content?.raw || operatingHours.raw || `${openTime} - ${closeTime}`

  // Build weekly schedule items
  let schedules: DailySchedule[] = []
  if (Array.isArray(content?.schedules) && content.schedules.length > 0) {
    schedules = content.schedules
  } else if (Array.isArray(operatingHours.schedules) && operatingHours.schedules.length > 0) {
    schedules = operatingHours.schedules
  } else {
    schedules = resolvedLabels.weekdays.map(day => ({
      close: closeTime,
      closed: false,
      day,
      open: openTime,
    }))
  }

  const address = tenant.address || null
  const city = tenant.city || null
  const phone = tenant.phone || null
  const googleMapsUrl = tenant.googleMapsUrl || null

  return (
    <section
      className={cn('w-full py-12 md:py-20', className)}
      data-slot="storefront-operating-hours"
      id="operating-hours"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-10 text-center">
          <div className="text-accent-text inline-flex items-center gap-1.5 text-xs font-bold tracking-wider uppercase">
            <Clock className="size-3.5" />
            <span>{resolvedLabels.badge}</span>
          </div>
          <h2 className="text-primary mt-1 text-3xl font-extrabold tracking-tight sm:text-4xl">
            {sectionTitle}
          </h2>
          {sectionDescription && (
            <p className="text-secondary mx-auto mt-2 max-w-2xl text-base">{sectionDescription}</p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Weekly Hours Card */}
          <div className="border-subtle bg-card text-body shadow-raised rounded-3xl border p-6 sm:p-8 lg:col-span-7">
            <div className="border-separator mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-6">
              <div className="flex items-center gap-3">
                <div className="bg-accent-subtle text-accent-text flex size-10 items-center justify-center rounded-xl font-bold">
                  <Calendar className="size-5" />
                </div>
                <div>
                  <h3 className="text-primary text-lg font-bold">
                    {resolvedLabels.weeklyScheduleTitle}
                  </h3>
                  <p className="text-secondary text-xs">{resolvedLabels.timezoneLabel}</p>
                </div>
              </div>

              {/* Status Badge */}
              <div
                className="border-subtle bg-sunken inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold"
                data-slot="operational-badge"
              >
                <span className="relative flex size-2">
                  {isOpen && (
                    <span className="bg-success-solid absolute inline-flex size-full rounded-full opacity-75 motion-safe:animate-ping" />
                  )}
                  <span
                    className={cn(
                      'relative inline-flex size-2 rounded-full',
                      isOpen ? 'bg-success-solid' : 'bg-danger-solid',
                    )}
                  />
                </span>
                <span className={isOpen ? 'text-success-text' : 'text-danger-text'}>
                  {isOpen ? resolvedLabels.openNow : resolvedLabels.closed}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {schedules.map(schedule => (
                <div
                  key={schedule.day}
                  className="hover:bg-sunken flex items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-colors"
                >
                  <span className="text-primary font-semibold">{schedule.day}</span>
                  {schedule.closed ? (
                    <span className="text-secondary bg-sunken rounded-md px-2 py-0.5 text-xs font-medium">
                      {resolvedLabels.closedDay}
                    </span>
                  ) : (
                    <span className="text-primary font-mono text-xs font-medium sm:text-sm">
                      {schedule.open && schedule.close
                        ? `${schedule.open} - ${schedule.close}`
                        : defaultHours}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Location & Contact Info Card */}
          <div className="border-subtle bg-card text-body shadow-raised flex flex-col justify-between rounded-3xl border p-6 sm:p-8 lg:col-span-5">
            <div className="flex flex-col gap-6">
              <div className="border-separator flex items-center gap-3 border-b pb-6">
                <div className="bg-accent-subtle text-accent-text flex size-10 items-center justify-center rounded-xl font-bold">
                  <MapPin className="size-5" />
                </div>
                <div>
                  <h3 className="text-primary text-lg font-bold">
                    {resolvedLabels.locationContactTitle}
                  </h3>
                  <p className="text-secondary text-xs">{tenant.name}</p>
                </div>
              </div>

              {address && (
                <div className="flex flex-col gap-1">
                  <span className="text-secondary text-xs font-semibold tracking-wider uppercase">
                    {resolvedLabels.fullAddressLabel}
                  </span>
                  <p className="text-primary text-sm leading-relaxed font-medium">
                    {address}
                    {city ? `, ${city}` : ''}
                  </p>
                </div>
              )}

              {phone && (
                <div className="flex flex-col gap-1">
                  <span className="text-secondary text-xs font-semibold tracking-wider uppercase">
                    {resolvedLabels.phoneLabel}
                  </span>
                  <p className="text-primary flex items-center gap-2 text-sm font-semibold">
                    <Phone className="text-secondary size-4" />
                    <span>{phone}</span>
                  </p>
                </div>
              )}
            </div>

            {googleMapsUrl && (
              <div className="pt-6">
                <a
                  className="bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-raised inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-all"
                  href={googleMapsUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <MapPin className="size-4" />
                  <span>{resolvedLabels.openInGoogleMaps}</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
