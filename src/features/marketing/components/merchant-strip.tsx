import type { LucideIcon } from 'lucide-react'

import type { BusinessType } from '@/db/schema/auth'
import type { AppLocale } from '@/lib/i18n/locales'

import { Building2, ShoppingBag, Sparkles, Utensils, Wrench } from 'lucide-react'
import { getTranslations } from 'next-intl/server'

import { BUSINESS_TYPE_GROUPS } from '@/lib/config/business-types'

export interface MerchantStripProps {
  locale: AppLocale
}

const BUSINESS_TYPE_ICONS: Record<BusinessType, LucideIcon> = {
  beauty_wellness: Sparkles,
  fnb: Utensils,
  hospitality: Building2,
  retail: ShoppingBag,
  services: Wrench,
}

export async function MerchantStrip({ locale }: MerchantStripProps) {
  const t = await getTranslations({ locale, namespace: 'marketing' })

  return (
    <section className="bg-card border-separator desktop:px-24 border-y px-4 py-9 md:px-8">
      <div className="max-w-content mx-auto flex flex-col items-center gap-5">
        <p className="text-ui text-secondary text-center font-medium">
          {t('merchantStrip.caption')}
        </p>
        <ul className="flex flex-wrap items-center justify-center gap-3 md:gap-4">
          {BUSINESS_TYPE_GROUPS.map(group => {
            const Icon = BUSINESS_TYPE_ICONS[group.id]
            return (
              <li
                key={group.id}
                className="border-subtle bg-page text-ui text-primary inline-flex items-center gap-2 rounded-full border px-4 py-2 font-medium"
              >
                <Icon aria-hidden="true" className="text-accent-text size-4 shrink-0" />
                <span>{t(`merchantStrip.businessTypes.${group.id}`)}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
