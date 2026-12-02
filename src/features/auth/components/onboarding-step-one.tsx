'use client'

import type { PlaceCandidate } from '@/features/generator'

import { AlertCircle, MapPin } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { ChoiceCard } from '@/components/shared/choice-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'

export interface OnboardingStepOneProps {
  candidates: PlaceCandidate[]
  errorMessage: string | null
  inputError: string | null
  isLookupPending: boolean
  mapsInput: string
  resolvingCandidateId: string | null
  onLookupSubmit: (event: React.FormEvent) => void
  onManualSetup: () => void
  onMapsInputChange: (value: string) => void
  onSelectCandidate: (candidate: PlaceCandidate) => void
}

export function OnboardingStepOne({
  candidates,
  errorMessage,
  inputError,
  isLookupPending,
  mapsInput,
  resolvingCandidateId,
  onLookupSubmit,
  onManualSetup,
  onMapsInputChange,
  onSelectCandidate,
}: OnboardingStepOneProps) {
  const t = useTranslations('auth')
  const visibleCandidates = candidates.slice(0, 3)

  return (
    <div className="flex flex-col gap-5">
      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <form noValidate className="flex flex-col gap-4" onSubmit={onLookupSubmit}>
        <FieldGroup>
          <Field data-invalid={inputError ? true : undefined}>
            <FieldLabel htmlFor="maps-link">{t('onboarding.step1.mapsLabel')}</FieldLabel>
            <Input
              aria-describedby={inputError ? 'maps-link-error' : 'maps-link-hint'}
              aria-invalid={inputError ? true : undefined}
              autoComplete="off"
              disabled={isLookupPending}
              id="maps-link"
              name="mapsLink"
              placeholder={t('onboarding.step1.mapsPlaceholder')}
              type="text"
              value={mapsInput}
              onChange={event => onMapsInputChange(event.target.value)}
            />
            <FieldDescription id="maps-link-hint">
              {t('onboarding.step1.mapsHint')}
            </FieldDescription>
            <FieldError id="maps-link-error">{inputError}</FieldError>
          </Field>
        </FieldGroup>

        <Button className="w-full" disabled={isLookupPending} size="lg" type="submit">
          {isLookupPending && !resolvingCandidateId ? (
            <>
              <Spinner aria-hidden="true" className="mr-2" />
              {t('onboarding.step1.importingButton')}
            </>
          ) : (
            <>
              <MapPin aria-hidden="true" className="mr-2 size-4" />
              {t('onboarding.step1.importButton')}
            </>
          )}
        </Button>
      </form>

      {visibleCandidates.length > 0 && (
        <div
          aria-labelledby="maps-candidates-title"
          className="flex flex-col gap-2.5"
          role="region"
        >
          <div>
            <h2 className="text-primary text-sm font-semibold" id="maps-candidates-title">
              {t('onboarding.step1.candidatesTitle')}
            </h2>
            <p className="text-secondary mt-0.5 text-xs">
              {t('onboarding.step1.candidatesSubtitle')}
            </p>
          </div>

          <ul className="flex flex-col gap-2">
            {visibleCandidates.map(candidate => {
              const isResolvingThis = resolvingCandidateId === candidate.id
              return (
                <li key={candidate.id}>
                  <ChoiceCard
                    className="w-full p-3"
                    disabled={isLookupPending}
                    pressed={isResolvingThis}
                    variant="toggle"
                    onClick={() => onSelectCandidate(candidate)}
                  >
                    <div className="flex w-full items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-primary text-sm font-semibold">{candidate.name}</p>
                        {candidate.address && (
                          <p className="text-secondary mt-0.5 text-xs">{candidate.address}</p>
                        )}
                      </div>
                      <span className="text-accent-text inline-flex shrink-0 items-center gap-1.5 text-xs font-medium">
                        {isResolvingThis ? (
                          <>
                            <Spinner aria-hidden="true" className="size-3.5" />
                            {t('onboarding.step1.loadingCandidate')}
                          </>
                        ) : (
                          t('onboarding.step1.selectCandidate')
                        )}
                      </span>
                    </div>
                  </ChoiceCard>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="relative my-1">
        <div className="absolute inset-0 flex items-center">
          <span className="border-separator w-full border-t" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-card text-secondary px-2">{t('onboarding.step1.orDivider')}</span>
        </div>
      </div>

      <Button className="w-full" size="lg" type="button" variant="outline" onClick={onManualSetup}>
        {t('onboarding.step1.manualButton')}
      </Button>
    </div>
  )
}
