import type { StorefrontBlock, StorefrontTheme } from '@/lib/schemas/storefront'

import { ROAST_CRAFT_MANIFEST } from './theme/roast-craft'

export const DEFAULT_STOREFRONT_THEME: StorefrontTheme = {
  fontFamily: 'font-sans',
  layoutId: ROAST_CRAFT_MANIFEST.id,
  themeColor: ROAST_CRAFT_MANIFEST.defaultTokens.accent,
}

export const DEFAULT_STOREFRONT_BLOCKS: StorefrontBlock[] = ROAST_CRAFT_MANIFEST.defaultBlocks
