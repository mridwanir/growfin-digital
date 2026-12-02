import type { StorefrontReviewsLabels } from '../i18n'
import type { ReviewsBlockContent, SerializedTestimonial, StorefrontBlock } from '../types'
import type { Tenant } from '@/db/schema/auth'

import { cn } from 'cn'
import { ExternalLink, MessageSquareQuote } from 'lucide-react'

import { DEFAULT_REVIEWS_LABELS } from '../i18n'

export interface ReviewsBlockProps {
  block: StorefrontBlock<ReviewsBlockContent>
  tenant: Tenant
  labels?: Partial<StorefrontReviewsLabels>
  className?: string
}

function normalizeTestimonials(raw: unknown): SerializedTestimonial[] {
  if (!Array.isArray(raw)) {
    return []
  }

  return raw
    .filter(
      (item): item is Record<string, unknown> =>
        typeof item === 'object' && item !== null && !Array.isArray(item),
    )
    .map(item => ({
      authorName: typeof item.authorName === 'string' ? item.authorName.trim() : '',
      quote: typeof item.quote === 'string' ? item.quote.trim() : '',
      roleOrSource:
        typeof item.roleOrSource === 'string' && item.roleOrSource.trim().length > 0
          ? item.roleOrSource.trim()
          : undefined,
    }))
    .filter(item => item.quote.length > 0)
}

export function ReviewsBlock({ block, tenant, labels, className }: ReviewsBlockProps) {
  const resolvedLabels = { ...DEFAULT_REVIEWS_LABELS, ...labels }

  const title = block.content?.title?.trim() || resolvedLabels.defaultTitle
  const description = block.content?.description?.trim() || resolvedLabels.defaultDescription
  const testimonials = normalizeTestimonials(block.content?.testimonials)
  const googleMapsUrl = block.content?.googleMapsUrl?.trim() || tenant.googleMapsUrl || null

  return (
    <section
      data-block-id={block.id}
      data-slot="storefront-reviews"
      id="reviews"
      className={cn(
        'border-t border-(--rc-border,#E8E1D7) bg-(--rc-ivory,#FBF8F3) py-12 font-sans text-(--rc-espresso,#110D0A) md:py-16',
        className,
      )}
    >
      <div className="mx-auto max-w-7xl px-6">
        <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-widest text-(--rc-muted,#6E655D) uppercase">
              <MessageSquareQuote aria-hidden="true" className="size-3.5" />
              <span>{resolvedLabels.badge}</span>
            </div>
            <h2 className="font-heading mt-2 text-2xl font-bold text-(--rc-espresso,#110D0A) md:text-3xl">
              {title}
            </h2>
            {description && (
              <p className="mt-2 max-w-2xl text-sm text-(--rc-muted,#6E655D)">{description}</p>
            )}
          </div>

          {googleMapsUrl && (
            <a
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-(--rc-border,#E8E1D7) bg-white px-4 py-2 text-xs font-semibold text-(--rc-espresso,#110D0A) transition-colors hover:border-(--rc-espresso,#110D0A)"
              href={googleMapsUrl}
              rel="noopener noreferrer"
              target="_blank"
            >
              <span>{resolvedLabels.googleMapsLink}</span>
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </a>
          )}
        </div>

        {testimonials.length > 0 ? (
          <div className="mt-8 divide-y divide-(--rc-border,#E8E1D7) rounded-2xl border border-(--rc-border,#E8E1D7) bg-white">
            {testimonials.map(testimonial => {
              const author = testimonial.authorName || resolvedLabels.defaultCustomerName
              return (
                <article
                  key={`${author}-${testimonial.roleOrSource ?? ''}-${testimonial.quote.slice(0, 32)}`}
                  className="px-6 py-5"
                  data-slot="review-card"
                >
                  <p className="text-sm leading-relaxed text-(--rc-espresso,#110D0A)/85">
                    &ldquo;{testimonial.quote}&rdquo;
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-heading font-semibold text-(--rc-espresso,#110D0A)">
                      {author}
                    </span>
                    {testimonial.roleOrSource && (
                      <span className="text-(--rc-muted,#6E655D)">{testimonial.roleOrSource}</span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        ) : !googleMapsUrl ? (
          <p className="mt-6 text-sm text-(--rc-muted,#6E655D)">{resolvedLabels.emptyMessage}</p>
        ) : null}
      </div>
    </section>
  )
}
