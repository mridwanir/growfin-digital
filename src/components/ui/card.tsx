import { cn } from 'cn'
import * as React from 'react'

function Card({
  className,
  size = 'default',
  ...props
}: React.ComponentProps<'div'> & { size?: 'default' | 'sm' }) {
  return (
    <div
      data-size={size}
      data-slot="card"
      className={cn(
        'group/card bg-card text-body border-subtle shadow-raised flex flex-col gap-(--card-spacing) overflow-hidden rounded-lg border py-(--card-spacing) [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-lg *:[img:last-child]:rounded-b-lg',
        className,
      )}
      {...props}
    />
  )
}

function CardHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-lg px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)',
        className,
      )}
      {...props}
    />
  )
}

function CardTitle({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-title"
      className={cn(
        'font-heading text-primary text-base font-semibold group-data-[size=sm]/card:text-sm',
        className,
      )}
      {...props}
    />
  )
}

function CardDescription({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('text-secondary text-sm', className)}
      data-slot="card-description"
      {...props}
    />
  )
}

function CardAction({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('col-start-2 row-span-2 row-start-1 self-start justify-self-end', className)}
      data-slot="card-action"
      {...props}
    />
  )
}

function CardContent({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div className={cn('px-(--card-spacing)', className)} data-slot="card-content" {...props} />
  )
}

function CardFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        'bg-sunken border-separator flex items-center rounded-b-lg border-t p-(--card-spacing)',
        className,
      )}
      {...props}
    />
  )
}

const selectableCardBaseClassName =
  'flex cursor-pointer flex-col gap-2 rounded-lg p-2 text-left transition-colors select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-45 has-disabled:pointer-events-none has-disabled:opacity-45'

const selectableCardUnselectedClassName =
  'border border-subtle bg-card hover:border-control-hover has-checked:border-2 has-checked:border-accent-solid has-checked:bg-accent-subtle'

const selectableCardSelectedClassName = 'border-2 border-accent-solid bg-accent-subtle'

type SelectableCardButtonProps = Omit<React.ComponentProps<'button'>, 'type'> & {
  as?: 'button'
  selected?: boolean
}

type SelectableCardLabelProps = React.ComponentProps<'label'> & {
  as: 'label'
  selected?: boolean
}

type SelectableCardProps = SelectableCardButtonProps | SelectableCardLabelProps

function SelectableCard(props: SelectableCardProps) {
  if (props.as === 'label') {
    const { as: _as, className, selected, ...labelProps } = props
    return (
      <label
        data-selected={selected ? 'true' : undefined}
        data-slot="selectable-card"
        className={cn(
          selectableCardBaseClassName,
          selected ? selectableCardSelectedClassName : selectableCardUnselectedClassName,
          className,
        )}
        {...labelProps}
      />
    )
  }

  const { as: _as, className, selected = false, ...buttonProps } = props
  return (
    <button
      aria-pressed={selected}
      data-selected={selected ? 'true' : undefined}
      data-slot="selectable-card"
      type="button"
      className={cn(
        selectableCardBaseClassName,
        selected ? selectableCardSelectedClassName : selectableCardUnselectedClassName,
        className,
      )}
      {...buttonProps}
    />
  )
}

function SelectableCardWell({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('bg-sunken overflow-hidden rounded-md', className)}
      data-slot="selectable-card-well"
      {...props}
    />
  )
}

export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  SelectableCard,
  type SelectableCardProps,
  SelectableCardWell,
}
