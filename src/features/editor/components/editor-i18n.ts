'use client'

import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator, StrictAppMessages } from '@/lib/i18n/messages'

import { useMessages } from 'next-intl'
import { useMemo } from 'react'
import { createTranslator } from 'use-intl/core'

import { resolveSupportedLocale } from '@/lib/i18n/locales'

type EditorMessages = StrictAppMessages['editor']

export function useEditorTranslator(
  locale?: AppLocale | string | null,
): LocaleTranslator<'editor'> {
  const resolvedLocale = resolveSupportedLocale(locale)
  const messages = useMessages() as Partial<StrictAppMessages>

  return useMemo(() => {
    const editorMessages = messages.editor as EditorMessages
    const translator = createTranslator({
      locale: resolvedLocale,
      messages: { editor: editorMessages } as StrictAppMessages,
      namespace: 'editor',
    })
    return Object.assign(translator, { __namespace: 'editor' as const })
  }, [messages.editor, resolvedLocale])
}
