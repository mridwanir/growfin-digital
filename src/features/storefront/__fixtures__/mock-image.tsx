import type { ComponentProps } from 'react'

export interface MockImageProps extends ComponentProps<'img'> {
  fill?: boolean
  preload?: boolean
  priority?: boolean
  quality?: number | `${number}`
}

export default function MockNextImage({
  fill: _fill,
  preload: _preload,
  priority: _priority,
  quality: _quality,
  ...props
}: MockImageProps) {
  // eslint-disable-next-line @next/next/no-img-element -- mock component for test environment
  return <img {...props} />
}
