'use client'

import type { PlaceCandidate } from '@/features/generator'

import { revalidateLogic, useForm, useSelector } from '@tanstack/react-form'
import { AlertCircle, MapPin } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useMemo } from 'react'

import { ChoiceCard } from '@/components/shared/choice-card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'

import { buildMapsLookupSchema } from '../schemas'

export interface OnboardingStepOneProps {
  candidates: PlaceCandidate[]
  defaultMapsInput?: string
  errorMessage: string | null
  isLookupPending: boolean
  resolvingCandidateId: string | null
  onLookupSubmit: (rawInput: string) => Promise<void> | void
  onManualSetup: () => void
  onMapsInputChange?: (value: string) => void
  onSelectCandidate: (candidate: PlaceCandidate) => void
}

export function OnboardingStepOne({
  candidates,
  defaultMapsInput = '',
  errorMessage,
  isLookupPending,
  resolvingCandidateId,
  onLookupSubmit,
  onManualSetup,
  onMapsInputChange,
  onSelectCandidate,
}: OnboardingStepOneProps) {
  const t = useTranslations('auth')
  const mapsLookupSchema = useMemo(() => buildMapsLookupSchema(t), [t])
  const visibleCandidates = candidates.slice(0, 3)

  const form = useForm({
    validationLogic: revalidateLogic(),
    defaultValues: {
      mapsInput: defaultMapsInput,
    },
    validators: {
      onDynamic: mapsLookupSchema,
    },
    onSubmit: async ({ value }) => {
      const parsed = mapsLookupSchema.safeParse(value)
      if (!parsed.success) {
        return
      }
      await onLookupSubmit(parsed.data.mapsInput)
    },
  })

  const isSubmitting = useSelector(form.store, state => state.isSubmitting)
  const isBusy = isLookupPending || isSubmitting

  return (
    <div className="flex flex-col gap-5">
      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      <div className="bg-card border-subtle shadow-raised flex flex-col gap-4 rounded-lg border p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="bg-accent-subtle border-accent-border text-accent-solid flex size-10 shrink-0 items-center justify-center rounded-md border">
            <MapPin aria-hidden="true" className="size-5" />
          </div>
          <h2 className="font-heading text-primary text-base font-semibold">
            {t('onboarding.step1.importButton')}
          </h2>
        </div>

        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={event => {
            event.preventDefault()
            event.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <FieldGroup>
            <form.Field name="mapsInput">
              {field => {
                const isInvalid = field.state.meta.errors.length > 0
                return (
                  <Field data-invalid={isInvalid ? true : undefined}>
                    <FieldLabel htmlFor="maps-link">{t('onboarding.step1.mapsLabel')}</FieldLabel>
                    <Input
                      aria-describedby={isInvalid ? 'maps-link-error' : 'maps-link-hint'}
                      aria-invalid={isInvalid ? true : undefined}
                      autoComplete="off"
                      disabled={isBusy}
                      id="maps-link"
                      name={field.name}
                      placeholder={t('onboarding.step1.mapsPlaceholder')}
                      type="text"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={event => {
                        const nextValue = event.target.value
                        field.handleChange(nextValue)
                        onMapsInputChange?.(nextValue)
                      }}
                    />
                    <FieldDescription id="maps-link-hint">
                      {t('onboarding.step1.mapsHint')}
                    </FieldDescription>
                    <FieldError errors={field.state.meta.errors} id="maps-link-error" />
                  </Field>
                )
              }}
            </form.Field>
          </FieldGroup>

          <Button className="w-full" disabled={isBusy} size="xl" type="submit">
            {isBusy && !resolvingCandidateId ? (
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
      </div>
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
          <span className="bg-page text-secondary px-3">{t('onboarding.step1.orDivider')}</span>
        </div>
      </div>

      <Button className="w-full" size="xl" type="button" variant="outline" onClick={onManualSetup}>
        {t('onboarding.step1.manualButton')}
      </Button>
    </div>
  )
}
