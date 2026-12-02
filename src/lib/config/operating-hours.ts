import type { DailySchedule, OperatingHours } from '@/db/schema/auth'

export const WEEKDAY_KEYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const

export type WeekdayKey = (typeof WEEKDAY_KEYS)[number]

const WEEKDAY_ALIAS_MAP: Record<string, WeekdayKey> = {
  friday: 'friday',
  jumat: 'friday',
  kamis: 'thursday',
  minggu: 'sunday',
  monday: 'monday',
  rabu: 'wednesday',
  sabtu: 'saturday',
  saturday: 'saturday',
  selasa: 'tuesday',
  senin: 'monday',
  sunday: 'sunday',
  thursday: 'thursday',
  tuesday: 'tuesday',
  wednesday: 'wednesday',
}

export function normalizeWeekdayKey(day: string | undefined): WeekdayKey | null {
  if (!day) {
    return null
  }
  return WEEKDAY_ALIAS_MAP[day.trim().toLowerCase()] ?? null
}
export interface NormalizedDailySchedule {
  close: string
  closed: boolean
  day: WeekdayKey
  open: string
}

export function hasStructuredWeeklySchedules(operatingHours?: OperatingHours | null): boolean {
  if (!operatingHours) {
    return false
  }
  if (Array.isArray(operatingHours.schedules) && operatingHours.schedules.length > 0) {
    return true
  }
  return WEEKDAY_KEYS.some(dayKey => Boolean(operatingHours[dayKey]))
}

export function normalizeWeeklySchedules(
  operatingHours?: OperatingHours | null,
): NormalizedDailySchedule[] {
  const defaultOpen = operatingHours?.openTime || '08:00'
  const defaultClose = operatingHours?.closeTime || '21:00'
  const scheduleByDay = new Map<WeekdayKey, DailySchedule>()

  if (Array.isArray(operatingHours?.schedules)) {
    for (const [index, entry] of operatingHours.schedules.entries()) {
      const normalizedKey = entry.day
        ? WEEKDAY_ALIAS_MAP[entry.day.trim().toLowerCase()]
        : WEEKDAY_KEYS[index]
      if (normalizedKey) {
        scheduleByDay.set(normalizedKey, entry)
      }
    }
  }

  return WEEKDAY_KEYS.map(dayKey => {
    const fromArray = scheduleByDay.get(dayKey)
    const fromKey = operatingHours?.[dayKey]
    const source = fromArray ?? fromKey
    const isClosed =
      source?.closed !== undefined
        ? Boolean(source.closed)
        : source?.isOpen !== undefined
          ? !source.isOpen
          : false

    return {
      close: source?.close || defaultClose,
      closed: isClosed,
      day: dayKey,
      open: source?.open || defaultOpen,
    }
  })
}

export function buildOperatingHoursPayload(
  schedules: readonly NormalizedDailySchedule[],
  options: { isOpen?: boolean; raw?: string } = {},
): OperatingHours {
  return {
    isOpen: options.isOpen ?? true,
    ...(options.raw ? { raw: options.raw } : {}),
    schedules: schedules.map(row => ({
      close: row.close,
      closed: row.closed,
      day: row.day,
      open: row.open,
    })),
  }
}
