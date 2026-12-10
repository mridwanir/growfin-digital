import { afterEach, describe, expect, it, vi } from 'vitest'

describe('Environment validation (env.ts)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('uses MeracikWeb <noreply@meracikweb.id> as the default EMAIL_FROM', async () => {
    vi.resetModules()
    vi.stubEnv('EMAIL_FROM', '')
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SKIP_ENV_VALIDATION', '')
    vi.stubEnv('BETTER_AUTH_SECRET', 'production_secret_at_least_32_characters_long')

    // Dynamic import required to re-evaluate createEnv after stubbing process.env.
    const { env } = await import('./env')
    expect(env.EMAIL_FROM).toBe('MeracikWeb <noreply@meracikweb.id>')
  })

  it('rejects missing BETTER_AUTH_SECRET in non-test environments', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SKIP_ENV_VALIDATION', '')
    vi.stubEnv('BETTER_AUTH_SECRET', '')

    // Dynamic import required to re-evaluate createEnv after stubbing process.env.
    await expect(import('./env')).rejects.toThrow()
  })

  it('rejects short BETTER_AUTH_SECRET (< 32 chars) in non-test environments', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SKIP_ENV_VALIDATION', '')
    vi.stubEnv('BETTER_AUTH_SECRET', 'too-short')

    // Dynamic import required to re-evaluate createEnv after stubbing process.env.
    await expect(import('./env')).rejects.toThrow()
  })

  it('treats Upstash Redis and trusted proxy settings as optional in production', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SKIP_ENV_VALIDATION', '')
    vi.stubEnv('BETTER_AUTH_SECRET', 'production_secret_at_least_32_characters_long')
    vi.stubEnv('UPSTASH_REDIS_REST_URL', '')
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '')
    vi.stubEnv('TRUSTED_PROXIES', '')
    vi.stubEnv('TRUSTED_PROXY_HEADER', '')
    // Dynamic import required to re-evaluate createEnv after stubbing process.env.
    const { env } = await import('./env')
    expect(env.UPSTASH_REDIS_REST_URL).toBeUndefined()
    expect(env.UPSTASH_REDIS_REST_TOKEN).toBeUndefined()
    expect(env.TRUSTED_PROXIES).toBeUndefined()
    expect(env.TRUSTED_PROXY_HEADER).toBeUndefined()
  })

  it('rejects malformed UPSTASH_REDIS_REST_URL in non-test environments', async () => {
    vi.resetModules()
    vi.stubEnv('NODE_ENV', 'production')
    vi.stubEnv('SKIP_ENV_VALIDATION', '')
    vi.stubEnv('BETTER_AUTH_SECRET', 'production_secret_at_least_32_characters_long')
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'not-a-valid-url')
    // Dynamic import required to re-evaluate createEnv after stubbing process.env.
    await expect(import('./env')).rejects.toThrow()
  })

  describe('cloudinary credentials', () => {
    function stubProductionBuild(vercelEnv: string, credential: string) {
      vi.resetModules()
      vi.stubEnv('NODE_ENV', 'production')
      vi.stubEnv('SKIP_ENV_VALIDATION', '')
      vi.stubEnv('BETTER_AUTH_SECRET', 'production_secret_at_least_32_characters_long')
      vi.stubEnv('VERCEL_ENV', vercelEnv)
      vi.stubEnv('CLOUDINARY_CLOUD_NAME', credential)
      vi.stubEnv('CLOUDINARY_API_KEY', credential)
      vi.stubEnv('CLOUDINARY_API_SECRET', credential)
    }

    it('are optional outside a production deployment, even when NODE_ENV is production (CI build, preview, local)', async () => {
      for (const vercelEnv of ['', 'preview', 'development']) {
        stubProductionBuild(vercelEnv, '')
        // Dynamic import required to re-evaluate createEnv after stubbing process.env.
        const { env } = await import('./env')
        expect(env.CLOUDINARY_CLOUD_NAME).toBeUndefined()
        expect(env.CLOUDINARY_API_KEY).toBeUndefined()
        expect(env.CLOUDINARY_API_SECRET).toBeUndefined()
        vi.resetModules()
      }
    })

    it('are required when VERCEL_ENV is production', async () => {
      stubProductionBuild('production', '')
      await expect(import('./env')).rejects.toThrow()
    })

    it('rejects a production deployment that is missing only one credential', async () => {
      stubProductionBuild('production', 'value')
      vi.stubEnv('CLOUDINARY_API_SECRET', '')
      await expect(import('./env')).rejects.toThrow()
    })

    it('are accepted on a production deployment when all three are set', async () => {
      stubProductionBuild('production', 'value')
      const { env } = await import('./env')
      expect(env.CLOUDINARY_CLOUD_NAME).toBe('value')
    })

    it('rejects an upload prefix with unsafe characters', async () => {
      stubProductionBuild('', '')
      vi.stubEnv('CLOUDINARY_UPLOAD_PREFIX', 'bad/prefix')
      await expect(import('./env')).rejects.toThrow()
    })
  })
})
