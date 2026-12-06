'use client'

import type { TenantSettingsData } from '../settings-client'
import type { BusinessType, IndonesianTimeZone, TransactionIntent } from '@/db/schema/auth'
import type { TenantSettings } from '@/features/dashboard/types'
import type { AppLocale } from '@/lib/i18n/locales'

import { Globe, Loader2, MapPin, Save, Store } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState, useTransition } from 'react'

import { ChoiceCard } from '@/components/shared/choice-card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group'
import { Label } from '@/components/ui/label'
import { RadioGroup } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TRANSACTION_INTENTS } from '@/db/schema/auth'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import {
  INDONESIAN_MOBILE_REGEX,
  normalizeWaNumber,
  stripIndonesianPhonePrefix,
} from '@/features/storefront'
import {
  BUSINESS_TYPE_GROUPS,
  findBusinessPreset,
  OTHER_BUSINESS_CATEGORY,
} from '@/lib/config/business-types'
import {
  DEFAULT_TIME_ZONE,
  INDONESIAN_TIME_ZONES,
  resolveIndonesianTimeZone,
} from '@/lib/i18n/timezone'
import { getActionErrorMessage, getActionFieldErrors } from '@/lib/safe-action-client'

import { updateTenantSettingsAction } from '../../actions'
import { resolveTenantStatusBadgeKey } from '../labels'
import { TenantStatusBadge } from '../tenant-badges'

export interface GeneralSettingsTabProps {
  baseDomain: string
  onSaveError: (message: string) => void
  onSaveSuccess: (updated: TenantSettings) => void
  tenant: TenantSettingsData
}

export function GeneralSettingsTab({
  baseDomain,
  onSaveError,
  onSaveSuccess,
  tenant,
}: GeneralSettingsTabProps) {
  const t = useTranslations('dashboard')
  const tBilling = useTranslations('billing')
  const tCommon = useTranslations('common')

  const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(tenant))
  const [name, setName] = useState(tenant.name)
  const [category, setCategory] = useState<string>(tenant.category || OTHER_BUSINESS_CATEGORY)
  const [businessType, setBusinessType] = useState<BusinessType | null>(
    tenant.businessType ?? findBusinessPreset(tenant.category)?.businessType ?? null,
  )
  const [transactionIntent, setTransactionIntent] = useState<TransactionIntent>(
    tenant.transactionIntent ?? 'direct_order',
  )
  const [defaultLocale, setDefaultLocale] = useState<AppLocale>(tenant.defaultLocale ?? 'id')
  const [phoneDigits, setPhoneDigits] = useState(() => stripIndonesianPhonePrefix(tenant.phone))
  const [city, setCity] = useState(tenant.city || '')
  const [address, setAddress] = useState(tenant.address || '')
  const [timeZone, setTimeZone] = useState<IndonesianTimeZone>(() =>
    resolveIndonesianTimeZone(tenant.timeZone ?? DEFAULT_TIME_ZONE),
  )

  const [phoneError, setPhoneError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({})
  const [isPending, startTransition] = useTransition()

  const matchedPreset = findBusinessPreset(category)
  const isCustomLegacyCategory = Boolean(
    category && category !== OTHER_BUSINESS_CATEGORY && !matchedPreset,
  )

  const resolveCategoryDisplayLabel = (value: string): string => {
    if (value === OTHER_BUSINESS_CATEGORY) {
      return t('settings.general.businessPresets.other')
    }
    const presetMatch = findBusinessPreset(value)
    if (presetMatch) {
      return t(`settings.general.businessPresets.${presetMatch.preset.key}`)
    }
    return value
  }

  const businessTypeGroupLabel = businessType
    ? t(`settings.general.businessTypeGroups.${businessType}`)
    : t('settings.general.businessTypeGroups.other')

  const handleCategoryChange = (nextCategory: string | null) => {
    if (!nextCategory) return
    setCategory(nextCategory)
    const presetMatch = findBusinessPreset(nextCategory)
    if (presetMatch) {
      setBusinessType(presetMatch.businessType)
    } else if (nextCategory === OTHER_BUSINESS_CATEGORY) {
      setBusinessType(null)
    }
  }

  const handlePhoneChange = (rawValue: string) => {
    setPhoneDigits(stripIndonesianPhonePrefix(rawValue))
    if (phoneError) {
      setPhoneError('')
    }
    if (fieldErrors.phone) {
      setFieldErrors(prev => ({ ...prev, phone: undefined }))
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPhoneError('')
    setFieldErrors({})

    let normalizedPhone: string | null = null
    if (phoneDigits.trim()) {
      const candidate = normalizeWaNumber(phoneDigits.trim())
      if (!INDONESIAN_MOBILE_REGEX.test(candidate)) {
        setPhoneError(t('settings.contact.phoneInvalid'))
        return
      }
      normalizedPhone = candidate
    }

    const payload = {
      name: name.trim(),
      address: address.trim() || null,
      businessType,
      category: category.trim() || OTHER_BUSINESS_CATEGORY,
      city: city.trim() || null,
      defaultLocale,
      phone: normalizedPhone,
      timeZone,
      transactionIntent,
    }

    startTransition(async () => {
      const res = await updateTenantSettingsAction(payload)
      if (res.data === undefined) {
        if (res.validationErrors) {
          setFieldErrors(getActionFieldErrors(res))
        }
        onSaveError(getActionErrorMessage(res, t('errors.saveFailed')))
        return
      }

      setFieldErrors({})
      onSaveSuccess(res.data)
    })
  }

  const storefrontUrl = `https://${tenant.slug}.${baseDomain}`

  return (
    <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
      {/* Business Profile */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Store className="text-accent-text size-5" />
            <CardTitle>{t('settings.general.profileTitle')}</CardTitle>
          </div>
          <CardDescription>{t('settings.general.profileDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="businessName">{t('settings.general.businessNameLabel')}</Label>
              <Input
                required
                aria-describedby={fieldErrors.name ? 'businessName-error' : undefined}
                aria-invalid={Boolean(fieldErrors.name)}
                id="businessName"
                maxLength={100}
                placeholder={t('settings.general.businessNamePlaceholder')}
                value={name}
                onChange={e => setName(e.target.value)}
              />
              <FieldError id="businessName-error">{fieldErrors.name?.join(', ')}</FieldError>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="storefrontUrl">{t('settings.general.storefrontUrlLabel')}</Label>
                <TenantStatusBadge
                  isPlanExpired={entitlements.isPlanExpired}
                  status={tenant.status}
                  label={tBilling(
                    `statuses.${resolveTenantStatusBadgeKey(tenant.status, entitlements.isPlanExpired)}`,
                  )}
                />
              </div>
              <Input
                readOnly
                aria-describedby="storefrontUrl-hint"
                className="bg-sunken font-mono"
                id="storefrontUrl"
                value={storefrontUrl}
              />
              <p className="text-secondary text-xs" id="storefrontUrl-hint">
                {t('settings.general.storefrontUrlHint')}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="businessCategory" id="businessCategoryLabel">
                {t('settings.general.businessTypeLabel')}
              </Label>
              <Badge tone="neutral">
                {t('settings.general.businessTypeBadgeLabel', { group: businessTypeGroupLabel })}
              </Badge>
            </div>
            <Select value={category} onValueChange={handleCategoryChange}>
              <SelectTrigger
                aria-labelledby="businessCategoryLabel"
                className="w-full"
                id="businessCategory"
              >
                <SelectValue>
                  {category
                    ? resolveCategoryDisplayLabel(category)
                    : t('settings.general.businessTypePlaceholder')}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {isCustomLegacyCategory && (
                  <>
                    <SelectItem value={category}>{category}</SelectItem>
                    <SelectSeparator />
                  </>
                )}
                {BUSINESS_TYPE_GROUPS.map(group => (
                  <SelectGroup key={group.id}>
                    <SelectLabel>
                      {t(`settings.general.businessTypeGroups.${group.id}`)}
                    </SelectLabel>
                    {group.presets.map(preset => (
                      <SelectItem key={preset.value} value={preset.value}>
                        {t(`settings.general.businessPresets.${preset.key}`)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ))}
                <SelectSeparator />
                <SelectItem value={OTHER_BUSINESS_CATEGORY}>
                  {t('settings.general.businessPresets.other')}
                </SelectItem>
              </SelectContent>
            </Select>
            <FieldError id="businessCategory-error">{fieldErrors.category?.join(', ')}</FieldError>
          </div>

          <div className="flex flex-col gap-2">
            <Label id="transactionIntentLabel">
              {t('settings.general.transactionIntentLabel')}
            </Label>
            <p className="text-secondary text-xs">
              {t('settings.general.transactionIntentDescription')}
            </p>
            <RadioGroup
              aria-labelledby="transactionIntentLabel"
              className="grid grid-cols-1 gap-3 sm:grid-cols-2"
              name="transactionIntent"
              value={transactionIntent}
              onValueChange={nextValue => setTransactionIntent(nextValue as TransactionIntent)}
            >
              {TRANSACTION_INTENTS.map(intent => (
                <ChoiceCard
                  key={intent}
                  className="p-3.5"
                  description={t(`settings.general.transactionIntents.${intent}.description`)}
                  title={t(`settings.general.transactionIntents.${intent}.label`)}
                  value={intent}
                  variant="radio"
                />
              ))}
            </RadioGroup>
          </div>
        </CardContent>
      </Card>

      {/* Storefront Language */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe className="text-accent-text size-5" />
            <CardTitle>{t('settings.language.title')}</CardTitle>
          </div>
          <CardDescription>{t('settings.language.description')}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <RadioGroup
            aria-label={t('settings.language.label')}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
            name="defaultLocale"
            value={defaultLocale}
            onValueChange={nextValue => setDefaultLocale(nextValue as AppLocale)}
          >
            {(['id', 'en'] as const).map(localeOption => (
              <ChoiceCard
                key={localeOption}
                className="p-3.5"
                value={localeOption}
                variant="radio"
                title={
                  localeOption === 'id'
                    ? t('settings.language.idOption')
                    : t('settings.language.enOption')
                }
              />
            ))}
          </RadioGroup>
          <p className="text-secondary text-xs text-pretty">{t('settings.language.scopeNote')}</p>
        </CardContent>
      </Card>

      {/* Contact & Location */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <MapPin className="text-accent-text size-5" />
            <CardTitle>{t('settings.contact.title')}</CardTitle>
          </div>
          <CardDescription>{t('settings.contact.description')}</CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-2">
            <Label htmlFor="phone">{t('settings.contact.phoneLabel')}</Label>
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <InputGroupText>+62</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                aria-describedby={phoneError || fieldErrors.phone ? 'phone-error' : 'phone-hint'}
                aria-invalid={Boolean(phoneError || fieldErrors.phone)}
                className="tabular-nums"
                id="phone"
                inputMode="numeric"
                placeholder={t('settings.contact.phonePlaceholder')}
                type="tel"
                value={phoneDigits}
                onChange={e => handlePhoneChange(e.target.value)}
              />
            </InputGroup>
            <p className="text-secondary text-xs" id="phone-hint">
              {t('settings.contact.phoneHint')}
            </p>
            <FieldError id="phone-error">{phoneError || fieldErrors.phone?.join(', ')}</FieldError>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="city">{t('settings.contact.cityLabel')}</Label>
            <Input
              aria-describedby={fieldErrors.city ? 'city-error' : undefined}
              aria-invalid={Boolean(fieldErrors.city)}
              id="city"
              placeholder={t('settings.contact.cityPlaceholder')}
              value={city}
              onChange={e => setCity(e.target.value)}
            />
            <FieldError id="city-error">{fieldErrors.city?.join(', ')}</FieldError>
          </div>

          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="address">{t('settings.contact.addressLabel')}</Label>
            <Input
              aria-describedby={fieldErrors.address ? 'address-error' : undefined}
              aria-invalid={Boolean(fieldErrors.address)}
              id="address"
              placeholder={t('settings.contact.addressPlaceholder')}
              value={address}
              onChange={e => setAddress(e.target.value)}
            />
            <FieldError id="address-error">{fieldErrors.address?.join(', ')}</FieldError>
          </div>

          <div className="flex flex-col gap-2 sm:col-span-2">
            <Label htmlFor="timeZone" id="timeZoneLabel">
              {t('settings.contact.timeZoneLabel')}
            </Label>
            <Select
              value={timeZone}
              onValueChange={nextValue => {
                if (nextValue) {
                  setTimeZone(resolveIndonesianTimeZone(nextValue))
                }
              }}
            >
              <SelectTrigger
                aria-describedby={fieldErrors.timeZone ? 'timeZone-error' : 'timeZone-hint'}
                aria-invalid={Boolean(fieldErrors.timeZone)}
                aria-labelledby="timeZoneLabel"
                className="w-full"
                id="timeZone"
              >
                <SelectValue>{t(`settings.contact.timeZoneOptions.${timeZone}`)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {INDONESIAN_TIME_ZONES.map(zone => (
                  <SelectItem key={zone} value={zone}>
                    {t(`settings.contact.timeZoneOptions.${zone}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-secondary text-xs" id="timeZone-hint">
              {t('settings.contact.timeZoneHint')}
            </p>
            <FieldError id="timeZone-error">{fieldErrors.timeZone?.join(', ')}</FieldError>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button className="min-w-36" disabled={isPending} type="submit">
          {isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              {tCommon('actions.saving')}
            </>
          ) : (
            <>
              <Save className="mr-2 size-4" />
              {tCommon('actions.save')}
            </>
          )}
        </Button>
      </div>
    </form>
  )
}
