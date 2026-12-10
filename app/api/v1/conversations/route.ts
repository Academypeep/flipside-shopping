import { z } from 'zod'

import { errorResponse, successResponse } from '@/lib/api-response'
import { marketplaceStore } from '@/lib/db/marketplace-store'
import { logger } from '@/lib/logger'
import { getAuthenticatedUser } from '@/lib/supabase/auth'

export const dynamic = 'force-dynamic'

const OpenConversationSchema = z.object({
  offerId: z.string().uuid(),
})

export async function POST(request: Request) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  let user
  try {
    user = (await getAuthenticatedUser()).user
  } catch (error) {
    logger.warn('Unable to verify conversation participant', { requestId, error: String(error) })
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to open a deal conversation.', 401, undefined, requestId)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse('INVALID_JSON', 'Malformed JSON payload', 400, undefined, requestId)
  }
  const validation = OpenConversationSchema.safeParse(body)
  if (!validation.success) {
    return errorResponse('VALIDATION_ERROR', 'A valid offer ID is required.', 422, validation.error.flatten().fieldErrors, requestId)
  }

  try {
    const conversation = await marketplaceStore.openConversation(validation.data.offerId, user.id)
    return successResponse(conversation, { requestId }, { status: 201 })
  } catch (error) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'OFFER_NOT_FOUND' || code === 'REQUEST_NOT_FOUND') {
      return errorResponse('NOT_FOUND', 'Offer or request not found.', 404, undefined, requestId)
    }
    if (code === 'NOT_CONVERSATION_PARTICIPANT') {
      return errorResponse('FORBIDDEN', 'Only people involved in this offer can open its conversation.', 403, undefined, requestId)
    }
    logger.error('Failed to open deal conversation', error, { requestId, offerId: validation.data.offerId })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not open the deal conversation.', 500, undefined, requestId)
  }
}
