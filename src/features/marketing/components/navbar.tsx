'use client'

import type { ReactNode } from 'react'

import type { AppLocale } from '@/lib/i18n/locales'

import { MenuIcon } from 'lucide-react'
import Image from 'next/image'
import NextLink from 'next/link'
import { useState } from 'react'

import { MeracikWordmark } from '@/components/brand'
import { LocaleSwitcher } from '@/components/shared/locale-switcher'
import { Button, buttonVariants } from '@/components/ui/button'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { Link as MarketingLink } from '@/i18n/navigation'
import { cn } from '@/lib/utils'

export interface NavbarLabels {
  closeMenu: string
  faq: string
  features: string
  help: string
  login: string
  menuDescription: string
  menuTitle: string
  openMenu: string
  pricing: string
  register: string
  skipToContent: string
  themes: string
}

export interface NavbarProps {
  anchorPrefix?: '' | '/'
  desktopActionsSlot?: ReactNode
  labels: NavbarLabels
  locale: AppLocale
  mobileDrawerActionsSlot?: ReactNode
  mobileHeaderActionSlot?: ReactNode
}

const SECTION_ANCHORS = [
  { id: 'features', labelKey: 'features' },
  { id: 'themes', labelKey: 'themes' },
  { id: 'pricing', labelKey: 'pricing' },
  { id: 'faq', labelKey: 'faq' },
] as const

export function Navbar({
  anchorPrefix = '',
  desktopActionsSlot,
  labels,
  locale,
  mobileDrawerActionsSlot,
  mobileHeaderActionSlot,
}: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  function renderAnchorLink(
    sectionId: (typeof SECTION_ANCHORS)[number]['id'],
    label: string,
    className: string,
    onNavigate?: () => void,
  ) {
    if (anchorPrefix === '/') {
      return (
        <MarketingLink
          key={sectionId}
          className={className}
          href={`/#${sectionId}`}
          onClick={onNavigate}
        >
          {label}
        </MarketingLink>
      )
    }

    return (
      <a key={sectionId} className={className} href={`#${sectionId}`} onClick={onNavigate}>
        {label}
      </a>
    )
  }

  return (
    <header className="desktop:px-24 sticky top-0 z-40 px-3 py-4 sm:px-4 md:px-8">
      <a
        className="focus-visible:outline-focus bg-card text-primary shadow-floating sr-only rounded-md px-3 py-2 text-sm font-medium focus:not-sr-only focus:mb-2 focus:inline-flex"
        href="#main-content"
      >
        {labels.skipToContent}
      </a>

      <nav
        aria-label={labels.menuTitle}
        className="max-w-content border-subtle bg-card shadow-raised mx-auto flex h-[62px] items-center justify-between gap-2 rounded-lg border pr-2 pl-3.5 sm:pl-5"
      >
        <MarketingLink
          className="focus-visible:outline-focus flex shrink-0 items-center gap-2 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 sm:gap-2.5"
          href="/"
        >
          <Image
            alt=""
            aria-hidden="true"
            className="h-6 w-9 object-contain sm:h-7 sm:w-[42px]"
            height={599}
            src="/images/marketing/brand/mark-colored-trimmed.png"
            width={976}
          />
          <MeracikWordmark className="text-lg sm:text-2xl" size="lg" />
        </MarketingLink>

        <div className="text-ui text-primary hidden items-center gap-8 font-medium md:flex">
          {SECTION_ANCHORS.map(section =>
            renderAnchorLink(
              section.id,
              labels[section.labelKey],
              'hover:text-accent-text focus-visible:outline-focus rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-4',
            ),
          )}
        </div>

        <div className="hidden items-center gap-2 md:flex">
          <LocaleSwitcher currentLocale={locale} mode="marketing" />
          {desktopActionsSlot ?? (
            <>
              <NextLink className={buttonVariants({ size: 'lg', variant: 'ghost' })} href="/login">
                {labels.login}
              </NextLink>
              <NextLink
                className={buttonVariants({ size: 'lg', variant: 'default' })}
                href="/onboarding"
              >
                {labels.register}
              </NextLink>
            </>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2 md:hidden">
          {mobileHeaderActionSlot ?? (
            <NextLink
              href="/onboarding"
              className={buttonVariants({
                className: 'px-2.5 text-xs sm:px-3 sm:text-ui',
                size: 'sm',
                variant: 'default',
              })}
            >
              {labels.register}
            </NextLink>
          )}
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger
              render={
                <Button
                  aria-label={labels.openMenu}
                  className="rounded-full"
                  size="icon-lg"
                  variant="outline"
                />
              }
            >
              <MenuIcon />
            </SheetTrigger>
            <SheetContent closeLabel={labels.closeMenu} side="right">
              <SheetHeader>
                <SheetTitle>{labels.menuTitle}</SheetTitle>
                <SheetDescription>{labels.menuDescription}</SheetDescription>
              </SheetHeader>
              <SheetBody className="flex flex-col gap-6">
                <div className="flex flex-col gap-1">
                  {SECTION_ANCHORS.map(section => (
                    <div key={section.id}>
                      {renderAnchorLink(
                        section.id,
                        labels[section.labelKey],
                        'text-primary hover:bg-sunken focus-visible:outline-focus flex min-h-11 items-center rounded-md px-3 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2',
                        () => setMobileMenuOpen(false),
                      )}
                    </div>
                  ))}
                  <MarketingLink
                    className="text-primary hover:bg-sunken focus-visible:outline-focus flex min-h-11 items-center rounded-md px-3 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    href="/help"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    {labels.help}
                  </MarketingLink>
                </div>

                <div className="border-separator flex items-center justify-between border-t pt-4">
                  <LocaleSwitcher currentLocale={locale} mode="marketing" />
                </div>
              </SheetBody>
              <SheetFooter>
                {mobileDrawerActionsSlot ?? (
                  <>
                    <NextLink
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        buttonVariants({
                          className: 'w-full',
                          size: 'lg',
                          variant: 'outline',
                        }),
                      )}
                    >
                      {labels.login}
                    </NextLink>
                    <NextLink
                      href="/onboarding"
                      onClick={() => setMobileMenuOpen(false)}
                      className={buttonVariants({
                        className: 'w-full',
                        size: 'lg',
                        variant: 'default',
                      })}
                    >
                      {labels.register}
                    </NextLink>
                  </>
                )}
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  )
}
