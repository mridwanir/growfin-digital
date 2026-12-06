'use server'

import type { StorefrontBlock, StorefrontConfig, StorefrontTheme } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator } from '@/lib/i18n/messages'

import { and, eq } from 'drizzle-orm'
import { revalidatePath, updateTag } from 'next/cache'
import { z } from 'zod'

import { db } from '@/db'
import { storefrontConfigs } from '@/db/schema/storefront'
import { tenants } from '@/features/auth/server'
import { resolveTenantEntitlements, toTenantEntitlementInput } from '@/features/billing'
import {
  buildStorefrontConfigSchema,
  DEFAULT_STOREFRONT_BLOCKS,
  DEFAULT_STOREFRONT_THEME,
  normalizeStorefrontBlocks,
} from '@/features/storefront'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import {
  resolveActionLocale,
  returnServerError,
  returnValidationErrors,
  tenantActionClient,
} from '@/lib/safe-action'

import { buildSaveDraftSchema } from './schemas'

import 'server-only'

function stripUnauthorizedCustomCtaOverrides(blocks: StorefrontBlock[]): StorefrontBlock[] {
  return blocks.map(block => {
    if (block.type === 'hero') {
      const nextContent = { ...block.content }
      delete nextContent.primaryButtonText
      delete nextContent.secondaryButtonText
      delete nextContent.whatsappButtonText
      return { ...block, content: nextContent }
    }
    if (block.type === 'announcement_bar') {
      const nextContent = { ...block.content }
      delete nextContent.linkLabel
      return { ...block, content: nextContent }
    }
    if (block.type === 'whatsapp_button') {
      const nextContent = { ...block.content }
      delete nextContent.label
      return { ...block, content: nextContent }
    }
    return block
  })
}

function pushUniqueError(target: string[], message: unknown) {
  if (typeof message === 'string' && message.length > 0 && !target.includes(message)) {
    target.push(message)
  }
}

function collectNestedErrors(node: unknown, target: string[]) {
  if (!node || typeof node !== 'object') {
    return
  }
  if (Array.isArray(node)) {
    for (const item of node) {
      collectNestedErrors(item, target)
    }
    return
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === '_errors' && Array.isArray(value)) {
      for (const message of value) {
        pushUniqueError(target, message)
      }
    } else {
      collectNestedErrors(value, target)
    }
  }
}

function flattenDraftValidationErrors(validationErrors: {
  _errors?: string[]
  blocks?: unknown
  theme?: unknown
}) {
  const formErrors: string[] = []
  const fieldErrors: { blocks?: string[]; theme?: string[] } = {}

  if (Array.isArray(validationErrors._errors)) {
    for (const message of validationErrors._errors) {
      pushUniqueError(formErrors, message)
    }
  }

  if (validationErrors.blocks !== undefined) {
    const blocks: string[] = []
    collectNestedErrors(validationErrors.blocks, blocks)
    if (blocks.length > 0) {
      fieldErrors.blocks = blocks
    }
  }

  if (validationErrors.theme !== undefined) {
    const theme: string[] = []
    collectNestedErrors(validationErrors.theme, theme)
    if (theme.length > 0) {
      fieldErrors.theme = theme
    }
  }

  return { fieldErrors, formErrors }
}

function throwConfigValidationErrors(
  commonT: LocaleTranslator<'common'>,
  issues: ReadonlyArray<{ message: string; path: PropertyKey[] }>,
): never {
  const formErrors: string[] = []
  const blockErrors: string[] = []
  const themeErrors: string[] = []
  for (const issue of issues) {
    const rootKey = issue.path[0]
    if (rootKey === 'blocks') {
      pushUniqueError(blockErrors, issue.message)
    } else if (rootKey === 'theme') {
      pushUniqueError(themeErrors, issue.message)
    } else {
      pushUniqueError(formErrors, issue.message)
    }
  }
  returnValidationErrors(buildSaveDraftSchema(commonT), {
    ...(formErrors.length > 0 ? { _errors: formErrors } : {}),
    ...(blockErrors.length > 0 ? { blocks: { _errors: blockErrors } } : {}),
    ...(themeErrors.length > 0 ? { theme: { _errors: themeErrors } } : {}),
  })
}

function resolveSanitizedBlocks(
  rawBlocks: ReadonlyArray<StorefrontBlock> | undefined,
  theme: StorefrontTheme | undefined,
  customCtaLabels: boolean,
  locale: AppLocale,
): StorefrontBlock[] | undefined {
  if (rawBlocks === undefined) {
    return undefined
  }

  const commonT = createLocaleTranslator(locale, 'common')
  let normalizedBlocks: StorefrontBlock[]
  try {
    normalizedBlocks = normalizeStorefrontBlocks(rawBlocks, commonT)
  } catch (error) {
    if (error instanceof z.ZodError) {
      throwConfigValidationErrors(commonT, error.issues)
    }
    throw error
  }

  const configValidation = buildStorefrontConfigSchema(commonT).safeParse({
    blocks: normalizedBlocks,
    theme,
  })
  if (!configValidation.success) {
    throwConfigValidationErrors(commonT, configValidation.error.issues)
  }

  const validatedBlocks = configValidation.data.blocks
  return customCtaLabels ? validatedBlocks : stripUnauthorizedCustomCtaOverrides(validatedBlocks)
}

export const saveStorefrontDraftAction = tenantActionClient
  .inputSchema(
    async () => buildSaveDraftSchema(createLocaleTranslator(await resolveActionLocale(), 'common')),
    {
      handleValidationErrorsShape: async validationErrors =>
        flattenDraftValidationErrors(validationErrors),
    },
  )
  .action(async ({ ctx, parsedInput }): Promise<StorefrontConfig> => {
    const entitlements = resolveTenantEntitlements(ctx.tenant)
    const sanitizedBlocks = resolveSanitizedBlocks(
      parsedInput.blocks,
      parsedInput.theme,
      entitlements.capabilities.customCtaLabels,
      ctx.locale,
    )

    const [existingDraft] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, ctx.tenant.id),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )
      .limit(1)

    const now = new Date()
    let draftRecord: StorefrontConfig | undefined

    if (existingDraft) {
      const updateValues: Partial<typeof storefrontConfigs.$inferInsert> = {
        updatedAt: now,
      }
      if (parsedInput.theme !== undefined) {
        updateValues.theme = parsedInput.theme
      }
      if (sanitizedBlocks !== undefined) {
        updateValues.blocks = sanitizedBlocks
      }

      const [updated] = await db
        .update(storefrontConfigs)
        .set(updateValues)
        .where(eq(storefrontConfigs.id, existingDraft.id))
        .returning()
      draftRecord = updated
    } else {
      const [published] = await db
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, ctx.tenant.id),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
        .limit(1)

      const initialBlocks =
        sanitizedBlocks ??
        (published?.blocks
          ? normalizeStorefrontBlocks(published.blocks)
          : normalizeStorefrontBlocks(DEFAULT_STOREFRONT_BLOCKS))
      const initialTheme = parsedInput.theme ?? published?.theme ?? DEFAULT_STOREFRONT_THEME

      const [inserted] = await db
        .insert(storefrontConfigs)
        .values({
          blocks: initialBlocks,
          organizationId: ctx.tenant.id,
          status: 'draft',
          theme: initialTheme,
          updatedAt: now,
        })
        .returning()
      draftRecord = inserted
    }

    if (!draftRecord) {
      const editorT = createLocaleTranslator(ctx.locale, 'editor')
      returnServerError(editorT('errors.saveDraftFailed'))
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/editor')

    return draftRecord
  })

export const publishStorefrontDraftAction = tenantActionClient.action(
  async ({ ctx }): Promise<StorefrontConfig> => {
    const entitlements = resolveTenantEntitlements(toTenantEntitlementInput(ctx.tenant))
    if (entitlements.isDraftPreview) {
      const editorT = createLocaleTranslator(ctx.locale, 'editor')
      returnServerError(editorT('errors.publishRequiresSubscription'))
    }

    const publishedRecord = await db.transaction(async tx => {
      const [draft] = await tx
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, ctx.tenant.id),
            eq(storefrontConfigs.status, 'draft'),
          ),
        )
        .limit(1)

      if (!draft) {
        return null
      }

      const now = new Date()

      const [existingPublished] = await tx
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, ctx.tenant.id),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
        .limit(1)

      let published: StorefrontConfig | undefined

      if (existingPublished) {
        const [updated] = await tx
          .update(storefrontConfigs)
          .set({
            blocks: draft.blocks,
            theme: draft.theme,
            updatedAt: now,
          })
          .where(eq(storefrontConfigs.id, existingPublished.id))
          .returning()
        published = updated
      } else {
        const [inserted] = await tx
          .insert(storefrontConfigs)
          .values({
            blocks: draft.blocks,
            organizationId: ctx.tenant.id,
            status: 'published',
            theme: draft.theme,
            updatedAt: now,
          })
          .returning()
        published = inserted
      }

      await tx.update(tenants).set({ updatedAt: now }).where(eq(tenants.id, ctx.tenant.id))

      return published ?? null
    })

    if (!publishedRecord) {
      const editorT = createLocaleTranslator(ctx.locale, 'editor')
      returnServerError(editorT('errors.draftNotFound'))
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/editor')
    revalidatePath('/site/[slug]')
    if (ctx.tenant.slug) {
      revalidatePath(`/site/${ctx.tenant.slug}`)
      revalidatePath(`/preview/${ctx.tenant.slug}`)
      updateTag(`storefront-${ctx.tenant.slug}`)
    }
    if (ctx.tenant.customDomain) {
      revalidatePath(`/site/${ctx.tenant.customDomain}`)
      updateTag(`storefront-${ctx.tenant.customDomain}`)
    }
    return publishedRecord
  },
)

export const discardStorefrontDraftAction = tenantActionClient.action(
  async ({ ctx }): Promise<StorefrontConfig> => {
    const [published] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, ctx.tenant.id),
          eq(storefrontConfigs.status, 'published'),
        ),
      )
      .limit(1)

    if (!published) {
      const editorT = createLocaleTranslator(ctx.locale, 'editor')
      returnServerError(editorT('errors.publishedConfigNotFound'))
    }

    const [existingDraft] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, ctx.tenant.id),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )
      .limit(1)

    const now = new Date()
    let draftRecord: StorefrontConfig | undefined

    if (existingDraft) {
      const [updated] = await db
        .update(storefrontConfigs)
        .set({
          blocks: published.blocks,
          theme: published.theme,
          updatedAt: now,
        })
        .where(eq(storefrontConfigs.id, existingDraft.id))
        .returning()
      draftRecord = updated
    } else {
      const [inserted] = await db
        .insert(storefrontConfigs)
        .values({
          blocks: published.blocks,
          organizationId: ctx.tenant.id,
          status: 'draft',
          theme: published.theme,
          updatedAt: now,
        })
        .returning()
      draftRecord = inserted
    }

    if (!draftRecord) {
      const editorT = createLocaleTranslator(ctx.locale, 'editor')
      returnServerError(editorT('errors.discardDraftFailed'))
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/editor')
    return {
      ...draftRecord,
      blocks: normalizeStorefrontBlocks(draftRecord.blocks),
    }
  },
)
