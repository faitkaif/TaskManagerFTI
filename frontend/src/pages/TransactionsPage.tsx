import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { TransactionCard } from '../components/TransactionCard'
import { TransactionFiltersForm } from '../components/TransactionFiltersForm'
import { useCategories } from '../hooks/useCategories'
import { emptyTransactionFilters, hasFilters, loadTransactions, type TransactionFilters } from '../services/transactions'
import type { Transaction } from '../types/transaction'

// Результат последнего завершённого запроса: для каких фильтров и попытки он получен.
type ListState = {
  filters: TransactionFilters
  attempt: number
  error: string
  // null — ещё ни одного успешного ответа.
  transactions: Transaction[] | null
}

type TransactionsPageProps = {
  filters: TransactionFilters
  onFiltersChange: (filters: TransactionFilters) => void
}

export function TransactionsPage({ filters, onFiltersChange }: TransactionsPageProps) {
  const [attempt, setAttempt] = useState(0)
  const [list, setList] = useState<ListState>({ filters, attempt: -1, error: '', transactions: null })
  const { state: categoriesState } = useCategories()

  useEffect(() => {
    // Новый запрос отменяет прежний: устаревший ответ не перетрёт свежий.
    const controller = new AbortController()
    const { signal } = controller
    loadTransactions(filters, signal).then(transactions => {
      if (!signal.aborted) setList({ filters, attempt, error: '', transactions })
    }, (error: unknown) => {
      if (!signal.aborted) {
        const message = error instanceof Error ? error.message : 'Ошибка сети.'
        setList(previous => ({ ...previous, filters, attempt, error: message }))
      }
    })
    return () => controller.abort()
  }, [filters, attempt])

  const categories = categoriesState.status === 'success' ? categoriesState.categories : []
  const categoriesError = categoriesState.status === 'error' ? categoriesState.message : ''
  const reset = () => onFiltersChange(emptyTransactionFilters)
  const pending = list.filters !== filters || list.attempt !== attempt
  const { transactions } = list

  let content
  if (list.error && !pending) {
    content = (
      <div className="card" role="alert">
        <p>Не удалось загрузить операции. {list.error}</p>
        <button type="button" className="btn-secondary" onClick={() => setAttempt(value => value + 1)}>
          Повторить загрузку
        </button>
      </div>
    )
  } else if (!transactions) {
    content = <p role="status">Загружаем операции…</p>
  } else if (transactions.length === 0 && !pending) {
    content = hasFilters(list.filters) ? (
      <div className="card empty-state" role="status">
        <p className="empty-text">Совпадений нет.</p>
        <p className="empty-description">Ни одна операция не подходит под выбранные условия.</p>
        <button type="button" className="btn-secondary" onClick={reset}>Сбросить фильтры</button>
      </div>
    ) : (
      <div className="card empty-state" role="status">
        <div className="empty-icon">📊</div>
        <p className="empty-text">Операций пока нет.</p>
        <p className="empty-description">Добавьте первую запись, чтобы начать учёт.</p>
        <Link to="/transactions/new" className="btn-primary">Добавить первую операцию</Link>
      </div>
    )
  } else {
    content = (
      <div className={pending ? 'task-list transaction-list is-stale' : 'task-list transaction-list'}>
        {transactions.map(transaction => <TransactionCard key={transaction.id} transaction={transaction} />)}
      </div>
    )
  }

  return (
    <section className="transactions-page">
      <div className="page-header">
        <div>
          <h1>Мои операции</h1>
          <p className="page-subtitle">История доходов и расходов личного бюджета</p>
        </div>
        <Link to="/transactions/new" className="btn-primary">Добавить операцию</Link>
      </div>
      <TransactionFiltersForm key={JSON.stringify(filters)} value={filters} categories={categories}
        categoriesError={categoriesError} pending={pending} onApply={onFiltersChange} />
      {pending && transactions && <p role="status" className="form-hint">Обновляем список…</p>}
      {content}
    </section>
  )
}
