'use client'

import { ArrowRight, CheckCircle2, Clock3, MapPin } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { FlipsideMark } from '@/components/flipside-mark'
import { MotionButton } from '@/components/motion-button'
import type { MarketRequest } from '@/lib/db/types'
import { motion } from '@/lib/motion'

interface HeroMotionProps {
  onPost: () => void
  requests: MarketRequest[]
}

export function HeroMotion({ onPost, requests }: HeroMotionProps) {
  const frameRef = useRef<HTMLDivElement>(null)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const frame = frameRef.current
    if (reducedMotion || !frame || window.matchMedia('(pointer: coarse)').matches) return

    let animationFrame = 0
    const handlePointer = (event: PointerEvent) => {
      // Coalesce pointer events so parallax updates at most once per paint.
      cancelAnimationFrame(animationFrame)
      animationFrame = requestAnimationFrame(() => {
        const rect = frame.getBoundingClientRect()
        const x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2))
        const y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2))
        frame.style.setProperty('--hero-x', `${x * motion.heroParallax.x}px`)
        frame.style.setProperty('--hero-y', `${y * motion.heroParallax.y}px`)
        frame.style.setProperty('--hero-scene-x', `${x * motion.heroParallax.sceneX}px`)
        frame.style.setProperty('--hero-scene-y', `${y * motion.heroParallax.sceneY}px`)
      })
    }
    const reset = () => {
      frame.style.setProperty('--hero-x', '0px')
      frame.style.setProperty('--hero-y', '0px')
      frame.style.setProperty('--hero-scene-x', '0px')
      frame.style.setProperty('--hero-scene-y', '0px')
    }

    frame.addEventListener('pointermove', handlePointer)
    frame.addEventListener('pointerleave', reset)
    return () => {
      cancelAnimationFrame(animationFrame)
      frame.removeEventListener('pointermove', handlePointer)
      frame.removeEventListener('pointerleave', reset)
      reset()
    }
  }, [reducedMotion])

  return (
    <div ref={frameRef} className="hero-motion" data-reduced-motion={reducedMotion}>
      <div className="hero-motion-stage">
        <div className="hero-scene-glow" aria-hidden="true" />
        <div className="hero-request-cards" role="list" aria-label="Recent real marketplace requests">
          {requests.slice(0, 3).map((request, index) => {
            const completed = request.status === 'completed'
            return (
              <article
                key={request.id}
                role="listitem"
                className={`hero-floating-request hero-floating-request-${index + 1} hero-floating-request-status-${request.status}`}
              >
                <div className="hero-request-status">
                  {completed ? (
                    <CheckCircle2 size={13} aria-hidden="true" />
                  ) : (
                    <Clock3 size={13} aria-hidden="true" />
                  )}
                  <span>{completed ? 'Completed' : 'Open request'}</span>
                </div>
                <p className="hero-request-copy">{request.description || request.title}</p>
                <div className="hero-request-meta">
                  <span><MapPin size={11} aria-hidden="true" />{request.location}</span>
                  <strong>{request.budget}</strong>
                </div>
              </article>
            )
          })}
          {requests.length === 0 && (
            <p className="hero-request-empty">New public requests will appear here.</p>
          )}
        </div>
        <div className="hero-profile-card">
          <div className="hero-profile-brand">
            <FlipsideMark className="hero-profile-mark" />
            <span>
              <strong>Flipside</strong>
              <small>The other side of commerce</small>
            </span>
          </div>
          <p className="hero-profile-tagline">Good things are closer than you think.</p>
          <div className="hero-profile-actions">
            <MotionButton onClick={onPost} className="hero-profile-cta">
              Post a request
            </MotionButton>
            <a className="hero-profile-browse" href="#requests">
              Browse requests <ArrowRight size={14} />
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
