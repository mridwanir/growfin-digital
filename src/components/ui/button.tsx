import type { VariantProps } from 'class-variance-authority'

import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { cn } from 'cn'

const buttonVariants = cva(
  'group/button focus-visible:outline-focus inline-flex shrink-0 items-center justify-center border border-transparent font-sans font-medium whitespace-nowrap transition-colors select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 not-aria-[haspopup]:active:translate-y-px disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    defaultVariants: {
      size: 'md',
      variant: 'primary',
    },
    variants: {
      size: {
        // Canonical FigCraft sizes
        sm: 'text-ui h-8 gap-1.5 rounded-sm px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg]:size-3.5',
        md: 'text-ui h-10 gap-2 rounded-md px-4 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5 [&_svg]:size-4',
        lg: 'text-ui h-11 gap-2 rounded-md px-5 font-semibold has-data-[icon=inline-end]:pr-4.5 has-data-[icon=inline-start]:pl-4.5 [&_svg]:size-4',
        xl: 'text-body h-[52px] gap-2.5 rounded-md px-6 font-medium has-data-[icon=inline-end]:pr-5.5 has-data-[icon=inline-start]:pl-5.5 [&_svg]:size-5',

        // Transitional legacy aliases (removed in #90 after #87-#89 migrate callers)
        default:
          'text-ui h-10 gap-2 rounded-md px-4 has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5 [&_svg]:size-4',
        xs: 'text-caption h-6 gap-1 rounded-xs px-2 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg]:size-3',
        icon: 'size-10 rounded-md [&_svg]:size-4',
        'icon-xs': 'size-6 rounded-xs [&_svg]:size-3',
        'icon-sm': 'size-8 rounded-sm [&_svg]:size-3.5',
        'icon-lg': 'size-11 rounded-md [&_svg]:size-4',
      },
      variant: {
        // Canonical FigCraft variants
        primary: 'bg-accent-solid text-on-accent hover:bg-accent-solid-hover',
        outline:
          'border-control bg-card text-primary hover:bg-card-hover hover:border-control-hover',
        secondary: 'bg-sunken text-primary hover:bg-separator',
        inverse: 'bg-inverse text-inverse hover:bg-inverse-hover',
        ghost: 'text-primary hover:bg-sunken bg-transparent',
        spark: 'bg-spark-solid text-on-spark hover:bg-spark-solid-hover',
        danger: 'bg-danger-solid text-on-danger hover:bg-danger-solid-hover',
        link: 'text-accent-text bg-transparent underline-offset-4 hover:underline',

        // Transitional legacy aliases (removed in #90 after #89 migrates callers)
        default: 'bg-accent-solid text-on-accent hover:bg-accent-solid-hover',
        destructive: 'bg-danger-solid text-on-danger hover:bg-danger-solid-hover',
      },
    },
  },
)

function Button({
  className,
  variant = 'primary',
  size = 'md',
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      className={cn(buttonVariants({ className, size, variant }))}
      data-slot="button"
      {...props}
    />
  )
}

export { Button, buttonVariants }
