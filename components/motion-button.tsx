'use client'

import { useRef, type ButtonHTMLAttributes, type MouseEvent } from 'react'
import { cn } from '@/lib/utils'

type MotionButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary'
}

export function MotionButton({
  children,
  className,
  variant = 'primary',
  onClick,
  ...props
}: MotionButtonProps) {
  const rippleRef = useRef<HTMLSpanElement>(null)

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const ripple = rippleRef.current

    if (!media.matches && ripple) {
      const rect = event.currentTarget.getBoundingClientRect()
      const pointerActivated = event.detail > 0
      ripple.style.left = `${pointerActivated ? event.clientX - rect.left : rect.width / 2}px`
      ripple.style.top = `${pointerActivated ? event.clientY - rect.top : rect.height / 2}px`
      ripple.classList.remove('motion-ripple-active')
      void ripple.offsetWidth
      ripple.classList.add('motion-ripple-active')
    }

    onClick?.(event)
  }

  return (
    <button
      type="button"
      className={cn('motion-button', `motion-button-${variant}`, className)}
      onClick={handleClick}
      {...props}
    >
      <span className="motion-button-label">{children}</span>
      <span ref={rippleRef} className="motion-ripple" aria-hidden="true" />
    </button>
  )
}
