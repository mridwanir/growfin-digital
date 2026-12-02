'use client'

import { Dialog as SheetPrimitive } from '@base-ui/react/dialog'
import { cva } from 'class-variance-authority'
import { cn } from 'cn'
import { XIcon } from 'lucide-react'
import * as React from 'react'

import { Button } from '@/components/ui/button'

function Sheet({ ...props }: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTrigger({ ...props }: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({ className, ...props }: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        'bg-scrim fixed inset-0 z-50 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-150',
        className,
      )}
      {...props}
    />
  )
}

const sheetContentVariants = cva(
  'bg-raised text-body border-subtle shadow-floating fixed z-50 flex flex-col overflow-hidden overscroll-contain duration-200 ease-in-out data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition',
  {
    defaultVariants: {
      side: 'right',
    },
    variants: {
      side: {
        left: 'inset-y-0 left-0 h-full w-3/4 border-r data-ending-style:translate-x-[-2.5rem] data-starting-style:translate-x-[-2.5rem] sm:max-w-sm',
        top: 'inset-x-0 top-0 max-h-[85dvh] border-b data-ending-style:translate-y-[-2.5rem] data-starting-style:translate-y-[-2.5rem]',
        bottom:
          'inset-x-0 bottom-0 max-h-[85dvh] border-t data-ending-style:translate-y-[2.5rem] data-starting-style:translate-y-[2.5rem]',
        right:
          'inset-y-0 right-0 h-full w-3/4 border-l data-ending-style:translate-x-[2.5rem] data-starting-style:translate-x-[2.5rem] sm:max-w-sm',
      },
    },
  },
)

function SheetContent({
  children,
  className,
  closeLabel = 'Close',
  showCloseButton = true,
  side = 'right',
  ...props
}: SheetPrimitive.Popup.Props & {
  closeLabel?: string
  showCloseButton?: boolean
  side?: 'top' | 'right' | 'bottom' | 'left'
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Popup
        className={cn(sheetContentVariants({ className, side }))}
        data-side={side}
        data-slot="sheet-content"
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <Button
                aria-label={closeLabel}
                className="text-secondary hover:text-primary absolute top-3 right-3 size-9 rounded-full after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2"
                size="icon-sm"
                variant="ghost"
              />
            }
          >
            <XIcon />
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Popup>
    </SheetPortal>
  )
}

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('border-separator flex flex-col gap-1 border-b p-4 pr-14', className)}
      data-slot="sheet-header"
      {...props}
    />
  )
}

function SheetBody({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex-1 overflow-y-auto overscroll-contain p-4', className)}
      data-slot="sheet-body"
      {...props}
    />
  )
}

function SheetFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn(
        'border-separator bg-sunken mt-auto flex flex-col gap-2 border-t p-4',
        className,
      )}
      {...props}
    />
  )
}

function SheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      className={cn('font-heading text-primary text-base font-semibold', className)}
      data-slot="sheet-title"
      {...props}
    />
  )
}

function SheetDescription({ className, ...props }: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      className={cn('text-secondary text-sm', className)}
      data-slot="sheet-description"
      {...props}
    />
  )
}

export {
  Sheet,
  SheetBody,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
}
