import { notFound } from 'next/navigation'

import { StorefrontEditor } from '@/features/editor'
import { getStorefrontEditorDraftData } from '@/features/editor/server'
import { serializeRecord } from '@/features/storefront'
import { getPlatformRequestLocale } from '@/lib/i18n/server'

export default async function StorefrontEditorPage() {
  const [draftData, platformLocale] = await Promise.all([
    getStorefrontEditorDraftData(),
    getPlatformRequestLocale(),
  ])
  if (!draftData) {
    notFound()
  }

  const { categories, config, tenant } = draftData

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <StorefrontEditor.Root
        categories={serializeRecord(categories)}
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
