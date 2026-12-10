'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ChevronDown,
  Clock3,
  Filter,
  Loader2,
  MapPin,
  Moon,
  PackageSearch,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  TrendingUp,
} from 'lucide-react'
import { useMarketplace } from '@/lib/hooks/use-marketplace'
import { useToast } from '@/components/ui/toast'
import { CategoryEnum, type MarketRequest } from '@/lib/db/types'
import { HeroMotion } from '@/components/hero-motion'
import { FlipsideMark } from '@/components/flipside-mark'
import { motion } from '@/lib/motion'

const categories = ['All requests', ...CategoryEnum.options]
type MotionStyle = CSSProperties & Record<`--motion-${string}`, string | number>

export default function FlipsideDashboard() {
  const { showToast } = useToast()
  const [theme, setTheme] = useState<'dark' | 'light'>('light')
  const [activeCategory, setActiveCategory] = useState('All requests')
  const [query, setQuery] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  // Sign-in modal state
  const [showSignIn, setShowSignIn] = useState(false)
  const [signInEmail, setSignInEmail] = useState('')
  const [signInPassword, setSignInPassword] = useState('')
  const [signUpName, setSignUpName] = useState('')
  const [signInError, setSignInError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [userSession, setUserSession] = useState<{ name: string; email: string } | null>(null)

  // Composer modal state
  const [showComposer, setShowComposer] = useState(false)
  const [requestTitle, setRequestTitle] = useState('')
  const [requestCategory, setRequestCategory] = useState<string>('Electronics')
  const [requestLocation, setRequestLocation] = useState('Nairobi, KE')
  const [requestBudget, setRequestBudget] = useState('')
  const [requestDesc, setRequestDesc] = useState('')
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<MarketRequest | null>(null)
  const [offerAmount, setOfferAmount] = useState('')
  const [offerNotes, setOfferNotes] = useState('')
  const [offerError, setOfferError] = useState('')
  const [isSubmittingOffer, setIsSubmittingOffer] = useState(false)

  const signInEmailRef = useRef<HTMLInputElement>(null)
  const requestTitleRef = useRef<HTMLInputElement>(null)

  // Both feeds are backed by persisted public requests; the hero includes completed items.
  const { items, loading, error, refresh, createRequest } = useMarketplace(activeCategory, query)
  const { items: heroRequests, refresh: refreshHeroRequests } = useMarketplace('All requests', '', 'all')
  const motionStyle: MotionStyle = {
    '--motion-fast': `${motion.duration.fast}ms`,
    '--motion-base': `${motion.duration.base}ms`,
    '--motion-deliberate': `${motion.duration.deliberate}ms`,
    '--motion-entrance': `${motion.duration.entrance}ms`,
    '--motion-ease-press': motion.ease.press,
    '--motion-ease-calm': motion.ease.calm,
    '--motion-ease-settle': motion.ease.settle,
    '--motion-intensity': motion.intensity,
    '--motion-ambient-distance': `${-motion.ambientDistance}px`,
    '--motion-hover-lift': motion.hoverLift,
    '--motion-press-scale': motion.pressScale,
  }

  useEffect(() => {
    let active = true
    fetch('/api/v1/auth/session', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Session unavailable')
        return result.data
      })
      .then((user) => {
        if (active) setUserSession(user)
      })
      .catch(() => {
        if (active) setUserSession(null)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (showSignIn) {
      signInEmailRef.current?.focus()
    }
  }, [showSignIn])

  useEffect(() => {
    if (showComposer) {
      requestTitleRef.current?.focus()
    }
  }, [showComposer])

  const openComposer = () => {
    if (!userSession) {
      openSignIn('Sign in to publish a request.')
      return
    }
    setFormError('')
    setShowComposer(true)
  }

  const closeComposer = () => {
    setFormError('')
    setShowComposer(false)
  }

  const openSignIn = (notice = '') => {
    setSignInError('')
    setAuthNotice(notice)
    setShowSignIn(true)
  }

  const closeSignIn = () => {
    setSignInError('')
    setShowSignIn(false)
  }

  const submitSignIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!signInEmail.trim() || !signInPassword.trim()) {
      setSignInError('Enter your email and password to continue.')
      return
    }

    setIsSigningIn(true)
    setSignInError('')
    try {
      const isSignUp = authMode === 'sign-up'
      const res = await fetch(isSignUp ? '/api/v1/auth/signup' : '/api/v1/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: signInEmail,
          password: signInPassword,
          ...(isSignUp ? { displayName: signUpName } : {}),
        }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        throw new Error(data.error?.message || 'Authentication failed')
      }

      if (isSignUp && data.data.emailConfirmationRequired) {
        setAuthNotice('Check your email to confirm your account, then sign in.')
        setSignInPassword('')
      } else {
        setUserSession(data.data.user)
        showToast(isSignUp ? 'Account Created' : 'Signed In', isSignUp ? 'Your account is ready.' : `Welcome back, ${data.data.user.name}!`, 'success')
        closeSignIn()
        setSignInEmail('')
        setSignInPassword('')
        setSignUpName('')
      }
    } catch (err: unknown) {
      const error = err as Error
      setSignInError(error.message || 'Failed to sign in. Please verify your credentials.')
    } finally {
      setIsSigningIn(false)
    }
  }

  const publishRequest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!requestTitle.trim() || !requestBudget.trim()) {
      setFormError('Item title and budget are required.')
      return
    }

    setIsSubmitting(true)
    setFormError('')
    try {
      await createRequest({
        title: requestTitle.trim(),
        category: requestCategory,
        budget: requestBudget.trim(),
        location: requestLocation.trim(),
        description: requestDesc.trim() || undefined,
      })
      refreshHeroRequests()
      showToast('Request Published', 'Your request is now live in the marketplace!', 'success')
      closeComposer()
      setRequestTitle('')
      setRequestBudget('')
      setRequestDesc('')
    } catch (err: unknown) {
      const error = err as Error
      setFormError(error.message || 'Failed to publish request. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const signOut = async () => {
    try {
      const response = await fetch('/api/v1/auth/session', { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Sign-out failed')
      setUserSession(null)
      showToast('Signed Out', 'Your session has ended.', 'success')
    } catch (err) {
      showToast('Sign-out failed', err instanceof Error ? err.message : 'Please try again.', 'error')
    }
  }

  const submitOffer = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!selectedRequest) return
    if (!userSession) {
      setSelectedRequest(null)
      openSignIn('Sign in to make an offer on this request.')
      return
    }

    const amount = Number(offerAmount.replace(/,/g, ''))
    if (!Number.isFinite(amount) || amount <= 0) {
      setOfferError('Enter a valid offer amount in KES.')
      return
    }

    setIsSubmittingOffer(true)
    setOfferError('')
    try {
      const response = await fetch(`/api/v1/requests/${selectedRequest.id}/offers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': crypto.randomUUID(),
        },
        body: JSON.stringify({ amount, notes: offerNotes.trim() || undefined }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) {
        throw new Error(result.error?.message ?? 'Could not submit your offer.')
      }

      showToast('Offer submitted', 'The requester can now review your offer.', 'success')
      setSelectedRequest(null)
      setOfferAmount('')
      setOfferNotes('')
      refresh()
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Could not submit your offer. Please try again.')
    } finally {
      setIsSubmittingOffer(false)
    }
  }

  return (
    <main data-theme={theme} style={motionStyle} className="motion-page min-h-screen bg-[#fbf8f3] text-[#211f1b]">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-[#e7e3dc] bg-[#fbf8f3]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1240px] items-center justify-between px-5 lg:px-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 rounded-lg text-[21px] font-semibold tracking-[-0.05em] text-[#211f1b] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ee642b]"
          >
            <FlipsideMark className="size-8" />
            <span>Flipside</span>
          </a>

          <nav className="hidden items-center gap-8 text-[13px] font-medium text-[#746f67] md:flex" aria-label="Main Navigation">
            <a className="text-[#211f1b] transition hover:text-[#ee642b]" href="#requests">
              Browse requests
            </a>
            <a className="transition hover:text-[#ee642b]" href="#how-it-works">
              How it works
            </a>
            <a className="transition hover:text-[#ee642b]" href="#safety">
              Trust & safety
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2.5">
            <button
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="grid size-10 shrink-0 place-items-center rounded-full border border-[#e7e3dc] text-[#746f67] hover:bg-[#f1ece4] focus-visible:ring-2 focus-visible:ring-[#ee642b] outline-none"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            {userSession ? (
              <button
                type="button"
                onClick={signOut}
                aria-label={`Sign out ${userSession.email}`}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-[#e7e3dc] bg-white/60 px-3.5 py-2 text-[12px] font-semibold text-[#211f1b] hover:bg-white"
              >
                <span className="size-2 rounded-full bg-emerald-400" />
                Sign out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openSignIn()}
                className="min-h-10 shrink-0 rounded-full border border-[#e7e3dc] px-3 py-2 text-[12px] font-semibold text-[#211f1b] hover:bg-white sm:px-3.5 sm:text-[13px] focus-visible:ring-2 focus-visible:ring-[#ee642b] outline-none"
              >
                Sign in
              </button>
            )}

            <button
              type="button"
              onClick={openComposer}
              className="min-h-10 shrink-0 rounded-full bg-[#ee642b] px-3 py-2.5 text-[12px] font-semibold text-white shadow-sm hover:bg-[#d9531e] sm:px-4 sm:text-[13px] focus-visible:ring-2 focus-visible:ring-white outline-none"
            >
              <span className="hidden sm:inline">Post request</span>
              <span className="sm:hidden">Post</span>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="hero-section mx-auto max-w-[1240px] px-5 pb-12 pt-14 lg:px-8 lg:pb-16 lg:pt-20">
        <div className="grid items-end gap-10 lg:grid-cols-[1fr_410px]">
          <div>
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#ead8cc] bg-[#fffaf6] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ee642b]">
              <Sparkles size={13} /> Reverse marketplace platform
            </div>
            <h1 className="max-w-[760px] text-[clamp(3.5rem,8vw,7.2rem)] font-medium leading-[0.91] tracking-[-0.075em]">
              Find what you need.<br />
              <span className="text-[#ee642b]">Closer to home.</span>
            </h1>
            <p className="mt-7 max-w-[510px] text-[17px] leading-7 text-[#746f67]">
              Post what you’re looking for. See real requests and offers from people in your community.
            </p>
          </div>

          <HeroMotion onPost={openComposer} requests={heroRequests} />
        </div>
      </section>

      {/* Requests Marketplace Section */}
      <section id="requests" className="border-t border-[#e7e3dc] bg-[#f4f0e9]">
        <div className="mx-auto max-w-[1240px] px-5 py-10 lg:px-8 lg:py-14">
          <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ee642b]">Live marketplace</p>
              <h2 className="text-3xl font-medium tracking-[-0.05em]">Open requests</h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => refresh()}
                disabled={loading}
                aria-label="Refresh requests feed"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#ded7cd] px-3 py-1.5 text-xs text-[#746f67] hover:bg-white disabled:opacity-50"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
              <p className="max-w-[300px] text-sm leading-6 text-[#8a847b] lg:text-right">
                Find a request you can fulfill, then send your best offer.
              </p>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="mb-8 flex flex-col gap-3 lg:flex-row">
            <div className="relative flex-1">
              <label htmlFor="search-requests" className="sr-only">
                Search requests
              </label>
              <Search size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#aaa39a]" />
              <input
                id="search-requests"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search for anything (e.g., iPhone, MacBook, apartment)..."
                className="h-12 w-full rounded-[13px] border border-[#e4dfd7] bg-[#faf9f7] pl-11 pr-4 text-sm outline-none transition focus:border-[#ee642b] focus:ring-2 focus:ring-[#ee642b]/20"
              />
            </div>
            <button
              type="button"
              aria-expanded={showFilters}
              onClick={() => setShowFilters(!showFilters)}
              className={`flex h-12 items-center justify-center gap-2 rounded-[13px] border px-5 text-sm font-semibold transition ${
                showFilters
                  ? 'border-[#ee642b] bg-[#fff5ef] text-[#ee642b]'
                  : 'border-[#e4dfd7] text-[#746f67] hover:border-[#ee642b]/50'
              }`}
            >
              <Filter size={16} /> Filters <ChevronDown size={15} />
            </button>
          </div>

          {showFilters && (
            <div className="mb-6 rounded-[13px] border border-[#ead8cc] bg-[#fffaf6] p-4 text-sm text-[#746f67]">
              Filter the public requests by category or search by item name.
            </div>
          )}

          {/* Category Pills */}
          <div className="mb-9 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Request categories">
            {categories.map((category) => (
              <button
                key={category}
                type="button"
                role="tab"
                aria-selected={activeCategory === category}
                onClick={() => setActiveCategory(category)}
                className={`whitespace-nowrap rounded-full px-4 py-2 text-[12px] font-semibold transition ${
                  activeCategory === category
                    ? 'bg-[#211f1b] text-white ring-2 ring-[#ee642b]'
                    : 'bg-[#f5f3ef] text-[#746f67] hover:bg-[#ebe7e0]'
                }`}
              >
                {category}
              </button>
            ))}
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-rose-200">
              <span className="text-sm">{error}</span>
              <button
                type="button"
                onClick={() => refresh()}
                className="rounded-lg bg-rose-500/20 px-3 py-1.5 text-xs font-semibold hover:bg-rose-500/30"
              >
                Retry
              </button>
            </div>
          )}

          {/* Loading Skeleton State */}
          {loading && items.length === 0 && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div key={i} className="animate-pulse rounded-[18px] border border-[#e7e3dc] bg-white p-5">
                  <div className="mb-5 h-10 w-10 rounded-full bg-[#f1ece4]" />
                  <div className="mb-4 flex items-center gap-3">
                    <div className="size-9 rounded-full bg-[#f1ece4]" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-1/3 rounded bg-[#f1ece4]" />
                      <div className="h-2 w-1/2 rounded bg-[#f7f4ef]" />
                    </div>
                  </div>
                  <div className="h-5 w-3/4 rounded bg-[#f1ece4]" />
                  <div className="mt-6 flex justify-between border-t border-[#eeeae4] pt-4">
                    <div className="h-4 w-1/4 rounded bg-[#f1ece4]" />
                    <div className="h-4 w-1/4 rounded bg-[#f1ece4]" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Grid Feed */}
          {(!loading || items.length > 0) && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((request) => (
                <article
                  key={request.id}
                  className="request-card group rounded-[18px] border border-[#e7e3dc] bg-[#fdfcfb] p-5 transition hover:-translate-y-1 hover:border-[#ee642b]/50 hover:shadow-[0_16px_35px_rgba(38,30,20,0.08)]"
                >
                  <div className="mb-5 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-10 place-items-center rounded-full bg-[#fff1e9] text-[#e85d04]">
                        <PackageSearch size={18} aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[11px] font-semibold text-[#746f67]">{request.category}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[10px] text-[#aaa39a]">
                          <MapPin size={11} /> {request.location}
                        </p>
                      </div>
                    </div>
                    <span className={`request-status request-status-${request.status}`}>
                      {request.status === 'completed' ? 'Completed' : request.status}
                    </span>
                  </div>

                  <h3 className="min-h-[54px] text-[18px] font-medium leading-6 tracking-[-0.035em] text-[#211f1b] dark:text-[#f5f5f5]">
                    {request.title}
                  </h3>
                  {request.description && (
                    <p className="mt-2 line-clamp-2 text-sm leading-5 text-[#746f67] dark:text-white/60">
                      {request.description}
                    </p>
                  )}

                  <div className="mt-5 flex items-end justify-between border-t border-[#eeeae4] pt-4">
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.12em] text-[#aaa39a]">Target budget</p>
                      <p className="mt-1 text-[17px] font-semibold tracking-[-0.03em] text-[#211f1b] dark:text-[#f5f5f5]">{request.budget}</p>
                    </div>
                    <div className="text-right">
                      <p className="mt-1 flex items-center gap-1 text-[10px] text-[#aaa39a]">
                        <Clock3 size={11} /> {request.time}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setOfferError('')
                      setSelectedRequest(request)
                    }}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-[11px] border border-[#e5dfd7] py-2.5 text-[12px] font-semibold text-[#746f67] transition group-hover:border-[#ee642b] group-hover:text-[#ee642b] focus-visible:ring-2 focus-visible:ring-[#ee642b] outline-none"
                  >
                    Make an offer <TrendingUp size={14} />
                  </button>
                </article>
              ))}
            </div>
          )}

          {/* Empty State */}
          {!loading && items.length === 0 && (
            <div className="rounded-[18px] border border-dashed border-[#dcd6cc] py-16 text-center text-sm text-[#8a847b]">
              <p className="font-semibold text-[#211f1b]">No requests match your search.</p>
              <p className="mt-1 text-xs text-[#746f67]">Try searching for other items or be the first to create one.</p>
              <button
                type="button"
                onClick={openComposer}
                className="mt-4 rounded-xl bg-[#ee642b] px-4 py-2 text-xs font-semibold text-white hover:bg-[#d9531e]"
              >
                Create new request
              </button>
            </div>
          )}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="mx-auto max-w-[1240px] px-5 py-16 lg:px-8 lg:py-24">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr] lg:items-start">
          <div>
            <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ee642b]">Simple by design</p>
            <h2 className="max-w-[320px] text-4xl font-medium leading-[1] tracking-[-0.06em]">The better way to buy.</h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="border-t-2 border-[#ee642b] pt-4">
              <span className="text-xs font-semibold text-[#ee642b]">01</span>
              <h3 className="mt-5 text-lg font-semibold">Say what you need</h3>
              <p className="mt-2 text-sm leading-6 text-[#746f67]">Set your budget, add the details, and publish your request.</p>
            </div>
            <div className="border-t-2 border-[#d8d2c8] pt-4">
              <span className="text-xs font-semibold text-[#aaa39a]">02</span>
              <h3 className="mt-5 text-lg font-semibold">Compare real offers</h3>
              <p className="mt-2 text-sm leading-6 text-[#746f67]">Sellers compete on price, quality, and speed. You pick the best match.</p>
            </div>
            <div id="safety" className="border-t-2 border-[#d8d2c8] pt-4">
              <span className="text-xs font-semibold text-[#aaa39a]">03</span>
              <h3 className="mt-5 text-lg font-semibold">Deal with confidence</h3>
              <p className="mt-2 text-sm leading-6 text-[#746f67]">Review the details and agree on the next step with the seller.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#e7e3dc] bg-[#f4f0e9] text-[#211f1b]">
        <div className="mx-auto flex max-w-[1240px] flex-col gap-8 px-5 py-10 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div>
            <a href="#top" className="flex items-center gap-2 text-xl font-semibold tracking-[-0.05em]">
              <FlipsideMark className="size-7" />
              Flipside
            </a>
            <p className="mt-2 text-xs uppercase tracking-[.18em] text-[#746f67]">The other side of commerce</p>
          </div>
          <div className="flex gap-6 text-xs text-[#746f67]">
            <a href="#requests" className="transition hover:text-[#ee642b]">Browse requests</a>
            <a href="#how-it-works" className="transition hover:text-[#ee642b]">How it works</a>
            <a href="#safety" className="transition hover:text-[#ee642b]">Safety</a>
          </div>
          <p className="text-[11px] text-[#746f67]">© 2026 Flipside marketplace. All rights reserved.</p>
        </div>
      </footer>

      {/* Accessible Sign-In Modal */}
      {showSignIn && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0d0d0d]/75 p-5 backdrop-blur-md"
          role="presentation"
          onClick={closeSignIn}
          onKeyDown={(event) => event.key === 'Escape' && closeSignIn()}
        >
          <div
            className="w-full max-w-md rounded-[22px] bg-white p-6 text-[#211f1b] shadow-2xl dark:bg-[#171717] dark:text-white"
            role="dialog"
            aria-modal="true"
            aria-labelledby="sign-in-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ee642b]">Welcome back</p>
                <h2 id="sign-in-title" className="mt-2 text-2xl font-medium tracking-[-0.04em]">
                  {authMode === 'sign-in' ? 'Sign in to Flipside' : 'Create your account'}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close sign-in form"
                onClick={closeSignIn}
                className="text-[#746f67] hover:text-[#211f1b] dark:text-white/60 dark:hover:text-white text-xl p-1"
              >
                ×
              </button>
            </div>

            {authNotice && <p className="mt-4 rounded-lg bg-[#fff1e9] p-3 text-sm text-[#8a3d12]">{authNotice}</p>}

            <form onSubmit={submitSignIn} className="mt-7">
              {authMode === 'sign-up' && (
                <label htmlFor="sign-up-name" className="mb-4 block text-xs font-semibold text-[#746f67] dark:text-white/70">
                  Your name
                  <input
                    id="sign-up-name"
                    autoComplete="name"
                    required
                    value={signUpName}
                    onChange={(event) => setSignUpName(event.target.value)}
                    className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                  />
                </label>
              )}
              <label htmlFor="sign-in-email" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                Email
                <input
                  ref={signInEmailRef}
                  id="sign-in-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={signInEmail}
                  onChange={(event) => setSignInEmail(event.target.value)}
                  className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </label>

              <label htmlFor="sign-in-password" className="mt-4 block text-xs font-semibold text-[#746f67] dark:text-white/70">
                Password
                <input
                  id="sign-in-password"
                  type="password"
                  autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'}
                  required
                  value={signInPassword}
                  onChange={(event) => setSignInPassword(event.target.value)}
                  className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </label>

              {signInError && (
                <p role="alert" className="mt-3 text-xs font-medium text-rose-500">
                  {signInError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSigningIn}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#ee642b] py-3.5 text-sm font-semibold text-white hover:bg-[#d9531e] disabled:opacity-50"
              >
                {isSigningIn && <Loader2 size={16} className="animate-spin" />}
                {authMode === 'sign-in' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'sign-in' ? 'sign-up' : 'sign-in')
                setSignInError('')
                setAuthNotice('')
              }}
              className="mt-4 w-full text-center text-xs font-semibold text-[#ee642b] hover:underline"
            >
              {authMode === 'sign-in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
            </button>
          </div>
        </div>
      )}

      {/* Accessible Request Composer Modal */}
      {showComposer && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0d0d0d]/75 p-5 backdrop-blur-md"
          role="presentation"
          onClick={closeComposer}
          onKeyDown={(event) => event.key === 'Escape' && closeComposer()}
        >
          <div
            className="w-full max-w-md rounded-[22px] bg-white p-6 shadow-2xl dark:bg-[#171717] dark:text-white"
            role="dialog"
            aria-modal="true"
            aria-labelledby="request-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ee642b]">New request</p>
                <h2 id="request-dialog-title" className="mt-2 text-2xl font-medium tracking-[-0.04em]">
                  What do you need?
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close request form"
                onClick={closeComposer}
                className="text-[#746f67] hover:text-[#211f1b] dark:text-white/60 dark:hover:text-white text-xl p-1"
              >
                ×
              </button>
            </div>

            <form onSubmit={publishRequest} className="mt-7 space-y-4">
              <div>
                <label htmlFor="request-title" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                  Item or service
                </label>
                <input
                  ref={requestTitleRef}
                  id="request-title"
                  value={requestTitle}
                  onChange={(event) => setRequestTitle(event.target.value)}
                  placeholder="e.g. A walnut dining table or MacBook Air"
                  required
                  className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="request-category" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                    Category
                  </label>
                  <select
                    id="request-category"
                    value={requestCategory}
                    onChange={(e) => setRequestCategory(e.target.value)}
                    className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-3 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                  >
                    {CategoryEnum.options.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="request-location" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                    Location
                  </label>
                  <input
                    id="request-location"
                    value={requestLocation}
                    onChange={(e) => setRequestLocation(e.target.value)}
                    placeholder="e.g. Nairobi, KE"
                    className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="request-budget" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                  Target budget
                </label>
                <input
                  id="request-budget"
                  value={requestBudget}
                  onChange={(event) => setRequestBudget(event.target.value)}
                  placeholder="e.g. KES 45,000"
                  required
                  className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </div>

              <div>
                <label htmlFor="request-desc" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                  Additional specifications (optional)
                </label>
                <textarea
                  id="request-desc"
                  rows={2}
                  value={requestDesc}
                  onChange={(e) => setRequestDesc(e.target.value)}
                  placeholder="Condition preference, delivery timelines, etc."
                  className="mt-2 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] p-3 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-500">
                  {formError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#ee642b] py-3.5 text-sm font-semibold text-white hover:bg-[#d9531e] disabled:opacity-50"
              >
                {isSubmitting && <Loader2 size={16} className="animate-spin" />}
                Publish request
              </button>
            </form>
          </div>
        </div>
      )}

      {selectedRequest && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#0d0d0d]/75 p-5 backdrop-blur-md"
          role="presentation"
          onClick={() => setSelectedRequest(null)}
          onKeyDown={(event) => event.key === 'Escape' && setSelectedRequest(null)}
        >
          <div
            className="w-full max-w-md rounded-[22px] bg-white p-6 text-[#211f1b] shadow-2xl dark:bg-[#171717] dark:text-white"
            role="dialog"
            aria-modal="true"
            aria-labelledby="offer-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#ee642b]">Marketplace request</p>
                <h2 id="offer-dialog-title" className="mt-2 text-2xl font-medium tracking-[-0.04em]">
                  {selectedRequest.title}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close offer form"
                onClick={() => setSelectedRequest(null)}
                className="p-1 text-xl text-[#746f67] hover:text-[#211f1b] dark:text-white/60 dark:hover:text-white"
              >
                ×
              </button>
            </div>
            <p className="mt-3 text-sm text-[#746f67] dark:text-white/60">
              Target budget: <strong className="text-[#211f1b] dark:text-white">{selectedRequest.budget}</strong>
            </p>
            {selectedRequest.description && (
              <p className="mt-3 text-sm leading-6 text-[#746f67] dark:text-white/70">{selectedRequest.description}</p>
            )}
            <form onSubmit={submitOffer} className="mt-6 space-y-4">
              <label htmlFor="offer-amount" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                Your offer (KES)
                <input
                  id="offer-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  value={offerAmount}
                  onChange={(event) => setOfferAmount(event.target.value)}
                  className="mt-2 h-12 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] px-4 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </label>
              <label htmlFor="offer-notes" className="block text-xs font-semibold text-[#746f67] dark:text-white/70">
                Note (optional)
                <textarea
                  id="offer-notes"
                  rows={3}
                  maxLength={500}
                  value={offerNotes}
                  onChange={(event) => setOfferNotes(event.target.value)}
                  className="mt-2 w-full rounded-[12px] border border-[#e4dfd7] bg-[#faf9f7] p-3 text-sm outline-none focus:border-[#ee642b] dark:border-white/10 dark:bg-[#212121] dark:text-white"
                />
              </label>
              {offerError && <p role="alert" className="text-xs font-medium text-rose-500">{offerError}</p>}
              <button
                type="submit"
                disabled={isSubmittingOffer}
                className="flex w-full items-center justify-center gap-2 rounded-[12px] bg-[#ee642b] py-3.5 text-sm font-semibold text-white hover:bg-[#d9531e] disabled:opacity-50"
              >
                {isSubmittingOffer && <Loader2 size={16} className="animate-spin" />}
                Submit offer
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  )
}
