import { NextRequest } from 'next/server'

import { errorResponse, successResponse } from '@/lib/api-response'
import { SignUpSchema } from '@/lib/db/types'
import { logger } from '@/lib/logger'
import { rateLimiter } from '@/lib/rate-limit'
import { toAuthUser } from '@/lib/supabase/auth'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const requestId = request.headers.get('x-request-id') ?? crypto.randomUUID()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '127.0.0.1'
  const rateLimitResult = rateLimiter.check(`auth_signup_${ip}`, 5, 60_000)
  if (!rateLimitResult.success) {
    return errorResponse(
      'RATE_LIMITED',
      'Too many account creation attempts. Please try again later.',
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

  const validation = SignUpSchema.safeParse(body)
  if (!validation.success) {
    return errorResponse(
      'VALIDATION_ERROR',
      'Enter a name, valid email address, and password of at least 8 characters.',
      422,
      validation.error.flatten().fieldErrors,
      requestId,
    )
  }

  try {
    const supabase = await createSupabaseServerClient()
    const { data, error } = await supabase.auth.signUp({
      email: validation.data.email,
      password: validation.data.password,
      options: {
        data: { display_name: validation.data.displayName },
        emailRedirectTo: new URL('/auth/callback', request.url).toString(),
      },
    })

    if (error || !data.user) {
      logger.warn('Supabase sign-up rejected', { requestId, code: error?.code })
      return errorResponse('SIGNUP_FAILED', 'Unable to create the account. Check your details and try again.', 400, undefined, requestId)
    }

    const user = data.session ? toAuthUser(data.user) : null
    return successResponse({
      user,
      emailConfirmationRequired: !data.session,
    }, { requestId }, { status: 201 })
  } catch (error) {
    logger.error('Supabase sign-up failed', error, { requestId })
    return errorResponse('AUTH_UNAVAILABLE', 'Account creation is temporarily unavailable.', 503, undefined, requestId)
  }
}
