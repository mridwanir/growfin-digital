import type { AppLocale } from './locales'

import { getLocale, setRequestLocale } from 'next-intl/server'
import { cookies } from 'next/headers'

import { isSupportedLocale, NEXT_LOCALE_COOKIE, resolveSupportedLocale } from './locales'

import 'server-only'

export async function getPlatformRequestLocale(): Promise<AppLocale> {
  let cookieLocale: string | undefined
  try {
    const cookieStore = await cookies()
    cookieLocale = cookieStore.get(NEXT_LOCALE_COOKIE)?.value
  } catch {
    cookieLocale = undefined
  }
  const resolved = isSupportedLocale(cookieLocale)
    ? cookieLocale
    : resolveSupportedLocale(await getLocale())
  setRequestLocale(resolved)
  return resolved
}
