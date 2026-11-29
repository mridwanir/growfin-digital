// PROTOTYPE: Throwaway storefront block registry, manifest & pure state helpers

import type {
  BlockDefinition,
  BlockType,
  HistoryState,
  StorefrontBlock,
  StorefrontRegion,
  ThemeManifest,
  UpcomingTheme,
} from './types'

export const BLOCK_CATALOG: Record<BlockType, BlockDefinition> = {
  announcement_bar: {
    type: 'announcement_bar',
    region: 'header',
    label: 'Announcement bar',
    description: 'Slim promotional banner pinned above the header.',
    icon: 'Megaphone',
    defaultContent: {
      text: 'Free Bandung courier delivery on orders over Rp 200.000 — Roasted Tue & Fri',
      ctaLabel: 'Browse roasts',
      ctaHref: '#catalog',
    },
  },
  header_nav: {
    type: 'header_nav',
    region: 'header',
    label: 'Header & navigation',
    description: 'Brand wordmark, section links, and intent tray button.',
    icon: 'PanelTop',
    defaultContent: {
      showSearch: true,
      showTray: true,
      links: [
        { label: 'Roasts', href: '#catalog' },
        { label: 'Story', href: '#story' },
        { label: 'Hours', href: '#hours' },
        { label: 'Reviews', href: '#reviews' },
      ],
    },
  },
  hero: {
    type: 'hero',
    region: 'sections',
    label: 'Hero banner',
    description: 'Full-width editorial opener with primary call to action.',
    icon: 'Sparkles',
    defaultContent: {
      eyebrow: 'Bandung specialty roastery',
      title: 'Single-origin Indonesian coffee, roasted to order.',
      subtitle:
        'Direct-trade micro-lots from Aceh Gayo and Flores Manggarai, paired with ceremonial Uji matcha and 18-hour cold brew.',
      heroImageUrl: '/prototype-roast-craft/hero.png',
      primaryCtaText: 'Shop freshly roasted',
      primaryCtaHref: '#catalog',
      secondaryCtaText: 'Our roasting story',
      secondaryCtaHref: '#story',
    },
  },
  featured_categories: {
    type: 'featured_categories',
    region: 'sections',
    label: 'Featured categories',
    description: 'Visual category shortcuts that filter the live catalog.',
    icon: 'LayoutGrid',
    defaultContent: {
      title: 'Explore by craft',
      subtitle: 'Select a category to filter roasts, cold drinks, and brewing kits.',
    },
  },
  catalog_grid: {
    type: 'catalog_grid',
    region: 'sections',
    label: 'Catalog grid',
    description: 'Interactive menu or product grid with optional category scope.',
    icon: 'ShoppingBag',
    defaultContent: {
      title: 'Best-selling roasts',
      subtitle: 'Freshly roasted whole beans, customizable grinds, and bottled cold drinks.',
      categoryId: null,
      showSearch: true,
      showCategoryFilter: true,
    },
  },
  story: {
    type: 'story',
    region: 'sections',
    label: 'Story',
    description: 'Editorial narrative highlighting origin sourcing and craft.',
    icon: 'BookOpen',
    defaultContent: {
      eyebrow: 'Kopi Nusantara',
      title: 'Our roasting story',
      body: 'Since 2019, our Bandung roastery has worked directly with smallholder washing stations across Sumatra, West Java, and Flores. Each lot is small-batch roasted on cast-iron drums and rested for balanced sweetness.',
      highlightStat: '12+ partner washing stations',
      secondaryStat: 'Small-batch roasted Tue & Fri',
      imageUrl: '/prototype-roast-craft/pourover.png',
    },
  },
  gallery: {
    type: 'gallery',
    region: 'sections',
    label: 'Gallery',
    description: 'Photo showcase of the roastery bar, pours, and packaging.',
    icon: 'Images',
    defaultContent: {
      title: 'Inside the roastery bar',
      subtitle: 'Morning cupping sessions, hand-poured V60, and bottled cold brew.',
      images: [
        { url: '/prototype-roast-craft/hero.png', caption: 'Cihapit tasting counter' },
        { url: '/prototype-roast-craft/pourover.png', caption: 'Single-origin V60 brew' },
        { url: '/prototype-roast-craft/gayo.png', caption: 'Aceh Gayo Pantan Musara' },
        { url: '/prototype-roast-craft/coldbrew.png', caption: '18-hour cold brew bottles' },
      ],
    },
  },
  operating_hours: {
    type: 'operating_hours',
    region: 'sections',
    label: 'Operating hours',
    description: 'Roastery address, daily opening schedule, and dispatch times.',
    icon: 'Clock',
    defaultContent: {
      title: 'Visit the Bandung tasting bar',
      subtitle: 'Walk in for espresso and matcha flights, or schedule pickup from Cihapit.',
      address: 'Jl. Cihapit No. 28, Bandung Wetan, Bandung 40114',
      note: 'Public cupping every Saturday at 10:00 WIB.',
      schedules: [
        { day: 'Monday – Friday', hours: '07:30 – 20:00 WIB', isOpen: true },
        { day: 'Saturday', hours: '08:00 – 21:00 WIB', isOpen: true },
        { day: 'Sunday', hours: '08:00 – 18:00 WIB', isOpen: true },
      ],
    },
  },
  reviews: {
    type: 'reviews',
    region: 'sections',
    label: 'Reviews',
    description: 'Customer notes from home brewers and partner cafés.',
    icon: 'MessageSquareQuote',
    defaultContent: {
      title: 'Notes from regular brewers',
      subtitle: 'Feedback from subscribers and Bandung tasting bar guests.',
    },
  },
  storefront_footer: {
    type: 'storefront_footer',
    region: 'footer',
    label: 'Storefront footer',
    description: 'Closing brand summary, links, and roastery contact info.',
    icon: 'PanelBottom',
    defaultContent: {
      tagline: 'Small-batch Indonesian specialty coffee roasted in Bandung.',
      copyright: '© 2026 Kopi Nusantara Roastery',
      links: [
        { label: 'Roasts', href: '#catalog' },
        { label: 'Story', href: '#story' },
        { label: 'Hours', href: '#hours' },
      ],
    },
  },
  whatsapp_button: {
    type: 'whatsapp_button',
    region: 'footer',
    label: 'WhatsApp chat button',
    description: 'Direct WhatsApp chat shortcut anchored at the storefront footer.',
    icon: 'MessageCircle',
    defaultContent: {
      label: 'Chat on WhatsApp',
      greeting: 'Hi Kopi Nusantara, I would like to ask about today’s roast menu.',
    },
  },
}

export const ROAST_CRAFT_MANIFEST: ThemeManifest = {
  id: 'roast-craft',
  name: 'Roast Craft',
  tagline: 'Warm editorial specialty coffee & artisanal craft storefront',
  previewImage: '/prototype-roast-craft/theme-roast-craft.png',
  allowedBlocks: {
    header: ['announcement_bar', 'header_nav'],
    sections: [
      'hero',
      'featured_categories',
      'catalog_grid',
      'story',
      'gallery',
      'operating_hours',
      'reviews',
    ],
    footer: ['storefront_footer', 'whatsapp_button'],
  },
  palette: {
    background: '#FAF6F0',
    surface: '#FFFFFF',
    foreground: '#211812',
    muted: '#6E5B4F',
    primary: '#7C4D2B',
    primaryForeground: '#FFFDF9',
    accent: '#C47D3B',
    border: '#E6DDD2',
  },
  typography: {
    headingFont: 'Georgia, Cambria, "Times New Roman", serif',
    bodyFont: 'var(--font-sans), system-ui, sans-serif',
  },
}

export const UPCOMING_THEMES: UpcomingTheme[] = [
  {
    id: 'botanical-brew',
    name: 'Botanical Brew',
    tagline: 'Skincare & artisan goods',
    badge: 'Soon',
    accentColor: '#3F624D',
  },
  {
    id: 'warm-editorial',
    name: 'Warm Editorial',
    tagline: 'Apparel & studio',
    badge: 'Soon',
    accentColor: '#9A3412',
  },
  {
    id: 'bright-retail',
    name: 'Bright Retail',
    tagline: 'Bakery, treats & drinks',
    badge: 'Soon',
    accentColor: '#EA580C',
  },
  {
    id: 'gallery-grid',
    name: 'Gallery Grid',
    tagline: 'Print & collectibles',
    badge: 'Soon',
    accentColor: '#4338CA',
  },
  {
    id: 'dark-kinetic',
    name: 'Dark Kinetic',
    tagline: 'Activewear & gear',
    badge: 'Soon',
    accentColor: '#18181B',
  },
  {
    id: 'pantry-list',
    name: 'Pantry List',
    tagline: 'Small-batch pantry & snacks',
    badge: 'Soon',
    accentColor: '#B45309',
  },
  {
    id: 'mono-minimal',
    name: 'Mono Minimal',
    tagline: 'Clean catalog & wholesale',
    badge: 'Soon',
    accentColor: '#374151',
  },
]

export const INITIAL_ROAST_CRAFT_BLOCKS: StorefrontBlock[] = [
  {
    id: 'blk_announcement_1',
    region: 'header',
    type: 'announcement_bar',
    sortOrder: 0,
    isVisible: true,
    content: { ...BLOCK_CATALOG.announcement_bar.defaultContent },
  },
  {
    id: 'blk_header_nav_1',
    region: 'header',
    type: 'header_nav',
    sortOrder: 1,
    isVisible: true,
    content: { ...BLOCK_CATALOG.header_nav.defaultContent },
  },
  {
    id: 'blk_hero_1',
    region: 'sections',
    type: 'hero',
    sortOrder: 0,
    isVisible: true,
    content: { ...BLOCK_CATALOG.hero.defaultContent },
  },
  {
    id: 'blk_featured_categories_1',
    region: 'sections',
    type: 'featured_categories',
    sortOrder: 1,
    isVisible: true,
    content: { ...BLOCK_CATALOG.featured_categories.defaultContent },
  },
  {
    id: 'blk_catalog_grid_1',
    region: 'sections',
    type: 'catalog_grid',
    sortOrder: 2,
    isVisible: true,
    content: {
      ...BLOCK_CATALOG.catalog_grid.defaultContent,
      title: 'Best-selling roasts',
    },
  },
  {
    id: 'blk_story_1',
    region: 'sections',
    type: 'story',
    sortOrder: 3,
    isVisible: true,
    content: {
      ...BLOCK_CATALOG.story.defaultContent,
      title: 'Our roasting story',
    },
  },
  {
    id: 'blk_operating_hours_1',
    region: 'sections',
    type: 'operating_hours',
    sortOrder: 4,
    isVisible: true,
    content: { ...BLOCK_CATALOG.operating_hours.defaultContent },
  },
  {
    id: 'blk_reviews_1',
    region: 'sections',
    type: 'reviews',
    sortOrder: 5,
    isVisible: true,
    content: { ...BLOCK_CATALOG.reviews.defaultContent },
  },
  {
    id: 'blk_footer_1',
    region: 'footer',
    type: 'storefront_footer',
    sortOrder: 0,
    isVisible: true,
    content: { ...BLOCK_CATALOG.storefront_footer.defaultContent },
  },
  {
    id: 'blk_whatsapp_1',
    region: 'footer',
    type: 'whatsapp_button',
    sortOrder: 1,
    isVisible: true,
    content: { ...BLOCK_CATALOG.whatsapp_button.defaultContent },
  },
]

const REGION_ORDER: Record<StorefrontRegion, number> = {
  header: 0,
  sections: 1,
  footer: 2,
}

function normalizeBlocks(blocks: StorefrontBlock[]): StorefrontBlock[] {
  const grouped: Record<StorefrontRegion, StorefrontBlock[]> = {
    header: [],
    sections: [],
    footer: [],
  }

  for (const block of blocks) {
    grouped[block.region].push(block)
  }

  const normalized: StorefrontBlock[] = []
  for (const region of ['header', 'sections', 'footer'] as const) {
    const sorted = [...grouped[region]].sort((a, b) => a.sortOrder - b.sortOrder)
    sorted.forEach((block, idx) => {
      normalized.push({ ...block, sortOrder: idx })
    })
  }

  return normalized.sort((a, b) => {
    const regionDiff = REGION_ORDER[a.region] - REGION_ORDER[b.region]
    return regionDiff !== 0 ? regionDiff : a.sortOrder - b.sortOrder
  })
}

export function getRegionBlocks(
  blocks: StorefrontBlock[],
  region: StorefrontRegion,
): StorefrontBlock[] {
  return blocks
    .filter(block => block.region === region)
    .sort((a, b) => a.sortOrder - b.sortOrder)
}

export function addBlock(
  blocks: StorefrontBlock[],
  region: StorefrontRegion,
  type: BlockType,
  index?: number,
): StorefrontBlock[] {
  const def = BLOCK_CATALOG[type]
  const regionBlocks = getRegionBlocks(blocks, region)
  const insertIndex =
    index === undefined ? regionBlocks.length : Math.max(0, Math.min(index, regionBlocks.length))

  const nextId = `blk_${type}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
  const newBlock: StorefrontBlock = {
    id: nextId,
    region,
    type,
    sortOrder: insertIndex,
    isVisible: true,
    content: structuredClone(def.defaultContent),
  }

  const nextRegionBlocks = [...regionBlocks]
  nextRegionBlocks.splice(insertIndex, 0, newBlock)

  const otherBlocks = blocks.filter(block => block.region !== region)
  const indexedRegionBlocks = nextRegionBlocks.map((block, idx) => ({
    ...block,
    sortOrder: idx,
  }))

  return normalizeBlocks([...otherBlocks, ...indexedRegionBlocks])
}

export function deleteBlock(blocks: StorefrontBlock[], blockId: string): StorefrontBlock[] {
  const filtered = blocks.filter(block => block.id !== blockId)
  if (filtered.length === blocks.length) return blocks
  return normalizeBlocks(filtered)
}

export function moveBlock(
  blocks: StorefrontBlock[],
  blockId: string,
  directionOrIndex: 'up' | 'down' | number,
): StorefrontBlock[] {
  const target = blocks.find(block => block.id === blockId)
  if (!target) return blocks

  const regionBlocks = getRegionBlocks(blocks, target.region)
  const currentIndex = regionBlocks.findIndex(block => block.id === blockId)
  if (currentIndex === -1) return blocks

  let nextIndex = currentIndex
  if (directionOrIndex === 'up') {
    nextIndex = currentIndex - 1
  } else if (directionOrIndex === 'down') {
    nextIndex = currentIndex + 1
  } else {
    nextIndex = directionOrIndex
  }

  nextIndex = Math.max(0, Math.min(nextIndex, regionBlocks.length - 1))
  if (nextIndex === currentIndex) return blocks

  const reordered = [...regionBlocks]
  const [moved] = reordered.splice(currentIndex, 1)
  reordered.splice(nextIndex, 0, moved)

  const otherBlocks = blocks.filter(block => block.region !== target.region)
  const indexedRegionBlocks = reordered.map((block, idx) => ({
    ...block,
    sortOrder: idx,
  }))

  return normalizeBlocks([...otherBlocks, ...indexedRegionBlocks])
}

export function toggleBlockVisibility(
  blocks: StorefrontBlock[],
  blockId: string,
): StorefrontBlock[] {
  return blocks.map(block =>
    block.id === blockId ? { ...block, isVisible: !block.isVisible } : block,
  )
}

export function updateBlockContent(
  blocks: StorefrontBlock[],
  blockId: string,
  patch: Record<string, unknown>,
): StorefrontBlock[] {
  return blocks.map(block =>
    block.id === blockId
      ? {
        ...block,
        content: {
          ...block.content,
          ...patch,
        },
      }
      : block,
  )
}

export function createHistory<T = StorefrontBlock[]>(initial: T, maxSteps = 50): HistoryState<T> {
  return {
    past: [],
    present: initial,
    future: [],
    maxSteps,
  }
}

export function pushHistory<T = StorefrontBlock[]>(
  state: HistoryState<T>,
  next: T,
): HistoryState<T> {
  const nextPast = [...state.past, state.present]
  if (nextPast.length > state.maxSteps) {
    nextPast.splice(0, nextPast.length - state.maxSteps)
  }
  return {
    ...state,
    past: nextPast,
    present: next,
    future: [],
  }
}

export function undoHistory<T = StorefrontBlock[]>(state: HistoryState<T>): HistoryState<T> {
  if (state.past.length === 0) return state
  const previous = state.past[state.past.length - 1]
  const nextPast = state.past.slice(0, -1)
  return {
    ...state,
    past: nextPast,
    present: previous,
    future: [state.present, ...state.future].slice(0, state.maxSteps),
  }
}

export function redoHistory<T = StorefrontBlock[]>(state: HistoryState<T>): HistoryState<T> {
  if (state.future.length === 0) return state
  const [next, ...restFuture] = state.future
  return {
    ...state,
    past: [...state.past, state.present].slice(-state.maxSteps),
    present: next,
    future: restFuture,
  }
}
