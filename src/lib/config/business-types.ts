import type { BusinessType, TransactionIntent } from '@/db/schema/auth'

export type BusinessPresetKey =
  | 'coffeeShopRoastery'
  | 'bakeryPastryDessert'
  | 'fastFoodTakeaway'
  | 'fullServiceRestaurant'
  | 'fineDiningBuffet'
  | 'barLoungeWinery'
  | 'cateringMealPrep'
  | 'hairSalonBarbershop'
  | 'beautySalonSkincare'
  | 'spaMassageWellness'
  | 'clinicHealthcare'
  | 'fitnessGymYoga'
  | 'customInteriorRenovation'
  | 'professionalB2bAgency'
  | 'automotiveEquipmentServices'
  | 'laundryPetChildcare'
  | 'boutiqueHotelVilla'
  | 'eventWeddingVenue'
  | 'fashionBeautyLifestyleRetail'
  | 'groceryPharmacyDailyNeeds'
  | 'electronicsHomeHobbyRetail'
  | 'wholesaleVehiclesBuildingMaterials'

export interface BusinessPresetOption {
  defaultIntent: TransactionIntent
  key: BusinessPresetKey
  schemaOrgType: string
  value: string
}

export interface BusinessTypeGroupOption {
  id: BusinessType
  presets: readonly BusinessPresetOption[]
}

export const BUSINESS_TYPE_GROUPS: readonly BusinessTypeGroupOption[] = [
  {
    id: 'fnb',
    presets: [
      {
        key: 'coffeeShopRoastery',
        defaultIntent: 'direct_order',
        schemaOrgType: 'CafeOrCoffeeShop',
        value: 'Coffee Shop & Roastery',
      },
      {
        key: 'bakeryPastryDessert',
        defaultIntent: 'direct_order',
        schemaOrgType: 'Bakery',
        value: 'Bakery, Pastry & Dessert',
      },
      {
        key: 'fastFoodTakeaway',
        defaultIntent: 'direct_order',
        schemaOrgType: 'FastFoodRestaurant',
        value: 'Fast Food & Takeaway',
      },
      {
        key: 'fullServiceRestaurant',
        defaultIntent: 'direct_order',
        schemaOrgType: 'Restaurant',
        value: 'Full-Service Restaurant',
      },
      {
        key: 'fineDiningBuffet',
        defaultIntent: 'reservation',
        schemaOrgType: 'Restaurant',
        value: 'Fine Dining & Buffet',
      },
      {
        key: 'barLoungeWinery',
        defaultIntent: 'direct_order',
        schemaOrgType: 'BarOrPub',
        value: 'Bar, Lounge & Winery',
      },
      {
        key: 'cateringMealPrep',
        defaultIntent: 'inquiry_quote',
        schemaOrgType: 'FoodEstablishment',
        value: 'Catering & Meal Prep',
      },
    ],
  },
  {
    id: 'beauty_wellness',
    presets: [
      {
        key: 'hairSalonBarbershop',
        defaultIntent: 'appointment_booking',
        schemaOrgType: 'HairSalon',
        value: 'Hair Salon & Barbershop',
      },
      {
        key: 'beautySalonSkincare',
        defaultIntent: 'appointment_booking',
        schemaOrgType: 'BeautySalon',
        value: 'Beauty Salon & Skincare',
      },
      {
        key: 'spaMassageWellness',
        defaultIntent: 'appointment_booking',
        schemaOrgType: 'DaySpa',
        value: 'Spa, Massage & Wellness',
      },
      {
        key: 'clinicHealthcare',
        defaultIntent: 'appointment_booking',
        schemaOrgType: 'MedicalClinic',
        value: 'Clinic & Healthcare',
      },
      {
        key: 'fitnessGymYoga',
        defaultIntent: 'appointment_booking',
        schemaOrgType: 'ExerciseGym',
        value: 'Fitness, Gym & Yoga Studio',
      },
    ],
  },
  {
    id: 'services',
    presets: [
      {
        key: 'customInteriorRenovation',
        defaultIntent: 'inquiry_quote',
        schemaOrgType: 'HomeAndConstructionBusiness',
        value: 'Custom Interior & Renovation',
      },
      {
        key: 'professionalB2bAgency',
        defaultIntent: 'inquiry_quote',
        schemaOrgType: 'ProfessionalService',
        value: 'Professional, B2B & Agency',
      },
      {
        key: 'automotiveEquipmentServices',
        defaultIntent: 'appointment_booking',
        schemaOrgType: 'AutoRepair',
        value: 'Automotive & Equipment Services',
      },
      {
        key: 'laundryPetChildcare',
        defaultIntent: 'direct_order',
        schemaOrgType: 'LocalBusiness',
        value: 'Laundry, Pet & Childcare',
      },
    ],
  },
  {
    id: 'hospitality',
    presets: [
      {
        key: 'boutiqueHotelVilla',
        defaultIntent: 'reservation',
        schemaOrgType: 'LodgingBusiness',
        value: 'Boutique Hotel & Villa',
      },
      {
        key: 'eventWeddingVenue',
        defaultIntent: 'reservation',
        schemaOrgType: 'EventVenue',
        value: 'Event, Wedding & Entertainment Venue',
      },
    ],
  },
  {
    id: 'retail',
    presets: [
      {
        key: 'fashionBeautyLifestyleRetail',
        defaultIntent: 'direct_order',
        schemaOrgType: 'Store',
        value: 'Fashion, Beauty & Lifestyle Retail',
      },
      {
        key: 'groceryPharmacyDailyNeeds',
        defaultIntent: 'direct_order',
        schemaOrgType: 'Store',
        value: 'Grocery, Pharmacy & Daily Needs',
      },
      {
        key: 'electronicsHomeHobbyRetail',
        defaultIntent: 'direct_order',
        schemaOrgType: 'Store',
        value: 'Electronics, Home & Hobby Retail',
      },
      {
        key: 'wholesaleVehiclesBuildingMaterials',
        defaultIntent: 'inquiry_quote',
        schemaOrgType: 'Store',
        value: 'Wholesale, Vehicles & Building Materials',
      },
    ],
  },
] as const

export const OTHER_BUSINESS_CATEGORY = 'Other'

export function findBusinessPreset(category: string | null | undefined): {
  businessType: BusinessType
  preset: BusinessPresetOption
} | null {
  if (!category || category === OTHER_BUSINESS_CATEGORY) {
    return null
  }
  for (const group of BUSINESS_TYPE_GROUPS) {
    const match = group.presets.find(preset => preset.value === category)
    if (match) {
      return { businessType: group.id, preset: match }
    }
  }
  return null
}

export function resolveBusinessTypeForCategory(
  category: string | null | undefined,
): BusinessType | null {
  return findBusinessPreset(category)?.businessType ?? null
}

export function getDefaultIntentForCategory(
  category: string | null | undefined,
): TransactionIntent {
  return findBusinessPreset(category)?.preset.defaultIntent ?? 'direct_order'
}
