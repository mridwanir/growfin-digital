import { hasLocale } from 'next-intl'
import { getRequestConfig } from 'next-intl/server'

import { getMessagesForLocale } from '@/lib/i18n/messages'

import { routing } from './routing'

async function readRootLocale(): Promise<string | undefined> {
  try {
    // Dynamic import required: next/root-params throws outside the Next.js compiler (Server Actions, Route Handlers, Node tests).
    const rootParams = (await import('next/root-params')) as {
      locale?: () => Promise<string | undefined>
    }
    return await rootParams.locale?.()
  } catch {
    return undefined
  }
}

export default getRequestConfig(async ({ locale: explicitLocale, requestLocale }) => {
  let candidate: unknown = explicitLocale

  if (!candidate) {
    try {
      candidate = await requestLocale
    } catch {
      candidate = undefined
    }
  }

  if (!candidate) {
    candidate = await readRootLocale()
  }

  const locale = hasLocale(routing.locales, candidate) ? candidate : routing.defaultLocale

  return {
    locale,
    messages: getMessagesForLocale(locale),
    timeZone: 'Asia/Jakarta',
  }
})
