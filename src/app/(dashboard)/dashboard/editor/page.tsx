import { getLocale } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { StorefrontEditor } from '@/features/editor'
import { getStorefrontEditorDraftData } from '@/features/editor/server'
import { serializeRecord } from '@/features/storefront'
import { resolveSupportedLocale } from '@/lib/i18n/locales'

export default async function StorefrontEditorPage() {
  const [draftData, rawLocale] = await Promise.all([getStorefrontEditorDraftData(), getLocale()])
  if (!draftData) {
    notFound()
  }

  const { config, tenant } = draftData
  const platformLocale = resolveSupportedLocale(rawLocale)

  return (
    <div className="-m-4 flex h-[calc(100vh-4rem)] flex-col overflow-hidden md:-m-6">
      <StorefrontEditor.Root
        className="flex h-full flex-col"
        initialConfig={serializeRecord(config)}
        locale={platformLocale}
        tenant={serializeRecord(tenant)}
      >
        <StorefrontEditor.Toolbar />
        <div className="flex flex-1 overflow-hidden">
          <StorefrontEditor.Sidebar />
          <StorefrontEditor.Canvas />
          <StorefrontEditor.Inspector />
        </div>
      </StorefrontEditor.Root>
    </div>
  )
}
