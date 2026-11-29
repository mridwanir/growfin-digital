// PROTOTYPE: Throwaway Kopi Nusantara mock data for /prototype/storefront-engine

import type {
  SerializedCategory,
  SerializedProduct,
  SerializedTenant,
  SerializedTestimonial,
} from './types'

export function formatIdr(amount: number): string {
  const rounded = Math.round(amount)
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return rounded < 0 ? `-Rp ${formatted}` : `Rp ${formatted}`
}

export const MOCK_TENANT_BASE: SerializedTenant = {
  id: 'tenant-kopi-nusantara',
  name: 'Kopi Nusantara',
  slug: 'kopi-nusantara',
  tagline: 'Small-batch Indonesian specialty roastery in Bandung',
  description:
    'Single-origin beans roasted to order in Bandung alongside ceremonial Uji matcha and slow-steeped cold brew.',
  category: 'Specialty Coffee & Roastery',
  logoUrl: '/prototype-roast-craft/pourover.png',
  phone: '+62 812-3456-7890',
  waNumber: '6281234567890',
  address: 'Jl. Cihapit No. 28, Bandung Wetan',
  city: 'Bandung',
  fulfillmentModes: ['DELIVERY', 'PICKUP', 'DINE_IN'],
  operationalStatus: 'Open until 20:00 WIB',
}

export const MOCK_CATEGORIES: SerializedCategory[] = [
  {
    id: 'cat-single-origin',
    name: 'Single Origin',
    slug: 'single-origin',
    description: 'Washed, honey, and natural Indonesian highland lots',
    imageUrl: '/prototype-roast-craft/gayo.png',
    sortOrder: 0,
  },
  {
    id: 'cat-espresso-blends',
    name: 'Espresso Blends',
    slug: 'espresso-blends',
    description: 'Balanced roasts built for milk drinks and daily espresso',
    imageUrl: '/prototype-roast-craft/pourover.png',
    sortOrder: 1,
  },
  {
    id: 'cat-cold-drinks',
    name: 'Cold Drinks & Matcha',
    slug: 'cold-drinks',
    description: 'Ready-to-pour cold brew bottles and Uji matcha bar',
    imageUrl: '/prototype-roast-craft/coldbrew.png',
    sortOrder: 2,
  },
  {
    id: 'cat-brew-sachets',
    name: 'Drip & Tasting Sets',
    slug: 'brew-sachets',
    description: 'Travel-ready drip bags and sampler boxes',
    imageUrl: '/prototype-roast-craft/matcha.png',
    sortOrder: 3,
  },
]

export const MOCK_PRODUCTS: SerializedProduct[] = [
  {
    id: 'prod-gayo-natural',
    categoryId: 'cat-single-origin',
    name: 'Aceh Gayo Pantan Musara',
    description:
      'Light-medium roast with wild berry, cacao nib, and brown sugar sweetness. Harvested at 1,550 masl.',
    basePrice: 145000,
    originalPrice: 175000,
    imageUrl: '/prototype-roast-craft/gayo.png',
    badge: 'Best seller',
    isFeatured: true,
    inStock: true,
    unitLabel: '250g bag',
    variants: [
      {
        id: 'var-pack',
        name: 'Pack Size',
        required: true,
        options: [
          { id: 'opt-250g', label: '250g', priceModifier: 0 },
          { id: 'opt-500g', label: '500g', priceModifier: 125000 },
          { id: 'opt-1kg', label: '1kg Roastery Pack', priceModifier: 365000 },
        ],
      },
      {
        id: 'var-grind',
        name: 'Grind',
        required: true,
        options: [
          { id: 'opt-whole', label: 'Whole Bean', priceModifier: 0 },
          { id: 'opt-pourover', label: 'Pour-Over (V60)', priceModifier: 0 },
          { id: 'opt-espresso', label: 'Fine Espresso', priceModifier: 0 },
        ],
      },
    ],
    addons: [
      { id: 'addon-giftbox', name: 'Kraft Gift Sleeve + Tasting Card', price: 15000 },
    ],
  },
  {
    id: 'prod-flores-manggarai',
    categoryId: 'cat-single-origin',
    name: 'Flores Manggarai Yellow Honey',
    description:
      'Silky body with roasted almond, mandarin peel, and caramel finish. Clean daily filter coffee.',
    basePrice: 138000,
    originalPrice: null,
    imageUrl: '/prototype-roast-craft/pourover.png',
    badge: 'New crop',
    isFeatured: true,
    inStock: true,
    unitLabel: '250g bag',
    variants: [
      {
        id: 'var-pack-flores',
        name: 'Pack Size',
        required: true,
        options: [
          { id: 'opt-f-250', label: '250g', priceModifier: 0 },
          { id: 'opt-f-500', label: '500g', priceModifier: 120000 },
        ],
      },
      {
        id: 'var-grind-flores',
        name: 'Grind',
        required: true,
        options: [
          { id: 'opt-f-whole', label: 'Whole Bean', priceModifier: 0 },
          { id: 'opt-f-v60', label: 'Pour-Over (V60)', priceModifier: 0 },
          { id: 'opt-f-fp', label: 'French Press', priceModifier: 0 },
        ],
      },
    ],
  },
  {
    id: 'prod-uji-matcha',
    categoryId: 'cat-cold-drinks',
    name: 'Ceremonial Uji Matcha Latte',
    description:
      'First-harvest Kyoto Uji matcha hand-whisked with chilled oat or fresh dairy milk.',
    basePrice: 44000,
    originalPrice: null,
    imageUrl: '/prototype-roast-craft/matcha.png',
    badge: 'Bar favorite',
    isFeatured: true,
    inStock: true,
    unitLabel: '350ml cup',
    variants: [
      {
        id: 'var-milk',
        name: 'Milk Base',
        required: true,
        options: [
          { id: 'opt-fresh', label: 'Fresh Dairy Milk', priceModifier: 0 },
          { id: 'opt-oat', label: 'Oatside Oat Milk', priceModifier: 8000 },
        ],
      },
      {
        id: 'var-sweetness',
        name: 'Sweetness',
        required: true,
        options: [
          { id: 'opt-unsweet', label: 'No Sugar', priceModifier: 0 },
          { id: 'opt-light', label: 'Light Cane Syrup', priceModifier: 0 },
        ],
      },
    ],
    addons: [
      { id: 'addon-extra-matcha', name: 'Extra 2g Uji Matcha Whisk', price: 12000 },
    ],
  },
  {
    id: 'prod-coldbrew-500',
    categoryId: 'cat-cold-drinks',
    name: '18-Hour Nusantara Cold Brew',
    description:
      'Slow-steeped West Java and Toraja blend bottled fresh each morning. Smooth dark chocolate finish.',
    basePrice: 48000,
    originalPrice: 56000,
    imageUrl: '/prototype-roast-craft/coldbrew.png',
    badge: 'Ready to drink',
    isFeatured: true,
    inStock: true,
    unitLabel: '500ml bottle',
  },
  {
    id: 'prod-bandung-house-blend',
    categoryId: 'cat-espresso-blends',
    name: 'Cihapit House Espresso Blend',
    description:
      '60% Java Preanger washed, 40% Mandailing semi-washed. Rich crema, hazelnut, and dark cocoa.',
    basePrice: 128000,
    originalPrice: null,
    imageUrl: '/prototype-roast-craft/gayo.png',
    isFeatured: false,
    inStock: true,
    unitLabel: '250g bag',
  },
  {
    id: 'prod-bali-kintamani',
    categoryId: 'cat-espresso-blends',
    name: 'Bali Kintamani Citrus Roast',
    description:
      'Vibrant medium roast grown alongside mandarin orchards. Crisp orange blossom and honey.',
    basePrice: 135000,
    originalPrice: null,
    imageUrl: '/prototype-roast-craft/pourover.png',
    isFeatured: false,
    inStock: true,
    unitLabel: '250g bag',
  },
  {
    id: 'prod-drip-flight',
    categoryId: 'cat-brew-sachets',
    name: 'Archipelago Drip Bag Box (10x)',
    description:
      'Nitrogen-flushed single-serve pour-over sachets featuring five Indonesian coffee regions.',
    basePrice: 115000,
    originalPrice: null,
    imageUrl: '/prototype-roast-craft/pourover.png',
    badge: 'Gift ready',
    isFeatured: false,
    inStock: true,
    unitLabel: '10 sachets',
  },
  {
    id: 'prod-matcha-tin',
    categoryId: 'cat-brew-sachets',
    name: 'Uji Matcha Home Tin (40g)',
    description:
      'Stone-milled culinary and latte-grade Uji matcha sealed in a light-proof Japanese tin.',
    basePrice: 195000,
    originalPrice: null,
    imageUrl: '/prototype-roast-craft/matcha.png',
    isFeatured: false,
    inStock: true,
    unitLabel: '40g tin',
  },
]

export const MOCK_TESTIMONIALS: SerializedTestimonial[] = [
  {
    id: 'rev-1',
    authorName: 'Raka Pratama',
    authorRole: 'Home V60 Brewer, Jakarta',
    rating: 5,
    text: 'The Aceh Gayo arrives two days off roast with clear tasting notes. Consistently sweet even on quick weekday brews.',
    dateLabel: 'Last week',
  },
  {
    id: 'rev-2',
    authorName: 'Nadia Kusuma',
    authorRole: 'Studio Owner, Bandung',
    rating: 5,
    text: 'We order the 1kg Cihapit House Blend and Uji matcha every Monday for our studio bar. Zero bitterness and fast courier drop.',
    dateLabel: '2 weeks ago',
  },
  {
    id: 'rev-3',
    authorName: 'Dimas Setiawan',
    authorRole: 'Cold Brew Regular',
    rating: 5,
    text: 'The 500ml cold brew bottles stay crisp all week in the fridge, and the oat matcha latte tastes just like Kyoto.',
    dateLabel: '1 month ago',
  },
]
