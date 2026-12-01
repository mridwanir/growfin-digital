'use client'

import type { ProductWithVariants } from '../catalog'
import type { StorefrontChromeLabels } from '../i18n'
import type { BusinessType, Tenant, TransactionIntent } from '@/db/schema/auth'
import type { ThemeConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { useEffect, useState } from 'react'

import { resolveFulfillmentModes } from '../utils/fulfillment'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp-client'
import {
  MobileCartBar,
  ProductCustomizationDialog,
  StorefrontCartDrawer,
  StorefrontCartProvider,
  useCartActions,
} from './index'

export interface StorefrontClientIslandsProps {
  tenant:
    | Tenant
    | {
        id?: string
        name: string
        [key: string]: unknown
        brandingContent?: Record<string, unknown> | null
        businessType?: BusinessType | null
        category?: string | null
        phone?: string | null
        slug?: string
        themeConfig?: ThemeConfig | Record<string, unknown> | null
        transactionIntent?: TransactionIntent | null
      }
  chrome?: Pick<StorefrontChromeLabels, 'cart' | 'customization' | 'mobileCartBar'> &
    Partial<Pick<StorefrontChromeLabels, 'validation' | 'whatsapp'>>
  locale?: AppLocale
}

function StorefrontClientIslandsContent({ chrome, locale, tenant }: StorefrontClientIslandsProps) {
  const [isCartOpen, setIsCartOpen] = useState(false)
  const [customizingProduct, setCustomizingProduct] = useState<ProductWithVariants | null>(null)
  const { addItem } = useCartActions()

  useEffect(() => {
    const handleOpenCart = () => setIsCartOpen(true)
    const handleSelectProduct = (e: Event) => {
      const customEvent = e as CustomEvent<ProductWithVariants>
      if (customEvent.detail) {
        setCustomizingProduct(customEvent.detail)
      }
    }

    const handleAddToCart = (e: Event) => {
      const customEvent = e as CustomEvent<ProductWithVariants>
      if (customEvent.detail) {
        addItem({
          name: customEvent.detail.name,
          basePrice: customEvent.detail.basePrice,
          productId: customEvent.detail.id,
          quantity: 1,
        })
      }
    }

    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (!target) return
      if (target.closest('[data-action="open-cart"], [data-open-cart]')) {
        setIsCartOpen(true)
      }
    }

    window.addEventListener('growfin:open-cart', handleOpenCart)
    window.addEventListener('growfin:select-product', handleSelectProduct)
    window.addEventListener('growfin:add-to-cart', handleAddToCart)
    document.addEventListener('click', handleClick)

    return () => {
      window.removeEventListener('growfin:open-cart', handleOpenCart)
      window.removeEventListener('growfin:select-product', handleSelectProduct)
      window.removeEventListener('growfin:add-to-cart', handleAddToCart)
      document.removeEventListener('click', handleClick)
    }
  }, [addItem])

  const waNumber = resolveTenantWhatsAppNumber(tenant)
  const themeConfig =
    tenant && typeof tenant === 'object' && 'themeConfig' in tenant
      ? (tenant.themeConfig as ThemeConfig | Record<string, unknown> | null | undefined)
      : undefined
  const fulfillmentModes = resolveFulfillmentModes(
    { businessType: tenant.businessType, category: tenant.category },
    themeConfig,
  )
  return (
    <>
      <MobileCartBar labels={chrome?.mobileCartBar} onOpenCart={() => setIsCartOpen(true)} />
      <StorefrontCartDrawer
        labels={chrome?.cart}
        locale={locale}
        open={isCartOpen}
        validationLabels={chrome?.validation}
        whatsappLabels={chrome?.whatsapp}
        onOpenChange={setIsCartOpen}
        tenant={{
          name: tenant.name,
          fulfillmentModes,
          phone: tenant.phone,
          slug: tenant.slug,
          transactionIntent: tenant.transactionIntent,
          waNumber,
        }}
      />
      <ProductCustomizationDialog
        labels={chrome?.customization}
        open={Boolean(customizingProduct)}
        product={customizingProduct}
        tenantSlug={tenant.slug}
        onOpenChange={open => {
          if (!open) {
            setCustomizingProduct(null)
          }
        }}
      />
    </>
  )
}

export function StorefrontClientIslands({ chrome, locale, tenant }: StorefrontClientIslandsProps) {
  const tenantId = tenant.id || 'default'

  return (
    <StorefrontCartProvider tenantId={tenantId}>
      <StorefrontClientIslandsContent chrome={chrome} locale={locale} tenant={tenant} />
    </StorefrontCartProvider>
  )
}
