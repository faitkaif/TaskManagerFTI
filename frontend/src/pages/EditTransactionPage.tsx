import { Link, useNavigate, useParams } from 'react-router'
import { TransactionForm } from '../components/TransactionForm'
import type { Transaction, TransactionDraft } from '../types/transaction'

type EditTransactionPageProps = {
  transactions: Transaction[]
  onUpdate: (id: string, draft: TransactionDraft) => Promise<void>
}

export function EditTransactionPage({ transactions, onUpdate }: EditTransactionPageProps) {
  const { id } = useParams()
  const navigate = useNavigate()
  const transaction = transactions.find((item) => item.id === id)

  if (!transaction) {
    return (
      <section className="card transaction-not-found">
        <h1>Операция не найдена</h1>
        <Link to="/transactions" className="btn-secondary">К списку операций</Link>
      </section>
    )
  }

  const initialValues: TransactionDraft = {
    title: transaction.title,
    description: transaction.description,
    amount: transaction.amount,
    type: transaction.type,
    category: transaction.category,
    date: transaction.date,
    paymentMethod: transaction.paymentMethod,
  }

  return (
    <section className="card form-page">
      <h1>Редактирование операции</h1>
      <TransactionForm key={transaction.id} initialValues={initialValues}
        onSave={async (draft, signal) => {
          await onUpdate(transaction.id, draft)
          if (!signal.aborted) navigate(`/transactions/${transaction.id}`)
        }}
        onCancel={() => navigate(`/transactions/${transaction.id}`)} />
    </section>
  )
}
