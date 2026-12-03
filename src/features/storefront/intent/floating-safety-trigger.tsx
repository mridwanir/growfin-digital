'use client'

import type { StorefrontFloatingSafetyTriggerLabels } from '../i18n'
import type { AppLocale } from '@/lib/i18n/locales'

import { cn } from 'cn'
import { ShoppingBagIcon } from 'lucide-react'
import { useMemo } from 'react'
import { createTranslator } from 'use-intl/core'

import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { formatCurrency, useCartItemCount, useCartTotal } from '../cart'
import { useOptionalStorefrontIntent } from './context'

export interface StorefrontIntentFloatingSafetyTriggerProps {
  className?: string
  hasVisibleHeaderNav?: boolean
  labels?: Partial<StorefrontFloatingSafetyTriggerLabels>
  locale?: AppLocale
  onOpenSheet?: () => void
}

export function StorefrontIntentFloatingSafetyTrigger({
  className,
  hasVisibleHeaderNav,
  labels,
  locale,
  onOpenSheet,
}: StorefrontIntentFloatingSafetyTriggerProps) {
  const intent = useOptionalStorefrontIntent()
  const itemCount = useCartItemCount()
  const total = useCartTotal()

  const resolvedLocale = resolveSupportedLocale(locale ?? intent?.locale)
  const resolvedLabels: StorefrontFloatingSafetyTriggerLabels = useMemo(() => {
    if (intent) {
      return {
        ...intent.chrome.floatingSafetyTrigger,
        ...labels,
      }
    }
    if (
      !labels ||
      typeof labels.ariaLabel !== 'string' ||
      typeof labels.itemCount !== 'string' ||
      typeof labels.openLabel !== 'string'
    ) {
      throw new Error(
        'StorefrontIntent.FloatingSafetyTrigger requires StorefrontIntent.Root or explicit labels prop',
      )
    }
    return labels as StorefrontFloatingSafetyTriggerLabels
  }, [intent, labels])
  const t = useMemo(
    () =>
      createTranslator({
        locale: resolvedLocale,
        messages: { floatingSafetyTrigger: resolvedLabels },
        namespace: 'floatingSafetyTrigger',
      }),
    [resolvedLabels, resolvedLocale],
  )

  const resolvedHasVisibleHeaderNav = hasVisibleHeaderNav ?? intent?.hasVisibleHeaderNav ?? false
  if (resolvedHasVisibleHeaderNav || itemCount <= 0) {
    return null
  }

  return (
    <div
      data-slot="floating-safety-trigger"
      className={cn(
        'pointer-events-none fixed inset-x-0 bottom-0 z-40 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]',
        className,
      )}
    >
      <div className="pointer-events-auto mx-auto max-w-md">
        <button
          className="bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-floating focus-visible:outline-focus flex w-full cursor-pointer items-center justify-between rounded-lg px-5 py-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98]"
          data-slot="floating-safety-trigger-button"
          type="button"
          onClick={() => {
            if (onOpenSheet) {
              onOpenSheet()
            } else {
              intent?.setSheetOpen(true)
            }
          }}
          aria-label={t('ariaLabel', {
            count: itemCount,
            total: formatCurrency(total),
          })}
        >
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center">
              <ShoppingBagIcon aria-hidden="true" className="size-6" />
              <span className="bg-raised text-accent-text absolute -top-1.5 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold tabular-nums">
                {itemCount}
              </span>
            </div>
            <div className="text-left">
              <div className="text-xs opacity-90">{t('itemCount', { count: itemCount })}</div>
              <div className="font-bold tabular-nums">{formatCurrency(total)}</div>
            </div>
          </div>
          <div className="flex items-center gap-1 text-sm font-semibold">
            {resolvedLabels.openLabel}
          </div>
        </button>
      </div>
    </div>
  )
}
