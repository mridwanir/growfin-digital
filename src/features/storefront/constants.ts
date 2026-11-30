import type { StorefrontSection, StorefrontTheme } from '@/db/schema/storefront'

export const DEFAULT_STOREFRONT_THEME: StorefrontTheme = {
  fontFamily: 'font-sans',
  layoutId: 'modern',
  themeColor: '#000000',
}

export const DEFAULT_STOREFRONT_SECTIONS: StorefrontSection[] = [
  {
    id: 'sec-hero',
    type: 'hero',
    content: {},
    isVisible: true,
    sortOrder: 1,
  },
  {
    id: 'sec-catalog',
    type: 'catalog',
    content: {},
    isVisible: true,
    sortOrder: 2,
  },
  {
    id: 'sec-reviews',
    type: 'reviews',
    content: {},
    isVisible: true,
    sortOrder: 3,
  },
  {
    id: 'sec-gallery',
    type: 'gallery',
    content: {},
    isVisible: true,
    sortOrder: 4,
  },
  {
    id: 'sec-hours',
    type: 'operating_hours',
    content: {},
    isVisible: true,
    sortOrder: 5,
  },
  {
    id: 'sec-footer',
    type: 'footer',
    content: {},
    isVisible: true,
    sortOrder: 6,
  },
]
