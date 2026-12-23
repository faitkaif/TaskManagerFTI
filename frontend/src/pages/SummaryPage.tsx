import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { emptyTransactionFilters, loadTransactions } from '../services/transactions'
import { getTransactionSummary, type TransactionSummary } from '../services/summary'
import type { Transaction } from '../types/transaction'

type ListState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; transactions: Transaction[] }

// Результат привязан к списку, по которому считался: новый список — старых чисел нет.
type SummaryState =
  | { status: 'idle' }
  | { status: 'pending' }
  | { status: 'success'; summary: TransactionSummary; month: string }
  | { status: 'error'; message: string }

const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function monthLabel(date: Date) {
  return date.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
}

export function SummaryPage() {
  const [attempt, setAttempt] = useState(0)
  const [list, setList] = useState<ListState>({ status: 'loading' })
  const [summary, setSummary] = useState<SummaryState>({ status: 'idle' })
  const requestRef = useRef<AbortController | null>(null)

  // Все операции пользователя без фильтров списка; каждая загрузка сбрасывает сводку.
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    loadTransactions(emptyTransactionFilters, signal).then(transactions => {
      if (!signal.aborted) setList({ status: 'ready', transactions })
    }, (error: unknown) => {
      if (!signal.aborted) setList({ status: 'error', message: error instanceof Error ? error.message : 'Ошибка сети.' })
    })
    return () => controller.abort()
  }, [attempt])

  // Уход с экрана отменяет незавершённый расчёт.
  useEffect(() => () => requestRef.current?.abort(), [])

  function reload() {
    requestRef.current?.abort()
    requestRef.current = null
    setSummary({ status: 'idle' })
    setList({ status: 'loading' })
    setAttempt(value => value + 1)
  }

  async function calculate() {
    if (list.status !== 'ready' || requestRef.current) return
    const controller = new AbortController()
    requestRef.current = controller
    setSummary({ status: 'pending' })
    try {
      const month = monthLabel(new Date())
      const result = await getTransactionSummary(list.transactions, controller.signal)
      setSummary({ status: 'success', summary: result, month })
    } catch (error) {
      if (controller.signal.aborted) return
      setSummary({ status: 'error', message: error instanceof Error ? error.message : 'Не удалось рассчитать сводку.' })
    } finally {
      if (requestRef.current === controller) requestRef.current = null
    }
  }

  let listContent
  if (list.status === 'loading') {
    listContent = <p role="status">Загружаем операции…</p>
  } else if (list.status === 'error') {
    listContent = (
      <div className="card" role="alert">
        <p>Не удалось загрузить операции. {list.message}</p>
        <button type="button" className="btn-secondary" onClick={reload}>Повторить загрузку</button>
      </div>
    )
  } else {
    const count = list.transactions.length
    listContent = (
      <div className="card summary-panel">
        <p className="form-hint">
          {count === 0 ? 'Операций пока нет — сводка будет нулевой.' : `Загружено операций: ${count}.`}
          {' '}Сервер учтёт только записи текущего месяца.
        </p>
        <div className="form-actions">
          <button type="button" className="btn-primary" disabled={summary.status === 'pending'} onClick={calculate}>
            {summary.status === 'pending' ? 'Считаем…' : 'Рассчитать'}
          </button>
          <button type="button" className="btn-secondary" disabled={summary.status === 'pending'} onClick={reload}>
            Обновить операции
          </button>
        </div>
        {summary.status === 'idle' && <p role="status" className="form-hint">Сводка ещё не рассчитана.</p>}
        {summary.status === 'pending' && <p role="status" className="form-hint">Отправляем данные в API…</p>}
        {summary.status === 'error' && <p role="alert" className="form-error">{summary.message}</p>}
        {summary.status === 'success' && (
          <div role="status">
            <h2 className="summary-month">Сводка за {summary.month}</h2>
            <dl className="summary-grid">
              <div className="summary-item income"><dt>Доходы</dt><dd>{money.format(summary.summary.income)}</dd></div>
              <div className="summary-item expense"><dt>Расходы</dt><dd>{money.format(summary.summary.expense)}</dd></div>
              <div className={summary.summary.balance < 0 ? 'summary-item expense' : 'summary-item'}>
                <dt>Баланс</dt><dd>{money.format(summary.summary.balance)}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    )
  }

  return (
    <section className="transactions-page">
      <div className="page-header">
        <div>
          <h1>Сводка</h1>
          <p className="page-subtitle">Доходы, расходы и баланс текущего месяца — расчёт на сервере</p>
        </div>
        <Link to="/transactions" className="btn-secondary">← К списку операций</Link>
      </div>
      {listContent}
    </section>
  )
}
