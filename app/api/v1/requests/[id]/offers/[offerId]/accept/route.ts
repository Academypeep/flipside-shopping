import { z } from 'zod'

import { errorResponse, successResponse } from '@/lib/api-response'
import { marketplaceStore } from '@/lib/db/marketplace-store'
import { logger } from '@/lib/logger'
import { getAuthenticatedUser } from '@/lib/supabase/auth'

export const dynamic = 'force-dynamic'

const IdSchema = z.string().uuid()

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; offerId: string }> },
) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const { id, offerId } = await params
  if (!IdSchema.safeParse(id).success || !IdSchema.safeParse(offerId).success) {
    return errorResponse('INVALID_ID', 'Request and offer IDs must be UUIDs.', 400, undefined, requestId)
  }

  let user
  try {
    user = (await getAuthenticatedUser()).user
  } catch (error) {
    logger.warn('Unable to verify offer acceptance session', { requestId, error: String(error) })
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session.', 503, undefined, requestId)
  }
  if (!user) {
    return errorResponse('UNAUTHORIZED', 'Sign in to accept an offer.', 401, undefined, requestId)
  }

  try {
    await marketplaceStore.acceptOffer(id, offerId)
    return successResponse({ requestId: id, offerId, accepted: true, escrowFunded: false }, { requestId })
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : ''
    if (code === '42501') {
      return errorResponse('FORBIDDEN', 'Only the requester can accept an offer.', 403, undefined, requestId)
    }
    if (code === 'P0002') {
      return errorResponse('NOT_FOUND', 'Request not found.', 404, undefined, requestId)
    }
    if (code === '55000') {
      return errorResponse('CONFLICT', 'The request or offer is no longer available.', 409, undefined, requestId)
    }
    logger.error('Failed to accept marketplace offer', error, { requestId, request: id, offer: offerId, userId: user.id })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not accept this offer.', 500, undefined, requestId)
  }
}
