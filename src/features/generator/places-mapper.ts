import type { PlaceTypeClassificationStatus } from './place-types'
import type { BusinessType, TransactionIntent } from '@/db/schema/auth'
import type { IndonesianTimeZone } from '@/lib/i18n/timezone'
import type { GooglePlaceTypesPayload } from '@/lib/schemas/auth-place-types'
import type { DailySchedule, OperatingHours } from '@/lib/schemas/operating-hours'

import {
  isIndonesianMobileNumber,
  normalizeWaNumber,
  stripIndonesianPhonePrefix,
} from '@/features/storefront'
import { resolveDefaultTimeZoneForLocation } from '@/lib/i18n/timezone'
import { googlePlaceTypesSchema } from '@/lib/schemas/auth-place-types'
import { operatingHoursSchema } from '@/lib/schemas/operating-hours'

import { classifyGooglePlaceTypes } from './place-types'

export const ENTERPRISE_PLACE_FIELD_MASK =
  'id,displayName,formattedAddress,addressComponents,primaryType,primaryTypeDisplayName,types,nationalPhoneNumber,internationalPhoneNumber,regularOpeningHours,googleMapsUri,businessStatus,movedPlaceId'

export type GoogleBusinessStatus =
  | 'OPERATIONAL'
  | 'CLOSED_TEMPORARILY'
  | 'CLOSED_PERMANENTLY'
  | (string & {})

export interface GoogleLocalizedText {
  languageCode?: string
  text?: string
}

export interface GoogleAddressComponent {
  longText?: string
  shortText?: string
  types?: string[]
}

export interface GoogleOpeningHoursPoint {
  day: number
  hour: number
  minute: number
}

export interface GoogleOpeningHoursPeriod {
  close?: GoogleOpeningHoursPoint
  open: GoogleOpeningHoursPoint
}

export interface GoogleRegularOpeningHours {
  openNow?: boolean
  periods?: GoogleOpeningHoursPeriod[]
  weekdayDescriptions?: string[]
}

export interface GooglePlaceApiResponse {
  addressComponents?: GoogleAddressComponent[]
  businessStatus?: GoogleBusinessStatus
  displayName?: GoogleLocalizedText
  formattedAddress?: string
  googleMapsUri?: string
  id: string
  internationalPhoneNumber?: string
  movedPlaceId?: string
  nationalPhoneNumber?: string
  primaryType?: string
  primaryTypeDisplayName?: GoogleLocalizedText
  regularOpeningHours?: GoogleRegularOpeningHours
  types?: string[]
}

export interface GooglePhoneNormalization {
  landlineNotice: string | null
  localMobileInput: string
  mobilePhone: string
}

export interface VerifiedBusinessClassification {
  businessType: BusinessType | null
  category: string | null
  isUnclassifiedNonMerchant: boolean
  matchedType: string | null
  status: PlaceTypeClassificationStatus
  transactionIntent: TransactionIntent
}

export interface VerifiedBusinessProfile {
  address: string | null
  businessStatus: GoogleBusinessStatus | null
  city: string | null
  classification: VerifiedBusinessClassification
  googleMapsUrl: string | null
  googlePlaceId: string
  googlePlaceTypes: GooglePlaceTypesPayload
  landlineNotice: string | null
  localMobileInput: string
  mobilePhone: string
  movedFromPlaceId?: string
  movedPlaceId: string | null
  name: string
  operatingHours?: OperatingHours
  primaryTypeDisplayName: string | null
  timeZone?: IndonesianTimeZone
}

const CITY_COMPONENT_PRECEDENCE = [
  'administrative_area_level_2',
  'locality',
  'administrative_area_level_1',
] as const

export function extractCityFromAddressComponents(
  components?: readonly GoogleAddressComponent[] | null,
): string | null {
  if (!components || components.length === 0) {
    return null
  }

  for (const targetType of CITY_COMPONENT_PRECEDENCE) {
    const match = components.find(component => component.types?.includes(targetType))
    const value = match?.longText?.trim() || match?.shortText?.trim()
    if (value) {
      return value
    }
  }

  return null
}

const ORDERED_WEEKDAYS = [
  { key: 'monday', googleDay: 1 },
  { key: 'tuesday', googleDay: 2 },
  { key: 'wednesday', googleDay: 3 },
  { key: 'thursday', googleDay: 4 },
  { key: 'friday', googleDay: 5 },
  { key: 'saturday', googleDay: 6 },
  { key: 'sunday', googleDay: 0 },
] as const

function formatTimePoint(point: GoogleOpeningHoursPoint): string {
  const hour = String(point.hour).padStart(2, '0')
  const minute = String(point.minute).padStart(2, '0')
  return `${hour}:${minute}`
}

function buildDayScheduleMap(
  periods: readonly GoogleOpeningHoursPeriod[],
): Map<number, { close: string; isClosed: boolean; open: string }> {
  const daySchedules = new Map<number, { close: string; isClosed: boolean; open: string }>()
  const isAlwaysOpen =
    periods.length === 1 &&
    periods[0].open.day === 0 &&
    periods[0].open.hour === 0 &&
    periods[0].open.minute === 0 &&
    !periods[0].close

  if (isAlwaysOpen) {
    for (const { googleDay } of ORDERED_WEEKDAYS) {
      daySchedules.set(googleDay, { close: '23:59', isClosed: false, open: '00:00' })
    }
    return daySchedules
  }

  for (const period of periods) {
    const dayIndex = period.open.day
    const openTime = formatTimePoint(period.open)
    const closeTime = period.close ? formatTimePoint(period.close) : '23:59'
    const existing = daySchedules.get(dayIndex)

    daySchedules.set(dayIndex, {
      close: closeTime,
      isClosed: false,
      open: existing && existing.open < openTime ? existing.open : openTime,
    })
  }

  return daySchedules
}

export function normalizeRegularOpeningHours(
  regularOpeningHours?: GoogleRegularOpeningHours | null,
): OperatingHours | undefined {
  if (!regularOpeningHours) {
    return undefined
  }

  const periods = regularOpeningHours.periods ?? []
  const descriptions = (regularOpeningHours.weekdayDescriptions ?? [])
    .map(line => line.trim())
    .filter(Boolean)

  if (periods.length === 0 && descriptions.length === 0) {
    return undefined
  }

  const raw = descriptions.length > 0 ? descriptions.join(' | ') : undefined
  if (periods.length === 0) {
    return operatingHoursSchema.parse({ raw })
  }

  const daySchedules = buildDayScheduleMap(periods)
  const schedules: DailySchedule[] = ORDERED_WEEKDAYS.map(({ googleDay, key }) => {
    const entry = daySchedules.get(googleDay) ?? { close: '', isClosed: true, open: '' }
    return {
      close: entry.close,
      day: key,
      isClosed: entry.isClosed,
      open: entry.open,
    }
  })

  return operatingHoursSchema.parse(raw ? { raw, schedules } : { schedules })
}

export function normalizeGooglePhoneCandidate(
  nationalPhoneNumber?: string | null,
  internationalPhoneNumber?: string | null,
): GooglePhoneNormalization {
  const candidates = [nationalPhoneNumber, internationalPhoneNumber]
    .map(value => value?.trim() || '')
    .filter(Boolean)

  for (const candidate of candidates) {
    if (isIndonesianMobileNumber(candidate)) {
      const mobilePhone = normalizeWaNumber(candidate)
      return {
        landlineNotice: null,
        localMobileInput: stripIndonesianPhonePrefix(mobilePhone),
        mobilePhone,
      }
    }
  }

  return {
    landlineNotice: candidates[0] ?? null,
    localMobileInput: '',
    mobilePhone: '',
  }
}

export function mapGooglePlaceToProfile(place: GooglePlaceApiResponse): VerifiedBusinessProfile {
  const normalizedTypes = (place.types ?? []).map(type => type.trim()).filter(Boolean)
  const primaryType = place.primaryType?.trim() || undefined
  const googlePlaceTypes: GooglePlaceTypesPayload = googlePlaceTypesSchema.parse(
    primaryType ? { primaryType, types: normalizedTypes } : { types: normalizedTypes },
  )

  const classificationResult = classifyGooglePlaceTypes({
    primaryType,
    types: normalizedTypes,
  })
  const phone = normalizeGooglePhoneCandidate(
    place.nationalPhoneNumber,
    place.internationalPhoneNumber,
  )
  const operatingHours = normalizeRegularOpeningHours(place.regularOpeningHours)
  const movedPlaceId = place.movedPlaceId?.trim().replace(/^places\//, '') || null

  const city = extractCityFromAddressComponents(place.addressComponents)
  const address = place.formattedAddress?.trim() || null
  const timeZone = resolveDefaultTimeZoneForLocation({
    address,
    addressComponents: place.addressComponents,
    city,
  })
  return {
    name: place.displayName?.text?.trim() || '',
    address,
    businessStatus: place.businessStatus ?? null,
    city,
    googleMapsUrl: place.googleMapsUri?.trim() || null,
    googlePlaceId: place.id.trim().replace(/^places\//, ''),
    googlePlaceTypes,
    landlineNotice: phone.landlineNotice,
    localMobileInput: phone.localMobileInput,
    mobilePhone: phone.mobilePhone,
    movedPlaceId,
    primaryTypeDisplayName: place.primaryTypeDisplayName?.text?.trim() || null,
    timeZone,
    classification: {
      ...classificationResult,
      isUnclassifiedNonMerchant: classificationResult.status === 'unclassified_non_merchant',
    },
    ...(operatingHours ? { operatingHours } : {}),
  }
}
