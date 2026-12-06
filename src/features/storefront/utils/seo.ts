import type { Metadata } from 'next'

import type { BusinessType, GooglePlaceTypesPayload, Tenant } from '@/db/schema/auth'
import type { StorefrontBlock, StorefrontConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'
import type { OperatingHours, Weekday } from '@/lib/schemas/operating-hours'
import type { OperatingHoursBlockContent } from '@/lib/schemas/storefront'

import { findBusinessPreset } from '@/lib/config/business-types'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'
import { resolveTenantLocale, toOpenGraphLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import {
  HeroBlockContentSchema,
  OperatingHoursBlockContentSchema,
  StorefrontFooterContentSchema,
} from '@/lib/schemas/storefront'

export interface LocalBusinessTypeInput {
  businessType?: BusinessType | null
  category?: string | null
  googlePlaceTypes?: GooglePlaceTypesPayload | null
}

const BUSINESS_TYPE_DEFAULT_SCHEMA_ORG: Record<BusinessType, string> = {
  beauty_wellness: 'HealthAndBeautyBusiness',
  fnb: 'FoodEstablishment',
  hospitality: 'LodgingBusiness',
  retail: 'Store',
  services: 'LocalBusiness',
}

const REFINABLE_PRESET_SCHEMA_ORG_TYPES: Record<string, true> = {
  AutoRepair: true,
  Bakery: true,
  BarOrPub: true,
  EventVenue: true,
  ExerciseGym: true,
  FoodEstablishment: true,
  LocalBusiness: true,
  LodgingBusiness: true,
  MedicalClinic: true,
  ProfessionalService: true,
  Restaurant: true,
  Store: true,
}

const UMBRELLA_SCHEMA_ORG_TYPES: Record<string, true> = {
  FoodEstablishment: true,
  LocalBusiness: true,
  LodgingBusiness: true,
  Restaurant: true,
  Store: true,
}

const GOOGLE_PLACE_TO_SCHEMA_ORG: Record<string, string> = {
  accounting: 'AccountingService',
  amusement_park: 'AmusementPark',
  art_gallery: 'ArtGallery',
  auto_parts_store: 'AutoPartsStore',
  bagel_shop: 'Bakery',
  bakery: 'Bakery',
  banquet_hall: 'EventVenue',
  bar: 'BarOrPub',
  barber_shop: 'HairSalon',
  beautician: 'BeautySalon',
  beauty_salon: 'BeautySalon',
  bed_and_breakfast: 'BedAndBreakfast',
  bicycle_store: 'BikeStore',
  bistro: 'Restaurant',
  book_store: 'BookStore',
  bowling_alley: 'BowlingAlley',
  brewery: 'Brewery',
  brewpub: 'BarOrPub',
  buffet_restaurant: 'Restaurant',
  building_materials_store: 'HardwareStore',
  cafe: 'CafeOrCoffeeShop',
  cake_shop: 'Bakery',
  campground: 'Campground',
  car_dealer: 'AutoDealer',
  car_rental: 'AutoRental',
  car_repair: 'AutoRepair',
  car_wash: 'AutoWash',
  cat_cafe: 'CafeOrCoffeeShop',
  catering_service: 'FoodEstablishment',
  child_care_agency: 'ChildCare',
  clothing_store: 'ClothingStore',
  cocktail_bar: 'BarOrPub',
  coffee_roastery: 'CafeOrCoffeeShop',
  coffee_shop: 'CafeOrCoffeeShop',
  coffee_stand: 'CafeOrCoffeeShop',
  confectionery: 'Bakery',
  convenience_store: 'ConvenienceStore',
  convention_center: 'EventVenue',
  dental_clinic: 'Dentist',
  dentist: 'Dentist',
  department_store: 'DepartmentStore',
  diner: 'Restaurant',
  doctor: 'Physician',
  dog_cafe: 'CafeOrCoffeeShop',
  donut_shop: 'Bakery',
  drugstore: 'Pharmacy',
  dry_cleaning: 'DryCleaningOrLaundry',
  electrician: 'Electrician',
  electronics_store: 'ElectronicsStore',
  event_venue: 'EventVenue',
  extended_stay_hotel: 'Hotel',
  fast_food_restaurant: 'FastFoodRestaurant',
  fine_dining_restaurant: 'Restaurant',
  fitness_center: 'ExerciseGym',
  florist: 'Florist',
  furniture_store: 'FurnitureStore',
  garden_center: 'GardenStore',
  gas_station: 'GasStation',
  gastropub: 'BarOrPub',
  general_contractor: 'HomeAndConstructionBusiness',
  general_hospital: 'Hospital',
  grocery_store: 'GroceryStore',
  guest_house: 'BedAndBreakfast',
  gym: 'ExerciseGym',
  hair_care: 'HairSalon',
  hair_salon: 'HairSalon',
  hamburger_restaurant: 'FastFoodRestaurant',
  hardware_store: 'HardwareStore',
  home_goods_store: 'HomeGoodsStore',
  hospital: 'Hospital',
  hostel: 'Hostel',
  hotel: 'Hotel',
  ice_cream_shop: 'IceCreamShop',
  insurance_agency: 'InsuranceAgency',
  interior_designer: 'HomeAndConstructionBusiness',
  irish_pub: 'BarOrPub',
  jewelry_store: 'JewelryStore',
  juice_shop: 'CafeOrCoffeeShop',
  laundry: 'DryCleaningOrLaundry',
  lawyer: 'LegalService',
  liquor_store: 'LiquorStore',
  locksmith: 'Locksmith',
  lodging: 'LodgingBusiness',
  lounge_bar: 'BarOrPub',
  massage: 'DaySpa',
  massage_spa: 'DaySpa',
  meal_delivery: 'FastFoodRestaurant',
  meal_takeaway: 'FastFoodRestaurant',
  medical_center: 'MedicalClinic',
  medical_clinic: 'MedicalClinic',
  motel: 'Motel',
  movie_theater: 'MovieTheater',
  moving_company: 'MovingCompany',
  museum: 'Museum',
  nail_salon: 'BeautySalon',
  night_club: 'NightClub',
  noodle_shop: 'Restaurant',
  painter: 'HousePainter',
  pastry_shop: 'Bakery',
  pet_store: 'PetStore',
  pharmacy: 'Pharmacy',
  pizza_delivery: 'FastFoodRestaurant',
  plumber: 'Plumber',
  preschool: 'ChildCare',
  pub: 'BarOrPub',
  real_estate_agency: 'RealEstateAgent',
  resort_hotel: 'Hotel',
  restaurant: 'Restaurant',
  roofing_contractor: 'RoofingContractor',
  sandwich_shop: 'FastFoodRestaurant',
  shoe_store: 'ShoeStore',
  skin_care_clinic: 'BeautySalon',
  spa: 'DaySpa',
  sporting_goods_store: 'SportingGoodsStore',
  sports_bar: 'BarOrPub',
  steak_house: 'Restaurant',
  store: 'Store',
  supermarket: 'GroceryStore',
  tea_house: 'CafeOrCoffeeShop',
  tire_shop: 'TireShop',
  toy_store: 'ToyStore',
  travel_agency: 'TravelAgency',
  truck_dealer: 'AutoDealer',
  veterinary_care: 'VeterinaryCare',
  wedding_venue: 'EventVenue',
  wellness_center: 'DaySpa',
  wine_bar: 'BarOrPub',
  winery: 'Winery',
  yoga_studio: 'ExerciseGym',
}

function resolveSchemaOrgFromPlaceType(placeType: string): string | null {
  const mapped = GOOGLE_PLACE_TO_SCHEMA_ORG[placeType]
  if (mapped) {
    return mapped
  }
  if (placeType.endsWith('_restaurant')) {
    return 'Restaurant'
  }
  return null
}

function resolveSchemaOrgFromGooglePlaceTypes(
  googlePlaceTypes: GooglePlaceTypesPayload | null | undefined,
): string | null {
  if (!googlePlaceTypes) {
    return null
  }
  const candidates: string[] = []
  if (googlePlaceTypes.primaryType) {
    candidates.push(googlePlaceTypes.primaryType)
  }
  for (const type of googlePlaceTypes.types ?? []) {
    if (type && type !== googlePlaceTypes.primaryType) {
      candidates.push(type)
    }
  }

  let umbrellaMatch: string | null = null
  for (const candidate of candidates) {
    const schemaType = resolveSchemaOrgFromPlaceType(candidate)
    if (!schemaType) {
      continue
    }
    if (!UMBRELLA_SCHEMA_ORG_TYPES[schemaType]) {
      return schemaType
    }
    if (!umbrellaMatch) {
      umbrellaMatch = schemaType
    }
  }
  return umbrellaMatch
}
const SCHEMA_ORG_DAY_OF_WEEK: Record<Weekday, string> = {
  friday: 'Friday',
  monday: 'Monday',
  saturday: 'Saturday',
  sunday: 'Sunday',
  thursday: 'Thursday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
}

function buildOpeningHoursJsonLd(
  tenantHours: OperatingHours,
  blockHours?: OperatingHoursBlockContent,
) {
  const schedules =
    Array.isArray(blockHours?.schedules) && blockHours.schedules.length > 0
      ? blockHours.schedules
      : (tenantHours.schedules ?? [])

  const grouped = new Map<string, { closes: string; dayOfWeek: string[]; opens: string }>()
  for (const row of schedules) {
    if (row.isClosed || !row.open || !row.close) continue
    const key = `${row.open}|${row.close}`
    const dayName = SCHEMA_ORG_DAY_OF_WEEK[row.day]
    if (!dayName) continue
    const existing = grouped.get(key)
    if (existing) {
      existing.dayOfWeek.push(dayName)
    } else {
      grouped.set(key, { closes: row.close, dayOfWeek: [dayName], opens: row.open })
    }
  }

  if (grouped.size > 0) {
    return {
      openingHoursSpecification: Array.from(grouped.values()).map(entry => ({
        '@type': 'OpeningHoursSpecification',
        closes: entry.closes,
        dayOfWeek: entry.dayOfWeek,
        opens: entry.opens,
      })),
    }
  }

  const rawFallback = blockHours?.raw?.trim() || tenantHours.raw?.trim()
  return rawFallback ? { openingHours: rawFallback } : {}
}

export function getLocalBusinessType(input: LocalBusinessTypeInput): string {
  const matchedPreset = findBusinessPreset(input.category)
  const effectiveBusinessType =
    input.businessType === undefined ? (matchedPreset?.businessType ?? null) : input.businessType

  if (effectiveBusinessType === null) {
    return 'LocalBusiness'
  }

  const presetSchemaType = matchedPreset?.preset.schemaOrgType ?? null
  const googleSchemaType = resolveSchemaOrgFromGooglePlaceTypes(input.googlePlaceTypes)

  if (presetSchemaType) {
    if (
      googleSchemaType &&
      REFINABLE_PRESET_SCHEMA_ORG_TYPES[presetSchemaType] &&
      !UMBRELLA_SCHEMA_ORG_TYPES[googleSchemaType]
    ) {
      return googleSchemaType
    }
    return presetSchemaType
  }

  return googleSchemaType ?? BUSINESS_TYPE_DEFAULT_SCHEMA_ORG[effectiveBusinessType]
}

function findBlockContent<TContent>(
  blocks: readonly StorefrontBlock[] | undefined,
  types: readonly string[],
  schema: {
    safeParse: (input: unknown) => { data: TContent; success: true } | { success: false }
  },
): TContent | undefined {
  const block = blocks?.find(b => types.includes(b.type))
  if (!block) return undefined
  const parsed = schema.safeParse(block.content)
  return parsed.success ? parsed.data : undefined
}

function resolveStorefrontUrls(
  tenant: Tenant,
  config?: StorefrontConfig,
): {
  logoUrl: string
  ogImageUrl: string
  siteUrl: string
} {
  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN
  const siteUrl = tenant.customDomain
    ? `https://${tenant.customDomain}`
    : `https://${baseDomain}/${tenant.slug}`

  const heroContent = findBlockContent(config?.blocks, ['hero'], HeroBlockContentSchema)

  const rawImage =
    heroContent?.logoUrl ||
    heroContent?.heroImageUrl ||
    tenant.logo ||
    '/image/landing/growfin-logo-icon.png'
  const ogImageUrl = rawImage.startsWith('http')
    ? rawImage
    : `https://${baseDomain}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`

  const resolvedLogo = heroContent?.logoUrl || tenant.logo
  const logoUrl = resolvedLogo
    ? resolvedLogo.startsWith('http')
      ? resolvedLogo
      : `https://${baseDomain}${resolvedLogo.startsWith('/') ? '' : '/'}${resolvedLogo}`
    : ogImageUrl

  return { logoUrl, ogImageUrl, siteUrl }
}

export function buildSiteMetadata(
  tenant: Tenant,
  config?: StorefrontConfig,
  options?: { locale?: AppLocale },
): Metadata {
  const locale = resolveTenantLocale(tenant, options?.locale)
  const t = createLocaleTranslator(locale, 'storefront')
  const { ogImageUrl, siteUrl } = resolveStorefrontUrls(tenant, config)
  const heroContent = findBlockContent(config?.blocks, ['hero'], HeroBlockContentSchema)
  const footerContent = findBlockContent(
    config?.blocks,
    ['storefront_footer', 'footer'],
    StorefrontFooterContentSchema,
  )

  const clientName = tenant.name
  const fullTitle = `${clientName} | ${t('seo.titleSuffix')}`
  const description =
    footerContent?.tagline ||
    heroContent?.subtitle ||
    heroContent?.description ||
    t('seo.defaultDescription', { name: clientName })
  return {
    description,
    metadataBase: new URL(siteUrl),
    alternates: {
      canonical: siteUrl,
    },
    openGraph: {
      type: 'website',
      description,
      locale: toOpenGraphLocale(locale),
      siteName: clientName,
      title: fullTitle,
      url: siteUrl,
      images: [
        {
          alt: clientName,
          height: 630,
          url: ogImageUrl,
          width: 1200,
        },
      ],
    },
    title: {
      default: fullTitle,
      template: `%s | ${clientName}`,
    },
    twitter: {
      card: 'summary_large_image',
      description,
      images: [ogImageUrl],
      title: fullTitle,
    },
  }
}

export function buildLocalBusinessJsonLd(
  tenant: Tenant,
  config?: StorefrontConfig,
  options?: { locale?: AppLocale },
) {
  const locale = resolveTenantLocale(tenant, options?.locale)
  const t = createLocaleTranslator(locale, 'storefront')
  const { logoUrl, ogImageUrl, siteUrl } = resolveStorefrontUrls(tenant, config)
  const heroContent = findBlockContent(config?.blocks, ['hero'], HeroBlockContentSchema)
  const footerContent = findBlockContent(
    config?.blocks,
    ['storefront_footer', 'footer'],
    StorefrontFooterContentSchema,
  )
  const operatingHours = tenant.operatingHours ?? {}
  const hoursContent = findBlockContent(
    config?.blocks,
    ['operating_hours'],
    OperatingHoursBlockContentSchema,
  )

  const description =
    footerContent?.tagline ||
    heroContent?.subtitle ||
    t('seo.jsonLdDescription', { name: tenant.name })
  const localBusinessType = getLocalBusinessType({
    businessType: tenant.businessType,
    category: tenant.category,
    googlePlaceTypes: tenant.googlePlaceTypes,
  })
  return {
    name: tenant.name,
    '@context': 'https://schema.org',
    '@type': localBusinessType,
    description,
    image: ogImageUrl,
    logo: logoUrl,
    priceRange: '$$',
    telephone: tenant.phone || undefined,
    url: siteUrl,
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'ID',
      addressLocality: tenant.city || 'Indonesia',
      streetAddress: tenant.address || (tenant.city ? `${tenant.city}, Indonesia` : 'Indonesia'),
    },
    ...(tenant.googleMapsUrl ? { hasMap: tenant.googleMapsUrl } : {}),
    ...buildOpeningHoursJsonLd(operatingHours, hoursContent),
  }
}
