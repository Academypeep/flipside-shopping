'use client'

import { cn } from '@/lib/utils'

type MotionIconProps = {
  className?: string
  title?: string
}

export function LocationMotionIcon({ className, title = 'Nearby location' }: MotionIconProps) {
  return (
    <svg className={cn('motion-location-icon', className)} viewBox="0 0 24 24" role="img" aria-label={title}>
      <circle className="motion-location-ring" cx="12" cy="12" r="9" />
      <path d="M12 21s5-5.1 5-10a5 5 0 1 0-10 0c0 4.9 5 10 5 10Z" fill="#e85d04" />
      <circle cx="12" cy="11" r="1.7" fill="#fff" />
    </svg>
  )
}

export function CheckMotionIcon({ className, title = 'Completed' }: MotionIconProps) {
  return (
    <svg className={cn('motion-check-icon', className)} viewBox="0 0 24 24" role="img" aria-label={title}>
      <circle cx="12" cy="12" r="9" fill="#e85d04" opacity=".15" />
      <path className="motion-check-path" d="m7.5 12.4 2.8 2.8 6.4-6.5" style={{ stroke: '#e85d04' }} />
    </svg>
  )
}

export function CashMotionIcon({ className, title = 'Payment' }: MotionIconProps) {
  return (
    <svg className={cn('motion-cash-icon', className)} viewBox="0 0 24 24" role="img" aria-label={title}>
      <rect x="3" y="6" width="18" height="12" rx="3" fill="#e85d04" opacity=".13" />
      <circle cx="12" cy="12" r="3" fill="none" stroke="#e85d04" strokeWidth="1.5" />
      <path d="M12 9.8v4.4M10.9 11.1c.1-.5.5-.8 1.1-.8.7 0 1.1.3 1.1.8 0 1.2-2.2.7-2.2 1.9 0 .5.5.8 1.1.8.6 0 1-.3 1.1-.8" fill="none" stroke="#e85d04" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  )
}
