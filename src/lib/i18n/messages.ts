import type { _Translator } from 'next-intl'

import type { AppLocale } from './locales'

import { createTranslator } from 'next-intl'

import enAuth from './messages/en/auth.json'
import enBilling from './messages/en/billing.json'
import enCatalog from './messages/en/catalog.json'
import enCommon from './messages/en/common.json'
import enDashboard from './messages/en/dashboard.json'
import enEditor from './messages/en/editor.json'
import enMarketing from './messages/en/marketing.json'
import enStorefront from './messages/en/storefront.json'
import idAuth from './messages/id/auth.json'
import idBilling from './messages/id/billing.json'
import idCatalog from './messages/id/catalog.json'
import idCommon from './messages/id/common.json'
import idDashboard from './messages/id/dashboard.json'
import idEditor from './messages/id/editor.json'
import idMarketing from './messages/id/marketing.json'
import idStorefront from './messages/id/storefront.json'

export type { AppLocale } from './locales'

export const idMessages = {
  auth: idAuth,
  billing: idBilling,
  catalog: idCatalog,
  common: idCommon,
  dashboard: idDashboard,
  editor: idEditor,
  marketing: idMarketing,
  storefront: idStorefront,
} as const

export const enMessages = {
  auth: enAuth,
  billing: enBilling,
  catalog: enCatalog,
  common: enCommon,
  dashboard: enDashboard,
  editor: enEditor,
  marketing: enMarketing,
  storefront: enStorefront,
} as const
export type AppMessages = typeof idMessages
export type AppNamespace = keyof AppMessages

type DeepStringMessages<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : DeepStringMessages<T[K]>
}

const validatedEnMessages: DeepStringMessages<AppMessages> = enMessages

export type LocaleTranslator<Namespace extends AppNamespace = never> = _Translator<
  AppMessages,
  Namespace
>

export function getMessagesForLocale(locale: AppLocale): AppMessages {
  return locale === 'en' ? (validatedEnMessages as AppMessages) : idMessages
}

export function createLocaleTranslator<const Namespace extends AppNamespace = never>(
  locale: AppLocale,
  namespace?: Namespace,
) {
  return createTranslator<AppMessages, Namespace>({
    locale,
    messages: getMessagesForLocale(locale),
    namespace,
  })
}

declare module 'next-intl' {
  interface AppConfig {
    Locale: AppLocale
    Messages: AppMessages
  }
}
