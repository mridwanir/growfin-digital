'use client'

import { Loader2, UploadCloud, X } from 'lucide-react'
import Image from 'next/image'
import { useState } from 'react'

import { IconButton } from '@/components/ui/icon-button'
import { uploadStorageAsset } from '@/lib/storage/client'

export interface MediaUploaderProps {
  currentImageUrl?: string
  folder?: string
  label?: string
  maxSizeMb?: number
  onUploadSuccess: (url: string, key: string) => void
}

export function MediaUploader({
  currentImageUrl,
  folder = 'media',
  label = 'Upload Gambar',
  maxSizeMb = 5,
  onUploadSuccess,
}: MediaUploaderProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState('')

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.size > maxSizeMb * 1024 * 1024) {
      setError(`Ukuran file maksimal ${maxSizeMb}MB`)
      return
    }

    if (!file.type.startsWith('image/')) {
      setError('Hanya file gambar yang diperbolehkan')
      return
    }

    setError('')
    setIsUploading(true)

    try {
      const result = await uploadStorageAsset(file, folder)
      onUploadSuccess(result.url, result.key)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Gagal mengupload gambar'
      setError(message)
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label className="text-primary block text-sm font-medium">{label}</label>

      {currentImageUrl ? (
        <div className="relative inline-block">
          <div className="border-subtle relative size-36 overflow-hidden rounded-lg border">
            <Image
              fill
              alt="Media Preview"
              className="outline-image-outline object-cover outline-1 -outline-offset-1"
              sizes="144px"
              src={currentImageUrl}
            />
          </div>
          <IconButton
            aria-label="Hapus gambar"
            className="shadow-raised absolute -top-2 -right-2"
            size="sm"
            tone="danger"
            type="button"
            onClick={() => onUploadSuccess('', '')}
          >
            <X />
          </IconButton>
        </div>
      ) : (
        <label className="border-control bg-card hover:border-accent-solid flex h-36 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed transition-colors">
          <div className="flex flex-col items-center justify-center pt-5 pb-6">
            {isUploading ? (
              <Loader2 className="text-accent-text size-8 animate-spin" />
            ) : (
              <UploadCloud className="text-secondary size-8" />
            )}
            <p className="text-secondary mt-2 text-xs">
              {isUploading ? (
                'Mengupload...'
              ) : (
                <>
                  <span className="text-primary font-semibold">Klik untuk upload</span> atau drag &
                  drop
                </>
              )}
            </p>
            <p className="text-secondary text-[10px]">PNG, JPG, WebP (maks. {maxSizeMb}MB)</p>
          </div>
          <input
            accept="image/*"
            className="hidden"
            disabled={isUploading}
            type="file"
            onChange={handleFileChange}
          />
        </label>
      )}

      {error ? <p className="text-danger-text text-xs">{error}</p> : null}
    </div>
  )
}
