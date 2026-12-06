'use client'

import type { LocaleSwitcherVariant, PlatformLocaleSwitcherProps } from './platform-locale-switcher'

import {
  usePathname as useMarketingPathname,
  useRouter as useMarketingRouter,
} from '@/i18n/navigation'
import { persistLocaleCookie } from '@/lib/i18n/locales'

import { LocaleToggleView, PlatformLocaleSwitcher } from './platform-locale-switcher'

export type { LocaleSwitcherVariant }

type LocaleSwitcherMode = 'marketing' | 'platform'

export interface LocaleSwitcherProps extends PlatformLocaleSwitcherProps {
  mode: LocaleSwitcherMode
}

function MarketingLocaleSwitcher({
  className,
  currentLocale,
  variant,
}: Omit<LocaleSwitcherProps, 'mode'>) {
  const pathname = useMarketingPathname()
  const router = useMarketingRouter()
  return (
    <LocaleToggleView
      className={className}
      currentLocale={currentLocale}
      variant={variant}
      onSelectLocale={nextLocale => {
        persistLocaleCookie(nextLocale)
        router.replace(pathname, { locale: nextLocale })
      }}
    />
  )
}

export function LocaleSwitcher({
  className,
  currentLocale,
  mode,
  variant = 'default',
}: LocaleSwitcherProps) {
  if (mode === 'marketing') {
    return (
      <MarketingLocaleSwitcher
        className={className}
        currentLocale={currentLocale}
        variant={variant}
      />
    )
  }

  return (
    <PlatformLocaleSwitcher className={className} currentLocale={currentLocale} variant={variant} />
  )
}
