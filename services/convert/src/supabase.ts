import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { env } from './env.js'

export function createServiceClient(): SupabaseClient | null {
  if (!env.supabaseUrl || !env.serviceRoleKey) return null
  return createClient(env.supabaseUrl, env.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  })
}
