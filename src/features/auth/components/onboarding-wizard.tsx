'use client'

import type { CreateStoreOnboardingInput } from '../actions'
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

import { ArrowLeft, ChevronRight, MapPin, Store } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { stripIndonesianPhonePrefix } from '@/features/storefront'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { createStoreOnboardingAction } from '../actions'
import { generateSlug } from '../utils'
import { OnboardingStepOne } from './onboarding-step-one'
import { OnboardingStepTwo } from './onboarding-step-two'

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

function normalizeFieldErrors(
  fieldErrors: Record<string, string[] | undefined>,
): Record<string, string[]> {
  const normalized: Record<string, string[]> = {}
  for (const [key, messages] of Object.entries(fieldErrors)) {
    if (messages && messages.length > 0) {
      normalized[key] = messages
    }
  }
  return normalized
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
  const [isIntentManuallyEdited, setIsIntentManuallyEdited] = useState(false)
  const [phoneDigits, setPhoneDigits] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [operatingHours, setOperatingHours] = useState<OperatingHours | null>(null)

  // Step 2 Submit State
  const [isSubmitPending, startSubmitTransition] = useTransition()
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
    setIsIntentManuallyEdited(false)
    setPhoneDigits('')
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
    setIsIntentManuallyEdited(false)
    setPhoneDigits(
      stripIndonesianPhonePrefix(profile.localMobileInput || profile.mobilePhone || ''),
    )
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

  const handleStoreNameChange = (nextName: string) => {
    setStoreName(nextName)
    if (!isSlugManuallyEdited) {
      setSlug(generateSlug(nextName))
    }
    if (fieldErrors.name) {
      setFieldErrors(prev => ({ ...prev, name: [] }))
    }
  }

  const handleSlugChange = (rawSlug: string) => {
    setIsSlugManuallyEdited(true)
    setSlug(rawSlug.toLowerCase().replace(/[^a-z0-9-]/g, ''))
    if (fieldErrors.slug) {
      setFieldErrors(prev => ({ ...prev, slug: [] }))
    }
  }

  const handleCategorySelect = (selection: {
    businessType: BusinessType | null
    category: string
    defaultIntent: TransactionIntent
  }) => {
    setCategory(selection.category)
    setBusinessType(selection.businessType)
    if (!isIntentManuallyEdited) {
      setTransactionIntent(selection.defaultIntent)
    }
    if (fieldErrors.category) {
      setFieldErrors(prev => ({ ...prev, category: [] }))
    }
  }

  const handleTransactionIntentChange = (intent: TransactionIntent) => {
    setIsIntentManuallyEdited(true)
    setTransactionIntent(intent)
  }

  const handlePhoneDigitsChange = (digits: string) => {
    setPhoneDigits(digits)
    if (fieldErrors.phone) {
      setFieldErrors(prev => ({ ...prev, phone: [] }))
    }
  }

  const handleSubmitValidPayload = async (payload: CreateStoreOnboardingInput) => {
    setSubmitError(null)
    setFieldErrors({})

    startSubmitTransition(async () => {
      try {
        const result = await createStoreOnboardingAction(payload)

        if (result.validationErrors) {
          const nextFieldErrors = normalizeFieldErrors(result.validationErrors.fieldErrors)
          setFieldErrors(nextFieldErrors)
          const firstFormError = result.validationErrors.formErrors[0]
          const firstFieldError = Object.values(nextFieldErrors)[0]?.[0]
          setSubmitError(
            firstFormError ?? firstFieldError ?? t('onboarding.errors.validationFailed'),
          )
          return
        }

        if (result.serverError || !result.data) {
          setSubmitError(result.serverError ?? t('onboarding.errors.unexpectedStep2'))
          return
        }

        const targetUrl = result.data.redirectUrl || '/dashboard'
        router.push(targetUrl)
      } catch {
        setSubmitError(t('onboarding.errors.unexpectedStep2'))
      }
    })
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
      <Card className={`w-full ${step === 2 ? 'max-w-xl' : 'max-w-lg'}`}>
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
            <OnboardingStepTwo
              activeLocale={activeLocale}
              address={address}
              businessType={businessType}
              category={category}
              city={city}
              entryMode={entryMode}
              fieldErrors={fieldErrors}
              googleMapsUrl={googleMapsUrl}
              googlePlaceId={googlePlaceId}
              googlePlaceTypes={googlePlaceTypes}
              importedProfile={importedProfile}
              isIntentManuallyEdited={isIntentManuallyEdited}
              operatingHours={operatingHours}
              phoneDigits={phoneDigits}
              slug={slug}
              step2Notices={step2Notices}
              storeName={storeName}
              submitError={submitError}
              submitLoading={isSubmitPending}
              transactionIntent={transactionIntent}
              onAddressChange={setAddress}
              onBackToStep1={handleBackToStep1}
              onCategorySelect={handleCategorySelect}
              onCityChange={setCity}
              onFieldErrorsChange={setFieldErrors}
              onOperatingHoursChange={setOperatingHours}
              onPhoneDigitsChange={handlePhoneDigitsChange}
              onSlugChange={handleSlugChange}
              onStoreNameChange={handleStoreNameChange}
              onSubmitValidPayload={handleSubmitValidPayload}
              onTransactionIntentChange={handleTransactionIntentChange}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
