import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { SupabaseSettings } from './config.js'

// Сервер не хранит и не обновляет пользовательские сессии.
const serverAuthOptions = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false }

// Клиент только для getUser(token): токен передаётся аргументом каждого вызова и в клиенте не остаётся.
export function createAuthClient({ supabaseUrl, supabasePublishableKey }: SupabaseSettings): SupabaseClient {
  return createClient(supabaseUrl, supabasePublishableKey, { auth: serverAuthOptions })
}

export type CreateUserClient = (token: string) => SupabaseClient

// Новый клиент на каждый запрос: accessToken возвращает JWT именно этого запроса,
// поэтому PostgreSQL видит роль authenticated и auth.uid() пользователя, а RLS действует.
// Общий клиент с изменяемым токеном смешал бы контексты параллельных запросов.
export function userClientFactory({ supabaseUrl, supabasePublishableKey }: SupabaseSettings): CreateUserClient {
  return token => createClient(supabaseUrl, supabasePublishableKey, {
    accessToken: async () => token,
    auth: serverAuthOptions,
  })
}
