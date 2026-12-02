import type { StorefrontWhatsAppButtonLabels } from '../i18n'
import type { StorefrontBlock, WhatsAppButtonContent } from '../types'
import type { Tenant } from '@/db/schema/auth'

import { cn } from 'cn'
import { MessageCircle } from 'lucide-react'

import { DEFAULT_WHATSAPP_BUTTON_LABELS, formatChromeTemplate } from '../i18n'
import { resolveTenantWhatsAppNumber } from '../utils/whatsapp-client'

export interface WhatsAppButtonBlockProps {
  block: StorefrontBlock<WhatsAppButtonContent>
  tenant: Tenant
  labels?: Partial<StorefrontWhatsAppButtonLabels>
  className?: string
}

export function WhatsAppButtonBlock({
  block,
  tenant,
  labels,
  className,
}: WhatsAppButtonBlockProps) {
  const waNumber = resolveTenantWhatsAppNumber(tenant)
  if (!waNumber) {
    return null
  }

  const resolvedLabels = { ...DEFAULT_WHATSAPP_BUTTON_LABELS, ...labels }
  const label = block.content?.label?.trim() || resolvedLabels.defaultLabel
  const prefill =
    block.content?.prefillMessage?.trim() ||
    formatChromeTemplate(resolvedLabels.defaultGreeting, { name: tenant.name })
  const href = `https://wa.me/${waNumber}?text=${encodeURIComponent(prefill)}`

  return (
    <a
      aria-label={label}
      data-block-id={block.id}
      data-slot="whatsapp-button"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
      className={cn(
        'fixed right-5 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 inline-flex items-center gap-2 rounded-full bg-emerald-600 px-4 py-2.5 font-sans text-xs font-semibold text-white shadow-lg transition-colors hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600',
        className,
      )}
    >
      <MessageCircle aria-hidden="true" className="size-4" />
      <span>{label}</span>
    </a>
  )
}
