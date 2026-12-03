import type { FaqItem } from './components/faq-accordion'
import type { NavbarLabels } from './components/navbar'
import type { LocaleTranslator } from '@/lib/i18n/messages'

const LANDING_FAQ_KEYS = ['faq-1', 'faq-2', 'faq-3', 'faq-4', 'faq-5'] as const

const HELP_FAQ_ITEMS = [
  { id: 'help-faq-1', key: 'draftStatus' },
  { id: 'help-faq-2', key: 'whatsappButton' },
  { id: 'help-faq-3', key: 'customDomain' },
  { id: 'help-faq-4', key: 'analyticsPrivacy' },
] as const

export type FaqItemSource = 'help' | 'landing'

export function buildNavbarLabels(t: LocaleTranslator<'marketing'>): NavbarLabels {
  return {
    closeMenu: t('navbar.closeMenu'),
    faq: t('navbar.faq'),
    features: t('navbar.features'),
    help: t('navbar.help'),
    login: t('navbar.login'),
    menuDescription: t('navbar.menuDescription'),
    menuTitle: t('navbar.menuTitle'),
    openMenu: t('navbar.openMenu'),
    pricing: t('navbar.pricing'),
    register: t('navbar.register'),
    skipToContent: t('navbar.skipToContent'),
    themes: t('navbar.themes'),
  }
}

export function buildFaqItems(
  t: LocaleTranslator<'marketing'>,
  source: FaqItemSource = 'landing',
): FaqItem[] {
  if (source === 'help') {
    return HELP_FAQ_ITEMS.map(({ id, key }) => ({
      id,
      answer: t(`help.faqs.${key}.answer`),
      question: t(`help.faqs.${key}.question`),
    }))
  }

  return LANDING_FAQ_KEYS.map(id => ({
    id,
    answer: t(`faq.items.${id}.answer`),
    question: t(`faq.items.${id}.question`),
  }))
}
