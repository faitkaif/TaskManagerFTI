import { useState } from 'react'
import { NavLink, Outlet } from 'react-router'
import type { AuthState } from '../hooks/useAuth'
import { getSupabase } from '../lib/supabase'

// onSignedOut — обычный выход удаляет и черновик, сохранённый после 401.
function AccountControls({ email, onSignedOut }: { email?: string; onSignedOut: () => void }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function handleSignOut() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const { error } = await getSupabase().auth.signOut({ scope: 'local' })
      if (error) throw error
      onSignedOut()
    } catch (cause) {
      setError(cause instanceof Error ? `Не удалось выйти: ${cause.message}` : 'Не удалось выйти. Попробуйте ещё раз.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <div className="form-actions">
        <span>{email}</span>
        <button type="button" className="btn-secondary" disabled={pending} onClick={handleSignOut}>
          {pending ? 'Выходим…' : 'Выйти'}
        </button>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
    </>
  )
}

export function AppLayout({ auth, onSignedOut }: { auth: AuthState; onSignedOut: () => void }) {
  return (
    <div className="tracker-layout app">
      <header className="tracker-header">
        <div className="header-badge">Финансы & Бюджет</div>
        <p className="app-title">Expense Tracker</p>
        <p className="header-subtitle">Учёт личных расходов, категорий трат и контроль бюджета</p>
        {auth.status === 'authenticated' && (
          <>
            <nav aria-label="Основная навигация" className="main-nav">
              <NavLink to="/transactions" end className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                Операции
              </NavLink>
              <NavLink to="/transactions/new" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                Создать
              </NavLink>
              <NavLink to="/transactions/summary" className={({ isActive }) => isActive ? 'nav-link active' : 'nav-link'}>
                Сводка
              </NavLink>
            </nav>
            <AccountControls key={auth.session.user.id} email={auth.session.user.email} onSignedOut={onSignedOut} />
          </>
        )}
      </header>
      <main className="tracker-content">
        <Outlet />
      </main>
    </div>
  )
}
