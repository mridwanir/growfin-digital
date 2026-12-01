import { ArrowRight, CheckCircle2, ChevronRightIcon } from 'lucide-react'
import { getLocale } from 'next-intl/server'
import Link from 'next/link'

import { Badge } from '@/components/ui/badge'
import { buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export type ComingSoonWorkspaceKey = 'orders' | 'customers' | 'campaigns' | 'discounts'

export interface ComingSoonWorkspaceProps {
  workspace: ComingSoonWorkspaceKey
}

const WORKSPACE_ROUTES: Record<
  ComingSoonWorkspaceKey,
  {
    primaryHref: string
    secondaryHref?: string
  }
> = {
  campaigns: {
    primaryHref: '/dashboard/editor',
    secondaryHref: '/dashboard',
  },
  customers: {
    primaryHref: '/dashboard',
  },
  discounts: {
    primaryHref: '/dashboard/products',
    secondaryHref: '/dashboard',
  },
  orders: {
    primaryHref: '/dashboard/settings?tab=general',
    secondaryHref: '/dashboard',
  },
}

export async function ComingSoonWorkspace({ workspace }: ComingSoonWorkspaceProps) {
  const platformLocale = resolveSupportedLocale(await getLocale())
  const t = createLocaleTranslator(platformLocale, 'dashboard')

  const routeConfig = WORKSPACE_ROUTES[workspace]
  const title = t(`comingSoon.workspaces.${workspace}.title`)
  const description = t(`comingSoon.workspaces.${workspace}.description`)
  const primaryLabel = t(`comingSoon.workspaces.${workspace}.primaryCta`)
  const secondaryLabel =
    workspace === 'customers' ? undefined : t(`comingSoon.workspaces.${workspace}.secondaryCta`)
  const plannedItems = [
    t(`comingSoon.workspaces.${workspace}.planned1`),
    t(`comingSoon.workspaces.${workspace}.planned2`),
    t(`comingSoon.workspaces.${workspace}.planned3`),
  ]

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <nav
          aria-label={t('comingSoon.breadcrumbLabel')}
          className="text-secondary flex items-center gap-1.5 text-xs font-medium"
        >
          <Link
            className="hover:text-primary focus-visible:outline-focus rounded-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
            href="/dashboard"
          >
            {t('comingSoon.breadcrumbHome')}
          </Link>
          <ChevronRightIcon aria-hidden="true" className="size-3.5" />
          <span className="text-primary">{title}</span>
        </nav>

        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-primary text-2xl font-bold tracking-tight text-balance">
            {title}
          </h1>
          <Badge tone="info">{t('comingSoon.version2Badge')}</Badge>
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>{t('comingSoon.currentWorkflowTitle')}</CardTitle>
          <CardDescription className="text-pretty">{description}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Link className={buttonVariants({ variant: 'primary' })} href={routeConfig.primaryHref}>
            {primaryLabel}
            <ArrowRight aria-hidden="true" className="size-4" />
          </Link>
          {routeConfig.secondaryHref && secondaryLabel && (
            <Link
              className={buttonVariants({ variant: 'outline' })}
              href={routeConfig.secondaryHref}
            >
              {secondaryLabel}
            </Link>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('comingSoon.plannedTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="text-body flex flex-col gap-2.5 text-sm">
            {plannedItems.map(item => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckCircle2
                  aria-hidden="true"
                  className="text-info-text mt-0.5 size-4 shrink-0"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
