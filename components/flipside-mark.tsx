import { useId } from 'react'

interface FlipsideMarkProps {
  className?: string
}

export function FlipsideMark({ className }: FlipsideMarkProps) {
  const gradientId = useId().replace(/:/g, '')
  const forwardId = `${gradientId}-forward`
  const returnId = `${gradientId}-return`

  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={forwardId} x1="5" y1="27" x2="43" y2="7" gradientUnits="userSpaceOnUse">
          <stop stopColor="#1769FF" />
          <stop offset="1" stopColor="#18D4FF" />
        </linearGradient>
        <linearGradient id={returnId} x1="43" y1="21" x2="5" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#743CFF" />
          <stop offset="1" stopColor="#E64DEB" />
        </linearGradient>
      </defs>
      <path
        d="M4 28v-2.2c0-7.9 5.9-13.2 14-14.4l9.1-1.4V4.6c0-1.5 1.7-2.4 2.9-1.5L44.8 14.4c1 .8 1 2.3 0 3.1L30 28.3c-1.2.9-2.9.1-2.9-1.4v-5.3l-7.3 1.1c-4.9.7-7.5 3.1-7.5 7.4v2.8L4 28Z"
        fill={`url(#${forwardId})`}
      />
      <path
        d="M44 20v2.2c0 7.9-5.9 13.2-14 14.4l-9.1 1.4v5.4c0 1.5-1.7 2.4-2.9 1.5L3.2 33.6c-1-.8-1-2.3 0-3.1L18 19.7c1.2-.9 2.9-.1 2.9 1.4v5.3l7.3-1.1c4.9-.7 7.5-3.1 7.5-7.4v-2.8L44 20Z"
        fill={`url(#${returnId})`}
      />
    </svg>
  )
}
