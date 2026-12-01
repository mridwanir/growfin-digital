import NextLink from 'next/link'

import { buttonVariants } from '@/components/ui/button'
import { getSession } from '@/features/auth/server'

import 'server-only'

export type HelpAuthActionsVariant = 'desktop' | 'mobile-drawer' | 'mobile-header'

export interface HelpAuthActionsFallbackProps {
  loginLabel: string
  registerLabel: string
  variant: HelpAuthActionsVariant
}

export interface HelpAuthActionsProps extends HelpAuthActionsFallbackProps {
  backToDashboardLabel: string
}

export function HelpAuthActionsFallback({
  loginLabel,
  registerLabel,
  variant,
}: HelpAuthActionsFallbackProps) {
  if (variant === 'mobile-header') {
    return (
      <NextLink className={buttonVariants({ size: 'sm', variant: 'primary' })} href="/register">
        {registerLabel}
      </NextLink>
    )
  }

  if (variant === 'mobile-drawer') {
    return (
      <>
        <NextLink
          className={buttonVariants({ className: 'w-full', size: 'lg', variant: 'outline' })}
          href="/login"
        >
          {loginLabel}
        </NextLink>
        <NextLink
          className={buttonVariants({ className: 'w-full', size: 'lg', variant: 'primary' })}
          href="/register"
        >
          {registerLabel}
        </NextLink>
      </>
    )
  }

  return (
    <>
      <NextLink className={buttonVariants({ size: 'lg', variant: 'ghost' })} href="/login">
        {loginLabel}
      </NextLink>
      <NextLink className={buttonVariants({ size: 'lg', variant: 'primary' })} href="/register">
        {registerLabel}
      </NextLink>
    </>
  )
}

export async function HelpAuthActions({
  backToDashboardLabel,
  loginLabel,
  registerLabel,
  variant,
}: HelpAuthActionsProps) {
  const sessionResult = await getSession()

  if (sessionResult.data?.user) {
    if (variant === 'mobile-header') {
      return (
        <NextLink className={buttonVariants({ size: 'sm', variant: 'primary' })} href="/dashboard">
          {backToDashboardLabel}
        </NextLink>
      )
    }

    if (variant === 'mobile-drawer') {
      return (
        <NextLink
          className={buttonVariants({ className: 'w-full', size: 'lg', variant: 'primary' })}
          href="/dashboard"
        >
          {backToDashboardLabel}
        </NextLink>
      )
    }

    return (
      <NextLink className={buttonVariants({ size: 'lg', variant: 'primary' })} href="/dashboard">
        {backToDashboardLabel}
      </NextLink>
    )
  }

  return (
    <HelpAuthActionsFallback
      loginLabel={loginLabel}
      registerLabel={registerLabel}
      variant={variant}
    />
  )
}
