import { env } from '@/lib/env'
import { deleteFromStorage, isTenantStorageKey } from '@/lib/storage/s3'

import 'server-only'

export interface ProductStorageSnapshot {
  imageGallery?: readonly string[] | null
  imageStorageKey?: string | null
  imageUrl?: string | null
}

function isSafeTenantStorageKey(tenantId: string, key: string): boolean {
  if (!key || key.includes('..') || key.includes('\\') || key.includes('\0')) {
    return false
  }
  return isTenantStorageKey(tenantId, key)
}

function extractManagedKeyFromUrl(tenantId: string, urlValue: string): string | null {
  const trimmed = urlValue.trim()
  if (!trimmed || trimmed.includes('..') || trimmed.includes('\\') || /%2e/i.test(trimmed)) {
    return null
  }

  let parsedUrl: URL
  let endpointUrl: URL
  try {
    parsedUrl = new URL(trimmed)
    endpointUrl = new URL(env.AWS_ENDPOINT_URL_S3)
  } catch {
    return null
  }

  if (parsedUrl.origin !== endpointUrl.origin) {
    return null
  }

  const bucket = env.AWS_BUCKET_NAME || 'growfin-media'
  const cleanEndpointPath = endpointUrl.pathname.replace(/\/+$/, '')
  const expectedPrefix = `${cleanEndpointPath}/${bucket}/`

  if (!parsedUrl.pathname.startsWith(expectedPrefix)) {
    return null
  }

  let decodedKey: string
  try {
    decodedKey = decodeURIComponent(parsedUrl.pathname.slice(expectedPrefix.length)).replace(
      /^\/+/,
      '',
    )
  } catch {
    return null
  }

  return isSafeTenantStorageKey(tenantId, decodedKey) ? decodedKey : null
}

export function extractManagedProductStorageKeys(
  tenantId: string,
  snapshot: ProductStorageSnapshot,
): string[] {
  const keys = new Set<string>()

  const directKey = snapshot.imageStorageKey?.trim().replace(/^\/+/, '')
  if (directKey && isSafeTenantStorageKey(tenantId, directKey)) {
    keys.add(directKey)
  }

  if (snapshot.imageUrl) {
    const urlKey = extractManagedKeyFromUrl(tenantId, snapshot.imageUrl)
    if (urlKey) {
      keys.add(urlKey)
    }
  }

  if (Array.isArray(snapshot.imageGallery)) {
    for (const item of snapshot.imageGallery) {
      if (typeof item === 'string') {
        const galleryKey = extractManagedKeyFromUrl(tenantId, item)
        if (galleryKey) {
          keys.add(galleryKey)
        }
      }
    }
  }

  return Array.from(keys)
}

export function collectRemovedProductStorageKeys(
  tenantId: string,
  before: ProductStorageSnapshot,
  after?: ProductStorageSnapshot | null,
): string[] {
  const beforeKeys = extractManagedProductStorageKeys(tenantId, before)
  if (!after) {
    return beforeKeys
  }

  const afterKeySet = new Set(extractManagedProductStorageKeys(tenantId, after))
  return beforeKeys.filter(key => !afterKeySet.has(key))
}

export async function deleteProductStorageKeysBestEffort(
  tenantId: string,
  keys: readonly string[],
): Promise<void> {
  const validKeys = Array.from(new Set(keys)).filter(key => isSafeTenantStorageKey(tenantId, key))
  if (validKeys.length === 0) {
    return
  }

  const results = await Promise.allSettled(validKeys.map(key => deleteFromStorage(key)))
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      console.error(
        `[CatalogStorageCleanup] Failed to delete storage key "${validKeys[index]}" for tenant "${tenantId}":`,
        result.reason,
      )
    }
  }
}
