'use client'

import type { RegisterablePlan } from '../utils'

import { revalidateLogic, useForm, useSelector } from '@tanstack/react-form'
import { UserPlus } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useLayoutEffect, useMemo, useState } from 'react'

import { GoogleIcon } from '@/components/brand'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { authClient } from '@/lib/auth/client'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

import { buildRegisterSchema } from '../schemas'
import { deriveUserNameFromEmail, getLegalRoutesForLocale, sanitizePlanHint } from '../utils'

const SELECTED_PLAN_STORAGE_KEY = 'meracik_selected_plan'

export interface RegisterAccountViewProps {
  initialPlan?: string | null
  onRegistered?: () => void
  onSuccessRedirect?: boolean
}

function persistSelectedPlan(plan: RegisterablePlan | null) {
  if (!plan) {
    return
  }
  try {
    window.sessionStorage.setItem(SELECTED_PLAN_STORAGE_KEY, plan)
  } catch {
    // Ignore unavailable storage
  }
  try {
    document.cookie = `${SELECTED_PLAN_STORAGE_KEY}=${plan}; Path=/; Max-Age=3600; SameSite=Lax`
  } catch {
    // Ignore cookie errors
  }
}

export function RegisterAccountView({
  initialPlan = null,
  onRegistered,
  onSuccessRedirect = true,
}: RegisterAccountViewProps) {
  const router = useRouter()
  const t = useTranslations('auth')
  const locale = resolveSupportedLocale(useLocale())
  const { privacyHref, termsHref } = getLegalRoutesForLocale(locale)
  const sanitizedPlan = sanitizePlanHint(initialPlan)

  const [googleLoading, setGoogleLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const registerSchema = useMemo(() => buildRegisterSchema(t), [t])

  useEffect(() => {
    persistSelectedPlan(sanitizedPlan)
  }, [sanitizedPlan])

  useLayoutEffect(() => {
    return () => {
      setFormError(null)
    }
  }, [])

  const onboardingTargetUrl = sanitizedPlan ? `/onboarding?plan=${sanitizedPlan}` : '/onboarding'

  const form = useForm({
    validationLogic: revalidateLogic(),
    defaultValues: {
      consentAccepted: false,
      email: '',
      password: '',
    },
    validators: {
      onDynamic: registerSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      const parsed = registerSchema.safeParse(value)
      if (!parsed.success) {
        return
      }

      persistSelectedPlan(sanitizedPlan)
      try {
        const result = await authClient.signUp.email({
          name: deriveUserNameFromEmail(parsed.data.email),
          email: parsed.data.email,
          password: parsed.data.password,
        })

        if (result.error) {
          setFormError(result.error.message || t('register.errors.signUpFailed'))
          return
        }

        form.reset()
        onRegistered?.()
        if (onSuccessRedirect) {
          router.push(onboardingTargetUrl)
        } else {
          router.refresh()
        }
      } catch {
        setFormError(t('register.errors.unexpected'))
      }
    },
  })

  const isSubmitting = useSelector(form.store, state => state.isSubmitting)
  const isDisabled = isSubmitting || googleLoading
  const handleGoogleSignIn = async () => {
    persistSelectedPlan(sanitizedPlan)
    setGoogleLoading(true)
    setFormError(null)
    try {
      await authClient.signIn.social({
        callbackURL: onboardingTargetUrl,
        provider: 'google',
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t('register.errors.googleFailed'))
      setGoogleLoading(false)
    }
  }

  return (
    <div className="bg-page flex min-h-screen items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="bg-accent-subtle text-accent-text mx-auto flex size-12 items-center justify-center rounded-xl">
            <UserPlus className="size-6" />
          </div>
          <CardTitle
            aria-level={1}
            className="mt-4 text-2xl font-bold tracking-tight"
            role="heading"
          >
            {t('register.title')}
          </CardTitle>
          <CardDescription>{t('register.subtitle')}</CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          <form
            noValidate
            className="flex flex-col gap-5"
            onSubmit={e => {
              e.preventDefault()
              e.stopPropagation()
              void form.handleSubmit()
            }}
          >
            <FieldGroup>
              <form.Field name="email">
                {field => {
                  const isInvalid = field.state.meta.errors.length > 0
                  return (
                    <Field data-invalid={isInvalid ? true : undefined}>
                      <FieldLabel htmlFor="register-email">{t('register.emailLabel')}</FieldLabel>
                      <Input
                        required
                        aria-describedby={isInvalid ? 'register-email-error' : undefined}
                        aria-invalid={isInvalid ? true : undefined}
                        autoComplete="email"
                        disabled={isDisabled}
                        id="register-email"
                        name={field.name}
                        placeholder={t('register.emailPlaceholder')}
                        type="email"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={e => {
                          field.handleChange(e.target.value)
                          if (formError) setFormError(null)
                        }}
                      />
                      <FieldError errors={field.state.meta.errors} id="register-email-error" />
                    </Field>
                  )
                }}
              </form.Field>

              <form.Field name="password">
                {field => {
                  const isInvalid = field.state.meta.errors.length > 0
                  return (
                    <Field data-invalid={isInvalid ? true : undefined}>
                      <FieldLabel htmlFor="register-password">
                        {t('register.passwordLabel')}
                      </FieldLabel>
                      <Input
                        required
                        aria-invalid={isInvalid ? true : undefined}
                        autoComplete="new-password"
                        disabled={isDisabled}
                        id="register-password"
                        name={field.name}
                        placeholder={t('register.passwordPlaceholder')}
                        type="password"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={e => {
                          field.handleChange(e.target.value)
                          if (formError) setFormError(null)
                        }}
                        aria-describedby={
                          isInvalid ? 'register-password-error' : 'register-password-hint'
                        }
                      />
                      <FieldDescription id="register-password-hint">
                        {t('register.passwordHint')}
                      </FieldDescription>
                      <FieldError errors={field.state.meta.errors} id="register-password-error" />
                    </Field>
                  )
                }}
              </form.Field>

              <form.Field name="consentAccepted">
                {field => {
                  const isInvalid = field.state.meta.errors.length > 0
                  return (
                    <Field data-invalid={isInvalid ? true : undefined}>
                      <div className="flex items-start gap-2.5">
                        <Checkbox
                          aria-describedby={isInvalid ? 'register-consent-error' : undefined}
                          aria-invalid={isInvalid ? true : undefined}
                          aria-labelledby="register-consent-label"
                          checked={field.state.value}
                          className="mt-0.5"
                          disabled={isDisabled}
                          id="register-consent"
                          name={field.name}
                          onBlur={field.handleBlur}
                          onCheckedChange={checked => {
                            field.handleChange(checked === true)
                          }}
                        />
                        <label
                          className="text-secondary cursor-pointer text-xs leading-relaxed select-none"
                          htmlFor="register-consent"
                          id="register-consent-label"
                        >
                          {t('register.consentPrefix')}{' '}
                          <Link
                            className="text-accent-text focus-visible:outline-focus font-medium underline underline-offset-2 focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
                            href={termsHref}
                          >
                            {t('register.termsLink')}
                          </Link>{' '}
                          {t('register.consentAnd')}{' '}
                          <Link
                            className="text-accent-text focus-visible:outline-focus font-medium underline underline-offset-2 focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
                            href={privacyHref}
                          >
                            {t('register.privacyLink')}
                          </Link>
                        </label>
                      </div>
                      <FieldError errors={field.state.meta.errors} id="register-consent-error" />
                    </Field>
                  )
                }}
              </form.Field>
            </FieldGroup>

            <Button className="w-full" disabled={isDisabled} size="lg" type="submit">
              {isSubmitting ? (
                <>
                  <Spinner className="mr-2" />
                  {t('register.submitting')}
                </>
              ) : (
                t('register.submit')
              )}
            </Button>

            <div className="relative my-1">
              <div className="absolute inset-0 flex items-center">
                <span className="border-separator w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card text-secondary px-2">{t('register.orDivider')}</span>
              </div>
            </div>

            <Button
              className="w-full"
              disabled={isDisabled}
              size="lg"
              type="button"
              variant="outline"
              onClick={handleGoogleSignIn}
            >
              {googleLoading ? (
                <>
                  <Spinner className="mr-2" />
                  <span>{t('register.googleLoading')}</span>
                </>
              ) : (
                <>
                  <GoogleIcon className="mr-2 size-4" />
                  <span>{t('register.googleButton')}</span>
                </>
              )}
            </Button>

            <div className="text-secondary text-center text-xs">
              {t('register.haveAccountPrompt')}{' '}
              <Link
                className="text-accent-text focus-visible:outline-focus font-medium hover:underline focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
                href="/login"
              >
                {t('register.signInLink')}
              </Link>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
