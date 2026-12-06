import type { GeneratedSeed, StorefrontSeedInput } from './schema'
import type { TransactionIntent } from '@/db/schema/auth'

import { z } from 'zod'

import { env } from '@/lib/env'
import { fetchWithResilience, HttpUpstreamError } from '@/lib/http/client'

import { generatedSeedSchema, validateGeneratedSeedForIntent } from './schema'

import 'server-only'

export const OPENAI_RESPONSES_API_URL = 'https://api.openai.com/v1/responses'

export const STOREFRONT_SEED_JSON_SCHEMA = z.toJSONSchema(generatedSeedSchema, {
  target: 'draft-07',
})

const TRANSACTION_INTENT_GUIDANCE: Record<TransactionIntent, string> = {
  appointment_booking:
    'appointment_booking: Generate bookable service treatments with duration populated as positive integer minutes (for example 30, 45, 60, or 90) and relevant service/duration option groups.',
  direct_order:
    'direct_order: Generate retail or F&B menu items ready for direct ordering with modifier options (such as Size/Ukuran, Sugar Level/Level Gula, or Add-ons) and set duration to null.',
  inquiry_quote:
    'inquiry_quote: Generate service packages or custom project units with starting IDR base prices and scope/package variant options, and set duration to null.',
  reservation:
    'reservation: Generate room, villa, or table/package tiers with capacity or session options, and set duration to null.',
}

export function buildOpenAiSeedPrompt(input: StorefrontSeedInput): string {
  const languageDirective =
    input.contentLanguage === 'en'
      ? 'Write ALL Merchant Content (heroTitle, heroSubtitle, tagline, category names, product names, descriptions, variant names, and option labels) in natural English.'
      : 'Write ALL Merchant Content (heroTitle, heroSubtitle, tagline, category names, product names, descriptions, variant names, and option labels) in natural Bahasa Indonesia.'

  const contextLines = [
    `- Business Name: ${input.businessName}`,
    `- Business Type: ${input.businessType ?? 'other'}`,
    `- Category: ${input.category}`,
    `- Transaction Intent: ${input.transactionIntent}`,
    `- Content Language: ${input.contentLanguage}`,
    input.city ? `- City: ${input.city}` : null,
    input.address ? `- Address: ${input.address}` : null,
    input.primaryType ? `- Google Place Primary Type: ${input.primaryType}` : null,
  ].filter((line): line is string => line !== null)

  return [
    'You are an Indonesian local business storefront copywriter and catalog planner.',
    'Generate realistic starter Merchant Content tailored to the verified merchant context below.',
    '',
    'Merchant Context:',
    ...contextLines,
    '',
    'Language & Localization Rules:',
    `- ${languageDirective}`,
    '- Reference the business name and neighborhood or city naturally in heroTitle, heroSubtitle, or tagline when known.',
    '',
    'Catalog & Pricing Rules:',
    '- categories: Produce 2 to 4 categories ordered by 0-based sortOrder (0, 1, ...).',
    '- products: Produce 4 to 6 products, each using an exact categoryName from categories.',
    '- Pricing is strictly integer IDR (Indonesian Rupiah), for example 25000 (never formatted strings like "Rp 25.000").',
    '- basePrice must be a positive integer (> 0).',
    '- originalPrice must be either null or an integer strictly greater than basePrice.',
    '- variants: Include relevant structured option groups with integer IDR priceModifier values; every variant that has options MUST include at least one base option with priceModifier equal to 0.',
    '',
    'Transaction Intent Rules:',
    `- ${TRANSACTION_INTENT_GUIDANCE[input.transactionIntent]}`,
  ].join('\n')
}

interface OpenAiResponsesApiPayload {
  incomplete_details?: {
    reason?: string
  }
  output?: Array<{
    type?: string
    content?: Array<{
      type?: string
      refusal?: string
      text?: string
    }>
  }>
  output_text?: string
  status?: string
}

function extractResponseText(result: OpenAiResponsesApiPayload): string {
  if (result.status === 'incomplete') {
    const reason = result.incomplete_details?.reason
    throw new Error(
      reason
        ? `OpenAI returned incomplete response (${reason})`
        : 'OpenAI returned incomplete response',
    )
  }

  if (typeof result.output_text === 'string' && result.output_text.trim().length > 0) {
    return result.output_text
  }
  for (const outputItem of result.output ?? []) {
    for (const contentItem of outputItem.content ?? []) {
      if (contentItem.type === 'refusal' || contentItem.refusal) {
        throw new Error(
          `OpenAI refused storefront seed generation: ${contentItem.refusal ?? 'refusal'}`,
        )
      }
      if (typeof contentItem.text === 'string' && contentItem.text.trim().length > 0) {
        return contentItem.text
      }
    }
  }

  throw new Error('OpenAI returned empty response content')
}

export interface GenerateStorefrontSeedOptions {
  fetchFn?: typeof fetch
  timeoutMs?: number
}

export async function generateStorefrontSeed(
  input: StorefrontSeedInput,
  options?: GenerateStorefrontSeedOptions,
): Promise<GeneratedSeed> {
  const apiKey = env.OPENAI_API_KEY
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not configured')
  }

  const model = env.OPENAI_MODEL || 'gpt-6.2-sol'
  const timeoutMs = options?.timeoutMs ?? 12_000
  const prompt = buildOpenAiSeedPrompt(input)

  let response: Response
  try {
    response = await fetchWithResilience(
      OPENAI_RESPONSES_API_URL,
      {
        method: 'POST',
        body: JSON.stringify({
          input: prompt,
          model,
          reasoning: { effort: 'low' },
          text: {
            format: {
              name: 'storefront_seed',
              type: 'json_schema',
              schema: STOREFRONT_SEED_JSON_SCHEMA,
              strict: true,
            },
          },
        }),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
      },
      {
        fetchFn: options?.fetchFn,
        maxRetries: 2,
        perAttemptTimeoutMs: timeoutMs,
        retryMethods: ['POST'],
        totalTimeoutMs: Math.max(timeoutMs * 2 + 1_000, 25_000),
      },
    )
  } catch (error) {
    if (error instanceof HttpUpstreamError) {
      const upstreamError = new Error(`OpenAI API error (${error.status}): ${error.bodyText}`, {
        cause: error,
      })
      throw upstreamError
    }
    throw error
  }
  const result = (await response.json()) as OpenAiResponsesApiPayload
  const rawText = extractResponseText(result)

  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch (error) {
    throw new Error(
      `Failed to parse OpenAI JSON output: ${error instanceof Error ? error.message : String(error)}`,
    )
  }

  const validated = generatedSeedSchema.parse(parsed)
  const intentCheck = validateGeneratedSeedForIntent(validated, input.transactionIntent)
  if (!intentCheck.success) {
    throw intentCheck.error
  }

  return intentCheck.data
}
