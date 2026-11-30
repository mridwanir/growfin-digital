import { cn } from 'cn'
import * as React from 'react'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'border-control bg-card text-primary placeholder:text-secondary hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid disabled:bg-sunken flex field-sizing-content min-h-24 w-full rounded-md border px-3.5 py-2.5 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
