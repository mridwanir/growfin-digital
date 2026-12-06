'use client'

import type { CreateStoreOnboardingInput } from '../schemas'
import type { Step2SubmitOutcome } from './onboarding-step-two-form'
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
import { useLayoutEffect, useRef, useState } from 'react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { stripIndonesianPhonePrefix } from '@/features/storefront'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { resolveDefaultTimeZoneForLocation } from '@/lib/i18n/timezone'
import { getActionErrorMessage, toFormServerErrors } from '@/lib/safe-action-client'

import { createStoreOnboardingAction } from '../actions'
import { generateSlug } from '../utils'
import { OnboardingStepOne } from './onboarding-step-one'
import { OnboardingStepTwo } from './onboarding-step-two'
import {
  createDefaultStep2Values,
  normalizeStep2OperatingHours,
  useOnboardingStepTwoForm,
} from './onboarding-step-two-form'

const KNOWN_LOOKUP_ERROR_CODES: Record<PlacesLookupErrorCode, true> = {
  INVALID_INPUT: true,
  NOT_FOUND: true,
  RATE_LIMITED: true,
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

  // Imported Google Maps Provenance & Notices
  const [importedProfile, setImportedProfile] = useState<VerifiedBusinessProfile | null>(null)
  const [lookupWarnings, setLookupWarnings] = useState<PlacesLookupWarning[]>([])
  const [movedFromPlaceId, setMovedFromPlaceId] = useState<string | null>(null)
  const [landlineNotice, setLandlineNotice] = useState<string | null>(null)

  // Step 2 Form Helpers & Error Banner
  const [step2DefaultValues, setStep2DefaultValues] = useState<CreateStoreOnboardingInput>(() =>
    createDefaultStep2Values(activeLocale),
  )
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false)
  const [isIntentManuallyEdited, setIsIntentManuallyEdited] = useState(false)
  const [isTimeZoneManuallyEdited, setIsTimeZoneManuallyEdited] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const lookupAbortControllerRef = useRef<AbortController | null>(null)
  const pendingRedirectUrlRef = useRef<string>('/dashboard')

  useLayoutEffect(() => {
    return () => {
      lookupAbortControllerRef.current?.abort()
      lookupAbortControllerRef.current = null
      setIsLookupPending(false)
      setResolvingCandidateId(null)
      setLookupError(null)
      setSubmitError(null)
    }
  }, [])

  const clearGoogleProvenance = () => {
    setImportedProfile(null)
    setLookupWarnings([])
    setMovedFromPlaceId(null)
    setLandlineNotice(null)
  }

  const handleSubmitPayload = async (
    payload: CreateStoreOnboardingInput,
    mountedFields: ReadonlySet<string>,
  ): Promise<Step2SubmitOutcome> => {
    setSubmitError(null)

    try {
      const result = await createStoreOnboardingAction(payload)

      if (result.validationErrors) {
        const serverErrors = toFormServerErrors(result)
        const hasUnmountedFieldError = Object.keys(serverErrors.fields).some(
          fieldName => !mountedFields.has(fieldName),
        )

        if (serverErrors.form) {
          setSubmitError(serverErrors.form)
        } else if (hasUnmountedFieldError) {
          setSubmitError(getActionErrorMessage(result, t('onboarding.errors.validationFailed')))
        }

        return { ok: false, serverErrors }
      }

      if (result.serverError || !result.data) {
        const message = getActionErrorMessage(result, t('onboarding.errors.unexpectedStep2'))
        setSubmitError(message)
        return {
          ok: false,
          serverErrors: { fields: {}, form: message },
        }
      }

      pendingRedirectUrlRef.current = result.data.redirectUrl || '/dashboard'
      return { ok: true }
    } catch {
      const message = t('onboarding.errors.unexpectedStep2')
      setSubmitError(message)
      return {
        ok: false,
        serverErrors: { fields: {}, form: message },
      }
    }
  }

  const step2Form = useOnboardingStepTwoForm({
    activeLocale,
    defaultValues: step2DefaultValues,
    onSubmitPayload: handleSubmitPayload,
    onSubmitSuccess: () => {
      const targetUrl = pendingRedirectUrlRef.current
      clearGoogleProvenance()
      setStep2DefaultValues(createDefaultStep2Values(activeLocale))
      setCandidates([])
      setLookupError(null)
      setSubmitError(null)
      setIsSlugManuallyEdited(false)
      setIsIntentManuallyEdited(false)
      setIsTimeZoneManuallyEdited(false)
      setEntryMode(initialStep === 2 ? 'manual' : null)
      router.push(targetUrl)
    },
  })

  const clearStep2Errors = () => {
    setSubmitError(null)
    step2Form.setErrorMap({
      onDynamic: { fields: {} },
      onServer: { fields: {} },
      onSubmit: { fields: {} },
    })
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

    const hydratedValues: CreateStoreOnboardingInput = {
      name: profile.name,
      address: profile.address ?? '',
      businessType: profile.classification.businessType,
      category: resolvedCategory,
      city: profile.city ?? '',
      googleMapsUrl: profile.googleMapsUrl ?? null,
      googlePlaceId: profile.googlePlaceId,
      googlePlaceTypes: profile.googlePlaceTypes ?? null,
      locale: activeLocale,
      operatingHours: normalizeStep2OperatingHours(profile.operatingHours),
      phone: stripIndonesianPhonePrefix(profile.localMobileInput || profile.mobilePhone || ''),
      slug: generateSlug(profile.name),
      transactionIntent: profile.classification.transactionIntent,
      timeZone:
        profile.timeZone ??
        resolveDefaultTimeZoneForLocation({ address: profile.address, city: profile.city }),
    }

    setIsSlugManuallyEdited(false)
    setIsIntentManuallyEdited(false)
    setIsTimeZoneManuallyEdited(false)
    setStep2DefaultValues(hydratedValues)
    step2Form.reset(hydratedValues)
    setCandidates([])
    setLookupError(null)
    setSubmitError(null)
    setStep(2)
  }

  const executeMapsLookup = async (rawInput: string, candidateId: string | null = null) => {
    lookupAbortControllerRef.current?.abort()
    const abortController = new AbortController()
    lookupAbortControllerRef.current = abortController

    setIsLookupPending(true)
    setResolvingCandidateId(candidateId)
    setLookupError(null)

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

  const handleLookupSubmit = async (rawInput: string) => {
    setMapsInput(rawInput)
    setCandidates([])
    await executeMapsLookup(rawInput, null)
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

    clearGoogleProvenance()
    if (entryMode !== 'manual') {
      const emptyValues = createDefaultStep2Values(activeLocale)
      setIsSlugManuallyEdited(false)
      setIsIntentManuallyEdited(false)
      setIsTimeZoneManuallyEdited(false)
      setStep2DefaultValues(emptyValues)
      step2Form.reset(emptyValues)
      setEntryMode('manual')
    } else {
      clearStep2Errors()
    }

    setSubmitError(null)
    setStep(2)
  }

  const handleBackToStep1 = () => {
    clearStep2Errors()
    setStep(1)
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
              defaultMapsInput={mapsInput}
              errorMessage={lookupError}
              isLookupPending={isLookupPending}
              resolvingCandidateId={resolvingCandidateId}
              onLookupSubmit={handleLookupSubmit}
              onManualSetup={handleManualSetup}
              onMapsInputChange={value => {
                setMapsInput(value)
                if (lookupError) setLookupError(null)
              }}
              onSelectCandidate={handleSelectCandidate}
            />
          )}

          {step === 2 && (
            <OnboardingStepTwo
              entryMode={entryMode}
              form={step2Form}
              importedProfile={importedProfile}
              isIntentManuallyEdited={isIntentManuallyEdited}
              isSlugManuallyEdited={isSlugManuallyEdited}
              isTimeZoneManuallyEdited={isTimeZoneManuallyEdited}
              step2Notices={step2Notices}
              submitError={submitError}
              onBackToStep1={handleBackToStep1}
              onMarkIntentManuallyEdited={() => setIsIntentManuallyEdited(true)}
              onMarkSlugManuallyEdited={() => setIsSlugManuallyEdited(true)}
              onMarkTimeZoneManuallyEdited={() => setIsTimeZoneManuallyEdited(true)}
            />
          )}
        </CardContent>
      </Card>
    </div>
  )
}
