'use client'

import type {
  BusinessType,
  GooglePlaceTypesPayload,
  OperatingHours,
  TransactionIntent,
} from '@/db/schema/auth'
import type {
  PlaceCandidate,
  PlacesLookupErrorCode,
  PlacesLookupWarning,
  VerifiedBusinessProfile,
} from '@/features/generator'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { AlertCircle, ArrowLeft, CheckCircle2, ChevronRight, MapPin, Store } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import {
  BUSINESS_TYPE_GROUPS,
  getDefaultIntentForCategory,
  OTHER_BUSINESS_CATEGORY,
  resolveBusinessTypeForCategory,
} from '@/lib/config/business-types'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { createStoreOnboardingAction } from '../actions'
import { generateSlug } from '../utils'
import { OnboardingStepOne } from './onboarding-step-one'

const ONBOARDING_CATEGORY_OPTIONS = BUSINESS_TYPE_GROUPS.flatMap(group =>
  group.presets.map(preset => preset.value),
)

const KNOWN_LOOKUP_ERROR_CODES: Record<PlacesLookupErrorCode, true> = {
  INVALID_INPUT: true,
  NOT_FOUND: true,
  RATE_LIMITED: true,
  SSRF_BLOCKED: true,
  TIMEOUT: true,
  UNSUPPORTED_HOST: true,
  UPSTREAM_ERROR: true,
}

type EntryMode = 'manual' | 'maps' | null

interface ResolveMapsApiResolvedResponse {
  movedFromPlaceId?: string
  profile: VerifiedBusinessProfile
  status: 'resolved'
  warnings?: PlacesLookupWarning[]
}

interface ResolveMapsApiCandidatesResponse {
  candidates: PlaceCandidate[]
  status: 'candidates'
}

interface ResolveMapsApiErrorResponse {
  code?: PlacesLookupErrorCode
  error?: string
  status: 'error'
}

type ResolveMapsApiResponse =
  | ResolveMapsApiCandidatesResponse
  | ResolveMapsApiErrorResponse
  | ResolveMapsApiResolvedResponse

export interface OnboardingWizardProps {
  initialStep?: 1 | 2
  userEmail?: string | null
  userName?: string | null
}

function getFieldErrorProps(errors: string[] | undefined, errorId: string) {
  const hasError = Boolean(errors?.length)
  return {
    'aria-describedby': hasError ? errorId : undefined,
    'aria-invalid': hasError,
  }
}

function resolveLookupErrorText(t: LocaleTranslator<'auth'>, code?: unknown): string {
  const knownCode =
    typeof code === 'string' && Object.hasOwn(KNOWN_LOOKUP_ERROR_CODES, code)
      ? (code as PlacesLookupErrorCode)
      : null

  switch (knownCode) {
    case 'INVALID_INPUT':
      return t('onboarding.step1.errors.INVALID_INPUT')
    case 'NOT_FOUND':
      return t('onboarding.step1.errors.NOT_FOUND')
    case 'RATE_LIMITED':
      return t('onboarding.step1.errors.RATE_LIMITED')
    case 'SSRF_BLOCKED':
      return t('onboarding.step1.errors.SSRF_BLOCKED')
    case 'TIMEOUT':
      return t('onboarding.step1.errors.TIMEOUT')
    case 'UNSUPPORTED_HOST':
      return t('onboarding.step1.errors.UNSUPPORTED_HOST')
    case 'UPSTREAM_ERROR':
      return t('onboarding.step1.errors.UPSTREAM_ERROR')
    default:
      return t('onboarding.step1.errors.generic')
  }
}

function buildStep2Notices(params: {
  entryMode: EntryMode
  landlineNotice: string | null
  lookupWarnings: PlacesLookupWarning[]
  movedFromPlaceId: string | null
  t: LocaleTranslator<'auth'>
}): string[] {
  if (params.entryMode !== 'maps') {
    return []
  }

  const notices: string[] = []
  const seenCodes = new Set<string>()

  if (params.movedFromPlaceId) {
    seenCodes.add('MOVED_PLACE')
    notices.push(params.t('onboarding.step2.warnings.MOVED_PLACE'))
  }

  for (const warning of params.lookupWarnings) {
    if (seenCodes.has(warning.code)) {
      continue
    }
    seenCodes.add(warning.code)
    switch (warning.code) {
      case 'CLOSED_PERMANENTLY':
        notices.push(params.t('onboarding.step2.warnings.CLOSED_PERMANENTLY'))
        break
      case 'CLOSED_TEMPORARILY':
        notices.push(params.t('onboarding.step2.warnings.CLOSED_TEMPORARILY'))
        break
      case 'LANDLINE_PHONE_DETECTED':
        if (params.landlineNotice) {
          notices.push(
            params.t('onboarding.step2.landlineNotice', { number: params.landlineNotice }),
          )
        }
        break
      case 'MOVED_PLACE':
        notices.push(params.t('onboarding.step2.warnings.MOVED_PLACE'))
        break
      case 'UNCLASSIFIED_NON_MERCHANT':
        notices.push(params.t('onboarding.step2.warnings.UNCLASSIFIED_NON_MERCHANT'))
        break
    }
  }

  if (!seenCodes.has('LANDLINE_PHONE_DETECTED') && params.landlineNotice) {
    notices.push(params.t('onboarding.step2.landlineNotice', { number: params.landlineNotice }))
  }

  return notices
}

function WizardHeader({
  entryMode,
  step,
  onBack,
}: {
  entryMode: EntryMode
  step: 1 | 2
  onBack: () => void
}) {
  const t = useTranslations('auth')
  const isStep1 = step === 1
  const stepTitle = isStep1
    ? t('onboarding.step1.title')
    : entryMode === 'maps'
      ? t('onboarding.step2.confirmTitle')
      : t('onboarding.step2.title')

  return (
    <CardHeader className="text-center">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex min-w-16 justify-start">
          {!isStep1 && (
            <Button size="sm" type="button" variant="ghost" onClick={onBack}>
              <ArrowLeft aria-hidden="true" className="mr-1.5 size-4" />
              {t('onboarding.step1.backButton')}
            </Button>
          )}
        </div>
        <Badge tone="accent">
          {isStep1 ? t('onboarding.step1.stepIndicator') : t('onboarding.step2.stepIndicator')}
        </Badge>
        <div aria-hidden="true" className="min-w-16" />
      </div>

      <div className="bg-accent-subtle text-accent-text mx-auto flex size-12 items-center justify-center rounded-xl">
        {isStep1 ? (
          <MapPin aria-hidden="true" className="size-6" />
        ) : (
          <Store aria-hidden="true" className="size-6" />
        )}
      </div>

      <div className="mt-4 flex items-center justify-center gap-2">
        <span
          className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
            isStep1 ? 'bg-accent-solid text-on-accent' : 'bg-sunken text-secondary'
          }`}
        >
          1
        </span>
        <span className="text-secondary text-xs font-medium">
          {t('onboarding.step1.stepBadge')}
        </span>
        <ChevronRight aria-hidden="true" className="text-secondary size-3.5" />
        <span
          className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
            !isStep1 ? 'bg-accent-solid text-on-accent' : 'bg-sunken text-secondary'
          }`}
        >
          2
        </span>
        <span className="text-secondary text-xs font-medium">
          {t('onboarding.step2.stepBadge')}
        </span>
      </div>

      <CardTitle aria-level={1} className="mt-4 text-2xl font-bold tracking-tight" role="heading">
        {stepTitle}
      </CardTitle>
      <CardDescription>
        {isStep1 ? t('onboarding.step1.subtitle') : t('onboarding.step2.subtitle')}
      </CardDescription>
    </CardHeader>
  )
}

export function OnboardingWizard({
  initialStep = 1,
  userEmail: _userEmail = null,
  userName: _userName = null,
}: OnboardingWizardProps) {
  const router = useRouter()
  const t = useTranslations('auth')
  const rawLocale = useLocale()
  const activeLocale = resolveSupportedLocale(rawLocale)

  const [step, setStep] = useState<1 | 2>(initialStep)
  const [entryMode, setEntryMode] = useState<EntryMode>(initialStep === 2 ? 'manual' : null)

  // Step 1 State: Google Maps Lookup
  const [mapsInput, setMapsInput] = useState('')
  const [isLookupPending, setIsLookupPending] = useState(false)
  const [resolvingCandidateId, setResolvingCandidateId] = useState<string | null>(null)
  const [candidates, setCandidates] = useState<PlaceCandidate[]>([])
  const [lookupError, setLookupError] = useState<string | null>(null)
  const [mapsInputError, setMapsInputError] = useState<string | null>(null)

  // Imported Google Maps Provenance & Notices
  const [importedProfile, setImportedProfile] = useState<VerifiedBusinessProfile | null>(null)
  const [lookupWarnings, setLookupWarnings] = useState<PlacesLookupWarning[]>([])
  const [movedFromPlaceId, setMovedFromPlaceId] = useState<string | null>(null)
  const [landlineNotice, setLandlineNotice] = useState<string | null>(null)
  const [googlePlaceId, setGooglePlaceId] = useState<string | null>(null)
  const [googleMapsUrl, setGoogleMapsUrl] = useState<string | null>(null)
  const [googlePlaceTypes, setGooglePlaceTypes] = useState<GooglePlaceTypesPayload | null>(null)

  // Step 2 State: Business Details
  const [storeName, setStoreName] = useState('')
  const [slug, setSlug] = useState('')
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false)
  const [category, setCategory] = useState<string>('')
  const [businessType, setBusinessType] = useState<BusinessType | null>(null)
  const [transactionIntent, setTransactionIntent] = useState<TransactionIntent>('direct_order')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [operatingHours, setOperatingHours] = useState<OperatingHours | null>(null)

  // Step 2 Submit State
  const [submitLoading, setSubmitLoading] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})

  const lookupAbortControllerRef = useRef<AbortController | null>(null)

  const clearGoogleProvenance = () => {
    setImportedProfile(null)
    setLookupWarnings([])
    setMovedFromPlaceId(null)
    setLandlineNotice(null)
    setGooglePlaceId(null)
    setGoogleMapsUrl(null)
    setGooglePlaceTypes(null)
  }

  const resetStep2Fields = () => {
    setStoreName('')
    setSlug('')
    setIsSlugManuallyEdited(false)
    setCategory('')
    setBusinessType(null)
    setTransactionIntent('direct_order')
    setPhone('')
    setAddress('')
    setCity('')
    setOperatingHours(null)
  }

  const applyResolvedProfile = (
    profile: VerifiedBusinessProfile,
    warnings: PlacesLookupWarning[],
    resolvedMovedFromPlaceId?: string,
  ) => {
    const resolvedCategory = profile.classification.category ?? ''

    setEntryMode('maps')
    setImportedProfile(profile)
    setLookupWarnings(warnings)
    setMovedFromPlaceId(resolvedMovedFromPlaceId ?? profile.movedFromPlaceId ?? null)
    setLandlineNotice(profile.landlineNotice ?? null)
    setGooglePlaceId(profile.googlePlaceId)
    setGoogleMapsUrl(profile.googleMapsUrl ?? null)
    setGooglePlaceTypes(profile.googlePlaceTypes ?? null)

    setStoreName(profile.name)
    setSlug(generateSlug(profile.name))
    setIsSlugManuallyEdited(false)
    setCategory(resolvedCategory)
    setBusinessType(profile.classification.businessType)
    setTransactionIntent(profile.classification.transactionIntent)
    setPhone(profile.localMobileInput || '')
    setAddress(profile.address ?? '')
    setCity(profile.city ?? '')
    setOperatingHours(profile.operatingHours ?? null)

    setCandidates([])
    setLookupError(null)
    setMapsInputError(null)
    setSubmitError(null)
    setFieldErrors({})
    setStep(2)
  }

  const executeMapsLookup = async (rawInput: string, candidateId: string | null = null) => {
    lookupAbortControllerRef.current?.abort()
    const abortController = new AbortController()
    lookupAbortControllerRef.current = abortController

    setIsLookupPending(true)
    setResolvingCandidateId(candidateId)
    setLookupError(null)
    setMapsInputError(null)

    try {
      const response = await fetch('/api/onboarding/resolve-maps-link', {
        body: JSON.stringify({ input: rawInput, locale: activeLocale }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
        signal: abortController.signal,
      })

      const payload = (await response.json()) as ResolveMapsApiResponse

      if (abortController.signal.aborted) {
        return
      }

      if (!response.ok || payload.status === 'error') {
        const errorCode = 'code' in payload ? payload.code : undefined
        setLookupError(resolveLookupErrorText(t, errorCode))
        return
      }

      if (payload.status === 'resolved') {
        applyResolvedProfile(payload.profile, payload.warnings ?? [], payload.movedFromPlaceId)
        return
      }

      if (payload.status === 'candidates') {
        const nextCandidates = payload.candidates.slice(0, 3)
        if (nextCandidates.length === 0) {
          setCandidates([])
          setLookupError(t('onboarding.step1.errors.EMPTY_CANDIDATES'))
          return
        }
        setCandidates(nextCandidates)
        return
      }

      setLookupError(t('onboarding.step1.errors.generic'))
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return
      }
      setLookupError(t('onboarding.step1.errors.generic'))
    } finally {
      if (lookupAbortControllerRef.current === abortController) {
        setIsLookupPending(false)
        setResolvingCandidateId(null)
      }
    }
  }

  const handleLookupSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = mapsInput.trim()

    if (!trimmed) {
      setMapsInputError(t('onboarding.step1.errors.INVALID_INPUT'))
      setLookupError(null)
      return
    }

    setCandidates([])
    await executeMapsLookup(trimmed, null)
  }

  const handleSelectCandidate = async (candidate: PlaceCandidate) => {
    await executeMapsLookup(candidate.id, candidate.id)
  }

  const handleManualSetup = () => {
    lookupAbortControllerRef.current?.abort()
    lookupAbortControllerRef.current = null
    setIsLookupPending(false)
    setResolvingCandidateId(null)
    setLookupError(null)
    setMapsInputError(null)

    if (entryMode !== 'manual') {
      clearGoogleProvenance()
      resetStep2Fields()
      setEntryMode('manual')
    } else {
      clearGoogleProvenance()
    }

    setSubmitError(null)
    setFieldErrors({})
    setStep(2)
  }

  const handleBackToStep1 = () => {
    setSubmitError(null)
    setFieldErrors({})
    setStep(1)
  }

  const handleStoreNameChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const nextName = event.target.value
    setStoreName(nextName)
    if (!isSlugManuallyEdited) {
      setSlug(generateSlug(nextName))
    }
  }

  const handleSlugChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setIsSlugManuallyEdited(true)
    setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))
  }

  const handleCategoryChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextCategory = event.target.value
    setCategory(nextCategory)
    setBusinessType(resolveBusinessTypeForCategory(nextCategory))
    setTransactionIntent(getDefaultIntentForCategory(nextCategory))
  }

  const handleStep2Submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitError(null)
    setFieldErrors({})

    setSubmitLoading(true)
    try {
      const result = await createStoreOnboardingAction({
        name: storeName.trim(),
        address: address.trim() || null,
        businessType,
        category: category.trim(),
        city: city.trim() || null,
        googleMapsUrl,
        googlePlaceId,
        googlePlaceTypes,
        locale: activeLocale,
        operatingHours,
        phone: phone.trim(),
        slug: slug.trim(),
        transactionIntent,
      })

      if (!result.success) {
        setSubmitError(result.error)
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors)
        }
        return
      }

      const targetUrl = result.data?.redirectUrl || '/dashboard'
      router.push(targetUrl)
    } catch {
      setSubmitError(t('onboarding.errors.unexpectedStep2'))
    } finally {
      setSubmitLoading(false)
    }
  }

  const step2Notices = buildStep2Notices({
    entryMode,
    landlineNotice,
    lookupWarnings,
    movedFromPlaceId,
    t,
  })

  return (
    <div className="bg-page flex min-h-screen items-center justify-center px-4 py-12">
      <Card className="w-full max-w-lg">
        <WizardHeader entryMode={entryMode} step={step} onBack={handleBackToStep1} />

        <CardContent className="flex flex-col gap-6">
          {step === 1 && (
            <OnboardingStepOne
              candidates={candidates}
              errorMessage={lookupError}
              inputError={mapsInputError}
              isLookupPending={isLookupPending}
              mapsInput={mapsInput}
              resolvingCandidateId={resolvingCandidateId}
              onLookupSubmit={handleLookupSubmit}
              onManualSetup={handleManualSetup}
              onMapsInputChange={value => {
                setMapsInput(value)
                if (mapsInputError) setMapsInputError(null)
                if (lookupError) setLookupError(null)
              }}
              onSelectCandidate={handleSelectCandidate}
            />
          )}

          {step === 2 && (
            <form className="flex flex-col gap-5" onSubmit={handleStep2Submit}>
              {submitError && (
                <Alert variant="destructive">
                  <AlertCircle aria-hidden="true" className="size-4" />
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              )}

              {entryMode === 'maps' && importedProfile && (
                <div className="border-subtle bg-sunken flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
                  <span className="text-primary text-xs font-medium">{importedProfile.name}</span>
                  <Badge size="sm" tone="info">
                    {t('onboarding.step2.verifiedNotice')}
                  </Badge>
                </div>
              )}

              {step2Notices.map(notice => (
                <Alert key={notice}>
                  <AlertCircle aria-hidden="true" className="size-4" />
                  <AlertDescription>{notice}</AlertDescription>
                </Alert>
              ))}

              <FieldGroup>
                <Field data-invalid={fieldErrors.name ? true : undefined}>
                  <FieldLabel htmlFor="store-name">{t('onboarding.step2.nameLabel')}</FieldLabel>
                  <Input
                    required
                    autoComplete="off"
                    disabled={submitLoading}
                    id="store-name"
                    name="name"
                    placeholder={t('onboarding.step2.namePlaceholder')}
                    value={storeName}
                    onChange={handleStoreNameChange}
                    {...getFieldErrorProps(fieldErrors.name, 'store-name-error')}
                  />
                  <FieldError id="store-name-error">{fieldErrors.name?.join(', ')}</FieldError>
                </Field>

                <Field data-invalid={fieldErrors.slug ? true : undefined}>
                  <FieldLabel htmlFor="store-slug">{t('onboarding.step2.slugLabel')}</FieldLabel>
                  <Input
                    required
                    autoComplete="off"
                    className="font-mono"
                    disabled={submitLoading}
                    id="store-slug"
                    name="slug"
                    placeholder={t('onboarding.step2.slugPlaceholder')}
                    value={slug}
                    onChange={handleSlugChange}
                    {...getFieldErrorProps(fieldErrors.slug, 'store-slug-error')}
                  />
                  <FieldDescription>
                    {t('onboarding.step2.slugPreviewLabel')}{' '}
                    <span className="text-primary font-mono font-medium">
                      {slug
                        ? t('onboarding.step2.slugDomainPreview', { slug })
                        : t('onboarding.step2.slugEmptyPreview')}
                    </span>
                  </FieldDescription>
                  <FieldError id="store-slug-error">{fieldErrors.slug?.join(', ')}</FieldError>
                </Field>

                <Field data-invalid={fieldErrors.category ? true : undefined}>
                  <FieldLabel htmlFor="store-category">
                    {t('onboarding.step2.categoryLabel')}
                  </FieldLabel>
                  <select
                    required
                    className="border-control bg-card text-primary hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid disabled:bg-sunken flex h-11 w-full rounded-md border px-3.5 py-2 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-45"
                    disabled={submitLoading}
                    id="store-category"
                    name="category"
                    value={category}
                    onChange={handleCategoryChange}
                    {...getFieldErrorProps(fieldErrors.category, 'store-category-error')}
                  >
                    <option value="">{t('onboarding.step2.categoryPlaceholder')}</option>
                    {ONBOARDING_CATEGORY_OPTIONS.map(cat => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value={OTHER_BUSINESS_CATEGORY}>
                      {t('onboarding.step2.otherCategoryLabel')}
                    </option>
                  </select>
                  <FieldDescription>{t('onboarding.step2.categoryHint')}</FieldDescription>
                  <FieldError id="store-category-error">
                    {fieldErrors.category?.join(', ')}
                  </FieldError>
                </Field>

                <Field data-invalid={fieldErrors.phone ? true : undefined}>
                  <FieldLabel htmlFor="store-phone">{t('onboarding.step2.phoneLabel')}</FieldLabel>
                  <Input
                    required
                    autoComplete="tel"
                    disabled={submitLoading}
                    id="store-phone"
                    name="phone"
                    placeholder={t('onboarding.step2.phonePlaceholder')}
                    type="tel"
                    value={phone}
                    onChange={event => setPhone(event.target.value)}
                    {...getFieldErrorProps(fieldErrors.phone, 'store-phone-error')}
                  />
                  <FieldDescription>{t('onboarding.step2.phoneHint')}</FieldDescription>
                  <FieldError id="store-phone-error">{fieldErrors.phone?.join(', ')}</FieldError>
                </Field>

                <Field data-invalid={fieldErrors.address ? true : undefined}>
                  <FieldLabel htmlFor="store-address">
                    {t('onboarding.step2.addressLabel')}
                  </FieldLabel>
                  <Input
                    autoComplete="street-address"
                    disabled={submitLoading}
                    id="store-address"
                    name="address"
                    placeholder={t('onboarding.step2.addressPlaceholder')}
                    value={address}
                    onChange={event => setAddress(event.target.value)}
                    {...getFieldErrorProps(fieldErrors.address, 'store-address-error')}
                  />
                  <FieldError id="store-address-error">
                    {fieldErrors.address?.join(', ')}
                  </FieldError>
                </Field>

                <Field data-invalid={fieldErrors.city ? true : undefined}>
                  <FieldLabel htmlFor="store-city">{t('onboarding.step2.cityLabel')}</FieldLabel>
                  <Input
                    autoComplete="address-level2"
                    disabled={submitLoading}
                    id="store-city"
                    name="city"
                    placeholder={t('onboarding.step2.cityPlaceholder')}
                    value={city}
                    onChange={event => setCity(event.target.value)}
                    {...getFieldErrorProps(fieldErrors.city, 'store-city-error')}
                  />
                  <FieldError id="store-city-error">{fieldErrors.city?.join(', ')}</FieldError>
                </Field>
              </FieldGroup>

              <Button className="w-full" disabled={submitLoading} size="lg" type="submit">
                {submitLoading ? (
                  <>
                    <Spinner aria-hidden="true" className="mr-2" />
                    {t('onboarding.step2.submitting')}
                  </>
                ) : (
                  <>
                    <CheckCircle2 aria-hidden="true" className="mr-2 size-4" />
                    {t('onboarding.step2.submit')}
                  </>
                )}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
