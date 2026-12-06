'use client'

import type { OnboardingDraft } from '../onboarding-draft'
import type { CreateStoreOnboardingInput } from '../schemas'
import type { RegisterablePlan } from '../utils'
import type { Step2SubmitOutcome } from './onboarding-step-two-form'
import type {
  PlaceCandidate,
  PlacesLookupErrorCode,
  PlacesLookupWarning,
  VerifiedBusinessProfile,
} from '@/features/generator'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'
import type { ActionResultLike } from '@/lib/safe-action-client'

import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { Button, buttonVariants } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { stripIndonesianPhonePrefix } from '@/features/storefront'
import { authClient } from '@/lib/auth/client'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { resolveDefaultTimeZoneForLocation } from '@/lib/i18n/timezone'
import { getActionErrorMessage, toFormServerErrors } from '@/lib/safe-action-client'
import { cn } from '@/lib/utils'

import { createStoreOnboardingAction } from '../actions'
import {
  clearOnboardingDraft,
  markOnboardingDraftPendingAutoSubmit,
  persistSelectedPlan,
  readOnboardingDraft,
  readSelectedPlan,
  writeOnboardingDraft,
} from '../onboarding-draft'
import { generateSlug, sanitizePlanHint } from '../utils'
import { AuthSplitShell } from './auth-split-shell'
import { LoginForm } from './login-form'
import { OnboardingStepOne } from './onboarding-step-one'
import { OnboardingStepTwo } from './onboarding-step-two'
import {
  createDefaultStep2Values,
  normalizeStep2OperatingHours,
  useOnboardingStepTwoForm,
} from './onboarding-step-two-form'
import { RegisterAccountView } from './register-form'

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
  initialPlan?: string | null
  initialStep?: 1 | 2
  isAuthenticated?: boolean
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
function toStep2FormValues(
  payload: CreateStoreOnboardingInput,
  fallbackLocale: AppLocale,
): CreateStoreOnboardingInput {
  return {
    ...payload,
    address: payload.address ?? '',
    city: payload.city ?? '',
    locale: payload.locale ?? fallbackLocale,
    operatingHours: normalizeStep2OperatingHours(payload.operatingHours),
    phone: stripIndonesianPhonePrefix(payload.phone),
    timeZone:
      payload.timeZone ??
      resolveDefaultTimeZoneForLocation({
        address: payload.address ?? null,
        city: payload.city ?? null,
      }),
  }
}

function resolveSetupStepTitle(
  step: 1 | 2,
  entryMode: EntryMode,
  t: LocaleTranslator<'auth'>,
): string {
  if (step === 1) {
    return t('onboarding.step1.title')
  }
  return entryMode === 'maps' ? t('onboarding.step2.confirmTitle') : t('onboarding.step2.title')
}

function SingleTenantConflictStep({
  isSigningOut,
  t,
  onBack,
  onSignUpWithAnotherEmail,
}: {
  isSigningOut: boolean
  t: LocaleTranslator<'auth'>
  onBack: () => void
  onSignUpWithAnotherEmail: () => void
}) {
  return (
    <AuthSplitShell contentWidth="narrow" showcaseVariant="login" step={3} onBack={onBack}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h2 text-primary font-semibold">
            {t('onboarding.singleTenant.title')}
          </h1>
          <p className="text-secondary text-base">{t('onboarding.singleTenant.description')}</p>
        </div>

        <div className="flex flex-col gap-3">
          <Link className={buttonVariants({ className: 'w-full', size: 'xl' })} href="/dashboard">
            {t('onboarding.singleTenant.openDashboard')}
          </Link>
          <Button
            className="w-full"
            disabled={isSigningOut}
            size="xl"
            type="button"
            variant="outline"
            onClick={onSignUpWithAnotherEmail}
          >
            {isSigningOut && <Spinner className="mr-2" />}
            {isSigningOut
              ? t('onboarding.singleTenant.signingOut')
              : t('onboarding.singleTenant.useAnotherEmail')}
          </Button>
        </div>
      </div>
    </AuthSplitShell>
  )
}

export function OnboardingWizard({
  initialPlan = null,
  initialStep = 1,
  isAuthenticated = false,
  userEmail: _userEmail = null,
  userName: _userName = null,
}: OnboardingWizardProps) {
  const router = useRouter()
  const t = useTranslations('auth')
  const tCommon = useTranslations('common')
  const rawLocale = useLocale()
  const activeLocale = resolveSupportedLocale(rawLocale)
  const sanitizedInitialPlan = sanitizePlanHint(initialPlan)

  const [step, setStep] = useState<1 | 2 | 3>(initialStep)
  const [entryMode, setEntryMode] = useState<EntryMode>(initialStep === 2 ? 'manual' : null)
  const [isAuthenticatedState, setIsAuthenticatedState] = useState(isAuthenticated)
  const effectiveIsAuthenticated = isAuthenticated || isAuthenticatedState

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
  const [restoredStep2Notices, setRestoredStep2Notices] = useState<string[]>([])

  // Step 2 Form Helpers & Error Banner
  const [step2DefaultValues, setStep2DefaultValues] = useState<CreateStoreOnboardingInput>(() =>
    createDefaultStep2Values(activeLocale),
  )
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false)
  const [isIntentManuallyEdited, setIsIntentManuallyEdited] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [isAutoSubmitting, setIsAutoSubmitting] = useState(false)
  const [slugFocusRequest, setSlugFocusRequest] = useState(0)
  const [step3AuthMode, setStep3AuthMode] = useState<'login' | 'register'>('register')
  const [hasSingleTenantConflict, setHasSingleTenantConflict] = useState(false)
  const [isSigningOut, setIsSigningOut] = useState(false)
  const lookupAbortControllerRef = useRef<AbortController | null>(null)
  const pendingRedirectUrlRef = useRef<string>('/onboarding/preview')
  const pendingDraftRef = useRef<OnboardingDraft | null>(null)
  const pendingStep3ConflictRef = useRef(false)
  const hasAutoSubmittedRef = useRef(false)
  const isMountedRef = useRef(true)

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

  useEffect(() => {
    persistSelectedPlan(sanitizedInitialPlan)
  }, [sanitizedInitialPlan])

  const clearGoogleProvenance = () => {
    setImportedProfile(null)
    setLookupWarnings([])
    setMovedFromPlaceId(null)
    setLandlineNotice(null)
    setRestoredStep2Notices([])
  }

  const resolvePostOnboardingUrl = (
    targetUrl: string,
    fallbackPlan: RegisterablePlan | null = null,
  ) => {
    const baseTarget = targetUrl || '/onboarding/preview'
    const effectivePlan = sanitizedInitialPlan ?? readSelectedPlan() ?? fallbackPlan
    if (effectivePlan) {
      persistSelectedPlan(effectivePlan)
    }
    if (!effectivePlan || baseTarget !== '/onboarding/preview') {
      return baseTarget
    }
    return `${baseTarget}?plan=${effectivePlan}`
  }

  const resetAfterTenantCreated = (targetUrl: string) => {
    clearOnboardingDraft()
    pendingDraftRef.current = null
    clearGoogleProvenance()
    setStep2DefaultValues(createDefaultStep2Values(activeLocale))
    setCandidates([])
    setLookupError(null)
    setSubmitError(null)
    setIsSlugManuallyEdited(false)
    setIsIntentManuallyEdited(false)
    setEntryMode(initialStep === 2 ? 'manual' : null)
    router.push(targetUrl)
  }

  const saveDraftForStep3 = (payload: CreateStoreOnboardingInput) => {
    const planHint = sanitizedInitialPlan ?? readSelectedPlan()
    const notices = buildStep2Notices({
      entryMode,
      landlineNotice,
      lookupWarnings,
      movedFromPlaceId,
      t,
    })
    const draft: OnboardingDraft = {
      entryMode,
      importedProfile,
      isIntentManuallyEdited,
      isSlugManuallyEdited,
      landlineNotice,
      lookupWarnings,
      movedFromPlaceId,
      payload,
      pendingAutoSubmit: true,
      planHint,
      step2Notices: notices,
      version: 1,
    }
    persistSelectedPlan(planHint)
    writeOnboardingDraft(draft)
    pendingDraftRef.current = draft
    hasAutoSubmittedRef.current = false
    setStep2DefaultValues(toStep2FormValues(payload, activeLocale))
  }

  const handleSubmitPayload = async (
    payload: CreateStoreOnboardingInput,
    mountedFields: ReadonlySet<string>,
  ): Promise<Step2SubmitOutcome> => {
    setSubmitError(null)
    pendingStep3ConflictRef.current = false

    if (!effectiveIsAuthenticated) {
      saveDraftForStep3(payload)
      return { ok: true, preserveValues: true }
    }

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
        if (result.serverError === t('onboarding.errors.alreadyHasTenant')) {
          saveDraftForStep3(payload)
          pendingStep3ConflictRef.current = true
          return { ok: true, preserveValues: true }
        }
        const message = getActionErrorMessage(result, t('onboarding.errors.unexpectedStep2'))
        setSubmitError(message)
        return {
          ok: false,
          serverErrors: { fields: {}, form: message },
        }
      }

      pendingRedirectUrlRef.current = resolvePostOnboardingUrl(result.data.redirectUrl)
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
      if (pendingStep3ConflictRef.current) {
        pendingStep3ConflictRef.current = false
        setSubmitError(null)
        setHasSingleTenantConflict(true)
        setStep3AuthMode('login')
        setStep(3)
        return
      }
      if (!effectiveIsAuthenticated) {
        setSubmitError(null)
        setStep(3)
        return
      }
      resetAfterTenantCreated(pendingRedirectUrlRef.current)
    },
  })

  const hydrateStep2FromDraft = (draft: OnboardingDraft) => {
    const hydratedFormValues = toStep2FormValues(draft.payload, activeLocale)
    setEntryMode(draft.entryMode)
    setImportedProfile(draft.importedProfile)
    setLookupWarnings(draft.lookupWarnings)
    setMovedFromPlaceId(draft.movedFromPlaceId)
    setLandlineNotice(draft.landlineNotice)
    setRestoredStep2Notices(draft.step2Notices ?? [])
    setIsSlugManuallyEdited(draft.isSlugManuallyEdited)
    setIsIntentManuallyEdited(draft.isIntentManuallyEdited)
    setStep2DefaultValues(hydratedFormValues)
    step2Form.reset(hydratedFormValues)
  }

  const updatePendingAutoSubmitFlag = (pending: boolean) => {
    markOnboardingDraftPendingAutoSubmit(pending, t, tCommon)
    if (pendingDraftRef.current) {
      pendingDraftRef.current = { ...pendingDraftRef.current, pendingAutoSubmit: pending }
    }
  }

  const restoreStep2ForRetry = (draft: OnboardingDraft) => {
    updatePendingAutoSubmitFlag(false)
    hydrateStep2FromDraft(draft)
    setStep(2)
  }

  const applyAutoSubmitValidationErrors = (
    draft: OnboardingDraft,
    result: ActionResultLike,
    deferStep2OnConflict: boolean,
  ) => {
    const serverErrors = toFormServerErrors(result)
    if (deferStep2OnConflict) {
      restoreStep2ForRetry(draft)
    }
    setIsAutoSubmitting(false)
    step2Form.setErrorMap({ onServer: serverErrors })

    if (serverErrors.fields.slug?.length) {
      setSlugFocusRequest(count => count + 1)
      return
    }
    setSubmitError(
      serverErrors.form ?? getActionErrorMessage(result, t('onboarding.errors.validationFailed')),
    )
  }

  const runAutoSubmitFromDraft = async (
    draft: OnboardingDraft,
    options: { deferStep2OnConflict?: boolean } = {},
  ) => {
    const deferStep2OnConflict = options.deferStep2OnConflict ?? false
    persistSelectedPlan(sanitizedInitialPlan ?? draft.planHint)
    if (!deferStep2OnConflict) {
      restoreStep2ForRetry(draft)
    }

    setSubmitError(null)
    setIsAutoSubmitting(true)

    try {
      const result = await createStoreOnboardingAction(draft.payload)
      if (!isMountedRef.current) return

      if (result.validationErrors) {
        applyAutoSubmitValidationErrors(draft, result, deferStep2OnConflict)
        return
      }

      if (result.serverError || !result.data) {
        setIsAutoSubmitting(false)
        if (result.serverError === t('onboarding.errors.alreadyHasTenant')) {
          updatePendingAutoSubmitFlag(true)
          setHasSingleTenantConflict(true)
          setStep(3)
          return
        }
        if (deferStep2OnConflict) {
          restoreStep2ForRetry(draft)
        }
        setSubmitError(getActionErrorMessage(result, t('onboarding.errors.unexpectedStep2')))
        return
      }

      setIsAutoSubmitting(false)
      step2Form.reset(createDefaultStep2Values(activeLocale))
      resetAfterTenantCreated(resolvePostOnboardingUrl(result.data.redirectUrl, draft.planHint))
    } catch {
      if (!isMountedRef.current) return
      if (deferStep2OnConflict) {
        restoreStep2ForRetry(draft)
      }
      setIsAutoSubmitting(false)
      setSubmitError(t('onboarding.errors.unexpectedStep2'))
    }
  }

  useEffect(() => {
    isMountedRef.current = true
    if (!effectiveIsAuthenticated || hasAutoSubmittedRef.current) {
      return () => {
        isMountedRef.current = false
      }
    }

    const draft = readOnboardingDraft(t, tCommon)
    if (!draft || !draft.pendingAutoSubmit) {
      return () => {
        isMountedRef.current = false
      }
    }

    hasAutoSubmittedRef.current = true
    void runAutoSubmitFromDraft(draft)

    return () => {
      isMountedRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- Run once per auth transition; StrictMode guarded by hasAutoSubmittedRef
  }, [effectiveIsAuthenticated])

  useEffect(() => {
    if (step === 2 && !isAutoSubmitting && slugFocusRequest > 0) {
      document.getElementById('store-slug')?.focus()
    }
  }, [isAutoSubmitting, slugFocusRequest, step])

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

  const handleBackFromStep3 = () => {
    markOnboardingDraftPendingAutoSubmit(false, t, tCommon)
    if (pendingDraftRef.current) {
      pendingDraftRef.current = { ...pendingDraftRef.current, pendingAutoSubmit: false }
    }
    setHasSingleTenantConflict(false)
    setSubmitError(null)
    setStep(2)
  }

  const handleStep3Registered = () => {
    setHasSingleTenantConflict(false)
    setIsAuthenticatedState(true)
    if (hasAutoSubmittedRef.current) {
      return
    }
    const draft = pendingDraftRef.current ?? readOnboardingDraft(t, tCommon)
    if (draft) {
      hasAutoSubmittedRef.current = true
      void runAutoSubmitFromDraft(draft)
    }
  }

  const handleStep3LoggedIn = async () => {
    hasAutoSubmittedRef.current = true
    setIsAuthenticatedState(true)
    setHasSingleTenantConflict(false)
    setIsAutoSubmitting(true)

    try {
      if (typeof authClient.organization?.list === 'function') {
        const orgListResult = await authClient.organization.list()
        if (!isMountedRef.current) {
          return
        }
        if (
          !orgListResult?.error &&
          Array.isArray(orgListResult?.data) &&
          orgListResult.data.length > 0
        ) {
          setIsAutoSubmitting(false)
          setHasSingleTenantConflict(true)
          return
        }
      }
    } catch {
      // Fall back to server-side guard in createStoreOnboardingAction
    }

    const draft = pendingDraftRef.current ?? readOnboardingDraft(t, tCommon)
    if (!draft) {
      setIsAutoSubmitting(false)
      return
    }

    await runAutoSubmitFromDraft(draft, { deferStep2OnConflict: true })
  }

  const handleSignUpWithAnotherEmail = async () => {
    setIsSigningOut(true)
    try {
      await authClient.signOut?.()
    } catch {
      // Proceed to clear local auth transition state so the user can register with another email
    } finally {
      if (isMountedRef.current) {
        setIsSigningOut(false)
      }
    }

    if (!isMountedRef.current) {
      return
    }

    setIsAuthenticatedState(false)
    hasAutoSubmittedRef.current = false
    setHasSingleTenantConflict(false)
    markOnboardingDraftPendingAutoSubmit(true, t, tCommon)
    if (pendingDraftRef.current) {
      pendingDraftRef.current = { ...pendingDraftRef.current, pendingAutoSubmit: true }
    }
    setStep3AuthMode('register')
  }

  const computedStep2Notices = buildStep2Notices({
    entryMode,
    landlineNotice,
    lookupWarnings,
    movedFromPlaceId,
    t,
  })
  const step2Notices = computedStep2Notices.length > 0 ? computedStep2Notices : restoredStep2Notices

  if (step === 3) {
    const effectivePlan = sanitizedInitialPlan ?? readSelectedPlan()
    const onboardingTargetUrl = effectivePlan ? `/onboarding?plan=${effectivePlan}` : '/onboarding'

    if (hasSingleTenantConflict) {
      return (
        <SingleTenantConflictStep
          isSigningOut={isSigningOut}
          t={t}
          onBack={handleBackFromStep3}
          onSignUpWithAnotherEmail={() => {
            void handleSignUpWithAnotherEmail()
          }}
        />
      )
    }

    return step3AuthMode === 'login' ? (
      <LoginForm
        googleCallbackUrl={onboardingTargetUrl}
        isExternalPending={isAutoSubmitting}
        step={3}
        onBack={handleBackFromStep3}
        onLoggedIn={handleStep3LoggedIn}
        onSuccessRedirect={false}
        onSwitchToRegister={() => setStep3AuthMode('register')}
      />
    ) : (
      <RegisterAccountView
        initialPlan={effectivePlan}
        onBack={handleBackFromStep3}
        onRegistered={handleStep3Registered}
        onSuccessRedirect={false}
        onSwitchToLogin={() => setStep3AuthMode('login')}
      />
    )
  }

  const isStep1 = step === 1
  const stepTitle = resolveSetupStepTitle(step, entryMode, t)
  return (
    <AuthSplitShell
      contentWidth={step === 2 ? 'wide' : 'medium'}
      dense={step === 2}
      showcaseVariant="setup"
      step={step}
      onBack={step === 2 ? handleBackToStep1 : undefined}
    >
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="font-heading text-h2 text-primary font-semibold">{stepTitle}</h1>
          <p className={cn('text-secondary', step === 2 ? 'text-ui' : 'text-base')}>
            {isStep1 ? t('onboarding.step1.subtitle') : t('onboarding.step2.subtitle')}
          </p>
        </div>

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
            isExternalSubmitting={isAutoSubmitting}
            isIntentManuallyEdited={isIntentManuallyEdited}
            isSlugManuallyEdited={isSlugManuallyEdited}
            step2Notices={step2Notices}
            submitError={submitError}
            onBackToStep1={handleBackToStep1}
            onMarkIntentManuallyEdited={() => setIsIntentManuallyEdited(true)}
            onMarkSlugManuallyEdited={() => setIsSlugManuallyEdited(true)}
          />
        )}
      </div>
    </AuthSplitShell>
  )
}
