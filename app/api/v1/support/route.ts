import { NextRequest } from 'next/server'
import { errorResponse } from '@/lib/api-response'
import { rateLimiter } from '@/lib/rate-limit'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const reqId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '127.0.0.1'

  const rateCheck = rateLimiter.check(`support_${ip}`, 10, 60_000)
  if (!rateCheck.success) {
    return errorResponse('RATE_LIMITED', 'Too many support requests submitted', 429, undefined, reqId)
  }

  return errorResponse(
    'SUPPORT_UNAVAILABLE',
    'Support submissions are not configured. Do not send personal or sensitive information through this endpoint.',
    503,
    undefined,
    reqId,
  )
}
