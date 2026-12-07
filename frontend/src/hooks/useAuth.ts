import { useEffect, useState } from 'react'
import type { Session, SupabaseClient } from '@supabase/supabase-js'
import { getSupabase } from '../lib/supabase'

export type AuthState =
  | { status: 'checking' }
  | { status: 'guest'; error?: string }
  | { status: 'authenticated'; session: Session }

function fromSession(session: Session | null): AuthState {
  return session ? { status: 'authenticated', session } : { status: 'guest' }
}

export function useAuth(): AuthState {
  const [config] = useState(() => {
    try {
      return { client: getSupabase() }
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Не удалось настроить Supabase.' }
    }
  })
  const [auth, setAuth] = useState<AuthState>(() => config.client
    ? { status: 'checking' } : { status: 'guest', error: config.error })

  useEffect(() => {
    const client: SupabaseClient | undefined = config.client
    if (!client) return

    let active = true
    let receivedEvent = false
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      receivedEvent = true
      setAuth(fromSession(session))
    })

    function restore(state: AuthState) {
      // Более поздний ответ getSession не должен отменять вход или выход.
      if (active && !receivedEvent) setAuth(state)
    }
    void client.auth.getSession().then(({ data, error }) => {
      restore(error ? { status: 'guest', error: `Не удалось восстановить сессию: ${error.message}` } : fromSession(data.session))
    }, () => restore({ status: 'guest', error: 'Не удалось восстановить сессию. Попробуйте войти снова.' }))

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [config])

  return auth
}
