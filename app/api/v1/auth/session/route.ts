import { NextRequest } from 'next/server'

import { errorResponse, successResponse } from '@/lib/api-response'
import { AuthCredentialsSchema } from '@/lib/db/types'
import { logger } from '@/lib/logger'
import { rateLimiter } from '@/lib/rate-limit'
import { getAuthenticatedUser, toAuthUser } from '@/lib/supabase/auth'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  try {
    const { user } = await getAuthenticatedUser()
    return successResponse(user ? toAuthUser(user) : null, { requestId })
  } catch (error) {
    logger.error('Failed to retrieve authenticated session', error, { requestId })
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to verify your session.', 503, undefined, requestId)
  }
}

export async function POST(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '127.0.0.1'
  const rateLimitResult = rateLimiter.check(`auth_login_${ip}`, 5, 60_000)
  if (!rateLimitResult.success) {
    return errorResponse(
      'RATE_LIMITED',
      'Too many sign-in attempts. Please try again in a few moments.',
      429,
      { retryAfter: rateLimitResult.reset },
      requestId,
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse('INVALID_JSON', 'Malformed JSON payload', 400, undefined, requestId)
  }

  const validation = AuthCredentialsSchema.safeParse(body)
  if (!validation.success) {
    return errorResponse(
      'VALIDATION_ERROR',
      'Enter a valid email address and a password of at least 8 characters.',
      422,
      validation.error.flatten().fieldErrors,
      requestId,
    )
  }

  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.auth.signInWithPassword(validation.data)
    if (error || !data.user) {
      logger.warn('Supabase sign-in rejected', { requestId, code: error?.code })
      return errorResponse('INVALID_CREDENTIALS', 'Email or password is incorrect.', 401, undefined, requestId)
    }

    logger.info('User session created', { requestId, userId: data.user.id })
    return successResponse(toAuthUser(data.user), { requestId })
  } catch (error) {
    logger.error('Supabase sign-in failed', error, { requestId })
    return errorResponse('AUTH_UNAVAILABLE', 'Sign-in is temporarily unavailable.', 503, undefined, requestId)
  }
}

export async function DELETE(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()

  try {
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase.auth.signOut()
    if (error) throw error
    return successResponse({ signedOut: true }, { requestId })
  } catch (error) {
    logger.error('Supabase sign-out failed', error, { requestId })
    return errorResponse('AUTH_UNAVAILABLE', 'Unable to sign out. Please try again.', 503, undefined, requestId)
  }
}
