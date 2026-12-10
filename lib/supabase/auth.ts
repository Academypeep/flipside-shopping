import { createSupabaseServerClient } from '@/lib/supabase/server'

export async function getAuthenticatedUser() {
  const supabase = await createSupabaseServerClient()
  const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) throw sessionError
  if (!sessionData.session) return { supabase, user: null }

  const { data, error } = await supabase.auth.getUser()
  if (error) throw error
  return { supabase, user: data.user }
}

export function toAuthUser(user: {
  id: string
  email?: string
  user_metadata?: Record<string, unknown>
}) {
  const displayName = user.user_metadata?.display_name
  return {
    id: user.id,
    email: user.email ?? '',
    name: typeof displayName === 'string' && displayName.trim()
      ? displayName.trim()
      : user.email?.split('@')[0] ?? 'Neighbor',
  }
}
