'use client'

import type { VariantProps } from 'class-variance-authority'

import { Toggle as TogglePrimitive } from '@base-ui/react/toggle'
import { cva } from 'class-variance-authority'
import { cn } from 'cn'

const toggleVariants = cva(
  "group/toggle text-primary hover:bg-sunken hover:text-primary focus-visible:outline-focus aria-invalid:border-danger-solid aria-pressed:bg-accent-subtle aria-pressed:text-accent-text data-pressed:bg-accent-subtle data-pressed:text-accent-text inline-flex items-center justify-center gap-1 rounded-lg text-sm font-medium whitespace-nowrap transition-all focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    defaultVariants: {
      size: 'default',
      variant: 'default',
    },
    variants: {
      size: {
        lg: 'h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
        sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        default:
          'h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2',
      },
      variant: {
        default: 'bg-transparent',
        outline: 'border-control bg-card hover:bg-card-hover hover:border-control-hover border',
      },
    },
  },
)

function Toggle({
  className,
  variant = 'default',
  size = 'default',
  ...props
}: TogglePrimitive.Props & VariantProps<typeof toggleVariants>) {
  return (
    <TogglePrimitive
      className={cn(toggleVariants({ className, size, variant }))}
      data-slot="toggle"
      {...props}
    />
  )
}

// oxlint-disable-next-line react/only-export-components -- shadcn UI component exports cva variants alongside component
export { Toggle, toggleVariants }
