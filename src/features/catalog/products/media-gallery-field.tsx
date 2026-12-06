'use client'

import type { ProductMediaState } from './product-form'

import { AlertCircle, ArrowLeft, ArrowRight, ImagePlus, Star, Trash2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'

import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'
import { Spinner } from '@/components/ui/spinner'
import { uploadStorageAsset } from '@/lib/storage/client'

import { MAX_PRODUCT_PHOTOS } from '../schemas'

const MAX_IMAGE_FILE_SIZE = 5 * 1024 * 1024
const ALLOWED_IMAGE_MIME_TYPES: Record<string, true> = {
  'image/jpeg': true,
  'image/png': true,
  'image/webp': true,
}

export interface MediaGalleryFieldProps {
  disabled?: boolean
  fieldErrors?: Record<string, string[] | undefined>
  onChange: (next: ProductMediaState) => void
  productName?: string
  uploadAsset?: typeof uploadStorageAsset
  value: ProductMediaState
}

function normalizePhotos(media: ProductMediaState): string[] {
  if (media.imageUrl) {
    return [media.imageUrl, ...media.imageGallery].slice(0, MAX_PRODUCT_PHOTOS)
  }
  return media.imageGallery.slice(0, MAX_PRODUCT_PHOTOS)
}

export function MediaGalleryField({
  disabled = false,
  fieldErrors,
  onChange,
  productName,
  uploadAsset = uploadStorageAsset,
  value,
}: MediaGalleryFieldProps) {
  const tCatalog = useTranslations('catalog')
  const fileInputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadedKeysRef = useRef<Map<string, string>>(new Map())
  const moveButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const pendingFocusRef = useRef<{ key: string; direction: 'earlier' | 'later' } | null>(null)

  const [isUploading, setIsUploading] = useState(false)
  const [isDragActive, setIsDragActive] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    if (value.imageUrl && value.imageStorageKey) {
      uploadedKeysRef.current.set(value.imageUrl, value.imageStorageKey)
    }
  }, [value.imageStorageKey, value.imageUrl])

  const photos = normalizePhotos(value)
  const remainingSlots = Math.max(0, MAX_PRODUCT_PHOTOS - photos.length)
  const isLimitReached = remainingSlots === 0
  const isUploaderDisabled = disabled || isUploading || isLimitReached

  useEffect(() => {
    const pending = pendingFocusRef.current
    if (!pending) return
    pendingFocusRef.current = null
    moveButtonRefs.current.get(`${pending.key}:${pending.direction}`)?.focus()
  }, [photos])

  const buildNextMediaState = (
    nextPhotos: string[],
    explicitPrimaryKey?: string | null,
  ): ProductMediaState => {
    if (nextPhotos.length === 0) {
      return {
        imageGallery: [],
        imageStorageKey: null,
        imageUrl: null,
      }
    }

    const nextPrimaryUrl = nextPhotos[0]
    const resolvedKey =
      explicitPrimaryKey !== undefined
        ? explicitPrimaryKey
        : (uploadedKeysRef.current.get(nextPrimaryUrl) ?? null)

    return {
      imageGallery: nextPhotos.slice(1),
      imageStorageKey: resolvedKey,
      imageUrl: nextPrimaryUrl,
    }
  }

  const handleFiles = async (selectedFiles: File[]) => {
    if (selectedFiles.length === 0 || disabled || isUploading) {
      return
    }

    if (remainingSlots === 0) {
      setErrorMessage(tCatalog('mediaGallery.limitReached', { max: String(MAX_PRODUCT_PHOTOS) }))
      return
    }

    for (const file of selectedFiles) {
      if (!Object.hasOwn(ALLOWED_IMAGE_MIME_TYPES, file.type.toLowerCase())) {
        setErrorMessage(tCatalog('mediaGallery.invalidFileType'))
        return
      }
      if (file.size > MAX_IMAGE_FILE_SIZE) {
        setErrorMessage(tCatalog('mediaGallery.fileTooLarge'))
        return
      }
    }

    const hadExcessFiles = selectedFiles.length > remainingSlots
    const filesToUpload = selectedFiles.slice(0, remainingSlots)

    setErrorMessage(
      hadExcessFiles
        ? tCatalog('mediaGallery.tooManyFiles', {
            max: String(MAX_PRODUCT_PHOTOS),
            remaining: remainingSlots,
          })
        : null,
    )
    setIsUploading(true)
    setStatusMessage(tCatalog('mediaGallery.uploading'))

    try {
      const uploadedUrls: string[] = []
      for (const file of filesToUpload) {
        const result = await uploadAsset(file, 'products')
        uploadedKeysRef.current.set(result.url, result.key)
        uploadedUrls.push(result.url)
      }

      const nextPhotos = [...photos, ...uploadedUrls].slice(0, MAX_PRODUCT_PHOTOS)
      onChange(buildNextMediaState(nextPhotos))
      setStatusMessage(
        tCatalog('mediaGallery.photoCountBadge', {
          count: String(nextPhotos.length),
          max: String(MAX_PRODUCT_PHOTOS),
        }),
      )
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : tCatalog('mediaGallery.uploadFailed')
      setErrorMessage(message)
      setStatusMessage('')
    } finally {
      setIsUploading(false)
    }
  }

  const handleSetPrimary = (index: number) => {
    if (disabled || isUploading || index <= 0 || index >= photos.length) {
      return
    }
    if (value.imageUrl && value.imageStorageKey) {
      uploadedKeysRef.current.set(value.imageUrl, value.imageStorageKey)
    }
    const targetUrl = photos[index]
    const nextPhotos = [targetUrl, ...photos.filter((_, idx) => idx !== index)]
    const nextPrimaryKey = uploadedKeysRef.current.get(targetUrl) ?? null
    setErrorMessage(null)
    onChange(buildNextMediaState(nextPhotos, nextPrimaryKey))
    setStatusMessage(tCatalog('mediaGallery.setPrimaryAria', { index: String(index + 1) }))
  }

  const handleRemove = (index: number) => {
    if (disabled || isUploading || index < 0 || index >= photos.length) {
      return
    }
    const nextPhotos = photos.filter((_, idx) => idx !== index)
    setErrorMessage(null)
    if (index === 0) {
      onChange(buildNextMediaState(nextPhotos))
    } else {
      onChange(buildNextMediaState(nextPhotos, value.imageStorageKey))
    }
    setStatusMessage(tCatalog('mediaGallery.removePhotoAria', { index: String(index + 1) }))
  }

  const handleMove = (index: number, direction: 'earlier' | 'later', itemKey: string) => {
    if (disabled || isUploading) {
      return
    }
    const targetIndex = direction === 'earlier' ? index - 1 : index + 1
    if (targetIndex < 0 || targetIndex >= photos.length) {
      return
    }
    if (value.imageUrl && value.imageStorageKey) {
      uploadedKeysRef.current.set(value.imageUrl, value.imageStorageKey)
    }
    const nextPhotos = [...photos]
    const [moved] = nextPhotos.splice(index, 1)
    if (!moved) {
      return
    }
    nextPhotos.splice(targetIndex, 0, moved)

    if (targetIndex === 0) {
      pendingFocusRef.current = { key: itemKey, direction: 'later' }
    } else if (targetIndex === nextPhotos.length - 1) {
      pendingFocusRef.current = { key: itemKey, direction: 'earlier' }
    }

    setErrorMessage(null)
    onChange(
      index > 0 && targetIndex > 0
        ? buildNextMediaState(nextPhotos, value.imageStorageKey)
        : buildNextMediaState(nextPhotos),
    )
    setStatusMessage(
      tCatalog('mediaGallery.movedStatus', {
        from: String(index + 1),
        to: String(targetIndex + 1),
        total: String(nextPhotos.length),
      }),
    )
  }

  const altPrefix = productName?.trim() || tCatalog('mediaGallery.photoAltFallback')
  const serverFieldError = fieldErrors?.imageUrl?.[0] ?? fieldErrors?.imageGallery?.[0]
  const clientErrorId = `${fileInputId}-client-error`
  const describedByIds =
    [errorMessage ? clientErrorId : null, serverFieldError ? 'product-media-error' : null]
      .filter(Boolean)
      .join(' ') || undefined
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-secondary text-xs">{tCatalog('mediaGallery.emptyHint')}</p>
        <Badge size="sm" tone={isLimitReached ? 'warning' : 'neutral'}>
          {tCatalog('mediaGallery.photoCountBadge', {
            count: String(photos.length),
            max: String(MAX_PRODUCT_PHOTOS),
          })}
        </Badge>
      </div>

      <div
        onDragLeave={() => setIsDragActive(false)}
        onDragOver={event => {
          if (isUploaderDisabled) return
          event.preventDefault()
          setIsDragActive(true)
        }}
        onDrop={event => {
          event.preventDefault()
          setIsDragActive(false)
          if (isUploaderDisabled) return
          void handleFiles(Array.from(event.dataTransfer.files))
        }}
        className={`rounded-md border border-dashed p-5 transition-colors ${
          isDragActive ? 'border-accent-solid bg-accent-subtle' : 'border-control bg-sunken'
        } ${isUploaderDisabled ? 'opacity-65' : ''}`}
      >
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="bg-card text-secondary border-subtle flex size-10 items-center justify-center rounded-sm border">
            {isUploading ? (
              <Spinner className="size-5" />
            ) : (
              <ImagePlus aria-hidden="true" className="size-5" />
            )}
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-primary text-sm font-medium">
              {isUploading
                ? tCatalog('mediaGallery.uploading')
                : isLimitReached
                  ? tCatalog('mediaGallery.limitReached', { max: String(MAX_PRODUCT_PHOTOS) })
                  : tCatalog('mediaGallery.dropzoneDropPrompt')}
            </p>
            <p className="text-secondary text-xs">
              {tCatalog('mediaGallery.dropzoneHint', { max: String(MAX_PRODUCT_PHOTOS) })}
            </p>
          </div>

          <label className="sr-only" htmlFor={fileInputId}>
            {tCatalog('mediaGallery.dropzoneLabel')}
          </label>
          <input
            ref={fileInputRef}
            multiple
            accept="image/png,image/jpeg,image/webp"
            aria-describedby={describedByIds}
            className="sr-only"
            disabled={isUploaderDisabled}
            id={fileInputId}
            tabIndex={-1}
            type="file"
            onChange={event => {
              const files = Array.from(event.currentTarget.files ?? [])
              event.currentTarget.value = ''
              void handleFiles(files)
            }}
          />

          <Button
            aria-describedby={describedByIds}
            disabled={isUploaderDisabled}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlus aria-hidden="true" className="size-3.5" data-icon="inline-start" />
            <span>{tCatalog('mediaGallery.dropzoneAction')}</span>
          </Button>
        </div>
      </div>

      {errorMessage && (
        <Alert id={clientErrorId} variant="destructive">
          <AlertCircle className="size-4" />
          <AlertDescription>{errorMessage}</AlertDescription>
        </Alert>
      )}

      {serverFieldError && <FieldError id="product-media-error">{serverFieldError}</FieldError>}
      {photos.length > 0 && (
        <ul
          aria-label={tCatalog('mediaGallery.gridAriaLabel')}
          className="grid grid-cols-2 gap-3 sm:grid-cols-3"
        >
          {(() => {
            const urlCounts = new Map<string, number>()
            return photos.map((url, index) => {
              const seenCount = (urlCounts.get(url) ?? 0) + 1
              urlCounts.set(url, seenCount)
              const itemKey = seenCount === 1 ? url : `${url}#${seenCount}`
              const isPrimary = index === 0
              const isFirst = index === 0
              const isLast = index === photos.length - 1
              return (
                <li
                  key={itemKey}
                  className="border-subtle bg-card flex flex-col gap-3 rounded-md border p-2"
                >
                  <div className="bg-sunken relative aspect-square w-full overflow-hidden rounded-sm">
                    {/* oxlint-disable-next-line next/no-img-element -- Dynamic merchant product image URLs */}
                    <img
                      className="outline-image-outline size-full object-cover outline-1 -outline-offset-1"
                      src={url}
                      alt={tCatalog('mediaGallery.photoAlt', {
                        name: altPrefix,
                        index: String(index + 1),
                      })}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {isPrimary ? (
                      <Badge size="sm" tone="accent">
                        <Star aria-hidden="true" className="size-3" />
                        <span>{tCatalog('mediaGallery.primaryBadge')}</span>
                      </Badge>
                    ) : (
                      <Button
                        disabled={disabled || isUploading}
                        size="sm"
                        type="button"
                        variant="outline"
                        onClick={() => handleSetPrimary(index)}
                        aria-label={tCatalog('mediaGallery.setPrimaryAria', {
                          index: String(index + 1),
                        })}
                      >
                        {tCatalog('mediaGallery.setPrimary')}
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <Button
                        ref={el => {
                          const refKey = `${itemKey}:earlier`
                          if (el) {
                            moveButtonRefs.current.set(refKey, el)
                          } else {
                            moveButtonRefs.current.delete(refKey)
                          }
                        }}
                        className="text-secondary hover:text-primary"
                        disabled={disabled || isUploading || isFirst}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                        onClick={() => handleMove(index, 'earlier', itemKey)}
                        aria-label={tCatalog('mediaGallery.moveEarlierAria', {
                          index: String(index + 1),
                        })}
                      >
                        <ArrowLeft aria-hidden="true" />
                      </Button>

                      <Button
                        ref={el => {
                          const refKey = `${itemKey}:later`
                          if (el) {
                            moveButtonRefs.current.set(refKey, el)
                          } else {
                            moveButtonRefs.current.delete(refKey)
                          }
                        }}
                        className="text-secondary hover:text-primary"
                        disabled={disabled || isUploading || isLast}
                        size="icon-sm"
                        type="button"
                        variant="ghost"
                        onClick={() => handleMove(index, 'later', itemKey)}
                        aria-label={tCatalog('mediaGallery.moveLaterAria', {
                          index: String(index + 1),
                        })}
                      >
                        <ArrowRight aria-hidden="true" />
                      </Button>
                    </div>

                    <Button
                      className="text-secondary hover:text-primary"
                      disabled={disabled || isUploading}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
                      onClick={() => handleRemove(index)}
                      aria-label={tCatalog('mediaGallery.removePhotoAria', {
                        index: String(index + 1),
                      })}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              )
            })
          })()}
        </ul>
      )}

      <p aria-live="polite" className="sr-only" role="status">
        {statusMessage}
      </p>
    </div>
  )
}
