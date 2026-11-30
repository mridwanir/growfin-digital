/**
 * Canonical Indonesian Rupiah (IDR) currency formatting and discount calculations.
 */

export { formatCurrency } from '@/lib/i18n/format'

export function hasValidDiscount(
  price: number | null | undefined,
  originalPrice?: number | null | undefined,
): boolean {
  if (price == null || originalPrice == null) return false
  if (!Number.isFinite(price) || !Number.isFinite(originalPrice)) return false
  return originalPrice > price
}

export function getDiscountPercentage(
  price: number | null | undefined,
  originalPrice?: number | null | undefined,
): number {
  if (!hasValidDiscount(price, originalPrice)) return 0
  const p = price as number
  const orig = originalPrice as number
  if (orig <= 0) return 0
  return Math.round(((orig - p) / orig) * 100)
}
