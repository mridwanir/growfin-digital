'use client'

import type { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip'
import type { KeyboardEvent } from 'react'

import { useRef, useState } from 'react'

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

export interface ActivityChartTooltipPoint {
  ariaLabel: string
  bucketKey: string
  dispatchesFormatted: string
  dispatchesPlotYPercent: number
  label: string
  viewsFormatted: string
  viewsPlotYPercent: number
  xPercent: number
}

export interface ActivityChartTooltipLabels {
  dispatchesLabel: string
  groupAriaLabel: string
  viewsLabel: string
}

export interface ActivityChartTooltipOverlayProps {
  labels: ActivityChartTooltipLabels
  plotBottomPercent: number
  plotTopPercent: number
  plotWidthPercent: number
  points: ActivityChartTooltipPoint[]
}

export function ActivityChartTooltipOverlay({
  labels,
  plotBottomPercent,
  plotTopPercent,
  plotWidthPercent,
  points,
}: ActivityChartTooltipOverlayProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null)
  const [focusedIndex, setFocusedIndex] = useState(0)
  const triggerRefs = useRef<(HTMLButtonElement | null)[]>([])

  if (points.length === 0) {
    return null
  }

  const safeFocusedIndex = focusedIndex < points.length ? focusedIndex : 0
  const slotWidthPercent =
    points.length <= 1 ? 12 : Math.min(plotWidthPercent / (points.length - 1), 7.5)

  function handleOpenChange(
    index: number,
    nextOpen: boolean,
    details: TooltipPrimitive.Root.ChangeEventDetails,
  ) {
    if (nextOpen) {
      setOpenIndex(index)
      if (pinnedIndex !== null && pinnedIndex !== index) {
        setPinnedIndex(null)
      }
      return
    }

    if (details.reason === 'trigger-hover' && pinnedIndex === index) {
      return
    }

    setPinnedIndex(current => (current === index ? null : current))
    setOpenIndex(current => (current === index ? null : current))
  }

  function handleClick(index: number) {
    if (pinnedIndex === index) {
      setPinnedIndex(null)
      setOpenIndex(null)
      return
    }

    setPinnedIndex(index)
    setOpenIndex(index)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown': {
        nextIndex = Math.min(index + 1, points.length - 1)
        break
      }
      case 'ArrowLeft':
      case 'ArrowUp': {
        nextIndex = Math.max(index - 1, 0)
        break
      }
      case 'Home': {
        nextIndex = 0
        break
      }
      case 'End': {
        nextIndex = points.length - 1
        break
      }
      default: {
        return
      }
    }

    event.preventDefault()
    if (nextIndex !== index) {
      setFocusedIndex(nextIndex)
      triggerRefs.current[nextIndex]?.focus()
    }
  }

  return (
    <TooltipProvider delay={0}>
      <div aria-label={labels.groupAriaLabel} className="absolute inset-0" role="group">
        {points.map((point, index) => {
          const isOpen = openIndex === index

          return (
            <Tooltip
              key={point.bucketKey}
              open={isOpen}
              onOpenChange={(nextOpen, details) => handleOpenChange(index, nextOpen, details)}
            >
              <TooltipTrigger
                ref={node => {
                  triggerRefs.current[index] = node
                }}
                aria-label={point.ariaLabel}
                className="focus-visible:outline-focus absolute -translate-x-1/2 cursor-pointer rounded-sm bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-0"
                closeDelay={100}
                closeOnClick={false}
                tabIndex={index === safeFocusedIndex ? 0 : -1}
                type="button"
                onClick={() => handleClick(index)}
                onFocus={() => setFocusedIndex(index)}
                onKeyDown={event => handleKeyDown(event, index)}
                style={{
                  bottom: `${plotBottomPercent}%`,
                  left: `${point.xPercent}%`,
                  top: `${plotTopPercent}%`,
                  width: `${slotWidthPercent}%`,
                }}
              >
                {isOpen && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2"
                  >
                    <span className="border-default block h-full border-l border-dashed" />
                    <span
                      className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
                      style={{
                        backgroundColor: 'var(--color-chart-1)',
                        top: `${point.viewsPlotYPercent}%`,
                      }}
                    />
                    <span
                      className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white"
                      style={{
                        backgroundColor: 'var(--color-chart-3)',
                        top: `${point.dispatchesPlotYPercent}%`,
                      }}
                    />
                  </span>
                )}
              </TooltipTrigger>
              <TooltipContent
                className="flex-col items-start gap-1.5 px-3 py-2 text-xs shadow-sm"
                role="tooltip"
                side="top"
                sideOffset={4}
              >
                <p className="text-inverse font-semibold tabular-nums">{point.label}</p>
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-inverse-muted flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--color-chart-1)' }}
                      />
                      {labels.viewsLabel}
                    </span>
                    <span className="text-inverse font-semibold tabular-nums">
                      {point.viewsFormatted}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-inverse-muted flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="inline-block size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: 'var(--color-chart-3)' }}
                      />
                      {labels.dispatchesLabel}
                    </span>
                    <span className="text-inverse font-semibold tabular-nums">
                      {point.dispatchesFormatted}
                    </span>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          )
        })}
      </div>
    </TooltipProvider>
  )
}
