'use client'

import type { AppLocale } from '@/lib/i18n/locales'

import { ChevronsUpDown, LogOut } from 'lucide-react'
import * as React from 'react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { authClient } from '@/lib/auth/client'
import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

export interface SidebarUser {
  name?: string | null
  email?: string | null
  avatar?: string | null
  role?: string | null
  [key: string]: unknown
}

export interface NavUserProps {
  currentLocale?: AppLocale
  user: SidebarUser
}

export function NavUser({ currentLocale = 'id', user }: NavUserProps) {
  const { isMobile } = useSidebar()
  const resolvedLocale = resolveSupportedLocale(currentLocale)
  const t = createLocaleTranslator(resolvedLocale, 'dashboard')

  const displayName = user.name || t('sidebar.merchantFallback')
  const displayEmail = user.email || ''
  const initials = user.name
    ? user.name
        .split(' ')
        .map(segment => segment[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : displayEmail
      ? displayEmail.charAt(0).toUpperCase()
      : 'M'

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                className="data-popup-open:bg-sunken data-popup-open:text-primary"
                size="lg"
              />
            }
          >
            <div className="bg-sunken text-primary flex aspect-square size-8 items-center justify-center rounded-lg text-xs font-medium">
              {initials}
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate font-semibold">{displayName}</span>
              <span className="text-secondary truncate text-xs">{displayEmail}</span>
            </div>
            <ChevronsUpDown className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-(--radix-dropdown-menu-trigger-width) min-w-56 rounded-lg"
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={4}
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="p-0 font-normal">
                <div className="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
                  <div className="bg-sunken text-secondary flex aspect-square size-8 items-center justify-center rounded-lg text-xs font-medium">
                    {initials}
                  </div>
                  <div className="grid flex-1 text-left text-sm leading-tight">
                    <span className="truncate font-semibold">{displayName}</span>
                    <span className="text-secondary truncate text-xs">{displayEmail}</span>
                  </div>
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              aria-label={t('sidebar.signOut')}
              className="cursor-pointer"
              variant="destructive"
              onClick={async () => {
                await authClient.signOut({
                  fetchOptions: {
                    onSuccess: () => {
                      window.location.href = '/login'
                    },
                  },
                })
              }}
            >
              <LogOut className="mr-2 size-4" />
              <span>{t('sidebar.signOut')}</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
