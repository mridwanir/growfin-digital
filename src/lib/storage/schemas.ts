import { z } from 'zod'

const uploadFileSchema = z.custom<Blob>(val => val instanceof Blob, {
  message: 'File is required',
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

/**
 * Shape check only. The size limit (413) and the real image type (415) are enforced by the upload
 * route so each failure carries its own status and machine-readable code.
 */
export const storageUploadSchema = z.object({
  file: uploadFileSchema,
  folder: uploadFolderSchema,
})

const storageKeyFieldSchema = z
  .string()
  .trim()
  .min(1, 'Storage key is required')
  .refine(
    val =>
      !val.includes('..') &&
      !val.includes('\\') &&
      !val.includes('\0') &&
      !/%2e/i.test(val) &&
      !val.startsWith('/'),
    { message: 'Invalid storage key' },
  )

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
