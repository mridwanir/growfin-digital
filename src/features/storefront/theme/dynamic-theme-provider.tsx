import type { CSSProperties, ReactNode } from 'react'

import { cn } from 'cn'

import { generateThemePalette } from '@/lib/color-utils'

import { ROAST_CRAFT_MANIFEST } from './roast-craft'

export interface DynamicThemeProviderProps {
  children: ReactNode
  themeColor?: string
  className?: string
  style?: CSSProperties
  as?: 'div' | 'main' | 'section'
}

const HEX_COLOR_PATTERN = /^#?(?:[0-9a-f]{3}){1,2}$/i

function resolveStorefrontTokens(themeColor?: string) {
  const defaults = ROAST_CRAFT_MANIFEST.defaultTokens
  const trimmed = themeColor?.trim()

  if (!trimmed || !HEX_COLOR_PATTERN.test(trimmed)) {
    return defaults
  }

  const normalized = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
  if (normalized.toLowerCase() === defaults.accent.toLowerCase()) {
    return defaults
  }

  const palette = generateThemePalette(normalized)
  return {
    accent: palette.primary,
    accentDark: palette.dark,
    accentHover: palette.hover,
    accentSubtle: palette.light,
  }
}

export function DynamicThemeProvider({
  children,
  themeColor,
  className,
  style: explicitStyle,
  as: Component = 'div',
}: DynamicThemeProviderProps) {
  const tokens = resolveStorefrontTokens(themeColor)

  const themeStyle = {
    '--storefront-accent': tokens.accent,
    '--storefront-accent-dark': tokens.accentDark,
    '--storefront-accent-hover': tokens.accentHover,
    '--storefront-accent-subtle': tokens.accentSubtle,
    ...explicitStyle,
  } as CSSProperties

  return (
    <Component className={cn('min-h-screen font-sans', className)} style={themeStyle}>
      {children}
    </Component>
  )
}
