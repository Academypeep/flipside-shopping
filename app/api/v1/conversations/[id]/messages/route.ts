import { z } from 'zod'

import { errorResponse, successResponse } from '@/lib/api-response'
import { CreateConversationMessageSchema } from '@/lib/db/types'
import { marketplaceStore } from '@/lib/db/marketplace-store'
import { logger } from '@/lib/logger'
import { rateLimiter } from '@/lib/rate-limit'
import { getAuthenticatedUser } from '@/lib/supabase/auth'

export const dynamic = 'force-dynamic'

const IdSchema = z.string().uuid()

async function getUser(requestId: string) {
  try {
    return (await getAuthenticatedUser()).user
  } catch (error) {
    logger.warn('Unable to verify message participant', { requestId, error: String(error) })
    throw new Error('AUTH_UNAVAILABLE')
  }
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const { id } = await params
  if (!IdSchema.safeParse(id).success) {
    return errorResponse('INVALID_ID', 'Conversation ID must be a UUID.', 400, undefined, requestId)
  }

  let user
  try {
    user = await getUser(requestId)
  } catch {
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to view this conversation.', 401, undefined, requestId)
  }

  try {
    const messages = await marketplaceStore.listConversationMessages(id)
    return successResponse(messages, { requestId, total: messages.length })
  } catch (error) {
    if (error instanceof Error && error.message === 'CONVERSATION_NOT_FOUND') {
      return errorResponse('NOT_FOUND', 'Conversation not found.', 404, undefined, requestId)
    }
    if (error instanceof Error && error.message === 'COUNTER_OFFER_OVER_CEILING') {
      return errorResponse('VALIDATION_ERROR', 'A counter-offer cannot exceed the request ceiling.', 422, undefined, requestId)
    }
    if (error instanceof Error && error.message === 'COUNTER_OFFER_CURRENCY_MISMATCH') {
      return errorResponse('VALIDATION_ERROR', 'Counter-offer currency must match the request currency.', 422, undefined, requestId)
    }
    logger.error('Failed to list conversation messages', error, { requestId, conversationId: id })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not retrieve conversation messages.', 500, undefined, requestId)
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const { id } = await params
  if (!IdSchema.safeParse(id).success) {
    return errorResponse('INVALID_ID', 'Conversation ID must be a UUID.', 400, undefined, requestId)
  }

  let user
  try {
    user = await getUser(requestId)
  } catch {
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to send a message.', 401, undefined, requestId)
  }

  const rateLimit = rateLimiter.check(`conversation_message_${user.id}`, 30, 60_000)
  if (!rateLimit.success) {
    return errorResponse('RATE_LIMITED', 'You are sending messages too quickly.', 429, { retryAfter: rateLimit.reset }, requestId)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse('INVALID_JSON', 'Malformed JSON payload.', 400, undefined, requestId)
  }
  const validation = CreateConversationMessageSchema.safeParse(body)
  if (!validation.success) {
    return errorResponse('VALIDATION_ERROR', 'Invalid message payload.', 422, validation.error.flatten().fieldErrors, requestId)
  }

  try {
    const message = await marketplaceStore.addConversationMessage(id, validation.data, user.id)
    return successResponse(message, { requestId }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.message === 'CONVERSATION_NOT_FOUND') {
      return errorResponse('NOT_FOUND', 'Conversation not found.', 404, undefined, requestId)
    }
    logger.error('Failed to send conversation message', error, { requestId, conversationId: id, userId: user.id })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not send your message.', 500, undefined, requestId)
  }
}
