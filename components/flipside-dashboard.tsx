'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowDownUp,
  ArrowRight,
  Check,
  Clock3,
  Compass,
  Filter,
  Loader2,
  LogOut,
  MapPin,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react'
import { DealPanel } from '@/components/deal-panel'
import { FlipsideMark } from '@/components/flipside-mark'
import { IntentComposer } from '@/components/intent-composer'
import { useToast } from '@/components/ui/toast'
import { useMarketplace } from '@/lib/hooks/use-marketplace'
import {
  type AuthUser,
  type CreateRequestInput,
  type IntentType,
  type MarketRequest,
} from '@/lib/db/types'

const intentTabs: Array<{ label: string; value: IntentType | 'all' }> = [
  { label: 'All needs', value: 'all' },
  { label: 'Goods & parts', value: 'GOODS_SOURCING' },
  { label: 'Errands & delivery', value: 'ERRAND_DELIVERY' },
  { label: 'Services', value: 'SERVICE_TASK' },
  { label: 'Cash + paperclip', value: 'CASH_PLUS_TRADE' },
]

const sampleIdeas: Array<{
  title: string
  category: CreateRequestInput['category']
  intentType: IntentType
  location: string
  budget: string
  initialOffer: string
  description: string
  tradeSweetenerDesc?: string
}> = [
  {
    title: 'Used 24-inch IPS monitor, clean panel',
    category: 'Electronics',
    intentType: 'GOODS_SOURCING',
    location: 'Thika / Nairobi',
    budget: '8500',
    initialOffer: '6500',
    description: '1080p, HDMI input, no dead pixels. Pickup around Thika Road.',
  },
  {
    title: 'Toyota alternator belt pickup before 4 PM',
    category: 'Vehicles',
    intentType: 'ERRAND_DELIVERY',
    location: 'Ngara, Nairobi',
    budget: '6500',
    initialOffer: '4800',
    description: 'Confirm the vehicle model and part number before purchase.',
  },
  {
    title: 'Business laptop with a mechanical keyboard',
    category: 'Electronics',
    intentType: 'CASH_PLUS_TRADE',
    location: 'Westlands, Nairobi',
    budget: '45000',
    initialOffer: '38000',
    tradeSweetenerDesc: 'Working 64GB SD card and a compact USB-C hub',
    description: 'Reliable 16GB RAM laptop; keyboard can be included in the bundle.',
  },
  {
    title: 'A focused UI audit for a small ecommerce store',
    category: 'Services',
    intentType: 'SERVICE_TASK',
    location: 'Remote · Kenya',
    budget: '12000',
    initialOffer: '9000',
    description: 'Review the checkout and product detail flow; return prioritized notes.',
  },
  {
    title: 'Genuine 35mm camera lens in good condition',
    category: 'Electronics',
    intentType: 'GOODS_SOURCING',
    location: 'Mombasa',
    budget: '18000',
    initialOffer: '14500',
    description: 'Share the mount, glass condition, and a recent photo before pickup.',
  },
]

const designContract = `<!--
THESIS: Make a real request and its firm ceiling the marketplace's primary object; refuse the seller-catalog default.
OWN-WORLD: Obsidian workbench surfaces, a cyan-to-violet directional mark, and ledger-like numeric alignment.
STORY: People state a need, compare actual offers, then discuss terms without mistaking agreement for escrow.
FIRST VIEWPORT: Brand and search above a structured-intent prompt; live request stream beside a persistent deal terminal.
FORM: Operate; the task brief pins the split-pane workspace, with compact widths switching between stream and deal views.
-->`

function currency(amount: number, currencyCode = 'KES') {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount)
}

function deadlineText(deadlineAt: string | null | undefined, now: number) {
  if (!deadlineAt) return 'No deadline'
  const remaining = Date.parse(deadlineAt) - now
  if (!Number.isFinite(remaining)) return 'Deadline unavailable'
  if (remaining <= 0) return 'Deadline passed'
  const hours = Math.floor(remaining / 3_600_000)
  const minutes = Math.floor((remaining % 3_600_000) / 60_000)
  return hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`
}

function relativeTime(value: string) {
  const elapsed = Math.max(0, Date.now() - Date.parse(value))
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`
}

function categoryLabel(intentType?: IntentType) {
  switch (intentType) {
    case 'ERRAND_DELIVERY': return 'Errand'
    case 'SERVICE_TASK': return 'Service'
    case 'CASH_PLUS_TRADE': return 'Cash + trade'
    default: return 'Goods sourcing'
  }
}

export default function FlipsideDashboard() {
  const { showToast } = useToast()
  const [intentType, setIntentType] = useState<IntentType | 'all'>('all')
  const [query, setQuery] = useState('')
  const [urgentOnly, setUrgentOnly] = useState(false)
  const [swapsOnly, setSwapsOnly] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [user, setUser] = useState<AuthUser | null>(null)
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [authEmail, setAuthEmail] = useState('')
  const [authPassword, setAuthPassword] = useState('')
  const [authName, setAuthName] = useState('')
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const authDialogRef = useRef<HTMLDialogElement>(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerBusy, setComposerBusy] = useState(false)
  const [composerSeed, setComposerSeed] = useState<Partial<CreateRequestInput> | undefined>()
  const [selectedRequest, setSelectedRequest] = useState<MarketRequest | null>(null)
  const [dealRefreshKey, setDealRefreshKey] = useState(0)
  const [offerRequest, setOfferRequest] = useState<MarketRequest | null>(null)
  const [offerAmount, setOfferAmount] = useState('')
  const [offerNotes, setOfferNotes] = useState('')
  const [offerBusy, setOfferBusy] = useState(false)
  const [offerError, setOfferError] = useState('')
  const offerDialogRef = useRef<HTMLDialogElement>(null)
  const [mobileView, setMobileView] = useState<'stream' | 'deal'>('stream')
  const [guideDismissed, setGuideDismissed] = useState(false)
  const [capabilityNotice, setCapabilityNotice] = useState('')
  const { items, loading, error, refresh, createRequest } = useMarketplace(intentType, query)

  const visibleRequests = useMemo(() => items.filter((item) => {
    if (swapsOnly && !item.hasTradeSweetener) return false
    if (urgentOnly) {
      if (!item.deadlineAt) return false
      const remaining = Date.parse(item.deadlineAt) - now
      if (remaining <= 0 || remaining > 4 * 60 * 60 * 1000) return false
    }
    return true
  }), [items, now, swapsOnly, urgentOnly])
  const visibleIdeas = useMemo(() => sampleIdeas.filter((idea) => {
    if (intentType !== 'all' && idea.intentType !== intentType) return false
    const searchText = `${idea.title} ${idea.description} ${idea.location}`.toLowerCase()
    return !query.trim() || searchText.includes(query.trim().toLowerCase())
  }), [intentType, query])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    let active = true
    fetch('/api/v1/auth/session', { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Session unavailable')
        return result.data as AuthUser | null
      })
      .then((session) => { if (active) setUser(session) })
      .catch(() => { if (active) setUser(null) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!capabilityNotice) return
    const timer = window.setTimeout(() => setCapabilityNotice(''), 5200)
    return () => window.clearTimeout(timer)
  }, [capabilityNotice])

  useEffect(() => {
    const dialog = authDialogRef.current
    if (!dialog) return
    if (authOpen && !dialog.open) {
      dialog.showModal()
      requestAnimationFrame(() => dialog.querySelector<HTMLInputElement>('#auth-email, #auth-name')?.focus())
    } else if (!authOpen && dialog.open) {
      dialog.close()
    }
  }, [authOpen, authMode])

  useEffect(() => {
    const dialog = offerDialogRef.current
    if (!dialog) return
    if (offerRequest && !dialog.open) {
      dialog.showModal()
      requestAnimationFrame(() => dialog.querySelector<HTMLInputElement>('#offer-amount')?.focus())
    } else if (!offerRequest && dialog.open) {
      dialog.close()
    }
  }, [offerRequest])

  const requireUser = (message: string) => {
    if (user) return true
    setAuthMode('sign-in')
    setAuthNotice(message)
    setAuthError('')
    setAuthOpen(true)
    return false
  }

  const openComposer = (seed?: Partial<CreateRequestInput>) => {
    if (!requireUser('Sign in to publish an intent.')) return
    setComposerSeed(seed)
    setComposerOpen(true)
  }

  const publishIntent = async (input: CreateRequestInput) => {
    setComposerBusy(true)
    try {
      const created = await createRequest(input)
      setSelectedRequest(created)
      setMobileView('deal')
      setComposerOpen(false)
      setComposerSeed(undefined)
      showToast('Intent published', 'Your request is now visible in the marketplace.', 'success')
    } finally {
      setComposerBusy(false)
    }
  }

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    try {
      const isSignUp = authMode === 'sign-up'
      const response = await fetch(isSignUp ? '/api/v1/auth/signup' : '/api/v1/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authEmail,
          password: authPassword,
          ...(isSignUp ? { displayName: authName } : {}),
        }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Authentication failed.')
      if (isSignUp && result.data.emailConfirmationRequired) {
        setAuthNotice('Check your email to confirm your account, then sign in.')
        setAuthPassword('')
        return
      }
      const nextUser = (isSignUp ? result.data.user : result.data) as AuthUser
      setUser(nextUser)
      setAuthOpen(false)
      setAuthEmail('')
      setAuthPassword('')
      setAuthName('')
      showToast(isSignUp ? 'Account created' : 'Signed in', `Welcome${nextUser.name ? `, ${nextUser.name}` : ''}.`, 'success')
    } catch (authFailure) {
      setAuthError(authFailure instanceof Error ? authFailure.message : 'Could not complete sign in.')
    } finally {
      setAuthBusy(false)
    }
  }

  const signOut = async () => {
    try {
      const response = await fetch('/api/v1/auth/session', { method: 'DELETE' })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Sign-out failed.')
      setUser(null)
      setSelectedRequest(null)
      setMobileView('stream')
      showToast('Signed out', 'Your session has ended.', 'success')
    } catch (signOutError) {
      showToast('Sign-out failed', signOutError instanceof Error ? signOutError.message : 'Please try again.', 'error')
    }
  }

  const openOffer = (request: MarketRequest) => {
    if (!requireUser('Sign in to make an offer.')) return
    setOfferRequest(request)
    setOfferAmount(request.initialOfferAmount ? String(request.initialOfferAmount) : '')
    setOfferNotes('')
    setOfferError('')
  }

  const submitOffer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!offerRequest) return
    const amount = Number(offerAmount.replace(/,/g, ''))
    if (!Number.isFinite(amount) || amount <= 0 || amount > offerRequest.budgetAmount) {
      setOfferError(`Enter an amount above zero and no higher than ${currency(offerRequest.budgetAmount, offerRequest.currency)}.`)
      return
    }
    setOfferBusy(true)
    setOfferError('')
    try {
      const response = await fetch(`/api/v1/requests/${offerRequest.id}/offers`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-idempotency-key': crypto.randomUUID(),
        },
        body: JSON.stringify({ amount, ...(offerNotes.trim() ? { notes: offerNotes.trim() } : {}) }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(result.error?.message ?? 'Could not submit your offer.')
      setSelectedRequest(offerRequest)
      setMobileView('deal')
      setOfferRequest(null)
      setDealRefreshKey((value) => value + 1)
      void refresh()
      showToast('Offer submitted', 'The requester can now review your offer.', 'success')
    } catch (submitError) {
      setOfferError(submitError instanceof Error ? submitError.message : 'Could not submit your offer.')
    } finally {
      setOfferBusy(false)
    }
  }

  const chooseRequest = (request: MarketRequest) => {
    setSelectedRequest(request)
    setMobileView('deal')
  }

  const selectIdea = (idea: (typeof sampleIdeas)[number]) => {
    openComposer({
      title: idea.title,
      category: idea.category,
      intentType: idea.intentType,
      location: idea.location,
      budget: idea.budget,
      initialOffer: idea.initialOffer,
      description: idea.description,
      ...(idea.tradeSweetenerDesc ? { tradeSweetenerDesc: idea.tradeSweetenerDesc } : {}),
    })
  }

  return (
    <main className="marketplace-app">
      <span hidden aria-hidden="true" dangerouslySetInnerHTML={{ __html: designContract }} />
      <header className="market-header">
        <div className="market-header-inner">
          <a className="brand-lockup" href="/" aria-label="Flipside home">
            <FlipsideMark className="brand-symbol" />
            <span className="brand-name">flipside</span>
          </a>

          <label className="global-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search marketplace needs</span>
            <input
              type="search"
              maxLength={100}
              placeholder="Search what people need…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <nav className="intent-nav" aria-label="Intent categories">
            {intentTabs.map((tab) => (
              <button
                type="button"
                key={tab.value}
                className={`intent-nav-item ${intentType === tab.value ? 'is-selected' : ''}`}
                aria-pressed={intentType === tab.value}
                onClick={() => setIntentType(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          <div className="account-controls">
            <span className="dual-role-label">Buyer <span>·</span> fulfiller</span>
            {user ? (
              <>
                <button type="button" className="account-pill" onClick={signOut} title="Sign out">
                  <span className="account-avatar" aria-hidden="true">{user.name.slice(0, 1).toUpperCase()}</span>
                  <span className="account-name">{user.name}</span>
                  <LogOut size={14} aria-hidden="true" />
                </button>
              </>
            ) : (
              <button type="button" className="signin-link" onClick={() => requireUser('Sign in or create an account to participate.')}>
                Sign in
              </button>
            )}
            <button type="button" className="button-primary post-intent-button" onClick={() => openComposer()}>
              <Plus size={16} strokeWidth={2.5} />
              <span>Post intent</span>
            </button>
          </div>
        </div>
        <div className="mobile-search-wrap">
          <label className="global-search">
            <Search size={17} aria-hidden="true" />
            <span className="sr-only">Search marketplace needs</span>
            <input
              type="search"
              maxLength={100}
              placeholder="Search needs, services, errands…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <nav className="mobile-intent-nav" aria-label="Intent categories">
            {intentTabs.map((tab) => (
              <button
                type="button"
                key={tab.value}
                className={`intent-nav-item ${intentType === tab.value ? 'is-selected' : ''}`}
                aria-pressed={intentType === tab.value}
                onClick={() => setIntentType(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <section className="intent-command" aria-labelledby="command-title">
        <div className="command-copy">
          <div className="command-mark"><ArrowDownUp size={18} /></div>
          <div>
            <h1 id="command-title">Commerce starts with what you need.</h1>
            <p>Set the ceiling. Let the right people come to you.</p>
          </div>
        </div>
        <button type="button" className="command-launch" onClick={() => openComposer()}>
          <span className="command-plus"><Plus size={17} /></span>
          <span className="command-preview"><b>I want…</b><span>Describe an item, service, or errand</span></span>
          <span className="command-separator" />
          <span className="command-preview command-budget"><b>I have only…</b><span>Set your hard ceiling</span></span>
          <span className="command-shortcut">Create intent <ArrowRight size={15} /></span>
        </button>
      </section>

      <div className="workspace-heading">
        <div>
          <h2>Live flip stream</h2>
          <p>Open needs, clear ceilings, direct offers.</p>
        </div>
        <div className="workspace-status">
          <span className="connection-indicator" />
          <span>Open requests</span>
          <button type="button" className="refresh-button" onClick={() => void refresh()} aria-label="Refresh marketplace">
            <span className="sr-only">Refresh marketplace</span><RefreshCw size={15} />
          </button>
        </div>
      </div>

      <div className="workspace-grid">
        <section className={`stream-pane ${mobileView === 'deal' ? 'mobile-hidden' : ''}`} aria-label="Marketplace requests">
          <div className="stream-toolbar">
            <div className="filter-heading">
              <Filter size={15} aria-hidden="true" />
              <span>Refine stream</span>
            </div>
            <div className="filter-pills" aria-label="Request filters">
              <button
                type="button"
                className={`filter-pill ${urgentOnly ? 'is-active' : ''}`}
                aria-pressed={urgentOnly}
                onClick={() => setUrgentOnly((value) => !value)}
              >
                <Clock3 size={13} /> Deadline &lt; 4h
              </button>
              <button
                type="button"
                className={`filter-pill ${swapsOnly ? 'is-active' : ''}`}
                aria-pressed={swapsOnly}
                onClick={() => setSwapsOnly((value) => !value)}
              >
                <ArrowDownUp size={13} /> Open to swaps
              </button>
              <button
                type="button"
                className="filter-pill filter-unavailable"
                onClick={() => setCapabilityNotice('Nearby matching is not available yet. Search by the location label shown on each request.')}
              >
                <Compass size={13} /> Near me
              </button>
              <button
                type="button"
                className="filter-pill filter-unavailable"
                onClick={() => setCapabilityNotice('Escrow is not connected. Offers are agreements between participants; Flipside does not hold funds.')}
              >
                <ShieldAlert size={13} /> Escrow funded
              </button>
            </div>
          </div>

          {!guideDismissed && (
            <div className="how-it-works">
              <div className="how-label"><Sparkles size={14} /><span>How Flipside works</span></div>
              <div className="how-step"><span>1</span><p>Set a need &amp; ceiling</p></div>
              <ArrowRight className="how-arrow" size={14} />
              <div className="how-step"><span>2</span><p>Compare real offers</p></div>
              <ArrowRight className="how-arrow" size={14} />
              <div className="how-step"><span>3</span><p>Agree terms directly</p></div>
              <button type="button" onClick={() => setGuideDismissed(true)} aria-label="Dismiss how Flipside works">
                <X size={15} />
              </button>
            </div>
          )}

          <div className="stream-list">
            {loading && items.length === 0 && (
              <div className="stream-loading" role="status">
                <Loader2 className="animate-spin" size={19} />
                <span>Loading open needs…</span>
              </div>
            )}
            {error && (
              <div className="stream-error" role="alert">
                <p>Couldn’t load the marketplace.</p>
                <span>{error}</span>
                <button type="button" onClick={() => void refresh()}>Try again</button>
              </div>
            )}
            {!loading && !error && visibleRequests.length === 0 && items.length > 0 && (
              <div className="empty-filter-state">
                <Filter size={18} />
                <p>No requests match these filters.</p>
                <button type="button" onClick={() => { setUrgentOnly(false); setSwapsOnly(false) }}>Clear filters</button>
              </div>
            )}
            {!loading && !error && items.length === 0 && (
              <div className="sample-ideas">
                <div className="empty-feed-intro">
                  <span className="empty-glyph"><ArrowDownUp size={20} /></span>
                  <div>
                    <h3>No live needs in this view yet.</h3>
                    <p>{visibleIdeas.length
                      ? 'These are clearly marked examples to help you shape a useful request. They are not live listings.'
                      : 'No example prompts match this search or category. Clear the search to browse all examples.'}</p>
                  </div>
                </div>
                {visibleIdeas.map((idea) => (
                  <article className="idea-row" key={idea.title}>
                    <div className="idea-main">
                      <span className="example-tag">Example</span>
                      <h4>{idea.title}</h4>
                      <p><MapPin size={13} /> {idea.location} <span>·</span> {categoryLabel(idea.intentType)}</p>
                    </div>
                    <div className="idea-budget">
                      <span>Ceiling</span>
                      <strong>{currency(Number(idea.budget))}</strong>
                    </div>
                    <button type="button" className="idea-action" onClick={() => selectIdea(idea)}>
                      Use idea <ArrowRight size={14} />
                    </button>
                  </article>
                ))}
              </div>
            )}
            {visibleRequests.map((request) => {
              const isSelected = selectedRequest?.id === request.id
              const deadline = deadlineText(request.deadlineAt, now)
              const expired = deadline === 'Deadline passed'
              return (
                <article className={`request-card ${isSelected ? 'is-selected' : ''}`} key={request.id}>
                  <div className="request-card-top">
                    <div className="request-kind"><span className="kind-dot" />{categoryLabel(request.intentType)}</div>
                    <span className="request-created">{relativeTime(request.createdAt)}</span>
                  </div>
                  <button type="button" className="request-title-button" onClick={() => chooseRequest(request)}>
                    <h3>{request.title}</h3>
                  </button>
                  {request.description && <p className="request-description">{request.description}</p>}
                  <div className="request-facts">
                    <div className="request-fact">
                      <span>I have only</span>
                      <strong className="tabular">{currency(request.budgetAmount, request.currency)}</strong>
                    </div>
                    <div className="request-fact">
                      <span>Opening cash</span>
                      <strong className="tabular">
                        {typeof request.initialOfferAmount === 'number' && request.initialOfferAmount > 0
                          ? currency(request.initialOfferAmount, request.currency)
                          : 'Not specified'}
                      </strong>
                    </div>
                    {request.hasTradeSweetener && (
                      <div className="request-fact request-swap">
                        <span>Paperclip offer</span>
                        <strong>{request.tradeSweetenerDesc || 'Trade considered'}</strong>
                      </div>
                    )}
                  </div>
                  <div className="request-foot">
                    <div className="request-meta">
                      <span className="location-meta"><MapPin size={13} />{request.location}</span>
                      <span className={`deadline-meta ${expired ? 'is-expired' : ''}`}><Clock3 size={13} />{deadline}</span>
                      {typeof request.offerCount === 'number' && (
                        <span className="offer-count"><MessageCircle size={13} />{request.offerCount} {request.offerCount === 1 ? 'offer' : 'offers'}</span>
                      )}
                    </div>
                    <div className="request-actions">
                      <span className="no-escrow-label"><ShieldAlert size={13} />No escrow</span>
                      <button type="button" className="button-secondary request-chat-button" onClick={() => chooseRequest(request)}>
                        <MessageCircle size={14} /> Open deal
                      </button>
                      <button type="button" className="button-primary request-offer-button" onClick={() => openOffer(request)}>
                        <ArrowRight size={14} /> Make offer
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
            {loading && items.length > 0 && <p className="refreshing-label"><Loader2 size={13} className="animate-spin" />Updating stream…</p>}
          </div>
        </section>

        <div className={`deal-pane-wrap ${mobileView === 'deal' ? 'mobile-deal-visible' : 'mobile-hidden'}`}>
          <DealPanel
            key={`${selectedRequest?.id ?? 'empty'}-${dealRefreshKey}`}
            request={selectedRequest}
            userId={user?.id ?? null}
            onClose={() => {
              setSelectedRequest(null)
              setMobileView('stream')
            }}
            onRequestUpdated={() => {
              void refresh()
              setDealRefreshKey((value) => value + 1)
            }}
            showToast={showToast}
          />
        </div>
      </div>

      <footer className="market-footer">
        <p><span className="footer-mark">f.</span> Flipside · The other side of commerce</p>
        <p className="footer-truth"><ShieldAlert size={14} /> Offers are not escrow. No funds are held or moved.</p>
      </footer>

      <nav className="mobile-tabs" aria-label="Workspace navigation">
        <button type="button" className={mobileView === 'stream' ? 'is-active' : ''} onClick={() => setMobileView('stream')}>
          <Search size={18} /><span>Stream</span>
        </button>
        <button type="button" className={mobileView === 'deal' ? 'is-active' : ''} onClick={() => setMobileView('deal')}>
          <MessageCircle size={18} /><span>Deal</span>
        </button>
      </nav>

      {capabilityNotice && (
        <div className="capability-toast" role="status">
          <ShieldAlert size={16} /><p>{capabilityNotice}</p>
          <button type="button" onClick={() => setCapabilityNotice('')} aria-label="Dismiss notice"><X size={15} /></button>
        </div>
      )}

      <IntentComposer
        open={composerOpen}
        busy={composerBusy}
        seed={composerSeed}
        onClose={() => {
          setComposerOpen(false)
          setComposerSeed(undefined)
        }}
        onSubmit={publishIntent}
      />

      {offerRequest && (
          <dialog ref={offerDialogRef} className="offer-dialog" aria-labelledby="offer-title"
            onCancel={(event) => { event.preventDefault(); if (!offerBusy) setOfferRequest(null) }}
            onClose={() => setOfferRequest(null)}
            onClick={(event) => { if (event.target === offerDialogRef.current && !offerBusy) setOfferRequest(null) }}>
            <div className="offer-dialog-heading">
              <div>
                <p className="dialog-eyebrow">Respond to request</p>
                <h2 id="offer-title">Make a clear offer.</h2>
                <p>{offerRequest.title}</p>
              </div>
              <button type="button" className="icon-control" onClick={() => setOfferRequest(null)} disabled={offerBusy} aria-label="Close offer form">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitOffer} className="offer-dialog-form">
              <div className="offer-ceiling-row">
                <span>Request ceiling</span>
                <strong className="tabular">{currency(offerRequest.budgetAmount, offerRequest.currency)}</strong>
              </div>
              <label className="field-label" htmlFor="offer-amount">
                Your cash offer · {offerRequest.currency}
                <input
                  id="offer-amount"
                  className="field-input mt-2 tabular"
                  inputMode="decimal"
                  max={offerRequest.budgetAmount}
                  min="0.01"
                  placeholder="6,500"
                  required
                  value={offerAmount}
                  onChange={(event) => setOfferAmount(event.target.value)}
                />
              </label>
              <label className="field-label" htmlFor="offer-notes">
                Details that help the requester decide
                <textarea
                  id="offer-notes"
                  className="field-input mt-2 min-h-24 resize-y py-3"
                  maxLength={500}
                  placeholder="Availability, condition, delivery plan, or swap terms"
                  value={offerNotes}
                  onChange={(event) => setOfferNotes(event.target.value)}
                />
              </label>
              {offerError && <p className="form-error" role="alert">{offerError}</p>}
              <p className="offer-safety-note"><ShieldAlert size={15} />An offer is not a payment or escrow commitment.</p>
              <button type="submit" className="button-primary offer-submit" disabled={offerBusy}>
                {offerBusy ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                {offerBusy ? 'Submitting offer…' : 'Submit offer'}
              </button>
            </form>
          </dialog>
      )}

      <dialog ref={authDialogRef} className="offer-dialog auth-dialog" aria-labelledby="auth-title"
        onCancel={(event) => { event.preventDefault(); if (!authBusy) setAuthOpen(false) }}
        onClose={() => setAuthOpen(false)}
        onClick={(event) => { if (event.target === authDialogRef.current && !authBusy) setAuthOpen(false) }}>
            <div className="offer-dialog-heading">
              <div>
                <p className="dialog-eyebrow">One account · both sides</p>
                <h2 id="auth-title">{authMode === 'sign-in' ? 'Welcome back.' : 'Join Flipside.'}</h2>
                <p>{authNotice || 'Sign in to post needs, make offers, and talk through terms.'}</p>
              </div>
              <button type="button" className="icon-control" onClick={() => setAuthOpen(false)} disabled={authBusy} aria-label="Close sign-in">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submitAuth} className="offer-dialog-form">
              {authMode === 'sign-up' && (
                <label className="field-label" htmlFor="auth-name">
                  Name
                  <input id="auth-name" className="field-input mt-2" autoComplete="name" maxLength={80} required value={authName} onChange={(event) => setAuthName(event.target.value)} />
                </label>
              )}
              <label className="field-label" htmlFor="auth-email">
                Email
                <input id="auth-email" className="field-input mt-2" type="email" autoComplete="email" maxLength={254} required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} />
              </label>
              <label className="field-label" htmlFor="auth-password">
                Password
                <input id="auth-password" className="field-input mt-2" type="password" autoComplete={authMode === 'sign-in' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
              </label>
              {authError && <p className="form-error" role="alert">{authError}</p>}
              <button type="submit" className="button-primary offer-submit" disabled={authBusy}>
                {authBusy ? <Loader2 className="animate-spin" size={16} /> : null}
                {authBusy ? 'Please wait…' : authMode === 'sign-in' ? 'Sign in' : 'Create account'}
              </button>
            </form>
            <p className="auth-switch">
              {authMode === 'sign-in' ? 'New to Flipside?' : 'Already have an account?'}
              <button type="button" onClick={() => {
                setAuthMode((mode) => mode === 'sign-in' ? 'sign-up' : 'sign-in')
                setAuthError('')
                setAuthNotice('')
              }}>
                {authMode === 'sign-in' ? 'Create account' : 'Sign in'}
              </button>
            </p>
      </dialog>
    </main>
  )
}
