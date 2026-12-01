import { http, HttpResponse } from 'msw'

export const OPENAI_RESPONSES_API_URL = 'https://api.openai.com/v1/responses'

const MIDTRANS_SNAP_URL_PATTERN =
  /^https:\/\/app\.(?:sandbox\.)?midtrans\.com\/snap\/v1\/transactions$/

const MIDTRANS_STATUS_URL_PATTERN =
  /^https:\/\/api\.(?:sandbox\.)?midtrans\.com\/v2\/([^/]+)\/status$/

const NEON_AUTH_JWKS_URL =
  'https://test.neonauth.us-east-1.aws.neon.tech/neondb/auth/.well-known/jwks.json'

export const handlers = [
  // 1. OpenAI Responses API
  http.post(OPENAI_RESPONSES_API_URL, async () => {
    const seedPayload = JSON.stringify({
      heroSubtitle: 'Biji kopi pilihan nusantara yang diseduh segar setiap hari.',
      heroTitle: 'Nikmati Kopi Terbaik Bandung',
      tagline: 'Kopi nikmat harga bersahabat',
      categories: [
        { name: 'Minuman Kopi', sortOrder: 0 },
        { name: 'Camilan', sortOrder: 1 },
      ],
      products: [
        {
          name: 'Es Kopi Susu Gula Aren',
          basePrice: 18000,
          categoryName: 'Minuman Kopi',
          description: 'Espresso arabika dengan susu segar dan gula aren asli.',
          duration: null,
          originalPrice: 22000,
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
          name: 'Americano Dingin',
          basePrice: 16000,
          categoryName: 'Minuman Kopi',
          description: 'Double shot espresso murni disajikan dingin.',
          duration: null,
          originalPrice: null,
          variants: [],
        },
        {
          name: 'Matcha Latte',
          basePrice: 24000,
          categoryName: 'Minuman Kopi',
          description: 'Bubuk matcha premium dipadukan dengan susu segar.',
          duration: null,
          originalPrice: null,
          variants: [],
        },
        {
          name: 'Croissant Mentega',
          basePrice: 22000,
          categoryName: 'Camilan',
          description: 'Pastry berlapis renyah dipanggang setiap pagi.',
          duration: null,
          originalPrice: null,
          variants: [],
        },
      ],
    })

    return HttpResponse.json({
      output_text: seedPayload,
      output: [
        {
          type: 'message',
          role: 'assistant',
          content: [
            {
              type: 'output_text',
              text: seedPayload,
            },
          ],
        },
      ],
    })
  }),

  // 2. Midtrans Snap Transaction (consolidated sandbox and production)
  http.post(MIDTRANS_SNAP_URL_PATTERN, () => {
    return HttpResponse.json({
      redirect_url: 'https://app.sandbox.midtrans.com/snap/v2/vtweb/snap-token-mock-12345',
      token: 'snap-token-mock-12345',
    })
  }),

  // 3. Midtrans Status Check (consolidated sandbox and production)
  http.get(MIDTRANS_STATUS_URL_PATTERN, ({ params }) => {
    const orderId = (params.orderId ?? params[0]) as string
    return HttpResponse.json({
      fraud_status: 'accept',
      gross_amount: '299000.00',
      order_id: orderId,
      payment_type: 'gopay',
      signature_key: 'mock-signature-key',
      status_code: '200',
      status_message: 'Success, transaction found',
      transaction_id: 'midtrans-post-verify-123',
      transaction_status: 'settlement',
      transaction_time: '2026-11-23 10:00:00',
    })
  }),

  // 4. Neon Auth JWKS Endpoint
  http.get(NEON_AUTH_JWKS_URL, () => {
    return HttpResponse.json({
      keys: [
        {
          alg: 'RS256',
          e: 'AQAB',
          kid: 'mock-neon-key-id',
          kty: 'RSA',
          n: 'mock-n-value',
          use: 'sig',
        },
      ],
    })
  }),
]

type HttpMethod = 'all' | 'delete' | 'get' | 'head' | 'options' | 'patch' | 'post' | 'put'

/**
 * Creates an MSW handler simulating a network failure (e.g. connection refused, network drop).
 */
export function mockNetworkError(url: string | RegExp, method: HttpMethod = 'all') {
  return http[method](url, () => {
    return HttpResponse.error()
  })
}

/**
 * Creates an MSW handler returning an HTTP error response.
 */
export function mockHttpError(
  url: string | RegExp,
  status: number,
  body?: unknown,
  method: HttpMethod = 'all',
) {
  return http[method](url, () => {
    if (typeof body === 'string') {
      return new HttpResponse(body, { status })
    }
    if (body !== undefined) {
      return HttpResponse.json(body, { status })
    }
    return new HttpResponse(null, { status })
  })
}

/**
 * Dedicated error simulation handlers satisfying spec requirement 16.
 */
export const mockOpenAiError = (
  status = 500,
  body: unknown = { error: { message: `OpenAI API error (${status})` } },
) => mockHttpError(OPENAI_RESPONSES_API_URL, status, body, 'post')

export const mockMidtransSnapError = (
  status = 500,
  body: unknown = { error_messages: [`Midtrans Snap error (${status})`] },
) => mockHttpError(MIDTRANS_SNAP_URL_PATTERN, status, body, 'post')

export const mockMidtransStatusError = (
  status = 500,
  body: unknown = { status_code: String(status), status_message: `Midtrans error (${status})` },
) => mockHttpError(MIDTRANS_STATUS_URL_PATTERN, status, body, 'get')
