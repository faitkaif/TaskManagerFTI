import { Navigate, Outlet, useLocation } from 'react-router'
import type { AuthState } from '../hooks/useAuth'

export function RequireAuth({ auth }: { auth: AuthState }) {
  const { pathname, search, hash } = useLocation()
  if (auth.status === 'checking') return <p role="status">Проверяем сессию…</p>
  if (auth.status === 'guest') {
    return <Navigate to="/auth" replace state={{ from: pathname + search + hash }} />
  }
  return <Outlet />
}
