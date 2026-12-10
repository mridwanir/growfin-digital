import { describe, expect, it } from 'vitest'

import { detectImageMimeType, extensionForMimeType } from './image-signature'

const bytes = (...values: number[]) => new Uint8Array(values)
const ascii = (value: string) => new TextEncoder().encode(value)

describe('detectImageMimeType (M3)', () => {
  it('detects JPEG, PNG, and WebP from their magic bytes', () => {
    expect(detectImageMimeType(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg')
    expect(detectImageMimeType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe(
      'image/png',
    )
    expect(
      detectImageMimeType(
        new Uint8Array([...ascii('RIFF'), 0x24, 0, 0, 0, ...ascii('WEBP'), ...ascii('VP8 ')]),
      ),
    ).toBe('image/webp')
  })

  it('rejects SVG, GIF, HTML, RIFF containers that are not WebP, and short input', () => {
    expect(detectImageMimeType(ascii('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(detectImageMimeType(ascii('<?xml version="1.0"?><svg/>'))).toBeNull()
    expect(detectImageMimeType(ascii('GIF89a'))).toBeNull()
    expect(detectImageMimeType(ascii('<html></html>'))).toBeNull()
    expect(
      detectImageMimeType(new Uint8Array([...ascii('RIFF'), 0, 0, 0, 0, ...ascii('WAVE')])),
    ).toBeNull()
    expect(detectImageMimeType(bytes(0x89, 0x50))).toBeNull()
    expect(detectImageMimeType(new Uint8Array())).toBeNull()
  })

  it('maps each allowed type to a file extension', () => {
    expect(extensionForMimeType('image/jpeg')).toBe('jpg')
    expect(extensionForMimeType('image/png')).toBe('png')
    expect(extensionForMimeType('image/webp')).toBe('webp')
  })
})
