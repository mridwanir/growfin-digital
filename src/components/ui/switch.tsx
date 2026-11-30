'use client'

import { Switch as SwitchPrimitive } from '@base-ui/react/switch'
import { cn } from 'cn'

function Switch({
  className,
  size = 'default',
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: 'sm' | 'default'
}) {
  return (
    <SwitchPrimitive.Root
      data-size={size}
      data-slot="switch"
      className={cn(
        'peer group/switch focus-visible:outline-focus aria-invalid:border-danger-solid data-checked:bg-accent-solid data-unchecked:bg-sunken data-unchecked:border-control relative inline-flex shrink-0 items-center rounded-full border border-transparent transition-all group-has-[:focus-visible]/field-label:border-transparent after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:outline-2 focus-visible:outline-offset-2 data-disabled:cursor-not-allowed data-disabled:opacity-45',
        size === 'sm' ? 'h-3.5 w-6' : 'h-[18.4px] w-8',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className={cn(
          'bg-card shadow-raised pointer-events-none block rounded-full ring-0 transition-transform data-unchecked:translate-x-0',
          size === 'sm'
            ? 'size-3 data-checked:translate-x-[calc(100%-2px)]'
            : 'size-4 data-checked:translate-x-[calc(100%-2px)]',
        )}
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
