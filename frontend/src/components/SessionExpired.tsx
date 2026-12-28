import { useState } from 'react'
import { getSupabase } from '../lib/supabase'

type SessionExpiredProps = {
  // Вызывается после локального выхода: форма передаёт сюда свой черновик.
  onSignedOut?: () => void
}

// Ответ 401 от API: локальный выход ведёт на /auth, после входа RequireAuth вернёт на эту страницу.
export function SessionExpired({ onSignedOut }: SessionExpiredProps) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function signInAgain() {
    if (pending) return
    setPending(true)
    setError('')
    const { error } = await getSupabase().auth.signOut({ scope: 'local' })
    if (error) {
      setError(`Не удалось выйти: ${error.message}`)
      setPending(false)
      return
    }
    onSignedOut?.()
  }

  return (
    <div className="form-error" role="alert">
      <p>Сессия истекла. Войдите снова.</p>
      <button type="button" className="btn-secondary" disabled={pending} onClick={signInAgain}>
        {pending ? 'Выходим…' : 'Войти снова'}
      </button>
      {error && <p>{error}</p>}
    </div>
  )
}
