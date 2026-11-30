import { z } from 'zod'

const MAX_UPLOAD_FILE_SIZE = 5 * 1024 * 1024 // 5 MB

const ALLOWED_UPLOAD_MIME_TYPES: Record<string, true> = {
  'image/gif': true,
  'image/jpeg': true,
  'image/png': true,
  'image/svg+xml': true,
  'image/webp': true,
}

const uploadFileSchema = z
  .custom<Blob>(val => val instanceof Blob, {
    message: 'File is required',
  })
  .refine(
    file => {
      const mimeType = file.type?.toLowerCase() || ''
      return Object.hasOwn(ALLOWED_UPLOAD_MIME_TYPES, mimeType) || mimeType.startsWith('image/')
    },
    { message: 'Invalid file type. Only image files are allowed.' },
  )
  .refine(file => file.size <= MAX_UPLOAD_FILE_SIZE, {
    message: 'File size exceeds maximum allowed limit of 5MB',
  })

const uploadFolderSchema = z.preprocess(
  val => {
    if (val === null || val === undefined) {
      return 'media'
    }
    if (typeof val === 'string' && val.trim() === '') {
      return 'media'
    }
    return val
  },
  z
    .string('Folder must be a text value')
    .trim()
    .min(1, 'Folder cannot be empty')
    .max(64, 'Folder must be 64 characters or fewer')
    .regex(/^[\w-]+$/, 'Folder may only contain letters, numbers, underscores, and hyphens'),
)

export const storageUploadSchema = z.object({
  file: uploadFileSchema,
  folder: uploadFolderSchema,
})

const storageKeyFieldSchema = z
  .string()
  .trim()
  .min(1, 'Storage key is required')
  .refine(val => !val.includes('..') && !val.includes('\\') && !val.startsWith('/'), {
    message: 'Invalid storage key',
  })

export const storageDeleteSchema = z
  .object({
    key: storageKeyFieldSchema.optional(),
    public_id: storageKeyFieldSchema.optional(),
    storageKey: storageKeyFieldSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.key && !data.public_id && !data.storageKey) {
      ctx.addIssue({
        code: 'custom',
        message: 'Storage key is required',
        path: ['key'],
      })
    }
  })
