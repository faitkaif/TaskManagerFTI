import { useEffect, useEffectEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import { SavedRecovery } from '../components/SavedRecovery'
import { TransactionForm } from '../components/TransactionForm'
import { useSavedTransaction } from '../hooks/useSavedTransaction'
import { createTransaction } from '../services/transactions'
import type { TransactionFormValues } from '../types/transaction'

const emptyTransaction: TransactionFormValues = {
  title: '', description: '', amount: '', type: 'expense',
  category: '', date: '', paymentMethod: 'card',
}

type NewTransactionPageProps = {
  // Токен текущей Session на момент рендера; refresh меняет только его, форма не пересоздаётся.
  accessToken: string
  // Черновик этого же пользователя, сохранённый перед повторным входом после 401.
  restoredDraft: TransactionFormValues | null
  onDraftRestored: () => void
  onSessionExpired: (values: TransactionFormValues) => void
}

export function NewTransactionPage({ accessToken, restoredDraft, onDraftRestored, onSessionExpired }: NewTransactionPageProps) {
  const navigate = useNavigate()
  const { saved, confirm } = useSavedTransaction()
  // Черновик забирается один раз при открытии формы, дальше он живёт только в её состоянии.
  const [initialValues] = useState(restoredDraft ?? emptyTransaction)
  const [restored] = useState(restoredDraft !== null)
  const releaseDraft = useEffectEvent(onDraftRestored)

  useEffect(() => {
    if (restored) releaseDraft()
  }, [restored])

  return (
    <section className="card form-page">
      <h1>Создание операции</h1>
      {restored && !saved && <p role="status" className="form-hint">Черновик восстановлен после повторного входа.</p>}
      {saved
        ? <SavedRecovery error={saved.error} onRetry={() => confirm(saved.id)} />
        : <TransactionForm initialValues={initialValues}
            onSave={async (draft, signal) => {
              const transaction = await createTransaction(draft, accessToken, signal)
              if (!signal.aborted) await confirm(transaction.id)
            }}
            onSessionExpired={onSessionExpired}
            onCancel={() => navigate('/transactions')} />}
    </section>
  )
}
