import { Input as InputPrimitive } from '@base-ui/react/input'
import { cn } from 'cn'
import * as React from 'react'

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <InputPrimitive
      data-slot="input"
      type={type}
      className={cn(
        'border-control bg-card text-primary placeholder:text-secondary hover:border-control-hover focus-visible:outline-focus aria-invalid:border-danger-solid disabled:bg-sunken file:text-primary h-11 w-full min-w-0 rounded-md border px-3.5 py-2 text-base transition-colors file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium focus-visible:outline-2 focus-visible:outline-offset-2 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 in-data-[slot=input-group]:h-full in-data-[slot=input-group]:rounded-none in-data-[slot=input-group]:border-0 in-data-[slot=input-group]:bg-transparent in-data-[slot=input-group]:focus-visible:outline-none',
        className,
      )}
      {...props}
    />
  )
}

function InputGroup({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        'border-control bg-card hover:border-control-hover has-focus-visible:outline-focus has-aria-invalid:border-danger-solid has-disabled:bg-sunken flex h-11 w-full min-w-0 items-stretch overflow-hidden rounded-md border transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-disabled:pointer-events-none has-disabled:opacity-45',
        className,
      )}
      {...props}
    />
  )
}

function InputPrefix({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="input-prefix"
      className={cn(
        'bg-sunken border-control text-secondary inline-flex shrink-0 items-center border-r px-3 text-sm tabular-nums select-none',
        className,
      )}
      {...props}
    />
  )
}

function InputSuffix({ className, ...props }: React.ComponentProps<'span'>) {
  return (
    <span
      data-slot="input-suffix"
      className={cn(
        'bg-sunken border-control text-secondary inline-flex shrink-0 items-center border-l px-3 text-sm select-none',
        className,
      )}
      {...props}
    />
  )
}

export { Input, InputGroup, InputPrefix, InputSuffix }
