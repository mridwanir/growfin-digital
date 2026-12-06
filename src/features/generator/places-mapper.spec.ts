import { describe, expect, it } from 'vitest'

import { BUSINESS_TYPE_GROUPS, findBusinessPreset } from '@/lib/config/business-types'

import {
  classifyGooglePlaceTypes,
  EXCLUDED_TABLE_A_TYPES,
  EXCLUDED_TABLE_B_TYPES,
  GOOGLE_PLACE_TYPE_MAP,
  TABLE_B_FALLBACK_TYPES,
} from './place-types'
import {
  ENTERPRISE_PLACE_FIELD_MASK,
  extractCityFromAddressComponents,
  mapGooglePlaceToProfile,
  normalizeGooglePhoneCandidate,
  normalizeRegularOpeningHours,
} from './places-mapper'

describe('Google Place type exclusions (122 non-merchant types)', () => {
  it('defines exact 33 unconditional Table B exclusions, 2 Table B fallbacks, and 89 Table A exclusions', () => {
    expect(EXCLUDED_TABLE_B_TYPES.size).toBe(33)
    expect(EXCLUDED_TABLE_A_TYPES.size).toBe(89)
    expect(TABLE_B_FALLBACK_TYPES).toEqual(new Set(['food', 'health']))

    const overlap = [...EXCLUDED_TABLE_B_TYPES].filter(type => EXCLUDED_TABLE_A_TYPES.has(type))
    expect(overlap).toEqual([])
  })

  it.each([
    {
      label: 'mosque',
      primaryType: 'mosque',
      types: ['mosque', 'place_of_worship', 'point_of_interest', 'establishment'],
    },
    { label: 'park', primaryType: 'park', types: ['park', 'point_of_interest', 'establishment'] },
    {
      label: 'city_hall',
      primaryType: 'city_hall',
      types: ['city_hall', 'local_government_office', 'government_office', 'point_of_interest'],
    },
    {
      label: 'atm',
      primaryType: 'atm',
      types: ['atm', 'finance', 'point_of_interest', 'establishment'],
    },
    { label: 'locality', primaryType: 'locality', types: ['locality', 'political', 'geocode'] },
    {
      label: 'bus_station',
      primaryType: 'bus_station',
      types: ['bus_station', 'transit_station', 'point_of_interest'],
    },
    { label: 'empty payload', primaryType: undefined, types: [] },
  ])(
    'returns unclassified_non_merchant for non-merchant place ($label)',
    ({ primaryType, types }) => {
      expect(classifyGooglePlaceTypes({ primaryType, types })).toEqual({
        businessType: null,
        category: null,
        matchedType: null,
        status: 'unclassified_non_merchant',
        transactionIntent: 'direct_order',
      })
    },
  )
})

describe('Google Place type normalization (390 commercial types, specificity, suffix, Table B fallbacks)', () => {
  it('maps all 390 commercial Google Place types onto the 5 Business Type groups and 22 curated presets', () => {
    const mappedTypes = Object.keys(GOOGLE_PLACE_TYPE_MAP)
    expect(mappedTypes.length).toBe(390)

    const validPresetValues = new Set(
      BUSINESS_TYPE_GROUPS.flatMap(group => group.presets.map(preset => preset.value)),
    )
    expect(validPresetValues.size).toBe(22)

    for (const [placeType, category] of Object.entries(GOOGLE_PLACE_TYPE_MAP)) {
      expect(EXCLUDED_TABLE_A_TYPES.has(placeType)).toBe(false)
      expect(EXCLUDED_TABLE_B_TYPES.has(placeType)).toBe(false)
      expect(TABLE_B_FALLBACK_TYPES.has(placeType)).toBe(false)
      expect(validPresetValues.has(category)).toBe(true)

      const presetMatch = findBusinessPreset(category)
      expect(presetMatch).not.toBeNull()
    }
  })

  it.each([
    {
      expectedBusinessType: 'retail',
      expectedCategory: 'Grocery, Pharmacy & Daily Needs',
      expectedIntent: 'direct_order',
      expectedMatched: 'tea_store',
      primaryType: 'tea_store',
      types: ['tea_store', 'food_store', 'store', 'food', 'point_of_interest'],
    },
    {
      expectedBusinessType: 'fnb',
      expectedCategory: 'Coffee Shop & Roastery',
      expectedIntent: 'direct_order',
      expectedMatched: 'tea_house',
      primaryType: 'tea_house',
      types: ['tea_house', 'cafe', 'food', 'point_of_interest'],
    },
    {
      expectedBusinessType: 'fnb',
      expectedCategory: 'Full-Service Restaurant',
      expectedIntent: 'direct_order',
      expectedMatched: 'indonesian_restaurant',
      primaryType: 'indonesian_restaurant',
      types: ['indonesian_restaurant', 'restaurant', 'food', 'point_of_interest'],
    },
    {
      expectedBusinessType: 'fnb',
      expectedCategory: 'Fine Dining & Buffet',
      expectedIntent: 'reservation',
      expectedMatched: 'fine_dining_restaurant',
      primaryType: 'fine_dining_restaurant',
      types: ['fine_dining_restaurant', 'restaurant', 'food'],
    },
    {
      expectedBusinessType: 'services',
      expectedCategory: 'Custom Interior & Renovation',
      expectedIntent: 'inquiry_quote',
      expectedMatched: 'general_contractor',
      primaryType: 'general_contractor',
      types: ['general_contractor', 'point_of_interest', 'establishment'],
    },
    {
      expectedBusinessType: 'retail',
      expectedCategory: 'Fashion, Beauty & Lifestyle Retail',
      expectedIntent: 'direct_order',
      expectedMatched: 'florist',
      primaryType: 'florist',
      types: ['florist', 'store', 'point_of_interest'],
    },
    {
      expectedBusinessType: 'retail',
      expectedCategory: 'Wholesale, Vehicles & Building Materials',
      expectedIntent: 'inquiry_quote',
      expectedMatched: 'wholesaler',
      primaryType: 'wholesaler',
      types: ['wholesaler', 'store'],
    },
    {
      expectedBusinessType: 'fnb',
      expectedCategory: 'Catering & Meal Prep',
      expectedIntent: 'inquiry_quote',
      expectedMatched: 'catering_service',
      primaryType: 'catering_service',
      types: ['catering_service', 'food'],
    },
    {
      expectedBusinessType: 'beauty_wellness',
      expectedCategory: 'Hair Salon & Barbershop',
      expectedIntent: 'appointment_booking',
      expectedMatched: 'hair_salon',
      primaryType: 'hair_salon',
      types: ['hair_salon', 'beauty_salon', 'hair_care'],
    },
    {
      expectedBusinessType: 'hospitality',
      expectedCategory: 'Boutique Hotel & Villa',
      expectedIntent: 'reservation',
      expectedMatched: 'resort_hotel',
      primaryType: 'resort_hotel',
      types: ['resort_hotel', 'hotel', 'lodging'],
    },
    {
      expectedBusinessType: 'hospitality',
      expectedCategory: 'Event, Wedding & Entertainment Venue',
      expectedIntent: 'reservation',
      expectedMatched: 'night_club',
      primaryType: 'night_club',
      types: ['night_club', 'bar'],
    },
    {
      expectedBusinessType: 'services',
      expectedCategory: 'Laundry, Pet & Childcare',
      expectedIntent: 'direct_order',
      expectedMatched: 'laundry',
      primaryType: 'laundry',
      types: ['laundry', 'service'],
    },
  ])(
    'classifies $primaryType into $expectedBusinessType / $expectedCategory ($expectedIntent)',
    ({
      expectedBusinessType,
      expectedCategory,
      expectedIntent,
      expectedMatched,
      primaryType,
      types,
    }) => {
      expect(classifyGooglePlaceTypes({ primaryType, types })).toEqual({
        businessType: expectedBusinessType,
        category: expectedCategory,
        matchedType: expectedMatched,
        status: 'matched',
        transactionIntent: expectedIntent,
      })
    },
  )

  it('prioritizes Tier 1 specific subtypes over generic umbrellas when primaryType is missing', () => {
    expect(
      classifyGooglePlaceTypes({
        types: ['restaurant', 'food_store', 'store', 'coffee_roastery', 'food'],
      }),
    ).toEqual({
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      matchedType: 'coffee_roastery',
      status: 'matched',
      transactionIntent: 'direct_order',
    })

    expect(
      classifyGooglePlaceTypes({
        types: ['lodging', 'sports_activity_location', 'bowling_alley'],
      }),
    ).toEqual({
      businessType: 'hospitality',
      category: 'Event, Wedding & Entertainment Venue',
      matchedType: 'bowling_alley',
      status: 'matched',
      transactionIntent: 'reservation',
    })
  })

  it('falls back to Tier 2 generic umbrellas when no specific subtype is present', () => {
    expect(classifyGooglePlaceTypes({ types: ['service', 'point_of_interest'] })).toEqual({
      businessType: 'services',
      category: 'Professional, B2B & Agency',
      matchedType: 'service',
      status: 'matched',
      transactionIntent: 'inquiry_quote',
    })

    expect(classifyGooglePlaceTypes({ types: ['store', 'establishment'] })).toEqual({
      businessType: 'retail',
      category: 'Electronics, Home & Hobby Retail',
      matchedType: 'store',
      status: 'matched',
      transactionIntent: 'direct_order',
    })
  })

  it.each([
    {
      type: 'matcha_cafe',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Coffee Shop & Roastery',
      expectedIntent: 'direct_order',
    },
    {
      type: 'craft_coffee_bar',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Coffee Shop & Roastery',
      expectedIntent: 'direct_order',
    },
    {
      type: 'artisan_bakery',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Bakery, Pastry & Dessert',
      expectedIntent: 'direct_order',
    },
    {
      type: 'french_pastry_house',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Bakery, Pastry & Dessert',
      expectedIntent: 'direct_order',
    },
    {
      type: 'fusion_bistro_restaurant',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Full-Service Restaurant',
      expectedIntent: 'direct_order',
    },
    {
      type: 'speakeasy_bar',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Bar, Lounge & Winery',
      expectedIntent: 'direct_order',
    },
    {
      type: 'craft_pub',
      expectedBusinessType: 'fnb',
      expectedCategory: 'Bar, Lounge & Winery',
      expectedIntent: 'direct_order',
    },
    {
      type: 'eyebrow_salon',
      expectedBusinessType: 'beauty_wellness',
      expectedCategory: 'Beauty Salon & Skincare',
      expectedIntent: 'appointment_booking',
    },
    {
      type: 'head_spa',
      expectedBusinessType: 'beauty_wellness',
      expectedCategory: 'Spa, Massage & Wellness',
      expectedIntent: 'appointment_booking',
    },
    {
      type: 'aesthetic_clinic',
      expectedBusinessType: 'beauty_wellness',
      expectedCategory: 'Clinic & Healthcare',
      expectedIntent: 'appointment_booking',
    },
    {
      type: 'eco_lodge_resort',
      expectedBusinessType: 'hospitality',
      expectedCategory: 'Boutique Hotel & Villa',
      expectedIntent: 'reservation',
    },
    {
      type: 'capsule_hotel',
      expectedBusinessType: 'hospitality',
      expectedCategory: 'Boutique Hotel & Villa',
      expectedIntent: 'reservation',
    },
    {
      type: 'riverside_inn',
      expectedBusinessType: 'hospitality',
      expectedCategory: 'Boutique Hotel & Villa',
      expectedIntent: 'reservation',
    },
    {
      type: 'batik_store',
      expectedBusinessType: 'retail',
      expectedCategory: 'Electronics, Home & Hobby Retail',
      expectedIntent: 'direct_order',
    },
    {
      type: 'vintage_shop',
      expectedBusinessType: 'retail',
      expectedCategory: 'Electronics, Home & Hobby Retail',
      expectedIntent: 'direct_order',
    },
    {
      type: 'night_market',
      expectedBusinessType: 'retail',
      expectedCategory: 'Grocery, Pharmacy & Daily Needs',
      expectedIntent: 'direct_order',
    },
    {
      type: 'solar_contractor',
      expectedBusinessType: 'services',
      expectedCategory: 'Custom Interior & Renovation',
      expectedIntent: 'inquiry_quote',
    },
    {
      type: 'creative_agency',
      expectedBusinessType: 'services',
      expectedCategory: 'Professional, B2B & Agency',
      expectedIntent: 'inquiry_quote',
    },
    {
      type: 'pest_control_service',
      expectedBusinessType: 'services',
      expectedCategory: 'Professional, B2B & Agency',
      expectedIntent: 'inquiry_quote',
    },
  ])(
    'applies deterministic suffix heuristic for future type $type',
    ({ expectedBusinessType, expectedCategory, expectedIntent, type }) => {
      expect(
        classifyGooglePlaceTypes({ primaryType: type, types: [type, 'point_of_interest'] }),
      ).toEqual({
        businessType: expectedBusinessType,
        category: expectedCategory,
        matchedType: type,
        status: 'fallback',
        transactionIntent: expectedIntent,
      })
    },
  )

  it('uses Table B last-resort fallbacks (food, health) only when no commercial Table A type exists', () => {
    expect(
      classifyGooglePlaceTypes({ types: ['food', 'point_of_interest', 'establishment'] }),
    ).toEqual({
      businessType: 'fnb',
      category: 'Full-Service Restaurant',
      matchedType: 'food',
      status: 'fallback',
      transactionIntent: 'direct_order',
    })

    expect(classifyGooglePlaceTypes({ types: ['health', 'point_of_interest'] })).toEqual({
      businessType: 'beauty_wellness',
      category: 'Clinic & Healthcare',
      matchedType: 'health',
      status: 'fallback',
      transactionIntent: 'appointment_booking',
    })

    // Ignored when a commercial Table A type exists
    expect(classifyGooglePlaceTypes({ types: ['food', 'pharmacy', 'store'] })).toEqual({
      businessType: 'retail',
      category: 'Grocery, Pharmacy & Daily Needs',
      matchedType: 'pharmacy',
      status: 'matched',
      transactionIntent: 'direct_order',
    })
  })
})

describe('places-mapper', () => {
  it('defines exact Enterprise field mask without Atmosphere, rating, review, or photo fields', () => {
    expect(ENTERPRISE_PLACE_FIELD_MASK).toBe(
      'id,displayName,formattedAddress,addressComponents,primaryType,primaryTypeDisplayName,types,nationalPhoneNumber,internationalPhoneNumber,regularOpeningHours,googleMapsUri,businessStatus,movedPlaceId',
    )

    const fields = ENTERPRISE_PLACE_FIELD_MASK.split(',')
    for (const forbidden of [
      'rating',
      'userRatingCount',
      'reviews',
      'editorialSummary',
      'photos',
      'dineIn',
      'delivery',
      'takeout',
      'reservable',
      'curbsidePickup',
    ]) {
      expect(fields).not.toContain(forbidden)
    }
  })

  it('extracts Indonesian city with administrative_area_level_2 -> locality -> administrative_area_level_1 precedence', () => {
    expect(
      extractCityFromAddressComponents([
        { longText: 'Kebayoran Baru', types: ['locality', 'political'] },
        { longText: 'Kota Jakarta Selatan', types: ['administrative_area_level_2', 'political'] },
        {
          longText: 'Daerah Khusus Ibukota Jakarta',
          types: ['administrative_area_level_1', 'political'],
        },
      ]),
    ).toBe('Kota Jakarta Selatan')

    expect(
      extractCityFromAddressComponents([
        { shortText: 'Bandung', types: ['locality', 'political'] },
        { longText: 'Jawa Barat', types: ['administrative_area_level_1', 'political'] },
      ]),
    ).toBe('Bandung')

    expect(
      extractCityFromAddressComponents([
        {
          longText: 'Daerah Istimewa Yogyakarta',
          types: ['administrative_area_level_1', 'political'],
        },
      ]),
    ).toBe('Daerah Istimewa Yogyakarta')

    expect(extractCityFromAddressComponents(undefined)).toBeNull()
    expect(extractCityFromAddressComponents([])).toBeNull()
  })

  it('normalizes regularOpeningHours onto canonical schedules[] with isClosed and zero-padded HH:MM', () => {
    const hours = normalizeRegularOpeningHours({
      weekdayDescriptions: ['Senin: 08.00 - 21.30', 'Jumat: 09.05 - 22.00'],
      periods: [
        { close: { day: 1, hour: 21, minute: 30 }, open: { day: 1, hour: 8, minute: 0 } },
        { close: { day: 5, hour: 22, minute: 0 }, open: { day: 5, hour: 9, minute: 5 } },
      ],
    })

    expect(hours).toEqual({
      raw: 'Senin: 08.00 - 21.30 | Jumat: 09.05 - 22.00',
      schedules: [
        { close: '21:30', day: 'monday', isClosed: false, open: '08:00' },
        { close: '', day: 'tuesday', isClosed: true, open: '' },
        { close: '', day: 'wednesday', isClosed: true, open: '' },
        { close: '', day: 'thursday', isClosed: true, open: '' },
        { close: '22:00', day: 'friday', isClosed: false, open: '09:05' },
        { close: '', day: 'saturday', isClosed: true, open: '' },
        { close: '', day: 'sunday', isClosed: true, open: '' },
      ],
    })
    expect('monday' in (hours ?? {})).toBe(false)
  })

  it('expands 24-hour regularOpeningHours ({ day: 0, hour: 0, minute: 0 }, close: undefined) across all 7 days', () => {
    const hours = normalizeRegularOpeningHours({
      periods: [{ open: { day: 0, hour: 0, minute: 0 } }],
      weekdayDescriptions: ['Buka 24 jam'],
    })

    expect(hours?.raw).toBe('Buka 24 jam')
    expect(hours?.schedules).toHaveLength(7)
    expect(hours?.schedules?.[0]).toEqual({
      close: '23:59',
      day: 'monday',
      isClosed: false,
      open: '00:00',
    })
    expect(hours?.schedules?.[6]).toEqual({
      close: '23:59',
      day: 'sunday',
      isClosed: false,
      open: '00:00',
    })
  })

  it('returns undefined when regularOpeningHours is omitted or empty', () => {
    expect(normalizeRegularOpeningHours(undefined)).toBeUndefined()
    expect(normalizeRegularOpeningHours({})).toBeUndefined()
  })

  it('distinguishes Indonesian mobile WhatsApp numbers from landlines', () => {
    expect(normalizeGooglePhoneCandidate('0812-3456-7890', '+62 812-3456-7890')).toEqual({
      landlineNotice: null,
      localMobileInput: '81234567890',
      mobilePhone: '6281234567890',
    })

    expect(normalizeGooglePhoneCandidate(undefined, '+62 811-2233-4455')).toEqual({
      landlineNotice: null,
      localMobileInput: '81122334455',
      mobilePhone: '6281122334455',
    })

    expect(normalizeGooglePhoneCandidate('(021) 555-1234', '+62 21 5551234')).toEqual({
      landlineNotice: '(021) 555-1234',
      localMobileInput: '',
      mobilePhone: '',
    })

    expect(normalizeGooglePhoneCandidate(undefined, undefined)).toEqual({
      landlineNotice: null,
      localMobileInput: '',
      mobilePhone: '',
    })
  })

  it('maps a complete Google Place response onto VerifiedBusinessProfile', () => {
    const profile = mapGooglePlaceToProfile({
      id: 'ChIJtestPlace123',
      businessStatus: 'OPERATIONAL',
      displayName: { languageCode: 'id', text: 'Kopi Senja Dago' },
      formattedAddress: 'Jl. Ir. H. Juanda No. 123, Kota Bandung',
      googleMapsUri: 'https://maps.google.com/?cid=12345',
      internationalPhoneNumber: '+62 812-9988-7766',
      nationalPhoneNumber: '0812-9988-7766',
      primaryType: 'coffee_roastery',
      primaryTypeDisplayName: { languageCode: 'id', text: 'Sangrai Kopi' },
      types: ['coffee_roastery', 'coffee_shop', 'cafe', 'food', 'point_of_interest'],
      addressComponents: [
        { longText: 'Kota Bandung', types: ['administrative_area_level_2', 'political'] },
        { longText: 'Jawa Barat', types: ['administrative_area_level_1', 'political'] },
      ],
      regularOpeningHours: {
        periods: [{ close: { day: 1, hour: 22, minute: 0 }, open: { day: 1, hour: 7, minute: 0 } }],
      },
    })

    expect(profile).toMatchObject({
      name: 'Kopi Senja Dago',
      address: 'Jl. Ir. H. Juanda No. 123, Kota Bandung',
      businessStatus: 'OPERATIONAL',
      city: 'Kota Bandung',
      googleMapsUrl: 'https://maps.google.com/?cid=12345',
      googlePlaceId: 'ChIJtestPlace123',
      landlineNotice: null,
      localMobileInput: '81299887766',
      mobilePhone: '6281299887766',
      movedPlaceId: null,
      primaryTypeDisplayName: 'Sangrai Kopi',
      classification: {
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        isUnclassifiedNonMerchant: false,
        matchedType: 'coffee_roastery',
        status: 'matched',
        transactionIntent: 'direct_order',
      },
      googlePlaceTypes: {
        primaryType: 'coffee_roastery',
        types: ['coffee_roastery', 'coffee_shop', 'cafe', 'food', 'point_of_interest'],
      },
    })
    expect(profile.operatingHours?.schedules?.[0]).toEqual({
      close: '22:00',
      day: 'monday',
      isClosed: false,
      open: '07:00',
    })
  })

  it('marks non-merchant listings as isUnclassifiedNonMerchant without dropping factual fields', () => {
    const profile = mapGooglePlaceToProfile({
      id: 'ChIJmosque999',
      businessStatus: 'OPERATIONAL',
      displayName: { text: 'Masjid Agung Bandung' },
      formattedAddress: 'Alun-Alun Bandung',
      googleMapsUri: 'https://maps.google.com/?cid=999',
      primaryType: 'mosque',
      types: ['mosque', 'place_of_worship', 'point_of_interest'],
    })
    expect(profile.name).toBe('Masjid Agung Bandung')
    expect(profile.classification).toEqual({
      businessType: null,
      category: null,
      isUnclassifiedNonMerchant: true,
      matchedType: null,
      status: 'unclassified_non_merchant',
      transactionIntent: 'direct_order',
    })
  })

  it('infers Indonesian Tenant Timezone from addressComponents and formattedAddress', () => {
    const baliProfile = mapGooglePlaceToProfile({
      id: 'ChIJbali123',
      displayName: { text: 'Warung Canggu' },
      formattedAddress: 'Jl. Pantai Berawa, Badung, Bali',
      addressComponents: [
        { longText: 'Kabupaten Badung', types: ['administrative_area_level_2', 'political'] },
        { longText: 'Bali', types: ['administrative_area_level_1', 'political'] },
      ],
    })
    expect(baliProfile.timeZone).toBe('Asia/Makassar')

    const papuaProfile = mapGooglePlaceToProfile({
      id: 'ChIJpapua123',
      displayName: { text: 'Kopi Jayapura' },
      formattedAddress: 'Jayapura, Papua',
      addressComponents: [
        { longText: 'Kota Jayapura', types: ['administrative_area_level_2', 'political'] },
        { longText: 'Papua', types: ['administrative_area_level_1', 'political'] },
      ],
    })
    expect(papuaProfile.timeZone).toBe('Asia/Jayapura')
  })
})
