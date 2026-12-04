import type {
  HeaderNavContent,
  StorefrontBlock,
  StorefrontBlockType,
  StorefrontRegion,
} from '../types'
import type { StorefrontSection } from '@/db/schema/storefront'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { getThemeManifest } from '../theme/manifest'
import {
  buildStorefrontConfigSchema,
  LEGACY_SECTION_TYPES,
  STOREFRONT_BLOCK_TYPES,
  STOREFRONT_REGIONS,
} from './schema'

type RawBlockRecord = Record<string, unknown>

const LEGACY_TYPE_SET = new Set<string>(LEGACY_SECTION_TYPES)
const MODERN_TYPE_SET = new Set<string>(STOREFRONT_BLOCK_TYPES)
const REGION_SET = new Set<string>(STOREFRONT_REGIONS)

const LEGACY_TYPE_TO_MODERN: Record<string, StorefrontBlockType> = {
  catalog: 'catalog_grid',
  footer: 'storefront_footer',
  gallery: 'gallery',
  hero: 'hero',
  operating_hours: 'operating_hours',
  reviews: 'reviews',
}

const DEFAULT_REGION_BY_BLOCK_TYPE: Record<StorefrontBlockType, StorefrontRegion> = {
  announcement_bar: 'header',
  catalog_grid: 'sections',
  featured_categories: 'sections',
  gallery: 'sections',
  header_nav: 'header',
  hero: 'sections',
  operating_hours: 'sections',
  reviews: 'sections',
  storefront_footer: 'footer',
  story: 'sections',
  whatsapp_button: 'footer',
}

function isPlainRecord(value: unknown): value is RawBlockRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidRegion(value: unknown): value is StorefrontRegion {
  return typeof value === 'string' && REGION_SET.has(value)
}

function isLegacyEntry(entry: RawBlockRecord): boolean {
  if (!isValidRegion(entry.region)) {
    return true
  }
  return entry.type === 'catalog' || entry.type === 'footer'
}

function resolveBlockType(rawType: unknown): string {
  if (typeof rawType !== 'string') {
    return ''
  }
  if (rawType in LEGACY_TYPE_TO_MODERN) {
    return LEGACY_TYPE_TO_MODERN[rawType]
  }
  return rawType
}

function resolveRegion(rawEntry: RawBlockRecord, resolvedType: string): StorefrontRegion | unknown {
  if (rawEntry.type === 'catalog') {
    return 'sections'
  }
  if (rawEntry.type === 'footer') {
    return 'footer'
  }
  if (isValidRegion(rawEntry.region)) {
    return rawEntry.region
  }
  if (MODERN_TYPE_SET.has(resolvedType)) {
    return DEFAULT_REGION_BY_BLOCK_TYPE[resolvedType as StorefrontBlockType]
  }
  return rawEntry.region
}

function resolveUniqueId(rawId: unknown, fallbackPrefix: string, existingIds: Set<string>): string {
  if (typeof rawId === 'string' && rawId.trim().length > 0) {
    existingIds.add(rawId)
    return rawId
  }
  let candidate = fallbackPrefix
  let counter = 1
  while (existingIds.has(candidate)) {
    candidate = `${fallbackPrefix}-${counter}`
    counter += 1
  }
  existingIds.add(candidate)
  return candidate
}

interface PendingBlock {
  content: Record<string, unknown>
  id: string
  isVisible: boolean
  originalIndex: number
  rawSortOrder: number
  region: StorefrontRegion
  type: StorefrontBlockType
}

function toPendingBlock(
  entry: RawBlockRecord,
  index: number,
  existingIds: Set<string>,
  tCommon?: LocaleTranslator<'common'>,
): PendingBlock {
  const rawType = entry.type
  const resolvedType =
    typeof rawType === 'string' && LEGACY_TYPE_SET.has(rawType)
      ? LEGACY_TYPE_TO_MODERN[rawType]
      : resolveBlockType(rawType)
  const resolvedRegion = resolveRegion(entry, resolvedType)
  const content = isPlainRecord(entry.content) ? { ...entry.content } : {}
  const isVisible = typeof entry.isVisible === 'boolean' ? entry.isVisible : true
  const rawSortOrder =
    typeof entry.sortOrder === 'number' && Number.isFinite(entry.sortOrder)
      ? entry.sortOrder
      : index + 1

  if (!isValidRegion(resolvedRegion) || !MODERN_TYPE_SET.has(resolvedType)) {
    // Delegate to StorefrontConfigSchema so callers receive a structured ZodError
    buildStorefrontConfigSchema(tCommon).parse({
      sections: [
        {
          id: typeof entry.id === 'string' ? entry.id : '',
          type: resolvedType,
          content,
          isVisible,
          region: resolvedRegion,
          sortOrder: rawSortOrder,
        },
      ],
    })
    throw new Error(`Invalid storefront block at index ${index}`)
  }

  const typedType = resolvedType as StorefrontBlockType
  const id = resolveUniqueId(entry.id, `blk-${typedType}-${index + 1}`, existingIds)

  return {
    id,
    type: typedType,
    content,
    isVisible,
    originalIndex: index,
    rawSortOrder,
    region: resolvedRegion,
  }
}

export function normalizeStorefrontBlocks(
  rawBlocks: readonly (StorefrontBlock | StorefrontSection | RawBlockRecord)[] | null | undefined,
  tCommon?: LocaleTranslator<'common'>,
): StorefrontBlock[] {
  if (!Array.isArray(rawBlocks) || rawBlocks.length === 0) {
    return []
  }

  const entries: RawBlockRecord[] = rawBlocks.map((item, idx) => {
    if (!isPlainRecord(item)) {
      throw new Error(`Invalid storefront block entry at index ${idx}`)
    }
    return item
  })

  const legacyRow = entries.some(isLegacyEntry)
  const existingIds = new Set<string>()
  for (const entry of entries) {
    if (typeof entry.id === 'string' && entry.id.trim().length > 0) {
      existingIds.add(entry.id)
    }
  }

  const byRegion: Record<StorefrontRegion, PendingBlock[]> = {
    footer: [],
    header: [],
    sections: [],
  }

  let hasHeaderNav = false

  entries.forEach((entry, index) => {
    const pending = toPendingBlock(entry, index, existingIds, tCommon)
    if (pending.type === 'header_nav') {
      hasHeaderNav = true
    }
    byRegion[pending.region].push(pending)
  })

  if (legacyRow && !hasHeaderNav) {
    const headerNavId = resolveUniqueId(undefined, 'blk-header-nav', existingIds)
    byRegion.header.push({
      id: headerNavId,
      type: 'header_nav',
      isVisible: true,
      originalIndex: entries.length,
      rawSortOrder: Number.MAX_SAFE_INTEGER,
      region: 'header',
      content: {
        showSearch: true,
        showTray: true,
      },
    })
  }

  const normalized: StorefrontBlock[] = []

  for (const region of STOREFRONT_REGIONS) {
    const regionItems = byRegion[region].sort((a, b) => {
      if (a.rawSortOrder !== b.rawSortOrder) {
        return a.rawSortOrder - b.rawSortOrder
      }
      return a.originalIndex - b.originalIndex
    })

    regionItems.forEach((item, idx) => {
      normalized.push({
        id: item.id,
        type: item.type as StorefrontBlockType,
        content: item.content,
        isVisible: item.isVisible,
        region: item.region,
        sortOrder: idx + 1,
      })
    })
  }

  return buildStorefrontConfigSchema(tCommon).parse({ sections: normalized })
    .sections as StorefrontBlock[]
}

export function getRegionBlocks<T extends Pick<StorefrontBlock, 'region' | 'sortOrder'>>(
  blocks: readonly T[],
  region: StorefrontRegion,
): T[] {
  return blocks.filter(block => block.region === region).sort((a, b) => a.sortOrder - b.sortOrder)
}

export function hasVisibleHeaderNav(
  config?: {
    sections?: ReadonlyArray<StorefrontBlock | StorefrontSection> | null
    theme?: { layoutId?: string | null } | null
  } | null,
): boolean {
  const manifest = getThemeManifest(config?.theme?.layoutId)
  const entries: ReadonlyArray<StorefrontBlock | StorefrontSection> =
    config?.sections && config.sections.length > 0 ? config.sections : manifest.defaultBlocks
  return entries.some(
    entry =>
      entry.isVisible &&
      entry.type === 'header_nav' &&
      (entry.content as HeaderNavContent | undefined)?.showTray !== false,
  )
}
