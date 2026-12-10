'use client'

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, CalendarClock, MapPin, X } from 'lucide-react'
import { CategoryEnum, IntentTypeEnum, type CreateRequestInput } from '@/lib/db/types'

interface IntentComposerProps {
  open: boolean
  busy: boolean
  seed?: Partial<CreateRequestInput>
  onClose: () => void
  onSubmit: (input: CreateRequestInput) => Promise<void>
}

function localDateTimeValue(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function localDateTimeMinimum() {
  return localDateTimeValue(new Date(Date.now() + 5 * 60_000))
}

export function IntentComposer({ open, busy, seed, onClose, onSubmit }: IntentComposerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const reduceMotion = useReducedMotion()
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<(typeof CategoryEnum.options)[number]>('Electronics')
  const [intentType, setIntentType] = useState<(typeof IntentTypeEnum.options)[number]>('GOODS_SOURCING')
  const [location, setLocation] = useState('')
  const [budget, setBudget] = useState('')
  const [initialOffer, setInitialOffer] = useState('')
  const [tradeEnabled, setTradeEnabled] = useState(false)
  const [tradeSweetenerDesc, setTradeSweetenerDesc] = useState('')
  const [description, setDescription] = useState('')
  const [deadlineLocal, setDeadlineLocal] = useState('')
  const [error, setError] = useState('')
  const [budgetNudge, setBudgetNudge] = useState(false)

  const completeness = useMemo(() => {
    return [title.trim(), budget.trim(), location.trim(), deadlineLocal].filter(Boolean).length
  }, [title, budget, location, deadlineLocal])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open) {
      if (!dialog.open) dialog.showModal()
      if (seed) {
        setTitle(seed.title ?? '')
        setCategory(seed.category ?? 'Electronics')
        setIntentType(seed.intentType ?? 'GOODS_SOURCING')
        setLocation(seed.location ?? '')
        setBudget(seed.budget ?? '')
        setInitialOffer(seed.initialOffer ?? '')
        setTradeEnabled(Boolean(seed.tradeSweetenerDesc))
        setTradeSweetenerDesc(seed.tradeSweetenerDesc ?? '')
        setDescription(seed.description ?? '')
        const seededDeadline = seed.deadlineAt ? new Date(seed.deadlineAt) : null
        setDeadlineLocal(seededDeadline && Number.isFinite(seededDeadline.getTime())
          ? localDateTimeValue(seededDeadline)
          : '')
      }
      setDeadlineLocal((value) => value || localDateTimeMinimum())
      setError('')
      requestAnimationFrame(() => titleRef.current?.focus())
    } else if (dialog.open) {
      dialog.close()
    }
  }, [open, seed])

  useEffect(() => {
    const ceiling = Number(budget.replace(/[^\d.]/g, ''))
    const offer = Number(initialOffer.replace(/[^\d.]/g, ''))
    setBudgetNudge(
      Number.isFinite(ceiling)
      && Number.isFinite(offer)
      && ceiling > 0
      && offer > 0
      && offer < ceiling * 0.4
      && !tradeEnabled,
    )
  }, [budget, initialOffer, tradeEnabled])

  if (!open) return null

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    const deadlineDate = new Date(deadlineLocal)
    if (!Number.isFinite(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setError('Choose a valid deadline in the future.')
      return
    }
    const deadlineAt = deadlineDate.toISOString()
    const input: CreateRequestInput = {
      title: title.trim(),
      category,
      intentType,
      location: location.trim(),
      budget: budget.trim(),
      initialOffer: initialOffer.trim(),
      ...(tradeEnabled && tradeSweetenerDesc.trim()
        ? { tradeSweetenerDesc: tradeSweetenerDesc.trim() }
        : {}),
      deadlineAt,
      ...(description.trim() ? { description: description.trim() } : {}),
    }
    try {
      await onSubmit(input)
      setTitle('')
      setCategory('Electronics')
      setIntentType('GOODS_SOURCING')
      setLocation('')
      setBudget('')
      setInitialOffer('')
      setTradeEnabled(false)
      setTradeSweetenerDesc('')
      setDescription('')
      setDeadlineLocal('')
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not publish this intent.')
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="intent-dialog w-[min(94vw,760px)] max-h-[92dvh] overflow-y-auto rounded-[24px] p-0 text-[var(--text-primary)]"
      aria-labelledby="composer-title"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose()
      }}
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 440, damping: 34, mass: 0.65 }}
        className="relative"
      >
        <div className="sticky top-0 z-10 flex items-start justify-between gap-5 border-b border-[var(--line)] bg-[var(--surface)]/95 px-6 py-5 backdrop-blur-xl sm:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent-cyan)]">
              New intent
            </p>
            <h2 id="composer-title" className="mt-2 text-2xl font-semibold tracking-[-0.04em]">
              Put your need on the table.
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Set the ceiling first. Your opening offer can include a useful trade.
            </p>
          </div>
          <button type="button" className="icon-control" onClick={onClose} aria-label="Close intent composer">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-6 p-6 sm:p-8">
          <div className="intent-sentence">
            <label htmlFor="intent-title" className="field-label">I want…</label>
            <input
              ref={titleRef}
              id="intent-title"
              className="field-input text-lg"
              autoComplete="off"
              maxLength={120}
              placeholder="A used 24-inch IPS monitor"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="field-label">
                Intent type
                <select
                  className="field-input mt-2"
                  value={intentType}
                  onChange={(event) => setIntentType(event.target.value as typeof intentType)}
                >
                  <option value="GOODS_SOURCING">Goods & parts</option>
                  <option value="ERRAND_DELIVERY">Errand & delivery</option>
                  <option value="SERVICE_TASK">Service task</option>
                  <option value="CASH_PLUS_TRADE">Cash + paperclip swap</option>
                </select>
              </label>
              <label className="field-label">
                Category
                <select
                  className="field-input mt-2"
                  value={category}
                  onChange={(event) => setCategory(event.target.value as typeof category)}
                >
                  {CategoryEnum.options.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            </div>
            <label htmlFor="intent-details" className="field-label mt-4 block">
              Specs, condition, or task details
              <textarea
                id="intent-details"
                className="field-input mt-2 min-h-20 resize-y py-3"
                maxLength={500}
                placeholder="Share the details a fulfiller needs to make a useful offer."
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label htmlFor="intent-budget" className="field-label">
              I have only…
              <span className="field-hint">Hard budget ceiling · KES</span>
              <input
                id="intent-budget"
                className="field-input mt-2 tabular-nums"
                inputMode="decimal"
                placeholder="8,500"
                required
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
              />
            </label>
            <label htmlFor="intent-offer" className="field-label">
              I am willing to offer…
              <span className="field-hint">Cash opening offer · KES</span>
              <input
                id="intent-offer"
                className="field-input mt-2 tabular-nums"
                inputMode="decimal"
                placeholder="6,500"
                required
                value={initialOffer}
                onChange={(event) => setInitialOffer(event.target.value)}
              />
            </label>
          </div>

          {budgetNudge && (
            <div className="guardrail" role="status">
              <span className="guardrail-mark" aria-hidden="true">!</span>
              <div>
                <p className="font-semibold">Your opening offer is well below your ceiling.</p>
                <p className="mt-1">
                  Add a useful swap or explain the gap. This check compares your own numbers; it is not a local price estimate.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4 sm:p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="field-label">Paperclip sweetener</p>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Add an item or skill to make the offer more flexible.
                </p>
              </div>
              <label className="switch-control">
                <span className="sr-only">Include a trade or skill sweetener</span>
                <input
                  type="checkbox"
                  checked={tradeEnabled}
                  onChange={(event) => setTradeEnabled(event.target.checked)}
                />
                <span aria-hidden="true" />
              </label>
            </div>
            {tradeEnabled && (
              <label htmlFor="intent-sweetener" className="field-label mt-4 block">
                What can you add?
                <input
                  id="intent-sweetener"
                  className="field-input mt-2"
                  maxLength={250}
                  placeholder="64GB SD card or two hours of UI design"
                  required
                  value={tradeSweetenerDesc}
                  onChange={(event) => setTradeSweetenerDesc(event.target.value)}
                />
              </label>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label htmlFor="intent-deadline" className="field-label">
              <span className="flex items-center gap-2"><CalendarClock size={15} /> Need it by…</span>
              <input
                id="intent-deadline"
                className="field-input mt-2 tabular-nums"
                type="datetime-local"
                min={localDateTimeMinimum()}
                required
                value={deadlineLocal}
                onChange={(event) => setDeadlineLocal(event.target.value)}
              />
            </label>
            <label htmlFor="intent-location" className="field-label">
              <span className="flex items-center gap-2"><MapPin size={15} /> Pickup / drop-off area</span>
              <input
                id="intent-location"
                className="field-input mt-2"
                autoComplete="address-level2"
                maxLength={100}
                placeholder="Thika, Nairobi County"
                required
                value={location}
                onChange={(event) => setLocation(event.target.value)}
              />
              <span className="field-hint">Use a neighborhood or town; exact coordinates are not collected.</span>
            </label>
          </div>

          <div className="readiness-box">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">Intent clarity</p>
              <p className="tabular-nums text-sm text-[var(--text-secondary)]">{completeness}/4 details</p>
            </div>
            <div className="readiness-track mt-3" aria-hidden="true">
              <span style={{ width: `${completeness * 25}%` }} />
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--text-tertiary)]">
              We do not have verified local price benchmarks yet, so we do not claim match odds or market realism.
            </p>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div className="flex flex-col-reverse gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
            <button type="button" className="button-secondary" onClick={onClose}>Save nothing</button>
            <button type="submit" className="button-primary" disabled={busy}>
              {busy ? 'Publishing…' : 'Publish intent'}
              {!busy && <ArrowUpRight size={16} />}
            </button>
          </div>
        </form>
      </motion.div>
    </dialog>
  )
}
