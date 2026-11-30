import type { VariantProps } from 'class-variance-authority'

import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { cn } from 'cn'

const iconButtonVariants = cva(
  'focus-visible:outline-focus relative inline-flex shrink-0 items-center justify-center rounded-full border border-transparent transition-colors select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    defaultVariants: {
      size: 'md',
      tone: 'subtle',
    },
    variants: {
      size: {
        lg: 'size-11 [&_svg]:size-5',
        md: 'size-10 max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-x-1/2 max-md:after:-translate-y-1/2 [&_svg]:size-4.5',
        sm: 'size-8 max-md:after:absolute max-md:after:top-1/2 max-md:after:left-1/2 max-md:after:size-11 max-md:after:-translate-x-1/2 max-md:after:-translate-y-1/2 [&_svg]:size-4',
        xl: 'size-[52px] [&_svg]:size-5',
        close:
          'size-9 after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2 [&_svg]:size-4',
      },
      tone: {
        danger: 'bg-danger-solid text-on-danger hover:bg-danger-solid-hover',
        primary: 'bg-accent-solid text-on-accent hover:bg-accent-solid-hover',
        secondary: 'bg-sunken text-primary hover:bg-separator',
        spark: 'bg-spark-solid text-on-spark hover:bg-spark-solid-hover',
        subtle: 'text-secondary hover:bg-sunken hover:text-primary bg-transparent',
        outline:
          'border-control bg-card text-primary hover:bg-card-hover hover:border-control-hover',
      },
    },
  },
)

type IconButtonProps = Omit<ButtonPrimitive.Props, 'aria-label'> &
  VariantProps<typeof iconButtonVariants> & {
    'aria-label': string
  }

function IconButton({ className, size = 'md', tone = 'subtle', ...props }: IconButtonProps) {
  return (
    <ButtonPrimitive
      className={cn(iconButtonVariants({ className, size, tone }))}
      data-slot="icon-button"
      {...props}
    />
  )
}

export { IconButton, type IconButtonProps }
