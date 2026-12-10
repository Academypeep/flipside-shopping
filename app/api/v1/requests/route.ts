import { NextRequest } from 'next/server'

import { errorResponse, successResponse } from '@/lib/api-response'
import { marketplaceStore } from '@/lib/db/marketplace-store'
import { CategoryEnum, CreateRequestInputSchema, IntentTypeEnum, type Category, type IntentType } from '@/lib/db/types'
import { getAuthenticatedUser } from '@/lib/supabase/auth'
import { idempotencyStore } from '@/lib/idempotency'
import { logger } from '@/lib/logger'
import { rateLimiter } from '@/lib/rate-limit'
import { sanitizeText } from '@/lib/sanitize'

export const dynamic = 'force-dynamic'

function parsePageValue(value: string | null, fallback: number, maximum: number): number | null {
  if (value === null) return fallback
  if (!/^\d+$/.test(value)) return null
  const parsed = Number(value)
  return parsed >= 1 && parsed <= maximum ? parsed : null
}

export async function GET(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const searchParams = request.nextUrl.searchParams
  const rawCategory = searchParams.get('category')
  const rawIntentType = searchParams.get('intentType')
  const rawQuery = searchParams.get('query')
  const page = parsePageValue(searchParams.get('page'), 1, 100_000)
  const limit = parsePageValue(searchParams.get('limit'), 12, 50)
  const rawStatus = searchParams.get('status') ?? 'open'

  if (page === null || limit === null) {
    return errorResponse('VALIDATION_ERROR', 'Page and limit must be positive integers within the supported range', 400, undefined, requestId)
  }
  if (rawQuery && rawQuery.length > 100) {
    return errorResponse('VALIDATION_ERROR', 'Search query is too long', 400, undefined, requestId)
  }
  if (!['open', 'all'].includes(rawStatus)) {
    return errorResponse('VALIDATION_ERROR', 'Status must be open or all', 400, undefined, requestId)
  }

  let category: Category | undefined
  if (rawCategory && rawCategory !== 'All requests') {
    const parsedCategory = CategoryEnum.safeParse(rawCategory)
    if (!parsedCategory.success) {
      return errorResponse('VALIDATION_ERROR', 'Unknown request category', 400, undefined, requestId)
    }
    category = parsedCategory.data
  }
  let intentType: IntentType | undefined
  if (rawIntentType) {
    const parsedIntentType = IntentTypeEnum.safeParse(rawIntentType)
    if (!parsedIntentType.success) {
      return errorResponse('VALIDATION_ERROR', 'Unknown intent type', 400, undefined, requestId)
    }
    intentType = parsedIntentType.data
  }

  try {
    const result = await marketplaceStore.list({
      category,
      intentType,
      query: rawQuery ?? undefined,
      status: rawStatus === 'all' ? 'all' : 'open',
      page,
      limit,
    })
    return successResponse(result.items, {
      total: result.total,
      page: result.page,
      limit: result.limit,
      requestId,
    })
  } catch (err) {
    logger.error('Failed to list requests', err, { requestId, category, query: rawQuery })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Unable to retrieve marketplace requests', 500, undefined, requestId)
  }
}

export async function POST(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '127.0.0.1'

  const rateLimitResult = rateLimiter.check(`post_req_${ip}`, 30, 60_000)
  if (!rateLimitResult.success) {
    return errorResponse(
      'RATE_LIMITED',
      'Too many requests created. Please try again later.',
      429,
      { retryAfter: rateLimitResult.reset },
      requestId,
    )
  }

  let user: Awaited<ReturnType<typeof getAuthenticatedUser>>['user']
  try {
    const auth = await getAuthenticatedUser()
    user = auth.user
  } catch (err) {
    logger.warn('Unable to verify request creator session', { requestId, error: String(err) })
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session. Please try again.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to publish a request.', 401, undefined, requestId)
  }

  const rawIdempotencyKey = request.headers.get('x-idempotency-key')
  if (rawIdempotencyKey && !/^[\w-]{8,128}$/.test(rawIdempotencyKey)) {
    return errorResponse('VALIDATION_ERROR', 'Invalid idempotency key', 400, undefined, requestId)
  }
  const idempotencyKey = rawIdempotencyKey
    ? `${user.id}:create-request:${rawIdempotencyKey}`
    : null
  if (idempotencyKey) {
    if (idempotencyStore.checkInFlight(idempotencyKey)) {
      return errorResponse('CONFLICT', 'A request with this idempotency key is already in flight', 409, undefined, requestId)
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
    return errorResponse('INVALID_JSON', 'Malformed JSON payload in request body', 400, undefined, requestId)
  }

  const validation = CreateRequestInputSchema.safeParse(body)
  if (!validation.success) {
    if (idempotencyKey) idempotencyStore.clearInFlight(idempotencyKey)
    return errorResponse(
      'VALIDATION_ERROR',
      'Invalid request payload',
      422,
      validation.error.flatten().fieldErrors,
      requestId,
    )
  }

  try {
    const sanitizedData = {
      ...validation.data,
      title: sanitizeText(validation.data.title),
      description: validation.data.description ? sanitizeText(validation.data.description) : undefined,
      location: sanitizeText(validation.data.location),
      tradeSweetenerDesc: validation.data.tradeSweetenerDesc
        ? sanitizeText(validation.data.tradeSweetenerDesc)
        : undefined,
    }

    const newRequest = await marketplaceStore.create(sanitizedData, user.id)
    logger.info('Marketplace request created', { requestId, id: newRequest.id })

    const response = successResponse(newRequest, { requestId }, { status: 201 })
    if (idempotencyKey) {
      idempotencyStore.set(
        idempotencyKey,
        201,
        { 'Content-Type': 'application/json' },
        JSON.stringify({ status: 'success', data: newRequest, meta: { requestId } }),
      )
    }
    return response
  } catch (err) {
    if (idempotencyKey) idempotencyStore.clearInFlight(idempotencyKey)
    logger.error('Failed to create request', err, { requestId })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not create marketplace request', 500, undefined, requestId)
  }
}
