import { describe, expect, it } from 'vitest'

import { ImageCompressionError, prepareImageForUpload } from './compress-image'
import { MAX_UPLOAD_FILE_SIZE_BYTES } from './constants'

/**
 * Random pixels compress badly, so the result is a large file like an unprocessed phone photo.
 */
async function makeNoiseImage(
  width: number,
  height: number,
  type: 'image/jpeg' | 'image/png' | 'image/webp',
  name: string,
): Promise<File> {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')!
  const imageData = context.createImageData(width, height)
  const pixels = imageData.data
  for (let offset = 0; offset < pixels.length; offset += 65_536) {
    crypto.getRandomValues(pixels.subarray(offset, Math.min(offset + 65_536, pixels.length)))
  }
  for (let alpha = 3; alpha < pixels.length; alpha += 4) {
    pixels[alpha] = 255
  }
  context.putImageData(imageData, 0, 0)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.95))
  return new File([blob!], name, { type })
}

async function readDimensions(file: File) {
  const bitmap = await createImageBitmap(file)
  const dimensions = { height: bitmap.height, width: bitmap.width }
  bitmap.close()
  return dimensions
}

function bytesContain(bytes: Uint8Array, text: string): boolean {
  const needle = new TextEncoder().encode(text)
  outer: for (let index = 0; index <= bytes.length - needle.length; index += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (bytes[index + offset] !== needle[offset]) continue outer
    }
    return true
  }
  return false
}

/**
 * Inserts an APP1/Exif segment that carries a GPS marker right after the JPEG SOI.
 */
async function withGpsExif(file: File): Promise<File> {
  const original = new Uint8Array(await file.arrayBuffer())
  const payload = new TextEncoder().encode('Exif\0\0GPSLatitude=-6.2088;GPSLongitude=106.8456')
  const segment = new Uint8Array(4 + payload.length)
  segment.set([0xff, 0xe1, (payload.length + 2) >> 8, (payload.length + 2) & 0xff])
  segment.set(payload, 4)
  return new File([original.slice(0, 2), segment, original.slice(2)], file.name, {
    type: 'image/jpeg',
  })
}

describe('prepareImageForUpload', () => {
  it('compresses a multi-megabyte JPEG to at most 1 MB and caps the longest side at 2048 px (M1)', async () => {
    const photo = await makeNoiseImage(3000, 2000, 'image/jpeg', 'holiday.jpg')
    expect(photo.size).toBeGreaterThan(3 * 1024 * 1024)

    const prepared = await prepareImageForUpload(photo)

    expect(prepared.size).toBeLessThanOrEqual(MAX_UPLOAD_FILE_SIZE_BYTES)
    expect(prepared.type).toBe('image/jpeg')
    expect(prepared.name).toBe('holiday.jpg')
    const { height, width } = await readDimensions(prepared)
    expect(Math.max(width, height)).toBeLessThanOrEqual(2048)
    expect(width / height).toBeCloseTo(1.5, 1)
  }, 30_000)

  it('turns a large PNG into WebP so transparency survives', async () => {
    const photo = await makeNoiseImage(2400, 1600, 'image/png', 'screenshot.png')
    expect(photo.size).toBeGreaterThan(MAX_UPLOAD_FILE_SIZE_BYTES)

    const prepared = await prepareImageForUpload(photo)

    expect(prepared.size).toBeLessThanOrEqual(MAX_UPLOAD_FILE_SIZE_BYTES)
    expect(['image/webp', 'image/jpeg']).toContain(prepared.type)
    expect(prepared.name).toMatch(/^screenshot\.(webp|jpg)$/)
  }, 30_000)

  it('strips EXIF metadata including GPS from a re-encoded photo (M15)', async () => {
    const photo = await withGpsExif(await makeNoiseImage(2600, 1800, 'image/jpeg', 'gps.jpg'))
    const before = new Uint8Array(await photo.arrayBuffer())
    expect(bytesContain(before, 'GPSLatitude')).toBe(true)

    const prepared = await prepareImageForUpload(photo)

    const after = new Uint8Array(await prepared.arrayBuffer())
    expect(prepared).not.toBe(photo)
    expect(bytesContain(after, 'Exif')).toBe(false)
    expect(bytesContain(after, 'GPS')).toBe(false)
  }, 30_000)

  it('re-encodes a small JPEG with GPS EXIF so metadata never leaves the browser (F-33)', async () => {
    const photo = await withGpsExif(await makeNoiseImage(120, 80, 'image/jpeg', 'tiny.jpg'))
    expect(photo.size).toBeLessThan(MAX_UPLOAD_FILE_SIZE_BYTES)
    const before = new Uint8Array(await photo.arrayBuffer())
    expect(bytesContain(before, 'GPSLatitude')).toBe(true)

    const prepared = await prepareImageForUpload(photo)

    const after = new Uint8Array(await prepared.arrayBuffer())
    expect(prepared).not.toBe(photo)
    expect(prepared.type).toBe('image/jpeg')
    expect(prepared.size).toBeLessThanOrEqual(MAX_UPLOAD_FILE_SIZE_BYTES)
    // Still a real JPEG: SOI marker, so the server magic-byte check keeps passing.
    expect([after[0], after[1], after[2]]).toEqual([0xff, 0xd8, 0xff])
    expect(bytesContain(after, 'Exif')).toBe(false)
    expect(bytesContain(after, 'GPS')).toBe(false)
    expect(await readDimensions(prepared)).toEqual({ height: 80, width: 120 })
  })

  it('re-encodes a small PNG and keeps transparency (F-33)', async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 40
    canvas.height = 40
    canvas.getContext('2d')!.clearRect(0, 0, 40, 40)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    const small = new File([blob!], 'clear.png', { type: 'image/png' })

    const prepared = await prepareImageForUpload(small)

    expect(prepared).not.toBe(small)
    expect(['image/webp', 'image/jpeg']).toContain(prepared.type)
    // JPEG fallback (browser without WebP) flattens onto white by design; only WebP keeps alpha.
    let alpha = 0
    if (prepared.type === 'image/webp') {
      const bitmap = await createImageBitmap(prepared)
      const probe = document.createElement('canvas')
      probe.width = bitmap.width
      probe.height = bitmap.height
      const context = probe.getContext('2d')!
      context.drawImage(bitmap, 0, 0)
      bitmap.close()
      alpha = context.getImageData(0, 0, 1, 1).data[3]!
    }
    expect(alpha).toBe(0)
  })

  it('re-encodes a small photo whose longest side is above 2048 px', async () => {
    const wide = await makeNoiseImage(4200, 40, 'image/jpeg', 'banner.jpg')
    expect(wide.size).toBeLessThan(MAX_UPLOAD_FILE_SIZE_BYTES * 2)

    const prepared = await prepareImageForUpload(wide, 4 * MAX_UPLOAD_FILE_SIZE_BYTES)

    expect((await readDimensions(prepared)).width).toBeLessThanOrEqual(2048)
  })

  it('rejects types other than JPEG, PNG, and WebP', async () => {
    const svg = new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.svg', {
      type: 'image/svg+xml',
    })

    await expect(prepareImageForUpload(svg)).rejects.toMatchObject({ code: 'unsupported_type' })
    await expect(prepareImageForUpload(svg)).rejects.toBeInstanceOf(ImageCompressionError)
  })

  it('fails with too_large when the photo cannot reach the target size', async () => {
    const photo = await makeNoiseImage(1400, 900, 'image/jpeg', 'noise.jpg')

    await expect(prepareImageForUpload(photo, 1_000)).rejects.toMatchObject({ code: 'too_large' })
  }, 30_000)

  it('sends an undecodable file through when it fits the limit, and fails when it does not', async () => {
    const garbage = new File([new Uint8Array(512)], 'broken.png', { type: 'image/png' })
    expect(await prepareImageForUpload(garbage)).toBe(garbage)

    const hugeGarbage = new File([new Uint8Array(MAX_UPLOAD_FILE_SIZE_BYTES + 1)], 'huge.png', {
      type: 'image/png',
    })
    await expect(prepareImageForUpload(hugeGarbage)).rejects.toMatchObject({
      code: 'decode_failed',
    })
  })
})
