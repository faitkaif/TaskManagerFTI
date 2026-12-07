import { createClient, type SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | undefined

export function getSupabase() {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) {
    throw new Error('В frontend/.env.local укажите VITE_SUPABASE_URL и VITE_SUPABASE_PUBLISHABLE_KEY и перезапустите Vite.')
  }
  return client ??= createClient(url, key)
}
