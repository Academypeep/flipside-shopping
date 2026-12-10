import { NextRequest } from 'next/server'
import { successResponse } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()

  return successResponse(
    {
      status: 'healthy',
      service: 'flipside-marketplace-api',
      timestamp: new Date().toISOString(),
    },
    { requestId },
    {
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    },
  )
}
