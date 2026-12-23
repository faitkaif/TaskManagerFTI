import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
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
import './App.css'

// Компонент получает key = id пользователя: при смене сессии фильтры и данные сбрасываются.
function PersonalTransactions() {
  const [filters, setFilters] = useState(emptyTransactionFilters)
  return (
    <Routes>
      <Route index element={<TransactionsPage filters={filters} onFiltersChange={setFilters} />} />
      <Route path="new" element={<NewTransactionPage />} />
      <Route path="summary" element={<SummaryPage />} />
      <Route path=":id" element={<TransactionDetailsPage />} />
      <Route path=":id/edit" element={<EditTransactionPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  )
}

export default function App() {
  const auth = useAuth()
  return (
    <Routes>
      <Route element={<AppLayout auth={auth} />}>
        <Route index element={<Navigate to="/transactions" replace />} />
        <Route path="auth" element={<AuthPage auth={auth} />} />
        <Route element={<RequireAuth auth={auth} />}>
          <Route path="transactions/*" element={
            auth.status === 'authenticated' && <PersonalTransactions key={auth.session.user.id} />
          } />
        </Route>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
