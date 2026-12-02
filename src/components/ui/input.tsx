import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from 'cn'
import * as React from 'react'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      data-slot="input"
      type={type}
      className={cn(
        'border-control bg-card text-primary placeholder:text-secondary hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid disabled:bg-sunken file:text-primary h-11 w-full min-w-0 rounded-md border px-3.5 py-2 text-base transition-colors file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
