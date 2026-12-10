import { NextRequest } from 'next/server'
import { successResponse } from '@/lib/api-response'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const reqId = request.headers.get('x-request-id') ?? crypto.randomUUID()

  return successResponse({
    platform: 'web',
    nativeAppsAvailable: false,
    updateRequired: false,
  }, { requestId: reqId })
}
