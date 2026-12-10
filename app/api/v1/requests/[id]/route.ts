import { z } from 'zod'

import { errorResponse, successResponse } from '@/lib/api-response'
import { marketplaceStore } from '@/lib/db/marketplace-store'
import { logger } from '@/lib/logger'

export const dynamic = 'force-dynamic'

const RequestIdSchema = z.string().uuid()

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

  try {
    const item = await marketplaceStore.findById(parsedId.data)
    if (!item) {
      return errorResponse('NOT_FOUND', 'Request not found', 404, undefined, requestId)
    }
    return successResponse(item, { requestId })
  } catch (err) {
    logger.error('Failed to get request details', err, { requestId, id: parsedId.data })
    return errorResponse('INTERNAL_SERVER_ERROR', 'Could not retrieve request', 500, undefined, requestId)
  }
}
