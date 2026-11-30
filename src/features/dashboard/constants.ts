import type {
  BusinessType,
  DailySchedule,
  OperatingHours,
  TransactionIntent,
} from '@/db/schema/auth'

import { normalizeWaNumber } from '@/features/storefront'

export type BusinessPresetKey =
  | 'coffeeShopRoastery'
  | 'bakeryPastryDessert'
  | 'fastFoodTakeaway'
  | 'fullServiceRestaurant'
  | 'fineDiningBuffet'
  | 'barLoungeWinery'
  | 'cateringMealPrep'
  | 'hairSalonBarbershop'
  | 'beautySalonSkincare'
  | 'spaMassageWellness'
  | 'clinicHealthcare'
  | 'fitnessGymYoga'
  | 'customInteriorRenovation'
  | 'professionalB2bAgency'
  | 'automotiveEquipmentServices'
  | 'laundryPetChildcare'
  | 'boutiqueHotelVilla'
  | 'eventWeddingVenue'
  | 'fashionBeautyLifestyleRetail'
  | 'groceryPharmacyDailyNeeds'
  | 'electronicsHomeHobbyRetail'
  | 'wholesaleVehiclesBuildingMaterials'

export interface BusinessPresetOption {
  defaultIntent: TransactionIntent
  key: BusinessPresetKey
  value: string
}

export interface BusinessTypeGroupOption {
  id: BusinessType
  presets: readonly BusinessPresetOption[]
}

export const BUSINESS_TYPE_GROUPS: readonly BusinessTypeGroupOption[] = [
  {
    id: 'fnb',
    presets: [
      { key: 'coffeeShopRoastery', defaultIntent: 'direct_order', value: 'Coffee Shop & Roastery' },
      {
        key: 'bakeryPastryDessert',
        defaultIntent: 'direct_order',
        value: 'Bakery, Pastry & Dessert',
      },
      { key: 'fastFoodTakeaway', defaultIntent: 'direct_order', value: 'Fast Food & Takeaway' },
      {
        key: 'fullServiceRestaurant',
        defaultIntent: 'direct_order',
        value: 'Full-Service Restaurant',
      },
      { key: 'fineDiningBuffet', defaultIntent: 'reservation', value: 'Fine Dining & Buffet' },
      { key: 'barLoungeWinery', defaultIntent: 'direct_order', value: 'Bar, Lounge & Winery' },
      { key: 'cateringMealPrep', defaultIntent: 'inquiry_quote', value: 'Catering & Meal Prep' },
    ],
  },
  {
    id: 'beauty_wellness',
    presets: [
      {
        key: 'hairSalonBarbershop',
        defaultIntent: 'appointment_booking',
        value: 'Hair Salon & Barbershop',
      },
      {
        key: 'beautySalonSkincare',
        defaultIntent: 'appointment_booking',
        value: 'Beauty Salon & Skincare',
      },
      {
        key: 'spaMassageWellness',
        defaultIntent: 'appointment_booking',
        value: 'Spa, Massage & Wellness',
      },
      {
        key: 'clinicHealthcare',
        defaultIntent: 'appointment_booking',
        value: 'Clinic & Healthcare',
      },
      {
        key: 'fitnessGymYoga',
        defaultIntent: 'appointment_booking',
        value: 'Fitness, Gym & Yoga Studio',
      },
    ],
  },
  {
    id: 'services',
    presets: [
      {
        key: 'customInteriorRenovation',
        defaultIntent: 'inquiry_quote',
        value: 'Custom Interior & Renovation',
      },
      {
        key: 'professionalB2bAgency',
        defaultIntent: 'inquiry_quote',
        value: 'Professional, B2B & Agency',
      },
      {
        key: 'automotiveEquipmentServices',
        defaultIntent: 'appointment_booking',
        value: 'Automotive & Equipment Services',
      },
      {
        key: 'laundryPetChildcare',
        defaultIntent: 'direct_order',
        value: 'Laundry, Pet & Childcare',
      },
    ],
  },
  {
    id: 'hospitality',
    presets: [
      { key: 'boutiqueHotelVilla', defaultIntent: 'reservation', value: 'Boutique Hotel & Villa' },
      {
        key: 'eventWeddingVenue',
        defaultIntent: 'reservation',
        value: 'Event, Wedding & Entertainment Venue',
      },
    ],
  },
  {
    id: 'retail',
    presets: [
      {
        key: 'fashionBeautyLifestyleRetail',
        defaultIntent: 'direct_order',
        value: 'Fashion, Beauty & Lifestyle Retail',
      },
      {
        key: 'groceryPharmacyDailyNeeds',
        defaultIntent: 'direct_order',
        value: 'Grocery, Pharmacy & Daily Needs',
      },
      {
        key: 'electronicsHomeHobbyRetail',
        defaultIntent: 'direct_order',
        value: 'Electronics, Home & Hobby Retail',
      },
      {
        key: 'wholesaleVehiclesBuildingMaterials',
        defaultIntent: 'inquiry_quote',
        value: 'Wholesale, Vehicles & Building Materials',
      },
    ],
  },
] as const

export const OTHER_BUSINESS_CATEGORY = 'Other'

export function findBusinessPreset(category: string | null | undefined): {
  businessType: BusinessType
  preset: BusinessPresetOption
} | null {
  if (!category || category === OTHER_BUSINESS_CATEGORY) {
    return null
  }
  for (const group of BUSINESS_TYPE_GROUPS) {
    const match = group.presets.find(preset => preset.value === category)
    if (match) {
      return { businessType: group.id, preset: match }
    }
  }
  return null
}

export function resolveBusinessTypeForCategory(
  category: string | null | undefined,
): BusinessType | null {
  return findBusinessPreset(category)?.businessType ?? null
}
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
