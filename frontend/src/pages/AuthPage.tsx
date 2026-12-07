import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import type { AuthState } from '../hooks/useAuth'
import { getSupabase } from '../lib/supabase'

export function AuthPage({ auth }: { auth: AuthState }) {
  const location = useLocation()
  const [registering, setRegistering] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  if (auth.status === 'checking') return <p role="status">Проверяем сессию…</p>
  if (auth.status === 'authenticated') {
    const from = location.state?.from
    const target = typeof from === 'string' && /^\/transactions(?:[/?#]|$)/.test(from) ? from : '/transactions'
    return <Navigate to={target} replace />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setMessage('')
    const address = email.trim()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Введите корректный адрес электронной почты.')
      return
    }
    if (!password || (registering && password.length < 6)) {
      setError(registering ? 'Для регистрации нужен пароль не короче 6 символов.' : 'Введите пароль.')
      return
    }

    setError('')
    setPending(true)
    try {
      const client = getSupabase()
      const credentials = { email: address, password }
      if (registering) {
        const { data, error } = await client.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        if (!data.session) {
          setRegistering(false)
          setPassword('')
          setMessage('Проверьте почту: перейдите по ссылке для подтверждения регистрации, затем войдите.')
        }
      } else {
        const { error } = await client.auth.signInWithPassword(credentials)
        if (error) throw error
      }
    } catch (cause) {
      const action = registering ? 'Не удалось зарегистрироваться' : 'Не удалось войти'
      setError(cause instanceof Error ? `${action}: ${cause.message}` : `${action}. Попробуйте ещё раз.`)
    } finally {
      setPending(false)
    }
  }

  function switchMode() {
    setRegistering(!registering)
    setPassword('')
    setError('')
    setMessage('')
  }

  return (
    <section className="card">
      <h1>{registering ? 'Регистрация' : 'Вход'}</h1>
      <form className="transaction-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="auth-email">Электронная почта</label>
        <input id="auth-email" name="email" type="email" autoComplete="email" required disabled={pending}
          value={email} onChange={(event) => setEmail(event.target.value)} />
        <label htmlFor="auth-password">Пароль</label>
        <input id="auth-password" name="password" type="password" required disabled={pending}
          autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 6 : undefined}
          value={password} onChange={(event) => setPassword(event.target.value)} />
        {registering && <small className="form-hint">Не менее 6 символов.</small>}
        {(error || auth.error) && <p className="form-error" role="alert">{error || auth.error}</p>}
        {message && <p role="status">{message}</p>}
        <div className="form-actions">
          <button type="submit" className="btn-primary" disabled={pending}>
            {pending ? 'Подождите…' : registering ? 'Зарегистрироваться' : 'Войти'}
          </button>
          <button type="button" className="btn-secondary" onClick={switchMode} disabled={pending}>
            {registering ? 'Уже есть аккаунт? Войти' : 'Нет аккаунта? Регистрация'}
          </button>
        </div>
      </form>
    </section>
  )
}
