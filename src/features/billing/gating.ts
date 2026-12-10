import type { PlanFeatures } from './plans'
import type { StorefrontBlock } from '@/db/schema/storefront'

/**
 * Plan gating as pure functions (blueprint section 2.2, design K5). The same functions guard three
 * places: catalog writes (reject new restricted values), the storefront render (hide restricted
 * data), and the editor publish (drop restricted button labels).
 *
 * Existing restricted values are never deleted by gating: they stay stored and dormant, and show
 * again after an upgrade.
 */

export type RestrictedProductField =
  | 'imageGallery'
  | 'originalPrice'
  | 'specifications'
  | 'variantPriceModifier'

interface GateOption {
  label?: string
  priceModifier?: number | null
}

interface GateVariant {
  name?: string
  options?: readonly GateOption[] | null
}

export interface GateProduct {
  imageGallery?: readonly string[] | null
  originalPrice?: number | null
  specifications?: readonly { label: string; value: string }[] | null
  variants?: readonly GateVariant[] | null
}

type GateFeatures = Pick<PlanFeatures, 'marketplaceCatalog' | 'promo'>

function variantHasPriceModifier(variant: GateVariant): boolean {
  return (variant.options ?? []).some(option => (option.priceModifier ?? 0) !== 0)
}

/**
 * Removes restricted data from a product for display. Variant groups that carry a price modifier
 * are removed whole, because showing the options without their price would put a wrong total in the
 * WhatsApp message.
 */
export function sanitizeProductForPlan<T extends GateProduct>(
  product: T,
  features: GateFeatures,
): T {
  let result = product
  if (!features.promo && product.originalPrice != null) {
    result = { ...result, originalPrice: null }
  }
  if (!features.marketplaceCatalog) {
    if (product.imageGallery && product.imageGallery.length > 0) {
      result = { ...result, imageGallery: [] }
    }
    if (product.specifications && product.specifications.length > 0) {
      result = { ...result, specifications: [] }
    }
    if (product.variants?.some(variantHasPriceModifier)) {
      result = { ...result, variants: product.variants.filter(v => !variantHasPriceModifier(v)) }
    }
  }
  return result
}

function nonZeroModifierKeys(variants: readonly GateVariant[] | null | undefined): Set<string> {
  const keys = new Set<string>()
  for (const variant of variants ?? []) {
    for (const option of variant.options ?? []) {
      if ((option.priceModifier ?? 0) !== 0) {
        keys.add(`${variant.name ?? ''}\u0000${option.label ?? ''}\u0000${option.priceModifier}`)
      }
    }
  }
  return keys
}

/**
 * Lists the restricted fields that `input` would newly set or change compared with `existing`.
 * Values that are unchanged (dormant data, resent by the form) and removals are allowed, so an
 * owner who dropped to a lower plan can still edit other fields and can clear restricted ones.
 * `input` holds only the fields being written; an `undefined` field is not being written.
 */
export function findRestrictedProductWrites(
  input: GateProduct,
  existing: GateProduct | null,
  features: GateFeatures,
): RestrictedProductField[] {
  const violations: RestrictedProductField[] = []

  if (
    !features.promo &&
    input.originalPrice !== undefined &&
    input.originalPrice !== null &&
    input.originalPrice !== (existing?.originalPrice ?? null)
  ) {
    violations.push('originalPrice')
  }

  if (features.marketplaceCatalog) {
    return violations
  }

  if (input.imageGallery) {
    const known = new Set(existing?.imageGallery ?? [])
    if (input.imageGallery.some(url => !known.has(url))) {
      violations.push('imageGallery')
    }
  }

  if (input.specifications) {
    const known = new Set((existing?.specifications ?? []).map(spec => JSON.stringify(spec)))
    if (input.specifications.some(spec => !known.has(JSON.stringify(spec)))) {
      violations.push('specifications')
    }
  }

  if (input.variants) {
    const known = nonZeroModifierKeys(existing?.variants)
    for (const key of nonZeroModifierKeys(input.variants)) {
      if (!known.has(key)) {
        violations.push('variantPriceModifier')
        break
      }
    }
  }

  return violations
}

function stripCtaLabels(block: StorefrontBlock): StorefrontBlock {
  if (block.type === 'hero') {
    const content = { ...block.content }
    delete content.primaryButtonText
    delete content.secondaryButtonText
    delete content.whatsappButtonText
    return { ...block, content }
  }
  if (block.type === 'announcement_bar') {
    const content = { ...block.content }
    delete content.linkLabel
    return { ...block, content }
  }
  if (block.type === 'whatsapp_button') {
    const content = { ...block.content }
    delete content.label
    return { ...block, content }
  }
  return block
}

/**
 * Drops custom button labels from blocks when the plan has no promo feature. Used when a draft is
 * published and when the storefront renders, never when a draft is saved (a Trial draft shows the
 * features off).
 */
export function sanitizeBlocksForPlan(
  blocks: StorefrontBlock[],
  features: Pick<PlanFeatures, 'promo'>,
): StorefrontBlock[] {
  return features.promo ? blocks : blocks.map(stripCtaLabels)
}
