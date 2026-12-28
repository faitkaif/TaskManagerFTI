import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Session } from '@supabase/supabase-js'
import { useAuth } from './hooks/useAuth'
import { RequireAuth } from './app/RequireAuth'
import { AuthPage } from './pages/AuthPage'
import { emptyTransactionFilters } from './services/transactions'
import { AppLayout } from './app/AppLayout'
import { TransactionsPage } from './pages/TransactionsPage'
import { TransactionDetailsPage } from './pages/TransactionDetailsPage'
import { NewTransactionPage } from './pages/NewTransactionPage'
import { EditTransactionPage } from './pages/EditTransactionPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { SummaryPage } from './pages/SummaryPage'
import type { TransactionFormValues } from './types/transaction'
import './App.css'

// Черновик формы создания, сохранённый перед повторным входом после 401.
// Только в памяти (не в localStorage/sessionStorage) и только для того же пользователя.
type PendingDraft = { userId: string; values: TransactionFormValues }

type PersonalTransactionsProps = {
  session: Session
  pendingDraft: PendingDraft | null
  onPendingDraftChange: (draft: PendingDraft | null) => void
}

// Компонент получает key = id пользователя: при смене сессии фильтры и данные сбрасываются.
// Refresh токена того же пользователя меняет только session, формы и загрузки не пересоздаются.
function PersonalTransactions({ session, pendingDraft, onPendingDraftChange }: PersonalTransactionsProps) {
  const [filters, setFilters] = useState(emptyTransactionFilters)
  const userId = session.user.id
  return (
    <Routes>
      <Route index element={<TransactionsPage filters={filters} onFiltersChange={setFilters} />} />
      <Route path="new" element={
        <NewTransactionPage accessToken={session.access_token}
          restoredDraft={pendingDraft?.userId === userId ? pendingDraft.values : null}
          onDraftRestored={() => onPendingDraftChange(null)}
          onSessionExpired={values => onPendingDraftChange({ userId, values })} />
      } />
      <Route path="summary" element={<SummaryPage accessToken={session.access_token} />} />
      <Route path=":id" element={<TransactionDetailsPage />} />
      <Route path=":id/edit" element={<EditTransactionPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default function App() {
  const auth = useAuth()
  const [pendingDraft, setPendingDraft] = useState<PendingDraft | null>(null)
  // Вошёл другой пользователь — чужой черновик удаляется до показа его страниц.
  if (auth.status === 'authenticated' && pendingDraft && pendingDraft.userId !== auth.session.user.id) {
    setPendingDraft(null)
  }

  return (
    <Routes>
      <Route element={<AppLayout auth={auth} onSignedOut={() => setPendingDraft(null)} />}>
        <Route index element={<Navigate to="/transactions" replace />} />
        <Route path="auth" element={<AuthPage auth={auth} />} />
        <Route element={<RequireAuth auth={auth} />}>
          <Route path="transactions/*" element={
            auth.status === 'authenticated' && <PersonalTransactions key={auth.session.user.id}
              session={auth.session} pendingDraft={pendingDraft} onPendingDraftChange={setPendingDraft} />
          } />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
