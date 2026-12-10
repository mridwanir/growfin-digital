/**
 * Stable media interface. Callers (routes, catalog cleanup) depend only on this module, so the
 * vendor behind it can change without touching them. Server-only: it holds the API secret.
 */
export {
  buildDeliveryUrl,
  deleteMediaAsset,
  extractManagedAssetId,
  generateStorageKey,
  isMediaConfigured,
  isTenantStorageKey,
  MediaNotConfiguredError,
  MediaUploadError,
  uploadMediaAsset,
} from './cloudinary'
export type { UploadMediaAssetParams, UploadMediaAssetResult } from './cloudinary'
export { MAX_UPLOAD_FILE_SIZE_BYTES } from './constants'
export { detectImageMimeType } from './image-signature'
