'use server'

import type { StorefrontBlock, StorefrontConfig } from '@/db/schema/storefront'
import type { AppLocale } from '@/lib/i18n/locales'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { db } from '@/db'
import { storefrontConfigs } from '@/db/schema/storefront'
import { tenants } from '@/features/auth/server'
import { resolveTenantEntitlements } from '@/features/billing'
import {
  DEFAULT_STOREFRONT_BLOCKS,
  DEFAULT_STOREFRONT_THEME,
  LegacySectionTypeSchema,
  normalizeStorefrontBlocks,
  StorefrontBlockTypeSchema,
  StorefrontConfigSchema,
  StorefrontRegionSchema,
  StorefrontThemeSchema,
} from '@/features/storefront'
import { createLocaleTranslator } from '@/lib/i18n/messages'
import { createZodErrorMap } from '@/lib/i18n/zod-error-map'
import {
  localizeSchema,
  resolveActionLocale,
  returnServerError,
  returnValidationErrors,
  tenantActionClient,
} from '@/lib/safe-action'

import 'server-only'

const rawSectionInputSchema = z.object({
  id: z.string().min(1),
  type: z.union([StorefrontBlockTypeSchema, LegacySectionTypeSchema]),
  content: z.record(z.string(), z.unknown()).default({}),
  isVisible: z.boolean().default(true),
  region: StorefrontRegionSchema.optional(),
  sortOrder: z.number().int(),
})

const saveDraftSchema = z
  .object({
    sections: z.array(rawSectionInputSchema).optional(),
    theme: StorefrontThemeSchema.optional(),
  })
  .default({})

function createLocalizedSaveDraftSchema(locale: AppLocale) {
  const localized = localizeSchema(saveDraftSchema, createLocaleTranslator(locale))
  return {
    '~standard': {
      ...localized['~standard'],
      validate: async (value: unknown) => {
        const result = await localized['~standard'].validate(value)
        if (!result.issues) {
          return result
        }
        return {
          issues: result.issues.map(issue => ({
            message: issue.message,
            path: issue.path && issue.path.length > 1 ? [issue.path[0]] : issue.path,
          })),
        }
      },
    },
  } satisfies typeof localized
}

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

function throwConfigValidationErrors(
  issues: ReadonlyArray<{ message: string; path: PropertyKey[] }>,
): never {
  const formErrors: string[] = []
  const sectionErrors: string[] = []
  const themeErrors: string[] = []
  for (const issue of issues) {
    const rootKey = issue.path[0]
    if (rootKey === 'sections') {
      sectionErrors.push(issue.message)
    } else if (rootKey === 'theme') {
      themeErrors.push(issue.message)
    } else {
      formErrors.push(issue.message)
    }
  }
  returnValidationErrors(saveDraftSchema, {
    ...(formErrors.length > 0 ? { _errors: formErrors } : {}),
    ...(sectionErrors.length > 0 ? { sections: { _errors: sectionErrors } } : {}),
    ...(themeErrors.length > 0 ? { theme: { _errors: themeErrors } } : {}),
  })
}

function localizeZodIssues(
  issues: readonly z.core.$ZodIssue[],
  errorMap: z.core.$ZodErrorMap,
): Array<{ message: string; path: PropertyKey[] }> {
  return issues.map(issue => {
    const rawIssue = { ...issue, input: issue.input } as z.core.$ZodRawIssue
    const mapped = errorMap(rawIssue)
    const message =
      typeof mapped === 'string'
        ? mapped
        : mapped && typeof mapped === 'object' && 'message' in mapped && mapped.message
          ? mapped.message
          : issue.message
    return { message, path: issue.path }
  })
}

function resolveSanitizedSections(
  rawSections: z.infer<typeof rawSectionInputSchema>[] | undefined,
  theme: z.infer<typeof StorefrontThemeSchema> | undefined,
  customCtaLabels: boolean,
  locale: AppLocale,
): StorefrontBlock[] | undefined {
  if (rawSections === undefined) {
    return undefined
  }

  const errorMap = createZodErrorMap(createLocaleTranslator(locale))
  let normalizedBlocks: StorefrontBlock[]
  try {
    normalizedBlocks = normalizeStorefrontBlocks(rawSections)
  } catch (error) {
    if (error instanceof z.ZodError) {
      throwConfigValidationErrors(localizeZodIssues(error.issues, errorMap))
    }
    throw error
  }

  const configValidation = StorefrontConfigSchema.safeParse(
    { sections: normalizedBlocks, theme },
    { error: errorMap },
  )
  if (!configValidation.success) {
    throwConfigValidationErrors(configValidation.error.issues)
  }

  const validatedBlocks = configValidation.data.sections as StorefrontBlock[]
  return customCtaLabels ? validatedBlocks : stripUnauthorizedCustomCtaOverrides(validatedBlocks)
}

export const saveStorefrontDraftAction = tenantActionClient
  .inputSchema(async () => createLocalizedSaveDraftSchema(await resolveActionLocale()))
  .action(async ({ ctx, parsedInput }): Promise<StorefrontConfig> => {
    const entitlements = resolveTenantEntitlements(ctx.tenant)
    const sanitizedSections = resolveSanitizedSections(
      parsedInput.sections,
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
      if (sanitizedSections !== undefined) {
        updateValues.sections = sanitizedSections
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

      const initialSections =
        sanitizedSections ??
        (published?.sections
          ? normalizeStorefrontBlocks(published.sections)
          : normalizeStorefrontBlocks(DEFAULT_STOREFRONT_BLOCKS))
      const initialTheme = parsedInput.theme ?? published?.theme ?? DEFAULT_STOREFRONT_THEME

      const [inserted] = await db
        .insert(storefrontConfigs)
        .values({
          organizationId: ctx.tenant.id,
          sections: initialSections,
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
            sections: draft.sections,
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
            organizationId: ctx.tenant.id,
            sections: draft.sections,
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
          sections: published.sections,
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
          organizationId: ctx.tenant.id,
          sections: published.sections,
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
      sections: normalizeStorefrontBlocks(draftRecord.sections),
    }
  },
)
