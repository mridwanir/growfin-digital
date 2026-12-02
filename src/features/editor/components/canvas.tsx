/* oxlint-disable react/iframe-missing-sandbox -- preview iframe requires scripts and same-origin messaging */
'use client'

import type { ViewportMode } from './context'

import { cn } from 'cn'

import { resolveSupportedLocale } from '@/lib/i18n/locales'
import { createLocaleTranslator } from '@/lib/i18n/messages'

import { useStorefrontEditor } from './context'

interface ViewportConfiguration {
  containerClass: string
  labelKey: 'toolbar.viewport.desktopLabel' | 'toolbar.viewport.mobileLabel'
}

const VIEWPORT_CONFIG: Record<ViewportMode, ViewportConfiguration> = {
  desktop: {
    containerClass: 'w-full max-w-full h-full',
    labelKey: 'toolbar.viewport.desktopLabel',
  },
  mobile: {
    containerClass: 'w-full max-w-[375px] h-[780px] max-h-full',
    labelKey: 'toolbar.viewport.mobileLabel',
  },
}

export interface StorefrontEditorCanvasProps {
  className?: string
}

export function StorefrontEditorCanvas({ className }: StorefrontEditorCanvasProps) {
  const {
    activeViewport,
    dispatchPreviewSelectBlock,
    dispatchPreviewUpdate,
    iframeRef,
    locale,
    tenant,
  } = useStorefrontEditor()
  const t = createLocaleTranslator(resolveSupportedLocale(locale), 'editor')
  const currentViewport = VIEWPORT_CONFIG[activeViewport]

  return (
    <main
      aria-label="Storefront preview canvas"
      data-slot="storefront-editor-canvas"
      className={cn(
        'bg-sunken flex flex-1 items-center justify-center overflow-auto p-4 md:p-6',
        className,
      )}
    >
      <div
        data-testid="canvas-device-frame"
        data-viewport={activeViewport}
        className={cn(
          'bg-card border-subtle relative m-auto flex flex-col overflow-hidden rounded-xl border shadow-sm transition-all duration-300 ease-in-out',
          currentViewport.containerClass,
        )}
      >
        <div className="border-separator bg-sunken text-secondary flex h-7 shrink-0 items-center justify-between border-b px-3 text-[11px] select-none">
          <span className="truncate font-mono">/preview/{tenant.slug}</span>
          <span className="font-medium" data-testid="canvas-viewport-label">
            {t(currentViewport.labelKey)}
          </span>
        </div>
        <iframe
          ref={iframeRef}
          className="bg-card size-full border-0"
          sandbox="allow-scripts allow-same-origin allow-forms"
          src={`/preview/${tenant.slug}`}
          title="Storefront Preview"
          onLoad={() => {
            dispatchPreviewUpdate()
            dispatchPreviewSelectBlock()
          }}
        />
      </div>
    </main>
  )
}
