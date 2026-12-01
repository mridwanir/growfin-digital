import type { Acquisition } from './types'

export interface NormalizedAcquisitionChannel {
  channelKey: string
  isCanonicalGroup: boolean
  label: string
}

const DIRECT_CHANNEL: NormalizedAcquisitionChannel = {
  channelKey: 'direct',
  isCanonicalGroup: true,
  label: 'Direct & Bookmarks',
}

const UTM_CHANNEL: NormalizedAcquisitionChannel = {
  channelKey: 'utm',
  isCanonicalGroup: true,
  label: 'UTM Campaigns',
}

const WHATSAPP_CHANNEL: NormalizedAcquisitionChannel = {
  channelKey: 'whatsapp',
  isCanonicalGroup: true,
  label: 'WhatsApp & Referral',
}

const SOCIAL_CHANNEL: NormalizedAcquisitionChannel = {
  channelKey: 'social',
  isCanonicalGroup: true,
  label: 'Social Media',
}

const ORGANIC_CHANNEL: NormalizedAcquisitionChannel = {
  channelKey: 'organic',
  isCanonicalGroup: true,
  label: 'Organic Search',
}

const SOCIAL_EXACT_TOKENS: Record<string, true> = {
  facebook: true,
  fb: true,
  'fb.com': true,
  'fb.me': true,
  'instagr.am': true,
  instagram: true,
  'l.facebook.com': true,
  'l.instagram.com': true,
  linkedin: true,
  'linkedin.com': true,
  'lm.facebook.com': true,
  'lnkd.in': true,
  'm.facebook.com': true,
  't.co': true,
  threads: true,
  'threads.net': true,
  tiktok: true,
  twitter: true,
  x: true,
  'x.com': true,
  'youtu.be': true,
  youtube: true,
}

const SOCIAL_HOST_PATTERN =
  /(?:^|\.)(?:instagram\.com|instagr\.am|tiktok\.com|facebook\.com|fb\.com|fb\.me|threads\.net|threads\.com|twitter\.com|x\.com|t\.co|youtube\.com|youtu\.be|linkedin\.com|lnkd\.in)$|(?:^|\.)(?:instagram|tiktok|facebook|threads|twitter|youtube|linkedin)\./

const ORGANIC_EXACT_TOKENS: Record<string, true> = {
  bing: true,
  duckduckgo: true,
  google: true,
  yahoo: true,
  yandex: true,
}

const ORGANIC_HOST_PATTERN = /(?:^|\.)(?:google|bing|duckduckgo|yahoo|yandex)\./
const WHATSAPP_HOST_PATTERN = /(?:^|\.)(?:wa\.me|whatsapp\.com|whatsapp\.net)$|(?:^|\.)whatsapp\./

const VALID_HOSTNAME_PATTERN =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*$/

function extractHostname(value?: string): string | null {
  const trimmed = value?.trim().toLowerCase()
  if (!trimmed) {
    return null
  }

  try {
    const candidateUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
    const hostname = new URL(candidateUrl).hostname.toLowerCase().replace(/^www\./, '')
    if (!hostname || !VALID_HOSTNAME_PATTERN.test(hostname)) {
      return null
    }
    return hostname
  } catch {
    return null
  }
}

function matchesWhatsApp(token: string, host: string | null): boolean {
  if (token === 'whatsapp' || token === 'wa.me') {
    return true
  }
  return host !== null && WHATSAPP_HOST_PATTERN.test(host)
}

function matchesSocial(token: string, host: string | null): boolean {
  if (Object.hasOwn(SOCIAL_EXACT_TOKENS, token)) {
    return true
  }
  return (
    host !== null && (Object.hasOwn(SOCIAL_EXACT_TOKENS, host) || SOCIAL_HOST_PATTERN.test(host))
  )
}

function matchesOrganic(token: string, host: string | null): boolean {
  if (Object.hasOwn(ORGANIC_EXACT_TOKENS, token)) {
    return true
  }
  return host !== null && ORGANIC_HOST_PATTERN.test(host)
}
export function normalizeAcquisitionChannel(
  acquisition: Acquisition | null | undefined,
): NormalizedAcquisitionChannel {
  if (!acquisition) {
    return DIRECT_CHANNEL
  }

  const campaign = acquisition.campaign?.trim() ?? ''
  const medium = acquisition.medium?.trim() ?? ''
  const rawSource = acquisition.source?.trim().toLowerCase() ?? ''
  const rawReferrer = acquisition.referrer?.trim().toLowerCase() ?? ''

  if (!campaign && !medium && !rawSource && !rawReferrer) {
    return DIRECT_CHANNEL
  }

  if (campaign.length > 0) {
    return UTM_CHANNEL
  }

  const sourceHost = extractHostname(rawSource)
  const referrerHost = extractHostname(rawReferrer)

  if (matchesWhatsApp(rawSource, sourceHost) || matchesWhatsApp(rawReferrer, referrerHost)) {
    return WHATSAPP_CHANNEL
  }

  if (matchesSocial(rawSource, sourceHost) || matchesSocial(rawReferrer, referrerHost)) {
    return SOCIAL_CHANNEL
  }

  if (matchesOrganic(rawSource, sourceHost) || matchesOrganic(rawReferrer, referrerHost)) {
    return ORGANIC_CHANNEL
  }

  const fallbackHost = sourceHost ?? referrerHost
  if (fallbackHost) {
    return {
      channelKey: fallbackHost,
      isCanonicalGroup: false,
      label: fallbackHost,
    }
  }

  return DIRECT_CHANNEL
}
