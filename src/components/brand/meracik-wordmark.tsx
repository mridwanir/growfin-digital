import type { VariantProps } from 'class-variance-authority'
import type { HTMLAttributes } from 'react'

import { cva } from 'class-variance-authority'

import { cn } from '@/lib/utils'

const wordmarkVariants = cva(
  'font-heading text-primary inline-flex items-baseline font-semibold tracking-[-0.01em] select-none',
  {
    defaultVariants: {
      size: 'md',
    },
    variants: {
      size: {
        lg: 'text-2xl',
        md: 'text-xl',
        sm: 'text-base',
        xl: 'text-3xl',
      },
    },
  },
)

export interface MeracikWordmarkProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof wordmarkVariants> {}

export function MeracikWordmark({ className, size, ...props }: MeracikWordmarkProps) {
  return (
    <span
      aria-label="MeracikWeb"
      className={cn(wordmarkVariants({ size }), className)}
      role="img"
      {...props}
    >
      <span className="text-primary">Meracik</span>
      <span className="text-accent-text">Web</span>
    </span>
  )
}
