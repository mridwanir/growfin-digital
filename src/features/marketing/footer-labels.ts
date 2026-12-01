import type { FooterLabels } from './components/footer'
import type { LocaleTranslator } from '@/lib/i18n/messages'

export function buildFooterLabels(t: LocaleTranslator<'marketing'>): FooterLabels {
  return {
    contactEmail: t('footer.contactEmail'),
    contactWhatsApp: t('footer.contactWhatsApp'),
    copyright: t('footer.copyright'),
    legalColumn: t('footer.legalColumn'),
    localeLabel: t('footer.localeLabel'),
    pageColumn: t('footer.pageColumn'),
    platformColumn: t('footer.platformColumn'),
    tagline: t('footer.tagline'),
    links: {
      editor: t('footer.links.editor'),
      emailSupport: t('footer.links.emailSupport'),
      faq: t('footer.links.faq'),
      features: t('footer.links.features'),
      googleMaps: t('footer.links.googleMaps'),
      help: t('footer.links.help'),
      login: t('footer.links.login'),
      pricing: t('footer.links.pricing'),
      privacy: t('footer.links.privacy'),
      register: t('footer.links.register'),
      terms: t('footer.links.terms'),
      themes: t('footer.links.themes'),
      whatsappSupport: t('footer.links.whatsappSupport'),
    },
  }
}
