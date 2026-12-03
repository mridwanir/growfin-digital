import type { _Translator } from 'use-intl/core'

import type { AppLocale } from './locales'

import { createTranslator } from 'use-intl/core'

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

import 'server-only'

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
export type StrictAppMessages = typeof idMessages
export type AppNamespace = keyof StrictAppMessages

type DeepStringMessages<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends number
      ? number
      : T[K] extends readonly (infer Item)[]
        ? readonly DeepStringMessages<Item>[]
        : DeepStringMessages<T[K]>
}

export type AppMessages = StrictAppMessages

const validatedEnMessages: DeepStringMessages<StrictAppMessages> = enMessages
const enMessagesAsStrict: StrictAppMessages = validatedEnMessages as StrictAppMessages

type TranslatorNamespaceTag<Namespace extends AppNamespace> = [Namespace] extends [never]
  ? 'root'
  : Namespace

export type LocaleTranslator<Namespace extends AppNamespace = never> = _Translator<
  StrictAppMessages,
  Namespace
> & {
  readonly __namespace?: TranslatorNamespaceTag<Namespace>
}

export function getMessagesForLocale(locale: AppLocale): StrictAppMessages {
  return locale === 'en' ? enMessagesAsStrict : idMessages
}

export function createLocaleTranslator(locale: AppLocale): LocaleTranslator
export function createLocaleTranslator<const Namespace extends AppNamespace>(
  locale: AppLocale,
  namespace: Namespace,
): LocaleTranslator<Namespace>
export function createLocaleTranslator<const Namespace extends AppNamespace = never>(
  locale: AppLocale,
  namespace?: Namespace,
) {
  const translator = createTranslator({
    locale,
    messages: getMessagesForLocale(locale),
    namespace,
  })
  const tag = (namespace ?? 'root') as TranslatorNamespaceTag<Namespace>
  return Object.assign(translator, { __namespace: tag })
}

declare module 'use-intl' {
  interface AppConfig {
    Locale: AppLocale
    Messages: StrictAppMessages
  }
}
