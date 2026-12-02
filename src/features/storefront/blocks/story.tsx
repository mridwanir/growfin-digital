import type { StorefrontStoryLabels } from '../i18n'
import type { StorefrontBlock, StoryContent } from '../types'
import type { Tenant } from '@/db/schema/auth'
import type { BrandingContent } from '@/db/schema/storefront'

import { cn } from 'cn'
import { ArrowRight } from 'lucide-react'

import { DEFAULT_STORY_LABELS } from '../i18n'

export interface StoryBlockProps {
  block: StorefrontBlock<StoryContent>
  tenant: Tenant
  labels?: Partial<StorefrontStoryLabels>
  className?: string
}

export function StoryBlock({ block, tenant, labels, className }: StoryBlockProps) {
  const resolvedLabels = { ...DEFAULT_STORY_LABELS, ...labels }
  const branding =
    'brandingContent' in tenant && tenant.brandingContent
      ? (tenant.brandingContent as BrandingContent)
      : {}

  const eyebrow = block.content?.eyebrow?.trim() || resolvedLabels.defaultEyebrow
  const title = block.content?.title?.trim() || resolvedLabels.defaultTitle
  const body = block.content?.body?.trim() || branding.tagline || ''
  const ctaLabel = block.content?.ctaLabel?.trim() || ''
  const ctaHref = block.content?.ctaHref?.trim() || '#catalog'

  return (
    <section
      className={cn('bg-(--rc-espresso,#110D0A) py-16 font-sans text-white md:py-24', className)}
      data-block-id={block.id}
      data-slot="storefront-story"
      id="story"
    >
      <div className="mx-auto max-w-3xl px-6 text-center">
        {eyebrow && (
          <span className="mb-3 inline-block text-xs font-semibold tracking-widest text-(--storefront-accent-hover,#D4A37D) uppercase">
            {eyebrow}
          </span>
        )}
        <h2 className="font-heading text-3xl leading-snug font-bold text-(--storefront-accent-hover,#D4A37D) md:text-4xl lg:text-5xl">
          {title}
        </h2>
        {body && (
          <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/70">{body}</p>
        )}
        {ctaLabel && (
          <div className="mt-8">
            <a
              className="inline-flex items-center gap-2 rounded-full border border-(--rc-border-dark,#2A221C) bg-(--rc-input-dark,#1E1915) px-6 py-2.5 text-sm font-semibold text-(--storefront-accent-hover,#D4A37D) transition-colors hover:border-(--storefront-accent-hover,#D4A37D) hover:text-white"
              href={ctaHref}
            >
              <span>{ctaLabel}</span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </a>
          </div>
        )}
      </div>
    </section>
  )
}
