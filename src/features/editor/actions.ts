'use server'

import type { Tenant } from '@/db/schema/auth'
import type { StorefrontBlock, StorefrontConfig } from '@/db/schema/storefront'

import { and, eq } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { db } from '@/db'
import { storefrontConfigs } from '@/db/schema/storefront'
import { resolveActiveTenantContext, tenants } from '@/features/auth/server'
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

import 'server-only'

export type ActionResult<T> =
  | { data: T; success: true }
  | { error: string; fieldErrors?: Record<string, string[]>; success: false }

async function resolveActiveEditorTenant(): Promise<
  { success: true; tenant: Tenant } | { error: string; success: false }
> {
  const tenantContext = await resolveActiveTenantContext()
  if (tenantContext.status === 'unauthenticated') {
    return { error: 'Unauthorized', success: false }
  }
  if (tenantContext.status === 'no_tenant') {
    return { error: 'Tenant not found or forbidden', success: false }
  }

  const requestedOrgId = tenantContext.session.session?.activeOrganizationId
  if (requestedOrgId && tenantContext.currentTenant.id !== requestedOrgId) {
    return { error: 'Tenant not found or forbidden', success: false }
  }

  return {
    success: true,
    tenant: tenantContext.currentTenant,
  }
}

function validateInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
):
  | { data: T; success: true }
  | { error: string; fieldErrors: Record<string, string[]>; success: false } {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? 'Validation failed',
      fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
      success: false,
    }
  }
  return { data: parsed.data, success: true }
}

function handleEditorActionError<T>(
  actionName: string,
  error: unknown,
  fallbackMessage: string,
): ActionResult<T> {
  console.error(`[EditorAction:${actionName}]`, error)
  return { error: fallbackMessage, success: false }
}

const rawSectionInputSchema = z.object({
  id: z.string().min(1),
  type: z.union([StorefrontBlockTypeSchema, LegacySectionTypeSchema]),
  content: z.record(z.string(), z.unknown()).default({}),
  isVisible: z.boolean().default(true),
  region: StorefrontRegionSchema.optional(),
  sortOrder: z.number().int(),
})

const saveDraftSchema = z.object({
  sections: z.array(rawSectionInputSchema).optional(),
  theme: StorefrontThemeSchema.optional(),
})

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

function resolveSanitizedSections(
  rawSections: z.infer<typeof rawSectionInputSchema>[] | undefined,
  theme: z.infer<typeof StorefrontThemeSchema> | undefined,
  customCtaLabels: boolean,
):
  | { data: StorefrontBlock[] | undefined; success: true }
  | { error: string; fieldErrors: Record<string, string[]>; success: false } {
  if (rawSections === undefined) {
    return { data: undefined, success: true }
  }

  const normalizedBlocks = normalizeStorefrontBlocks(rawSections)
  const configValidation = validateInput(StorefrontConfigSchema, {
    sections: normalizedBlocks,
    theme,
  })
  if (!configValidation.success) {
    return configValidation
  }

  const validatedBlocks = configValidation.data.sections as StorefrontBlock[]
  return {
    data: customCtaLabels ? validatedBlocks : stripUnauthorizedCustomCtaOverrides(validatedBlocks),
    success: true,
  }
}

export async function saveStorefrontDraftAction(
  input?: unknown,
): Promise<ActionResult<StorefrontConfig>> {
  try {
    const auth = await resolveActiveEditorTenant()
    if (!auth.success) {
      return auth
    }

    const validation = validateInput(saveDraftSchema, input ?? {})
    if (!validation.success) {
      return validation
    }

    const entitlements = resolveTenantEntitlements(auth.tenant)
    const sectionResolution = resolveSanitizedSections(
      validation.data.sections,
      validation.data.theme,
      entitlements.capabilities.customCtaLabels,
    )
    if (!sectionResolution.success) {
      return sectionResolution
    }
    const sanitizedSections = sectionResolution.data
    const [existingDraft] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, auth.tenant.id),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )
      .limit(1)

    const now = new Date()
    let draftRecord: StorefrontConfig

    if (existingDraft) {
      const updateValues: Partial<typeof storefrontConfigs.$inferInsert> = {
        updatedAt: now,
      }
      if (validation.data.theme !== undefined) {
        updateValues.theme = validation.data.theme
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
            eq(storefrontConfigs.organizationId, auth.tenant.id),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
        .limit(1)

      const initialSections =
        sanitizedSections ??
        (published?.sections
          ? normalizeStorefrontBlocks(published.sections)
          : normalizeStorefrontBlocks(DEFAULT_STOREFRONT_BLOCKS))
      const initialTheme = validation.data.theme ?? published?.theme ?? DEFAULT_STOREFRONT_THEME

      const [inserted] = await db
        .insert(storefrontConfigs)
        .values({
          organizationId: auth.tenant.id,
          sections: initialSections,
          status: 'draft',
          theme: initialTheme,
          updatedAt: now,
        })
        .returning()
      draftRecord = inserted
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/editor')

    return { data: draftRecord, success: true }
  } catch (error) {
    return handleEditorActionError(
      'saveStorefrontDraftAction',
      error,
      'Failed to save storefront draft',
    )
  }
}

export async function publishStorefrontDraftAction(): Promise<ActionResult<StorefrontConfig>> {
  try {
    const auth = await resolveActiveEditorTenant()
    if (!auth.success) {
      return auth
    }

    const publishedRecord = await db.transaction(async tx => {
      const [draft] = await tx
        .select()
        .from(storefrontConfigs)
        .where(
          and(
            eq(storefrontConfigs.organizationId, auth.tenant.id),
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
            eq(storefrontConfigs.organizationId, auth.tenant.id),
            eq(storefrontConfigs.status, 'published'),
          ),
        )
        .limit(1)

      let published: StorefrontConfig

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
            organizationId: auth.tenant.id,
            sections: draft.sections,
            status: 'published',
            theme: draft.theme,
            updatedAt: now,
          })
          .returning()
        published = inserted
      }

      await tx.update(tenants).set({ updatedAt: now }).where(eq(tenants.id, auth.tenant.id))

      return published
    })

    if (!publishedRecord) {
      return { error: 'Draft configuration not found', success: false }
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/editor')
    revalidatePath('/site/[slug]')
    if (auth.tenant.slug) {
      revalidatePath(`/site/${auth.tenant.slug}`)
    }
    return { data: publishedRecord, success: true }
  } catch (error) {
    return handleEditorActionError(
      'publishStorefrontDraftAction',
      error,
      'Failed to publish storefront draft',
    )
  }
}

export async function discardStorefrontDraftAction(): Promise<ActionResult<StorefrontConfig>> {
  try {
    const auth = await resolveActiveEditorTenant()
    if (!auth.success) {
      return auth
    }

    const [published] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, auth.tenant.id),
          eq(storefrontConfigs.status, 'published'),
        ),
      )
      .limit(1)

    if (!published) {
      return { error: 'No published configuration found to discard to', success: false }
    }

    const [existingDraft] = await db
      .select()
      .from(storefrontConfigs)
      .where(
        and(
          eq(storefrontConfigs.organizationId, auth.tenant.id),
          eq(storefrontConfigs.status, 'draft'),
        ),
      )
      .limit(1)

    const now = new Date()
    let draftRecord: StorefrontConfig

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
          organizationId: auth.tenant.id,
          sections: published.sections,
          status: 'draft',
          theme: published.theme,
          updatedAt: now,
        })
        .returning()
      draftRecord = inserted
    }

    revalidatePath('/dashboard')
    revalidatePath('/dashboard/editor')
    return {
      success: true,
      data: {
        ...draftRecord,
        sections: normalizeStorefrontBlocks(draftRecord.sections),
      },
    }
  } catch (error) {
    return handleEditorActionError(
      'discardStorefrontDraftAction',
      error,
      'Failed to discard storefront draft',
    )
  }
}
