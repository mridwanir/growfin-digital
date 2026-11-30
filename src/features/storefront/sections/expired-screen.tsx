import type { StorefrontExpiredLabels } from '../i18n'

import { ArrowRight, RefreshCw, ShieldCheck, Store } from 'lucide-react'
import Link from 'next/link'

import { siteConfig } from '@/lib/site-config'

import { DEFAULT_EXPIRED_LABELS, formatChromeTemplate } from '../i18n'

export interface ExpiredSiteScreenProps {
  businessName?: string
  labels?: Partial<StorefrontExpiredLabels>
}

export function ExpiredSiteScreen({ businessName, labels }: ExpiredSiteScreenProps) {
  const resolvedLabels = { ...DEFAULT_EXPIRED_LABELS, ...labels }
  const displayTitle = businessName || resolvedLabels.fallbackBusinessName
  const supportWa = siteConfig.contact.whatsappNumber
  const supportGreeting = formatChromeTemplate(resolvedLabels.supportWhatsAppGreeting, {
    businessName: displayTitle,
  })
  return (
    <div className="bg-page text-primary selection:bg-accent-solid selection:text-on-accent flex min-h-screen flex-col items-center justify-center p-4">
      {/* Background radial glow */}
      <div
        className="pointer-events-none fixed inset-0 opacity-30"
        style={{
          background:
            'radial-gradient(circle at 50% 40%, color-mix(in oklch, var(--color-accent-solid) 15%, transparent) 0%, transparent 60%)',
        }}
      />

      <div className="border-subtle bg-card shadow-floating relative z-10 w-full max-w-md rounded-3xl border p-8 text-center sm:p-10">
        {/* Icon Header */}
        <div className="border-accent-border bg-accent-subtle text-accent-text mx-auto mb-6 flex size-16 items-center justify-center rounded-2xl border shadow-inner">
          <RefreshCw className="text-accent-text size-8" />
        </div>

        {/* Business Title Badge */}
        <div className="border-subtle bg-sunken text-secondary mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold">
          <Store className="text-accent-text size-3.5" />
          <span>{displayTitle}</span>
        </div>

        <h1 className="text-primary mb-4 text-xl leading-snug font-black sm:text-2xl">
          {resolvedLabels.heading}
        </h1>

        {/* Visitor Message */}
        <p className="text-secondary mb-8 text-sm leading-relaxed">
          {formatChromeTemplate(resolvedLabels.description, { businessName: displayTitle })}
        </p>

        {/* Action Button */}
        <div className="flex flex-col gap-3">
          <Link
            className="bg-accent-solid text-on-accent hover:bg-accent-solid-hover shadow-floating flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-black transition-all active:scale-95"
            href="/dashboard"
          >
            <span>{resolvedLabels.dashboardCta}</span>
            <ArrowRight className="size-4" />
          </Link>

          <a
            className="border-control text-secondary hover:bg-sunken hover:text-primary flex w-full items-center justify-center gap-2 rounded-xl border bg-transparent px-4 py-2.5 text-xs font-bold transition-all"
            href={`https://wa.me/${supportWa}?text=${encodeURIComponent(supportGreeting)}`}
            rel="noreferrer"
            target="_blank"
          >
            <span>{resolvedLabels.supportCta}</span>
          </a>
        </div>

        {/* Footer info */}
        <div className="border-separator text-secondary mt-8 flex items-center justify-center gap-1.5 border-t pt-6 text-[11px]">
          <ShieldCheck className="text-accent-text size-3.5" />
          <span>{resolvedLabels.footerBrand}</span>
        </div>
      </div>
    </div>
  )
}
