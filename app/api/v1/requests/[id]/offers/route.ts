import { z } from 'zod'

import { errorResponse, successResponse } from '@/lib/api-response'
import { marketplaceStore } from '@/lib/db/marketplace-store'
import { CreateOfferInputSchema } from '@/lib/db/types'
import { idempotencyStore } from '@/lib/idempotency'
import { logger } from '@/lib/logger'
import { rateLimiter } from '@/lib/rate-limit'
import { getAuthenticatedUser } from '@/lib/supabase/auth'

export const dynamic = 'force-dynamic'

const RequestIdSchema = z.string().uuid()

async function authenticate(requestId: string) {
  try {
    const auth = await getAuthenticatedUser()
    return auth.user
  } catch (error) {
    logger.warn('Unable to verify offers session', { requestId, error: String(error) })
    throw new Error('AUTH_UNAVAILABLE')
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const { id } = await params
  const parsedId = RequestIdSchema.safeParse(id)
  if (!parsedId.success) {
    return errorResponse('INVALID_ID', 'Request ID must be a UUID', 400, undefined, requestId)
  }

  let user
  try {
    user = await authenticate(requestId)
  } catch {
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session. Please try again.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to view offers for this request.', 401, undefined, requestId)
  }

  try {
    const requestItem = await marketplaceStore.findById(parsedId.data)
    if (!requestItem) {
      return errorResponse('NOT_FOUND', 'Request not found', 404, undefined, requestId)
    }

    const [offers, ownerId] = await Promise.all([
      marketplaceStore.getOffers(parsedId.data),
      marketplaceStore.getRequestOwnerId(parsedId.data),
    ])
    return successResponse(
      { offers, canAccept: ownerId === user.id },
      { requestId, total: offers.length },
    )
  } catch (err) {
    logger.error('Failed to get offers', err, { requestId, id: parsedId.data })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not retrieve offers', 500, undefined, requestId)
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const { id } = await params
  const parsedId = RequestIdSchema.safeParse(id)
  if (!parsedId.success) {
    return errorResponse('INVALID_ID', 'Request ID must be a UUID', 400, undefined, requestId)
  }

  let user
  try {
    user = await authenticate(requestId)
  } catch {
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session. Please try again.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to submit an offer.', 401, undefined, requestId)
  }

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '127.0.0.1'
  const rateLimitResult = rateLimiter.check(`post_offer_${ip}`, 20, 60_000)
  if (!rateLimitResult.success) {
    return errorResponse(
      'RATE_LIMITED',
      'Too many offers submitted. Please wait before offering again.',
      429,
      { retryAfter: rateLimitResult.reset },
      requestId,
    )
  }

  const rawIdempotencyKey = request.headers.get('x-idempotency-key')
  if (rawIdempotencyKey && !/^[\w-]{8,128}$/.test(rawIdempotencyKey)) {
    return errorResponse('VALIDATION_ERROR', 'Invalid idempotency key', 400, undefined, requestId)
  }
  const idempotencyKey = rawIdempotencyKey
    ? `${user.id}:create-offer:${parsedId.data}:${rawIdempotencyKey}`
    : null
  if (idempotencyKey) {
    if (idempotencyStore.checkInFlight(idempotencyKey)) {
      return errorResponse('CONFLICT', 'An offer with this idempotency key is already in flight', 409, undefined, requestId)
    }
    const cached = idempotencyStore.get(idempotencyKey)
    if (cached) {
      return new Response(cached.body, {
        status: cached.statusCode,
        headers: { ...cached.headers, 'x-idempotency-replayed': 'true', 'x-request-id': requestId },
      })
    }
    idempotencyStore.setInFlight(idempotencyKey)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    if (idempotencyKey) idempotencyStore.clearInFlight(idempotencyKey)
    return errorResponse('INVALID_JSON', 'Malformed JSON payload', 400, undefined, requestId)
  }

  const validation = CreateOfferInputSchema.safeParse(body)
  if (!validation.success) {
    if (idempotencyKey) idempotencyStore.clearInFlight(idempotencyKey)
    return errorResponse(
      'VALIDATION_ERROR',
      'Invalid offer payload',
      422,
      validation.error.flatten().fieldErrors,
      requestId,
    )
  }

  try {
    const offer = await marketplaceStore.addOffer(parsedId.data, {
      ...validation.data,
      notes: validation.data.notes ? validation.data.notes : undefined,
    }, user.id)
    logger.info('Marketplace offer posted', { requestId, requestIdTarget: parsedId.data, offerId: offer.id })

    const response = successResponse(offer, { requestId }, { status: 201 })
    if (idempotencyKey) {
      idempotencyStore.set(
        idempotencyKey,
        201,
        { 'Content-Type': 'application/json' },
        JSON.stringify({ status: 'success', data: offer, meta: { requestId } }),
      )
    }
    return response
  } catch (err) {
    if (idempotencyKey) idempotencyStore.clearInFlight(idempotencyKey)
    const message = err instanceof Error ? err.message : ''
    if (message === 'REQUEST_NOT_FOUND') {
      return errorResponse('NOT_FOUND', 'Request not found.', 404, undefined, requestId)
    }
    if (message === 'OFFER_OVER_CEILING') {
      return errorResponse('VALIDATION_ERROR', 'An offer cannot exceed the request ceiling.', 422, undefined, requestId)
    }
    if (message === 'REQUEST_NOT_OPEN' || message === 'CANNOT_OFFER_OWN_REQUEST') {
      return errorResponse('CONFLICT', 'This request is not available for your offer.', 409, undefined, requestId)
    }
    if (message.includes('duplicate key')) {
      return errorResponse('CONFLICT', 'You already submitted an offer for this request.', 409, undefined, requestId)
    }
    logger.error('Failed to post offer', err, { requestId, id: parsedId.data })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not submit offer', 500, undefined, requestId)
  }
}
