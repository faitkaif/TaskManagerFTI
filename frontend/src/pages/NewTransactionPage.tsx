import { useNavigate } from 'react-router'
import { TransactionForm } from '../components/TransactionForm'
import type { TransactionDraft } from '../types/transaction'

type NewTransactionPageProps = {
  onCreate: (draft: TransactionDraft) => string
}

const emptyTransaction: TransactionDraft = {
  title: '', description: '', amount: 0, type: 'expense',
  category: '', date: '', paymentMethod: 'card',
}

export function NewTransactionPage({ onCreate }: NewTransactionPageProps) {
  const navigate = useNavigate()

  function handleSave(draft: TransactionDraft) {
    const id = onCreate(draft)
    navigate(`/transactions/${id}`)
  }

  return (
    <section className="card form-page">
      <h1>Создание операции</h1>
      <TransactionForm initialValues={emptyTransaction} onSave={handleSave}
        onCancel={() => navigate('/transactions')} />
    </section>
  )
}
