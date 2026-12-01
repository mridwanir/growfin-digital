'use client'

import type { RegisterablePlan } from '../utils'

import { UserPlus } from 'lucide-react'
import { useLocale, useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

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

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [consentAccepted, setConsentAccepted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [consentError, setConsentError] = useState<string | null>(null)

  useEffect(() => {
    persistSelectedPlan(sanitizedPlan)
  }, [sanitizedPlan])

  const onboardingTargetUrl = sanitizedPlan ? `/onboarding?plan=${sanitizedPlan}` : '/onboarding'

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setEmailError(null)
    setPasswordError(null)
    setConsentError(null)

    const trimmedEmail = email.trim()
    let hasValidationError = false

    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setEmailError(t('register.errors.emailInvalid'))
      hasValidationError = true
    }

    if (!password || password.length < 8) {
      setPasswordError(t('register.errors.passwordMin'))
      hasValidationError = true
    }

    if (!consentAccepted) {
      setConsentError(t('register.consentRequired'))
      hasValidationError = true
    }

    if (hasValidationError) {
      return
    }

    persistSelectedPlan(sanitizedPlan)
    setLoading(true)
    try {
      const result = await authClient.signUp.email({
        name: deriveUserNameFromEmail(trimmedEmail),
        email: trimmedEmail,
        password,
      })

      if (result.error) {
        setFormError(result.error.message || t('register.errors.signUpFailed'))
        return
      }

      onRegistered?.()
      if (onSuccessRedirect) {
        router.push(onboardingTargetUrl)
      } else {
        router.refresh()
      }
    } catch {
      setFormError(t('register.errors.unexpected'))
    } finally {
      setLoading(false)
    }
  }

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

          <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit}>
            <FieldGroup>
              <Field data-invalid={emailError ? true : undefined}>
                <FieldLabel htmlFor="register-email">{t('register.emailLabel')}</FieldLabel>
                <Input
                  required
                  aria-describedby={emailError ? 'register-email-error' : undefined}
                  aria-invalid={emailError ? true : undefined}
                  autoComplete="email"
                  disabled={loading || googleLoading}
                  id="register-email"
                  name="email"
                  placeholder={t('register.emailPlaceholder')}
                  type="email"
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value)
                    if (emailError) setEmailError(null)
                  }}
                />
                <FieldError id="register-email-error">{emailError}</FieldError>
              </Field>

              <Field data-invalid={passwordError ? true : undefined}>
                <FieldLabel htmlFor="register-password">{t('register.passwordLabel')}</FieldLabel>
                <Input
                  required
                  aria-invalid={passwordError ? true : undefined}
                  autoComplete="new-password"
                  disabled={loading || googleLoading}
                  id="register-password"
                  name="password"
                  placeholder={t('register.passwordPlaceholder')}
                  type="password"
                  value={password}
                  onChange={e => {
                    setPassword(e.target.value)
                    if (passwordError) setPasswordError(null)
                  }}
                  aria-describedby={
                    passwordError ? 'register-password-error' : 'register-password-hint'
                  }
                />
                <FieldDescription id="register-password-hint">
                  {t('register.passwordHint')}
                </FieldDescription>
                <FieldError id="register-password-error">{passwordError}</FieldError>
              </Field>

              <Field data-invalid={consentError ? true : undefined}>
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    aria-describedby={consentError ? 'register-consent-error' : undefined}
                    aria-invalid={consentError ? true : undefined}
                    aria-labelledby="register-consent-label"
                    checked={consentAccepted}
                    className="mt-0.5"
                    disabled={loading || googleLoading}
                    id="register-consent"
                    onCheckedChange={checked => {
                      const nextChecked = checked === true
                      setConsentAccepted(nextChecked)
                      if (nextChecked && consentError) {
                        setConsentError(null)
                      }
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
                <FieldError id="register-consent-error">{consentError}</FieldError>
              </Field>
            </FieldGroup>

            <Button className="w-full" disabled={loading || googleLoading} size="lg" type="submit">
              {loading ? (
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
              disabled={loading || googleLoading}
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
