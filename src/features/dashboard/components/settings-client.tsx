'use client'

import type { ReactNode } from 'react'

import type { TenantSettings } from '../types'
import type {
  BusinessType,
  IndonesianTimeZone,
  OperatingHours,
  StoreStatus,
  TransactionIntent,
} from '@/db/schema/auth'
import type { SubscriptionTier } from '@/features/billing'
import type { AppLocale } from '@/lib/i18n/locales'

import { AlertCircle, CheckCircle2, Clock, CreditCard, Globe, Store } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useQueryState } from 'nuqs'
import { useState } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'

import { settingsSearchParams } from '../search-params'
import { resolveSettingsTab } from '../types'
import { GeneralSettingsTab } from './settings/general-settings-tab'
import { OperatingHoursTab } from './settings/operating-hours-tab'

export interface TenantSettingsData {
  address: string | null
  businessType?: BusinessType | null
  category?: string | null
  city: string | null
  customDomain?: string | null
  defaultLocale?: AppLocale
  domainActiveUntil?: Date | null
  id: string
  name: string
  operatingHours: OperatingHours | null
  packageTier?: SubscriptionTier | null
  phone: string | null
  siteActiveUntil?: Date | null
  slug: string
  status?: StoreStatus | null
  timeZone?: IndonesianTimeZone | null
  transactionIntent?: TransactionIntent
}

export interface SettingsClientProps {
  baseDomain?: string
  billingContent?: ReactNode
  domainContent?: ReactNode
  initialTenant: TenantSettingsData
  tenantId?: string
  tenantSlug?: string
}

export function SettingsClient({
  baseDomain = DEFAULT_BASE_DOMAIN,
  billingContent,
  domainContent,
  initialTenant,
}: SettingsClientProps) {
  const t = useTranslations('dashboard')
  const [activeTab, setActiveTab] = useQueryState(
    'tab',
    settingsSearchParams.tab.withOptions({
      clearOnDefault: true,
      history: 'replace',
      shallow: true,
    }),
  )

  const [savedTenantOverride, setSavedTenantOverride] = useState<{
    base: TenantSettingsData
    value: TenantSettingsData
  } | null>(null)
  const [successMessage, setSuccessMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const tenant =
    savedTenantOverride?.base === initialTenant ? savedTenantOverride.value : initialTenant

  const handleTabChange = (nextValue: string) => {
    const nextTab = resolveSettingsTab(nextValue)
    void setActiveTab(nextTab)
    setSuccessMessage('')
    setErrorMessage('')
  }

  const handleSaveSuccess = (updated: TenantSettings) => {
    setSavedTenantOverride({
      base: initialTenant,
      value: {
        ...tenant,
        ...updated,
        domainActiveUntil: updated.domainActiveUntil ?? null,
        siteActiveUntil: updated.siteActiveUntil ?? null,
      },
    })
    setErrorMessage('')
    setSuccessMessage(t('settings.saveSuccess'))
  }
  const handleSaveError = (message: string) => {
    setSuccessMessage('')
    setErrorMessage(message)
  }

  return (
    <div className="flex flex-col gap-6">
      {successMessage && (
        <Alert className="border-success-border bg-success-subtle text-success-text">
          <CheckCircle2 className="size-4" />
          <AlertTitle className="font-semibold">{t('settings.feedback.successTitle')}</AlertTitle>
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="size-4" />
          <AlertTitle className="font-semibold">{t('settings.feedback.errorTitle')}</AlertTitle>
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <Tabs className="flex flex-col gap-6" value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger className="h-9 px-3" value="general">
            <Store className="size-4" />
            <span>{t('settings.tabs.general')}</span>
          </TabsTrigger>
          <TabsTrigger className="h-9 px-3" value="hours">
            <Clock className="size-4" />
            <span>{t('settings.tabs.hours')}</span>
          </TabsTrigger>
          <TabsTrigger className="h-9 px-3" value="billing">
            <CreditCard className="size-4" />
            <span>{t('settings.tabs.billing')}</span>
          </TabsTrigger>
          <TabsTrigger className="h-9 px-3" value="domain">
            <Globe className="size-4" />
            <span>{t('settings.tabs.domain')}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="general">
          <GeneralSettingsTab
            baseDomain={baseDomain}
            tenant={tenant}
            onSaveError={handleSaveError}
            onSaveSuccess={handleSaveSuccess}
          />
        </TabsContent>

        <TabsContent value="hours">
          <OperatingHoursTab
            tenant={tenant}
            onSaveError={handleSaveError}
            onSaveSuccess={handleSaveSuccess}
          />
        </TabsContent>

        <TabsContent value="billing">
          {billingContent ?? (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <CreditCard className="text-accent-text size-5" />
                  <CardTitle>{t('settings.tabPlaceholders.billingTitle')}</CardTitle>
                </div>
                <CardDescription>
                  {t('settings.tabPlaceholders.billingDescription')}
                </CardDescription>
              </CardHeader>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="domain">
          {domainContent ?? (
            <Card>
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Globe className="text-accent-text size-5" />
                  <CardTitle>{t('settings.tabPlaceholders.domainTitle')}</CardTitle>
                </div>
                <CardDescription>{t('settings.tabPlaceholders.domainDescription')}</CardDescription>
              </CardHeader>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
