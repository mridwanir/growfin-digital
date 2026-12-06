import type { AppLocale } from './locales'

export const INDONESIAN_TIME_ZONES = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'] as const

export type IndonesianTimeZone = (typeof INDONESIAN_TIME_ZONES)[number]

export const DEFAULT_TIME_ZONE: IndonesianTimeZone = 'Asia/Jakarta'

export type TimeZoneAbbreviation = 'WIB' | 'WITA' | 'WIT'

export type AnalyticsWindowRange = 'today' | '7d' | '30d'

export interface TimeZoneLabelEntry {
  abbr: TimeZoneAbbreviation
  en: string
  id: string
  offsetLabel: '+07:00' | '+08:00' | '+09:00'
}

export const TIME_ZONE_LABELS: Record<IndonesianTimeZone, TimeZoneLabelEntry> = {
  'Asia/Jakarta': {
    id: 'Waktu Indonesia Barat (WIB)',
    abbr: 'WIB',
    en: 'Western Indonesia Time (WIB)',
    offsetLabel: '+07:00',
  },
  'Asia/Jayapura': {
    id: 'Waktu Indonesia Timur (WIT)',
    abbr: 'WIT',
    en: 'Eastern Indonesia Time (WIT)',
    offsetLabel: '+09:00',
  },
  'Asia/Makassar': {
    id: 'Waktu Indonesia Tengah (WITA)',
    abbr: 'WITA',
    en: 'Central Indonesia Time (WITA)',
    offsetLabel: '+08:00',
  },
}

export interface ZonedDateParts {
  day: number
  hour: number
  minute: number
  month: number
  second: number
  year: number
}

export interface ZonedWindowBounds {
  bucketKeys: string[]
  currentEnd: Date
  currentStart: Date
  previousEnd: Date
  previousStart: Date
}

const INDONESIAN_TIME_ZONE_SET: ReadonlySet<string> = new Set(INDONESIAN_TIME_ZONES)
const PARTS_FORMATTER_CACHE = new Map<string, Intl.DateTimeFormat>()

function getPartsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = PARTS_FORMATTER_CACHE.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      minute: '2-digit',
      month: '2-digit',
      second: '2-digit',
      timeZone,
      year: 'numeric',
    })
    PARTS_FORMATTER_CACHE.set(timeZone, formatter)
  }
  return formatter
}

export function isIndonesianTimeZone(value: unknown): value is IndonesianTimeZone {
  return typeof value === 'string' && INDONESIAN_TIME_ZONE_SET.has(value)
}

export function resolveIndonesianTimeZone(value: unknown): IndonesianTimeZone {
  return isIndonesianTimeZone(value) ? value : DEFAULT_TIME_ZONE
}

export function getTimeZoneAbbreviation(timeZone: unknown): TimeZoneAbbreviation {
  return TIME_ZONE_LABELS[resolveIndonesianTimeZone(timeZone)].abbr
}

export function getTimeZoneDisplayLabel(timeZone: unknown, locale: AppLocale): string {
  const entry = TIME_ZONE_LABELS[resolveIndonesianTimeZone(timeZone)]
  return locale === 'en' ? entry.en : entry.id
}

export function getZonedDateParts(
  date: Date,
  timeZone: string = DEFAULT_TIME_ZONE,
): ZonedDateParts {
  const parts = getPartsFormatter(timeZone).formatToParts(date)
  let year = 0
  let month = 0
  let day = 0
  let hour = 0
  let minute = 0
  let second = 0

  for (const part of parts) {
    switch (part.type) {
      case 'year':
        year = Number(part.value)
        break
      case 'month':
        month = Number(part.value)
        break
      case 'day':
        day = Number(part.value)
        break
      case 'hour':
        hour = Number(part.value) % 24
        break
      case 'minute':
        minute = Number(part.value)
        break
      case 'second':
        second = Number(part.value)
        break
      default:
        break
    }
  }

  return { day, hour, minute, month, second, year }
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function formatCalendarStamp(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`
}

export function formatDateStampInTimeZone(
  date: Date = new Date(),
  timeZone: string = DEFAULT_TIME_ZONE,
): string {
  const { day, month, year } = getZonedDateParts(date, timeZone)
  return formatCalendarStamp(year, month, day)
}

function addCalendarDays(
  year: number,
  month: number,
  day: number,
  deltaDays: number,
): { day: number; month: number; year: number } {
  const utcCalendar = new Date(Date.UTC(year, month - 1, day + deltaDays))
  return {
    day: utcCalendar.getUTCDate(),
    month: utcCalendar.getUTCMonth() + 1,
    year: utcCalendar.getUTCFullYear(),
  }
}

function zonedMidnightToUtc(year: number, month: number, day: number, timeZone: string): Date {
  const targetUtcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0)
  const firstPass = getZonedDateParts(new Date(targetUtcMs), timeZone)
  const firstPassMs = Date.UTC(
    firstPass.year,
    firstPass.month - 1,
    firstPass.day,
    firstPass.hour,
    firstPass.minute,
    firstPass.second,
    0,
  )
  const guessMs = targetUtcMs - (firstPassMs - targetUtcMs)

  const secondPass = getZonedDateParts(new Date(guessMs), timeZone)
  const secondPassMs = Date.UTC(
    secondPass.year,
    secondPass.month - 1,
    secondPass.day,
    secondPass.hour,
    secondPass.minute,
    secondPass.second,
    0,
  )
  return new Date(guessMs - (secondPassMs - targetUtcMs))
}

export function getZonedWindowBounds(
  range: AnalyticsWindowRange,
  timeZone: IndonesianTimeZone | string = DEFAULT_TIME_ZONE,
  now: Date = new Date(),
): ZonedWindowBounds {
  const currentEnd = new Date(now.getTime())
  const nowParts = getZonedDateParts(now, timeZone)

  if (range === 'today') {
    const currentStart = zonedMidnightToUtc(nowParts.year, nowParts.month, nowParts.day, timeZone)
    const prevDate = addCalendarDays(nowParts.year, nowParts.month, nowParts.day, -1)
    const previousStart = zonedMidnightToUtc(prevDate.year, prevDate.month, prevDate.day, timeZone)
    const bucketKeys = Array.from({ length: 24 }, (_, hour) => `${pad2(hour)}:00`)

    return {
      bucketKeys,
      currentEnd,
      currentStart,
      previousEnd: currentStart,
      previousStart,
    }
  }

  const days = range === '7d' ? 7 : 30
  const startDate = addCalendarDays(nowParts.year, nowParts.month, nowParts.day, -(days - 1))
  const prevDate = addCalendarDays(nowParts.year, nowParts.month, nowParts.day, -(2 * days - 1))

  const currentStart = zonedMidnightToUtc(startDate.year, startDate.month, startDate.day, timeZone)
  const previousStart = zonedMidnightToUtc(prevDate.year, prevDate.month, prevDate.day, timeZone)
  const bucketKeys = Array.from({ length: days }, (_, index) => {
    const dayDate = addCalendarDays(startDate.year, startDate.month, startDate.day, index)
    return formatCalendarStamp(dayDate.year, dayDate.month, dayDate.day)
  })

  return {
    bucketKeys,
    currentEnd,
    currentStart,
    previousEnd: currentStart,
    previousStart,
  }
}

const WIT_LOCATION_REGEX =
  /\b(?:maluku(?:\s+utara)?|north\s+maluku|papua(?:\s+(?:barat(?:\s+daya)?|tengah|pegunungan|selatan))?|(?:west|central|highland|south|southwest)\s+papua|irian\s+jaya|ambon|tual|ternate|tidore|jayapura|sorong|manokwari|merauke|timika|mimika|biak|nabire|wamena|fakfak|kaimana|raja\s+ampat|serui|sentani|sofifi|halmahera|morotai)\b/i

const WITA_LOCATION_REGEX =
  /\b(?:bali|nusa\s+tenggara\s+(?:barat|timur)|(?:west|east)\s+nusa\s+tenggara|ntb|ntt|sulawesi(?:\s+(?:utara|tengah|selatan|tenggara|barat))?|(?:north|central|south|southeast|west)\s+sulawesi|gorontalo|kalimantan\s+(?:timur|selatan|utara)|(?:east|south|north)\s+kalimantan|denpasar|badung|kuta|ubud|gianyar|seminyak|canggu|sanur|nusa\s+dua|jimbaran|tabanan|buleleng|singaraja|klungkung|karangasem|bangli|jembrana|mataram|lombok|sumbawa|bima|dompu|kupang|labuan\s+bajo|manggarai|flores|ende|maumere|sumba|waingapu|makassar|ujung\s+pandang|manado|kendari|palu|mamuju|parepare|palopo|bitung|tomohon|kotamobagu|baubau|balikpapan|samarinda|bontang|tarakan|banjarmasin|banjarbaru|tenggarong|kutai|berau|nunukan|bulungan|maros|gowa|bulukumba|toraja|minahasa|banggai|poso|kolaka|wakatobi|konawe)\b/i

export interface LocationTimeZoneHints {
  address?: string | null
  addressComponents?: ReadonlyArray<{
    longText?: string
    shortText?: string
  }> | null
  city?: string | null
}

export function resolveDefaultTimeZoneForLocation(
  location: LocationTimeZoneHints,
): IndonesianTimeZone {
  const parts: string[] = []
  if (location.city) parts.push(location.city)
  if (location.address) parts.push(location.address)
  if (location.addressComponents) {
    for (const component of location.addressComponents) {
      if (component.longText) parts.push(component.longText)
      if (component.shortText) parts.push(component.shortText)
    }
  }

  const combined = parts.join(' ').trim()
  if (!combined) {
    return DEFAULT_TIME_ZONE
  }

  if (WIT_LOCATION_REGEX.test(combined)) {
    return 'Asia/Jayapura'
  }
  if (WITA_LOCATION_REGEX.test(combined)) {
    return 'Asia/Makassar'
  }
  return DEFAULT_TIME_ZONE
}
