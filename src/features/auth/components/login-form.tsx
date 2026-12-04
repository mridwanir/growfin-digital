'use client'

import { revalidateLogic, useForm, useSelector } from '@tanstack/react-form'
import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useLayoutEffect, useMemo, useState } from 'react'

import { GoogleIcon } from '@/components/brand'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyContent, EmptyHeader, EmptyMedia } from '@/components/ui/empty'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Spinner } from '@/components/ui/spinner'
import { authClient } from '@/lib/auth/client'

import { buildLoginSchema, buildPasswordResetSchema } from '../schemas'

type LoginStep = 'credentials' | 'reset_password_sent' | 'reset_password'

export function LoginForm() {
  const router = useRouter()
  const tAuth = useTranslations('auth')
  const tCommon = useTranslations('common')

  const [step, setStep] = useState<LoginStep>('credentials')
  const [googleLoading, setGoogleLoading] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [sentEmail, setSentEmail] = useState('')

  const loginSchema = useMemo(() => buildLoginSchema(tCommon), [tCommon])
  const resetSchema = useMemo(() => buildPasswordResetSchema(tAuth), [tAuth])

  useLayoutEffect(() => {
    return () => {
      setFormError(null)
      setStep('credentials')
      setSentEmail('')
    }
  }, [])

  const loginForm = useForm({
    validationLogic: revalidateLogic(),
    defaultValues: {
      email: '',
      password: '',
    },
    validators: {
      onDynamic: loginSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      const parsed = loginSchema.safeParse(value)
      if (!parsed.success) {
        return
      }

      try {
        const { error: authError } = await authClient.signIn.email({
          callbackURL: '/dashboard',
          email: parsed.data.email,
          password: parsed.data.password,
        })

        if (authError) {
          setFormError(authError.message || tAuth('login.signInError'))
        } else {
          loginForm.reset()
          router.push('/dashboard')
        }
      } catch (err) {
        setFormError(err instanceof Error ? err.message : tAuth('login.signInError'))
      }
    },
  })

  const resetForm = useForm({
    validationLogic: revalidateLogic(),
    defaultValues: {
      email: '',
    },
    validators: {
      onDynamic: resetSchema,
    },
    onSubmit: async ({ value }) => {
      setFormError(null)
      const parsed = resetSchema.safeParse(value)
      if (!parsed.success) {
        return
      }

      try {
        const { error: authError } = await authClient.requestPasswordReset({
          email: parsed.data.email,
        })

        if (authError) {
          setFormError(authError.message || tAuth('login.resetInvalidEmail'))
        } else {
          setSentEmail(parsed.data.email)
          setStep('reset_password_sent')
        }
      } catch (err) {
        setFormError(err instanceof Error ? err.message : tAuth('login.resetInvalidEmail'))
      }
    },
  })

  const isLoginSubmitting = useSelector(loginForm.store, state => state.isSubmitting)
  const isResetSubmitting = useSelector(resetForm.store, state => state.isSubmitting)
  const isCredentialsDisabled = isLoginSubmitting || googleLoading

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true)
    setFormError(null)
    try {
      await authClient.signIn.social({
        callbackURL: '/dashboard',
        provider: 'google',
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : tAuth('login.signInError'))
      setGoogleLoading(false)
    }
  }

  const returnToCredentials = () => {
    setStep('credentials')
    setFormError(null)
    setSentEmail('')
    loginForm.setFieldValue('password', '')
  }

  return (
    <div className="bg-page flex min-h-screen items-center justify-center px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="bg-accent-solid text-on-accent mx-auto flex size-12 items-center justify-center rounded-xl">
            <Mail className="size-6" />
          </div>
          <CardTitle className="text-2xl font-bold tracking-tight">
            {step === 'credentials' && tAuth('login.signInTitle')}
            {step === 'reset_password' && tAuth('login.resetTitle')}
            {step === 'reset_password_sent' && tAuth('login.checkEmail')}
          </CardTitle>
          <CardDescription>
            {step === 'credentials' && tAuth('login.signInDescription')}
            {step === 'reset_password' && tAuth('login.resetDescription')}
            {step === 'reset_password_sent' &&
              tAuth('login.resetSentDescription', { email: sentEmail })}
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-6">
          {formError && (
            <Alert variant="destructive">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}

          {step === 'credentials' && (
            <form
              noValidate
              className="flex flex-col gap-6"
              onSubmit={e => {
                e.preventDefault()
                e.stopPropagation()
                void loginForm.handleSubmit()
              }}
            >
              <FieldGroup>
                <loginForm.Field name="email">
                  {field => {
                    const isInvalid = field.state.meta.errors.length > 0
                    return (
                      <Field data-invalid={isInvalid ? true : undefined}>
                        <FieldLabel htmlFor="login-email">{tAuth('login.emailLabel')}</FieldLabel>
                        <Input
                          required
                          aria-describedby={isInvalid ? 'login-email-error' : undefined}
                          aria-invalid={isInvalid ? true : undefined}
                          autoComplete="email"
                          disabled={isCredentialsDisabled}
                          id="login-email"
                          name={field.name}
                          placeholder={tAuth('login.emailPlaceholder')}
                          type="email"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={e => {
                            field.handleChange(e.target.value)
                            if (formError) setFormError(null)
                          }}
                        />
                        <FieldError errors={field.state.meta.errors} id="login-email-error" />
                      </Field>
                    )
                  }}
                </loginForm.Field>

                <loginForm.Field name="password">
                  {field => {
                    const isInvalid = field.state.meta.errors.length > 0
                    return (
                      <Field data-invalid={isInvalid ? true : undefined}>
                        <div className="flex items-center justify-between">
                          <FieldLabel htmlFor="login-password">
                            {tAuth('login.passwordLabel')}
                          </FieldLabel>
                          <Button
                            className="text-xs"
                            disabled={isCredentialsDisabled}
                            type="button"
                            variant="link"
                            onClick={() => {
                              setFormError(null)
                              resetForm.setFieldValue('email', loginForm.getFieldValue('email'))
                              setStep('reset_password')
                            }}
                          >
                            {tAuth('login.forgotPassword')}
                          </Button>
                        </div>
                        <Input
                          required
                          aria-describedby={isInvalid ? 'login-password-error' : undefined}
                          aria-invalid={isInvalid ? true : undefined}
                          autoComplete="current-password"
                          disabled={isCredentialsDisabled}
                          id="login-password"
                          name={field.name}
                          placeholder={tAuth('login.passwordPlaceholder')}
                          type="password"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={e => {
                            field.handleChange(e.target.value)
                            if (formError) setFormError(null)
                          }}
                        />
                        <FieldError errors={field.state.meta.errors} id="login-password-error" />
                      </Field>
                    )
                  }}
                </loginForm.Field>
              </FieldGroup>

              <div className="flex flex-col gap-3">
                <Button className="w-full" disabled={isCredentialsDisabled} size="lg" type="submit">
                  {isLoginSubmitting && <Spinner data-icon="inline-start" />}
                  {isLoginSubmitting
                    ? tAuth('login.signInSubmitting')
                    : tAuth('login.signInSubmit')}
                </Button>

                <div className="relative my-1">
                  <div className="absolute inset-0 flex items-center">
                    <span className="border-separator w-full border-t" />
                  </div>
                  <div className="relative flex justify-center text-xs uppercase">
                    <span className="bg-card text-secondary px-2">{tAuth('login.orDivider')}</span>
                  </div>
                </div>

                <Button
                  className="w-full"
                  disabled={isCredentialsDisabled}
                  size="lg"
                  type="button"
                  variant="outline"
                  onClick={handleGoogleSignIn}
                >
                  {googleLoading ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <GoogleIcon className="mr-2 size-4" />
                  )}
                  <span>
                    {googleLoading ? tAuth('login.googleLoading') : tAuth('login.googleButton')}
                  </span>
                </Button>

                <div className="text-secondary text-center text-xs">
                  {tAuth('login.noAccountPrompt')}{' '}
                  <Link
                    className="text-accent-text focus-visible:outline-focus font-medium hover:underline focus-visible:rounded-xs focus-visible:outline-2 focus-visible:outline-offset-2"
                    href="/onboarding"
                  >
                    {tAuth('login.createAccountLink')}
                  </Link>
                </div>
              </div>
            </form>
          )}

          {step === 'reset_password_sent' && (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <CheckCircle2 className="text-accent-text" />
                </EmptyMedia>
              </EmptyHeader>
              <EmptyContent className="flex flex-col gap-3">
                <Button className="w-full" variant="ghost" onClick={returnToCredentials}>
                  <ArrowLeft data-icon="inline-start" />
                  {tAuth('login.backToSignIn')}
                </Button>
              </EmptyContent>
            </Empty>
          )}

          {step === 'reset_password' && (
            <form
              noValidate
              className="flex flex-col gap-6"
              onSubmit={e => {
                e.preventDefault()
                e.stopPropagation()
                void resetForm.handleSubmit()
              }}
            >
              <FieldGroup>
                <resetForm.Field name="email">
                  {field => {
                    const isInvalid = field.state.meta.errors.length > 0
                    return (
                      <Field data-invalid={isInvalid ? true : undefined}>
                        <FieldLabel htmlFor="reset-email">{tAuth('login.emailLabel')}</FieldLabel>
                        <Input
                          required
                          aria-describedby={isInvalid ? 'reset-email-error' : undefined}
                          aria-invalid={isInvalid ? true : undefined}
                          autoComplete="email"
                          disabled={isResetSubmitting}
                          id="reset-email"
                          name={field.name}
                          placeholder={tAuth('login.emailPlaceholder')}
                          type="email"
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={e => {
                            field.handleChange(e.target.value)
                            if (formError) setFormError(null)
                          }}
                        />
                        <FieldError errors={field.state.meta.errors} id="reset-email-error" />
                      </Field>
                    )
                  }}
                </resetForm.Field>
              </FieldGroup>

              <div className="flex flex-col gap-3">
                <Button className="w-full" disabled={isResetSubmitting} size="lg" type="submit">
                  {isResetSubmitting && <Spinner data-icon="inline-start" />}
                  {isResetSubmitting ? tAuth('login.resetSubmitting') : tAuth('login.resetSubmit')}
                </Button>
                <Button
                  className="w-full"
                  type="button"
                  variant="ghost"
                  onClick={returnToCredentials}
                >
                  <ArrowLeft data-icon="inline-start" />
                  {tAuth('login.backToSignIn')}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
