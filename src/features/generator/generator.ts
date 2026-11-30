import { resolveBusinessTypeForCategory } from '@/lib/config/business-types'
import { env } from '@/lib/env'

import { generateWithGemini } from './gemini'
import { persistGeneratedWebsite } from './persistence'
import { generateInputSchema } from './schema'

import 'server-only'

export type GenerateWebsiteDraftResult =
  | {
      previewUrl: string
      slug: string
      success: true
      tenant: {
        id: string
        name: string
        category: string | null
        slug: string
        status: string
      }
    }
  | {
      error: string
      fieldErrors?: Record<string, string[] | undefined>
      status: number
      success: false
    }

export async function generateStorefrontDraft(input: unknown): Promise<GenerateWebsiteDraftResult> {
  const validationResult = generateInputSchema.safeParse(input)
  if (!validationResult.success) {
    const firstIssue = validationResult.error.issues[0]
    return {
      error: firstIssue?.message || 'Invalid input parameters',
      fieldErrors: validationResult.error.flatten().fieldErrors,
      status: 400,
      success: false,
    }
  }

  const validatedInput = validationResult.data
  const generatedData = await generateWithGemini(validatedInput)

  const businessType = resolveBusinessTypeForCategory(generatedData.business.category)
  const currentLayout = generatedData.business.themeConfig?.layoutId
  const isLegacyLayout =
    currentLayout?.startsWith('grooming') || currentLayout?.startsWith('service')
  const needsRetailLayout =
    businessType !== null &&
    businessType !== 'fnb' &&
    (!currentLayout || !currentLayout.startsWith('retail'))
  if (isLegacyLayout || needsRetailLayout) {
    generatedData.business.themeConfig = {
      ...generatedData.business.themeConfig,
      layoutId: 'retail-theme-urban',
    }
  }

  const { tenant } = await persistGeneratedWebsite(generatedData)

  const baseDomain = env.NEXT_PUBLIC_BASE_DOMAIN
  const protocol = baseDomain.includes('localhost') ? 'http' : 'https'
  const previewUrl = `${protocol}://${tenant.slug}.${baseDomain}`

  return {
    previewUrl,
    slug: tenant.slug,
    success: true,
    tenant: {
      id: tenant.id,
      name: tenant.name,
      category: tenant.category,
      slug: tenant.slug,
      status: tenant.status,
    },
  }
}
