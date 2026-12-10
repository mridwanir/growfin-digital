import type { AllowedUploadMimeType } from './constants'

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) {
    return false
  }
  return signature.every((value, index) => bytes[offset + index] === value)
}

const JPEG_SIGNATURE = [0xff, 0xd8, 0xff] as const
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46] as const // "RIFF"
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50] as const // "WEBP"

/**
 * Detects the real image type from the leading bytes. The MIME type sent by the client is never
 * trusted. Returns `null` for anything other than JPEG, PNG, or WebP (including SVG and GIF).
 */
export function detectImageMimeType(bytes: Uint8Array): AllowedUploadMimeType | null {
  if (startsWith(bytes, JPEG_SIGNATURE)) {
    return 'image/jpeg'
  }
  if (startsWith(bytes, PNG_SIGNATURE)) {
    return 'image/png'
  }
  if (startsWith(bytes, RIFF_SIGNATURE) && startsWith(bytes, WEBP_SIGNATURE, 8)) {
    return 'image/webp'
  }
  return null
}

const EXTENSION_BY_MIME: Record<AllowedUploadMimeType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export function extensionForMimeType(mimeType: AllowedUploadMimeType): string {
  return EXTENSION_BY_MIME[mimeType]
}
