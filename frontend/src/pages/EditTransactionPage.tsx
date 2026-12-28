import { useNavigate, useParams } from 'react-router'
import { SavedRecovery } from '../components/SavedRecovery'
import { TransactionForm } from '../components/TransactionForm'
import { TransactionLoadState } from '../components/TransactionLoadState'
import { useSavedTransaction } from '../hooks/useSavedTransaction'
import { useTransaction } from '../hooks/useTransaction'
import { updateTransaction } from '../services/transactions'

export function EditTransactionPage() {
  const { id = '' } = useParams()
  return <EditTransaction key={id} id={id} />
}

function EditTransaction({ id }: { id: string }) {
  const navigate = useNavigate()
  const { state, retry } = useTransaction(id)
  const { saved, confirm } = useSavedTransaction()

  if (state.status !== 'ready') return <TransactionLoadState id={id} state={state} onRetry={retry} />
  const { title, description, amount, type, category, date, paymentMethod } = state.transaction
  const initialValues = { title, description, amount: String(amount), type, category, date, paymentMethod }

  return (
    <section className="card form-page">
      <h1>Редактирование операции</h1>
      {saved
        ? <SavedRecovery error={saved.error} onRetry={() => confirm(saved.id)} />
        : <TransactionForm initialValues={initialValues}
            onSave={async (draft, signal) => {
              await updateTransaction(id, draft)
              if (!signal.aborted) await confirm(id)
            }}
            onCancel={() => navigate(`/transactions/${id}`)} />}
    </section>
  )
}
