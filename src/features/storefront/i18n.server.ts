import type { StorefrontChromeLabels } from './i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { getMessagesForLocale } from '@/lib/i18n/messages'

import 'server-only'

export function getStorefrontChromeLabels(
  locale?: AppLocale | string | null,
): StorefrontChromeLabels {
  const resolvedLocale = resolveSupportedLocale(locale)
  const storefront = getMessagesForLocale(resolvedLocale).storefront

  return {
    cart: {
      checkoutButton: storefront.cart.checkoutButton,
      closeButtonLabel: storefront.cart.closeButtonLabel,
      customerNameLabel: storefront.cart.customerNameLabel,
      customerNamePlaceholder: storefront.cart.customerNamePlaceholder,
      decreaseQuantityLabel: storefront.cart.decreaseQuantityLabel,
      deliveryAddressLabel: storefront.cart.deliveryAddressLabel,
      deliveryAddressPlaceholder: storefront.cart.deliveryAddressPlaceholder,
      emptyCta: storefront.cart.emptyCta,
      emptyDescription: storefront.cart.emptyDescription,
      emptyTitle: storefront.cart.emptyTitle,
      fulfillmentModeLabel: storefront.cart.fulfillmentModeLabel,
      increaseQuantityLabel: storefront.cart.increaseQuantityLabel,
      modes: { ...storefront.cart.modes },
      optionalBadge: storefront.cart.optionalBadge,
      orderTotalLabel: storefront.cart.orderTotalLabel,
      pickupPreferencesLabel: storefront.cart.pickupPreferencesLabel,
      pickupPreferencesPlaceholder: storefront.cart.pickupPreferencesPlaceholder,
      removeItemLabel: storefront.cart.removeItemLabel,
      tableNumberLabel: storefront.cart.tableNumberLabel,
      tableNumberPlaceholder: storefront.cart.tableNumberPlaceholder,
      title: storefront.cart.title,
    },
    catalog: {
      add: storefront.catalog.add,
      allCategory: storefront.catalog.allCategory,
      chooseOptions: storefront.catalog.chooseOptions,
      clearSearch: storefront.catalog.clearSearch,
      defaultTitle: storefront.catalog.defaultTitle,
      emptyAction: storefront.catalog.emptyAction,
      emptyDescription: storefront.catalog.emptyDescription,
      emptyTitle: storefront.catalog.emptyTitle,
      searchPlaceholder: storefront.catalog.searchPlaceholder,
    },
    customization: {
      addonsOptional: storefront.customization.addonsOptional,
      addToCart: storefront.customization.addToCart,
      closeButtonLabel: storefront.customization.closeButtonLabel,
      decreaseQuantityLabel: storefront.customization.decreaseQuantityLabel,
      galleryAlt: storefront.customization.galleryAlt,
      increaseQuantityLabel: storefront.customization.increaseQuantityLabel,
      notesOptional: storefront.customization.notesOptional,
      notesPlaceholder: storefront.customization.notesPlaceholder,
      subtotal: storefront.customization.subtotal,
    },
    expired: {
      dashboardCta: storefront.expired.dashboardCta,
      description: storefront.expired.description,
      fallbackBusinessName: storefront.expired.fallbackBusinessName,
      footerBrand: storefront.expired.footerBrand,
      heading: storefront.expired.heading,
      supportCta: storefront.expired.supportCta,
      supportWhatsAppGreeting: storefront.expired.supportWhatsAppGreeting,
    },
    footer: {
      contactTitle: storefront.footer.contactTitle,
      copyright: storefront.footer.copyright,
      defaultTitle: storefront.footer.defaultTitle,
      directionsLink: storefront.footer.directionsLink,
      navigation: { ...storefront.footer.navigation },
      navigationTitle: storefront.footer.navigationTitle,
      poweredBy: storefront.footer.poweredBy,
    },
    gallery: {
      badge: storefront.gallery.badge,
      defaultCaption: storefront.gallery.defaultCaption,
      defaultDescription: storefront.gallery.defaultDescription,
      defaultTitle: storefront.gallery.defaultTitle,
      photoAlt: storefront.gallery.photoAlt,
    },
    hero: {
      closed: storefront.hero.closed,
      defaultTitle: storefront.hero.defaultTitle,
      defaultWhatsAppGreeting: storefront.hero.defaultWhatsAppGreeting,
      openNow: storefront.hero.openNow,
      primaryButtonText: storefront.hero.primaryButtonText,
      whatsappButtonText: storefront.hero.whatsappButtonText,
    },
    mobileCartBar: {
      ariaLabel: storefront.mobileCartBar.ariaLabel,
      itemCount: storefront.mobileCartBar.itemCount,
      viewCart: storefront.mobileCartBar.viewCart,
    },
    operatingHours: {
      badge: storefront.operatingHours.badge,
      closed: storefront.operatingHours.closed,
      closedDay: storefront.operatingHours.closedDay,
      defaultDescription: storefront.operatingHours.defaultDescription,
      defaultTitle: storefront.operatingHours.defaultTitle,
      fullAddressLabel: storefront.operatingHours.fullAddressLabel,
      locationContactTitle: storefront.operatingHours.locationContactTitle,
      openInGoogleMaps: storefront.operatingHours.openInGoogleMaps,
      openNow: storefront.operatingHours.openNow,
      phoneLabel: storefront.operatingHours.phoneLabel,
      timezoneLabel: storefront.operatingHours.timezoneLabel,
      weeklyScheduleTitle: storefront.operatingHours.weeklyScheduleTitle,
      weekdays: [
        storefront.operatingHours.weekdays.monday,
        storefront.operatingHours.weekdays.tuesday,
        storefront.operatingHours.weekdays.wednesday,
        storefront.operatingHours.weekdays.thursday,
        storefront.operatingHours.weekdays.friday,
        storefront.operatingHours.weekdays.saturday,
        storefront.operatingHours.weekdays.sunday,
      ],
    },
    reviews: {
      badge: storefront.reviews.badge,
      defaultCustomerName: storefront.reviews.defaultCustomerName,
      defaultDescription: storefront.reviews.defaultDescription,
      defaultTitle: storefront.reviews.defaultTitle,
      googleMapsLink: storefront.reviews.googleMapsLink,
    },
    watermark: {
      asideLabel: storefront.watermark.asideLabel,
      createFreeCta: storefront.watermark.createFreeCta,
      linkLabel: storefront.watermark.linkLabel,
      madeWith: storefront.watermark.madeWith,
    },
  }
}
