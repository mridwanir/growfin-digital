'use client'

import type { AppLocale } from '@/lib/i18n/locales'
import type { LocaleTranslator, StrictAppMessages } from '@/lib/i18n/messages'

import { useMessages } from 'next-intl'
import { useMemo } from 'react'
import { createTranslator } from 'use-intl/core'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import enEditor from '@/lib/i18n/messages/en/editor.json'
import idEditor from '@/lib/i18n/messages/id/editor.json'

type EditorMessages = StrictAppMessages['editor']
type DeepString<T> = {
  [K in keyof T]: T[K] extends Record<string, unknown> ? DeepString<T[K]> : string
}

const validatedEnEditor: DeepString<EditorMessages> = enEditor
const enEditorMessages = validatedEnEditor as EditorMessages

function useOptionalEditorContextMessages(): EditorMessages | null {
  try {
    // oxlint-disable-next-line react-hooks/rules-of-hooks -- useMessages calls useContext unconditionally before throwing when NextIntlClientProvider is absent
    const messages = useMessages()
    if (
      typeof messages === 'object' &&
      messages !== null &&
      'editor' in messages &&
      typeof messages.editor === 'object' &&
      messages.editor !== null
    ) {
      return messages.editor as EditorMessages
    }
    return null
  } catch {
    return null
  }
}

export function useEditorTranslator(
  locale?: AppLocale | string | null,
): LocaleTranslator<'editor'> {
  const resolvedLocale = resolveSupportedLocale(locale)
  const contextEditorMessages = useOptionalEditorContextMessages()

  return useMemo(() => {
    const editorMessages: EditorMessages =
      contextEditorMessages ?? (resolvedLocale === 'id' ? idEditor : enEditorMessages)
    const translator = createTranslator({
      locale: resolvedLocale,
      messages: { editor: editorMessages } as StrictAppMessages,
      namespace: 'editor',
    })
    return Object.assign(translator, { __namespace: 'editor' as const })
  }, [contextEditorMessages, resolvedLocale])
}
