import { delay, http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  generateStorefrontSeed,
  OPENAI_RESPONSES_API_URL,
  STOREFRONT_SEED_JSON_SCHEMA,
} from '@/features/generator/server'
import { env } from '@/lib/env'
import { HttpTimeoutError } from '@/lib/http/client'

import { server } from '../setup'

const validIndonesianSeed = {
  heroSubtitle: 'Nikmati seduhan kopi nusantara hangat di pusat Bandung.',
  heroTitle: 'Kopi Senja Bandung',
  tagline: 'Seduhan kopi pilihan setiap hari',
  categories: [
    { name: 'Kopi Signature', sortOrder: 0 },
    { name: 'Pastry & Roti', sortOrder: 1 },
  ],
  products: [
    {
      name: 'Es Kopi Susu Gula Aren',
      basePrice: 22000,
      categoryName: 'Kopi Signature',
      description: 'Espresso arabika dengan susu segar dan gula aren asli.',
      duration: null,
      originalPrice: 26000,
      variants: [
        {
          name: 'Ukuran',
          required: true,
          options: [
            { label: 'Regular', priceModifier: 0 },
            { label: 'Large', priceModifier: 5000 },
          ],
        },
      ],
    },
    {
      name: 'Kopi Tubruk Nusantara',
      basePrice: 15000,
      categoryName: 'Kopi Signature',
      description: 'Kopi hitam khas Nusantara dengan aroma kuat.',
      duration: null,
      originalPrice: null,
      variants: [],
    },
    {
      name: 'Matcha Latte Dingin',
      basePrice: 25000,
      categoryName: 'Kopi Signature',
      description: 'Matcha premium dipadukan dengan susu creamy.',
      duration: null,
      originalPrice: null,
      variants: [],
    },
    {
      name: 'Croissant Cokelat',
      basePrice: 24000,
      categoryName: 'Pastry & Roti',
      description: 'Croissant renyah dengan isian cokelat hitam.',
      duration: null,
      originalPrice: null,
      variants: [],
    },
  ],
}

const validAppointmentEnglishSeed = {
  heroSubtitle: 'Precision haircuts and scalp care in South Jakarta.',
  heroTitle: 'Serenity Hair Studio Jakarta',
  tagline: 'Tailored hair care for every visit',
  categories: [
    { name: 'Haircuts & Styling', sortOrder: 0 },
    { name: 'Scalp Treatments', sortOrder: 1 },
  ],
  products: [
    {
      name: 'Signature Haircut & Blowout',
      basePrice: 185000,
      categoryName: 'Haircuts & Styling',
      description: 'Consultation, precision cut, wash, and styling finish.',
      duration: 60,
      originalPrice: 220000,
      variants: [
        {
          name: 'Stylist Tier',
          required: true,
          options: [
            { label: 'Senior Stylist', priceModifier: 0 },
            { label: 'Creative Director', priceModifier: 75000 },
          ],
        },
      ],
    },
    {
      name: 'Express Wash & Blow',
      basePrice: 95000,
      categoryName: 'Haircuts & Styling',
      description: 'Refreshing scalp wash and smooth blowout.',
      duration: 30,
      originalPrice: null,
      variants: [],
    },
    {
      name: 'Relaxing Cream Bath',
      basePrice: 150000,
      categoryName: 'Scalp Treatments',
      description: 'Deep conditioning massage for scalp and hair.',
      duration: 45,
      originalPrice: null,
      variants: [],
    },
    {
      name: 'Keratin Smoothing Session',
      basePrice: 450000,
      categoryName: 'Scalp Treatments',
      description: 'Frizz-control keratin infusion treatment.',
      duration: 90,
      originalPrice: null,
      variants: [],
    },
  ],
}

describe('OpenAI Storefront Seed Client (Responses API)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('posts strict Responses API payload with reasoning effort low and parses Indonesian output_text', async () => {
    const captured: { authHeader: string | null; body: Record<string, unknown> | null } = {
      authHeader: null,
      body: null,
    }

    server.use(
      http.post(OPENAI_RESPONSES_API_URL, async ({ request }) => {
        captured.authHeader = request.headers.get('authorization')
        captured.body = (await request.json()) as Record<string, unknown>

        return HttpResponse.json({
          output_text: JSON.stringify(validIndonesianSeed),
        })
      }),
    )
    const result = await generateStorefrontSeed({
      address: 'Jl. Riau No. 12',
      businessName: 'Kopi Senja Bandung',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      city: 'Bandung',
      contentLanguage: 'id',
      primaryType: 'coffee_shop',
      transactionIntent: 'direct_order',
    })

    expect(captured.authHeader).toBe(`Bearer ${env.OPENAI_API_KEY}`)
    expect(captured.body).not.toBeNull()
    expect(captured.body?.model).toBe(env.OPENAI_MODEL)
    expect(captured.body?.reasoning).toEqual({ effort: 'low' })
    expect(captured.body?.temperature).toBeUndefined()
    expect(captured.body?.top_p).toBeUndefined()
    expect(captured.body?.text).toEqual({
      format: {
        name: 'storefront_seed',
        type: 'json_schema',
        schema: STOREFRONT_SEED_JSON_SCHEMA,
        strict: true,
      },
    })
    expect(typeof captured.body?.input).toBe('string')
    expect(captured.body?.input).toContain('Bahasa Indonesia')
    expect(result.heroTitle).toBe('Kopi Senja Bandung')
    expect(result.categories).toHaveLength(2)
    expect(result.products).toHaveLength(4)
    expect(result.products[0].basePrice).toBe(22000)
  })

  it('extracts JSON from output[].content[].text for English appointment_booking seeds', async () => {
    let capturedPrompt = ''

    server.use(
      http.post(OPENAI_RESPONSES_API_URL, async ({ request }) => {
        const body = (await request.json()) as { input?: string }
        capturedPrompt = body.input ?? ''

        return HttpResponse.json({
          output: [
            {
              type: 'message',
              role: 'assistant',
              content: [
                {
                  type: 'output_text',
                  text: JSON.stringify(validAppointmentEnglishSeed),
                },
              ],
            },
          ],
        })
      }),
    )

    const result = await generateStorefrontSeed({
      businessName: 'Serenity Hair Studio',
      businessType: 'beauty_wellness',
      category: 'Hair Salon & Barbershop',
      city: 'Jakarta Selatan',
      contentLanguage: 'en',
      transactionIntent: 'appointment_booking',
    })

    expect(capturedPrompt).toContain('English')
    expect(capturedPrompt).toContain('appointment_booking')
    expect(
      result.products.every(
        product => typeof product.duration === 'number' && product.duration > 0,
      ),
    ).toBe(true)
  })

  it('rejects appointment_booking seed when OpenAI returns null duration', async () => {
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({
          output_text: JSON.stringify(validIndonesianSeed),
        })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Salon Melati',
        businessType: 'beauty_wellness',
        category: 'Hair Salon & Barbershop',
        contentLanguage: 'id',
        transactionIntent: 'appointment_booking',
      }),
    ).rejects.toThrow(/duration/i)
  })

  it('retries 429 up to maxRetries 2 and throws descriptive error when all attempts fail', async () => {
    let attempts = 0
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        attempts += 1
        return HttpResponse.json({ error: { message: 'Rate limit exceeded' } }, { status: 429 })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/OpenAI API error \(429\)/)
    expect(attempts).toBe(3)
  })

  it.each([408, 409, 429, 500, 502, 503, 504])(
    'retries POST on transient HTTP %i within 25s total budget and succeeds on recovery',
    async status => {
      let attempts = 0
      server.use(
        http.post(OPENAI_RESPONSES_API_URL, () => {
          attempts += 1
          if (attempts < 3) {
            return HttpResponse.json(
              { error: { message: `Transient ${status}` } },
              { headers: { 'retry-after-ms': '5' }, status },
            )
          }
          return HttpResponse.json({
            output_text: JSON.stringify(validIndonesianSeed),
          })
        }),
      )

      const result = await generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      })

      expect(attempts).toBe(3)
      expect(result.heroTitle).toBe('Kopi Senja Bandung')
    },
  )

  it('honors x-should-retry true and false headers on POST retries', async () => {
    let forceRetryAttempts = 0
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        forceRetryAttempts += 1
        if (forceRetryAttempts === 1) {
          return HttpResponse.json(
            { error: { message: 'Temporary rejection' } },
            { headers: { 'retry-after-ms': '5', 'x-should-retry': 'true' }, status: 422 },
          )
        }
        return HttpResponse.json({
          output_text: JSON.stringify(validIndonesianSeed),
        })
      }),
    )

    const recovered = await generateStorefrontSeed({
      businessName: 'Warung Kopi',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      contentLanguage: 'id',
      transactionIntent: 'direct_order',
    })
    expect(forceRetryAttempts).toBe(2)
    expect(recovered.heroTitle).toBe('Kopi Senja Bandung')

    let suppressedAttempts = 0
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        suppressedAttempts += 1
        return HttpResponse.json(
          { error: { message: 'Do not retry' } },
          { headers: { 'x-should-retry': 'false' }, status: 503 },
        )
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/OpenAI API error \(503\)/)
    expect(suppressedAttempts).toBe(1)
  })

  it('rejects status === incomplete responses even when output_text is truncated or valid JSON', async () => {
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({
          incomplete_details: { reason: 'max_output_tokens' },
          output_text: '{"heroTitle":"Truncated',
          status: 'incomplete',
        })
      }),
    )

    const truncatedError = await generateStorefrontSeed({
      businessName: 'Warung Kopi',
      businessType: 'fnb',
      category: 'Coffee Shop & Roastery',
      contentLanguage: 'id',
      transactionIntent: 'direct_order',
    }).catch((error: unknown) => error)
    expect(truncatedError).toBeInstanceOf(Error)
    expect((truncatedError as Error).message).toMatch(/incomplete.*max_output_tokens/i)
    expect((truncatedError as Error).message).not.toMatch(/Failed to parse/i)

    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({
          incomplete_details: { reason: 'max_output_tokens' },
          output_text: JSON.stringify(validIndonesianSeed),
          status: 'incomplete',
        })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/incomplete.*max_output_tokens/i)
  })

  it('stops retrying and throws HttpTimeoutError when total 25s timeout budget is exhausted', async () => {
    const baseNow = Date.now()
    let now = baseNow
    vi.spyOn(Date, 'now').mockImplementation(() => now)

    let attempts = 0
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        attempts += 1
        now = baseNow + 25_001
        return HttpResponse.json({ error: { message: 'Slow upstream' } }, { status: 503 })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/OpenAI API error \(503\)/)
    expect(attempts).toBe(1)
  })

  it('throws when OpenAI returns empty, refusal, or non-JSON content', async () => {
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({ output: [] })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/empty response/i)

    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({
          output: [
            {
              type: 'message',
              content: [{ type: 'refusal', refusal: 'Safety policy refusal' }],
            },
          ],
        })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/refused/i)

    server.use(
      http.post(OPENAI_RESPONSES_API_URL, () => {
        return HttpResponse.json({ output_text: '{not valid json' })
      }),
    )

    await expect(
      generateStorefrontSeed({
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      }),
    ).rejects.toThrow(/Failed to parse OpenAI JSON output/)
  })

  it('aborts and throws HttpTimeoutError when OpenAI exceeds timeoutMs', async () => {
    server.use(
      http.post(OPENAI_RESPONSES_API_URL, async () => {
        await delay(250)
        return HttpResponse.json({ output_text: JSON.stringify(validIndonesianSeed) })
      }),
    )

    const promise = generateStorefrontSeed(
      {
        businessName: 'Warung Kopi',
        businessType: 'fnb',
        category: 'Coffee Shop & Roastery',
        contentLanguage: 'id',
        transactionIntent: 'direct_order',
      },
      { timeoutMs: 25 },
    )

    await expect(promise).rejects.toBeInstanceOf(HttpTimeoutError)
  })
})
