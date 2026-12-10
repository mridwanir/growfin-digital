import type { StorageErrorCode } from './constants'

import { STORAGE_ERROR_CODES } from './constants'

export interface UploadAssetResult {
  contentType: string
  key: string
  publicId: string
  size: number
  url: string
}

/**
 * Carries a machine-readable code so the UI can show translated text, never server wording.
 */
export class StorageUploadError extends Error {
  readonly code: StorageErrorCode
  readonly status: number

  constructor(code: StorageErrorCode, status: number) {
    super(`Storage request failed: ${code}`)
    this.name = 'StorageUploadError'
    this.code = code
    this.status = status
  }
}

function isStorageErrorCode(value: unknown): value is StorageErrorCode {
  return typeof value === 'string' && (STORAGE_ERROR_CODES as readonly string[]).includes(value)
}

function resolveErrorCode(status: number, body: unknown): StorageErrorCode {
  const code = (body as { code?: unknown } | null)?.code
  if (isStorageErrorCode(code)) {
    return code
  }
  if (status === 429) return 'rate_limited'
  if (status === 413) return 'file_too_large'
  if (status === 415) return 'unsupported_type'
  if (status === 401) return 'unauthorized'
  if (status === 403) return 'forbidden'
  if (status === 400) return 'invalid_request'
  return 'upload_failed'
}

/**
 * Uploads a file through the authenticated /api/storage/upload route. The browser never talks to
 * the media provider and never holds its credentials.
 */
export async function uploadStorageAsset(file: File, folder = 'media'): Promise<UploadAssetResult> {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('folder', folder)

  let response: Response
  try {
    response = await fetch('/api/storage/upload', {
      body: formData,
      method: 'POST',
    })
  } catch {
    throw new StorageUploadError('upload_failed', 0)
  }

  if (!response.ok) {
    const errorBody: unknown = await response.json().catch(() => null)
    throw new StorageUploadError(resolveErrorCode(response.status, errorBody), response.status)
  }

  return response.json()
}

/**
 * Deletes an asset by its id via /api/storage/delete. The server checks ownership and refuses
 * assets that are still in use.
 */
export async function deleteStorageAsset(key: string): Promise<boolean> {
  if (!key) return false

  try {
    const response = await fetch('/api/storage/delete', {
      body: JSON.stringify({ key }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    })

    return response.ok
  } catch (error) {
    console.error('Failed to delete storage asset:', error)
    return false
  }
}
