'use client'

import type { StorefrontMobileCartBarLabels } from '../i18n'

import { ShoppingBagIcon } from 'lucide-react'

import { DEFAULT_MOBILE_CART_BAR_LABELS, formatChromeTemplate } from '../i18n'
import { formatCurrency, useCartItemCount, useCartTotal } from './index'

export interface MobileCartBarProps {
  labels?: Partial<StorefrontMobileCartBarLabels>
  onOpenCart: () => void
}

export function MobileCartBar(props: MobileCartBarProps) {
  const { labels, onOpenCart } = props
  const resolvedLabels = { ...DEFAULT_MOBILE_CART_BAR_LABELS, ...labels }
  const itemCount = useCartItemCount()
  const total = useCartTotal()
  if (itemCount === 0) {
    return null
  }

  const barElement = (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] md:hidden"
      data-slot="mobile-cart-bar"
    >
      <div className="pointer-events-auto mx-auto max-w-md">
        <button
          className="bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-floating focus-visible:outline-focus flex w-full items-center justify-between rounded-lg px-5 py-3.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-[0.98]"
          data-slot="mobile-cart-open"
          type="button"
          onClick={onOpenCart}
          aria-label={formatChromeTemplate(resolvedLabels.ariaLabel, {
            count: itemCount,
            total: formatCurrency(total),
          })}
        >
          <div className="flex items-center gap-3">
            <div className="relative flex items-center justify-center">
              <ShoppingBagIcon className="size-6" />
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
            {resolvedLabels.viewCart}
          </div>
        </button>
      </div>
    </div>
  )

  return barElement
}
