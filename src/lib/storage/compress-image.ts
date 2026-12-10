import type { AllowedUploadMimeType } from './constants'

import { ALLOWED_UPLOAD_MIME_TYPES, MAX_UPLOAD_FILE_SIZE_BYTES } from './constants'

/**
 * Longest side, in pixels, that is still worth uploading for a product photo.
 */
const MAX_DIMENSION_STEPS = [2048, 1600, 1280] as const
const QUALITY_STEPS = [0.85, 0.75, 0.65, 0.6] as const

export type ImageCompressionErrorCode = 'decode_failed' | 'too_large' | 'unsupported_type'

export class ImageCompressionError extends Error {
  readonly code: ImageCompressionErrorCode

  constructor(code: ImageCompressionErrorCode) {
    super(`Image compression failed: ${code}`)
    this.name = 'ImageCompressionError'
    this.code = code
  }
}

function isAllowedType(type: string): type is AllowedUploadMimeType {
  return (ALLOWED_UPLOAD_MIME_TYPES as readonly string[]).includes(type)
}

function extensionFor(type: AllowedUploadMimeType): string {
  return type === 'image/jpeg' ? 'jpg' : type === 'image/png' ? 'png' : 'webp'
}

function renameWithExtension(name: string, type: AllowedUploadMimeType): string {
  const base = name.replace(/\.[^./\\]+$/, '') || 'photo'
  return `${base}.${extensionFor(type)}`
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality))
}

function drawScaled(bitmap: ImageBitmap, longestSide: number, flatten: boolean) {
  const scale = Math.min(1, longestSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) {
    throw new ImageCompressionError('decode_failed')
  }
  if (flatten) {
    // JPEG has no alpha channel: transparent pixels would turn black without a backdrop.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function encodeAttempt(
  bitmap: ImageBitmap,
  params: {
    name: string
    dimension: number
    maxBytes: number
    quality: number
    sourceType: string
  },
): Promise<File | null> {
  const preferredType: AllowedUploadMimeType =
    params.sourceType === 'image/jpeg' ? 'image/jpeg' : 'image/webp'
  let outputType = preferredType
  let blob = await canvasToBlob(
    drawScaled(bitmap, params.dimension, preferredType === 'image/jpeg'),
    preferredType,
    params.quality,
  )

  if (!blob || blob.type !== preferredType) {
    // The browser could not encode the preferred format (for example WebP on older Safari).
    outputType = 'image/jpeg'
    blob = await canvasToBlob(
      drawScaled(bitmap, params.dimension, true),
      outputType,
      params.quality,
    )
  }

  if (!blob || blob.type !== outputType || blob.size > params.maxBytes) {
    return null
  }
  return new File([blob], renameWithExtension(params.name, outputType), {
    type: outputType,
    lastModified: Date.now(),
  })
}

/**
 * Prepares a photo for upload: re-encodes it in the browser so it fits the 1 MB limit.
 *
 * - The file is decoded with its EXIF orientation applied, then drawn on a canvas. Re-encoding drops
 *   all metadata (EXIF, including GPS) from the uploaded copy.
 * - Every decodable photo is re-encoded, even one that already fits the size limit and the dimension
 *   cap, so metadata never reaches storage (F-33). If the re-encoded copy is larger than the limit,
 *   the usual quality and dimension steps apply; the original is never sent instead.
 * - The only file sent unchanged is one the browser cannot decode and that fits the limit; the server
 *   inspects its real bytes.
 * - JPEG stays JPEG. PNG and WebP become WebP (keeps transparency); if the browser cannot encode
 *   WebP, the photo falls back to JPEG on a white backdrop.
 *
 * @throws {ImageCompressionError} `unsupported_type`, `decode_failed`, or `too_large`.
 */
export async function prepareImageForUpload(
  file: File,
  maxBytes: number = MAX_UPLOAD_FILE_SIZE_BYTES,
): Promise<File> {
  const sourceType = file.type.toLowerCase()
  if (!isAllowedType(sourceType)) {
    throw new ImageCompressionError('unsupported_type')
  }

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    // A file the browser cannot decode but that already fits the limit is still sent as is: the
    // server inspects the real bytes and has the final say. Only an oversized one is a dead end.
    if (file.size <= maxBytes) {
      return file
    }
    throw new ImageCompressionError('decode_failed')
  }

  try {
    for (const dimension of MAX_DIMENSION_STEPS) {
      for (const quality of QUALITY_STEPS) {
        const result = await encodeAttempt(bitmap, {
          name: file.name,
          dimension,
          maxBytes,
          quality,
          sourceType,
        })
        if (result) {
          return result
        }
      }
    }
  } finally {
    bitmap.close()
  }

  throw new ImageCompressionError('too_large')
}
