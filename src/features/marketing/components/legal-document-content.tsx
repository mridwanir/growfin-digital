import type { LegalDocumentType } from './legal-page-shell'
import type { AppLocale } from '@/lib/i18n/locales'

import { getTranslations } from 'next-intl/server'

const TERMS_SECTION_KEYS = [
  'platformScope',
  'merchantResponsibility',
  'zeroCommission',
  'domainsAndRenewals',
  'midtransBilling',
  'suspensionRules',
  'governingLaw',
] as const

const PRIVACY_SECTION_KEYS = [
  'accountData',
  'googleMapsLookup',
  'catalogStorage',
  'visitorHashAnalytics',
  'dataRightsAndContact',
] as const

export interface LegalDocumentContentProps {
  document: LegalDocumentType
  locale: AppLocale
}

export async function LegalDocumentContent({ document, locale }: LegalDocumentContentProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })
  const intro = t(`${document}.intro`)
  const sections =
    document === 'terms'
      ? TERMS_SECTION_KEYS.map(key => ({
          id: `terms-${key}`,
          body: t(`terms.sections.${key}.body`),
          title: t(`terms.sections.${key}.title`),
        }))
      : PRIVACY_SECTION_KEYS.map(key => ({
          id: `privacy-${key}`,
          body: t(`privacy.sections.${key}.body`),
          title: t(`privacy.sections.${key}.title`),
        }))

  return (
    <div className="flex flex-col gap-8">
      <p className="text-primary text-base text-pretty">{intro}</p>

      {sections.map(section => (
        <section key={section.id} aria-labelledby={section.id} className="flex flex-col gap-2">
          <h2
            className="font-heading text-h3 text-primary font-semibold text-balance"
            id={section.id}
          >
            {section.title}
          </h2>
          <p className="text-body text-pretty">{section.body}</p>
        </section>
      ))}
    </div>
  )
}
