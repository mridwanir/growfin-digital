import type { SVGProps } from 'react'

import { useId } from 'react'

import { cn } from '@/lib/utils'

export interface BrandMarkProps extends SVGProps<SVGSVGElement> {
  variant?: 'gradient' | 'white'
}

export function BrandMark({ className, variant = 'gradient', ...props }: BrandMarkProps) {
  const gradientId = useId()
  const isWhite = variant === 'white'

  return (
    <svg
      aria-hidden="true"
      className={cn('h-5 w-auto shrink-0', className)}
      fill="none"
      focusable="false"
      viewBox="0 0 56 35"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      {!isWhite && (
        <defs>
          <linearGradient
            gradientUnits="userSpaceOnUse"
            id={gradientId}
            x1="0"
            x2="56"
            y1="35"
            y2="0"
          >
            <stop offset="0%" stopColor="#003CFF" />
            <stop offset="45%" stopColor="#0D65E9" />
            <stop offset="78%" stopColor="#00B8FF" />
            <stop offset="100%" stopColor="#1EF2FF" />
          </linearGradient>
        </defs>
      )}
      <path
        d="M0.831 24.309C-0.759 27.608 0.026 31.407 2.388 33.435C5.312 35.946 10.313 35.464 13.053 31.786L20.662 19.717L25.793 28.136C27.283 30.244 29.674 31.492 32.22 31.492C34.766 31.492 37.157 30.244 38.648 28.136L41.358 23.839L43.491 27.43C45.01 29.276 47.341 30.438 49.774 30.138C52.894 29.752 55.575 26.992 56 23.309L56 8.061C55.649 5.661 54.55 3.449 52.714 1.938C49.201 -0.953 44.599 -0.121 41.934 1.29C40.564 2.016 39.381 3.057 38.417 4.352L34.267 11.24L30.75 4.999C29.482 3.039 27.706 1.527 25.562 0.819C21.712 -0.452 16.987 0.992 13.687 4.999L0.831 24.309Z"
        fill={isWhite ? 'currentColor' : `url(#${gradientId})`}
        fillRule="evenodd"
      />
    </svg>
  )
}
