import type { TransactionIntent } from '@/db/schema/auth'

import idStorefront from '@/lib/i18n/messages/id/storefront.json'

export interface StorefrontHeaderNavLabels {
  closed: string
  openMenuLabel: string
  openNow: string
  searchPlaceholder: string
  trayLabel: string
}

export interface StorefrontFeaturedCategoriesLabels {
  browseLabel: string
  defaultTitle: string
}

export interface StorefrontStoryLabels {
  defaultEyebrow: string
  defaultTitle: string
}

export interface StorefrontWhatsAppButtonLabels {
  defaultGreeting: string
  defaultLabel: string
}

export interface StorefrontHeroLabels {
  closed: string
  defaultTitle: string
  defaultWhatsAppGreeting: string
  openNow: string
  primaryButtonText: string
  whatsappButtonText: string
}

export interface StorefrontCatalogLabels {
  add: string
  allCategory: string
  categoryFilterAriaLabel: string
  chooseOptions: string
  clearSearch: string
  defaultTitle: string
  emptyAction: string
  emptyDescription: string
  emptyTitle: string
  searchPlaceholder: string
}

export interface StorefrontGalleryLabels {
  badge: string
  defaultCaption: string
  defaultDescription: string
  defaultTitle: string
  photoAlt: string
}

export interface StorefrontReviewsLabels {
  badge: string
  defaultCustomerName: string
  defaultDescription: string
  defaultTitle: string
  emptyMessage: string
  googleMapsLink: string
}

export interface StorefrontOperatingHoursLabels {
  badge: string
  closed: string
  closedDay: string
  defaultDescription: string
  defaultTitle: string
  fullAddressLabel: string
  locationContactTitle: string
  openInGoogleMaps: string
  openNow: string
  phoneLabel: string
  timezoneLabel: string
  weekdays: readonly [string, string, string, string, string, string, string]
  weeklyScheduleTitle: string
}

export interface StorefrontFooterLabels {
  contactTitle: string
  copyright: string
  defaultTitle: string
  directionsLink: string
  navigation: {
    catalog: string
    gallery: string
    home: string
    operatingHours: string
    reviews: string
  }
  navigationTitle: string
  poweredBy: string
}

export interface StorefrontWatermarkLabels {
  asideLabel: string
  createFreeCta: string
  linkLabel: string
  madeWith: string
}

export interface StorefrontExpiredLabels {
  dashboardCta: string
  description: string
  fallbackBusinessName: string
  footerBrand: string
  heading: string
  supportCta: string
  supportWhatsAppGreeting: string
}

export interface StorefrontCartLabels {
  checkoutButton: string
  closeButtonLabel: string
  customerNameLabel: string
  customerNamePlaceholder: string
  decreaseQuantityLabel: string
  deliveryAddressLabel: string
  deliveryAddressPlaceholder: string
  emptyCta: string
  emptyDescription: string
  emptyTitle: string
  fulfillmentModeLabel: string
  increaseQuantityLabel: string
  invalidWhatsAppNotice: string
  modes: {
    DELIVERY: string
    DINE_IN: string
    PICKUP: string
    TAKEAWAY: string
  }
  optionalBadge: string
  orderTotalLabel: string
  pickupPreferencesLabel: string
  pickupPreferencesPlaceholder: string
  removeItemLabel: string
  tableNumberLabel: string
  tableNumberPlaceholder: string
  title: string
}

export interface StorefrontCustomizationLabels {
  addToCart: string
  addonsOptional: string
  closeButtonLabel: string
  decreaseQuantityLabel: string
  galleryAlt: string
  increaseQuantityLabel: string
  notesOptional: string
  notesPlaceholder: string
  subtotal: string
}

export interface StorefrontMobileCartBarLabels {
  ariaLabel: string
  itemCount: string
  viewCart: string
}

export interface StorefrontFloatingSafetyTriggerLabels {
  ariaLabel: string
  itemCount: string
  openLabel: string
}

export interface StorefrontIntakeLabels {
  checkInOrDateLabel: string
  checkInOrDatePlaceholder: string
  companyOrProjectLabel: string
  companyOrProjectPlaceholder: string
  guestCountLabel: string
  guestCountPlaceholder: string
  notesLabel: string
  notesPlaceholder: string
  preferredDateLabel: string
  preferredTimeLabel: string
}

export interface StorefrontIntentCopy {
  actionLabel: string
  customizeActionLabel: string
  emptyCta: string
  emptyDescription: string
  emptyTitle: string
  sheetTitle: string
  submitButton: string
  trayLabel: string
}

export type StorefrontIntentsLabels = Record<TransactionIntent, StorefrontIntentCopy>

export interface StorefrontWhatsAppIntentsLabels {
  appointment_booking: {
    detailsHeading: string
    greeting: string
    notesLabel: string
    preferredDateLabel: string
    preferredTimeLabel: string
  }
  inquiry_quote: {
    companyOrProjectLabel: string
    detailsHeading: string
    greeting: string
    notesLabel: string
  }
  reservation: {
    checkInOrDateLabel: string
    detailsHeading: string
    greeting: string
    guestCountLabel: string
    notesLabel: string
  }
}

export interface StorefrontValidationLabels {
  addressMinLength: string
  checkInOrDateRequired: string
  companyOrProjectRequired: string
  customerNameRequired: string
  guestCountMin: string
  preferredDateRequired: string
  preferredTimeRequired: string
  tableNumberRequired: string
}

export interface StorefrontWhatsAppLabels {
  addonsLabel: string
  addressLabel: string
  customerHeading: string
  customerNameLabel: string
  greeting: string
  modeLabel: string
  modes: {
    DELIVERY: string
    DINE_IN: string
    PICKUP: string
    TAKEAWAY: string
  }
  notesLabel: string
  preferencesLabel: string
  subtotalLabel: string
  tableNumberLabel: string
  totalLabel: string
  variantsLabel: string
}

export interface StorefrontChromeLabels {
  cart: StorefrontCartLabels
  catalog: StorefrontCatalogLabels
  customization: StorefrontCustomizationLabels
  expired: StorefrontExpiredLabels
  featuredCategories: StorefrontFeaturedCategoriesLabels
  floatingSafetyTrigger: StorefrontFloatingSafetyTriggerLabels
  footer: StorefrontFooterLabels
  gallery: StorefrontGalleryLabels
  headerNav: StorefrontHeaderNavLabels
  intake: StorefrontIntakeLabels
  intents: StorefrontIntentsLabels
  hero: StorefrontHeroLabels
  mobileCartBar: StorefrontMobileCartBarLabels
  operatingHours: StorefrontOperatingHoursLabels
  reviews: StorefrontReviewsLabels
  story: StorefrontStoryLabels
  validation: StorefrontValidationLabels
  watermark: StorefrontWatermarkLabels
  whatsapp: StorefrontWhatsAppLabels
  whatsappButton: StorefrontWhatsAppButtonLabels
  whatsappIntents: StorefrontWhatsAppIntentsLabels
}

export function formatChromeTemplate(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in values ? String(values[key]) : `{${key}}`,
  )
}

export interface StorefrontCatalogMessages {
  readonly cart: StorefrontCartLabels
  readonly catalog: StorefrontCatalogLabels
  readonly customization: StorefrontCustomizationLabels
  readonly expired: StorefrontExpiredLabels
  readonly featuredCategories: StorefrontFeaturedCategoriesLabels
  readonly floatingSafetyTrigger: StorefrontFloatingSafetyTriggerLabels
  readonly footer: StorefrontFooterLabels
  readonly gallery: StorefrontGalleryLabels
  readonly headerNav: StorefrontHeaderNavLabels
  readonly hero: StorefrontHeroLabels
  readonly intake: StorefrontIntakeLabels
  readonly intents: StorefrontIntentsLabels
  readonly mobileCartBar: StorefrontMobileCartBarLabels
  readonly operatingHours: Omit<StorefrontOperatingHoursLabels, 'weekdays'> & {
    readonly weekdays: {
      readonly friday: string
      readonly monday: string
      readonly saturday: string
      readonly sunday: string
      readonly thursday: string
      readonly tuesday: string
      readonly wednesday: string
    }
  }
  readonly reviews: StorefrontReviewsLabels
  readonly story: StorefrontStoryLabels
  readonly validation: StorefrontValidationLabels
  readonly watermark: StorefrontWatermarkLabels
  readonly whatsapp: StorefrontWhatsAppLabels
  readonly whatsappIntents: StorefrontWhatsAppIntentsLabels
  readonly whatsappButton: StorefrontWhatsAppButtonLabels
}

export function mapStorefrontMessagesToChromeLabels(
  storefront: StorefrontCatalogMessages,
): StorefrontChromeLabels {
  return {
    catalog: { ...storefront.catalog },
    customization: { ...storefront.customization },
    expired: { ...storefront.expired },
    featuredCategories: { ...storefront.featuredCategories },
    floatingSafetyTrigger: { ...storefront.floatingSafetyTrigger },
    gallery: { ...storefront.gallery },
    headerNav: { ...storefront.headerNav },
    hero: { ...storefront.hero },
    intake: { ...storefront.intake },
    mobileCartBar: { ...storefront.mobileCartBar },
    reviews: { ...storefront.reviews },
    story: { ...storefront.story },
    validation: { ...storefront.validation },
    watermark: { ...storefront.watermark },
    whatsappButton: { ...storefront.whatsappButton },
    cart: {
      ...storefront.cart,
      modes: { ...storefront.cart.modes },
    },
    footer: {
      ...storefront.footer,
      navigation: { ...storefront.footer.navigation },
    },
    intents: {
      appointment_booking: { ...storefront.intents.appointment_booking },
      direct_order: { ...storefront.intents.direct_order },
      inquiry_quote: { ...storefront.intents.inquiry_quote },
      reservation: { ...storefront.intents.reservation },
    },
    operatingHours: {
      ...storefront.operatingHours,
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
    whatsapp: {
      ...storefront.whatsapp,
      modes: { ...storefront.whatsapp.modes },
    },
    whatsappIntents: {
      appointment_booking: { ...storefront.whatsappIntents.appointment_booking },
      inquiry_quote: { ...storefront.whatsappIntents.inquiry_quote },
      reservation: { ...storefront.whatsappIntents.reservation },
    },
  }
}

export const DEFAULT_CHROME_LABELS: StorefrontChromeLabels =
  mapStorefrontMessagesToChromeLabels(idStorefront)
export const DEFAULT_HEADER_NAV_LABELS: StorefrontHeaderNavLabels = DEFAULT_CHROME_LABELS.headerNav
export const DEFAULT_STORY_LABELS: StorefrontStoryLabels = DEFAULT_CHROME_LABELS.story
export const DEFAULT_WHATSAPP_BUTTON_LABELS: StorefrontWhatsAppButtonLabels =
  DEFAULT_CHROME_LABELS.whatsappButton
export const DEFAULT_HERO_LABELS: StorefrontHeroLabels = DEFAULT_CHROME_LABELS.hero
export const DEFAULT_CATALOG_LABELS: StorefrontCatalogLabels = DEFAULT_CHROME_LABELS.catalog
export const DEFAULT_GALLERY_LABELS: StorefrontGalleryLabels = DEFAULT_CHROME_LABELS.gallery
export const DEFAULT_REVIEWS_LABELS: StorefrontReviewsLabels = DEFAULT_CHROME_LABELS.reviews
export const DEFAULT_OPERATING_HOURS_LABELS: StorefrontOperatingHoursLabels =
  DEFAULT_CHROME_LABELS.operatingHours
export const DEFAULT_FOOTER_LABELS: StorefrontFooterLabels = DEFAULT_CHROME_LABELS.footer
export const DEFAULT_WATERMARK_LABELS: StorefrontWatermarkLabels = DEFAULT_CHROME_LABELS.watermark
export const DEFAULT_EXPIRED_LABELS: StorefrontExpiredLabels = DEFAULT_CHROME_LABELS.expired
export const DEFAULT_CART_LABELS: StorefrontCartLabels = DEFAULT_CHROME_LABELS.cart
export const DEFAULT_CUSTOMIZATION_LABELS: StorefrontCustomizationLabels =
  DEFAULT_CHROME_LABELS.customization
export const DEFAULT_MOBILE_CART_BAR_LABELS: StorefrontMobileCartBarLabels =
  DEFAULT_CHROME_LABELS.mobileCartBar
export const DEFAULT_FLOATING_SAFETY_TRIGGER_LABELS: StorefrontFloatingSafetyTriggerLabels =
  DEFAULT_CHROME_LABELS.floatingSafetyTrigger
export const DEFAULT_VALIDATION_LABELS: StorefrontValidationLabels =
  DEFAULT_CHROME_LABELS.validation
export const DEFAULT_WHATSAPP_LABELS: StorefrontWhatsAppLabels = DEFAULT_CHROME_LABELS.whatsapp
export const DEFAULT_INTAKE_LABELS: StorefrontIntakeLabels = DEFAULT_CHROME_LABELS.intake
export const DEFAULT_INTENTS_LABELS: StorefrontIntentsLabels = DEFAULT_CHROME_LABELS.intents
export const DEFAULT_WHATSAPP_INTENTS_LABELS: StorefrontWhatsAppIntentsLabels =
  DEFAULT_CHROME_LABELS.whatsappIntents

export type StorefrontIntentChromeLabels = Pick<
  StorefrontChromeLabels,
  | 'cart'
  | 'customization'
  | 'floatingSafetyTrigger'
  | 'intake'
  | 'intents'
  | 'validation'
  | 'whatsapp'
  | 'whatsappIntents'
>

export function pickStorefrontIntentChrome(
  chrome: StorefrontChromeLabels,
): StorefrontIntentChromeLabels {
  return {
    cart: chrome.cart,
    customization: chrome.customization,
    floatingSafetyTrigger: chrome.floatingSafetyTrigger,
    intake: chrome.intake,
    intents: chrome.intents,
    validation: chrome.validation,
    whatsapp: chrome.whatsapp,
    whatsappIntents: chrome.whatsappIntents,
  }
}

export function mergeStorefrontChromeLabels(
  chrome?: Partial<StorefrontChromeLabels>,
  baseChrome: StorefrontChromeLabels = DEFAULT_CHROME_LABELS,
): StorefrontChromeLabels {
  if (!chrome) {
    return baseChrome
  }

  return {
    ...baseChrome,
    ...chrome,
    catalog: { ...baseChrome.catalog, ...chrome.catalog },
    customization: { ...baseChrome.customization, ...chrome.customization },
    expired: { ...baseChrome.expired, ...chrome.expired },
    featuredCategories: { ...baseChrome.featuredCategories, ...chrome.featuredCategories },
    floatingSafetyTrigger: { ...baseChrome.floatingSafetyTrigger, ...chrome.floatingSafetyTrigger },
    gallery: { ...baseChrome.gallery, ...chrome.gallery },
    headerNav: { ...baseChrome.headerNav, ...chrome.headerNav },
    hero: { ...baseChrome.hero, ...chrome.hero },
    intake: { ...baseChrome.intake, ...chrome.intake },
    mobileCartBar: { ...baseChrome.mobileCartBar, ...chrome.mobileCartBar },
    reviews: { ...baseChrome.reviews, ...chrome.reviews },
    story: { ...baseChrome.story, ...chrome.story },
    validation: { ...baseChrome.validation, ...chrome.validation },
    watermark: { ...baseChrome.watermark, ...chrome.watermark },
    whatsappButton: { ...baseChrome.whatsappButton, ...chrome.whatsappButton },
    cart: {
      ...baseChrome.cart,
      ...chrome.cart,
      modes: { ...baseChrome.cart.modes, ...chrome.cart?.modes },
    },
    footer: {
      ...baseChrome.footer,
      ...chrome.footer,
      navigation: { ...baseChrome.footer.navigation, ...chrome.footer?.navigation },
    },
    intents: {
      appointment_booking: {
        ...baseChrome.intents.appointment_booking,
        ...chrome.intents?.appointment_booking,
      },
      direct_order: {
        ...baseChrome.intents.direct_order,
        ...chrome.intents?.direct_order,
      },
      inquiry_quote: {
        ...baseChrome.intents.inquiry_quote,
        ...chrome.intents?.inquiry_quote,
      },
      reservation: {
        ...baseChrome.intents.reservation,
        ...chrome.intents?.reservation,
      },
    },
    whatsapp: {
      ...baseChrome.whatsapp,
      ...chrome.whatsapp,
      modes: { ...baseChrome.whatsapp.modes, ...chrome.whatsapp?.modes },
    },
    whatsappIntents: {
      appointment_booking: {
        ...baseChrome.whatsappIntents.appointment_booking,
        ...chrome.whatsappIntents?.appointment_booking,
      },
      inquiry_quote: {
        ...baseChrome.whatsappIntents.inquiry_quote,
        ...chrome.whatsappIntents?.inquiry_quote,
      },
      reservation: {
        ...baseChrome.whatsappIntents.reservation,
        ...chrome.whatsappIntents?.reservation,
      },
    },
  }
}
