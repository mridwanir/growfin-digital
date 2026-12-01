import type { AnalyticsRange, TrafficSourceItem } from '@/features/analytics'
import type { LocaleTranslator } from '@/lib/i18n/messages'

export interface ActivityDateFormatter {
  dateTime: (value: Date, options?: { day?: 'numeric'; month?: 'short' }) => string
}

const ISO_DAY_BUCKET_REGEX = /^\d{4}-\d{2}-\d{2}$/
const HOUR_BUCKET_REGEX = /^\d{2}:\d{2}$/

export function formatActivityBucketLabel(
  bucketKey: string,
  range: AnalyticsRange,
  formatter: ActivityDateFormatter,
): string {
  if (range === 'today' || HOUR_BUCKET_REGEX.test(bucketKey)) {
    return bucketKey
  }

  if (ISO_DAY_BUCKET_REGEX.test(bucketKey)) {
    const parsed = new Date(`${bucketKey}T00:00:00+07:00`)
    if (!Number.isNaN(parsed.getTime())) {
      return formatter.dateTime(parsed, { day: 'numeric', month: 'short' })
    }
  }

  return bucketKey
}

export function resolveTrafficChannelLabel(
  item: Pick<TrafficSourceItem, 'channelKey' | 'isCanonicalGroup' | 'label'>,
  t: LocaleTranslator<'dashboard'>,
): string {
  if (!item.isCanonicalGroup) {
    return item.label
  }

  switch (item.channelKey) {
    case 'direct': {
      return t('overview.traffic.channels.direct')
    }
    case 'organic': {
      return t('overview.traffic.channels.organic')
    }
    case 'social': {
      return t('overview.traffic.channels.social')
    }
    case 'utm': {
      return t('overview.traffic.channels.utm')
    }
    case 'whatsapp': {
      return t('overview.traffic.channels.whatsapp')
    }
    default: {
      return item.label
    }
  }
}

export function formatSignedDelta(
  delta: number | null,
  formatAbsolute: (value: number) => string,
  unit = '%',
): string | null {
  if (delta === null || !Number.isFinite(delta)) {
    return null
  }
  const absFormatted = formatAbsolute(Math.abs(delta))
  if (delta > 0) {
    return `+${absFormatted}${unit}`
  }
  if (delta < 0) {
    return `-${absFormatted}${unit}`
  }
  return `${absFormatted}${unit}`
}

export function resolveDeltaTone(delta: number | null): string {
  if (delta === null || delta === 0) {
    return 'text-secondary'
  }
  return delta > 0 ? 'text-success-text' : 'text-danger-text'
}
