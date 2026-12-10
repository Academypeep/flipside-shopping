import { NextRequest, NextResponse } from 'next/server'

import { logger } from '@/lib/logger'
import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')
  if (!code) {
    return NextResponse.redirect(new URL('/?authError=confirmation', request.url))
  }

  try {
    const supabase = await createSupabaseServerClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) throw error
    return NextResponse.redirect(new URL('/', request.url))
  } catch (error) {
    logger.warn('Supabase auth callback failed', { error: String(error) })
    return NextResponse.redirect(new URL('/?authError=confirmation', request.url))
  }
}
