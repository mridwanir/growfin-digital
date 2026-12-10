import { and, eq, sql } from 'drizzle-orm'

import { db } from '@/db'
import { products, storefrontConfigs } from '@/db/schema'
import { tenants } from '@/features/auth/server'
import {
  deleteMediaAsset,
  extractManagedAssetId,
  isMediaConfigured,
  isTenantStorageKey,
} from '@/lib/storage'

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
  const assetId = extractManagedAssetId(urlValue)
  return assetId && isSafeTenantStorageKey(tenantId, assetId) ? assetId : null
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

/**
 * Whether a live record of the website still points at the asset: any product (active, draft, or
 * archived), the website logo, or a storefront config (draft and published blocks).
 */
export async function isMediaAssetReferenced(tenantId: string, key: string): Promise<boolean> {
  const [productRef] = await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.organizationId, tenantId),
        sql`(${products.imageStorageKey} = ${key}
          OR strpos(coalesce(${products.imageUrl}, ''), ${key}) > 0
          OR strpos(coalesce(${products.imageGallery}::text, ''), ${key}) > 0)`,
      ),
    )
    .limit(1)
  if (productRef) {
    return true
  }

  const [logoRef] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(and(eq(tenants.id, tenantId), sql`strpos(coalesce(${tenants.logo}, ''), ${key}) > 0`))
    .limit(1)
  if (logoRef) {
    return true
  }

  const [configRef] = await db
    .select({ id: storefrontConfigs.id })
    .from(storefrontConfigs)
    .where(
      and(
        eq(storefrontConfigs.organizationId, tenantId),
        sql`strpos(${storefrontConfigs.blocks}::text, ${key}) > 0`,
      ),
    )
    .limit(1)
  return Boolean(configRef)
}

export async function deleteProductStorageKeysBestEffort(
  tenantId: string,
  keys: readonly string[],
): Promise<void> {
  const validKeys = Array.from(new Set(keys)).filter(key => isSafeTenantStorageKey(tenantId, key))
  if (validKeys.length === 0 || !isMediaConfigured()) {
    return
  }

  const results = await Promise.allSettled(
    validKeys.map(async key => {
      if (await isMediaAssetReferenced(tenantId, key)) {
        return
      }
      await deleteMediaAsset(key)
    }),
  )
  for (const [index, result] of results.entries()) {
    if (result.status === 'rejected') {
      console.error(
        `[CatalogStorageCleanup] Failed to delete storage key "${validKeys[index]}" for tenant "${tenantId}":`,
        result.reason,
      )
    }
  }
}
