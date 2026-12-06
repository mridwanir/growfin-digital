import { describe, expect, it } from 'vitest'

import { createTestLocaleTranslator } from '@/lib/i18n/__fixtures__/messages'

import { buildSaveDraftSchema } from './schemas'

describe('buildSaveDraftSchema', () => {
  it('defaults empty or omitted payloads and applies canonical StorefrontBlock content defaults', () => {
    const schema = buildSaveDraftSchema(createTestLocaleTranslator('id', 'common'))

    expect(schema.parse(undefined)).toEqual({})
    expect(schema.parse({})).toEqual({})

    const parsed = schema.parse({
      blocks: [
        {
          id: 'blk-hero',
          type: 'hero',
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
      ],
      theme: {
        fbType: 'DINE_IN',
        themeColor: '#10b981',
      },
    })

    expect(parsed).toEqual({
      blocks: [
        {
          id: 'blk-hero',
          type: 'hero',
          content: {},
          isVisible: true,
          region: 'sections',
          sortOrder: 1,
        },
      ],
      theme: {
        fbType: 'DINE_IN',
        themeColor: '#10b981',
      },
    })
  })

  it('returns Indonesian validation messages for invalid block and theme fields and rejects legacy section types', () => {
    const schema = buildSaveDraftSchema(createTestLocaleTranslator('id', 'common'))

    const parsed = schema.safeParse({
      blocks: [
        {
          id: '',
          type: 'hero',
          content: 'bad-content',
          isVisible: 'not-a-boolean',
          region: 'sidebar',
          sortOrder: 'not-a-number',
        },
        {
          id: 'blk-legacy',
          type: 'catalog',
          content: {},
          isVisible: true,
          region: 'sections',
          sortOrder: 2,
        },
      ],
      theme: {
        fbType: 'INVALID',
        themeColor: 123,
      },
    })

    expect(parsed.success).toBe(false)
    if (parsed.success) {
      throw new Error('Expected invalid Indonesian draft payload to fail')
    }
    const messagesByPath = new Map(
      parsed.error.issues.map(issue => [issue.path.join('.'), issue.message]),
    )
    expect(messagesByPath.get('blocks.0.id')).toBe('Wajib diisi')
    expect(messagesByPath.get('blocks.0.content')).toBe(
      'Tipe data tidak sesuai (diharapkan object)',
    )
    expect(messagesByPath.get('blocks.0.isVisible')).toBe(
      'Tipe data tidak sesuai (diharapkan boolean)',
    )
    expect(messagesByPath.get('blocks.0.region')).toBe('Pilihan tidak valid')
    expect(messagesByPath.get('blocks.0.sortOrder')).toBe(
      'Tipe data tidak sesuai (diharapkan number)',
    )
    expect(messagesByPath.get('blocks.1.type')).toBe('Input tidak valid')
    expect(messagesByPath.get('theme.fbType')).toBe('Pilihan tidak valid')
    expect(messagesByPath.get('theme.themeColor')).toBe(
      'Tipe data tidak sesuai (diharapkan string)',
    )
  })

  it('returns English validation messages for invalid block and theme fields', () => {
    const schema = buildSaveDraftSchema(createTestLocaleTranslator('en', 'common'))

    const parsed = schema.safeParse({
      theme: 'not-an-object',
      blocks: [
        {
          id: 42,
          type: 'hero',
          isVisible: 'not-a-boolean',
          region: 'sections',
          sortOrder: 1.5,
        },
        {
          id: 'blk-newsletter',
          type: 'newsletter_signup',
          isVisible: true,
          region: 'footer',
          sortOrder: 2,
        },
      ],
    })

    expect(parsed.success).toBe(false)
    if (parsed.success) {
      throw new Error('Expected invalid English draft payload to fail')
    }
    const messagesByPath = new Map(
      parsed.error.issues.map(issue => [issue.path.join('.'), issue.message]),
    )
    expect(messagesByPath.get('blocks.0.id')).toBe('Invalid value type (expected string)')
    expect(messagesByPath.get('blocks.0.isVisible')).toBe('Invalid value type (expected boolean)')
    expect(messagesByPath.get('blocks.0.sortOrder')).toBe('Invalid value type (expected int)')
    expect(messagesByPath.get('blocks.1.type')).toBe('Invalid input')
    expect(messagesByPath.get('theme')).toBe('Invalid value type (expected object)')
  })
})
