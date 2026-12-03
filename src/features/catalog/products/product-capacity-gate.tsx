'use client'

import type { SubscriptionTier } from '@/features/billing'

import { ArrowLeft, ArrowUpRight, Lock } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import Link from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { buildDashboardSettingsHref } from '@/features/dashboard/search-params'

export interface ProductCapacityGateProps {
  isDraftPreview: boolean
  maxProducts: number
  productCount: number
  tier: SubscriptionTier | null
}

export function ProductCapacityGate({
  isDraftPreview,
  maxProducts,
  productCount,
  tier,
}: ProductCapacityGateProps) {
  const tCatalog = useTranslations('catalog')
  const tBilling = useTranslations('billing')
  const formatter = useFormatter()

  const tierKey = isDraftPreview || !tier ? 'draft' : tier
  const tierLabel = tBilling(`tierBadges.${tierKey}`)

  return (
    <div className="mx-auto max-w-2xl py-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="bg-warning-subtle text-warning-text border-warning-border flex size-10 shrink-0 items-center justify-center rounded-md border">
              <Lock aria-hidden="true" className="size-5" />
            </div>
            <div className="flex flex-col gap-1">
              <CardTitle>{tCatalog('capacityGate.title')}</CardTitle>
              <CardDescription>
                {tCatalog('capacityGate.description', {
                  cap: formatter.number(maxProducts),
                  tier: tierLabel,
                })}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-secondary text-sm tabular-nums">
            {tCatalog('errors.productLimitReached', {
              count: formatter.number(productCount),
              max: formatter.number(maxProducts),
            })}
          </p>
        </CardContent>
        <CardFooter className="flex flex-wrap items-center gap-3">
          <Link
            className={buttonVariants({ size: 'default', variant: 'default' })}
            href={buildDashboardSettingsHref('billing')}
          >
            <span>{tCatalog('capacityGate.upgradeCta')}</span>
            <ArrowUpRight className="size-4" data-icon="inline-end" />
          </Link>
          <Link
            className={buttonVariants({ size: 'default', variant: 'outline' })}
            href="/dashboard/products"
          >
            <ArrowLeft className="size-4" data-icon="inline-start" />
            <span>{tCatalog('capacityGate.backCta')}</span>
          </Link>
        </CardFooter>
      </Card>
    </div>
  )
}
