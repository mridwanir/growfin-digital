import type { ProductMediaState } from './product-form'

import { NextIntlClientProvider } from 'next-intl'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'

import { getTestMessagesForLocale } from '@/lib/i18n/__fixtures__/messages'

import { MediaGalleryField } from './media-gallery-field'

import '@/styles/globals.css'

function ControlledGalleryHarness({
  disabled = false,
  fieldErrors,
  initialValue = { imageGallery: [], imageStorageKey: null, imageUrl: null },
  onChangeSpy,
  productName = 'Iced Latte',
  uploadAsset,
}: {
  disabled?: boolean
  fieldErrors?: Record<string, string[] | undefined>
  initialValue?: ProductMediaState
  productName?: string
  uploadAsset?: React.ComponentProps<typeof MediaGalleryField>['uploadAsset']
  onChangeSpy?: (next: ProductMediaState) => void
}) {
  const [value, setValue] = useState<ProductMediaState>(initialValue)
  return (
    <MediaGalleryField
      disabled={disabled}
      fieldErrors={fieldErrors}
      productName={productName}
      uploadAsset={uploadAsset}
      value={value}
      onChange={next => {
        setValue(next)
        onChangeSpy?.(next)
      }}
    />
  )
}

async function renderGallery(
  props: React.ComponentProps<typeof ControlledGalleryHarness> = {},
  locale: 'id' | 'en' = 'en',
) {
  const messages = getTestMessagesForLocale(locale)
  return await render(
    <NextIntlClientProvider
      locale={locale}
      messages={{ catalog: messages.catalog, common: messages.common }}
      timeZone="Asia/Jakarta"
    >
      <div className="bg-page p-6">
        <ControlledGalleryHarness {...props} />
      </div>
    </NextIntlClientProvider>,
  )
}

function makeImageFile(name: string, type: string, sizeBytes = 1024): File {
  const buffer = new Uint8Array(sizeBytes)
  return new File([buffer], name, { type })
}

describe('MediaGalleryField', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('uploads multiple PNG/JPG/WebP photos via /api/storage/upload, assigns Primary badge to index 0, and tracks imageStorageKey', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            key: 'uploads/t1/products/photo-1.png',
            contentType: 'image/png',
            publicId: 'uploads/t1/products/photo-1.png',
            size: 1024,
            url: 'https://cdn.example.com/uploads/t1/products/photo-1.png',
          }),
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            key: 'uploads/t1/products/photo-2.webp',
            contentType: 'image/webp',
            publicId: 'uploads/t1/products/photo-2.webp',
            size: 1024,
            url: 'https://cdn.example.com/uploads/t1/products/photo-2.webp',
          }),
          { status: 201 },
        ),
      )

    const onChangeSpy = vi.fn()
    await renderGallery({ onChangeSpy })

    const input = page.getByLabelText('Upload product photos')
    await userEvent.upload(input, [
      makeImageFile('main.png', 'image/png'),
      makeImageFile('side.webp', 'image/webp'),
    ])
    await expect.element(page.getByAltText('Iced Latte photo 1')).toBeVisible()
    await expect.element(page.getByAltText('Iced Latte photo 2')).toBeVisible()
    await expect.element(page.getByText('2 / 6 photos').first()).toBeVisible()
    await expect.element(page.getByText('Primary')).toBeVisible()

    expect(fetchSpy).toHaveBeenCalledTimes(2)
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      '/api/storage/upload',
      expect.objectContaining({ method: 'POST' }),
    )

    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageGallery: ['https://cdn.example.com/uploads/t1/products/photo-2.webp'],
      imageStorageKey: 'uploads/t1/products/photo-1.png',
      imageUrl: 'https://cdn.example.com/uploads/t1/products/photo-1.png',
    })
  })

  it('rejects unsupported MIME types and files over 5 MB with role=alert before calling uploadAsset', async () => {
    const uploadAsset = vi.fn()
    await renderGallery({ uploadAsset })

    const input = page.getByLabelText('Upload product photos')

    await userEvent.upload(input, makeImageFile('animated.gif', 'image/gif'))
    await expect
      .element(page.getByRole('alert').filter({ hasText: 'Use PNG, JPG, or WebP images only.' }))
      .toBeVisible()
    expect(uploadAsset).not.toHaveBeenCalled()

    await userEvent.upload(input, makeImageFile('huge.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1))
    await expect
      .element(page.getByRole('alert').filter({ hasText: 'Choose images 5 MB or smaller.' }))
      .toBeVisible()
    expect(uploadAsset).not.toHaveBeenCalled()
  })

  it('caps multi-file uploads to remaining slots and disables uploader at 6 photos', async () => {
    const uploadAsset = vi
      .fn()
      .mockResolvedValueOnce({
        key: 'uploads/t1/products/p5.jpg',
        contentType: 'image/jpeg',
        publicId: 'uploads/t1/products/p5.jpg',
        size: 512,
        url: 'https://cdn.example.com/p5.jpg',
      })
      .mockResolvedValueOnce({
        key: 'uploads/t1/products/p6.jpg',
        contentType: 'image/jpeg',
        publicId: 'uploads/t1/products/p6.jpg',
        size: 512,
        url: 'https://cdn.example.com/p6.jpg',
      })

    const onChangeSpy = vi.fn()
    await renderGallery({
      uploadAsset,
      initialValue: {
        imageStorageKey: 'uploads/t1/products/p1.jpg',
        imageUrl: 'https://cdn.example.com/p1.jpg',
        imageGallery: [
          'https://cdn.example.com/p2.jpg',
          'https://cdn.example.com/p3.jpg',
          'https://cdn.example.com/p4.jpg',
        ],
      },
      onChangeSpy,
    })

    const input = page.getByLabelText('Upload product photos')
    await userEvent.upload(input, [
      makeImageFile('p5.jpg', 'image/jpeg'),
      makeImageFile('p6.jpg', 'image/jpeg'),
      makeImageFile('p7.jpg', 'image/jpeg'),
    ])

    await expect.element(page.getByText('6 / 6 photos').first()).toBeVisible()
    await expect
      .element(
        page.getByRole('alert').filter({ hasText: 'Only 2 more photos can be added (maximum 6).' }),
      )
      .toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Choose photos' })).toBeDisabled()

    expect(uploadAsset).toHaveBeenCalledTimes(2)
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageStorageKey: 'uploads/t1/products/p1.jpg',
      imageUrl: 'https://cdn.example.com/p1.jpg',
      imageGallery: [
        'https://cdn.example.com/p2.jpg',
        'https://cdn.example.com/p3.jpg',
        'https://cdn.example.com/p4.jpg',
        'https://cdn.example.com/p5.jpg',
        'https://cdn.example.com/p6.jpg',
      ],
    })
  })

  it('swaps a gallery photo into Primary and updates imageUrl and imageStorageKey cleanly', async () => {
    const onChangeSpy = vi.fn()
    await renderGallery({
      initialValue: {
        imageStorageKey: 'uploads/t1/products/first.jpg',
        imageUrl: 'https://cdn.example.com/uploads/t1/products/first.jpg',
        imageGallery: [
          'https://cdn.example.com/uploads/t1/products/second.jpg',
          'https://cdn.example.com/uploads/t1/products/third.jpg',
        ],
      },
      onChangeSpy,
    })

    await page.getByRole('button', { name: 'Set primary: photo 2' }).click()

    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageStorageKey: null,
      imageUrl: 'https://cdn.example.com/uploads/t1/products/second.jpg',
      imageGallery: [
        'https://cdn.example.com/uploads/t1/products/first.jpg',
        'https://cdn.example.com/uploads/t1/products/third.jpg',
      ],
    })

    // Swapping back restores the remembered key for first.jpg
    await page.getByRole('button', { name: 'Set primary: photo 2' }).click()
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageStorageKey: 'uploads/t1/products/first.jpg',
      imageUrl: 'https://cdn.example.com/uploads/t1/products/first.jpg',
      imageGallery: [
        'https://cdn.example.com/uploads/t1/products/second.jpg',
        'https://cdn.example.com/uploads/t1/products/third.jpg',
      ],
    })
  })

  it('removes photos locally without calling /api/storage/delete and promotes gallery[0] when removing primary', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    const onChangeSpy = vi.fn()

    await renderGallery({
      initialValue: {
        imageGallery: ['https://cdn.example.com/p2.jpg', 'https://cdn.example.com/p3.jpg'],
        imageStorageKey: 'uploads/t1/products/p1.jpg',
        imageUrl: 'https://cdn.example.com/p1.jpg',
      },
      onChangeSpy,
    })

    // Remove primary (photo 1) -> promotes p2.jpg
    await page.getByRole('button', { name: 'Remove photo 1' }).click()
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageGallery: ['https://cdn.example.com/p3.jpg'],
      imageStorageKey: null,
      imageUrl: 'https://cdn.example.com/p2.jpg',
    })

    // Remove remaining gallery photo -> only p2.jpg left
    await page.getByRole('button', { name: 'Remove photo 2' }).click()
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageGallery: [],
      imageStorageKey: null,
      imageUrl: 'https://cdn.example.com/p2.jpg',
    })

    // Remove last photo -> null/empty
    await page.getByRole('button', { name: 'Remove photo 1' }).click()
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageGallery: [],
      imageStorageKey: null,
      imageUrl: null,
    })

    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('connects server FieldError #product-media-error and client Alert via aria-describedby', async () => {
    await renderGallery({
      fieldErrors: {
        imageUrl: ['Invalid image URL'],
      },
    })

    const input = page.getByLabelText('Upload product photos')
    const triggerButton = page.getByRole('button', { name: 'Choose photos' })

    await expect.element(input).toHaveAttribute('aria-describedby', 'product-media-error')
    await expect.element(triggerButton).toHaveAttribute('aria-describedby', 'product-media-error')
    expect(document.getElementById('product-media-error')?.textContent).toBe('Invalid image URL')

    await userEvent.upload(input, makeImageFile('bad.gif', 'image/gif'))
    const alert = page.getByRole('alert').filter({ hasText: 'Use PNG, JPG, or WebP images only.' })
    await expect.element(alert).toBeVisible()
    const alertId = (await alert.element()).id
    expect(alertId.length > 0).toBe(true)
    await expect
      .element(triggerButton)
      .toHaveAttribute('aria-describedby', `${alertId} product-media-error`)
  })

  it('reorders photos with ArrowLeft/ArrowRight buttons separated by gap-3, updates primary imageStorageKey, and announces moves', async () => {
    const onChangeSpy = vi.fn()
    await renderGallery({
      initialValue: {
        imageGallery: ['https://cdn.example.com/p2.jpg', 'https://cdn.example.com/p3.jpg'],
        imageStorageKey: 'uploads/t1/products/p1.jpg',
        imageUrl: 'https://cdn.example.com/p1.jpg',
      },
      onChangeSpy,
    })

    const moveFirstEarlier = page.getByRole('button', { name: 'Move photo 1 earlier' })
    const moveFirstLater = page.getByRole('button', { name: 'Move photo 1 later' })
    const moveThirdLater = page.getByRole('button', { name: 'Move photo 3 later' })

    await expect.element(moveFirstEarlier).toBeDisabled()
    await expect.element(moveFirstLater).toBeEnabled()
    await expect.element(moveThirdLater).toBeDisabled()

    const earlierRect = (await moveFirstEarlier.element()).getBoundingClientRect()
    const laterRect = (await moveFirstLater.element()).getBoundingClientRect()
    expect(laterRect.left - earlierRect.right).toBeGreaterThanOrEqual(12)

    // Move photo 1 (primary) later -> photo 2 becomes primary
    await moveFirstLater.click()
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageGallery: ['https://cdn.example.com/p1.jpg', 'https://cdn.example.com/p3.jpg'],
      imageStorageKey: null,
      imageUrl: 'https://cdn.example.com/p2.jpg',
    })
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved photo 1 to position 2 of 3')

    // Move photo 2 (now p1.jpg) back earlier -> restores primary key
    await page.getByRole('button', { name: 'Move photo 2 earlier' }).click()
    expect(onChangeSpy).toHaveBeenLastCalledWith({
      imageGallery: ['https://cdn.example.com/p2.jpg', 'https://cdn.example.com/p3.jpg'],
      imageStorageKey: 'uploads/t1/products/p1.jpg',
      imageUrl: 'https://cdn.example.com/p1.jpg',
    })
    await expect
      .element(page.getByRole('status'))
      .toHaveTextContent('Moved photo 2 to position 1 of 3')
  })

  it('retains keyboard focus across non-boundary and boundary photo moves and supports id locale', async () => {
    await renderGallery({
      initialValue: {
        imageGallery: ['https://cdn.example.com/p2.jpg', 'https://cdn.example.com/p3.jpg'],
        imageStorageKey: 'uploads/t1/products/p1.jpg',
        imageUrl: 'https://cdn.example.com/p1.jpg',
      },
    })

    // Moving photo 3 earlier to index 1 (non-boundary) keeps focus on Move photo 2 earlier
    const moveThirdEarlier = page.getByRole('button', { name: 'Move photo 3 earlier' })
    await moveThirdEarlier.click()
    await expect.element(page.getByRole('button', { name: 'Move photo 2 earlier' })).toHaveFocus()

    // Continuing with Enter moves photo 2 (p3) to index 0 (first boundary) and hands focus to Move photo 1 later
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('button', { name: 'Move photo 1 later' })).toHaveFocus()

    // Moving photo 2 later to index 2 (last boundary) hands focus to Move photo 3 earlier
    const moveSecondLater = page.getByRole('button', { name: 'Move photo 2 later' })
    await moveSecondLater.click()
    await expect.element(page.getByRole('button', { name: 'Move photo 3 earlier' })).toHaveFocus()

    await renderGallery(
      {
        initialValue: {
          imageGallery: ['https://cdn.example.com/p2.jpg'],
          imageStorageKey: null,
          imageUrl: 'https://cdn.example.com/p1.jpg',
        },
      },
      'id',
    )
    await expect.element(page.getByRole('button', { name: 'Geser foto 1 ke depan' })).toBeDisabled()
    await expect
      .element(page.getByRole('button', { name: 'Geser foto 1 ke belakang' }))
      .toBeEnabled()
  })
})
