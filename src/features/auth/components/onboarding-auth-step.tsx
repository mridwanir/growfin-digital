'use client'

import type { RegisterablePlan } from '../utils'

import { useTranslations } from 'next-intl'
import Link from 'next/link'

import { Button, buttonVariants } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'

import { AuthSplitShell } from './auth-split-shell'
import { LoginForm } from './login-form'
import { RegisterAccountView } from './register-form'

export type Step3AuthMode = 'login' | 'register'

export interface OnboardingAuthStepProps {
  effectivePlan: RegisterablePlan | null
  hasSingleTenantConflict: boolean
  isAutoSubmitting: boolean
  isSigningOut: boolean
  mode: Step3AuthMode
  onBack: () => void
  onLoggedIn: () => Promise<void> | void
  onModeChange: (mode: Step3AuthMode) => void
  onRegistered: () => void
  onSignUpWithAnotherEmail: () => void
}

function SingleTenantConflictStep({
  isSigningOut,
  onBack,
  onSignUpWithAnotherEmail,
}: {
  isSigningOut: boolean
  onBack: () => void
  onSignUpWithAnotherEmail: () => void
}) {
  const t = useTranslations('auth')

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

export function OnboardingAuthStep({
  effectivePlan,
  hasSingleTenantConflict,
  isAutoSubmitting,
  isSigningOut,
  mode,
  onBack,
  onLoggedIn,
  onModeChange,
  onRegistered,
  onSignUpWithAnotherEmail,
}: OnboardingAuthStepProps) {
  const onboardingTargetUrl = effectivePlan ? `/onboarding?plan=${effectivePlan}` : '/onboarding'

  if (hasSingleTenantConflict) {
    return (
      <SingleTenantConflictStep
        isSigningOut={isSigningOut}
        onBack={onBack}
        onSignUpWithAnotherEmail={onSignUpWithAnotherEmail}
      />
    )
  }

  return mode === 'login' ? (
    <LoginForm
      googleCallbackUrl={onboardingTargetUrl}
      isExternalPending={isAutoSubmitting}
      step={3}
      onBack={onBack}
      onLoggedIn={onLoggedIn}
      onSuccessRedirect={false}
      onSwitchToRegister={() => onModeChange('register')}
    />
  ) : (
    <RegisterAccountView
      initialPlan={effectivePlan}
      step={3}
      onBack={onBack}
      onRegistered={onRegistered}
      onSuccessRedirect={false}
      onSwitchToLogin={() => onModeChange('login')}
    />
  )
}
