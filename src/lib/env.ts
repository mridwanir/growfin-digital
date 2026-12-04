import { createEnv } from '@t3-oss/env-nextjs'
import { z } from 'zod'

export const env = createEnv({
  emptyStringAsUndefined: true,
  client: {
    NEXT_PUBLIC_BASE_DOMAIN: z.string().min(1),
    NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: z.string().min(1),
  },
  experimental__runtimeEnv: {
    NEXT_PUBLIC_BASE_DOMAIN: process.env.NEXT_PUBLIC_BASE_DOMAIN,
    NEXT_PUBLIC_MIDTRANS_CLIENT_KEY: process.env.NEXT_PUBLIC_MIDTRANS_CLIENT_KEY,
    NODE_ENV: process.env.NODE_ENV,
  },
  server: {
    ANALYTICS_HASH_SECRET: z.string().min(1),
    CRON_SECRET: z.string().min(32, { message: 'CRON_SECRET must be at least 32 characters long' }),
    EMAIL_FROM: z.string().default('MeracikWeb <noreply@meracikweb.id>'),

    GOOGLE_CLIENT_ID: z.string().optional(),
    GOOGLE_CLIENT_SECRET: z.string().optional(),
    GOOGLE_MAPS_API_KEY: z.string().min(1),
    OPENAI_API_KEY: z.string().min(1),
    OPENAI_MODEL: z.string().min(1).default('gpt-6.2-sol'),
    RESEND_API_KEY: z.string().min(1),

    AWS_ACCESS_KEY_ID: z.string().min(1),
    AWS_BUCKET_NAME: z.string().default('growfin-media'),
    AWS_ENDPOINT_URL_S3: z.url(),
    AWS_REGION: z.string().min(1),
    AWS_SECRET_ACCESS_KEY: z.string().min(1),

    BETTER_AUTH_URL: z.string().url().default('http://localhost:3000'),
    DATABASE_URL: z.string().min(1),
    DATABASE_URL_UNPOOLED: z.string().min(1).optional(),
    BETTER_AUTH_SECRET: z
      .string()
      .min(32, { message: 'BETTER_AUTH_SECRET must be at least 32 characters long' }),

    MIDTRANS_CLIENT_KEY: z.string().min(1),
    MIDTRANS_IS_PRODUCTION: z.stringbool().default(false),
    MIDTRANS_SERVER_KEY: z.string().min(1),

    TRUSTED_PROXIES: z.string().optional(),
    TRUSTED_PROXY_HEADER: z.string().optional(),
    UPSTASH_REDIS_REST_TOKEN: z.string().min(1).optional(),
    UPSTASH_REDIS_REST_URL: z.url().optional(),
  },
  shared: {
    NODE_ENV: z.enum(['test', 'development', 'production']).optional(),
  },
  skipValidation:
    Boolean(process.env.SKIP_ENV_VALIDATION) ||
    process.env.NODE_ENV === 'test' ||
    process.env.npm_lifecycle_event === 'lint' ||
    process.env.npm_lifecycle_event === 'knip',
})
