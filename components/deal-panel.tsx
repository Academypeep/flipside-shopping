'use client'

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  CircleHelp,
  Clock3,
  ImagePlus,
  LockKeyhole,
  MessageCircle,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react'
import type { ConversationMessage, MarketRequest, Offer } from '@/lib/db/types'
import type { ToastType } from '@/components/ui/toast'

interface DealPanelProps {
  request: MarketRequest | null
  userId: string | null
  onClose: () => void
  onRequestUpdated: () => void
  showToast: (title: string, message?: string, type?: ToastType) => void
}

interface OfferResponse {
  offers: Offer[]
  canAccept: boolean
}

function currency(amount: number, currencyCode: string) {
  return new Intl.NumberFormat('en-KE', {
    style: 'currency',
    currency: currencyCode,
    maximumFractionDigits: 0,
  }).format(amount)
}

function deadlineLabel(value: string | null | undefined) {
  if (!value) return 'No deadline set'
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Deadline unavailable'
  const difference = date.getTime() - Date.now()
  if (difference <= 0) return 'Deadline passed'
  const hours = Math.floor(difference / 3_600_000)
  const minutes = Math.floor((difference % 3_600_000) / 60_000)
  return hours > 0 ? `${hours}h ${minutes}m remaining` : `${minutes}m remaining`
}

function resultError(result: { error?: { message?: string } }, fallback: string) {
  return result.error?.message ?? fallback
}

export function DealPanel({
  request,
  userId,
  onClose,
  onRequestUpdated,
  showToast,
}: DealPanelProps) {
  const reduceMotion = useReducedMotion()
  const [offerState, setOfferState] = useState<OfferResponse>({ offers: [], canAccept: false })
  const [loadingOffers, setLoadingOffers] = useState(false)
  const [activeOfferId, setActiveOfferId] = useState<string | null>(null)
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [messageText, setMessageText] = useState('')
  const [counterOpen, setCounterOpen] = useState(false)
  const [counterAmount, setCounterAmount] = useState('')
  const [counterTrade, setCounterTrade] = useState(false)
  const [counterTerms, setCounterTerms] = useState('')
  const [counterEta, setCounterEta] = useState('')
  const [sending, setSending] = useState(false)
  const [accepting, setAccepting] = useState(false)
  const [showEscrowNotice, setShowEscrowNotice] = useState(false)
  const [showProofNotice, setShowProofNotice] = useState(false)
  const [error, setError] = useState('')

  const activeOffer = useMemo(
    () => offerState.offers.find((offer) => offer.id === activeOfferId) ?? null,
    [activeOfferId, offerState.offers],
  )

  const loadMessages = useCallback(async (id: string, silent = false) => {
    if (!silent) setLoadingMessages(true)
    try {
      const response = await fetch(`/api/v1/conversations/${id}/messages`, { cache: 'no-store' })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(resultError(result, 'Could not load messages.'))
      setMessages(result.data as ConversationMessage[])
      setError('')
    } catch (loadError) {
      if (!silent) setError(loadError instanceof Error ? loadError.message : 'Could not load messages.')
    } finally {
      if (!silent) setLoadingMessages(false)
    }
  }, [])

  useEffect(() => {
    if (!request) {
      setOfferState({ offers: [], canAccept: false })
      setActiveOfferId(null)
      setConversationId(null)
      setMessages([])
      setError('')
      return
    }

    let active = true
    setLoadingOffers(true)
    setOfferState({ offers: [], canAccept: false })
    setActiveOfferId(null)
    setConversationId(null)
    setMessages([])
    setError('')

    fetch(`/api/v1/requests/${request.id}/offers`, { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !result.success) throw new Error(resultError(result, 'Sign in to view offers.'))
        return result.data as OfferResponse
      })
      .then((data) => {
        if (active) setOfferState(data)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load offers.')
      })
      .finally(() => {
        if (active) setLoadingOffers(false)
      })

    return () => { active = false }
  }, [request])

  useEffect(() => {
    if (!conversationId) return
    void loadMessages(conversationId)
    const timer = window.setInterval(() => void loadMessages(conversationId, true), 6_000)
    return () => window.clearInterval(timer)
  }, [conversationId, loadMessages])

  if (!request) {
    return (
      <section className="deal-empty panel-surface hidden md:flex" aria-label="Deal workspace">
        <div className="max-w-xs text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] text-[var(--accent-cyan)]">
            <MessageCircle size={23} />
          </span>
          <h2 className="mt-5 text-lg font-semibold">Your deal, in context.</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
            Choose a request to review offers and open a private conversation with its participants.
          </p>
        </div>
      </section>
    )
  }

  const openConversation = async (offer: Offer) => {
    setError('')
    setActiveOfferId(offer.id)
    setMessages([])
    try {
      const response = await fetch('/api/v1/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ offerId: offer.id }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(resultError(result, 'Could not open this conversation.'))
      setConversationId(result.data.id as string)
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : 'Could not open this conversation.')
    }
  }

  const sendMessage = async (
    event: FormEvent<HTMLFormElement>,
    messageType: 'text' | 'counter_offer' = 'text',
    metadata: Record<string, unknown> = {},
    body = messageText,
  ) => {
    event.preventDefault()
    if (!conversationId || !body.trim()) return
    setSending(true)
    setError('')
    try {
      const response = await fetch(`/api/v1/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: body.trim(), messageType, metadata }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(resultError(result, 'Could not send your message.'))
      setMessages((current) => [...current, result.data as ConversationMessage])
      setMessageText('')
      setCounterOpen(false)
      setCounterAmount('')
      setCounterTrade(false)
      setCounterTerms('')
      setCounterEta('')
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send your message.')
    } finally {
      setSending(false)
    }
  }

  const submitCounter = (event: FormEvent<HTMLFormElement>) => {
    const amount = Number(counterAmount.replace(/,/g, ''))
    if (!Number.isFinite(amount) || amount <= 0) {
      event.preventDefault()
      setError('Enter a positive KES counter-offer.')
      return
    }
    if (amount > request.budgetAmount) {
      event.preventDefault()
      setError('A counter-offer cannot exceed the request ceiling.')
      return
    }
    const summary = `Counter-proposal: ${currency(amount, request.currency)}${counterTrade && counterTerms ? ` + ${counterTerms}` : ''}${counterEta ? ` · ETA ${new Date(counterEta).toLocaleString()}` : ''}`
    void sendMessage(event, 'counter_offer', {
      amount,
      currency: request.currency,
      acceptsTrade: counterTrade,
      tradeTerms: counterTrade ? counterTerms.trim() : '',
      estimatedDeliveryAt: counterEta ? new Date(counterEta).toISOString() : null,
    }, summary)
  }

  const acceptActiveOffer = async () => {
    if (!request || !activeOffer) return
    setAccepting(true)
    setError('')
    try {
      const response = await fetch(`/api/v1/requests/${request.id}/offers/${activeOffer.id}/accept`, {
        method: 'POST',
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(resultError(result, 'Could not accept this offer.'))
      setOfferState((current) => ({
        ...current,
        offers: current.offers.map((offer) => ({
          ...offer,
          status: offer.id === activeOffer.id ? 'accepted' : offer.status === 'pending' ? 'declined' : offer.status,
        })),
      }))
      showToast('Offer accepted', 'No payment was taken or held. Escrow is not connected.', 'success')
      onRequestUpdated()
    } catch (acceptError) {
      setError(acceptError instanceof Error ? acceptError.message : 'Could not accept this offer.')
    } finally {
      setAccepting(false)
    }
  }

  const sendExactMatch = async () => {
    if (offerState.canAccept && activeOffer) {
      await acceptActiveOffer()
      return
    }
    if (activeOffer) {
      setMessageText(`I can fulfill this request at ${currency(activeOffer.amount, request.currency)}. Let’s confirm the details here.`)
    } else {
      showToast('Choose an offer first', 'Open a deal conversation to match its terms.', 'info')
    }
  }

  const isExpired = request.deadlineAt ? Date.parse(request.deadlineAt) <= Date.now() : false

  return (
    <>
      <motion.section
        initial={reduceMotion ? false : { opacity: 0, x: 8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        className="deal-panel panel-surface"
        aria-label="Deal workspace"
      >
        <div className="deal-header">
          <div className="flex items-start gap-3">
            <button type="button" className="icon-control md:hidden" onClick={onClose} aria-label="Back to request stream">
              <ChevronLeft size={18} />
            </button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="status-dot" aria-hidden="true" />
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
                  Contextual deal
                </p>
              </div>
              <h2 className="mt-2 line-clamp-2 text-lg font-semibold leading-6 tracking-[-0.025em]">
                {request.title}
              </h2>
            </div>
            <button type="button" className="icon-control hidden md:grid" onClick={onClose} aria-label="Clear selected request">
              <X size={17} />
            </button>
          </div>
          <div className="deal-terms">
            <div>
              <span>Hard ceiling</span>
              <strong className="tabular-nums">{currency(request.budgetAmount, request.currency)}</strong>
            </div>
            <div>
              <span>Deadline</span>
              <strong className={isExpired ? 'text-[var(--accent-amber)]' : ''}>
                <Clock3 size={13} aria-hidden="true" /> {deadlineLabel(request.deadlineAt)}
              </strong>
            </div>
            <div>
              <span>Payment protection</span>
              <strong className="text-[var(--accent-amber)]">
                <ShieldAlert size={14} aria-hidden="true" /> Not connected
              </strong>
            </div>
          </div>
          <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-[var(--text-tertiary)]">
            <CircleHelp className="mt-0.5 size-3.5 shrink-0" />
            An accepted offer is an agreement between participants only. Flipside does not hold or move funds.
          </p>
        </div>

        <div className="deal-scroll">
          {!conversationId ? (
            <div className="space-y-4">
              <div className="flex items-end justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Live offers</h3>
                  <p className="mt-1 text-xs text-[var(--text-tertiary)]">
                    Private to the requester and each offer’s fulfiller.
                  </p>
                </div>
                <span className="status-count tabular-nums">{offerState.offers.length}</span>
              </div>
              {loadingOffers ? (
                <div className="space-y-3" aria-label="Loading offers">
                  <div className="skeleton h-28" />
                  <div className="skeleton h-28" />
                </div>
              ) : offerState.offers.length === 0 ? (
                <div className="empty-inline">
                  <ArrowDownLeft size={18} className="text-[var(--accent-cyan)]" />
                  <div>
                    <p className="text-sm font-semibold">No offers have been submitted.</p>
                    <p className="mt-1 text-xs leading-5 text-[var(--text-secondary)]">
                      This request stays open for fulfillers. Submit an offer from the stream to start a private deal thread.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {offerState.offers.map((offer) => (
                    <article key={offer.id} className="offer-card">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-[var(--text-tertiary)]">
                            {offer.status === 'pending' ? 'Pending offer' : `Offer ${offer.status}`}
                          </p>
                          <p className="mt-1 text-xl font-semibold tabular-nums tracking-[-0.035em]">
                            {currency(offer.amount, request.currency)}
                          </p>
                        </div>
                        <span className="offer-state">{offer.status}</span>
                      </div>
                      {offer.notes && <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">{offer.notes}</p>}
                      <div className="mt-4 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="button-secondary button-small"
                          onClick={() => void openConversation(offer)}
                        >
                          <MessageCircle size={14} /> Open deal chat
                        </button>
                        {offerState.canAccept && offer.status === 'pending' && (
                          <button
                            type="button"
                            className="button-primary button-small"
                            disabled={accepting}
                            onClick={() => {
                              setActiveOfferId(offer.id)
                              void openConversation(offer)
                            }}
                          >
                            <Check size={14} /> Review & accept
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  className="inline-flex min-h-9 items-center gap-2 text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  onClick={() => {
                    setConversationId(null)
                    setMessages([])
                    setActiveOfferId(null)
                  }}
                >
                  <ChevronLeft size={15} /> Offers
                </button>
                {activeOffer && (
                  <span className="rounded-full border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-1.5 text-xs tabular-nums text-[var(--text-secondary)]">
                    {currency(activeOffer.amount, request.currency)}
                  </span>
                )}
              </div>

              {loadingMessages && messages.length === 0 ? (
                <div className="space-y-3" aria-label="Loading conversation">
                  <div className="skeleton ml-auto h-16 w-4/5" />
                  <div className="skeleton h-16 w-4/5" />
                </div>
              ) : messages.length === 0 ? (
                <div className="message-empty">
                  <MessageCircle size={18} />
                  <p>No messages yet. Agree on the details before making a decision.</p>
                </div>
              ) : (
                <div className="space-y-3" aria-live="polite">
                  <AnimatePresence initial={false}>
                    {messages.map((message) => {
                      const own = message.senderId === userId
                      const amount = message.metadata.amount
                      return (
                        <motion.article
                          key={message.id}
                          initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                          className={`message-bubble ${own ? 'message-own' : 'message-other'}`}
                        >
                          {message.messageType === 'counter_offer' && (
                            <div className="counter-label">
                              <ArrowUpRight size={13} /> Counter-proposal · not escrow
                            </div>
                          )}
                          {message.messageType === 'proof_photo' && (
                            <div className="counter-label"><ImagePlus size={13} /> Proof attachment</div>
                          )}
                          {message.messageType === 'counter_offer' && typeof amount === 'number' && (
                            <strong className="mb-1 block tabular-nums">{currency(amount, request.currency)}</strong>
                          )}
                          <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.body}</p>
                          <time className="mt-2 block text-[10px] text-[var(--text-tertiary)]" dateTime={message.createdAt}>
                            {new Date(message.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                          </time>
                        </motion.article>
                      )
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>
          )}
        </div>

        {conversationId && (
          <div className="deal-composer">
            <div className="quick-actions" aria-label="Deal actions">
              <button type="button" onClick={() => void sendExactMatch()} disabled={!activeOffer || accepting}>
                <Check size={13} /> Match offer
              </button>
              <button type="button" onClick={() => setCounterOpen((value) => !value)}>
                <ArrowUpRight size={13} /> Counter
              </button>
              <button type="button" onClick={() => setShowProofNotice(true)}>
                <ImagePlus size={13} /> Stock proof
              </button>
              <button type="button" onClick={() => setShowEscrowNotice(true)}>
                <LockKeyhole size={13} /> Escrow
              </button>
            </div>

            {counterOpen && (
              <form className="counter-form" onSubmit={submitCounter}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="field-label">
                    Counter amount · KES
                    <input
                      className="field-input mt-2 tabular-nums"
                      inputMode="decimal"
                      min="0.01"
                      placeholder="7,800"
                      required
                      value={counterAmount}
                      onChange={(event) => setCounterAmount(event.target.value)}
                    />
                  </label>
                  <label className="field-label">
                    Delivery ETA
                    <input
                      className="field-input mt-2"
                      type="datetime-local"
                      value={counterEta}
                      onChange={(event) => setCounterEta(event.target.value)}
                    />
                  </label>
                </div>
                <label className="mt-3 flex min-h-10 items-center gap-2 text-sm text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={counterTrade}
                    onChange={(event) => setCounterTrade(event.target.checked)}
                  />
                  Include the requester’s trade sweetener
                </label>
                {counterTrade && (
                  <input
                    className="field-input mt-2"
                    maxLength={250}
                    placeholder="Terms for the swap"
                    value={counterTerms}
                    onChange={(event) => setCounterTerms(event.target.value)}
                  />
                )}
                <button className="button-primary button-small mt-3" type="submit" disabled={sending}>
                  Send counter-proposal <Send size={13} />
                </button>
              </form>
            )}

            <form className="message-form" onSubmit={(event) => void sendMessage(event)}>
              <label htmlFor="deal-message" className="sr-only">Write a message</label>
              <textarea
                id="deal-message"
                rows={2}
                maxLength={4000}
                placeholder="Message the other participant…"
                value={messageText}
                onChange={(event) => setMessageText(event.target.value)}
              />
              <button type="submit" aria-label="Send message" disabled={sending || !messageText.trim()}>
                <Send size={17} />
              </button>
            </form>
            <div className="flex items-center justify-between gap-3 pt-2">
              <p className="text-[10px] leading-4 text-[var(--text-tertiary)]">
                Messages are visible only to deal participants.
              </p>
              <p className="shrink-0 text-[10px] tabular-nums text-[var(--text-tertiary)]">
                {messageText.length}/4000
              </p>
            </div>
          </div>
        )}
        {error && <p className="border-t border-[var(--line)] px-5 py-3 text-xs text-[var(--accent-rose)]" role="alert">{error}</p>}
      </motion.section>

      <AnimatePresence>
        {(showEscrowNotice || showProofNotice) && (
          <motion.div
            className="notice-backdrop"
            role="presentation"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(event) => {
              if (event.target !== event.currentTarget) return
              setShowEscrowNotice(false)
              setShowProofNotice(false)
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="deal-notice-title"
              className="notice-dialog"
              initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ type: 'spring', stiffness: 440, damping: 34 }}
            >
              <span className="notice-icon"><ShieldAlert size={19} /></span>
              <h2 id="deal-notice-title" className="mt-4 text-lg font-semibold">
                {showEscrowNotice ? 'Escrow is not connected' : 'Proof uploads are not configured'}
              </h2>
              <p className="mt-2 text-sm leading-6 text-[var(--text-secondary)]">
                {showEscrowNotice
                  ? 'There is no payment provider or escrow ledger behind this app yet. No funds are held, and no handoff OTP can be safely issued. Do not send money or share a code based on this screen.'
                  : 'This workspace can store text and structured counter-proposals, but it does not yet have private media storage. Do not paste private or sensitive image links into chat.'}
              </p>
              <button
                type="button"
                className="button-primary mt-6 w-full justify-center"
                onClick={() => {
                  setShowEscrowNotice(false)
                  setShowProofNotice(false)
                }}
              >
                Back to the conversation
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
