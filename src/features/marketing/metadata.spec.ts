import { describe, expect, it, vi } from 'vitest'

import { DEFAULT_BASE_DOMAIN } from '@/lib/config/routing'
import { env } from '@/lib/env'

import { buildMarketingMetadata } from './metadata'

vi.mock('server-only', () => ({}))
describe('buildMarketingMetadata', () => {
  const expectedBaseUrl = `https://${env.NEXT_PUBLIC_BASE_DOMAIN || DEFAULT_BASE_DOMAIN}`

  it('emits unprefixed Indonesian metadata, canonical, and bidirectional hreflang for home', () => {
    const metadata = buildMarketingMetadata('id')

    expect(metadata.metadataBase?.toString()).toBe(`${expectedBaseUrl}/`)
    expect(metadata.title).toBe('MeracikWeb — Platform Website & Katalog WhatsApp UMKM')
    expect(metadata.description).toBe(
      'Buat dan pratinjau draf katalog bisnis Anda gratis dengan variasi harga dan pemesanan langsung ke WhatsApp, lalu pilih paket seumur hidup untuk publikasi di MeracikWeb.',
    )
    expect(metadata.description).not.toMatch(/mulai gratis|gratis selamanya/i)
    expect(metadata.openGraph?.locale).toBe('id_ID')
    expect(metadata.openGraph?.alternateLocale).toEqual(['en_US'])
    expect(metadata.alternates?.canonical).toBe('/')
    expect(metadata.alternates?.languages).toEqual({
      id: '/',
      en: '/en',
      'x-default': '/',
    })
  })

  it('emits English metadata, self-referencing /en canonical, and bidirectional hreflang for home', () => {
    const metadata = buildMarketingMetadata('en', '')

    expect(metadata.title).toBe('MeracikWeb — Storefront & WhatsApp Catalog Platform')
    expect(metadata.description).toBe(
      'Build and preview your draft catalog free with product variants and direct WhatsApp ordering, then choose a lifetime plan to publish on MeracikWeb.',
    )
    expect(metadata.description).not.toMatch(/start free|free forever/i)
    expect(metadata.openGraph?.locale).toBe('en_US')
    expect(metadata.openGraph?.alternateLocale).toEqual(['id_ID'])
    expect(metadata.alternates?.canonical).toBe('/en')
    expect(metadata.alternates?.languages).toEqual({
      id: '/',
      en: '/en',
      'x-default': '/',
    })
  })

  it.each([
    {
      enTitle: 'Help & Documentation | MeracikWeb',
      idTitle: 'Bantuan & Dokumentasi | MeracikWeb',
      segment: 'help' as const,
    },
    {
      enTitle: 'Terms of Service | MeracikWeb',
      idTitle: 'Syarat & Ketentuan | MeracikWeb',
      segment: 'terms' as const,
    },
    {
      enTitle: 'Privacy Policy | MeracikWeb',
      idTitle: 'Kebijakan Privasi | MeracikWeb',
      segment: 'privacy' as const,
    },
  ])(
    'emits localized metadata and canonical/hreflang links for /$segment in id and en',
    ({ enTitle, idTitle, segment }) => {
      const idMeta = buildMarketingMetadata('id', segment)
      expect(idMeta.title).toBe(idTitle)
      expect(idMeta.openGraph?.locale).toBe('id_ID')
      expect(idMeta.openGraph?.alternateLocale).toEqual(['en_US'])
      expect(idMeta.alternates?.canonical).toBe(`/${segment}`)
      expect(idMeta.alternates?.languages).toEqual({
        id: `/${segment}`,
        en: `/en/${segment}`,
        'x-default': `/${segment}`,
      })

      const enMeta = buildMarketingMetadata('en', segment)
      expect(enMeta.title).toBe(enTitle)
      expect(enMeta.openGraph?.locale).toBe('en_US')
      expect(enMeta.openGraph?.alternateLocale).toEqual(['id_ID'])
      expect(enMeta.alternates?.canonical).toBe(`/en/${segment}`)
      expect(enMeta.alternates?.languages).toEqual({
        id: `/${segment}`,
        en: `/en/${segment}`,
        'x-default': `/${segment}`,
      })
    },
  )
})
