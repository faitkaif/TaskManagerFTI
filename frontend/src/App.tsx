import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Transaction } from './types/transaction'
import { useAuth } from './hooks/useAuth'
import { RequireAuth } from './app/RequireAuth'
import { AuthPage } from './pages/AuthPage'
import * as store from './services/transactions'
import { AppLayout } from './app/AppLayout'
import { TransactionsPage } from './pages/TransactionsPage'
import { TransactionDetailsPage } from './pages/TransactionDetailsPage'
import { NewTransactionPage } from './pages/NewTransactionPage'
import { EditTransactionPage } from './pages/EditTransactionPage'
import { NotFoundPage } from './pages/NotFoundPage'
import './App.css'

type Records = { status: 'loading' } | { status: 'error'; message: string }
  | { status: 'ready'; transactions: Transaction[] }

function PersonalTransactions() {
  const [records, setRecords] = useState<Records>({ status: 'loading' })
  const request = useRef<AbortController | null>(null)

  const reload = useCallback(async (afterWrite = false) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    // Не размонтируем форму/карточку, пока перечитываем результат записи.
    await store.loadTransactions(controller.signal).then(transactions => {
      if (!controller.signal.aborted) setRecords({ status: 'ready', transactions })
    }, (error: unknown) => {
      if (!controller.signal.aborted) {
        const detail = error instanceof Error ? ` ${error.message}` : ''
        const prefix = afterWrite ? 'Изменение сохранено. ' : ''
        setRecords({ status: 'error', message: `${prefix}Не удалось загрузить операции.${detail}` })
      }
    })
  }, [])

  useEffect(() => {
    void reload()
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [reload])

  async function afterWrite<T>(write: Promise<T>): Promise<T> {
    const result = await write
    if (request.current) await reload(true)
    return result
  }

  if (records.status === 'loading') return <p role="status">Загружаем операции…</p>
  if (records.status === 'error') return (
    <section className="card">
      <p role="alert">{records.message}</p>
      <button type="button" className="btn-secondary" onClick={() => {
        setRecords({ status: 'loading' })
        void reload()
      }}>Повторить загрузку</button>
    </section>
  )

  const { transactions } = records
  return (
    <Routes>
      <Route index element={<TransactionsPage transactions={transactions} />} />
      <Route path="new" element={<NewTransactionPage onCreate={draft => afterWrite(store.createTransaction(draft))} />} />
      <Route path=":id" element={
        <TransactionDetailsPage transactions={transactions} onDelete={id => afterWrite(store.deleteTransaction(id))} />
      } />
      <Route path=":id/edit" element={
        <EditTransactionPage transactions={transactions} onUpdate={(id, draft) => afterWrite(store.updateTransaction(id, draft))} />
      } />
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
