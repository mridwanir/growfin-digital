import type { ThemeManifest } from '../types'

import { ROAST_CRAFT_MANIFEST } from './roast-craft'

export const ROAST_CRAFT_THEME_ID = 'roast-craft' as const

export const ACTIVE_THEMES: ThemeManifest[] = [ROAST_CRAFT_MANIFEST]

export function getThemeManifest(themeId?: string | null): ThemeManifest {
  if (themeId) {
    const matched = ACTIVE_THEMES.find(theme => theme.id === themeId)
    if (matched) {
      return matched
    }
  }

  return ROAST_CRAFT_MANIFEST
}
