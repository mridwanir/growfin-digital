'use client'

import * as React from 'react'

import { Checkbox } from '@/components/ui/checkbox'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from '@/components/ui/field'
import { RadioGroupItem } from '@/components/ui/radio-group'
import { Toggle } from '@/components/ui/toggle'
import { cn } from '@/lib/utils'

const choiceCardSurfaceClassName =
  'border-subtle bg-card cursor-pointer rounded-lg border p-2 text-left transition-colors select-none [-webkit-tap-highlight-color:transparent]'

const choiceCardLabelClassName = cn(
  choiceCardSurfaceClassName,
  'has-[>[data-slot=field]]:border-subtle has-[>[data-slot=field]]:rounded-lg has-[>[data-slot=field]]:border *:data-[slot=field]:p-0',
  'has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:has-data-checked:hover:bg-accent-subtle',
  'has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:not-has-data-checked:hover:border-control-hover',
  'has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:not-has-data-checked:hover:bg-card',
  'has-[>[data-slot=field]]:has-data-checked:border-accent-solid has-[>[data-slot=field]]:has-data-checked:bg-accent-subtle',
  'has-[:disabled,[data-disabled]]:pointer-events-none has-[:disabled,[data-disabled]]:cursor-not-allowed has-[:disabled,[data-disabled]]:opacity-45',
)

const choiceCardToggleClassName = cn(
  choiceCardSurfaceClassName,
  'text-body h-auto min-w-0 flex-col items-stretch justify-start gap-2 font-normal whitespace-normal',
  'hover:border-control-hover hover:bg-card hover:text-body',
  'aria-pressed:border-accent-solid aria-pressed:bg-accent-subtle aria-pressed:text-body',
  'data-pressed:border-accent-solid data-pressed:bg-accent-subtle data-pressed:text-body',
  'aria-pressed:hover:border-accent-solid aria-pressed:hover:bg-accent-subtle',
  'data-pressed:hover:border-accent-solid data-pressed:hover:bg-accent-subtle',
)
interface ChoiceCardBaseProps {
  children?: React.ReactNode
  className?: string
  contentClassName?: string
  description?: React.ReactNode
  disabled?: boolean
  hideIndicator?: boolean
  id?: string
  indicatorPosition?: 'end' | 'start'
  leading?: React.ReactNode
  orientation?: 'horizontal' | 'vertical'
  title?: React.ReactNode
}

export type ChoiceCardRadioProps = ChoiceCardBaseProps &
  Omit<React.ComponentProps<typeof FieldLabel>, 'children' | 'htmlFor' | 'title'> & {
    radioProps?: Omit<React.ComponentProps<typeof RadioGroupItem>, 'disabled' | 'id' | 'value'>
    value: string
    variant: 'radio'
  }

export type ChoiceCardCheckboxProps = ChoiceCardBaseProps &
  Omit<React.ComponentProps<typeof FieldLabel>, 'children' | 'htmlFor' | 'title'> & {
    name?: string
    checked?: boolean
    defaultChecked?: boolean
    indeterminate?: boolean
    required?: boolean
    value?: string
    variant: 'checkbox'
    onCheckedChange?: React.ComponentProps<typeof Checkbox>['onCheckedChange']
    checkboxProps?: Omit<
      React.ComponentProps<typeof Checkbox>,
      | 'checked'
      | 'defaultChecked'
      | 'disabled'
      | 'id'
      | 'name'
      | 'onCheckedChange'
      | 'required'
      | 'value'
    >
  }

export type ChoiceCardToggleProps = Omit<
  React.ComponentProps<typeof Toggle>,
  'children' | 'size' | 'title' | 'variant'
> & {
  children?: React.ReactNode
  description?: React.ReactNode
  title?: React.ReactNode
  variant: 'toggle'
}

export type ChoiceCardProps = ChoiceCardCheckboxProps | ChoiceCardRadioProps | ChoiceCardToggleProps

function ChoiceCardWell({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn('bg-sunken overflow-hidden rounded-md', className)}
      data-slot="choice-card-well"
      {...props}
    />
  )
}

interface ChoiceCardFieldShellProps extends Omit<
  React.ComponentProps<typeof FieldLabel>,
  'children' | 'htmlFor' | 'title'
> {
  children?: React.ReactNode
  contentClassName?: string
  control: React.ReactNode
  controlId: string
  descId: string
  description?: React.ReactNode
  disabled: boolean
  indicatorPosition: 'end' | 'start'
  leading?: React.ReactNode
  orientation: 'horizontal' | 'vertical'
  title?: React.ReactNode
  titleId: string
}

function ChoiceCardFieldShell({
  children,
  className,
  contentClassName,
  control,
  controlId,
  descId,
  description,
  disabled,
  indicatorPosition,
  leading,
  orientation,
  title,
  titleId,
  ...labelProps
}: ChoiceCardFieldShellProps) {
  const hasHeaderText = title !== undefined || description !== undefined
  const hasStackedWell = children !== undefined && hasHeaderText

  const headerContent = hasHeaderText ? (
    <FieldContent>
      {title !== undefined && <FieldTitle id={titleId}>{title}</FieldTitle>}
      {description !== undefined && <FieldDescription id={descId}>{description}</FieldDescription>}
    </FieldContent>
  ) : null

  const rowItems =
    indicatorPosition === 'start' ? (
      <>
        {control}
        {headerContent}
      </>
    ) : (
      <>
        {headerContent}
        {control}
      </>
    )

  const inlineItems =
    indicatorPosition === 'start' ? (
      <>
        {control}
        {leading}
        {children}
        {headerContent}
      </>
    ) : (
      <>
        {leading}
        {children}
        {headerContent}
        {control}
      </>
    )

  return (
    <FieldLabel
      className={cn(choiceCardLabelClassName, className)}
      data-slot="choice-card"
      htmlFor={controlId}
      {...labelProps}
    >
      <Field
        className={cn('gap-2', contentClassName)}
        data-disabled={disabled ? 'true' : undefined}
        orientation={hasStackedWell ? 'vertical' : orientation}
      >
        {hasStackedWell ? (
          <>
            {children}
            <div className="flex w-full items-start justify-between gap-3">{rowItems}</div>
          </>
        ) : (
          inlineItems
        )}
      </Field>
    </FieldLabel>
  )
}

function ChoiceCardToggle({
  children,
  className,
  controlId,
  descId,
  description,
  title,
  titleId,
  ...toggleProps
}: Omit<ChoiceCardToggleProps, 'id' | 'variant'> & {
  controlId: string
  descId: string
  titleId: string
}) {
  const hasHeaderText = title !== undefined || description !== undefined

  return (
    <Toggle
      aria-describedby={description !== undefined ? descId : undefined}
      aria-labelledby={title !== undefined ? titleId : undefined}
      className={cn(choiceCardToggleClassName, className)}
      data-slot="choice-card"
      id={controlId}
      {...toggleProps}
    >
      {children}
      {hasHeaderText && (
        <span className="flex flex-1 flex-col gap-0.5 leading-snug">
          {title !== undefined && (
            <span className="text-primary text-sm font-medium" id={titleId}>
              {title}
            </span>
          )}
          {description !== undefined && (
            <span className="text-secondary text-sm leading-normal font-normal" id={descId}>
              {description}
            </span>
          )}
        </span>
      )}
    </Toggle>
  )
}

function ChoiceCard(props: ChoiceCardProps) {
  const generatedId = React.useId()
  const controlId = props.id ?? `${generatedId}-control`
  const titleId = `${controlId}-title`
  const descId = `${controlId}-description`

  if (props.variant === 'toggle') {
    const { id: _id, variant: _variant, ...toggleProps } = props
    return (
      <ChoiceCardToggle controlId={controlId} descId={descId} titleId={titleId} {...toggleProps} />
    )
  }

  if (props.variant === 'checkbox') {
    const {
      checkboxProps,
      checked,
      defaultChecked,
      description,
      disabled = false,
      hideIndicator = false,
      id: _id,
      indeterminate,
      indicatorPosition = 'start',
      leading,
      name,
      onCheckedChange,
      orientation = 'horizontal',
      required,
      title,
      value,
      variant: _variant,
      ...labelProps
    } = props

    return (
      <ChoiceCardFieldShell
        controlId={controlId}
        descId={descId}
        description={description}
        disabled={disabled}
        indicatorPosition={indicatorPosition}
        leading={leading}
        orientation={orientation}
        title={title}
        titleId={titleId}
        control={
          <Checkbox
            aria-describedby={description !== undefined ? descId : undefined}
            aria-labelledby={title !== undefined ? titleId : undefined}
            checked={checked}
            defaultChecked={defaultChecked}
            disabled={disabled}
            id={controlId}
            indeterminate={indeterminate}
            name={name}
            required={required}
            value={value}
            onCheckedChange={onCheckedChange}
            {...checkboxProps}
            className={cn(
              'group-has-[:focus-visible]/field-label:outline-none',
              hideIndicator && 'sr-only',
              checkboxProps?.className,
            )}
          />
        }
        {...labelProps}
      />
    )
  }

  const {
    description,
    disabled = false,
    hideIndicator = false,
    id: _id,
    indicatorPosition = 'end',
    leading,
    orientation = 'horizontal',
    radioProps,
    title,
    value,
    variant: _variant,
    ...labelProps
  } = props

  return (
    <ChoiceCardFieldShell
      controlId={controlId}
      descId={descId}
      description={description}
      disabled={disabled}
      indicatorPosition={indicatorPosition}
      leading={leading}
      orientation={orientation}
      title={title}
      titleId={titleId}
      control={
        <RadioGroupItem
          aria-describedby={description !== undefined ? descId : undefined}
          aria-labelledby={title !== undefined ? titleId : undefined}
          disabled={disabled}
          id={controlId}
          value={value}
          {...radioProps}
          className={cn(hideIndicator && 'sr-only', radioProps?.className)}
        />
      }
      {...labelProps}
    />
  )
}

export { ChoiceCard, ChoiceCardWell }
