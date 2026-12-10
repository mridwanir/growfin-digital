/**
 * Single source of truth for the upload size limit, shared by the browser and the server.
 */
export const MAX_UPLOAD_FILE_SIZE_BYTES = 1_048_576 // 1 MB

export const ALLOWED_UPLOAD_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type AllowedUploadMimeType = (typeof ALLOWED_UPLOAD_MIME_TYPES)[number]

/**
 * Machine-readable error codes returned by the storage routes. The browser maps them to i18n text.
 */
export const STORAGE_ERROR_CODES = [
  'asset_in_use',
  'file_too_large',
  'forbidden',
  'invalid_request',
  'media_not_configured',
  'rate_limited',
  'unauthorized',
  'unsupported_type',
  'upload_failed',
] as const

export type StorageErrorCode = (typeof STORAGE_ERROR_CODES)[number]
