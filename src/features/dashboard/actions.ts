'use server'

import type { TenantSettings } from './types'

import { revalidatePath, updateTag } from 'next/cache'

import { createLocaleTranslator } from '@/lib/i18n/messages'
import { ActionTenantError, resolveActionLocale, tenantActionClient } from '@/lib/safe-action'

import { updateTenantSettings } from './mutations'
import { buildUpdateSettingsSchema } from './schemas'

import 'server-only'

export type { TenantSettings }

export const updateTenantSettingsAction = tenantActionClient
  .inputSchema(async () => {
    const locale = await resolveActionLocale()
    return buildUpdateSettingsSchema(
      createLocaleTranslator(locale, 'dashboard'),
      createLocaleTranslator(locale, 'common'),
    )
  })
  .action(async ({ ctx, parsedInput }): Promise<TenantSettings> => {
    const updated = await updateTenantSettings(ctx.tenant.id, ctx.user.id, parsedInput)
    if (!updated) {
      throw new ActionTenantError()
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/settings')
    revalidatePath(`/site/${updated.slug}`)
    revalidatePath(`/preview/${updated.slug}`)
    updateTag(`storefront-${updated.slug}`)
    if (updated.customDomain) {
      revalidatePath(`/site/${updated.customDomain}`)
      updateTag(`storefront-${updated.customDomain}`)
    }
    return updated
  })
