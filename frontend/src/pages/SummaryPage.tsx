import { useEffect, useEffectEvent, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { SessionExpired } from '../components/SessionExpired'
import { ApiError, type FieldErrors } from '../lib/api'
import { getTransactionSummary, type SummaryPeriod, type TransactionSummary } from '../services/summary'

// Результат привязан к объекту запроса: новый запрос — старых чисел нет, устаревший ответ отбрасывается.
type SummaryResult =
  | { request: SummaryPeriod; status: 'success'; summary: TransactionSummary }
  | { request: SummaryPeriod; status: 'error'; message: string; expired: boolean; fields: FieldErrors }

const money = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Локальная дата YYYY-MM-DD: toISOString дал бы UTC и ночью 1-го числа прошлый месяц.
function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function currentMonth(): SummaryPeriod {
  const now = new Date()
  return {
    from: localDate(new Date(now.getFullYear(), now.getMonth(), 1)),
    to: localDate(new Date(now.getFullYear(), now.getMonth() + 1, 0)),
  }
}

const formatDate = (date: string) => date.split('-').reverse().join('.')

export function SummaryPage({ accessToken }: { accessToken: string }) {
  const [period, setPeriod] = useState(currentMonth)
  const [request, setRequest] = useState(period)
  const [result, setResult] = useState<SummaryResult | null>(null)
  const [inputErrors, setInputErrors] = useState<FieldErrors>({})
  // Токен читается в момент запроса: refresh сессии не перезапускает и не прерывает загрузку.
  const load = useEffectEvent((range: SummaryPeriod, signal: AbortSignal) =>
    getTransactionSummary(range, accessToken, signal))

  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    load(request, signal).then(summary => {
      if (!signal.aborted) setResult({ request, status: 'success', summary })
    }, (error: unknown) => {
      if (signal.aborted) return
      setResult({
        request, status: 'error',
        message: error instanceof Error ? error.message : 'Не удалось получить сводку.',
        expired: error instanceof ApiError && error.status === 401,
        fields: error instanceof ApiError && error.fields ? error.fields : {},
      })
    })
    return () => controller.abort()
  }, [request])

  const pending = result?.request !== request
  const serverErrors = !pending && result.status === 'error' ? result.fields : {}
  const errors = { ...serverErrors, ...inputErrors }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found: FieldErrors = {}
    if (!period.from) found.from = 'Укажите начало периода.'
    if (!period.to) found.to = 'Укажите конец периода.'
    else if (period.from && period.from > period.to) found.to = 'Конец периода раньше начала.'
    setInputErrors(found)
    // Новый объект — новый запрос, даже если период не изменился.
    if (Object.keys(found).length === 0) setRequest({ ...period })
  }

  function dateField(name: 'from' | 'to', label: string) {
    const id = `summary-${name}`
    const message = Object.hasOwn(errors, name) ? errors[name] : ''
    return (
      <div className="filters-field">
        <label htmlFor={id}>{label}</label>
        <input id={id} type="date" value={period[name]} required
          aria-invalid={message ? true : undefined} aria-describedby={message ? `${id}-error` : undefined}
          onChange={event => setPeriod(previous => ({ ...previous, [name]: event.target.value }))} />
        {message && <small id={`${id}-error`} className="form-error">{message}</small>}
      </div>
    )
  }

  let content
  if (pending) {
    content = <p role="status" className="form-hint">Считаем сводку на сервере…</p>
  } else if (result.status === 'error') {
    content = result.expired ? <SessionExpired /> : (
      <div className="form-error" role="alert">
        <p>Не удалось получить сводку. {result.message}</p>
        <button type="button" className="btn-secondary" onClick={() => setRequest({ ...request })}>Повторить</button>
      </div>
    )
  } else {
    const { summary } = result
    content = (
      <div role="status">
        <h2 className="summary-month">Сводка за {formatDate(summary.from)} — {formatDate(summary.to)}</h2>
        <p className="form-hint">
          {summary.count === 0 ? 'Операций за период нет.' : `Учтено операций: ${summary.count}.`}
        </p>
        <dl className="summary-grid">
          <div className="summary-item income"><dt>Доходы</dt><dd>{money.format(summary.income)}</dd></div>
          <div className="summary-item expense"><dt>Расходы</dt><dd>{money.format(summary.expense)}</dd></div>
          <div className={summary.balance < 0 ? 'summary-item expense' : 'summary-item'}>
            <dt>Баланс</dt><dd>{money.format(summary.balance)}</dd>
          </div>
        </dl>
      </div>
    )
  }

  return (
    <section className="transactions-page">
      <div className="page-header">
        <div>
          <h1>Сводка</h1>
          <p className="page-subtitle">Доходы, расходы и баланс за период — сервер считает по всем вашим операциям в базе</p>
        </div>
        <Link to="/transactions" className="btn-secondary">← К списку операций</Link>
      </div>
      <div className="card summary-panel">
        <form className="filters-form" onSubmit={submit} noValidate aria-busy={pending}>
          {dateField('from', 'С даты')}
          {dateField('to', 'По дату (включительно)')}
          <div className="form-actions">
            <button type="submit" className="btn-primary" disabled={pending}>
              {pending ? 'Считаем…' : 'Пересчитать'}
            </button>
          </div>
        </form>
        {content}
      </div>
    </section>
  )
}
