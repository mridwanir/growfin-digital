'use client'

import type { AppLocale } from '@/lib/i18n/locales'

import { useRouter as usePlatformRouter } from 'next/navigation'

import {
  usePathname as useMarketingPathname,
  useRouter as useMarketingRouter,
} from '@/i18n/navigation'
import { NEXT_LOCALE_COOKIE, SUPPORTED_LOCALES } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

export type LocaleSwitcherMode = 'marketing' | 'platform'

export interface LocaleSwitcherProps {
  className?: string
  currentLocale: AppLocale
  mode: LocaleSwitcherMode
}

const LOCALE_SWITCHER_LABELS = {
  id: {
    id: 'ID',
    en: 'EN',
    label: 'Pilih bahasa',
    switchToEn: 'Ganti ke English',
    switchToId: 'Ganti ke Bahasa Indonesia',
  },
  en: {
    id: 'ID',
    en: 'EN',
    label: 'Select language',
    switchToEn: 'Switch to English',
    switchToId: 'Switch to Indonesian',
  },
} as const

function persistLocaleCookie(nextLocale: AppLocale) {
  document.cookie = `${NEXT_LOCALE_COOKIE}=${nextLocale}; Path=/; Max-Age=31536000; SameSite=Lax`
}

interface LocaleToggleViewProps {
  className?: string
  currentLocale: AppLocale
  onSelectLocale: (nextLocale: AppLocale) => void
}

function LocaleToggleView({ className, currentLocale, onSelectLocale }: LocaleToggleViewProps) {
  const labels = LOCALE_SWITCHER_LABELS[currentLocale]

  return (
    <div
      aria-label={labels.label}
      role="group"
      className={cn(
        'border-control bg-sunken inline-flex items-center gap-0.5 rounded-md border p-1',
        className,
      )}
    >
      {SUPPORTED_LOCALES.map(localeOption => {
        const isActive = localeOption === currentLocale
        const buttonAriaLabel = localeOption === 'en' ? labels.switchToEn : labels.switchToId
        const buttonText = localeOption === 'en' ? labels.en : labels.id

        return (
          <button
            key={localeOption}
            aria-label={buttonAriaLabel}
            aria-pressed={isActive}
            type="button"
            onClick={() => {
              if (!isActive) {
                onSelectLocale(localeOption)
              }
            }}
            className={cn(
              'text-ui focus-visible:outline-focus inline-flex h-9 min-w-10 cursor-pointer items-center justify-center rounded-sm px-2.5 font-medium transition-colors select-none focus-visible:outline-2 focus-visible:outline-offset-2',
              isActive
                ? 'bg-card text-primary shadow-xs'
                : 'text-secondary hover:text-primary bg-transparent',
            )}
          >
            {buttonText}
          </button>
        )
      })}
    </div>
  )
}

function MarketingLocaleSwitcher({ className, currentLocale }: Omit<LocaleSwitcherProps, 'mode'>) {
  const pathname = useMarketingPathname()
  const router = useMarketingRouter()

  return (
    <LocaleToggleView
      className={className}
      currentLocale={currentLocale}
      onSelectLocale={nextLocale => {
        persistLocaleCookie(nextLocale)
        router.replace(pathname, { locale: nextLocale })
      }}
    />
  )
}

function PlatformLocaleSwitcher({ className, currentLocale }: Omit<LocaleSwitcherProps, 'mode'>) {
  const router = usePlatformRouter()

  return (
    <LocaleToggleView
      className={className}
      currentLocale={currentLocale}
      onSelectLocale={nextLocale => {
        persistLocaleCookie(nextLocale)
        router.refresh()
      }}
    />
  )
}

export function LocaleSwitcher({ className, currentLocale, mode }: LocaleSwitcherProps) {
  if (mode === 'marketing') {
    return <MarketingLocaleSwitcher className={className} currentLocale={currentLocale} />
  }

  return <PlatformLocaleSwitcher className={className} currentLocale={currentLocale} />
}
