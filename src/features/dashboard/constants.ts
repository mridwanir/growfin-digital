import type { DailySchedule, OperatingHours } from '@/db/schema/auth'

import { normalizeWaNumber } from '@/features/storefront'

export {
  BUSINESS_TYPE_GROUPS,
  type BusinessPresetKey,
  type BusinessPresetOption,
  type BusinessTypeGroupOption,
  findBusinessPreset,
  getDefaultIntentForCategory,
  OTHER_BUSINESS_CATEGORY,
  resolveBusinessTypeForCategory,
} from '@/lib/config/business-types'

export const INDONESIAN_MOBILE_REGEX = /^628\d{7,12}$/

export function isIndonesianMobileNumber(phone?: string | null): boolean {
  const normalized = normalizeWaNumber(phone)
  return INDONESIAN_MOBILE_REGEX.test(normalized)
}

export function stripIndonesianPhonePrefix(phone?: string | null): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('620')) {
    digits = digits.slice(3)
  } else if (digits.startsWith('62')) {
    digits = digits.slice(2)
  } else if (digits.startsWith('0')) {
    digits = digits.slice(1)
  }
  return digits
}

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

export interface NormalizedDailySchedule {
  close: string
  closed: boolean
  day: WeekdayKey
  open: string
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
