'use client'

import type { StorefrontFloatingSafetyTriggerLabels } from '../i18n'

import { cn } from 'cn'
import { ShoppingBagIcon } from 'lucide-react'

import { formatCurrency, useCartItemCount, useCartTotal } from '../cart'
import { DEFAULT_FLOATING_SAFETY_TRIGGER_LABELS, formatChromeTemplate } from '../i18n'
import { useOptionalStorefrontIntent } from './context'

export interface StorefrontIntentFloatingSafetyTriggerProps {
  className?: string
  hasVisibleHeaderNav?: boolean
  labels?: Partial<StorefrontFloatingSafetyTriggerLabels>
  onOpenSheet?: () => void
}

export function StorefrontIntentFloatingSafetyTrigger({
  className,
  hasVisibleHeaderNav,
  labels,
  onOpenSheet,
}: StorefrontIntentFloatingSafetyTriggerProps) {
  const intent = useOptionalStorefrontIntent()
  const itemCount = useCartItemCount()
  const total = useCartTotal()

  const resolvedHasVisibleHeaderNav = hasVisibleHeaderNav ?? intent?.hasVisibleHeaderNav ?? false
  if (resolvedHasVisibleHeaderNav || itemCount <= 0) {
    return null
  }

  const resolvedLabels: StorefrontFloatingSafetyTriggerLabels = {
    ...(intent?.chrome.floatingSafetyTrigger ?? DEFAULT_FLOATING_SAFETY_TRIGGER_LABELS),
    ...labels,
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
          aria-label={formatChromeTemplate(resolvedLabels.ariaLabel, {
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
              <div className="text-xs opacity-90">
                {formatChromeTemplate(resolvedLabels.itemCount, { count: itemCount })}
              </div>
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
