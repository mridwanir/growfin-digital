'use client'

import type { TenantSettingsData } from '../settings-client'
import type { TenantSettings } from '@/features/dashboard/types'
import type { NormalizedDailySchedule, WeekdayKey } from '@/lib/config/operating-hours'

import { Clock, Loader2, Save } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { normalizeWeeklySchedules } from '@/lib/config/operating-hours'

import { updateTenantSettingsAction } from '../../actions'

export interface OperatingHoursTabProps {
  onSaveError: (message: string) => void
  onSaveSuccess: (updated: TenantSettings) => void
  tenant: TenantSettingsData
}

export function OperatingHoursTab({ onSaveError, onSaveSuccess, tenant }: OperatingHoursTabProps) {
  const t = useTranslations('dashboard')
  const tCommon = useTranslations('common')

  const [temporarilyClosed, setTemporarilyClosed] = useState(
    tenant.operatingHours?.isOpen === false,
  )
  const [schedules, setSchedules] = useState<NormalizedDailySchedule[]>(() =>
    normalizeWeeklySchedules(tenant.operatingHours),
  )
  const [isPending, startTransition] = useTransition()

  const handleUpdateSchedule = (
    dayKey: WeekdayKey,
    patch: Partial<Pick<NormalizedDailySchedule, 'close' | 'closed' | 'open'>>,
  ) => {
    setSchedules(prev => prev.map(row => (row.day === dayKey ? { ...row, ...patch } : row)))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    startTransition(async () => {
      const res = await updateTenantSettingsAction({
        operatingHours: {
          isOpen: !temporarilyClosed,
          schedules: schedules.map(row => ({
            close: row.close,
            closed: row.closed,
            day: row.day,
            open: row.open,
          })),
        },
      })

      if (res.validationErrors) {
        const firstFormError = res.validationErrors.formErrors[0]
        const firstFieldError = Object.values(res.validationErrors.fieldErrors).flat()[0]
        onSaveError(firstFormError ?? firstFieldError ?? t('errors.saveFailed'))
        return
      }

      if (res.serverError || !res.data) {
        onSaveError(res.serverError || t('errors.saveFailed'))
        return
      }

      onSaveSuccess(res.data)
    })
  }

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Clock className="text-accent-text size-5" />
            <CardTitle>{t('settings.hours.title')}</CardTitle>
          </div>
          <CardDescription>{t('settings.hours.description')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          {/* Temporary closure override */}
          <div className="border-subtle bg-sunken flex items-center justify-between gap-4 rounded-lg border p-4">
            <div className="flex flex-col gap-1">
              <Label className="cursor-pointer font-semibold" htmlFor="temporarily-closed-switch">
                {t('settings.hours.temporarilyClosedLabel')}
              </Label>
              <p className="text-secondary text-xs text-pretty">
                {t('settings.hours.temporarilyClosedHint')}
              </p>
            </div>
            <Switch
              checked={temporarilyClosed}
              id="temporarily-closed-switch"
              onCheckedChange={setTemporarilyClosed}
            />
          </div>

          {/* Monday - Sunday weekly rows */}
          <div className="divide-separator border-subtle divide-y rounded-lg border">
            {schedules.map(row => {
              const dayLabel = t(`settings.hours.weekdays.${row.day}`)
              return (
                <div
                  key={row.day}
                  className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-44 items-center justify-between gap-3 sm:justify-start">
                    <span className="text-primary w-28 text-sm font-medium">{dayLabel}</span>
                    <div className="flex items-center gap-2">
                      <Switch
                        aria-label={`${dayLabel} ${t('settings.hours.closedDayLabel')}`}
                        checked={row.closed}
                        id={`closed-${row.day}`}
                        size="sm"
                        onCheckedChange={checked =>
                          handleUpdateSchedule(row.day, { closed: checked })
                        }
                      />
                      <Label
                        className="text-secondary cursor-pointer text-xs font-medium"
                        htmlFor={`closed-${row.day}`}
                      >
                        {row.closed
                          ? t('settings.hours.closedDayLabel')
                          : t('settings.hours.openDayLabel')}
                      </Label>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Input
                      aria-label={`${dayLabel} ${t('settings.hours.openLabel')}`}
                      className="w-full tabular-nums sm:w-40"
                      disabled={row.closed}
                      type="time"
                      value={row.open}
                      onChange={e => handleUpdateSchedule(row.day, { open: e.target.value })}
                    />
                    <span className="text-secondary text-sm">-</span>
                    <Input
                      aria-label={`${dayLabel} ${t('settings.hours.closeLabel')}`}
                      className="w-full tabular-nums sm:w-40"
                      disabled={row.closed}
                      type="time"
                      value={row.close}
                      onChange={e => handleUpdateSchedule(row.day, { close: e.target.value })}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button className="min-w-36" disabled={isPending} type="submit">
          {isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              {tCommon('actions.saving')}
            </>
          ) : (
            <>
              <Save className="mr-2 size-4" />
              {tCommon('actions.save')}
            </>
          )}
        </Button>
      </div>
    </form>
  )
}
