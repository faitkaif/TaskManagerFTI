import { useState } from 'react'
import { Link } from 'react-router'
import { TransactionCard } from '../components/TransactionCard'
import type { Transaction, TransactionType } from '../types/transaction'

type TransactionsPageProps = { transactions: Transaction[] }

export function TransactionsPage({ transactions }: TransactionsPageProps) {
  const [type, setType] = useState<TransactionType | 'all'>('all')
  const visibleTransactions = transactions.filter((transaction) =>
    type === 'all' || transaction.type === type
  )

  return (
    <section className="transactions-page">
      <div className="page-header">
        <div>
          <h1>Мои операции</h1>
          <p className="page-subtitle">История доходов и расходов личного бюджета</p>
        </div>
        <Link to="/transactions/new" className="btn-primary">Добавить операцию</Link>
      </div>

      <div className="filter-bar">
        <label htmlFor="type-filter">Тип операции</label>
        <select id="type-filter" value={type} onChange={(event) => {
          const value = event.target.value
          if (value === 'all' || value === 'expense' || value === 'income') setType(value)
        }}>
          <option value="all">Все операции</option>
          <option value="expense">Расходы</option>
          <option value="income">Доходы</option>
        </select>
        <button className="btn-secondary" type="button" onClick={() => setType('all')}>
          Сбросить фильтр
        </button>
      </div>

      {transactions.length === 0 ? (
        <div className="card empty-state">
          <div className="empty-icon">📊</div>
          <p className="empty-text">Операций пока нет.</p>
          <p className="empty-description">Список транзакций пуст. Добавьте первую запись, чтобы начать учёт.</p>
        </div>
      ) : visibleTransactions.length === 0 ? (
        <p className="card" role="status">Нет операций выбранного типа. Сбросьте фильтр.</p>
      ) : (
        <div className="task-list transaction-list">
          {visibleTransactions.map((transaction) => (
            <TransactionCard key={transaction.id} transaction={transaction} />
          ))}
        </div>
      )}
    </section>
  )
}
