import { useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import type { Transaction, TransactionDraft } from './types/transaction'
import { transactions as initialTransactions } from './data/transactions'
import { AppLayout } from './app/AppLayout'
import { TransactionsPage } from './pages/TransactionsPage'
import { TransactionDetailsPage } from './pages/TransactionDetailsPage'
import { NewTransactionPage } from './pages/NewTransactionPage'
import { EditTransactionPage } from './pages/EditTransactionPage'
import { NotFoundPage } from './pages/NotFoundPage'
import './App.css'

export default function App() {
  // App остаётся на месте при переходах: все страницы видят один список.
  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    initialTransactions.map((transaction) => ({ ...transaction }))
  )

  function createTransaction(draft: TransactionDraft): string {
    const id = crypto.randomUUID()
    setTransactions((current) => [...current, { ...draft, id }])
    return id
  }

  function updateTransaction(id: string, draft: TransactionDraft): void {
    setTransactions((current) => current.map((transaction) =>
      transaction.id === id ? { ...draft, id: transaction.id } : transaction
    ))
  }

  function deleteTransaction(id: string): void {
    setTransactions((current) => current.filter((transaction) => transaction.id !== id))
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/transactions" replace />} />
        <Route path="transactions" element={<TransactionsPage transactions={transactions} />} />
        <Route path="transactions/new" element={<NewTransactionPage onCreate={createTransaction} />} />
        <Route path="transactions/:id" element={
          <TransactionDetailsPage transactions={transactions} onDelete={deleteTransaction} />
        } />
        <Route path="transactions/:id/edit" element={
          <EditTransactionPage transactions={transactions} onUpdate={updateTransaction} />
        } />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
