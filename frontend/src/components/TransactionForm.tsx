import { useState } from 'react'
import type { FormEvent } from 'react'
import { useCategories } from '../hooks/useCategories'
import { useTransactionMutation } from '../hooks/useTransactionMutation'
import { ApiError, type FieldErrors } from '../lib/api'
import type { TransactionDraft, TransactionFormValues } from '../types/transaction'
import { SessionExpired } from './SessionExpired'

type TransactionFormProps = {
  initialValues: TransactionFormValues
  onSave: (draft: TransactionDraft, signal: AbortSignal) => Promise<void>
  onCancel: () => void
  // Только для формы создания через API: после «Войти снова» черновик сохраняется выше маршрутов.
  onSessionExpired?: (values: TransactionFormValues) => void
}

// Имя поля в API → id элемента формы. Ошибки других полей показываются в общем сообщении.
const fieldIds: Record<string, string> = {
  title: 'transaction-title',
  description: 'transaction-description',
  amount: 'transaction-amount',
  type: 'transaction-type',
  category: 'transaction-category',
  date: 'transaction-date',
  paymentMethod: 'transaction-payment',
}

function FieldError({ name, errors }: { name: keyof TransactionFormValues; errors: FieldErrors }) {
  const message = Object.hasOwn(errors, name) ? errors[name] : ''
  return message ? <small id={`${fieldIds[name]}-error`} className="form-error">{message}</small> : null
}

export function TransactionForm({ initialValues, onSave, onCancel, onSessionExpired }: TransactionFormProps) {
  const [draft, setDraft] = useState(initialValues)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [sessionExpired, setSessionExpired] = useState(false)
  const { pending, error, setError, run } = useTransactionMutation()

  const { state, retry } = useCategories()
  const categories = state.status === 'success' ? state.categories : []
  const canSave = categories.some(category => category.id === draft.category)

  // Исправленное поле больше не подсвечивается.
  function change<K extends keyof TransactionFormValues>(name: K, value: TransactionFormValues[K]) {
    setDraft(previous => ({ ...previous, [name]: value }))
    if (Object.hasOwn(fieldErrors, name)) {
      setFieldErrors(({ [name]: _removed, ...rest }) => rest)
    }
  }

  function invalidProps(name: keyof TransactionFormValues) {
    return Object.hasOwn(fieldErrors, name)
      ? { 'aria-invalid': true, 'aria-describedby': `${fieldIds[name]}-error` }
      : {}
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSessionExpired(false)
    const title = draft.title.trim()
    const amount = Number(draft.amount)
    const errors: FieldErrors = {}
    if (title.length < 3 || title.length > 100) errors.title = 'Название должно содержать от 3 до 100 символов.'
    if (draft.amount.trim() === '') errors.amount = 'Укажите сумму операции.'
    else if (!Number.isFinite(amount) || amount <= 0) errors.amount = 'Сумма должна быть конечным числом больше нуля.'
    if (!canSave) errors.category = 'Укажите категорию операции.'
    if (!draft.date) errors.date = 'Укажите дату операции.'
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) {
      setError('Проверьте выделенные поля.')
      return
    }

    await run(async signal => {
      try {
        await onSave({ ...draft, title, description: draft.description.trim(), amount }, signal)
      } catch (cause) {
        // Черновик остаётся в полях; ответ API подсвечивает поля или предлагает войти снова.
        if (!signal.aborted && cause instanceof ApiError) {
          if (cause.status === 401) setSessionExpired(true)
          if (cause.fields) setFieldErrors(cause.fields)
        }
        throw cause
      }
    }, 'Не удалось сохранить операцию.')
  }

  const otherErrors = Object.entries(fieldErrors).filter(([name]) => !Object.hasOwn(fieldIds, name))

  return (
    <form className="transaction-form" onSubmit={handleSubmit} aria-busy={pending} noValidate>
      <p className="form-hint">Поля со звёздочкой обязательны.</p>
      <label htmlFor="transaction-title">Название *</label>
      <input id="transaction-title" value={draft.title} required disabled={pending} {...invalidProps('title')}
        onChange={(event) => change('title', event.target.value)} />
      <FieldError name="title" errors={fieldErrors} />

      <label htmlFor="transaction-description">Описание</label>
      <textarea id="transaction-description" rows={3} value={draft.description} disabled={pending}
        {...invalidProps('description')} onChange={(event) => change('description', event.target.value)} />
      <FieldError name="description" errors={fieldErrors} />

      <label htmlFor="transaction-amount">Сумма, ₽ *</label>
      <input id="transaction-amount" type="number" step="any" required value={draft.amount} disabled={pending}
        {...invalidProps('amount')} onChange={(event) => change('amount', event.target.value)} />
      <FieldError name="amount" errors={fieldErrors} />

      <label htmlFor="transaction-type">Тип операции *</label>
      <select id="transaction-type" value={draft.type} required disabled={pending} {...invalidProps('type')}
        onChange={(event) => {
          const type = event.target.value
          if (type === 'expense' || type === 'income') change('type', type)
        }}>
        <option value="expense">Расход</option>
        <option value="income">Доход</option>
      </select>
      <FieldError name="type" errors={fieldErrors} />

      <label htmlFor="transaction-category">Категория *</label>
      <select id="transaction-category" value={canSave ? draft.category : ''} required
        disabled={pending || categories.length === 0} {...invalidProps('category')}
        onChange={(event) => change('category', event.target.value)}>
        <option value="">Выберите категорию</option>
        {categories.map(category => (
          <option key={category.id} value={category.id}>{category.name}</option>
        ))}
      </select>
      <FieldError name="category" errors={fieldErrors} />
      {state.status === 'loading' && <p role="status">Загружаем категории…</p>}
      {state.status === 'error' && <p role="alert">Не удалось загрузить категории. {state.message}</p>}
      {state.status === 'success' && categories.length === 0 && <p role="status">Справочник категорий пуст.</p>}
      {state.status === 'success' && draft.category && !canSave && (
        <p role="status">Сохранённая категория «{draft.category}» недоступна. Выберите категорию из справочника.</p>
      )}
      {state.status !== 'loading' && (
        <button className="btn-secondary" type="button" onClick={retry} disabled={pending}>
          {state.status === 'error' ? 'Повторить' : 'Обновить справочник'}
        </button>
      )}

      <label htmlFor="transaction-date">Дата *</label>
      <input id="transaction-date" type="date" value={draft.date} required disabled={pending} {...invalidProps('date')}
        onChange={(event) => change('date', event.target.value)} />
      <FieldError name="date" errors={fieldErrors} />

      <label htmlFor="transaction-payment">Способ оплаты *</label>
      <select id="transaction-payment" value={draft.paymentMethod} required disabled={pending}
        {...invalidProps('paymentMethod')} onChange={(event) => {
          const paymentMethod = event.target.value
          if (paymentMethod === 'card' || paymentMethod === 'cash' || paymentMethod === 'transfer') {
            change('paymentMethod', paymentMethod)
          }
        }}>
        <option value="card">Банковская карта</option>
        <option value="cash">Наличные</option>
        <option value="transfer">Банковский перевод</option>
      </select>
      <FieldError name="paymentMethod" errors={fieldErrors} />

      {sessionExpired && !pending
        ? <SessionExpired onSignedOut={onSessionExpired && (() => onSessionExpired(draft))} />
        : error && (
          <div className="form-error" role="alert">
            <p>{error}</p>
            {otherErrors.map(([name, message]) => <p key={name}>{name}: {message}</p>)}
          </div>
        )}
      <div className="form-actions">
        <button className="btn-primary" type="submit" disabled={pending || !canSave}>
          {pending ? 'Сохранение…' : 'Сохранить'}
        </button>
        <button className="btn-secondary" type="button" onClick={onCancel} disabled={pending}>Отмена</button>
      </div>
    </form>
  )
}
