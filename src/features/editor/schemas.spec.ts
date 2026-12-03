import { describe, expect, it, vi } from 'vitest'

import { createLocaleTranslator } from '@/lib/i18n/messages'

import { buildSaveDraftSchema } from './schemas'

vi.mock('server-only', () => ({}))

describe('buildSaveDraftSchema', () => {
  it('defaults empty or omitted payloads and applies raw section defaults', () => {
    const schema = buildSaveDraftSchema(createLocaleTranslator('id', 'common'))

    expect(schema.parse(undefined)).toEqual({})
    expect(schema.parse({})).toEqual({})

    const parsed = schema.parse({
      sections: [
        {
          id: 'blk-hero',
          type: 'hero',
          sortOrder: 1,
        },
      ],
      theme: {
        fbType: 'DINE_IN',
        themeColor: '#10b981',
      },
    })

    expect(parsed).toEqual({
      sections: [
        {
          id: 'blk-hero',
          type: 'hero',
          content: {},
          isVisible: true,
          sortOrder: 1,
        },
      ],
      theme: {
        fbType: 'DINE_IN',
        themeColor: '#10b981',
      },
    })
  })

  it('returns Indonesian validation messages for invalid section and theme fields', () => {
    const schema = buildSaveDraftSchema(createLocaleTranslator('id', 'common'))

    const parsed = schema.safeParse({
      sections: [
        {
          id: '',
          type: 'newsletter_signup',
          content: 'bad-content',
          isVisible: 'not-a-boolean',
          region: 'sidebar',
          sortOrder: 'not-a-number',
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
    expect(messagesByPath.get('sections.0.id')).toBe('Wajib diisi')
    expect(messagesByPath.get('sections.0.type')).toBe('Input tidak valid')
    expect(messagesByPath.get('sections.0.content')).toBe(
      'Tipe data tidak sesuai (diharapkan record)',
    )
    expect(messagesByPath.get('sections.0.isVisible')).toBe(
      'Tipe data tidak sesuai (diharapkan boolean)',
    )
    expect(messagesByPath.get('sections.0.region')).toBe('Pilihan tidak valid')
    expect(messagesByPath.get('sections.0.sortOrder')).toBe(
      'Tipe data tidak sesuai (diharapkan number)',
    )
    expect(messagesByPath.get('theme.fbType')).toBe('Pilihan tidak valid')
    expect(messagesByPath.get('theme.themeColor')).toBe(
      'Tipe data tidak sesuai (diharapkan string)',
    )
  })

  it('returns English validation messages for invalid section and theme fields', () => {
    const schema = buildSaveDraftSchema(createLocaleTranslator('en', 'common'))

    const parsed = schema.safeParse({
      theme: 'not-an-object',
      sections: [
        {
          id: 42,
          type: 'newsletter_signup',
          isVisible: 'not-a-boolean',
          sortOrder: 1.5,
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
    expect(messagesByPath.get('sections.0.id')).toBe('Invalid value type (expected string)')
    expect(messagesByPath.get('sections.0.type')).toBe('Invalid input')
    expect(messagesByPath.get('sections.0.isVisible')).toBe('Invalid value type (expected boolean)')
    expect(messagesByPath.get('sections.0.sortOrder')).toBe('Invalid value type (expected int)')
    expect(messagesByPath.get('theme')).toBe('Invalid value type (expected object)')
  })
})
