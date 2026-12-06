import type { IndonesianTimeZone } from '@/lib/i18n/timezone'

import crypto from 'node:crypto'

import { env } from '@/lib/env'
import {
  DEFAULT_TIME_ZONE,
  formatDateStampInTimeZone,
  resolveIndonesianTimeZone,
} from '@/lib/i18n/timezone'

import 'server-only'

export function computeVisitorHash(
  ip: string,
  userAgent: string,
  tenantId: string,
  timeZone: IndonesianTimeZone | string | null = DEFAULT_TIME_ZONE,
  now: Date = new Date(),
): string {
  const dateStr = formatDateStampInTimeZone(now, resolveIndonesianTimeZone(timeZone))
  const dailySalt = crypto
    .createHmac('sha256', env.ANALYTICS_HASH_SECRET)
    .update(dateStr)
    .digest('hex')
  return crypto
    .createHash('sha256')
    .update(`${ip}${userAgent}${tenantId}${dailySalt}`)
    .digest('hex')
}
