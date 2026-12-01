import type { BusinessType, TransactionIntent } from '@/db/schema/auth'

import { findBusinessPreset } from '@/lib/config/business-types'

export const EXCLUDED_TABLE_B_TYPES: ReadonlySet<string> = new Set([
  'administrative_area_level_3',
  'administrative_area_level_4',
  'administrative_area_level_5',
  'administrative_area_level_6',
  'administrative_area_level_7',
  'archipelago',
  'colloquial_area',
  'continent',
  'establishment',
  'finance',
  'geocode',
  'intersection',
  'landmark',
  'natural_feature',
  'neighborhood',
  'place_of_worship',
  'plus_code',
  'point_of_interest',
  'political',
  'postal_code_prefix',
  'postal_code_suffix',
  'postal_town',
  'premise',
  'route',
  'street_address',
  'sublocality',
  'sublocality_level_1',
  'sublocality_level_2',
  'sublocality_level_3',
  'sublocality_level_4',
  'sublocality_level_5',
  'subpremise',
  'town_square',
])

export const EXCLUDED_TABLE_A_TYPES: ReadonlySet<string> = new Set([
  // Geographical Areas (6)
  'administrative_area_level_1',
  'administrative_area_level_2',
  'country',
  'locality',
  'postal_code',
  'school_district',
  // Natural Features (8)
  'beach',
  'island',
  'lake',
  'mountain_peak',
  'nature_preserve',
  'river',
  'scenic_spot',
  'woods',
  // Government (9)
  'city_hall',
  'courthouse',
  'embassy',
  'fire_station',
  'government_office',
  'local_government_office',
  'neighborhood_police_station',
  'police',
  'post_office',
  // Places of Worship (6)
  'buddhist_temple',
  'church',
  'hindu_temple',
  'mosque',
  'shinto_shrine',
  'synagogue',
  // Housing (4)
  'apartment_building',
  'apartment_complex',
  'condominium_complex',
  'housing_complex',
  // Facilities (1)
  'public_bathroom',
  // Transportation (17)
  'airport',
  'airstrip',
  'bridge',
  'bus_station',
  'bus_stop',
  'ferry_terminal',
  'heliport',
  'international_airport',
  'light_rail_station',
  'park_and_ride',
  'subway_station',
  'toll_station',
  'train_station',
  'tram_stop',
  'transit_depot',
  'transit_station',
  'transit_stop',
  // Automotive (6)
  'ebike_charging_station',
  'electric_vehicle_charging_station',
  'parking',
  'parking_garage',
  'parking_lot',
  'rest_stop',
  // Finance (1)
  'atm',
  // Culture (6)
  'castle',
  'cultural_landmark',
  'fountain',
  'historical_place',
  'monument',
  'sculpture',
  // Education (7)
  'academic_department',
  'library',
  'primary_school',
  'research_institute',
  'school',
  'secondary_school',
  'university',
  // Entertainment & Recreation (14)
  'barbecue_area',
  'city_park',
  'cycling_park',
  'dog_park',
  'hiking_area',
  'historical_landmark',
  'national_park',
  'off_roading_area',
  'park',
  'picnic_ground',
  'playground',
  'plaza',
  'state_park',
  'wildlife_refuge',
  // Services (4)
  'association_or_organization',
  'cemetery',
  'non_profit_organization',
  'tourist_information_center',
])

export const TABLE_B_FALLBACK_TYPES: ReadonlySet<string> = new Set(['food', 'health'])

const GENERIC_UMBRELLA_TYPES: Record<string, true> = {
  food_store: true,
  lodging: true,
  restaurant: true,
  service: true,
  sports_activity_location: true,
  store: true,
}

export const GOOGLE_PLACE_TYPE_MAP: Readonly<Record<string, string>> = {
  acai_shop: 'Bakery, Pastry & Dessert',
  accounting: 'Professional, B2B & Agency',
  adventure_sports_center: 'Event, Wedding & Entertainment Venue',
  afghani_restaurant: 'Full-Service Restaurant',
  african_restaurant: 'Full-Service Restaurant',
  aircraft_rental_service: 'Automotive & Equipment Services',
  american_restaurant: 'Full-Service Restaurant',
  amphitheatre: 'Event, Wedding & Entertainment Venue',
  amusement_center: 'Event, Wedding & Entertainment Venue',
  amusement_park: 'Event, Wedding & Entertainment Venue',
  aquarium: 'Event, Wedding & Entertainment Venue',
  arena: 'Event, Wedding & Entertainment Venue',
  argentinian_restaurant: 'Full-Service Restaurant',
  art_gallery: 'Event, Wedding & Entertainment Venue',
  art_museum: 'Event, Wedding & Entertainment Venue',
  art_studio: 'Custom Interior & Renovation',
  asian_fusion_restaurant: 'Full-Service Restaurant',
  asian_grocery_store: 'Grocery, Pharmacy & Daily Needs',
  asian_restaurant: 'Full-Service Restaurant',
  astrologer: 'Professional, B2B & Agency',
  athletic_field: 'Event, Wedding & Entertainment Venue',
  auditorium: 'Event, Wedding & Entertainment Venue',
  australian_restaurant: 'Full-Service Restaurant',
  austrian_restaurant: 'Full-Service Restaurant',
  auto_parts_store: 'Electronics, Home & Hobby Retail',
  bagel_shop: 'Bakery, Pastry & Dessert',
  bakery: 'Bakery, Pastry & Dessert',
  bangladeshi_restaurant: 'Full-Service Restaurant',
  bank: 'Professional, B2B & Agency',
  banquet_hall: 'Event, Wedding & Entertainment Venue',
  bar: 'Bar, Lounge & Winery',
  bar_and_grill: 'Full-Service Restaurant',
  barbecue_restaurant: 'Full-Service Restaurant',
  barber_shop: 'Hair Salon & Barbershop',
  basque_restaurant: 'Full-Service Restaurant',
  bavarian_restaurant: 'Full-Service Restaurant',
  beautician: 'Beauty Salon & Skincare',
  beauty_salon: 'Beauty Salon & Skincare',
  bed_and_breakfast: 'Boutique Hotel & Villa',
  beer_garden: 'Bar, Lounge & Winery',
  belgian_restaurant: 'Full-Service Restaurant',
  bicycle_store: 'Electronics, Home & Hobby Retail',
  bike_sharing_station: 'Automotive & Equipment Services',
  bistro: 'Full-Service Restaurant',
  body_art_service: 'Beauty Salon & Skincare',
  book_store: 'Fashion, Beauty & Lifestyle Retail',
  botanical_garden: 'Event, Wedding & Entertainment Venue',
  bowling_alley: 'Event, Wedding & Entertainment Venue',
  brazilian_restaurant: 'Full-Service Restaurant',
  breakfast_restaurant: 'Full-Service Restaurant',
  brewery: 'Bar, Lounge & Winery',
  brewpub: 'Bar, Lounge & Winery',
  british_restaurant: 'Full-Service Restaurant',
  brunch_restaurant: 'Full-Service Restaurant',
  budget_japanese_inn: 'Boutique Hotel & Villa',
  buffet_restaurant: 'Fine Dining & Buffet',
  building_materials_store: 'Wholesale, Vehicles & Building Materials',
  burmese_restaurant: 'Full-Service Restaurant',
  burrito_restaurant: 'Full-Service Restaurant',
  business_center: 'Professional, B2B & Agency',
  butcher_shop: 'Grocery, Pharmacy & Daily Needs',
  cafe: 'Coffee Shop & Roastery',
  cafeteria: 'Fast Food & Takeaway',
  cajun_restaurant: 'Full-Service Restaurant',
  cake_shop: 'Bakery, Pastry & Dessert',
  californian_restaurant: 'Full-Service Restaurant',
  cambodian_restaurant: 'Full-Service Restaurant',
  campground: 'Boutique Hotel & Villa',
  camping_cabin: 'Boutique Hotel & Villa',
  candy_store: 'Bakery, Pastry & Dessert',
  cantonese_restaurant: 'Full-Service Restaurant',
  car_dealer: 'Wholesale, Vehicles & Building Materials',
  car_rental: 'Automotive & Equipment Services',
  car_repair: 'Automotive & Equipment Services',
  car_wash: 'Automotive & Equipment Services',
  caribbean_restaurant: 'Full-Service Restaurant',
  casino: 'Event, Wedding & Entertainment Venue',
  cat_cafe: 'Coffee Shop & Roastery',
  catering_service: 'Catering & Meal Prep',
  cell_phone_store: 'Electronics, Home & Hobby Retail',
  chauffeur_service: 'Automotive & Equipment Services',
  chicken_restaurant: 'Full-Service Restaurant',
  chicken_wings_restaurant: 'Fast Food & Takeaway',
  child_care_agency: 'Laundry, Pet & Childcare',
  childrens_camp: 'Laundry, Pet & Childcare',
  chilean_restaurant: 'Full-Service Restaurant',
  chinese_noodle_restaurant: 'Full-Service Restaurant',
  chinese_restaurant: 'Full-Service Restaurant',
  chiropractor: 'Clinic & Healthcare',
  chocolate_factory: 'Bakery, Pastry & Dessert',
  chocolate_shop: 'Bakery, Pastry & Dessert',
  clothing_store: 'Fashion, Beauty & Lifestyle Retail',
  cocktail_bar: 'Bar, Lounge & Winery',
  coffee_roastery: 'Coffee Shop & Roastery',
  coffee_shop: 'Coffee Shop & Roastery',
  coffee_stand: 'Coffee Shop & Roastery',
  colombian_restaurant: 'Full-Service Restaurant',
  comedy_club: 'Event, Wedding & Entertainment Venue',
  community_center: 'Event, Wedding & Entertainment Venue',
  concert_hall: 'Event, Wedding & Entertainment Venue',
  confectionery: 'Bakery, Pastry & Dessert',
  consultant: 'Professional, B2B & Agency',
  convenience_store: 'Grocery, Pharmacy & Daily Needs',
  convention_center: 'Event, Wedding & Entertainment Venue',
  corporate_office: 'Professional, B2B & Agency',
  cosmetics_store: 'Fashion, Beauty & Lifestyle Retail',
  cottage: 'Boutique Hotel & Villa',
  courier_service: 'Professional, B2B & Agency',
  coworking_space: 'Professional, B2B & Agency',
  croatian_restaurant: 'Full-Service Restaurant',
  cuban_restaurant: 'Full-Service Restaurant',
  cultural_center: 'Event, Wedding & Entertainment Venue',
  czech_restaurant: 'Full-Service Restaurant',
  dance_hall: 'Event, Wedding & Entertainment Venue',
  danish_restaurant: 'Full-Service Restaurant',
  deli: 'Fast Food & Takeaway',
  dental_clinic: 'Clinic & Healthcare',
  dentist: 'Clinic & Healthcare',
  department_store: 'Grocery, Pharmacy & Daily Needs',
  dessert_restaurant: 'Bakery, Pastry & Dessert',
  dessert_shop: 'Bakery, Pastry & Dessert',
  dim_sum_restaurant: 'Full-Service Restaurant',
  diner: 'Full-Service Restaurant',
  discount_store: 'Grocery, Pharmacy & Daily Needs',
  discount_supermarket: 'Grocery, Pharmacy & Daily Needs',
  doctor: 'Clinic & Healthcare',
  dog_cafe: 'Coffee Shop & Roastery',
  donut_shop: 'Bakery, Pastry & Dessert',
  drugstore: 'Grocery, Pharmacy & Daily Needs',
  dumpling_restaurant: 'Full-Service Restaurant',
  dutch_restaurant: 'Full-Service Restaurant',
  eastern_european_restaurant: 'Full-Service Restaurant',
  educational_institution: 'Laundry, Pet & Childcare',
  electrician: 'Custom Interior & Renovation',
  electronics_store: 'Electronics, Home & Hobby Retail',
  employment_agency: 'Professional, B2B & Agency',
  ethiopian_restaurant: 'Full-Service Restaurant',
  european_restaurant: 'Full-Service Restaurant',
  event_venue: 'Event, Wedding & Entertainment Venue',
  extended_stay_hotel: 'Boutique Hotel & Villa',
  falafel_restaurant: 'Fast Food & Takeaway',
  family_restaurant: 'Full-Service Restaurant',
  farm: 'Professional, B2B & Agency',
  farmers_market: 'Grocery, Pharmacy & Daily Needs',
  farmstay: 'Boutique Hotel & Villa',
  fast_food_restaurant: 'Fast Food & Takeaway',
  ferris_wheel: 'Event, Wedding & Entertainment Venue',
  ferry_service: 'Automotive & Equipment Services',
  filipino_restaurant: 'Full-Service Restaurant',
  fine_dining_restaurant: 'Fine Dining & Buffet',
  fish_and_chips_restaurant: 'Full-Service Restaurant',
  fishing_charter: 'Event, Wedding & Entertainment Venue',
  fishing_pier: 'Event, Wedding & Entertainment Venue',
  fishing_pond: 'Event, Wedding & Entertainment Venue',
  fitness_center: 'Fitness, Gym & Yoga Studio',
  flea_market: 'Grocery, Pharmacy & Daily Needs',
  florist: 'Fashion, Beauty & Lifestyle Retail',
  fondue_restaurant: 'Fine Dining & Buffet',
  food_court: 'Fast Food & Takeaway',
  food_delivery: 'Catering & Meal Prep',
  food_store: 'Grocery, Pharmacy & Daily Needs',
  foot_care: 'Spa, Massage & Wellness',
  french_restaurant: 'Full-Service Restaurant',
  funeral_home: 'Professional, B2B & Agency',
  furniture_store: 'Electronics, Home & Hobby Retail',
  fusion_restaurant: 'Full-Service Restaurant',
  garden: 'Event, Wedding & Entertainment Venue',
  garden_center: 'Electronics, Home & Hobby Retail',
  gas_station: 'Automotive & Equipment Services',
  gastropub: 'Bar, Lounge & Winery',
  general_contractor: 'Custom Interior & Renovation',
  general_hospital: 'Clinic & Healthcare',
  general_store: 'Grocery, Pharmacy & Daily Needs',
  german_restaurant: 'Full-Service Restaurant',
  gift_shop: 'Fashion, Beauty & Lifestyle Retail',
  go_karting_venue: 'Event, Wedding & Entertainment Venue',
  golf_course: 'Event, Wedding & Entertainment Venue',
  greek_restaurant: 'Full-Service Restaurant',
  grocery_store: 'Grocery, Pharmacy & Daily Needs',
  guest_house: 'Boutique Hotel & Villa',
  gym: 'Fitness, Gym & Yoga Studio',
  gyro_restaurant: 'Fast Food & Takeaway',
  hair_care: 'Hair Salon & Barbershop',
  hair_salon: 'Hair Salon & Barbershop',
  halal_restaurant: 'Full-Service Restaurant',
  hamburger_restaurant: 'Fast Food & Takeaway',
  hardware_store: 'Electronics, Home & Hobby Retail',
  hawaiian_restaurant: 'Full-Service Restaurant',
  health_food_store: 'Grocery, Pharmacy & Daily Needs',
  history_museum: 'Event, Wedding & Entertainment Venue',
  home_goods_store: 'Electronics, Home & Hobby Retail',
  home_improvement_store: 'Electronics, Home & Hobby Retail',
  hookah_bar: 'Bar, Lounge & Winery',
  hospital: 'Clinic & Healthcare',
  hostel: 'Boutique Hotel & Villa',
  hot_dog_restaurant: 'Fast Food & Takeaway',
  hot_dog_stand: 'Fast Food & Takeaway',
  hot_pot_restaurant: 'Full-Service Restaurant',
  hotel: 'Boutique Hotel & Villa',
  hungarian_restaurant: 'Full-Service Restaurant',
  hypermarket: 'Grocery, Pharmacy & Daily Needs',
  ice_cream_shop: 'Bakery, Pastry & Dessert',
  ice_skating_rink: 'Event, Wedding & Entertainment Venue',
  indian_restaurant: 'Full-Service Restaurant',
  indonesian_restaurant: 'Full-Service Restaurant',
  indoor_golf_course: 'Event, Wedding & Entertainment Venue',
  indoor_playground: 'Event, Wedding & Entertainment Venue',
  inn: 'Boutique Hotel & Villa',
  insurance_agency: 'Professional, B2B & Agency',
  internet_cafe: 'Event, Wedding & Entertainment Venue',
  irish_pub: 'Bar, Lounge & Winery',
  irish_restaurant: 'Full-Service Restaurant',
  israeli_restaurant: 'Full-Service Restaurant',
  italian_restaurant: 'Full-Service Restaurant',
  japanese_curry_restaurant: 'Full-Service Restaurant',
  japanese_inn: 'Boutique Hotel & Villa',
  japanese_izakaya_restaurant: 'Full-Service Restaurant',
  japanese_restaurant: 'Full-Service Restaurant',
  jewelry_store: 'Fashion, Beauty & Lifestyle Retail',
  juice_shop: 'Coffee Shop & Roastery',
  karaoke: 'Event, Wedding & Entertainment Venue',
  kebab_shop: 'Fast Food & Takeaway',
  korean_barbecue_restaurant: 'Full-Service Restaurant',
  korean_restaurant: 'Full-Service Restaurant',
  latin_american_restaurant: 'Full-Service Restaurant',
  laundry: 'Laundry, Pet & Childcare',
  lawyer: 'Professional, B2B & Agency',
  lebanese_restaurant: 'Full-Service Restaurant',
  liquor_store: 'Grocery, Pharmacy & Daily Needs',
  live_music_venue: 'Event, Wedding & Entertainment Venue',
  locksmith: 'Custom Interior & Renovation',
  lodging: 'Boutique Hotel & Villa',
  lounge_bar: 'Bar, Lounge & Winery',
  makeup_artist: 'Beauty Salon & Skincare',
  malaysian_restaurant: 'Full-Service Restaurant',
  manufacturer: 'Professional, B2B & Agency',
  marina: 'Event, Wedding & Entertainment Venue',
  market: 'Grocery, Pharmacy & Daily Needs',
  marketing_consultant: 'Professional, B2B & Agency',
  massage: 'Spa, Massage & Wellness',
  massage_spa: 'Spa, Massage & Wellness',
  meal_delivery: 'Fast Food & Takeaway',
  meal_takeaway: 'Fast Food & Takeaway',
  medical_center: 'Clinic & Healthcare',
  medical_clinic: 'Clinic & Healthcare',
  medical_lab: 'Clinic & Healthcare',
  mediterranean_restaurant: 'Full-Service Restaurant',
  mexican_restaurant: 'Full-Service Restaurant',
  middle_eastern_restaurant: 'Full-Service Restaurant',
  miniature_golf_course: 'Event, Wedding & Entertainment Venue',
  mobile_home_park: 'Boutique Hotel & Villa',
  mongolian_barbecue_restaurant: 'Full-Service Restaurant',
  moroccan_restaurant: 'Full-Service Restaurant',
  motel: 'Boutique Hotel & Villa',
  movie_rental: 'Fashion, Beauty & Lifestyle Retail',
  movie_theater: 'Event, Wedding & Entertainment Venue',
  moving_company: 'Custom Interior & Renovation',
  museum: 'Event, Wedding & Entertainment Venue',
  nail_salon: 'Beauty Salon & Skincare',
  night_club: 'Event, Wedding & Entertainment Venue',
  noodle_shop: 'Full-Service Restaurant',
  north_indian_restaurant: 'Full-Service Restaurant',
  observation_deck: 'Event, Wedding & Entertainment Venue',
  opera_house: 'Event, Wedding & Entertainment Venue',
  oyster_bar_restaurant: 'Fine Dining & Buffet',
  paintball_center: 'Event, Wedding & Entertainment Venue',
  painter: 'Custom Interior & Renovation',
  pakistani_restaurant: 'Full-Service Restaurant',
  pastry_shop: 'Bakery, Pastry & Dessert',
  performing_arts_theater: 'Event, Wedding & Entertainment Venue',
  persian_restaurant: 'Full-Service Restaurant',
  peruvian_restaurant: 'Full-Service Restaurant',
  pet_boarding_service: 'Laundry, Pet & Childcare',
  pet_care: 'Laundry, Pet & Childcare',
  pet_store: 'Grocery, Pharmacy & Daily Needs',
  pharmacy: 'Grocery, Pharmacy & Daily Needs',
  philharmonic_hall: 'Event, Wedding & Entertainment Venue',
  physiotherapist: 'Clinic & Healthcare',
  pizza_delivery: 'Fast Food & Takeaway',
  pizza_restaurant: 'Full-Service Restaurant',
  planetarium: 'Event, Wedding & Entertainment Venue',
  plumber: 'Custom Interior & Renovation',
  polish_restaurant: 'Full-Service Restaurant',
  portuguese_restaurant: 'Full-Service Restaurant',
  preschool: 'Laundry, Pet & Childcare',
  private_guest_room: 'Boutique Hotel & Villa',
  psychic: 'Professional, B2B & Agency',
  pub: 'Bar, Lounge & Winery',
  public_bath: 'Spa, Massage & Wellness',
  race_course: 'Event, Wedding & Entertainment Venue',
  ramen_restaurant: 'Full-Service Restaurant',
  ranch: 'Professional, B2B & Agency',
  real_estate_agency: 'Professional, B2B & Agency',
  resort_hotel: 'Boutique Hotel & Villa',
  restaurant: 'Full-Service Restaurant',
  roller_coaster: 'Event, Wedding & Entertainment Venue',
  romanian_restaurant: 'Full-Service Restaurant',
  roofing_contractor: 'Custom Interior & Renovation',
  russian_restaurant: 'Full-Service Restaurant',
  rv_park: 'Boutique Hotel & Villa',
  salad_shop: 'Fast Food & Takeaway',
  sandwich_shop: 'Fast Food & Takeaway',
  sauna: 'Spa, Massage & Wellness',
  scandinavian_restaurant: 'Full-Service Restaurant',
  seafood_restaurant: 'Full-Service Restaurant',
  service: 'Professional, B2B & Agency',
  shawarma_restaurant: 'Fast Food & Takeaway',
  shipping_service: 'Professional, B2B & Agency',
  shoe_store: 'Fashion, Beauty & Lifestyle Retail',
  shopping_mall: 'Fashion, Beauty & Lifestyle Retail',
  skateboard_park: 'Event, Wedding & Entertainment Venue',
  ski_resort: 'Event, Wedding & Entertainment Venue',
  skin_care_clinic: 'Beauty Salon & Skincare',
  snack_bar: 'Fast Food & Takeaway',
  soul_food_restaurant: 'Full-Service Restaurant',
  soup_restaurant: 'Full-Service Restaurant',
  south_american_restaurant: 'Full-Service Restaurant',
  south_indian_restaurant: 'Full-Service Restaurant',
  southwestern_us_restaurant: 'Full-Service Restaurant',
  spa: 'Spa, Massage & Wellness',
  spanish_restaurant: 'Full-Service Restaurant',
  sporting_goods_store: 'Fashion, Beauty & Lifestyle Retail',
  sports_activity_location: 'Event, Wedding & Entertainment Venue',
  sports_bar: 'Bar, Lounge & Winery',
  sports_club: 'Event, Wedding & Entertainment Venue',
  sports_coaching: 'Fitness, Gym & Yoga Studio',
  sports_complex: 'Event, Wedding & Entertainment Venue',
  sports_school: 'Fitness, Gym & Yoga Studio',
  sportswear_store: 'Fashion, Beauty & Lifestyle Retail',
  sri_lankan_restaurant: 'Full-Service Restaurant',
  stable: 'Laundry, Pet & Childcare',
  stadium: 'Event, Wedding & Entertainment Venue',
  steak_house: 'Full-Service Restaurant',
  storage: 'Professional, B2B & Agency',
  store: 'Electronics, Home & Hobby Retail',
  summer_camp_organizer: 'Laundry, Pet & Childcare',
  supermarket: 'Grocery, Pharmacy & Daily Needs',
  supplier: 'Professional, B2B & Agency',
  sushi_restaurant: 'Full-Service Restaurant',
  swimming_pool: 'Event, Wedding & Entertainment Venue',
  swiss_restaurant: 'Full-Service Restaurant',
  taco_restaurant: 'Full-Service Restaurant',
  tailor: 'Custom Interior & Renovation',
  taiwanese_restaurant: 'Full-Service Restaurant',
  tanning_studio: 'Beauty Salon & Skincare',
  tapas_restaurant: 'Full-Service Restaurant',
  taxi_service: 'Automotive & Equipment Services',
  taxi_stand: 'Automotive & Equipment Services',
  tea_house: 'Coffee Shop & Roastery',
  tea_store: 'Grocery, Pharmacy & Daily Needs',
  telecommunications_service_provider: 'Professional, B2B & Agency',
  television_studio: 'Professional, B2B & Agency',
  tennis_court: 'Event, Wedding & Entertainment Venue',
  tex_mex_restaurant: 'Full-Service Restaurant',
  thai_restaurant: 'Full-Service Restaurant',
  thrift_store: 'Fashion, Beauty & Lifestyle Retail',
  tibetan_restaurant: 'Full-Service Restaurant',
  tire_shop: 'Automotive & Equipment Services',
  tonkatsu_restaurant: 'Full-Service Restaurant',
  tour_agency: 'Professional, B2B & Agency',
  tourist_attraction: 'Event, Wedding & Entertainment Venue',
  toy_store: 'Fashion, Beauty & Lifestyle Retail',
  train_ticket_office: 'Automotive & Equipment Services',
  transportation_service: 'Automotive & Equipment Services',
  travel_agency: 'Professional, B2B & Agency',
  truck_dealer: 'Wholesale, Vehicles & Building Materials',
  truck_stop: 'Automotive & Equipment Services',
  turkish_restaurant: 'Full-Service Restaurant',
  ukrainian_restaurant: 'Full-Service Restaurant',
  vegan_restaurant: 'Full-Service Restaurant',
  vegetarian_restaurant: 'Full-Service Restaurant',
  veterinary_care: 'Clinic & Healthcare',
  video_arcade: 'Event, Wedding & Entertainment Venue',
  vietnamese_restaurant: 'Full-Service Restaurant',
  vineyard: 'Bar, Lounge & Winery',
  visitor_center: 'Event, Wedding & Entertainment Venue',
  warehouse_store: 'Grocery, Pharmacy & Daily Needs',
  water_park: 'Event, Wedding & Entertainment Venue',
  wedding_venue: 'Event, Wedding & Entertainment Venue',
  wellness_center: 'Spa, Massage & Wellness',
  western_restaurant: 'Full-Service Restaurant',
  wholesaler: 'Wholesale, Vehicles & Building Materials',
  wildlife_park: 'Event, Wedding & Entertainment Venue',
  wine_bar: 'Bar, Lounge & Winery',
  winery: 'Bar, Lounge & Winery',
  womens_clothing_store: 'Fashion, Beauty & Lifestyle Retail',
  yakiniku_restaurant: 'Full-Service Restaurant',
  yakitori_restaurant: 'Full-Service Restaurant',
  yoga_studio: 'Fitness, Gym & Yoga Studio',
  zoo: 'Event, Wedding & Entertainment Venue',
}

export type PlaceTypeClassificationStatus = 'matched' | 'fallback' | 'unclassified_non_merchant'

export interface PlaceTypeClassificationResult {
  businessType: BusinessType | null
  category: string | null
  matchedType: string | null
  status: PlaceTypeClassificationStatus
  transactionIntent: TransactionIntent
}

export interface ClassifyGooglePlaceTypesInput {
  primaryType?: string | null
  types?: readonly string[] | null
}

function buildResultForPreset(
  category: string,
  matchedType: string,
  status: 'matched' | 'fallback',
): PlaceTypeClassificationResult {
  const presetMatch = findBusinessPreset(category)
  if (!presetMatch) {
    return {
      businessType: 'retail',
      category,
      matchedType,
      status,
      transactionIntent: 'direct_order',
    }
  }

  return {
    businessType: presetMatch.businessType,
    category: presetMatch.preset.value,
    matchedType,
    status,
    transactionIntent: presetMatch.preset.defaultIntent,
  }
}

function matchSuffixCategory(type: string): string | null {
  if (type.endsWith('_bakery') || type.includes('_pastry')) {
    return 'Bakery, Pastry & Dessert'
  }
  if (type.endsWith('_cafe') || type.includes('_coffee')) {
    return 'Coffee Shop & Roastery'
  }
  if (type.endsWith('_restaurant')) {
    return 'Full-Service Restaurant'
  }
  if (type.endsWith('_bar') || type.endsWith('_pub')) {
    return 'Bar, Lounge & Winery'
  }
  if (type.endsWith('_salon')) {
    return 'Beauty Salon & Skincare'
  }
  if (type.endsWith('_spa')) {
    return 'Spa, Massage & Wellness'
  }
  if (type.endsWith('_clinic')) {
    return 'Clinic & Healthcare'
  }
  if (type.endsWith('_hotel') || type.endsWith('_inn') || type.includes('_lodge')) {
    return 'Boutique Hotel & Villa'
  }
  if (type.endsWith('_market')) {
    return 'Grocery, Pharmacy & Daily Needs'
  }
  if (type.endsWith('_store') || type.endsWith('_shop')) {
    return 'Electronics, Home & Hobby Retail'
  }
  if (type.endsWith('_contractor')) {
    return 'Custom Interior & Renovation'
  }
  if (type.endsWith('_service') || type.endsWith('_agency')) {
    return 'Professional, B2B & Agency'
  }
  return null
}

function sanitizePlaceTypeInputs(input: ClassifyGooglePlaceTypesInput): {
  normalizedPrimary: string | null
  sanitizedTypes: string[]
  tableBFallbacks: string[]
} {
  const sanitizedTypes: string[] = []
  const tableBFallbacks: string[] = []
  const seen = new Set<string>()

  const normalizedPrimary = input.primaryType?.trim().toLowerCase() || null
  const rawList = [...(normalizedPrimary ? [normalizedPrimary] : []), ...(input.types ?? [])]

  for (const rawType of rawList) {
    const normalized = rawType.trim().toLowerCase()
    if (!normalized || seen.has(normalized)) {
      continue
    }
    seen.add(normalized)

    if (EXCLUDED_TABLE_B_TYPES.has(normalized) || EXCLUDED_TABLE_A_TYPES.has(normalized)) {
      continue
    }
    if (TABLE_B_FALLBACK_TYPES.has(normalized)) {
      tableBFallbacks.push(normalized)
      continue
    }
    sanitizedTypes.push(normalized)
  }

  return { normalizedPrimary, sanitizedTypes, tableBFallbacks }
}

function matchExactCatalogType(
  normalizedPrimary: string | null,
  sanitizedTypes: readonly string[],
): PlaceTypeClassificationResult | null {
  if (normalizedPrimary && GOOGLE_PLACE_TYPE_MAP[normalizedPrimary]) {
    return buildResultForPreset(
      GOOGLE_PLACE_TYPE_MAP[normalizedPrimary],
      normalizedPrimary,
      'matched',
    )
  }

  const tier1Type = sanitizedTypes.find(
    type => !GENERIC_UMBRELLA_TYPES[type] && Boolean(GOOGLE_PLACE_TYPE_MAP[type]),
  )
  if (tier1Type) {
    return buildResultForPreset(GOOGLE_PLACE_TYPE_MAP[tier1Type], tier1Type, 'matched')
  }

  const tier2Type = sanitizedTypes.find(
    type => GENERIC_UMBRELLA_TYPES[type] && Boolean(GOOGLE_PLACE_TYPE_MAP[type]),
  )
  if (tier2Type) {
    return buildResultForPreset(GOOGLE_PLACE_TYPE_MAP[tier2Type], tier2Type, 'matched')
  }

  return null
}

export function classifyGooglePlaceTypes(
  input: ClassifyGooglePlaceTypesInput,
): PlaceTypeClassificationResult {
  const { normalizedPrimary, sanitizedTypes, tableBFallbacks } = sanitizePlaceTypeInputs(input)

  if (sanitizedTypes.length === 0 && tableBFallbacks.length === 0) {
    return {
      businessType: null,
      category: null,
      matchedType: null,
      status: 'unclassified_non_merchant',
      transactionIntent: 'direct_order',
    }
  }

  const exactMatch = matchExactCatalogType(normalizedPrimary, sanitizedTypes)
  if (exactMatch) {
    return exactMatch
  }

  for (const type of sanitizedTypes) {
    const suffixCategory = matchSuffixCategory(type)
    if (suffixCategory) {
      return buildResultForPreset(suffixCategory, type, 'fallback')
    }
  }

  for (const fallbackType of tableBFallbacks) {
    if (fallbackType === 'food') {
      return buildResultForPreset('Full-Service Restaurant', 'food', 'fallback')
    }
    if (fallbackType === 'health') {
      return buildResultForPreset('Clinic & Healthcare', 'health', 'fallback')
    }
  }

  return buildResultForPreset('Electronics, Home & Hobby Retail', sanitizedTypes[0], 'fallback')
}
