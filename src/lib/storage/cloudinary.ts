import type { AllowedUploadMimeType } from './constants'

import crypto from 'node:crypto'
import { z } from 'zod'

import { fetchWithResilience } from '@/lib/http/client'
import { getServerEnvString } from '@/lib/server-env'

import { extensionForMimeType } from './image-signature'

import 'server-only'

const CLOUDINARY_API_BASE = 'https://api.cloudinary.com/v1_1'
const CLOUDINARY_DELIVERY_BASE = 'https://res.cloudinary.com'
const DEFAULT_UPLOAD_PREFIX = 'meracikweb'
const DELIVERY_TRANSFORMATION = 'f_auto/q_auto'
const ALLOWED_FORMATS = 'jpg,png,webp'

const UPLOAD_ATTEMPT_TIMEOUT_MS = 20_000
const DESTROY_ATTEMPT_TIMEOUT_MS = 8_000
const DESTROY_TOTAL_TIMEOUT_MS = 20_000

/**
 * Thrown when the Cloudinary credentials are missing (local development without keys).
 */
export class MediaNotConfiguredError extends Error {
  constructor() {
    super('Cloudinary credentials are not configured')
    this.name = 'MediaNotConfiguredError'
  }
}

/**
 * Thrown when Cloudinary rejects or fails an upload or delete. No upstream detail is exposed.
 */
export class MediaUploadError extends Error {
  constructor(message = 'Media provider request failed', options?: ErrorOptions) {
    super(message, options)
    this.name = 'MediaUploadError'
  }
}

interface CloudinaryConfig {
  apiKey: string
  apiSecret: string
  cloudName: string
  prefix: string
}

function sanitizeSegment(value: string): string {
  return value.replace(/[^\w-]/g, '')
}

/**
 * The namespace prefix does not depend on credentials, so ownership checks work without them.
 */
function resolvePrefix(): string {
  return (
    sanitizeSegment(getServerEnvString('CLOUDINARY_UPLOAD_PREFIX') ?? '') || DEFAULT_UPLOAD_PREFIX
  )
}

function readConfig(): CloudinaryConfig | null {
  const cloudName = getServerEnvString('CLOUDINARY_CLOUD_NAME')
  const apiKey = getServerEnvString('CLOUDINARY_API_KEY')
  const apiSecret = getServerEnvString('CLOUDINARY_API_SECRET')
  if (!cloudName || !apiKey || !apiSecret) {
    return null
  }
  return { apiKey, apiSecret, cloudName, prefix: resolvePrefix() }
}

function requireConfig(): CloudinaryConfig {
  const config = readConfig()
  if (!config) {
    throw new MediaNotConfiguredError()
  }
  return config
}

export function isMediaConfigured(): boolean {
  return readConfig() !== null
}

/**
 * Cloudinary signature: every parameter except `file`, `cloud_name`, `resource_type`, and
 * `api_key`, sorted alphabetically, joined as `k=v&k=v`, with the API secret appended, then hashed.
 * https://cloudinary.com/documentation/authentication_signatures
 */
export function signCloudinaryParams(
  params: Record<string, string | number | boolean | undefined>,
  apiSecret: string,
  algorithm: 'sha1' | 'sha256' = 'sha1',
): string {
  const toSign = Object.entries(params)
    .filter(([key, value]) => value !== undefined && value !== '' && key !== 'file')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${String(value)}`)
    .join('&')
  return crypto
    .createHash(algorithm)
    .update(toSign + apiSecret)
    .digest('hex')
}

function cleanTenantId(tenantId: string): string {
  return tenantId.replace(/[^\w-]/g, '')
}

function tenantPrefix(prefix: string, tenantId: string): string {
  return `${prefix}/tenants/${cleanTenantId(tenantId)}/`
}

/**
 * Builds a tenant-scoped, collision-free `public_id`:
 * `<prefix>/tenants/<tenantId>/<folder>/<uuid>`.
 */
export function generateStorageKey(tenantId: string, folder = 'media'): string {
  if (!cleanTenantId(tenantId)) {
    throw new Error('Tenant ID is required to generate a storage key')
  }
  const prefix = resolvePrefix()
  const cleanFolder = sanitizeSegment(folder).toLowerCase() || 'media'
  return `${tenantPrefix(prefix, tenantId)}${cleanFolder}/${crypto.randomUUID()}`
}

function isSafeAssetId(id: string): boolean {
  return Boolean(id) && !id.includes('..') && !id.includes('\\') && !id.includes('\0')
}

/**
 * Whether a `public_id` lives in the given website's namespace.
 */
export function isTenantStorageKey(tenantId: string, key: string): boolean {
  const clean = cleanTenantId(tenantId)
  if (!clean || !isSafeAssetId(key) || /%2e/i.test(key)) {
    return false
  }
  return key.startsWith(tenantPrefix(resolvePrefix(), clean))
}

/**
 * URL served to visitors. `f_auto`/`q_auto` lets the CDN pick WebP/AVIF and quality per request.
 */
export function buildDeliveryUrl(params: {
  cloudName: string
  format?: string
  publicId: string
  version?: number | string
}): string {
  const version = params.version !== undefined ? `v${params.version}/` : ''
  const extension = params.format ? `.${params.format}` : ''
  return `${CLOUDINARY_DELIVERY_BASE}/${params.cloudName}/image/upload/${DELIVERY_TRANSFORMATION}/${version}${params.publicId}${extension}`
}

/**
 * Derives the `public_id` from a delivery URL that belongs to our cloud. Returns `null` for any
 * other host, cloud, resource type, or malformed value, so foreign URLs are never managed or
 * deleted.
 */
export function extractManagedAssetId(urlValue: string): string | null {
  const config = readConfig()
  const trimmed = urlValue.trim()
  if (!config || !trimmed || /%2e/i.test(trimmed) || trimmed.includes('\\')) {
    return null
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== 'res.cloudinary.com') {
    return null
  }

  const marker = `/${config.cloudName}/image/upload/`
  if (!parsed.pathname.startsWith(marker)) {
    return null
  }

  let rest: string
  try {
    rest = decodeURIComponent(parsed.pathname.slice(marker.length))
  } catch {
    return null
  }

  const segments = rest.split('/')
  // Skip transformation segments (anything before the version marker or the first prefix segment).
  const versionIndex = segments.findIndex(segment => /^v\d+$/.test(segment))
  const prefixIndex = segments.indexOf(config.prefix)
  const startIndex = versionIndex !== -1 ? versionIndex + 1 : prefixIndex !== -1 ? prefixIndex : -1
  if (startIndex === -1) {
    return null
  }

  const withExtension = segments.slice(startIndex).join('/')
  const publicId = withExtension.replace(/\.[a-z0-9]+$/i, '')
  return isSafeAssetId(publicId) ? publicId : null
}

const uploadResponseSchema = z.object({
  bytes: z.number(),
  format: z.string().optional(),
  public_id: z.string().min(1),
  version: z.number().optional(),
})

const destroyResponseSchema = z.object({
  result: z.string(),
})

export interface UploadMediaAssetParams {
  body: Uint8Array
  contentType: AllowedUploadMimeType
  key: string
}

export interface UploadMediaAssetResult {
  contentType: AllowedUploadMimeType
  key: string
  size: number
  url: string
}

/**
 * Signed upload through the server. The browser never sees the API secret and never talks to
 * Cloudinary directly. Uploads are never retried (not idempotent on a slow link).
 */
export async function uploadMediaAsset(
  params: UploadMediaAssetParams,
): Promise<UploadMediaAssetResult> {
  const config = requireConfig()
  const timestamp = Math.floor(Date.now() / 1000)
  const signedParams = {
    allowed_formats: ALLOWED_FORMATS,
    overwrite: 'false',
    public_id: params.key,
    timestamp,
    unique_filename: 'false',
  }

  const form = new FormData()
  form.append(
    'file',
    new Blob([params.body as BlobPart], { type: params.contentType }),
    `upload.${extensionForMimeType(params.contentType)}`,
  )
  for (const [key, value] of Object.entries(signedParams)) {
    form.append(key, String(value))
  }
  form.append('api_key', config.apiKey)
  form.append('signature', signCloudinaryParams(signedParams, config.apiSecret))

  let json: unknown
  try {
    const response = await fetchWithResilience(
      `${CLOUDINARY_API_BASE}/${config.cloudName}/image/upload`,
      { body: form, method: 'POST' },
      { maxRetries: 0, perAttemptTimeoutMs: UPLOAD_ATTEMPT_TIMEOUT_MS, totalTimeoutMs: 25_000 },
    )
    json = await response.json()
  } catch (error) {
    throw new MediaUploadError('Media upload failed', { cause: error })
  }

  const parsed = uploadResponseSchema.safeParse(json)
  if (!parsed.success) {
    throw new MediaUploadError('Unexpected media provider response')
  }

  return {
    key: parsed.data.public_id,
    contentType: params.contentType,
    size: parsed.data.bytes,
    url: buildDeliveryUrl({
      cloudName: config.cloudName,
      format: parsed.data.format ?? extensionForMimeType(params.contentType),
      publicId: parsed.data.public_id,
      version: parsed.data.version,
    }),
  }
}

/**
 * Destroys an asset (idempotent: "not found" counts as deleted). `invalidate` also purges the CDN
 * copy. The caller must check ownership and references first.
 */
export async function deleteMediaAsset(key: string): Promise<{ key: string; success: true }> {
  const config = requireConfig()
  if (!isSafeAssetId(key)) {
    throw new MediaUploadError('Invalid asset id')
  }
  const timestamp = Math.floor(Date.now() / 1000)
  const signedParams = { invalidate: 'true', public_id: key, timestamp }

  const form = new URLSearchParams()
  for (const [name, value] of Object.entries(signedParams)) {
    form.append(name, String(value))
  }
  form.append('api_key', config.apiKey)
  form.append('signature', signCloudinaryParams(signedParams, config.apiSecret))

  let json: unknown
  try {
    const response = await fetchWithResilience(
      `${CLOUDINARY_API_BASE}/${config.cloudName}/image/destroy`,
      { body: form, method: 'POST' },
      {
        maxRetries: 2,
        perAttemptTimeoutMs: DESTROY_ATTEMPT_TIMEOUT_MS,
        retryMethods: ['POST'],
        totalTimeoutMs: DESTROY_TOTAL_TIMEOUT_MS,
      },
    )
    json = await response.json()
  } catch (error) {
    throw new MediaUploadError('Media delete failed', { cause: error })
  }

  const parsed = destroyResponseSchema.safeParse(json)
  if (!parsed.success || (parsed.data.result !== 'ok' && parsed.data.result !== 'not found')) {
    throw new MediaUploadError('Unexpected media provider response')
  }
  return { key, success: true }
}
