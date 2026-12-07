import { Link, useNavigate, useParams } from 'react-router'
import { useTransactionMutation } from '../hooks/useTransactionMutation'
import type { Transaction } from '../types/transaction'

type TransactionDetailsPageProps = {
  transactions: Transaction[]
  onDelete: (id: string) => Promise<void>
}

export function TransactionDetailsPage(props: TransactionDetailsPageProps) {
  const { id } = useParams()
  return <TransactionDetails key={id} id={id} {...props} />
}

function TransactionDetails({ id, transactions, onDelete }: TransactionDetailsPageProps & { id: string | undefined }) {
  const { pending, error, run } = useTransactionMutation()
  const navigate = useNavigate()
  const transaction = transactions.find((item) => item.id === id)

  if (!transaction) {
    return (
      <section className="card transaction-not-found">
        <h1>Операция не найдена</h1>
        <p>Запись с идентификатором <code>{id}</code> отсутствует или была удалена.</p>
        <Link to="/transactions" className="btn-secondary">← К списку операций</Link>
      </section>
    )
  }

  const isIncome = transaction.type === 'income'
  const typeLabel = isIncome ? 'Доход' : 'Расход'
  const formattedAmount = `${isIncome ? '+' : '-'}${transaction.amount.toLocaleString('ru-RU')} ₽`
  const paymentLabels = {
    card: 'Банковская карта',
    cash: 'Наличные',
    transfer: 'Банковский перевод',
  }

  return (
    <section className="card transaction-details-card">
      <div className="details-header">
        <span className={`transaction-type-badge ${transaction.type}`}>{typeLabel}</span>
        <span className="transaction-category-badge">{transaction.category}</span>
        <span className="details-id">ID: {transaction.id}</span>
      </div>

      <h1 className="details-title">{transaction.title}</h1>
      <p className="details-description">{transaction.description}</p>

      <div className="details-grid">
        <div className="details-item">
          <span className="details-label">Сумма операции:</span>
          <span className={`details-value amount ${transaction.type}`}>{formattedAmount}</span>
        </div>
        <div className="details-item">
          <span className="details-label">Тип операции:</span>
          <span className="details-value">{typeLabel}</span>
        </div>
        <div className="details-item">
          <span className="details-label">Категория:</span>
          <span className="details-value">{transaction.category}</span>
        </div>
        <div className="details-item">
          <span className="details-label">Дата проведения:</span>
          <span className="details-value">{transaction.date}</span>
        </div>
        <div className="details-item">
          <span className="details-label">Способ оплаты:</span>
          <span className="details-value">{paymentLabels[transaction.paymentMethod]}</span>
        </div>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="details-actions">
        {pending
          ? <button type="button" className="btn-primary" disabled>Редактировать</button>
          : <Link to={`/transactions/${transaction.id}/edit`} className="btn-primary">Редактировать</Link>}
        <button type="button" className="btn-danger" disabled={pending} onClick={() => {
          if (!window.confirm(`Удалить операцию «${transaction.title}»?`)) return
          void run(async signal => {
            await onDelete(transaction.id)
            if (!signal.aborted) navigate('/transactions', { replace: true })
          }, 'Не удалось удалить операцию.')
        }}>{pending ? 'Удаление…' : 'Удалить'}</button>
        <Link to="/transactions" className="btn-secondary">← К списку операций</Link>
      </div>
    </section>
  )
}
