import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import Link from 'next/link'

import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface DataPaginationLabels {
  ariaLabel: string
  next: string
  pageOf: string
  previous: string
  summary: string
}

interface DataPaginationBaseProps {
  className?: string
  currentPage: number
  disabled?: boolean
  labels: DataPaginationLabels
  totalPages: number
}

export type DataPaginationProps = DataPaginationBaseProps &
  (
    | {
        onPageChange?: never
        getPageHref: (page: number) => string
      }
    | {
        getPageHref?: never
        onPageChange: (page: number) => void
      }
  )

export function DataPagination({
  className,
  currentPage,
  disabled = false,
  getPageHref,
  labels,
  onPageChange,
  totalPages,
}: DataPaginationProps) {
  const isPreviousDisabled = disabled || currentPage <= 1
  const isNextDisabled = disabled || currentPage >= totalPages

  const activeLinkClassName = buttonVariants({ size: 'sm', variant: 'outline' })
  const disabledLinkClassName = cn(activeLinkClassName, 'pointer-events-none opacity-45')

  return (
    <div
      data-slot="data-pagination"
      className={cn(
        'border-separator flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3',
        className,
      )}
    >
      <p className="text-secondary text-xs tabular-nums">{labels.summary}</p>

      <nav aria-label={labels.ariaLabel} className="flex items-center gap-2">
        {getPageHref ? (
          isPreviousDisabled ? (
            <span aria-disabled="true" className={disabledLinkClassName} role="link">
              <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
              <span>{labels.previous}</span>
            </span>
          ) : (
            <Link className={activeLinkClassName} href={getPageHref(currentPage - 1)}>
              <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
              <span>{labels.previous}</span>
            </Link>
          )
        ) : (
          <Button
            disabled={isPreviousDisabled}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => onPageChange(currentPage - 1)}
          >
            <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
            <span>{labels.previous}</span>
          </Button>
        )}

        <span className="text-secondary px-1 text-xs font-medium tabular-nums">
          {labels.pageOf}
        </span>

        {getPageHref ? (
          isNextDisabled ? (
            <span aria-disabled="true" className={disabledLinkClassName} role="link">
              <span>{labels.next}</span>
              <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
            </span>
          ) : (
            <Link className={activeLinkClassName} href={getPageHref(currentPage + 1)}>
              <span>{labels.next}</span>
              <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
            </Link>
          )
        ) : (
          <Button
            disabled={isNextDisabled}
            size="sm"
            type="button"
            variant="outline"
            onClick={() => onPageChange(currentPage + 1)}
          >
            <span>{labels.next}</span>
            <ChevronRightIcon aria-hidden="true" data-icon="inline-end" />
          </Button>
        )}
      </nav>
    </div>
  )
}
