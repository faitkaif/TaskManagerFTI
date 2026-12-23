import { useNavigate } from 'react-router'
import { SavedRecovery } from '../components/SavedRecovery'
import { TransactionForm } from '../components/TransactionForm'
import { useSavedTransaction } from '../hooks/useSavedTransaction'
import { createTransaction } from '../services/transactions'
import type { TransactionDraft } from '../types/transaction'

const emptyTransaction: TransactionDraft = {
  title: '', description: '', amount: 0, type: 'expense',
  category: '', date: '', paymentMethod: 'card',
}

export function NewTransactionPage() {
  const navigate = useNavigate()
  const { saved, confirm } = useSavedTransaction()

  return (
    <section className="card form-page">
      <h1>Создание операции</h1>
      {saved
        ? <SavedRecovery error={saved.error} onRetry={() => confirm(saved.id)} />
        : <TransactionForm initialValues={emptyTransaction}
            onSave={async (draft, signal) => {
              const id = await createTransaction(draft)
              if (!signal.aborted) await confirm(id)
            }}
            onCancel={() => navigate('/transactions')} />}
    </section>
  )
}
