'use client'

import type { AppLocale } from '@/lib/i18n/locales'

import { useRouter as usePlatformRouter } from 'next/navigation'

import { NEXT_LOCALE_COOKIE, SUPPORTED_LOCALES } from '@/lib/i18n/locales'
import { cn } from '@/lib/utils'

export type LocaleSwitcherMode = 'marketing' | 'platform'
export type LocaleSwitcherVariant = 'default' | 'pill'

export interface PlatformLocaleSwitcherProps {
  className?: string
  currentLocale: AppLocale
  variant?: LocaleSwitcherVariant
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

export interface LocaleToggleViewProps {
  className?: string
  currentLocale: AppLocale
  variant?: LocaleSwitcherVariant
  onSelectLocale: (nextLocale: AppLocale) => void
}

export function LocaleToggleView({
  className,
  currentLocale,
  variant = 'default',
  onSelectLocale,
}: LocaleToggleViewProps) {
  const labels = LOCALE_SWITCHER_LABELS[currentLocale]
  const isPill = variant === 'pill'

  return (
    <div
      aria-label={labels.label}
      role="group"
      className={cn(
        isPill
          ? 'bg-sunken inline-flex items-center gap-0.5 rounded-full p-[3px]'
          : 'border-control bg-sunken inline-flex items-center gap-0.5 rounded-md border p-1',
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
              'focus-visible:outline-focus inline-flex cursor-pointer items-center justify-center transition-colors select-none focus-visible:outline-2 focus-visible:outline-offset-2',
              isPill
                ? 'text-caption h-7 min-w-9 rounded-full px-3'
                : 'text-ui h-9 min-w-10 rounded-sm px-2.5 font-medium',
              isActive
                ? isPill
                  ? 'bg-card text-primary shadow-raised font-semibold'
                  : 'bg-card text-primary shadow-xs'
                : isPill
                  ? 'text-secondary hover:text-primary bg-transparent font-medium'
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

export function PlatformLocaleSwitcher({
  className,
  currentLocale,
  variant = 'default',
}: PlatformLocaleSwitcherProps) {
  const router = usePlatformRouter()

  return (
    <LocaleToggleView
      className={className}
      currentLocale={currentLocale}
      variant={variant}
      onSelectLocale={nextLocale => {
        persistLocaleCookie(nextLocale)
        router.refresh()
      }}
    />
  )
}
