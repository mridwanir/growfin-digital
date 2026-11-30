import type { VariantProps } from 'class-variance-authority'

import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cva } from 'class-variance-authority'
import { cn } from 'cn'

const badgeVariants = cva(
  'group/badge focus-visible:outline-focus inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border font-sans font-medium whitespace-nowrap tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 [&>svg]:pointer-events-none',
  {
    defaultVariants: {
      size: 'md',
      tone: 'neutral',
    },
    variants: {
      size: {
        md: 'text-caption h-[26px] px-2.5 [&>svg]:size-3.5',
        sm: 'text-caption h-[22px] px-2 [&>svg]:size-3',
      },
      tone: {
        accent: 'bg-accent-subtle text-accent-text border-accent-border',
        danger: 'bg-danger-subtle text-danger-text border-danger-border',
        info: 'bg-info-subtle text-info-text border-info-border',
        neutral: 'bg-sunken text-secondary border-subtle',
        spark: 'bg-spark-subtle text-spark-text border-spark-border',
        success: 'bg-success-subtle text-success-text border-success-border',
        warning: 'bg-warning-subtle text-warning-text border-warning-border',
      },
    },
  },
)

type LegacyBadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline' | 'ghost' | 'link'

type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>

const legacyVariantToTone: Record<LegacyBadgeVariant, BadgeTone> = {
  default: 'accent',
  destructive: 'danger',
  ghost: 'neutral',
  link: 'neutral',
  outline: 'neutral',
  secondary: 'neutral',
}

function Badge({
  className,
  size = 'md',
  tone,
  variant,
  render,
  ...props
}: useRender.ComponentProps<'span'> &
  VariantProps<typeof badgeVariants> & {
    /**
     * Transitional legacy prop mapped to `tone` until #89/#90 remove all callers.
     */
    variant?: LegacyBadgeVariant
  }) {
  const resolvedTone: BadgeTone = tone ?? (variant ? legacyVariantToTone[variant] : 'neutral')

  return useRender({
    defaultTagName: 'span',
    render,
    props: mergeProps<'span'>(
      {
        className: cn(
          badgeVariants({ size, tone: resolvedTone }),
          // oxlint-disable-next-line tailwindcss/no-unknown-classes -- transitional class for editor.spec.tsx until #89/#90
          variant === 'destructive' && 'destructive',
          className,
        ),
      },
      props,
    ),
    state: {
      size,
      slot: 'badge',
      tone: resolvedTone,
    },
  })
}

// oxlint-disable-next-line react/only-export-components -- shadcn UI component exports cva variants alongside component
export { Badge, badgeVariants }
